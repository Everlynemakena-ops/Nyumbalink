import { useState } from "react";
import axios from "axios";

const RAW_API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_BASE_URL = RAW_API_URL.replace(/\/+$/, "").replace(/\/api$/, "");

export default function NyumbaLinkChatbox({ portal = "house_hunter" }) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: "ai",
      text: "Hi! Ask me about available rentals in KES, locations, or landlord listing tips on NyumbaLink.",
    },
  ]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    const nextMessages = [...messages, { sender: "user", text: trimmed }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await axios.post(`${API_BASE_URL}/api/chat/`, {
        message: trimmed,
        portal,
      });
      setMessages([
        ...nextMessages,
        { sender: "ai", text: res.data.reply || "No reply returned." },
      ]);
    } catch {
      setMessages([
        ...nextMessages,
        {
          sender: "ai",
          text: "I couldn't reach the NyumbaLink assistant right now. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        bottom: "20px",
        right: "20px",
        zIndex: 1050,
      }}
    >
      {isOpen && (
        <div
          className="card shadow-sm mb-2"
          style={{
            width: "340px",
            maxWidth: "92vw",
            backgroundColor: "#ffffff",
            color: "#111827",
            border: "1px solid #d1d5db",
            borderRadius: "12px",
          }}
        >
          <div
            className="d-flex justify-content-between align-items-center px-3 py-2"
            style={{
              backgroundColor: "#f8fafc",
              borderBottom: "1px solid #e5e7eb",
              borderTopLeftRadius: "12px",
              borderTopRightRadius: "12px",
            }}
          >
            <span className="fw-semibold" style={{ color: "#111827" }}>
              NyumbaLink AI Assistant
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => setIsOpen(false)}
              aria-label="Close chat"
            >
              &times;
            </button>
          </div>

          <div
            className="p-3 d-flex flex-column gap-2"
            style={{
              height: "290px",
              overflowY: "auto",
              backgroundColor: "#ffffff",
            }}
          >
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className="p-2 rounded"
                style={{
                  maxWidth: "85%",
                  alignSelf: msg.sender === "user" ? "flex-end" : "flex-start",
                  backgroundColor: msg.sender === "user" ? "#e0f2fe" : "#f1f5f9",
                  color: "#111827",
                  fontSize: "0.9rem",
                  whiteSpace: "pre-line",
                }}
              >
                {msg.text}
              </div>
            ))}
            {loading && (
              <div className="text-muted small">Searching listings and drafting reply...</div>
            )}
          </div>

          <form
            onSubmit={handleSend}
            className="p-2 d-flex gap-2"
            style={{ borderTop: "1px solid #e5e7eb", backgroundColor: "#f8fafc" }}
          >
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Ask about rent, towns, rooms..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              style={{ backgroundColor: "#ffffff", color: "#111827" }}
            />
            <button
              type="submit"
              className="btn btn-sm btn-primary"
              disabled={loading}
            >
              Send
            </button>
          </form>
        </div>
      )}

      <div className="d-flex justify-content-end">
        <button
          type="button"
          className="btn btn-primary shadow-sm px-3 py-2 rounded-pill fw-semibold"
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {isOpen ? "Hide Chat" : "Ask NyumbaLink AI"}
        </button>
      </div>
    </div>
  );
}