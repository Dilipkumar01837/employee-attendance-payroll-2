import { useState } from "react";
import { Sparkles, Copy, FileEdit } from "lucide-react";
import "./ContentGenerator.css";

export default function ContentGenerator() {
  const [contentType, setContentType] = useState("HR Announcement");
  const [instructions, setInstructions] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generateContent() {
    if (!instructions.trim()) {
      setError("Please enter your instructions.");
      return;
    }

    setLoading(true);
    setError("");
    setDraft("");

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/api/ai/draft",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content_type: contentType,
            instructions
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Content generation failed");
      }

      setDraft(result.draft);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to generate content."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="content-generator">
      <div className="content-heading">
        <FileEdit size={28} />
        <div>
          <h2>AI HR Content Generator</h2>
          <p>Create professional HR announcements and communications.</p>
        </div>
      </div>

      <label>Content Type</label>
      <select
        value={contentType}
        onChange={event => setContentType(event.target.value)}
      >
        <option>HR Announcement</option>
        <option>Employee Email</option>
        <option>Leave Notification</option>
        <option>Workplace Update</option>
      </select>

      <label>Instructions</label>
      <textarea
        value={instructions}
        onChange={event => setInstructions(event.target.value)}
        placeholder="Example: Draft an announcement about the upcoming employee training session."
        rows={5}
      />

      <button onClick={generateContent} disabled={loading}>
        <Sparkles size={18} />
        {loading ? "Generating..." : "Generate Content"}
      </button>

      {error && <p className="content-error">{error}</p>}

      {draft && (
        <div className="content-result">
          <h3>Generated Draft – Review Before Publishing</h3>
          <pre>{draft}</pre>
          <button onClick={() => navigator.clipboard.writeText(draft)}>
            <Copy size={17} /> Copy Draft
          </button>
        </div>
      )}
    </div>
  );
}