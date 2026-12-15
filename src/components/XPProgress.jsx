import { Sparkles } from "lucide-react";

export default function XPProgress({
  level = 1,
  title = "Explorer",
  totalXp = 0,
  nextLevel = 2,
  nextLevelTitle = "Beginner",
  nextLevelXp = 100,
  xpToNextLevel = 100,
  progressPercentage = 0,
  compact = false,
}) {
  const pct = Math.max(0, Math.min(100, Number(progressPercentage || 0)));

  return (
    <div
      className={compact ? "" : "cp-card cp-card-accent"}
      aria-label="Experience points and level progress"
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          marginBottom: "8px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span className="cp-badge cp-badge-purple">
            <Sparkles size={13} /> Level {level} • {title}
          </span>
          <strong style={{ fontSize: "14px", color: "var(--cp-text)" }}>
            {totalXp} XP
          </strong>
        </div>

        <span style={{ fontSize: "12.5px", color: "var(--cp-text-secondary)" }}>
          {nextLevel
            ? `${xpToNextLevel} XP to Level ${nextLevel} (${nextLevelTitle} at ${nextLevelXp} XP)`
            : "Max Level Reached"}
        </span>
      </div>

      <div className="cp-progress-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="cp-progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
