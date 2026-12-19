// Small-group P2P (WebRTC mesh) engine for the Playground.
//
// Every participant keeps one RTCPeerConnection to every other participant.
// That is free (no media server) but the upload grows with the number of
// viewers, so the Playground is capped at MAX_PLAYGROUND_PEOPLE.
//
// Each person publishes up to three labelled MediaStreams:
//   mic    - microphone audio
//   cam    - camera video
//   screen - what the host shares (a tab, or a local file) incl. its audio
// The stream ids are published in the presence record, so the receiver knows
// which incoming stream is which. Negotiation uses the "perfect negotiation"
// pattern, so tracks can be added/removed at any moment without glare.
//
// The engine talks to the outside world only through a `signaling` object:
//   signaling.join(presence)          publish own presence
//   signaling.update(partialPresence)
//   signaling.leave()
//   signaling.onPresence(cb)          cb([{ uid, ...presence }]) -> unsubscribe
//   signaling.send(toUid, message)
//   signaling.onSignal(cb)            cb(fromUid, message) -> unsubscribe

export const MAX_PLAYGROUND_PEOPLE = 4;

const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }];
if (import.meta.env?.VITE_TURN_URL) {
  ICE_SERVERS.push({
    urls: import.meta.env.VITE_TURN_URL,
    username: import.meta.env.VITE_TURN_USERNAME,
    credential: import.meta.env.VITE_TURN_CREDENTIAL,
  });
}

// upload budget per receiver (bits/s) - the sharer uploads one copy per viewer
const LIMITS = { screen: 1_500_000, cam: 400_000, mic: 48_000 };

export class Mesh {
  constructor({ uid, name, signaling, onChange }) {
    this.uid = uid;
    this.name = name;
    this.signaling = signaling;
    this.onChange = onChange || (() => {});
    this.local = { mic: new MediaStream(), cam: new MediaStream(), screen: new MediaStream() };
    this.state = { micOn: false, camOn: false, screenOn: false };
    this.peers = new Map(); // uid -> { pc, polite, makingOffer, ignoreOffer, senders:Set }
    this.presence = new Map(); // uid -> presence
    this.remote = new Map(); // streamId -> MediaStream (received)
    this.localTracks = { mic: null, cam: null, screen: [] };
    this.offs = [];
    this.closed = false;
  }

  async start() {
    await this.signaling.join(this._ownPresence());
    this.offs.push(this.signaling.onPresence((list) => this._onPresence(list)));
    this.offs.push(this.signaling.onSignal((from, msg) => this._onSignal(from, msg)));
  }

  _ownPresence() {
    return {
      name: this.name,
      streams: { mic: this.local.mic.id, cam: this.local.cam.id, screen: this.local.screen.id },
      ...this.state,
    };
  }

  _publish() {
    this.signaling.update({ ...this.state });
    this._emit();
  }

  // ---------- snapshot for the UI ----------
  _emit() {
    if (this.closed) return;
    const people = [];
    const selfView = {
      uid: this.uid, name: this.name, self: true, ...this.state,
      mic: this.local.mic, cam: this.local.cam, screen: this.local.screen, conn: "self",
    };
    people.push(selfView);
    for (const [uid, p] of this.presence) {
      if (uid === this.uid) continue;
      const s = p.streams || {};
      people.push({
        uid, name: p.name, self: false,
        micOn: !!p.micOn, camOn: !!p.camOn, screenOn: !!p.screenOn,
        mic: this.remote.get(s.mic) || null,
        cam: this.remote.get(s.cam) || null,
        screen: this.remote.get(s.screen) || null,
        conn: this.peers.get(uid)?.pc.connectionState || "new",
      });
    }
    this.onChange(people);
  }

  // ---------- peer lifecycle ----------
  _onPresence(list) {
    if (this.closed) return;
    const next = new Map(list.map((p) => [p.uid, p]));
    this.presence = next;
    for (const uid of next.keys()) if (uid !== this.uid) this._peer(uid);
    for (const uid of [...this.peers.keys()]) if (!next.has(uid)) this._drop(uid);
    this._emit();
  }

  _peer(uid) {
    let p = this.peers.get(uid);
    if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    p = { pc, polite: this.uid > uid, makingOffer: false, ignoreOffer: false, senders: new Map(), pendingIce: [] };
    this.peers.set(uid, p);

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.signaling.send(uid, { t: "ice", c: candidate.toJSON() });
    };
    pc.onnegotiationneeded = async () => {
      try {
        p.makingOffer = true;
        await pc.setLocalDescription();
        this.signaling.send(uid, { t: "desc", d: pc.localDescription.toJSON() });
      } catch (e) {
        console.error("negotiation", e);
      } finally {
        p.makingOffer = false;
      }
    };
    pc.ontrack = ({ streams }) => {
      for (const s of streams) {
        this.remote.set(s.id, s);
        s.onremovetrack = () => this._emit();
      }
      this._emit();
    };
    pc.onconnectionstatechange = () => {
      this._emit();
      this._limits(p);
    };

    // everything we are currently publishing
    for (const role of ["mic", "cam", "screen"]) {
      for (const track of this.local[role].getTracks()) this._attach(p, role, track);
    }
    return p;
  }

  _drop(uid) {
    const p = this.peers.get(uid);
    if (!p) return;
    p.pc.close();
    this.peers.delete(uid);
  }

  _attach(p, role, track) {
    const sender = p.pc.addTrack(track, this.local[role]);
    p.senders.set(track.id, sender);
    this._limits(p);
  }

  _detach(p, track) {
    const sender = p.senders.get(track.id);
    if (sender) {
      try { p.pc.removeTrack(sender); } catch { /* connection closed */ }
      p.senders.delete(track.id);
    }
  }

  async _limits(p) {
    // cap what we upload to each receiver (a mesh multiplies it by viewers)
    for (const [trackId, sender] of p.senders) {
      const track = sender.track;
      if (!track || track.kind !== "video") continue;
      const role = this.local.screen.getTracks().some((t) => t.id === trackId) ? "screen" : "cam";
      try {
        const params = sender.getParameters();
        if (!params.encodings?.length) continue;
        if (params.encodings[0].maxBitrate === LIMITS[role]) continue;
        params.encodings[0].maxBitrate = LIMITS[role];
        await sender.setParameters(params);
      } catch { /* not negotiated yet; retried on the next state change */ }
    }
  }

  // ---------- signalling (perfect negotiation) ----------
  async _onSignal(from, msg) {
    if (this.closed) return;
    const p = this._peer(from);
    const pc = p.pc;
    try {
      if (msg.t === "desc") {
        const desc = msg.d;
        const collision = desc.type === "offer" && (p.makingOffer || pc.signalingState !== "stable");
        p.ignoreOffer = !p.polite && collision;
        if (p.ignoreOffer) return;
        await pc.setRemoteDescription(desc);
        for (const c of p.pendingIce.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        if (desc.type === "offer") {
          await pc.setLocalDescription();
          this.signaling.send(from, { t: "desc", d: pc.localDescription.toJSON() });
        }
      } else if (msg.t === "ice") {
        if (!pc.remoteDescription) { p.pendingIce.push(msg.c); return; } // candidate arrived before its offer
        try {
          await pc.addIceCandidate(msg.c);
        } catch (e) {
          if (!p.ignoreOffer) throw e;
        }
      }
    } catch (e) {
      console.error("signal", e);
    }
  }

  // ---------- local media ----------
  async setMic(on) {
    if (on && !this.localTracks.mic) {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const track = s.getAudioTracks()[0];
      this.localTracks.mic = track;
      this.local.mic.addTrack(track);
      for (const p of this.peers.values()) this._attach(p, "mic", track);
    }
    if (this.localTracks.mic) this.localTracks.mic.enabled = on;
    this.state.micOn = on;
    this._publish();
  }

  async setCam(on) {
    if (on && !this.localTracks.cam) {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 24 } },
      });
      const track = s.getVideoTracks()[0];
      this.localTracks.cam = track;
      this.local.cam.addTrack(track);
      for (const p of this.peers.values()) this._attach(p, "cam", track);
    } else if (!on && this.localTracks.cam) {
      const track = this.localTracks.cam;
      for (const p of this.peers.values()) this._detach(p, track);
      this.local.cam.removeTrack(track);
      track.stop();
      this.localTracks.cam = null;
    }
    this.state.camOn = on;
    this._publish();
  }

  // Host: publish the tracks of `stream` (getDisplayMedia, or a playing <video>.captureStream()).
  startScreen(stream, onEnded) {
    this.stopScreen();
    const tracks = stream.getTracks();
    for (const track of tracks) {
      this.local.screen.addTrack(track);
      this.localTracks.screen.push(track);
      for (const p of this.peers.values()) this._attach(p, "screen", track);
      if (track.kind === "video") track.addEventListener("ended", () => { onEnded?.(); this.stopScreen(); });
    }
    this.state.screenOn = true;
    this._publish();
  }

  // Tracks that join a stream later (captureStream() can add its audio track after playback starts).
  addScreenTrack(track) {
    if (this.localTracks.screen.includes(track)) return;
    this.local.screen.addTrack(track);
    this.localTracks.screen.push(track);
    for (const p of this.peers.values()) this._attach(p, "screen", track);
  }

  stopScreen(keepTracksRunning = false) {
    for (const track of this.localTracks.screen) {
      for (const p of this.peers.values()) this._detach(p, track);
      this.local.screen.removeTrack(track);
      if (!keepTracksRunning) track.stop();
    }
    this.localTracks.screen = [];
    if (this.state.screenOn) {
      this.state.screenOn = false;
      this._publish();
    }
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    this.offs.forEach((off) => off());
    for (const uid of [...this.peers.keys()]) this._drop(uid);
    for (const role of ["mic", "cam"]) this.localTracks[role]?.stop();
    this.localTracks.screen.forEach((t) => t.stop());
    try { await this.signaling.leave(); } catch { /* already gone */ }
  }
}
