import { Flame, ShieldCheck, Trophy } from "lucide-react";
import XPProgress from "./XPProgress";

export default function LevelCard({ overview }) {
  const level = overview?.level ?? 1;
  const title = overview?.title || "Explorer";
  const totalXp = overview?.total_xp ?? 0;
  const streak = overview?.current_streak ?? 0;
  const longestStreak = overview?.longest_streak ?? 0;
  const unlockedCount = overview?.achievements_unlocked_count ?? 0;
  const totalAch = overview?.achievements_total_count ?? 6;

  return (
    <div className="cp-card cp-card-accent">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "14px",
          flexWrap: "wrap",
          marginBottom: "14px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div
            style={{
              width: "54px",
              height: "54px",
              borderRadius: "14px",
              background: "var(--cp-gradient-brand)",
              color: "#fff",
              display: "grid",
              placeItems: "center",
              fontSize: "20px",
              fontWeight: 800,
              boxShadow: "0 8px 20px rgba(139, 92, 246, 0.35)",
            }}
          >
            L{level}
          </div>
          <div>
            <div style={{ fontSize: "12px", color: "var(--cp-cyan)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Career Rank
            </div>
            <h3 style={{ margin: "2px 0 0", fontSize: "20px", fontWeight: 800 }}>
              {title}
            </h3>
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <span className="cp-badge cp-badge-amber">
            <Flame size={13} /> {streak}d Streak (Best {longestStreak}d)
          </span>
          <span className="cp-badge cp-badge-green">
            <Trophy size={13} /> {unlockedCount}/{totalAch} Badges
          </span>
          <span className="cp-badge cp-badge-blue">
            <ShieldCheck size={13} /> {totalXp} XP
          </span>
        </div>
      </div>

      <XPProgress
        compact
        level={level}
        title={title}
        totalXp={totalXp}
        nextLevel={overview?.next_level}
        nextLevelTitle={overview?.next_level_title}
        nextLevelXp={overview?.next_level_xp}
        xpToNextLevel={overview?.xp_to_next_level}
        progressPercentage={overview?.progress_percentage}
      />
    </div>
  );
}
