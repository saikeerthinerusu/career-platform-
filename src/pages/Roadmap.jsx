import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import api from "../api";

export default function Roadmap() {
  const [searchParams] = useSearchParams();
  const [careers, setCareers] = useState([]);
  const [careerId, setCareerId] = useState("");
  const [customCareer, setCustomCareer] = useState("");
  const [roadmapData, setRoadmapData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [savingStepId, setSavingStepId] = useState(null);
  const [filterStage, setFilterStage] = useState("all");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadCareersList() {
      try {
        let list = [];
        try {
          const res = await api.get("/careers");
          list = res.data || [];
        } catch {
          const res = await api.get("/career-recommendations");
          const recs = res.data.recommendations || [];
          list = recs.map((item) => ({
            id: item.career_id || item.id,
            title: item.career || item.title,
          }));
        }

        if (!active) return;
        setCareers(list);

        const targetParam = searchParams.get("targetRole")?.toLowerCase();
        const idParam = searchParams.get("careerId");

        let selectedId = "";
        if (idParam && list.some((c) => String(c.id) === idParam)) {
          selectedId = idParam;
        } else if (targetParam) {
          const found = list.find(
            (c) =>
              c.title.toLowerCase().includes(targetParam) ||
              targetParam.includes(c.title.toLowerCase())
          );
          if (found) selectedId = String(found.id);
        }

        if (!selectedId) {
          try {
            const profRes = await api.get("/profile");
            const target = (profRes.data?.target_role || "").toLowerCase();
            if (target) {
              const found = list.find(
                (c) =>
                  c.title.toLowerCase().includes(target) ||
                  target.includes(c.title.toLowerCase())
              );
              if (found) selectedId = String(found.id);
            }
          } catch {
            // ignore
          }
        }

        if (!selectedId && list.length > 0) {
          selectedId = String(list[0].id);
        }

        if (!active) return;
        if (selectedId) {
          setCareerId(selectedId);
        } else {
          setError("No careers catalog available.");
          setLoading(false);
        }
      } catch (err) {
        if (!active) return;
        setError(err.response?.data?.detail || "Unable to load careers.");
        setLoading(false);
      }
    }

    loadCareersList();
    return () => {
      active = false;
    };
  }, [searchParams]);

  useEffect(() => {
    if (!careerId) return;
    let active = true;
    async function loadDynamicRoadmap(id) {
      try {
        const response = await api.get(`/roadmap/${id}`);
        if (active) {
          setError("");
          setRoadmapData(response.data);
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.detail || "Unable to load dynamic roadmap.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDynamicRoadmap(careerId);
    return () => {
      active = false;
    };
  }, [careerId]);

  async function handleRegenerateRoadmap() {
    setRegenerating(true);
    try {
      const response = await api.post(`/roadmap/regenerate/${careerId}`);
      setRoadmapData(response.data);
      toast.success("Dynamic roadmap successfully regenerated based on your latest skills!");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to regenerate roadmap.");
    } finally {
      setRegenerating(false);
    }
  }

  async function handleGenerateCustomRoadmap(e) {
    e.preventDefault();
    if (!customCareer.trim()) return;

    setRegenerating(true);
    try {
      const response = await api.post("/roadmap/custom-generate", {
        career_title: customCareer.trim(),
      });
      setRoadmapData(response.data);
      setCustomCareer("");
      toast.success(`Dynamic roadmap created for "${response.data.career}"!`);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to generate custom roadmap.");
    } finally {
      setRegenerating(false);
    }
  }

  async function toggleStep(step, checked) {
    setSavingStepId(step.step_id);

    try {
      const response = await api.put(`/roadmap/progress/${step.step_id}`, {
        completed: checked,
      });

      setRoadmapData((prev) => {
        if (!prev) return prev;
        const updatedSteps = prev.roadmap.map((item) =>
          item.step_id === step.step_id
            ? { ...item, completed: checked, status: checked ? "completed" : "in_progress" }
            : item
        );
        const completedCount = updatedSteps.filter((s) => s.completed).length;
        const newPct = Math.round((completedCount / updatedSteps.length) * 100);

        return {
          ...prev,
          roadmap: updatedSteps,
          completed_steps: completedCount,
          progress_percentage: newPct,
        };
      });

      const xpAwarded = response.data?.xp_result?.xp_awarded;
      toast.success(
        checked
          ? xpAwarded
            ? `Milestone completed! +${xpAwarded} XP earned`
            : "Milestone marked as completed!"
          : "Milestone updated."
      );
    } catch (err) {
      toast.error(err.response?.data?.detail || "Unable to save progress.");
    } finally {
      setSavingStepId(null);
    }
  }

  const steps = roadmapData?.roadmap || [];
  const completedCount = roadmapData?.completed_steps ?? steps.filter((s) => s.completed).length;
  const percentage = roadmapData?.progress_percentage ?? (steps.length ? Math.round((completedCount / steps.length) * 100) : 0);

  const visibleSteps = steps.filter((step) => {
    if (filterStage === "completed") return step.completed;
    if (filterStage === "pending") return !step.completed;
    return true;
  });

  return (
    <div className="page-content dynamic-roadmap-page">
      {/* Title & Guidance Header */}
      <div className="roadmap-header-section">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h1>Dynamic Learning Roadmap</h1>
            <p>Automatically synthesized career curriculum tailored to your real skills, missing competencies, and learning velocity.</p>
          </div>

          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              className="btn-regenerate-roadmap"
              disabled={regenerating || loading}
              onClick={handleRegenerateRoadmap}
            >
              {regenerating ? "Synthesizing..." : "⚡ Re-sync With My Skills"}
            </button>
            <Link to="/agent" className="btn-ask-agent">
              Ask AI Agent →
            </Link>
          </div>
        </div>

        {/* AI Agent Dynamic Guidance Banner */}
        {roadmapData?.ai_guidance && (
          <div className="roadmap-ai-guidance-banner">
            <span className="banner-icon">🤖</span>
            <div>
              <strong>AI Agent Milestone Advisor:</strong>
              <p>{roadmapData.ai_guidance}</p>
            </div>
          </div>
        )}
      </div>

      {error && <p role="alert" className="error-text">{error}</p>}

      {/* Selectors Bar */}
      <div className="roadmap-controls-bar">
        <div className="selector-group">
          <label htmlFor="roadmap-career">Target Career Role:</label>
          <select
            id="roadmap-career"
            value={careerId}
            onChange={(e) => setCareerId(e.target.value)}
            disabled={careers.length === 0 || loading}
          >
            {careers.map((career) => (
              <option key={career.id} value={career.id}>
                {career.title}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleGenerateCustomRoadmap} className="custom-role-form">
          <label htmlFor="custom-role">Or Generate for Custom Career:</label>
          <div style={{ display: "flex", gap: "6px" }}>
            <input
              id="custom-role"
              type="text"
              placeholder="e.g. Cloud DevOps Engineer, Mobile iOS Dev..."
              value={customCareer}
              onChange={(e) => setCustomCareer(e.target.value)}
            />
            <button type="submit" disabled={regenerating || !customCareer.trim()}>
              Build Roadmap
            </button>
          </div>
        </form>
      </div>

      {/* Dynamic Progress Card */}
      <div className="roadmap-progress-card">
        <div className="roadmap-progress-heading">
          <div>
            <h2>{roadmapData?.career || "Target Career Curriculum"}</h2>
            <p>
              {completedCount} of {steps.length} progressive milestones completed
              {roadmapData?.weekly_hours_allocated ? ` • Target ~${roadmapData.weekly_hours_allocated} hrs/week` : ""}
            </p>
          </div>
          <div style={{ textAlign: "right" }}>
            <span className="progress-percentage-display">{percentage}%</span>
            <small style={{ display: "block", color: "#6b7280" }}>Career Readiness</small>
          </div>
        </div>

        <div className="roadmap-progress-track">
          <div
            className="roadmap-progress-fill"
            style={{ width: `${percentage}%` }}
          />
        </div>

        {/* Filter Chips */}
        <div className="roadmap-filter-chips">
          <button
            type="button"
            className={filterStage === "all" ? "filter-chip active" : "filter-chip"}
            onClick={() => setFilterStage("all")}
          >
            All Milestones ({steps.length})
          </button>
          <button
            type="button"
            className={filterStage === "pending" ? "filter-chip active" : "filter-chip"}
            onClick={() => setFilterStage("pending")}
          >
            To Learn ({steps.length - completedCount})
          </button>
          <button
            type="button"
            className={filterStage === "completed" ? "filter-chip active" : "filter-chip"}
            onClick={() => setFilterStage("completed")}
          >
            Completed ({completedCount})
          </button>
        </div>
      </div>

      {/* Steps List */}
      {loading ? (
        <p className="loading-text">Synthesizing personalized learning milestones...</p>
      ) : (
        <div className="dynamic-roadmap-steps">
          {visibleSteps.map((step, index) => {
            const firstIncompleteId = steps.find((s) => !s.completed)?.step_id;
            const milestoneState = step.completed
              ? "Completed"
              : step.step_id === firstIncompleteId
                ? "Current Mission"
                : "Upcoming";
            const prevStepTitle =
              index > 0 ? visibleSteps[index - 1]?.title : null;

            return (
              <section
                key={step.step_id || index}
                className={`roadmap-step-card ${step.completed ? "is-completed" : ""}`}
              >
                {/* Step Number & Indicator */}
                <div className={`roadmap-step-badge ${step.completed ? "done" : ""}`}>
                  {step.completed ? "✓" : step.order_number || index + 1}
                </div>

                <div className="roadmap-step-body">
                  <div className="step-top-meta">
                    <span className="step-phase-pill">{step.stage}</span>
                    <span
                      className={`cp-badge ${
                        milestoneState === "Completed"
                          ? "cp-badge-green"
                          : milestoneState === "Current Mission"
                            ? "cp-badge-purple"
                            : "cp-badge-blue"
                      }`}
                    >
                      {milestoneState}
                    </span>
                    <span className="step-duration-pill">⏱️ {step.estimated_duration}</span>
                    <span className={`step-difficulty-pill ${step.difficulty?.toLowerCase()}`}>
                      {step.difficulty}
                    </span>
                    {step.auto_mastered && (
                      <span className="step-mastered-pill">✨ Auto-Mastered from Profile Skills</span>
                    )}
                  </div>

                  {prevStepTitle && (
                    <div style={{ fontSize: "12px", color: "var(--cp-text-muted)", marginBottom: "4px" }}>
                      Prerequisite: {prevStepTitle}
                    </div>
                  )}

                  <h3 className="step-title">{step.title}</h3>
                  <p className="step-desc">{step.description}</p>

                  {/* Skills Tags */}
                  {step.skills?.length > 0 && (
                    <div className="step-skills-row">
                      <span className="meta-label">Skills to master:</span>
                      {step.skills.map((skill) => (
                        <span key={skill} className="roadmap-skill-tag">
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Hands-on Capstone Task */}
                  {step.project_task && (
                    <div className="step-practical-task">
                      <strong>🛠️ Hands-On Milestone Task:</strong>
                      <p>{step.project_task}</p>
                    </div>
                  )}

                  {/* Curated Resources */}
                  {step.resources?.length > 0 && (
                    <div className="step-resources-list">
                      <strong>📚 Curated Learning Resources:</strong>
                      <div className="resource-links-grid">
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

                  {/* Completion Action */}
                  <div className="step-completion-row">
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={step.completed}
                        disabled={savingStepId === step.step_id}
                        onChange={(e) => toggleStep(step, e.target.checked)}
                      />
                      <span>
                        {savingStepId === step.step_id
                          ? "Saving..."
                          : step.completed
                          ? "Marked as Completed"
                          : "Mark milestone as complete"}
                      </span>
                    </label>

                    <Link
                      to="/agent"
                      className="step-agent-link"
                    >
                      Ask AI Agent about this step →
                    </Link>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {percentage === 100 && steps.length > 0 && (
        <div className="roadmap-celebration-card">
          <h2>🎉 Congratulations! You have completed all milestones!</h2>
          <p>Your skill readiness for {roadmapData?.career} is 100%. Explore live real opportunities to apply now!</p>
          <Link to="/opportunities" className="btn-explore-opps">
            Explore Matching Opportunities →
          </Link>
        </div>
      )}
    </div>
  );
}
