import React, { useState } from "react";
import { ALLOWED_HOSTS_LABEL, resolveEmbed } from "./embedAllowList";

const TOKENS = [
  ["allow-scripts", "Run scripts", "Without this nothing interactive works."],
  ["allow-same-origin", "Keep its own origin", "Lets the player use cookies/storage. Most players break without it."],
  ["allow-presentation", "Presentation / fullscreen API", "Needed by some players for fullscreen."],
  ["allow-popups", "Allow popups", "The usual ad vector. Leave off to block window.open and target=_blank."],
  ["allow-popups-to-escape-sandbox", "Popups escape sandbox", "Popups would run unsandboxed. Only matters with 'Allow popups' on."],
  ["allow-forms", "Allow forms", "Form submissions."],
  ["allow-top-navigation-by-user-activation", "Top navigation on click", "Lets a click navigate YOUR page away (redirect ads)."],
];

const PRESETS = {
  strict: ["allow-scripts"],
  typical: ["allow-scripts", "allow-same-origin", "allow-presentation"],
  permissive: TOKENS.map(([t]) => t),
};

const EmbedTester = () => {
  const [input, setInput] = useState("");
  const [embed, setEmbed] = useState(null);
  const [error, setError] = useState("");
  const [useSandbox, setUseSandbox] = useState(true);
  const [tokens, setTokens] = useState(PRESETS.typical);
  const [fullscreen, setFullscreen] = useState(true);
  const [status, setStatus] = useState("");
  const [key, setKey] = useState(0);

  const load = (e) => {
    e?.preventDefault();
    const r = resolveEmbed(input);
    if (!r.ok) { setEmbed(null); setError(r.error); setStatus(""); return; }
    setError(""); setEmbed(r); setStatus("loading…"); setKey((k) => k + 1);
  };

  const applyPreset = (presetTokens) => {
    setUseSandbox(true);
    setTokens(presetTokens);
  };

  const toggle = (t) => {
    setUseSandbox(true);
    setTokens((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  };

  const sandbox = useSandbox ? tokens.join(" ") : undefined;

  return (
    <div className="abt__embed">
      <form className="abt__embedForm" onSubmit={load}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Paste any http(s) URL (YouTube, Vimeo, player page, or site)"
          aria-label="Embed URL"
        />
        <button type="submit">Load</button>
      </form>
      <p className="abt__hint">
        Mode: {ALLOWED_HOSTS_LABEL}. Sites sending X-Frame-Options or CSP frame-ancestors may still refuse to frame.
      </p>
      {error && <p className="abt__err">{error}</p>}

      <div className="abt__grid">
        <section>
          <div className="abt__presets">
            <span>Sandbox presets:</span>
            <button type="button" onClick={() => applyPreset(PRESETS.strict)}>Strict</button>
            <button type="button" onClick={() => applyPreset(PRESETS.typical)}>Typical player</button>
            <button type="button" onClick={() => applyPreset(PRESETS.permissive)}>Permissive</button>
            <button type="button" onClick={() => setUseSandbox(false)}>No sandbox (other layers)</button>
            <button type="button" className="abt__run" onClick={() => embed && (setStatus("loading…"), setKey((k) => k + 1))}>↻ Reload</button>
          </div>
          {embed ? (
            <iframe
              key={`${key}-${useSandbox}-${sandbox ?? "none"}-${fullscreen}`}
              title="embed under test"
              className="abt__frame"
              src={embed.src}
              sandbox={sandbox}
              allow={fullscreen ? "fullscreen; picture-in-picture; encrypted-media" : ""}
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setStatus("page loaded (this only means the frame finished loading, not that the video plays)")}
            />
          ) : (
            <div className="abt__frame abt__frame--empty">Paste a link above and press Load.</div>
          )}
          {embed && (
            <p className="abt__tip">
              <b>{embed.label}</b> → <code>{embed.src}</code><br />
              {status}
            </p>
          )}
        </section>

        <aside className="abt__side">
          <h2>Sandbox permissions</h2>
          <label className="abt__layer">
            <input type="checkbox" checked={useSandbox} onChange={() => setUseSandbox((s) => !s)} />
            <span><strong>Enable sandbox attribute</strong><em>Uncheck to omit <code>sandbox</code> completely (No sandbox mode).</em></span>
          </label>
          {TOKENS.map(([t, label, help]) => (
            <label key={t} className="abt__layer">
              <input
                type="checkbox"
                checked={useSandbox && tokens.includes(t)}
                disabled={!useSandbox}
                onChange={() => toggle(t)}
              />
              <span><strong>{label}</strong><em>{help}</em></span>
            </label>
          ))}
          <label className="abt__layer">
            <input type="checkbox" checked={fullscreen} onChange={() => setFullscreen((f) => !f)} />
            <span><strong>allow="fullscreen …"</strong><em>Permissions-policy attribute for fullscreen, picture-in-picture, DRM.</em></span>
          </label>
          <p className="abt__hint">
            Current: <code>{useSandbox ? `sandbox="${sandbox || "(everything blocked)"}"` : "sandbox omitted (disabled)"}</code>
          </p>
          {!useSandbox && (
            <p className="abt__hint">
              Note: CSP, in-page guard, cosmetic sweeper, and Navigation API layers cannot be injected into cross-origin embeds—only <code>allow</code> and <code>referrerPolicy</code> remain active here.
            </p>
          )}
        </aside>
      </div>

      <section className="abt__notes">
        <h2>What to expect</h2>
        <ul>
          <li>Change a permission and the frame reloads, so you can see exactly which one a player needs. "Strict" usually leaves a blank or error player; "Typical" is what most embeds need.</li>
          <li><b>No sandbox (other layers)</b> omits the <code>sandbox</code> attribute completely—it does <em>not</em> pass <code>sandbox=""</code> (which would lock everything down). With <code>sandbox</code> omitted, the iframe keeps normal browser privileges for popups, forms, scripts, and navigation.</li>
          <li>The CSP and in-page guard layers from the other tab still can't be applied to third-party cross-origin frames because they must run inside the framed document itself.</li>
        </ul>
      </section>
    </div>
  );
};

export default EmbedTester;