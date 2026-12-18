// In-page guard. It runs INSIDE the iframe document (injected first, before any other script),
// which only works because we author that document (srcdoc). A cross-origin provider page
// cannot be reached from the outside by a normal web page.
// Written as a function so it can be serialised with .toString() into the srcdoc.
export function guard(cfg) {
  const { rules, layers } = cfg;
  const send = (kind, detail) => parent.postMessage({ __adtest: true, kind, detail }, "*");

  const hostMatches = (h, r) => h === r || h.endsWith("." + r);
  const match = (url) => {
    let u;
    try { u = new URL(url, location.href); } catch { return null; }
    if (!/^https?:$/.test(u.protocol)) return null;
    const h = u.hostname.toLowerCase();
    if (rules.allow.some((r) => hostMatches(h, r))) return null;
    const b = rules.block.find((r) => hostMatches(h, r));
    if (b) return "||" + b + "^";
    const p = rules.paths.find((f) => (u.pathname + u.search).includes(f));
    return p ? "/" + p + "/" : null;
  };
  const blocked = (what, url, rule) => send("blocked", { what, url: String(url).slice(0, 120), rule });

  if (layers.guard) {
    // popups: always neutralised
    window.open = (url) => { blocked("window.open", url || "(blank)", "popup guard"); return null; };

    // network APIs
    const realFetch = window.fetch;
    window.fetch = function (input, init) {
      const url = typeof input === "string" ? input : input.url;
      const rule = match(url);
      if (rule) { blocked("fetch", url, rule); const e = new TypeError("Blocked by filter"); e.name = "BlockedByFilter"; return Promise.reject(e); }
      return realFetch.apply(this, arguments);
    };
    const realOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, url) {
      const rule = match(url);
      if (rule) { blocked("XMLHttpRequest", url, rule); this.__blocked = true; arguments[1] = "about:blank"; }
      return realOpen.apply(this, arguments);
    };
    const realSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () {
      if (this.__blocked) { const e = new Error("Blocked by filter"); e.name = "BlockedByFilter"; throw e; }
      return realSend.apply(this, arguments);
    };
    if (navigator.sendBeacon) {
      const realBeacon = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = (url, data) => {
        const rule = match(url);
        if (rule) { blocked("sendBeacon", url, rule); return false; }
        return realBeacon(url, data);
      };
    }

    // elements that load things: stop the request before it is made
    const guardSrc = (proto, prop, label) => {
      const d = Object.getOwnPropertyDescriptor(proto, prop);
      if (!d || !d.set) return;
      Object.defineProperty(proto, prop, {
        ...d,
        set(v) {
          const rule = match(v);
          if (rule) { blocked(label, v, rule); return; }
          d.set.call(this, v);
        },
      });
    };
    guardSrc(HTMLImageElement.prototype, "src", "img.src");
    guardSrc(HTMLIFrameElement.prototype, "src", "iframe.src");
    guardSrc(HTMLScriptElement.prototype, "src", "script.src");
    const realSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (n, v) {
      if (/^(src|href)$/i.test(n) && /^(img|iframe|script|a)$/i.test(this.tagName)) {
        const rule = match(v);
        if (rule && !/^a$/i.test(this.tagName)) { blocked(this.tagName.toLowerCase() + "." + n, v, rule); return; }
      }
      return realSetAttr.call(this, n, v);
    };
    // links to blocked hosts / new-tab links never navigate
    document.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest("a[href]");
      if (!a) return;
      const rule = match(a.href);
      if (rule || (a.target === "_blank" && match(a.href))) { e.preventDefault(); e.stopPropagation(); blocked("link click", a.href, rule); }
    }, true);
  }

  // Navigation API (Chromium): cancel navigations away from this document
  if (layers.navigation && window.navigation) {
    navigation.addEventListener("navigate", (e) => {
      if (e.destination.url !== location.href && e.cancelable) {
        e.preventDefault();
        blocked("navigation", e.destination.url, "navigation guard");
      }
    });
  }

  // cosmetic rules + sweeper for same-origin ads that have no network request to block
  if (layers.cosmetic) {
    const css = rules.cosmetic.length ? rules.cosmetic.join(",") + "{display:none!important}" : "";
    const style = document.createElement("style");
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);

    const looksLikeOverlay = (el) => {
      if (!(el instanceof HTMLElement) || el.dataset.player !== undefined) return false;
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" && cs.position !== "absolute") return false;
      const r = el.getBoundingClientRect();
      const covers = r.width >= innerWidth * 0.6 && r.height >= innerHeight * 0.6;
      return covers && parseInt(cs.zIndex || "0", 10) > 1000 && !el.closest("[data-player]");
    };
    const sweep = () => {
      let removed = 0;
      document.querySelectorAll("body *").forEach((el) => {
        if (el.matches && rules.cosmetic.some((s) => { try { return el.matches(s); } catch { return false; } })) {
          el.remove(); removed++; blocked("cosmetic", el.className || el.tagName, "##rule");
        } else if (looksLikeOverlay(el)) {
          el.remove(); removed++; blocked("overlay", el.className || el.tagName, "overlay heuristic");
        } else if (el.tagName === "IFRAME" && match(el.src)) {
          el.remove(); removed++; blocked("iframe", el.src, "sweeper");
        }
      });
      return removed;
    };
    const start = () => {
      sweep();
      new MutationObserver(sweep).observe(document.documentElement, { childList: true, subtree: true, attributes: true });
      setInterval(sweep, 1000);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  }

  document.addEventListener("securitypolicyviolation", (e) =>
    send("csp", { directive: e.violatedDirective, url: String(e.blockedURI).slice(0, 120) }));
}
