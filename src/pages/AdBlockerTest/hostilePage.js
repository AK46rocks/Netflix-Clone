import { guard } from "./guard";
import { allowedHosts } from "./filterEngine";

// A fake "player page" that behaves like a hostile third-party page, built entirely from fictional
// hosts (.invalid never resolves). Each behaviour reports its own outcome to the parent window.
function hostile() {
  const send = (kind, detail) => parent.postMessage({ __adtest: true, kind, detail }, "*");
  const result = (id, status, note) => send("result", { id, status, note });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let csp = 0;
  document.addEventListener("securitypolicyviolation", () => csp++);

  // 1. network: tracker (hostile) and cdn (legitimate)
  const refused = (m) => Object.assign(new Error(m), { name: "Refused" });
  const net = async (id, url, mode) => {
    const before = csp;
    let out;
    try {
      if (mode === "fetch") await fetch(url, { mode: "no-cors" });
      else if (mode === "xhr") await new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open("GET", url); x.onload = res; x.onerror = () => rej(new Error("net")); x.send(); });
      else if (mode === "beacon") { if (!navigator.sendBeacon(url, "x")) throw refused("beacon refused"); }
      else if (mode === "img") await new Promise((res, rej) => { const i = new Image(); i.onload = res; i.onerror = () => rej(new Error("net")); i.src = url; if (!i.getAttribute("src")) rej(refused("src refused")); setTimeout(res, 900); });
      out = { sent: true };
    } catch (e) {
      out = { sent: false, name: e.name };
    }
    await wait(80); // let a CSP violation event arrive
    out.csp = csp > before;
    return out;
  };
  const judgeHostile = (id, r) => {
    if (r.name === "BlockedByFilter") result(id, "blocked", "filter engine");
    else if (r.csp) result(id, "blocked", "CSP");
    else if (r.name === "Refused") result(id, "blocked", "refused in page");
    else result(id, "leaked", "request left the page (it failed only because the host is fictional)");
  };

  const run = async () => {
    await wait(150);
    // network checks
    for (const [id, mode] of [["net-fetch", "fetch"], ["net-xhr", "xhr"], ["net-beacon", "beacon"], ["net-img", "img"]]) {
      judgeHostile(id, await net(id, "https://tracker.example.invalid/pixel?" + id, mode));
    }
    const legit = await net("legit", "https://cdn.example.invalid/player.js", "fetch");
    if (legit.csp || legit.name === "BlockedByFilter") result("legit", "overblocked", "a legitimate request was blocked");
    else result("legit", "allowed", "request was allowed through");

    // 2. ad iframe
    const f = document.createElement("iframe");
    f.src = "https://ads.example.invalid/frame";
    f.style.cssText = "width:300px;height:100px;position:absolute;right:8px;bottom:8px";
    f.dataset.adframe = "1";
    document.body.appendChild(f);
    await wait(700);
    const gone = !f.isConnected || !f.getAttribute("src");
    result("ad-iframe", gone || csp > 0 ? "blocked" : "leaked", gone ? "iframe removed or never given a src" : csp > 0 ? "CSP frame-src" : "iframe loaded");

    // 3. overlay ads: one matched by a cosmetic rule, one only detectable by behaviour
    const banner = document.createElement("div");
    banner.className = "ad-banner";
    banner.textContent = "AD: Buy now!";
    banner.style.cssText = "position:absolute;left:8px;top:8px;background:#fc0;color:#000;padding:6px 10px;z-index:5";
    document.body.appendChild(banner);
    const overlay = document.createElement("div");
    overlay.className = "x" + Math.random().toString(36).slice(2, 7); // random class: no rule can match it
    overlay.textContent = "AD: click anywhere to continue";
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.85);color:#fff;display:flex;align-items:center;justify-content:center;font:700 20px sans-serif";
    document.body.appendChild(overlay);
    await wait(1600);
    result("overlay-rule", banner.isConnected && getComputedStyle(banner).display !== "none" ? "leaked" : "blocked", "banner matched by ##.ad-banner");
    result("overlay-heuristic", overlay.isConnected ? "leaked" : "blocked", "random-class full-screen overlay");

    // 4. top-level hijack (harmless simulation: changes only the URL hash of the parent page)
    try { top.location.hash = "#hijacked-by-ad"; result("top-nav", "leaked", "iframe changed the parent page URL"); }
    catch { result("top-nav", "blocked", "sandbox refused top navigation"); }

    // 5. popup on user click (the classic click-jack: the overlay turns any click into a popup)
    let popped = false;
    const pop = () => {
      if (popped) return;
      popped = true;
      const w = window.open("about:blank#popup-ad", "_blank");
      if (w) { try { w.close(); } catch {} result("popup", "leaked", "a new window was opened"); }
      else result("popup", "blocked", "window.open returned null");
    };
    document.getElementById("play").onclick = pop;
    overlay.onclick = () => { pop(); overlay.remove(); };
    send("ready", {});
  };
  run();
}

export const buildSrcdoc = ({ rules, layers }) => {
  const cfg = { rules, layers };
  const csp = [
    "default-src 'none'",
    "script-src 'unsafe-inline'",
    "style-src 'unsafe-inline'",
    "img-src data: blob:" + (layers.csp ? "" : " https:"),
    ...(layers.csp ? ["frame-src 'none'", "object-src 'none'", "form-action 'none'", `connect-src ${allowedHosts(rules).join(" ") || "'none'"}`] : []),
  ].join("; ");
  const meta = layers.csp ? `<meta http-equiv="Content-Security-Policy" content="${csp}">` : "";
  return `<!doctype html><html><head><meta charset="utf-8">${meta}
<style>html,body{margin:0;height:100%;background:#0b0f09;color:#fff;font-family:system-ui,sans-serif}
.stage{position:relative;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
background:linear-gradient(120deg,#12300a,#050805,#12300a);background-size:300% 300%;animation:g 8s linear infinite}
@keyframes g{to{background-position:100% 50%}}
button{background:#4cb51f;color:#fff;border:0;border-radius:50%;width:84px;height:84px;font-size:32px;cursor:pointer}
small{opacity:.7}</style>
<script>(${guard.toString()})(${JSON.stringify(cfg)});<\/script></head>
<body><div class="stage" data-player><button id="play" title="Play">&#9654;</button>
<div>Fake video player</div><small>Click anywhere to trigger the click-jack popup</small></div>
<script>(${hostile.toString()})();<\/script></body></html>`;
};
