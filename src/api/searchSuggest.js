import Fuse from "fuse.js";
import instance from "./axios";
import { API_KEY } from "./request";

const MAX_SUGGESTIONS = 6;
const cache = new Map(); // query -> { items, approximate } so repeating a search costs nothing

const isTitle = (r) => r.media_type === "movie" || r.media_type === "tv";
const keyOf = (r) => `${r.media_type}-${r.id}`;

const searchOnce = async (term, signal) => {
  const { data } = await instance.get("search/multi", {
    params: { api_key: API_KEY, language: "en-US", query: term, page: 1, include_adult: false },
    signal,
  });
  return (data?.results || []).filter(isTitle);
};

// Shorter versions of the query. TMDB matches whole words / word starts, so a typo near the end
// ("intersteller") still finds the title once we cut back to a clean prefix ("interstell").
const fallbackQueries = (q) => {
  const variants = [q.slice(0, -1), q.slice(0, -2), q.slice(0, Math.max(3, Math.ceil(q.length * 0.6)))];
  return [...new Set(variants.map((v) => v.trim()))].filter((v) => v.length >= 3 && v !== q);
};

/**
 * Returns { items, approximate }.
 * 1. Ask TMDB for the exact text.
 * 2. If that gives fewer than 3 titles, also ask for shorter prefixes and merge everything.
 * 3. Re-rank the merged candidates with Fuse.js (typo-tolerant), so the closest spelling wins.
 */
export const fetchSuggestions = async (query, signal) => {
  const q = query.trim();
  if (q.length < 2) return { items: [], approximate: false };
  const cacheKey = q.toLowerCase();
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  let results = await searchOnce(q, signal);
  let approximate = false;

  if (results.length < 3 && q.length >= 4) {
    const extra = await Promise.all(fallbackQueries(q).map((v) => searchOnce(v, signal).catch(() => [])));
    const merged = new Map(results.map((r) => [keyOf(r), r]));
    extra.flat().forEach((r) => merged.has(keyOf(r)) || merged.set(keyOf(r), r));

    const fuse = new Fuse([...merged.values()], {
      keys: ["title", "name", "original_title", "original_name"],
      threshold: 0.45,        // 0 = exact only, 1 = anything; 0.45 forgives ~2 wrong letters
      ignoreLocation: true,
      includeScore: true,
    });
    const ranked = fuse.search(q).map((m) => m.item);
    approximate = ranked.length > 0 && results.length === 0;
    results = ranked.length ? ranked : results;
  }

  const items = results
    .filter((r) => r.poster_path)
    .slice(0, MAX_SUGGESTIONS)
    .map((r) => ({
      id: r.id,
      media_type: r.media_type,
      title: r.title || r.name,
      year: (r.release_date || r.first_air_date || "").slice(0, 4),
      poster: `https://image.tmdb.org/t/p/w92${r.poster_path}`,
    }));

  const value = { items, approximate };
  cache.set(cacheKey, value);
  return value;
};
