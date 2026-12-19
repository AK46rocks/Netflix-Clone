import React, { useEffect, useMemo, useRef, useState } from "react";
import Navbar from "../../components/Navbar/Navbar";
import { DEFAULT_FILTERS, parseFilters } from "./filterEngine";
import { buildSrcdoc } from "./hostilePage";
import EmbedTester from "./EmbedTester";
import "./AdBlockerTest.css";

const LAYERS = [
  { key: "sandbox", label: "iframe sandbox", help: "sandbox=\"allow-scripts\" — no popups, no top-level navigation, no parent access." },
  { key: "csp", label: "Content-Security-Policy", help: "frame-src / object-src none, connect-src limited to allow-listed hosts, img-src without https." },
  { key: "guard", label: "In-page guard + filters", help: "Patches window.open, fetch, XHR, sendBeacon, img/iframe/script src and link clicks against the filter list." },
  { key: "cosmetic", label: "Cosmetic rules + sweeper", help: "##selector hiding plus a MutationObserver that removes full-screen overlays." },
  { key: "navigation", label: "Navigation API guard", help: "Cancels navigations away from the page (Chromium only)." },
];

const CHECKS = [
  ["net-fetch", "Tracker via fetch", "blocked"],
  ["net-xhr", "Tracker via XHR", "blocked"],
  ["net-beacon", "Tracker via sendBeacon", "blocked"],
  ["net-img", "Tracking pixel (img)", "blocked"],
  ["ad-iframe", "Injected ad iframe", "blocked"],
  ["overlay-rule", "Ad banner (cosmetic rule)", "blocked"],
  ["overlay-heuristic", "Full-screen overlay (random class)", "blocked"],
  ["popup", "Popup on click", "blocked"],
  ["top-nav", "Hijack of the parent page URL", "blocked"],
  ["legit", "Legitimate request (must still work)", "allowed"],
];

const PRESETS = {
  none: { sandbox: false, csp: false, guard: false, cosmetic: false, navigation: false },
  sandbox: { sandbox: true, csp: false, guard: false, cosmetic: false, navigation: false },
  full: { sandbox: true, csp: true, guard: true, cosmetic: true, navigation: true },
};

const AdBlockerTest = () => {
  const [layers, setLayers] = useState(PRESETS.full);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [tab, setTab] = useState("hostile");
  const [run, setRun] = useState(0);
  const [results, setResults] = useState({});
  const [events, setEvents] = useState([]);
  const frameRef = useRef(null);
  const homeHash = useRef(window.location.hash);

  const rules = useMemo(() => parseFilters(filters), [filters]);
  const srcdoc = useMemo(() => buildSrcdoc({ rules, layers }), [rules, layers, run]);

  useEffect(() => {
    setResults({});
    setEvents([]);
  }, [srcdoc]);

  useEffect(() => {
    const onMessage = (e) => {
      if (e.source !== frameRef.current?.contentWindow || !e.data?.__adtest) return;
      const { kind, detail } = e.data;
      if (kind === "result") setResults((r) => ({ ...r, [detail.id]: detail }));
      else if (kind !== "ready") setEvents((ev) => [...ev.slice(-199), { kind, ...detail, t: new Date().toLocaleTimeString() }]);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // the "parent hijack" check only changes the hash; put it back so the test can be repeated
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === "#hijacked-by-ad") {
        setEvents((ev) => [...ev, { kind: "leak", what: "parent URL changed", url: "#hijacked-by-ad", t: new Date().toLocaleTimeString() }]);
        history.replaceState(null, "", window.location.pathname + window.location.search + homeHash.current);
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const toggle = (key) => setLayers((l) => ({ ...l, [key]: !l[key] }));
  const done = CHECKS.filter(([id]) => results[id]).length;
  const passed = CHECKS.filter(([id, , want]) => results[id]?.status === want).length;

  return (
    <div className="abt">
      <Navbar />
      <div className="abt__wrap">
        <header className="abt__head">
          <h1>Ad-blocker test bench</h1>
          <p>
            A fake player page misbehaves like a hostile embed — popups, overlays, trackers, redirects — using only
            fictional <code>.invalid</code> hosts. Switch protection layers on and off and watch what gets through.
            Nothing here loads any real streaming site.
          </p>
        </header>

        <div className="abt__tabs">
          <button className={tab === "hostile" ? "on" : ""} onClick={() => setTab("hostile")}>Hostile test page</button>
          <button className={tab === "embed" ? "on" : ""} onClick={() => setTab("embed")}>Real embed (YouTube / Vimeo)</button>
        </div>
        {tab === "embed" && <EmbedTester />}
        <div className="abt__grid" hidden={tab !== "hostile"}>
          <section className="abt__stage">
            <div className="abt__presets">
              <span>Presets:</span>
              <button onClick={() => setLayers(PRESETS.none)}>No protection</button>
              <button onClick={() => setLayers(PRESETS.sandbox)}>Sandbox only</button>
              <button onClick={() => setLayers(PRESETS.full)}>All layers</button>
              <button className="abt__run" onClick={() => setRun((n) => n + 1)}>↻ Reload test</button>
            </div>
            <iframe
              key={run + srcdoc.length}
              ref={frameRef}
              title="hostile test page"
              className="abt__frame"
              srcDoc={srcdoc}
              sandbox={layers.sandbox ? "allow-scripts" : undefined}
            />
            <p className="abt__tip">Click inside the frame (play button or an overlay ad) to trigger the popup test.</p>
          </section>

          <aside className="abt__side">
            <h2>Protection layers</h2>
            {LAYERS.map((l) => (
              <label key={l.key} className="abt__layer">
                <input type="checkbox" checked={layers[l.key]} onChange={() => toggle(l.key)} />
                <span><strong>{l.label}</strong><em>{l.help}</em></span>
              </label>
            ))}
            <h2>Filter list <small>(edit, then it re-runs)</small></h2>
            <textarea value={filters} onChange={(e) => setFilters(e.target.value)} spellCheck={false} rows={11} />
          </aside>
        </div>

        <section className="abt__results" hidden={tab !== "hostile"}>
          <h2>Results <small>{passed}/{CHECKS.length} as expected{done < CHECKS.length ? ` · ${CHECKS.length - done} pending` : ""}</small></h2>
          <table>
            <tbody>
              {CHECKS.map(([id, label, want]) => {
                const r = results[id];
                const ok = r && r.status === want;
                return (
                  <tr key={id} className={!r ? "pending" : ok ? "ok" : "bad"}>
                    <td>{label}</td>
                    <td className="abt__status">{r ? r.status : "…"}</td>
                    <td className="abt__note">{r ? r.note : id === "popup" ? "waiting for a click inside the frame" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className="abt__log" hidden={tab !== "hostile"}>
          <h2>Block log <small>{events.length} events</small></h2>
          <div className="abt__events">
            {events.length === 0 && <p>Nothing yet.</p>}
            {events.map((e, i) => (
              <div key={i} className={`abt__ev abt__ev--${e.kind}`}>
                <span>{e.t}</span>
                <b>{e.kind === "blocked" ? "BLOCKED" : e.kind === "csp" ? "CSP" : e.kind === "leak" ? "LEAK" : e.kind}</b>
                <span>{e.what || e.directive}</span>
                <code>{e.url}</code>
                {e.rule && <em>{e.rule}</em>}
              </div>
            ))}
          </div>
        </section>

        <section className="abt__notes">
          <h2>What this can and can't do</h2>
          <ul>
            <li>The guard, filters and sweeper work here because this page <em>authors</em> the iframe document. A normal web page cannot inject scripts into, or intercept the network requests of, a cross-origin iframe it did not write.</li>
            <li>For third-party embeds a browser only has <strong>sandbox</strong> and <strong>CSP</strong> (and the CSP <code>csp=</code> attribute is Chromium-only). Network-level blocking needs a native webview (desktop/mobile) or a browser extension.</li>
            <li>The sandbox is what stops popups and parent hijacking for real; the in-page guard can only report them.</li>
          </ul>
        </section>
      </div>
    </div>
  );
};

export default AdBlockerTest;
