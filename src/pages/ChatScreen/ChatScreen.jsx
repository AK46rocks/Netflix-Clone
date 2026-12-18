import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import Navbar from "../../components/Navbar/Navbar";
import { askCinemaAgent } from "../../api/chat";
import { userSelector } from "../../reducers/userSlice";
import { createChat, deleteChat, loadMessages, saveMessage, subscribeChats } from "../../api/chatHistory";
import { subscribeMyGroups } from "../../api/groups";
import GroupChat from "../../components/Groups/GroupChat";
import { CreateGroupDialog, JoinGroupDialog } from "../../components/Groups/GroupDialogs";
import "./ChatScreen.css";

const SUGGESTIONS = [
  "What's trending on Netflix right now?",
  "Recommend me a romance K-drama",
  "Explain the ending of Inception",
  "Which films has Christopher Nolan directed?",
];

const WELCOME = {
  role: "bot",
  text: "Hi! I'm your Cinema Agent. Ask me anything about movies and TV shows — recommendations, trending titles, cast & crew, or plot analysis.",
};

const ChatScreen = () => {
  const user = useSelector(userSelector);
  const uid = user?.uid;
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [chats, setChats] = useState([]);
  const [chatId, setChatId] = useState(null); // null = a new chat that is created on the first message
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const bottomRef = useRef(null);
  const [params, setParams] = useSearchParams();
  const [groups, setGroups] = useState(null);
  const [activeGroupId, setActiveGroupId] = useState(params.get("group"));
  const [dialog, setDialog] = useState(params.get("join") ? "join" : null); // "create" | "join" | null
  const [joinCode] = useState(params.get("join") || "");
  const chatIdRef = useRef(null);
  const saveQueue = useRef(Promise.resolve()); // saves run in order, in the background
  chatIdRef.current = chatId;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // past chats of this user, newest first
  useEffect(() => {
    if (!uid) return;
    return subscribeChats(
      uid,
      setChats,
      (e) => console.error("chat history", e.message)
    );
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    return subscribeMyGroups(uid, setGroups, (e) => {
      console.error("groups", e.message);
      setGroups([]);
    });
  }, [uid]);

  const closeDialog = () => {
    setDialog(null);
    if (params.get("join")) setParams({}, { replace: true }); // drop ?join= so a refresh doesn't reopen it
  };
  const enterGroup = (gid) => {
    setDialog(null);
    setActiveGroupId(gid);
    setSidebarOpen(false);
    setParams({}, { replace: true });
  };
  const activeGroup = groups?.find((g) => g.id === activeGroupId) || null;
  const ownedCount = (groups || []).filter((g) => g.ownerUid === uid).length;

  const newChat = () => {
    setActiveGroupId(null);
    if (loading) return;
    setChatId(null);
    setMessages([WELCOME]);
    setSidebarOpen(false);
  };

  const openChat = async (id) => {
    setActiveGroupId(null);
    if (loading || id === chatId) return setSidebarOpen(false);
    setSidebarOpen(false);
    setChatId(id);
    try {
      const saved = await loadMessages(uid, id);
      setMessages([WELCOME, ...saved]);
    } catch (e) {
      console.error("load chat", e.message);
    }
  };

  const removeChat = async (id) => {
    if (!window.confirm("Delete this chat?")) return;
    try {
      await deleteChat(uid, id);
      if (id === chatId) newChat();
    } catch (e) {
      console.error("delete chat", e.message);
    }
  };

  // history is best-effort: a failed save must never break the conversation
  const persist = (message, firstText) => {
    saveQueue.current = saveQueue.current.then(() => persistNow(message, firstText));
  };
  const persistNow = async (message, firstText) => {
    if (!uid) return;
    try {
      if (!chatIdRef.current) {
        const id = await createChat(uid, firstText);
        chatIdRef.current = id;
        setChatId(id);
      }
      await saveMessage(uid, chatIdRef.current, message);
    } catch (e) {
      console.error("save message", e.message);
    }
  };

  const send = async (text) => {
    const query = text.trim();
    if (!query || loading) return;
    const userMsg = { role: "user", text: query };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    persist(userMsg, query);
    try {
      const { text: reply, items, outro } = await askCinemaAgent(query);
      const botMsg = { role: "bot", text: reply, items, outro };
      setMessages((prev) => [...prev, botMsg]);
      persist(botMsg, query);
    } catch (error) {
      console.error(error.message);
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          error: true,
          text: "Sorry, I couldn't reach the Cinema Agent. Please try again in a moment.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();
    send(input);
  };

  return (
    <div className="chatScreen">
      <Navbar />
      <div className="chat__layout">
      <aside className={`chat__sidebar${sidebarOpen ? " chat__sidebar--open" : ""}`}>
        <div className="chat__section">
          <div className="chat__sectionHead">
            <span>Groups</span>
            <span>
              <button onClick={() => setDialog("join")} title="Join with invite code">Join</button>
              <button onClick={() => setDialog("create")} title="Create a group">+ New</button>
            </span>
          </div>
          {groups === null && <p className="chat__historyEmpty">Loading…</p>}
          {groups?.length === 0 && <p className="chat__historyEmpty">Create a group or join one with an invite code.</p>}
          {groups?.map((g) => (
            <div key={g.id} className={`chat__historyItem${g.id === activeGroupId ? " active" : ""}`}>
              <button className="chat__historyTitle" onClick={() => enterGroup(g.id)} title={g.name}>
                <i className="fa fa-user-group" aria-hidden="true"></i> {g.name}
              </button>
            </div>
          ))}
        </div>
        <div className="chat__sectionHead"><span>AI assistant</span></div>
        <button className="chat__new" onClick={newChat}>
          <i className="fa fa-plus" aria-hidden="true"></i> New chat
        </button>
        <div className="chat__history">
          {chats.length === 0 && <p className="chat__historyEmpty">Your conversations will appear here.</p>}
          {chats.map((c) => (
            <div key={c.id} className={`chat__historyItem${c.id === chatId ? " active" : ""}`}>
              <button className="chat__historyTitle" onClick={() => openChat(c.id)} title={c.title}>
                {c.title}
              </button>
              <button className="chat__historyDelete" onClick={() => removeChat(c.id)} aria-label="Delete chat">
                <i className="fa fa-trash" aria-hidden="true"></i>
              </button>
            </div>
          ))}
        </div>
      </aside>
      <div className="chat__container container">
        <button className="chat__toggle" onClick={() => setSidebarOpen((o) => !o)}>
          <i className="fa fa-bars" aria-hidden="true"></i> Groups &amp; history
        </button>
        {activeGroupId ? (
          activeGroup ? (
            <GroupChat group={activeGroup} onLeft={() => setActiveGroupId(null)} />
          ) : (
            <p className="chat__historyEmpty" style={{ padding: 24 }}>
              {groups === null ? "Loading group…" : "You're not in this group."}
            </p>
          )
        ) : (
        <>
        <div className="chat__messages">
          {messages.map((m, i) => (
            <div key={i} className={`chat__row chat__row--${m.role}`}>
              <div
                className={`chat__bubble chat__bubble--${m.role}${
                  m.error ? " chat__bubble--error" : ""
                }${m.items?.length ? " chat__bubble--wide" : ""}`}
              >
                {m.role === "bot" ? (
                  <ReactMarkdown>{m.text}</ReactMarkdown>
                ) : (
                  m.text
                )}
                {m.items?.length > 0 && (
                  <ol className="chat__list">
                    {m.items.map((item, idx) => (
                      <li className="chat__item" key={`${item.media_type}-${item.id}`}>
                        <span className="chat__rank">{idx + 1}</span>
                        <img
                          className="chat__poster"
                          src={item.poster}
                          alt={item.title}
                          loading="lazy"
                        />
                        <div className="chat__itemBody">
                          <div className="chat__itemTitle">
                            {item.title}
                            {item.year && (
                              <span className="chat__itemYear"> ({item.year})</span>
                            )}
                          </div>
                          {item.rating && (
                            <div className="chat__rating" title="TMDB user score">
                              <i className="fa fa-star" aria-hidden="true"></i> {item.rating}
                              <span> / 10</span>
                            </div>
                          )}
                          <p className="chat__itemText">{item.overview}</p>
                          <a
                            className="chat__watch"
                            href={`/content/${item.media_type}/${item.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <i className="fa fa-play" aria-hidden="true"></i> Watch
                          </a>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                {m.outro && (
                  <div className="chat__outro">
                    <ReactMarkdown>{m.outro}</ReactMarkdown>
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="chat__row chat__row--bot">
              <div className="chat__bubble chat__bubble--bot chat__typing">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          )}
          {messages.length === 1 && !loading && (
            <div className="chat__suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
        <form className="chat__form" onSubmit={onSubmit}>
          <input
            type="text"
            placeholder="Ask about a movie or TV show..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            maxLength={500}
            autoFocus
          />
          <button type="submit" disabled={loading || !input.trim()}>
            Send
          </button>
        </form>
        </>
        )}
      </div>
      {dialog === "create" && (
        <CreateGroupDialog ownedCount={ownedCount} onClose={closeDialog} onDone={enterGroup} />
      )}
      {dialog === "join" && <JoinGroupDialog initialCode={joinCode} onClose={closeDialog} onDone={enterGroup} />}
      </div>
    </div>
  );
};

export default ChatScreen;
