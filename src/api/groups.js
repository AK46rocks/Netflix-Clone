import {
  addDoc, arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query,
  runTransaction, where, writeBatch,
} from "firebase/firestore";
import db from "../firebase";

export const MAX_OWNED_GROUPS = 3;
export const MAX_MEMBERS = 20;

const groupRef = (gid) => doc(db, "groups", gid);
const membersCol = (gid) => collection(db, "groups", gid, "members");
const messagesCol = (gid) => collection(db, "groups", gid, "messages");
const metaRef = (uid) => doc(db, "groupMeta", uid);
const inviteRef = (code) => doc(db, "invites", code);

// no look-alike characters (0/O, 1/I)
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const makeInviteCode = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
};

export const normalizeCode = (code) => (code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const friendly = (e) => {
  if (e?.code === "permission-denied") return new Error("You don't have permission to do that.");
  return e;
};

export const createGroup = async (uid, name, displayName) => {
  const meta = await getDoc(metaRef(uid));
  const owned = meta.exists() ? meta.data().owned : 0;
  if (owned >= MAX_OWNED_GROUPS) throw new Error(`You can own at most ${MAX_OWNED_GROUPS} groups.`);

  const ref = doc(collection(db, "groups"));
  const inviteCode = makeInviteCode();
  const batch = writeBatch(db);
  batch.set(metaRef(uid), { owned: owned + 1, lastGid: ref.id });
  batch.set(ref, { name: name.trim(), ownerUid: uid, inviteCode, memberUids: [uid], createdAt: Date.now() });
  batch.set(doc(membersCol(ref.id), uid), { displayName, role: "owner", code: inviteCode, joinedAt: Date.now() });
  batch.set(inviteRef(inviteCode), { gid: ref.id });
  try {
    await batch.commit();
  } catch (e) {
    throw friendly(e);
  }
  return ref.id;
};

export const joinGroup = async (uid, rawCode, displayName) => {
  const code = normalizeCode(rawCode);
  if (code.length < 6) throw new Error("That invite code doesn't look right.");
  let invite;
  try {
    invite = await getDoc(inviteRef(code));
  } catch (e) {
    throw friendly(e);
  }
  if (!invite.exists()) throw new Error("Invite code not found. Check it with whoever shared it.");
  const gid = invite.data().gid;

  // One batch: your member entry (carries the code) + adding your uid to the group.
  // The rules check the code, the 20-member cap, and that you only add yourself.
  const batch = writeBatch(db);
  batch.set(doc(membersCol(gid), uid), { displayName, role: "member", code, joinedAt: Date.now() });
  batch.update(groupRef(gid), { memberUids: arrayUnion(uid) });
  try {
    await batch.commit();
  } catch (e) {
    if (e?.code === "permission-denied") {
      throw new Error("Couldn't join. The code may be wrong, you may already be in, or the group is full (max 20).");
    }
    throw e;
  }
  return gid;
};

export const leaveGroup = async (uid, gid) => {
  const batch = writeBatch(db);
  batch.delete(doc(membersCol(gid), uid));
  batch.update(groupRef(gid), { memberUids: arrayRemove(uid) });
  await batch.commit().catch((e) => {
    throw friendly(e);
  });
};

export const deleteGroup = async (uid, gid, inviteCode) => {
  const del = async (snap) => {
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  };
  await del(await getDocs(messagesCol(gid)));
  await del(await getDocs(membersCol(gid)));
  // last batch: the group, its invite, and the owned-counter go together (the rules require that)
  await runTransaction(db, async (tx) => {
    const meta = await tx.get(metaRef(uid));
    const owned = meta.exists() ? meta.data().owned : 1;
    tx.delete(groupRef(gid));
    tx.delete(inviteRef(inviteCode));
    tx.set(metaRef(uid), { owned: Math.max(0, owned - 1), lastGid: gid });
  }).catch((e) => {
    throw friendly(e);
  });
};

export const subscribeMyGroups = (uid, onChange, onError) =>
  onSnapshot(
    query(collection(db, "groups"), where("memberUids", "array-contains", uid)),
    (snap) =>
      onChange(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      ),
    onError
  );

export const subscribeMembers = (gid, onChange, onError) =>
  onSnapshot(
    membersCol(gid),
    (snap) => onChange(snap.docs.map((d) => ({ uid: d.id, ...d.data() }))),
    onError
  );

// newest 100 messages, oldest first. Messages are never deleted, so older ones can be paged in later.
export const subscribeGroupMessages = (gid, onChange, onError) =>
  onSnapshot(
    query(messagesCol(gid), orderBy("ts", "desc"), limit(100)),
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse()),
    onError
  );

export const sendGroupText = (user, gid, text) =>
  addDoc(messagesCol(gid), {
    type: "text",
    text: text.trim(),
    senderUid: user.uid,
    senderName: user.displayName,
    ts: Date.now(),
  });

export const shareMovieToGroup = (user, gid, info, mediaType) =>
  addDoc(messagesCol(gid), {
    type: "movie",
    senderUid: user.uid,
    senderName: user.displayName,
    movie: {
      id: info.id,
      media_type: mediaType,
      title: info.title || info.name || "Untitled",
      year: (info.release_date || info.first_air_date || "").slice(0, 4) || null,
      poster_path: info.poster_path || null,
      rating: info.vote_average ? Math.round(info.vote_average * 10) / 10 : null,
    },
    ts: Date.now(),
  });
