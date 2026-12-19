import React, { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { userSelector } from "../../reducers/userSlice";
import {
  deleteGroup, leaveGroup, sendGroupText, subscribeGroupMessages, subscribeMembers, MAX_MEMBERS,
} from "../../api/groups";
import { subscribeLive } from "../../api/playground";
import PlaygroundRoom from "./PlaygroundRoom";
import "./Groups.css";

const IMG = "https://image.tmdb.org/t/p/w185";
const time = (ts) =>
  new Date(ts).toLocaleString([], { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });

export const MovieCard = ({ movie }) => (
  <a className="gx__movie" href={`/content/${movie.media_type}/${movie.id}`} target="_blank" rel="noopener noreferrer">
    {movie.poster_path ? (
      <img src={`${IMG}${movie.poster_path}`} alt={movie.title} loading="lazy" />
    ) : (
      <div className="gx__noPoster"><i className="fa fa-film" aria-hidden="true"></i></div>
    )}
    <div className="gx__movieBody">
      <strong>{movie.title}</strong>
      <span>
        {movie.media_type === "tv" ? "TV show" : "Movie"}
        {movie.year ? ` · ${movie.year}` : ""}
        {movie.rating ? ` · ★ ${movie.rating}` : ""}
      </span>
      <span className="gx__watch"><i className="fa fa-play" aria-hidden="true"></i> Watch</span>
    </div>
  </a>
);

const GroupChat = ({ group, onLeft }) => {
  const user = useSelector(userSelector);
  const [messages, setMessages] = useState(null);
  const [members, setMembers] = useState([]);
  const [text, setText] = useState("");
  const [showInfo, setShowInfo] = useState(false);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const [live, setLive] = useState(undefined); // undefined = loading, null = no playground, object = live
  const [view, setView] = useState("chat"); // "chat" | "playground"
  const [roomMounted, setRoomMounted] = useState(false); // keeps a joined call alive while you read the chat
  const bottomRef = useRef(null);
  const isOwner = group.ownerUid === user.uid;

  useEffect(() => {
    setMessages(null);
    setShowInfo(false);
    setLive(undefined);
    setView("chat");
    setRoomMounted(false);
    const off1 = subscribeGroupMessages(group.id, setMessages, (e) => setError(e.message));
    const off2 = subscribeMembers(group.id, setMembers, () => {});
    const off3 = subscribeLive(group.id, setLive, () => setLive(null));
    return () => { off1(); off2(); off3(); };
  }, [group.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText("");
    try {
      await sendGroupText({ uid: user.uid, displayName: user.displayName || "Member" }, group.id, value);
    } catch (err) {
      setText(value);
      setError("Couldn't send: " + err.message);
    }
  };

  const copy = async (what, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      window.prompt("Copy this:", value);
    }
  };

  const leave = async () => {
    const msg = isOwner
      ? `Delete "${group.name}" for everyone? All messages will be removed. This can't be undone.`
      : `Leave "${group.name}"?`;
    if (!window.confirm(msg)) return;
    try {
      if (isOwner) await deleteGroup(user.uid, group.id, group.inviteCode);
      else await leaveGroup(user.uid, group.id);
      onLeft();
    } catch (err) {
      setError(err.message);
    }
  };

  const link = `${window.location.origin}/groups?join=${group.inviteCode}`;

  return (
    <div className="gx__chat">
      <div className="gx__head">
        <div>
          <h2>{group.name}</h2>
          <button className="gx__linkBtn" onClick={() => setShowInfo((v) => !v)}>
            {group.memberUids.length} / {MAX_MEMBERS} members {showInfo ? "▴" : "▾"}
          </button>
        </div>
        <button
          className="gx__playBtn"
          onClick={() => { setRoomMounted(true); setView(view === "playground" ? "chat" : "playground"); }}
        >
          {live ? <span className="pg__dot" /> : <i className="fa fa-couch" aria-hidden="true"></i>}
          {view === "playground" ? "Back to chat" : live ? `Playground · live` : "Playground"}
        </button>
      </div>

      {showInfo && (
        <div className="gx__info">
          <div className="gx__invite">
            <span>Invite code</span>
            <code>{group.inviteCode}</code>
            <button onClick={() => copy("code", group.inviteCode)}>{copied === "code" ? "Copied" : "Copy code"}</button>
            <button onClick={() => copy("link", link)}>{copied === "link" ? "Copied" : "Copy link"}</button>
          </div>
          <ul className="gx__members">
            {members.map((m) => (
              <li key={m.uid}>
                <span className="gx__avatar">{(m.displayName || "?").charAt(0).toUpperCase()}</span>
                {m.displayName}{m.uid === user.uid ? " (you)" : ""}
                {m.role === "owner" && <em>owner</em>}
              </li>
            ))}
          </ul>
          <button className="gx__danger" onClick={leave}>{isOwner ? "Delete group" : "Leave group"}</button>
        </div>
      )}

      {roomMounted && (
        <div style={{ display: view === "playground" ? "flex" : "none", flexDirection: "column", flex: 1, minHeight: 0 }}>
          <PlaygroundRoom group={group} user={user} live={live === undefined ? null : live} />
        </div>
      )}

      <div className="gx__messages" style={view === "playground" ? { display: "none" } : undefined}>
        {messages === null && <p className="gx__muted">Loading messages…</p>}
        {messages?.length === 0 && (
          <p className="gx__muted">No messages yet. Say hi, or share a movie from its page with the Share button.</p>
        )}
        {messages?.map((m) => {
          const mine = m.senderUid === user.uid;
          return (
            <div key={m.id} className={`gx__msg${mine ? " gx__msg--mine" : ""}`}>
              {!mine && <span className="gx__sender">{m.senderName}</span>}
              <div className="gx__bubble">
                {m.type === "movie" && m.movie ? <MovieCard movie={m.movie} /> : m.text}
              </div>
              <span className="gx__time">{time(m.ts)}</span>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {error && <p className="gx__error gx__error--bar" onClick={() => setError("")}>{error}</p>}
      <form className="chat__form" onSubmit={send} style={view === "playground" ? { display: "none" } : undefined}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${group.name}`} maxLength={1000} />
        <button type="submit" disabled={!text.trim()}>Send</button>
      </form>
    </div>
  );
};

export default GroupChat;
