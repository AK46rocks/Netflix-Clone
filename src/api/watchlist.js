import { collection, deleteDoc, doc, onSnapshot, orderBy, query, setDoc } from "firebase/firestore";
import db from "../firebase";

// users/{uid}/watchlist/{media_type}-{id}   (movie and tv ids can collide, so the type is part of the key)
const col = (uid) => collection(db, "users", uid, "watchlist");
const keyOf = (mediaType, id) => `${mediaType}-${id}`;

// Store only what the list needs, not TMDB's whole response
const compact = (info, mediaType) => ({
  id: info.id,
  media_type: mediaType,
  title: info.title || null,
  name: info.name || null,
  poster_path: info.poster_path || null,
  backdrop_path: info.backdrop_path || null,
  vote_average: info.vote_average ?? null,
  release_date: info.release_date || null,
  first_air_date: info.first_air_date || null,
});

export const subscribeWatchlist = (uid, onChange, onError) =>
  onSnapshot(
    query(col(uid), orderBy("addedAt", "desc")),
    (snap) => onChange(snap.docs.map((d) => d.data())),
    onError
  );

export const addToWatchlist = (uid, info, mediaType) =>
  setDoc(doc(col(uid), keyOf(mediaType, info.id)), { ...compact(info, mediaType), addedAt: Date.now() });

export const removeFromWatchlist = (uid, mediaType, id) => deleteDoc(doc(col(uid), keyOf(mediaType, id)));

// One-time move of the old per-browser list (localStorage, keyed by TMDB id) into the user's account.
export const migrateLocalWatchlist = async (uid) => {
  const keys = Object.keys(localStorage).filter((k) => /^\d+$/.test(k));
  let moved = 0;
  for (const key of keys) {
    try {
      const item = JSON.parse(localStorage.getItem(key));
      const type = item?.media_type || (item?.seasons ? "tv" : "movie");
      if (item?.id && (item.title || item.name)) {
        await setDoc(doc(col(uid), keyOf(type, item.id)), { ...compact(item, type), addedAt: Date.now() - moved });
        moved += 1;
      }
      localStorage.removeItem(key); // only after it was saved (or was junk), so nothing is lost on failure
    } catch (e) {
      console.warn("watchlist migration skipped", key, e.message);
    }
  }
  return moved;
};
