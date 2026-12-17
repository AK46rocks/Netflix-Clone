import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import db from "../firebase";

// users/{uid}/chats/{chatId}                  -> { title, createdAt, updatedAt }
// users/{uid}/chats/{chatId}/messages/{auto}  -> { role, text, items?, outro?, ts }
const chats = (uid) => collection(db, "users", uid, "chats");
const messages = (uid, chatId) => collection(db, "users", uid, "chats", chatId, "messages");

// Firestore rejects `undefined`; a JSON round-trip drops those keys
const clean = (obj) => JSON.parse(JSON.stringify(obj));

export const createChat = async (uid, firstMessage) => {
  const now = Date.now();
  const ref = await addDoc(chats(uid), {
    title: firstMessage.trim().slice(0, 60) || "New chat",
    createdAt: now,
    updatedAt: now,
  });
  return ref.id;
};

export const saveMessage = async (uid, chatId, message) => {
  const ts = Date.now();
  await addDoc(messages(uid, chatId), clean({ ...message, ts }));
  await updateDoc(doc(chats(uid), chatId), { updatedAt: ts });
};

export const subscribeChats = (uid, onChange, onError) =>
  onSnapshot(
    query(chats(uid), orderBy("updatedAt", "desc"), limit(30)),
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError
  );

export const loadMessages = async (uid, chatId) => {
  const snap = await getDocs(query(messages(uid, chatId), orderBy("ts"), limit(200)));
  return snap.docs.map((d) => d.data());
};

export const deleteChat = async (uid, chatId) => {
  // Firestore does not delete sub-collections with their parent, so remove the messages first
  const snap = await getDocs(messages(uid, chatId));
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = writeBatch(db);
    snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  const last = writeBatch(db);
  last.delete(doc(chats(uid), chatId));
  await last.commit();
};
