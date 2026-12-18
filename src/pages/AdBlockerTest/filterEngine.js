// Minimal uBlock-style filter engine (our own implementation of the idea used by
// ad-blockers: network rules + cosmetic rules). Supported syntax:
//   ||host.tld^        block that host and its subdomains (suffix match, never substring)
//   @@||host.tld^      exception: never block that host
//   /fragment/         block any URL containing the fragment (path pattern)
//   ##.selector        hide elements matching a CSS selector
//   ! comment
export const DEFAULT_FILTERS = `! Network rules (hosts below are fictional .invalid names)
||ads.example.invalid^
||tracker.example.invalid^
/popunder/
! Exception: the page's legitimate API/CDN must keep working
@@||cdn.example.invalid^
! Cosmetic rules
##.ad-banner
##.sponsored
##[data-ad]
`;

export const parseFilters = (text) => {
  const rules = { block: [], allow: [], paths: [], cosmetic: [] };
  for (const raw of (text || "").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("!")) continue;
    if (line.startsWith("##")) rules.cosmetic.push(line.slice(2));
    else if (line.startsWith("@@||")) rules.allow.push(line.slice(4).replace(/\^$/, "").toLowerCase());
    else if (line.startsWith("||")) rules.block.push(line.slice(2).replace(/\^$/, "").toLowerCase());
    else if (line.length > 2 && line.startsWith("/") && line.endsWith("/")) rules.paths.push(line.slice(1, -1));
  }
  return rules;
};

const hostMatches = (host, rule) => host === rule || host.endsWith("." + rule);

// Returns { blocked: boolean, rule?: string }. Exceptions win over blocks.
export const matchUrl = (rules, url, base = "https://page.invalid/") => {
  let u;
  try {
    u = new URL(url, base);
  } catch {
    return { blocked: false };
  }
  if (!/^https?:$/.test(u.protocol)) return { blocked: false };
  const host = u.hostname.toLowerCase();
  if (rules.allow.some((r) => hostMatches(host, r))) return { blocked: false };
  const hit = rules.block.find((r) => hostMatches(host, r));
  if (hit) return { blocked: true, rule: "||" + hit + "^" };
  const p = rules.paths.find((frag) => (u.pathname + u.search).includes(frag));
  if (p) return { blocked: true, rule: "/" + p + "/" };
  return { blocked: false };
};

// Hosts the page may talk to: used to build a restrictive CSP connect-src.
export const allowedHosts = (rules) => rules.allow.map((h) => "https://" + h);
