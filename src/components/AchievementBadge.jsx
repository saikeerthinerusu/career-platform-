import {
  Award,
  Code2,
  Flame,
  Flag,
  Footprints,
  Hammer,
  Lock,
  Sparkles,
} from "lucide-react";

const ICON_MAP = {
  footprints: Footprints,
  code: Code2,
  sparkles: Sparkles,
  flag: Flag,
  hammer: Hammer,
  flame: Flame,
};

export default function AchievementBadge({ achievement }) {
  const IconComp = ICON_MAP[achievement.icon] || Award;
  const unlocked = Boolean(achievement.unlocked);

  return (
    <article
      className="cp-card"
      style={{
        opacity: unlocked ? 1 : 0.68,
        borderColor: unlocked ? "rgba(139, 92, 246, 0.45)" : undefined,
        background: unlocked ? "var(--cp-gradient-surface), var(--cp-surface)" : undefined,
        display: "flex",
        gap: "14px",
        alignItems: "flex-start",
      }}
    >
      <div
        style={{
          width: "48px",
          height: "48px",
          borderRadius: "13px",
          background: unlocked ? "var(--cp-gradient-brand)" : "var(--cp-surface-2)",
          color: unlocked ? "#fff" : "var(--cp-text-muted)",
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
        }}
      >
        {unlocked ? <IconComp size={22} /> : <Lock size={20} />}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 700 }}>
            {achievement.title}
          </h3>
          <span className={`cp-badge ${unlocked ? "cp-badge-green" : "cp-badge-purple"}`}>
            {unlocked ? "Unlocked" : `+${achievement.xp_reward} XP`}
          </span>
        </div>

        <p style={{ margin: "6px 0 0", fontSize: "13px", color: "var(--cp-text-secondary)", lineHeight: 1.5 }}>
          {achievement.description}
        </p>

        {unlocked && achievement.unlocked_at && (
          <small style={{ display: "block", marginTop: "8px", color: "var(--cp-text-muted)" }}>
            Unlocked on {new Date(achievement.unlocked_at).toLocaleDateString()}
          </small>
        )}
      </div>
    </article>
  );
}
