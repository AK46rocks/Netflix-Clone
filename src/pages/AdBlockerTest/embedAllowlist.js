// Only embeds from services that publish embeddable players, plus this site / localhost, can be loaded
// into the "Real embed" tester. Everything else is rejected.
export const ALLOWED_HOSTS_LABEL = "youtube.com, youtube-nocookie.com, youtu.be, vimeo.com, player.vimeo.com, localhost / 127.0.0.1, and this site's own domain";

const YT = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
const VIMEO = new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"]);
const LOCAL = new Set(["localhost", "127.0.0.1"]);

// Returns { ok: true, src, label } with the embeddable address, or { ok: false, error }.
export const resolveEmbed = (input, ownHost = typeof window !== "undefined" ? window.location.hostname : "") => {
  const raw = (input || "").trim();
  if (!raw) return { ok: false, error: "Paste a video URL first." };
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
  } catch {
    return { ok: false, error: "That doesn't look like a valid URL." };
  }
  if (!/^https?:$/.test(u.protocol)) return { ok: false, error: "Only http(s) URLs are allowed." };
  const host = u.hostname.toLowerCase();
  const id = /^[\w-]{6,20}$/;

  if (YT.has(host)) {
    let v = null;
    if (u.pathname === "/watch") v = u.searchParams.get("v");
    else if (/^\/(embed|shorts|live)\//.test(u.pathname)) v = u.pathname.split("/")[2];
    if (v && id.test(v)) return { ok: true, label: "YouTube", src: `https://www.youtube-nocookie.com/embed/${v}` };
    return { ok: false, error: "That YouTube link has no video id. Use a watch?v=… or /embed/… link." };
  }
  if (host === "youtu.be") {
    const v = u.pathname.slice(1);
    if (id.test(v)) return { ok: true, label: "YouTube", src: `https://www.youtube-nocookie.com/embed/${v}` };
    return { ok: false, error: "That youtu.be link has no video id." };
  }
  if (VIMEO.has(host)) {
    const m = u.pathname.match(/(?:\/video)?\/(\d{5,})/);
    if (m) return { ok: true, label: "Vimeo", src: `https://player.vimeo.com/video/${m[1]}` };
    return { ok: false, error: "That Vimeo link has no numeric video id." };
  }
  if (LOCAL.has(host) || (ownHost && host === ownHost.toLowerCase())) {
    return { ok: true, label: "Your own page", src: u.href };
  }
  return { ok: false, error: `“${host}” isn't on the allow-list. Allowed: ${ALLOWED_HOSTS_LABEL}.` };
};
