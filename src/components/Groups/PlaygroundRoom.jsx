import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mesh } from "../../api/playgroundMesh";
import * as firestoreApi from "../../api/playground";
import "./Playground.css";

// Attaches a MediaStream to an <audio>/<video> element.
const Media = ({ as: Tag, stream, ...rest }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream || null;
  }, [stream]);
  return <Tag ref={ref} autoPlay playsInline {...rest} />;
};

const Tile = ({ p }) => (
  <div className={`pg__tile${p.micOn ? " pg__tile--talking" : ""}`}>
    {p.camOn && p.cam?.getVideoTracks().length ? (
      <Media as="video" stream={p.cam} muted className="pg__camVideo" />
    ) : (
      <span className="pg__avatar">{(p.name || "?").charAt(0).toUpperCase()}</span>
    )}
    <span className="pg__tileName">
      <i className={`fa ${p.micOn ? "fa-microphone" : "fa-microphone-slash"}`} aria-hidden="true"></i>
      {p.name}{p.self ? " (you)" : ""}
      {!p.self && p.conn !== "connected" && <em> · {p.conn === "failed" ? "can't connect" : "connecting…"}</em>}
    </span>
  </div>
);

const PlaygroundRoom = ({ group, user, live, api = firestoreApi, limit = api.PLAYGROUND_LIMIT || 4 }) => {
  const [people, setPeople] = useState([]);
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sharing, setSharing] = useState(null); // null | "tab" | "file"
  const [fileUrl, setFileUrl] = useState(null);
  const meshRef = useRef(null);
  const videoRef = useRef(null);
  const liveRef = useRef(live);
  liveRef.current = live;

  const gid = group.id;
  const uid = user.uid;
  const name = user.displayName || "Member";
  const isHost = !!live && live.hostUid === uid;
  const full = !!live && live.participantUids.length >= limit;
  const me = people.find((p) => p.self);
  const host = people.find((p) => live && p.uid === live.hostUid);

  const teardown = useCallback(async (wasHost) => {
    const mesh = meshRef.current;
    meshRef.current = null;
    setJoined(false);
    setSharing(null);
    setPeople([]);
    setFileUrl((u) => { if (u) URL.revokeObjectURL(u); return null; });
    await mesh?.close();
    await api.leavePlayground(gid, uid, wasHost);
  }, [api, gid, uid]);

  const enter = async (sid) => {
    const mesh = new Mesh({ uid, name, signaling: api.makeSignaling(gid, uid, sid), onChange: setPeople });
    meshRef.current = mesh;
    await mesh.start();
    setJoined(true);
    try { await mesh.setMic(true); } catch { setNotice("Microphone is blocked - you can still listen and watch."); }
  };

  const start = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      const sid = await api.startPlayground(gid, { uid, name });
      await enter(sid);
    } catch (e) { setError(e.message); await teardown(true); }
    setBusy(false);
  };

  const join = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      await api.joinPlayground(gid, uid);
      await enter(live.sid);
    } catch (e) { setError(e.message); await teardown(false); }
    setBusy(false);
  };

  const leave = async () => {
    if (isHost && !window.confirm("You're the host - leaving ends the playground for everyone. Continue?")) return;
    await teardown(isHost);
  };

  // host heartbeat, so a crashed host's room can be cleared after 2 minutes
  useEffect(() => {
    if (!joined || !isHost) return;
    const t = setInterval(() => api.beatPlayground(gid), 30000);
    return () => clearInterval(t);
  }, [joined, isHost, api, gid]);

  // the host ended it (or it was cleared) while we were inside
  useEffect(() => {
    if (joined && live === null) {
      setNotice("The host ended the playground.");
      teardown(false);
    }
  }, [live, joined, teardown]);

  // leave when navigating away / closing the tab
  useEffect(() => {
    const bye = () => { if (meshRef.current) teardown(liveRef.current?.hostUid === uid); };
    window.addEventListener("pagehide", bye);
    return () => { window.removeEventListener("pagehide", bye); bye(); };
  }, [teardown, uid]);

  // ---------- controls ----------
  const toggleMic = async () => {
    try { await meshRef.current.setMic(!me?.micOn); setNotice(""); } catch { setNotice("Couldn't access the microphone."); }
  };
  const toggleCam = async () => {
    try { await meshRef.current.setCam(!me?.camOn); setNotice(""); } catch { setNotice("Couldn't access the camera."); }
  };

  const shareTab = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 24, max: 30 } },
        audio: true,
      });
      meshRef.current.startScreen(stream, () => setSharing(null));
      setSharing("tab");
      if (!stream.getAudioTracks().length) setNotice("Shared without sound - in Chrome/Edge tick \"Share tab audio\" to include it.");
    } catch (e) {
      if (e.name !== "NotAllowedError") setError("Couldn't start screen sharing: " + e.message);
    }
  };

  const stopSharing = () => {
    meshRef.current?.stopScreen();
    setSharing(null);
    setFileUrl((u) => { if (u) URL.revokeObjectURL(u); return null; });
  };

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    meshRef.current?.stopScreen();
    setFileUrl((u) => { if (u) URL.revokeObjectURL(u); return URL.createObjectURL(f); });
    setSharing(null);
    setNotice("");
  };

  // stream the local file once it actually plays
  const onFilePlaying = () => {
    const v = videoRef.current;
    if (!v || sharing === "file" || !meshRef.current) return;
    const cap = v.captureStream?.() || v.mozCaptureStream?.();
    if (!cap) return setError("This browser can't stream a file. Use Chrome, Edge or Firefox, or share a tab instead.");
    meshRef.current.startScreen(cap);
    cap.onaddtrack = (ev) => meshRef.current?.addScreenTrack(ev.track);
    setSharing("file");
  };

  const onFileError = () => setError("This browser can't play that file (try MP4/WebM, or share a tab with Movi).");

  // ---------- render ----------
  if (!joined) {
    return (
      <div className="pg pg--lobby">
        <div className="pg__lobbyBox">
          <h3><i className="fa fa-couch" aria-hidden="true"></i> Playground</h3>
          <p>A live room for this group: watch together, talk, and see each other. Up to {limit} people.</p>
          {live ? (
            <>
              <p className="pg__live"><span className="pg__dot" /> Live - hosted by <strong>{live.hostName}</strong> · {live.participantUids.length}/{limit} inside</p>
              <button className="pg__btn pg__btn--main" onClick={join} disabled={busy || full}>
                {full ? "Playground is full" : busy ? "Joining…" : "Join playground"}
              </button>
            </>
          ) : (
            <button className="pg__btn pg__btn--main" onClick={start} disabled={busy}>
              {busy ? "Starting…" : "Start a playground"}
            </button>
          )}
          <p className="pg__hint">Audio is on when you join (headphones help avoid echo). Camera is optional. Connections are peer-to-peer between members.</p>
          {notice && <p className="pg__notice">{notice}</p>}
          {error && <p className="pg__error">{error}</p>}
        </div>
      </div>
    );
  }

  const hostScreenOn = host?.screenOn && host.screen?.getTracks().length;
  const stage = fileUrl && isHost ? (
    <div className="pg__stage pg__stage--file">
      <video ref={videoRef} src={fileUrl} controls playsInline onPlaying={onFilePlaying} onError={onFileError} />
      {sharing !== "file" && <p className="pg__stageHint">Press play - the group sees it as soon as it starts.</p>}
    </div>
  ) : (
    <div className="pg__stage">
      {hostScreenOn ? (
        <Media as="video" stream={host.screen} muted={isHost} controls />
      ) : (
        <p className="pg__stageEmpty">
          <i className="fa fa-tv" aria-hidden="true"></i><br />
          {isHost ? "Share a tab or stream a file to start watching together." : `Waiting for ${live?.hostName || "the host"} to share something…`}
        </p>
      )}
    </div>
  );

  return (
    <div className="pg">
      <div className="pg__bar">
        <span className="pg__live"><span className="pg__dot" /> Playground · {people.length}/{limit}</span>
        {isHost && <span className="pg__tag">You're hosting</span>}
      </div>

      {stage}

      <div className="pg__tiles">
        {people.map((p) => <Tile key={p.uid} p={p} />)}
      </div>
      {/* remote voices */}
      {people.filter((p) => !p.self).map((p) => (
        <Media key={p.uid} as="audio" stream={p.mic} />
      ))}

      {notice && <p className="pg__notice" onClick={() => setNotice("")}>{notice}</p>}
      {error && <p className="pg__error" onClick={() => setError("")}>{error}</p>}

      <div className="pg__controls">
        <button className={`pg__btn${me?.micOn ? "" : " pg__btn--off"}`} onClick={toggleMic}>
          <i className={`fa ${me?.micOn ? "fa-microphone" : "fa-microphone-slash"}`} aria-hidden="true"></i> {me?.micOn ? "Mute" : "Unmute"}
        </button>
        <button className={`pg__btn${me?.camOn ? "" : " pg__btn--off"}`} onClick={toggleCam}>
          <i className={`fa ${me?.camOn ? "fa-video" : "fa-video-slash"}`} aria-hidden="true"></i> {me?.camOn ? "Camera off" : "Camera on"}
        </button>
        {isHost && (
          <>
            {sharing ? (
              <button className="pg__btn pg__btn--warn" onClick={stopSharing}>
                <i className="fa fa-stop" aria-hidden="true"></i> Stop sharing
              </button>
            ) : (
              <>
                <button className="pg__btn" onClick={shareTab}>
                  <i className="fa fa-window-maximize" aria-hidden="true"></i> Share a tab
                </button>
                <label className="pg__btn">
                  <input type="file" accept="video/*,.mkv,.mp4,.webm,.mov,.m4v" hidden onChange={pickFile} />
                  <i className="fa fa-file-video" aria-hidden="true"></i> Stream a file
                </label>
              </>
            )}
          </>
        )}
        <button className="pg__btn pg__btn--danger" onClick={leave}>
          <i className="fa fa-phone-slash" aria-hidden="true"></i> {isHost ? "End" : "Leave"}
        </button>
      </div>
    </div>
  );
};

export default PlaygroundRoom;
