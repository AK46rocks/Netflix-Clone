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
      const { text: reply, items } = await askCinemaAgent(query);
      setMessages((prev) => [...prev, { role: "bot", text: reply, items }]);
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
      <div className="chat__container container">
        <div className="chat__messages">
          {messages.map((m, i) => (
            <div key={i} className={`chat__row chat__row--${m.role}`}>
              <div
                className={`chat__bubble chat__bubble--${m.role}${
                  m.error ? " chat__bubble--error" : ""
                }`}
              >
                {m.role === "bot" ? (
                  <ReactMarkdown>{m.text}</ReactMarkdown>
                ) : (
                  m.text
                )}
                {m.items?.length > 0 && (
                  <div className="chat__cards">
                    {m.items.map((item) => (
                      <div className="chat__card" key={`${item.media_type}-${item.id}`}>
                        <img
                          className="chat__poster"
                          src={item.poster}
                          alt={item.title}
                          loading="lazy"
                        />
                        <div className="chat__cardBody">
                          <div className="chat__cardTitle">
                            {item.title}
                            {item.year && (
                              <span className="chat__cardYear"> ({item.year})</span>
                            )}
                          </div>
                          <p className="chat__cardText">{item.overview}</p>
                          <a
                            className="chat__watch"
                            href={`/content/${item.media_type}/${item.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <i className="fa fa-play" aria-hidden="true"></i> Watch
                          </a>
                        </div>
                      </div>
                    ))}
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
      </div>
    </div>
  );
};

export default ChatScreen;
