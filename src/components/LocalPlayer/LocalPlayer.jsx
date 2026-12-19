import React, { useEffect, useRef, useState } from "react";
import "./LocalPlayer.css";

// Plays a video file picked from the viewer's own computer. The file is read
// in the browser (File -> Movi) and never uploaded anywhere.
const LocalPlayer = ({ active }) => {
  const playerRef = useRef(null);
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [ready, setReady] = useState(false);

  // Load the player (and its WASM decoder) only when this section is used.
  useEffect(() => {
    if (!file || ready) return;
    import("movi-player/element/slim").then(() => setReady(true));
  }, [file, ready]);

  useEffect(() => {
    if (ready && file && playerRef.current) playerRef.current.src = file;
  }, [ready, file]);

  // Stop playback when the modal closes.
  useEffect(() => {
    if (!active) playerRef.current?.pause?.();
  }, [active]);

  const clear = () => {
    playerRef.current?.pause?.();
    setFile(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <section className="local-player">
      <div className="local-player__head">
        <h6>
          <i className="fa fa-folder-open" aria-hidden="true"></i> Play from this device
        </h6>
        <span>MKV, MP4, WebM, HEVC… stays on your PC, nothing is uploaded</span>
      </div>

      <div className="local-player__bar">
        <label className="local-player__pick">
          <input
            ref={inputRef}
            type="file"
            accept="video/*,.mkv,.mp4,.webm,.mov,.avi,.m4v"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          <i className="fa fa-file-video" aria-hidden="true"></i> Choose video file
        </label>
        {file && (
          <>
            <span className="local-player__name" title={file.name}>{file.name}</span>
            <button type="button" className="local-player__clear" onClick={clear}>
              <i className="fa fa-xmark" aria-hidden="true"></i> Remove
            </button>
          </>
        )}
      </div>

      {file && (
        <div className="local-player__stage">
          {ready ? (
            <movi-player
              ref={playerRef}
              controls="" wasmurl="/movi.wasm"
              playsinline=""
              objectfit="contain"
              themecolor="#4cb51f"
              style={{ width: "100%", height: "100%", display: "block" }}
            ></movi-player>
          ) : (
            <p className="local-player__loading">Loading player…</p>
          )}
        </div>
      )}
    </section>
  );
};

export default LocalPlayer;
