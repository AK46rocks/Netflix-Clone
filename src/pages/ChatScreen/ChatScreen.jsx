import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import Navbar from "../../components/Navbar/Navbar";
import { askCinemaAgent } from "../../api/chat";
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
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const send = async (text) => {
    const query = text.trim();
    if (!query || loading) return;
    setMessages((prev) => [...prev, { role: "user", text: query }]);
    setInput("");
    setLoading(true);
    try {
      const { text: reply, items, outro } = await askCinemaAgent(query);
      setMessages((prev) => [...prev, { role: "bot", text: reply, items, outro }]);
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

  // The Navbar registers a global keydown listener that calls preventDefault() on every Enter,
  // which stops the form from submitting. Handle Enter here so the chat input still works.
  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(input);
    }
  };

  return (
    <div className="chatScreen">
      <Navbar />
      <div className="chat__container container">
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
            onKeyDown={onKeyDown}
            disabled={loading}
            maxLength={500}
            autoFocus
          />
          <button type="submit" disabled={loading || !input.trim()}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatScreen;
