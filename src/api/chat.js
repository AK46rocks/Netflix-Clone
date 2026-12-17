import axios from "axios";

// URL of the cinema-agent backend (FastAPI). Override with VITE_CHAT_API_URL in .env
const CHAT_API_URL =
  import.meta.env.VITE_CHAT_API_URL || "http://127.0.0.1:8000";

// Sends the user's question to cinema-agent and returns the answer text.
// Backend contract: POST /chat {user_query} -> {status, reponse|response, intent, items[], outro}
// items: [{ id, media_type: "movie"|"tv", title, year, overview, poster }]
export const askCinemaAgent = async (message) => {
  const { data } = await axios.post(
    `${CHAT_API_URL}/chat`,
    { user_query: message },
    { timeout: 60000 }
  );
  return {
    text: data.response ?? data.reponse ?? "",
    items: Array.isArray(data.items) ? data.items : [],
    outro: data.outro || "",
  };
};
