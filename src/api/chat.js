import axios from "axios";

// URL of the cinema-agent backend (FastAPI). Override with VITE_CHAT_API_URL in .env
const CHAT_API_URL =
  import.meta.env.VITE_CHAT_API_URL || "http://127.0.0.1:8001";

// Sends the user's question to cinema-agent and returns the answer text.
export const askCinemaAgent = async (message) => {
  const { data } = await axios.post(
    `${CHAT_API_URL}/chat`,
    { message },
    { timeout: 60000 }
  );
  return data.reply;
};
