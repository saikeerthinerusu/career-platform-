import { useState } from "react";
import { AlertCircle, ArrowUpRight, GitBranch, Sparkles } from "lucide-react";
import { toast } from "react-toastify";
import api from "../api";

const PRESET_QUERIES = [
  "What if I learn Python in 30 days?",
  "What if I improve my DSA skills?",
  "What if I learn React and SQL?",
  "What if I learn Docker and Cloud?",
];

export default function WhatIf() {
  const [query, setQuery] = useState("What if I learn Python and SQL?");
  const [customSkillsText, setCustomSkillsText] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  async function runSimulation(overrideQuery) {
    const q = (overrideQuery ?? query).trim();
    const extraSkills = customSkillsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (!q && extraSkills.length === 0) {
      toast.error("Enter a question or at least one skill to simulate.");
      return;
    }

    setLoading(true);
    try {
      const res = await api.post("/api/what-if/simulate", {
        query: q,
        skills: extraSkills,
      });
      setResult(res.data);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Simulation failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div>
        <h2 className="cp-title-xl" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <GitBranch size={24} color="var(--cp-purple)" /> What-If Career Simulator
        </h2>
        <p className="cp-subtitle">
          Simulate adding new skills against your real saved profile and career requirements.
        </p>
      </div>

      <section className="cp-card cp-card-accent">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSimulation();
          }}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div>
            <label htmlFor="whatif-query" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
              Ask a What-If scenario
            </label>
            <input
              id="whatif-query"
              className="cp-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. What if I learn Python in 30 days?"
            />
          </div>

          <div>
            <label htmlFor="whatif-skills" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
              Additional hypothetical skills (comma-separated, optional)
            </label>
            <input
              id="whatif-skills"
              className="cp-input"
              value={customSkillsText}
              onChange={(e) => setCustomSkillsText(e.target.value)}
              placeholder="e.g. TypeScript, FastAPI, Machine Learning"
            />
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {PRESET_QUERIES.map((preset) => (
              <button
                key={preset}
                type="button"
                className="cp-btn cp-btn-secondary"
                style={{ fontSize: "12.5px", padding: "7px 12px" }}
                onClick={() => {
                  setQuery(preset);
                  runSimulation(preset);
                }}
              >
                {preset}
              </button>
            ))}
          </div>

          <div>
            <button type="submit" className="cp-btn cp-btn-primary" disabled={loading}>
              <Sparkles size={16} /> {loading ? "Simulating..." : "Run Career Simulation"}
            </button>
          </div>
        </form>
      </section>

      {result && (
        <>
          <div className="cp-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>
                Estimated Simulation Results
              </h3>
              <span className="cp-badge cp-badge-amber">
                <AlertCircle size={13} /> Estimated Projection (Not Guaranteed)
              </span>
            </div>

            <div style={{ marginBottom: "14px" }}>
              <strong style={{ fontSize: "13px" }}>Simulated Skills Gained:</strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
                {result.skills_gained?.length > 0 ? (
                  result.skills_gained.map((s) => (
                    <span key={s} className="cp-badge cp-badge-green">+{s}</span>
                  ))
                ) : (
                  <span style={{ fontSize: "13px", color: "var(--cp-text-secondary)" }}>
                    You already hold all skills mentioned in your query!
                  </span>
                )}
              </div>
            </div>

            {result.suggested_learning_path?.length > 0 && (
              <div style={{ padding: "12px", borderRadius: "12px", background: "var(--cp-surface-2)", border: "1px solid var(--cp-border)", marginBottom: "14px" }}>
                <strong style={{ fontSize: "13px" }}>Suggested Learning Path:</strong>
                <ul style={{ margin: "6px 0 0", paddingLeft: "18px", fontSize: "13.5px", color: "var(--cp-text-secondary)" }}>
                  {result.suggested_learning_path.map((step, idx) => (
                    <li key={idx} style={{ marginBottom: "4px" }}>{step}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="cp-grid-2">
              {(result.estimated_career_impacts || []).map((item) => (
                <article key={item.career} className="cp-card" style={{ background: "var(--cp-surface-2)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>{item.career}</h4>
                    <span className={`cp-badge ${item.delta > 0 ? "cp-badge-green" : "cp-badge-blue"}`}>
                      <ArrowUpRight size={13} /> {item.before_score}% → {item.estimated_after_score}%
                      {item.delta > 0 ? ` (+${item.delta}%)` : ""}
                    </span>
                  </div>

                  <div className="cp-progress-track" style={{ marginBottom: "10px" }}>
                    <div className="cp-progress-fill" style={{ width: `${item.estimated_after_score}%` }} />
                  </div>

                  <div style={{ fontSize: "12.5px", color: "var(--cp-text-secondary)" }}>
                    <strong>Remaining skill gaps:</strong>{" "}
                    {item.remaining_gaps?.length > 0 ? item.remaining_gaps.join(", ") : "None"}
                  </div>
                </article>
              ))}
            </div>

            <p style={{ margin: "14px 0 0", fontSize: "12.5px", color: "var(--cp-text-muted)" }}>
              {result.disclaimer}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
