import { useState } from "react";
import "./Chatbot.css";

export default function Chatbot() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<
    { role: string; text: string }[]
  >([]);
  const [loading, setLoading] = useState(false);

  async function sendMessage() {
    if (!question.trim() || loading) return;

    const currentQuestion = question;
    setMessages(prev => [
      ...prev,
      { role: "You", text: currentQuestion }
    ]);
    setQuestion("");
    setLoading(true);

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/api/ai/chat",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: currentQuestion,
            context: "WorkForce AI employee support assistant."
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Chat service unavailable");
      }

      setMessages(prev => [
        ...prev,
        { role: "AI Assistant", text: result.response }
      ]);
    } catch (error) {
      setMessages(prev => [
        ...prev,
        {
          role: "AI Assistant",
          text: error instanceof Error
            ? error.message
            : "Unable to connect to the chatbot."
        }
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="chat-container">
      <h2>WorkForce AI Assistant</h2>
      <p>Ask questions about attendance, leave and HR policies.</p>

      <div className="chat-messages">
        {messages.length === 0 && (
          <p className="chat-welcome">
            Hello! How can I help you today?
          </p>
        )}

        {messages.map((message, index) => (
          <div className="chat-message" key={index}>
            <strong>{message.role}</strong>
            <p>{message.text}</p>
          </div>
        ))}

        {loading && <p>AI Assistant is typing...</p>}
      </div>

      <div className="chat-input">
        <input
          value={question}
          onChange={event => setQuestion(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter") sendMessage();
          }}
          placeholder="Ask your HR question..."
        />
        <button onClick={sendMessage} disabled={loading}>
          Send
        </button>
      </div>
    </div>
  );
}