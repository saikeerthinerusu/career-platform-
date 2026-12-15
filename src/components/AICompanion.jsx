import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { MessageSquare, Send, Sparkles, X } from "lucide-react";
import api from "../api";

const PAGE_GUIDANCE = {
  "/": "Welcome back! Ready to continue your career journey? Complete a daily mission or explore your top career match.",
  "/skills": "Your technical skills shape every career recommendation. Try completing milestones in your Skill Tree!",
  "/skill-gap": "You can close skill gaps faster by checking the Graph-Learning related skill suggestions below.",
  "/careers": "Compare Career Universe readiness scores and open a dynamic roadmap for your favorite role.",
  "/roadmap": "Complete your current milestone to earn +50 XP and advance to the next phase!",
  "/projects": "Building real projects in Project Arena earns +100 XP and strengthens your portfolio.",
  "/opportunities": "Filter opportunities by role, location, or skill fit and bookmark top matches.",
  "/missions": "Claim daily and weekly quests to keep your learning streak alive.",
  "/achievements": "Track your unlocked badges and see what unlocks next!",
  "/leaderboard": "Optional peer progress — opt in or hide your ranking anytime.",
  "/what-if": "Test hypothetical skills to see estimated impacts on your career readiness.",
  "/agent": "You're in the full AI Career Mentor hub! Ask questions or run autonomous audits.",
  "/profile": "Keep your target role and weekly study hours updated for sharper roadmaps.",
};

const SUGGESTED_QUESTIONS = [
  "Analyze my career fit and readiness",
  "Which missing skills should I learn next?",
  "Recommend 2 portfolio projects for my target role",
  "Give me interview prep tips",
];

function RobotAvatarSVG({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="cpBotHead" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id="cpBotVisor" x1="16" y1="22" x2="48" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#101426" />
          <stop offset="100%" stopColor="#1E293B" />
        </linearGradient>
      </defs>
      <line x1="32" y1="6" x2="32" y2="14" stroke="#22D3EE" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="32" cy="6" r="4" fill="#22D3EE" />
      <rect x="12" y="14" width="40" height="36" rx="14" fill="url(#cpBotHead)" stroke="#8B5CF6" strokeWidth="2.5" />
      <rect x="17" y="23" width="30" height="17" rx="8" fill="url(#cpBotVisor)" />
      <circle cx="25" cy="31.5" r="3.2" fill="#22D3EE" />
      <circle cx="39" cy="31.5" r="3.2" fill="#22D3EE" />
      <path d="M27 36.5C29 38.2 35 38.2 37 36.5" stroke="#8B5CF6" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="7" y="26" width="5" height="12" rx="2.5" fill="#3B82F6" />
      <rect x="52" y="26" width="5" height="12" rx="2.5" fill="#3B82F6" />
    </svg>
  );
}

export default function AICompanion({ studentName = "Student", pendingTasksCount = 0 }) {
  const location = useLocation();
  const [chatOpen, setChatOpen] = useState(false);
  const [dismissedPath, setDismissedPath] = useState(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: "init-1",
      sender: "agent",
      text: `Hi ${studentName}! I'm Nova, your AI Career Companion. Ask me about skill gaps, roadmaps, or job readiness anytime.`,
    },
  ]);
  const bottomRef = useRef(null);

  const dismissedBubble = dismissedPath === location.pathname;
  const setDismissedBubble = (dismiss) =>
    setDismissedPath(dismiss ? location.pathname : null);

  const contextMessage = useMemo(() => {
    const base = PAGE_GUIDANCE[location.pathname] || PAGE_GUIDANCE["/"];
    if (pendingTasksCount > 0 && location.pathname === "/") {
      return `${base} You have ${pendingTasksCount} incomplete mission${pendingTasksCount > 1 ? "s" : ""} waiting today.`;
    }
    return base;
  }, [location.pathname, pendingTasksCount]);

  useEffect(() => {
    if (chatOpen) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, chatOpen, sending]);

  async function sendPrompt(promptOverride) {
    const prompt = (promptOverride ?? input).trim();
    if (!prompt || sending) return;

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: "user", text: prompt },
    ]);
    if (!promptOverride) setInput("");
    setSending(true);

    try {
      const response = await api.post("/agent/chat", { message: prompt });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "agent",
          text: response.data?.reply || "I analyzed your profile and updated my suggestions.",
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `f-${Date.now()}`,
          sender: "agent",
          text: "The AI Agent backend is currently unavailable. Please verify FastAPI is running, or visit the AI Career Mentor page.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="cp-companion-root">
      {!chatOpen && !dismissedBubble && (
        <div className="cp-companion-bubble" role="status">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
            <span style={{ fontSize: "11.5px", fontWeight: 700, color: "var(--cp-cyan)", display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <Sparkles size={12} /> Career Companion
            </span>
            <button
              type="button"
              onClick={() => setDismissedBubble(true)}
              aria-label="Dismiss companion tip"
              style={{ background: "transparent", border: "none", color: "var(--cp-text-muted)", cursor: "pointer", padding: 0 }}
            >
              <X size={14} />
            </button>
          </div>
          <p style={{ margin: "0 0 8px", color: "var(--cp-text-secondary)" }}>
            {contextMessage}
          </p>
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            style={{
              background: "transparent",
              border: "none",
              padding: 0,
              color: "var(--cp-purple)",
              fontWeight: 700,
              fontSize: "12.5px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            <MessageSquare size={12} /> Ask Nova →
          </button>
        </div>
      )}

      {chatOpen && (
        <section className="cp-companion-chat" aria-label="AI Career Companion Chat">
          <div
            style={{
              padding: "12px 14px",
              background: "var(--cp-gradient-brand)",
              color: "#fff",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
              <RobotAvatarSVG size={28} />
              <div>
                <div style={{ fontWeight: 700, fontSize: "14px" }}>Nova • AI Companion</div>
                <div style={{ fontSize: "11px", opacity: 0.9 }}>Connected to CareerPath AI Agent</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              aria-label="Close AI Companion chat"
              style={{ background: "rgba(255,255,255,0.2)", border: "none", color: "#fff", borderRadius: "8px", width: "28px", height: "28px", display: "grid", placeItems: "center", cursor: "pointer" }}
            >
              <X size={16} />
            </button>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "12px", display: "flex", flexDirection: "column", gap: "10px" }}>
            {messages.map((m) => (
              <div
                key={m.id}
                style={{
                  alignSelf: m.sender === "user" ? "flex-end" : "flex-start",
                  maxWidth: "86%",
                  padding: "9px 12px",
                  borderRadius: "12px",
                  fontSize: "13px",
                  lineHeight: 1.5,
                  whiteSpace: "pre-wrap",
                  background: m.sender === "user" ? "var(--cp-purple)" : "var(--cp-surface-2)",
                  color: m.sender === "user" ? "#fff" : "var(--cp-text)",
                  border: m.sender === "user" ? "none" : "1px solid var(--cp-border)",
                }}
              >
                {m.text}
              </div>
            ))}

            {sending && (
              <div style={{ alignSelf: "flex-start", fontSize: "12.5px", color: "var(--cp-text-muted)" }}>
                Analyzing your skills & career graph...
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div style={{ padding: "8px 10px", borderTop: "1px solid var(--cp-border)", display: "flex", gap: "6px", overflowX: "auto" }}>
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendPrompt(q)}
                style={{
                  whiteSpace: "nowrap",
                  fontSize: "11.5px",
                  padding: "5px 9px",
                  borderRadius: "999px",
                  border: "1px solid var(--cp-border)",
                  background: "var(--cp-surface-2)",
                  color: "var(--cp-text-secondary)",
                  cursor: "pointer",
                }}
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt();
            }}
            style={{ padding: "10px", borderTop: "1px solid var(--cp-border)", display: "flex", gap: "8px" }}
          >
            <input
              className="cp-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Nova anything..."
              disabled={sending}
            />
            <button
              type="submit"
              className="cp-btn cp-btn-primary"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              style={{ padding: "10px 12px" }}
            >
              <Send size={15} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="cp-companion-fab"
        onClick={() => setChatOpen((prev) => !prev)}
        aria-label="Toggle AI Career Companion"
        title="Open AI Career Companion"
      >
        <RobotAvatarSVG size={36} />
      </button>
    </div>
  );
}
