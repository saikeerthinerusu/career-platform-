import { useEffect, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import api from "../api";

export default function AIAgent() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("chat");
  const [agentState, setAgentState] = useState(null);
  const [loadingState, setLoadingState] = useState(true);

  // Chat State
  const [messages, setMessages] = useState([
    {
      id: "welcome-1",
      sender: "agent",
      text: "👋 Hello! I am your **CareerPath AI Agent**. I monitor your skills, portfolio projects, and target career in real-time.\n\nAsk me anything about your career progression, missing skills, portfolio project ideas, real job matches, or technical interview preparation!",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      suggestedActions: [
        "Analyze My Career Fit",
        "Generate Custom Roadmap",
        "Find Matching Real Jobs",
        "Recommend Portfolio Projects",
        "Technical Interview Prep"
      ]
    }
  ]);
  const [inputMessage, setInputMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const chatBottomRef = useRef(null);

  // Autonomous Actions State
  const [runningAction, setRunningAction] = useState(null);
  const [actionResult, setActionResult] = useState(null);
  const resultsRef = useRef(null);

  // History & Feedback State
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [ratingCareerId, setRatingCareerId] = useState(1);
  const [ratingValue, setRatingValue] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);

  useEffect(() => {
    fetchAgentOverview();
  }, []);

  useEffect(() => {
    if (activeTab === "history") {
      fetchActionHistory();
    }
  }, [activeTab]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  async function fetchAgentOverview() {
    try {
      const response = await api.get("/agent/state");
      setAgentState(response.data);
    } catch (err) {
      console.error("Unable to load agent state:", err);
    } finally {
      setLoadingState(false);
    }
  }

  async function fetchActionHistory() {
    setLoadingHistory(true);
    try {
      const response = await api.get("/agent/action-history");
      setHistory(response.data || []);
    } catch (err) {
      console.error("Unable to load agent history:", err);
    } finally {
      setLoadingHistory(false);
    }
  }

  async function handleSendMessage(textToSend) {
    const prompt = (textToSend || inputMessage).trim();
    if (!prompt || isSending) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: prompt,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputMessage("");
    setIsSending(true);

    try {
      const response = await api.post("/agent/chat", { message: prompt });
      const agentMsg = {
        id: `agent-${Date.now()}`,
        sender: "agent",
        text: response.data.reply || "I have analyzed your request.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        suggestedActions: response.data.suggested_actions || []
      };
      setMessages((prev) => [...prev, agentMsg]);
      fetchAgentOverview();
    } catch (err) {
      toast.error(err.response?.data?.detail || "AI Agent was unable to respond.");
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          sender: "agent",
          text: "⚠️ I encountered an error communicating with my reasoning engine. Please try again.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        }
      ]);
    } finally {
      setIsSending(false);
    }
  }

  async function handleRunAction(actionType) {
    setRunningAction(actionType);
    setActionResult(null);

    try {
      const response = await api.post("/agent/action", {
        action_type: actionType,
        params: { target_role: agentState?.target_role || "Software Engineer" }
      });
      setActionResult(response.data);
      toast.success("Agent action executed successfully!");
      fetchAgentOverview();
      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to execute agent action.");
    } finally {
      setRunningAction(null);
    }
  }

  async function handleSubmitFeedback(e) {
    e.preventDefault();
    setIsSubmittingRating(true);

    try {
      await api.post("/agent/feedback", {
        career_id: Number(ratingCareerId) || 1,
        rating: Number(ratingValue),
        comment: ratingComment
      });
      toast.success("Reinforcement reward recorded! AI policy updated.");
      setRatingComment("");
      fetchAgentOverview();
      fetchActionHistory();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to submit feedback reward.");
    } finally {
      setIsSubmittingRating(false);
    }
  }

  function renderFormattedText(text) {
    // Simple markdown-style lines to JSX
    const lines = text.split("\n");
    return lines.map((line, idx) => {
      if (line.startsWith("### ")) {
        return <h3 key={idx} style={{ margin: "10px 0 6px", color: "#1e1b4b" }}>{line.replace("### ", "")}</h3>;
      }
      if (line.startsWith("#### ")) {
        return <h4 key={idx} style={{ margin: "8px 0 4px", color: "#312e81" }}>{line.replace("#### ", "")}</h4>;
      }
      if (line.startsWith("- ")) {
        return <li key={idx} style={{ marginLeft: "18px", marginBottom: "4px" }}>{line.replace("- ", "")}</li>;
      }
      if (/^\d+\.\s/.test(line)) {
        return <p key={idx} style={{ marginLeft: "14px", marginBottom: "4px", fontWeight: 500 }}>{line}</p>;
      }
      if (!line.trim()) {
        return <div key={idx} style={{ height: "6px" }} />;
      }
      return <p key={idx} style={{ marginBottom: "6px", lineHeight: 1.6 }}>{line}</p>;
    });
  }

  return (
    <div className="page-content ai-agent-page">
      {/* Header Banner */}
      <div className="ai-agent-header">
        <div className="ai-agent-title-row">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <h1>AI Career Agent</h1>
              <span className="agent-status-badge">⚡ Active & Learning</span>
            </div>
            <p>Your autonomous career co-pilot for skill diagnostics, dynamic roadmaps, and real job matching.</p>
          </div>

          {agentState && (
            <div className="agent-quick-stats">
              <div className="agent-stat-pill">
                <span className="stat-label">Target Role</span>
                <span className="stat-value">{agentState.target_role}</span>
              </div>
              <div className="agent-stat-pill">
                <span className="stat-label">Role Readiness</span>
                <span className="stat-value highlight">{agentState.readiness_score}%</span>
              </div>
              <div className="agent-stat-pill">
                <span className="stat-label">Skills Tracked</span>
                <span className="stat-value">{agentState.total_skills_logged}</span>
              </div>
            </div>
          )}
        </div>

        {/* Tab Navigation */}
        <div className="ai-agent-tabs">
          <button
            type="button"
            className={activeTab === "chat" ? "agent-tab active" : "agent-tab"}
            onClick={() => setActiveTab("chat")}
          >
            💬 Interactive Mentor Chat
          </button>
          <button
            type="button"
            className={activeTab === "actions" ? "agent-tab active" : "agent-tab"}
            onClick={() => setActiveTab("actions")}
          >
            ⚡ Autonomous Agent Tools
          </button>
          <button
            type="button"
            className={activeTab === "history" ? "agent-tab active" : "agent-tab"}
            onClick={() => setActiveTab("history")}
          >
            📜 Decision Trail & Feedback
          </button>
        </div>
      </div>

      {/* TAB 1: INTERACTIVE CHAT */}
      {activeTab === "chat" && (
        <div className="agent-chat-container">
          <div className="agent-messages-scroll">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`agent-message-row ${msg.sender === "user" ? "user-row" : "agent-row"}`}
              >
                <div className={`message-avatar ${msg.sender === "user" ? "user-avatar" : "agent-avatar"}`}>
                  {msg.sender === "user" ? "👤" : "🤖"}
                </div>
                <div className="message-bubble-wrapper">
                  <div className={`message-bubble ${msg.sender === "user" ? "user-bubble" : "agent-bubble"}`}>
                    {renderFormattedText(msg.text)}
                  </div>
                  <span className="message-time">{msg.timestamp}</span>

                  {/* Quick action chips from agent */}
                  {msg.suggestedActions?.length > 0 && (
                    <div className="suggested-prompts-row">
                      <span className="prompt-label">Suggested follow-ups:</span>
                      {msg.suggestedActions.map((action, i) => (
                        <button
                          key={i}
                          type="button"
                          className="prompt-chip"
                          onClick={() => handleSendMessage(action)}
                        >
                          {action}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="agent-message-row agent-row">
                <div className="message-avatar agent-avatar">🤖</div>
                <div className="message-bubble agent-bubble">
                  <span className="typing-indicator">Analyzing your profile & synthesizing career advice...</span>
                </div>
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          {/* Quick Prompts Bar */}
          <div className="chat-quick-actions">
            <button type="button" onClick={() => handleSendMessage("Analyze my career fit and readiness score")}>
              🎯 Skill Fit Audit
            </button>
            <button type="button" onClick={() => handleSendMessage("What missing skills should I learn next?")}>
              🔍 Skill Gap Diagnostic
            </button>
            <button type="button" onClick={() => handleSendMessage("Suggest 2 high-impact portfolio project ideas")}>
              💡 Project Ideas
            </button>
            <button type="button" onClick={() => handleSendMessage("Give me technical mock interview questions")}>
              🎙️ Mock Interview
            </button>
            <button type="button" onClick={() => handleSendMessage("Which real opportunities match my current skills?")}>
              💼 Match Jobs
            </button>
          </div>

          {/* Message Input Box */}
          <form
            className="agent-input-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
          >
            <input
              type="text"
              placeholder="Ask your AI Agent anything (e.g. 'How can I become an AI Engineer in 3 months?')..."
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              disabled={isSending}
            />
            <button type="submit" disabled={isSending || !inputMessage.trim()}>
              {isSending ? "Thinking..." : "Send Prompt →"}
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: AUTONOMOUS AGENT TOOLS */}
      {activeTab === "actions" && (
        <div className="agent-actions-tab">
          <div className="agent-action-cards-grid">
            <div className="action-tool-card">
              <div className="tool-icon">🔬</div>
              <h3>Deep Career Fit Audit</h3>
              <p>Runs a full diagnostic of your skills vs industry standards for {agentState?.target_role || "your target role"}.</p>
              <button
                type="button"
                className="tool-btn"
                disabled={runningAction !== null}
                onClick={() => handleRunAction("career_audit")}
              >
                {runningAction === "career_audit" ? "Auditing..." : "Execute Audit"}
              </button>
            </div>

            <div className="action-tool-card">
              <div className="tool-icon">🗺️</div>
              <h3>Generate Dynamic Roadmap</h3>
              <p>Automatically designs a 5-phase progressive curriculum with milestones and practical tasks.</p>
              <div style={{ display: "flex", gap: "8px", marginTop: "auto" }}>
                <button
                  type="button"
                  className="tool-btn"
                  style={{ flex: 1 }}
                  disabled={runningAction !== null}
                  onClick={() => handleRunAction("generate_tailored_roadmap")}
                >
                  {runningAction === "generate_tailored_roadmap" ? "Generating..." : "Generate Roadmap"}
                </button>
                <Link
                  to="/roadmap"
                  className="tool-btn"
                  style={{ textDecoration: "none", textAlign: "center", background: "#f8fafc", borderColor: "#cbd5e1", color: "#334155" }}
                  title="View Dedicated Roadmap Page"
                >
                  View Page →
                </Link>
              </div>
            </div>

            <div className="action-tool-card">
              <div className="tool-icon">💼</div>
              <h3>Match Real Opportunities</h3>
              <p>Evaluates verified live openings at Google, Microsoft, Spotify, Amazon, and Stripe with % skill overlap.</p>
              <button
                type="button"
                className="tool-btn"
                disabled={runningAction !== null}
                onClick={() => handleRunAction("match_real_opportunities")}
              >
                {runningAction === "match_real_opportunities" ? "Matching..." : "Match Real Jobs"}
              </button>
            </div>

            <div className="action-tool-card">
              <div className="tool-icon">💡</div>
              <h3>Portfolio Project Architect</h3>
              <p>Synthesizes production-grade portfolio projects specifically tailored to bridge your missing skills.</p>
              <button
                type="button"
                className="tool-btn"
                disabled={runningAction !== null}
                onClick={() => handleRunAction("generate_portfolio_projects")}
              >
                {runningAction === "generate_portfolio_projects" ? "Designing..." : "Design Projects"}
              </button>
            </div>

            <div className="action-tool-card">
              <div className="tool-icon">🎙️</div>
              <h3>Mock Interview Simulator</h3>
              <p>Generates targeted technical and architectural questions with scoring tips for your target career.</p>
              <button
                type="button"
                className="tool-btn"
                disabled={runningAction !== null}
                onClick={() => handleRunAction("technical_interview_prep")}
              >
                {runningAction === "technical_interview_prep" ? "Simulating..." : "Generate Questions"}
              </button>
            </div>
          </div>

          {/* Action Results Container */}
          {actionResult && (
            <div className="agent-result-display" ref={resultsRef}>
              <div className="result-header">
                <h3>⚡ Action Result: {actionResult.action_type.replace(/_/g, " ").toUpperCase()}</h3>
                <button type="button" onClick={() => setActionResult(null)}>Dismiss ✕</button>
              </div>

              {actionResult.action_type === "career_audit" && (
                <div className="audit-result-view">
                  <div className="audit-metrics">
                    <div className="metric-box">
                      <span className="metric-label">Target Role</span>
                      <strong className="metric-value">{actionResult.data.target_role}</strong>
                    </div>
                    <div className="metric-box">
                      <span className="metric-label">Role Readiness</span>
                      <strong className="metric-value highlight">{actionResult.data.fit_score}%</strong>
                    </div>
                    <div className="metric-box">
                      <span className="metric-label">Status</span>
                      <span className="status-badge">{actionResult.data.readiness_level}</span>
                    </div>
                  </div>

                  <div className="audit-lists">
                    <div>
                      <h4>✅ Verified Strengths ({actionResult.data.strengths.length})</h4>
                      <div className="tag-cloud">
                        {actionResult.data.strengths.map((s, i) => (
                          <span key={i} className="skill-pill strong">{s}</span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4>⚠️ Priority Skill Gaps ({actionResult.data.critical_gaps.length})</h4>
                      <div className="tag-cloud">
                        {actionResult.data.critical_gaps.map((s, i) => (
                          <span key={i} className="skill-pill missing">{s}</span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="action-plan-box">
                    <h4>📅 Tactical 30-60-90 Day Plan:</h4>
                    <p><strong>Month 1 (30 Days):</strong> {actionResult.data.action_plan_30_days}</p>
                    <p><strong>Month 2 (60 Days):</strong> {actionResult.data.action_plan_60_days}</p>
                    <p><strong>Month 3 (90 Days):</strong> {actionResult.data.action_plan_90_days}</p>
                  </div>

                  <div style={{ marginTop: "14px", display: "flex", gap: "10px" }}>
                    <Link to="/roadmap" className="primary-link-btn">Open Dynamic Roadmap →</Link>
                    <Link to="/opportunities" className="secondary-link-btn">View Real Job Openings →</Link>
                  </div>
                </div>
              )}

              {actionResult.action_type === "generate_tailored_roadmap" && (
                <div className="roadmap-result-view">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
                    <div>
                      <h4 style={{ fontSize: "20px", margin: "0 0 6px 0", color: "#1e1b4b" }}>
                        🗺️ Dynamic Learning Path for <strong>{actionResult.data.career}</strong>
                      </h4>
                      <p style={{ margin: 0, color: "#64748b", fontSize: "14px" }}>
                        {actionResult.data.total_steps} Milestones • {actionResult.data.completed_steps} Completed ({actionResult.data.progress_percentage}%) • ~{actionResult.data.weekly_hours_allocated} hrs/week
                      </p>
                    </div>
                    <Link
                      to={`/roadmap?targetRole=${encodeURIComponent(actionResult.data.career)}`}
                      className="primary-link-btn"
                      style={{ padding: "10px 18px", fontSize: "14px", whiteSpace: "nowrap" }}
                    >
                      Track on Full Roadmap Page →
                    </Link>
                  </div>

                  {actionResult.data.ai_guidance && (
                    <div className="roadmap-ai-guidance-banner" style={{ marginBottom: "20px" }}>
                      <span className="banner-icon">🤖</span>
                      <div>
                        <strong>AI Milestone Guidance:</strong>
                        <p>{actionResult.data.ai_guidance}</p>
                      </div>
                    </div>
                  )}

                  {/* Render the full dynamic roadmap steps right here */}
                  <div className="dynamic-roadmap-steps" style={{ marginTop: "14px", display: "flex", flexDirection: "column", gap: "14px" }}>
                    {actionResult.data.roadmap?.map((step, idx) => (
                      <div
                        key={step.step_id || idx}
                        className={`roadmap-step-card ${step.completed ? "is-completed" : ""}`}
                        style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "18px" }}
                      >
                        <div className={`roadmap-step-badge ${step.completed ? "done" : ""}`}>
                          {step.completed ? "✓" : step.order_number || idx + 1}
                        </div>

                        <div className="roadmap-step-body">
                          <div className="step-top-meta">
                            <span className="step-phase-pill">{step.stage}</span>
                            <span className="step-duration-pill">⏱️ {step.estimated_duration}</span>
                            <span className={`step-difficulty-pill ${step.difficulty?.toLowerCase()}`}>
                              {step.difficulty}
                            </span>
                            {step.auto_mastered && (
                              <span className="step-mastered-pill">✨ Auto-Mastered from Profile Skills</span>
                            )}
                          </div>

                          <h3 className="step-title" style={{ fontSize: "17px", margin: "4px 0 6px 0" }}>{step.title}</h3>
                          <p className="step-desc" style={{ fontSize: "14px", color: "#475569", lineHeight: 1.5 }}>{step.description}</p>

                          {step.skills?.length > 0 && (
                            <div className="step-skills-row" style={{ margin: "8px 0" }}>
                              <span className="meta-label">Skills to master:</span>
                              {step.skills.map((skill) => (
                                <span key={skill} className="roadmap-skill-tag">{skill}</span>
                              ))}
                            </div>
                          )}

                          {step.project_task && (
                            <div className="step-practical-task" style={{ margin: "10px 0" }}>
                              <strong>🛠️ Milestone Task:</strong>
                              <p style={{ margin: "4px 0 0 0" }}>{step.project_task}</p>
                            </div>
                          )}

                          {step.resources?.length > 0 && (
                            <div className="step-resources-list" style={{ marginTop: "10px" }}>
                              <strong>📚 Curated Learning Resources:</strong>
                              <div className="resource-links-grid" style={{ marginTop: "6px" }}>
                                {step.resources.map((res, i) => (
                                  <a
                                    key={i}
                                    href={res.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="resource-link-pill"
                                  >
                                    🔗 {res.name} ↗
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div style={{ marginTop: "20px", display: "flex", justifyContent: "flex-end" }}>
                    <Link
                      to={`/roadmap?targetRole=${encodeURIComponent(actionResult.data.career)}`}
                      className="primary-link-btn"
                    >
                      Open Full Interactive Roadmap Page →
                    </Link>
                  </div>
                </div>
              )}

              {actionResult.action_type === "match_real_opportunities" && (
                <div className="matched-opps-view">
                  <h4>Top Real Opportunities Matched to Your Skills:</h4>
                  <div className="matched-opps-grid">
                    {actionResult.data.map((opp) => (
                      <div key={opp.id} className="matched-opp-card">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <div>
                            <h4>{opp.title}</h4>
                            <p className="company-tag">{opp.company} • {opp.location}</p>
                          </div>
                          <span className="match-pill">{opp.match_score}% Match</span>
                        </div>
                        <p className="salary-text">{opp.salary}</p>
                        <div className="tag-cloud">
                          {opp.matched_skills.map((s) => (
                            <span key={s} className="skill-pill strong">✓ {s}</span>
                          ))}
                          {opp.missing_skills.map((s) => (
                            <span key={s} className="skill-pill missing">+ {s}</span>
                          ))}
                        </div>
                        {opp.application_url && (
                          <a
                            href={opp.application_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="apply-direct-btn"
                          >
                            Apply Directly ↗
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {actionResult.action_type === "generate_portfolio_projects" && (
                <div className="project-specs-view">
                  <div className="matched-opps-grid">
                    {actionResult.data.map((project, i) => (
                      <div key={i} className="matched-opp-card">
                        <h4>{project.title}</h4>
                        <p><strong>Stack:</strong> {project.stack}</p>
                        <p>{project.description}</p>
                        <div className="resume-bullet-box">
                          <small><strong>Resume Bullet:</strong> {project.resume_bullet}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {actionResult.action_type === "technical_interview_prep" && (
                <div className="interview-prep-view">
                  {actionResult.data.map((item, i) => (
                    <div key={i} className="interview-q-card">
                      <span className="q-badge">{item.category}</span>
                      <h4>Q{i + 1}: {item.question}</h4>
                      <p><strong>Evaluation Tip:</strong> {item.tip}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DECISION HISTORY & RL FEEDBACK */}
      {activeTab === "history" && (
        <div className="agent-history-tab">
          <div className="rl-feedback-box">
            <h3>⭐ Train the AI Agent (Reinforcement Feedback)</h3>
            <p>
              Your feedback trains the LinUCB multi-armed bandit policy to personalize future career trajectories and recommendations.
            </p>
            <form onSubmit={handleSubmitFeedback} className="feedback-form-inline">
              <div>
                <label>Rating (1 to 5 Stars):</label>
                <select value={ratingValue} onChange={(e) => setRatingValue(e.target.value)}>
                  <option value={5}>⭐⭐⭐⭐⭐ (5) Excellent Recommendation</option>
                  <option value={4}>⭐⭐⭐⭐ (4) Very Helpful</option>
                  <option value={3}>⭐⭐⭐ (3) Average</option>
                  <option value={2}>⭐⭐ (2) Needs Improvement</option>
                  <option value={1}>⭐ (1) Irrelevant</option>
                </select>
              </div>

              <div>
                <label>Feedback Note (Optional):</label>
                <input
                  type="text"
                  placeholder="e.g. Great roadmap steps, spot-on project ideas"
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                />
              </div>

              <button type="submit" disabled={isSubmittingRating}>
                {isSubmittingRating ? "Submitting..." : "Submit Reward"}
              </button>
            </form>
          </div>

          <div className="history-timeline">
            <h3>Recent Agent Decisions ({history.length})</h3>
            {loadingHistory ? (
              <p>Loading agent action history...</p>
            ) : history.length === 0 ? (
              <p>No actions logged yet. Run an audit or chat with the agent to generate history.</p>
            ) : (
              <div className="history-cards">
                {history.map((item) => (
                  <div key={item.id} className="history-item-card">
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong>⚡ {item.action_type.replace(/_/g, " ").toUpperCase()}</strong>
                      <small>{new Date(item.created_at).toLocaleString()}</small>
                    </div>
                    <p style={{ margin: "6px 0", color: "#374151" }}>{item.explanation}</p>
                    <small style={{ color: "#6b7280" }}>Policy: {item.policy_name}</small>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
