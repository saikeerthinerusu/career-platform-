import { CheckCircle2, Clock, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

const DIFFICULTY_TONE = {
  Easy: "cp-badge-green",
  Medium: "cp-badge-blue",
  Hard: "cp-badge-purple",
};

export default function DailyMissionCard({ mission, onComplete, completing }) {
  const isCompleted = Boolean(mission.completed);
  const progressPct = Math.max(0, Math.min(100, Number(mission.progress_percentage ?? (isCompleted ? 100 : 0))));

  return (
    <article
      className="cp-card"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        borderColor: isCompleted ? "rgba(34, 197, 94, 0.45)" : undefined,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          <span className={`cp-badge ${DIFFICULTY_TONE[mission.difficulty] || "cp-badge-blue"}`}>
            {mission.difficulty}
          </span>
          <span className="cp-badge cp-badge-cyan" style={{ textTransform: "capitalize" }}>
            {mission.category}
          </span>
        </div>

        <span className="cp-badge cp-badge-purple">
          <Sparkles size={12} /> +{mission.xp_reward} XP
        </span>
      </div>

      <div>
        <h3 style={{ margin: "0 0 6px", fontSize: "16px", fontWeight: 700 }}>
          {mission.title}
        </h3>
        <p style={{ margin: 0, fontSize: "13.5px", color: "var(--cp-text-secondary)", lineHeight: 1.55 }}>
          {mission.description}
        </p>
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--cp-text-muted)", marginBottom: "6px" }}>
          <span>
            Progress: {mission.progress_current ?? (isCompleted ? 1 : 0)}/{mission.target ?? 1}
          </span>
          {mission.due_date && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <Clock size={12} /> Due {mission.due_date}
            </span>
          )}
        </div>
        <div className="cp-progress-track">
          <div
            className="cp-progress-fill"
            style={{
              width: `${progressPct}%`,
              background: isCompleted ? "var(--cp-green)" : undefined,
            }}
          />
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginTop: "auto", paddingTop: "4px" }}>
        {mission.action_route ? (
          <Link
            to={mission.action_route}
            style={{ fontSize: "13px", fontWeight: 600, color: "var(--cp-cyan)", textDecoration: "none" }}
          >
            Open module →
          </Link>
        ) : (
          <span />
        )}

        {isCompleted ? (
          <span className="cp-badge cp-badge-green">
            <CheckCircle2 size={14} /> Completed
          </span>
        ) : (
          <button
            type="button"
            className="cp-btn cp-btn-primary"
            style={{ padding: "8px 14px", fontSize: "13px" }}
            disabled={completing}
            onClick={() => onComplete?.(mission)}
          >
            {completing ? "Claiming..." : "Complete & Claim XP"}
          </button>
        )}
      </div>
    </article>
  );
}
