import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp,
  setDoc, updateDoc, where,
} from "firebase/firestore";
import db from "../firebase";
import { MAX_PLAYGROUND_PEOPLE } from "./playgroundMesh";

// groups/{gid}/playground/live                 { sid, hostUid, hostName, participantUids[], startedAt, hb }
// groups/{gid}/playground/live/peers/{uid}     presence: { sid, name, streams, micOn, camOn, screenOn }
// groups/{gid}/playground/live/signals/{id}    { sid, from, to, m }  (WebRTC offers/answers/ICE, deleted once read)

export const STALE_MS = 2 * 60 * 1000; // a host that stopped sending heartbeats this long ago is considered gone

const liveRef = (gid) => doc(db, "groups", gid, "playground", "live");
const peersCol = (gid) => collection(db, "groups", gid, "playground", "live", "peers");
const signalsCol = (gid) => collection(db, "groups", gid, "playground", "live", "signals");

const friendly = (e) => {
  if (e?.code === "permission-denied") return new Error("The playground is full, ended, or you don't have access.");
  return e;
};

export const isStale = (live) => {
  const hb = live?.hbMs;
  return !!hb && Date.now() - hb > STALE_MS;
};

export const subscribeLive = (gid, cb, onError) =>
  onSnapshot(
    liveRef(gid),
    (snap) => {
      if (!snap.exists()) return cb(null);
      const d = snap.data({ serverTimestamps: "estimate" });
      cb({ ...d, hbMs: d.hb?.toMillis?.() ?? null, startedMs: d.startedAt?.toMillis?.() ?? null });
    },
    onError
  );

const newSid = () => crypto.randomUUID();

export const startPlayground = async (gid, { uid, name }) => {
  try {
    const snap = await getDoc(liveRef(gid));
    if (snap.exists()) {
      const hb = snap.data().hb?.toMillis?.();
      if (!hb || Date.now() - hb < STALE_MS) throw new Error("A playground is already live in this group.");
      await deleteDoc(liveRef(gid)); // left behind by a host that disappeared
    }
    const sid = newSid();
    await setDoc(liveRef(gid), {
      sid, hostUid: uid, hostName: name || "Host", participantUids: [uid],
      startedAt: serverTimestamp(), hb: serverTimestamp(),
    });
    return sid;
  } catch (e) {
    throw friendly(e);
  }
};

export const joinPlayground = async (gid, uid) => {
  try {
    await updateDoc(liveRef(gid), { participantUids: arrayUnion(uid) });
  } catch (e) {
    throw friendly(e);
  }
};

export const beatPlayground = (gid) => updateDoc(liveRef(gid), { hb: serverTimestamp() }).catch(() => {});

// Host leaving ends the playground for everyone; a guest just steps out.
export const leavePlayground = async (gid, uid, isHost) => {
  try {
    await deleteDoc(doc(peersCol(gid), uid)).catch(() => {});
    if (isHost) {
      const peers = await getDocs(peersCol(gid)).catch(() => null);
      await Promise.all((peers?.docs || []).map((d) => deleteDoc(d.ref).catch(() => {})));
      await deleteDoc(liveRef(gid));
    } else {
      await updateDoc(liveRef(gid), { participantUids: arrayRemove(uid) });
    }
  } catch (e) {
    console.error("leave playground", e.message);
  }
};

// Signalling channel for the P2P mesh, backed by Firestore.
export const makeSignaling = (gid, uid, sid) => {
  let peerCache = [];
  return {
    async join(presence) {
      await setDoc(doc(peersCol(gid), uid), { ...presence, sid, joinedAt: serverTimestamp() });
    },
    update(partial) {
      updateDoc(doc(peersCol(gid), uid), partial).catch(() => {});
    },
    async leave() {
      /* the room component calls leavePlayground() */
    },
    onPresence(cb) {
      return onSnapshot(peersCol(gid), (snap) => {
        peerCache = snap.docs.map((d) => ({ uid: d.id, ...d.data() })).filter((p) => p.sid === sid);
        cb(peerCache);
      });
    },
    send(to, msg) {
      addDoc(signalsCol(gid), { sid, from: uid, to, m: JSON.stringify(msg), ts: serverTimestamp() }).catch((e) =>
        console.error("signal", e.message)
      );
    },
    onSignal(cb) {
      return onSnapshot(query(signalsCol(gid), where("to", "==", uid)), (snap) => {
        const added = snap.docChanges().filter((c) => c.type === "added");
        // offer before its candidates: oldest first
        added.sort((a, b) => (a.doc.data({ serverTimestamps: "estimate" }).ts?.toMillis?.() ?? 0) -
          (b.doc.data({ serverTimestamps: "estimate" }).ts?.toMillis?.() ?? 0));
        for (const c of added) {
          const d = c.doc.data();
          deleteDoc(c.doc.ref).catch(() => {});
          if (d.sid !== sid) continue; // leftover from an older session
          try { cb(d.from, JSON.parse(d.m)); } catch { /* malformed */ }
        }
      });
    },
  };
};

export const PLAYGROUND_LIMIT = MAX_PLAYGROUND_PEOPLE;
