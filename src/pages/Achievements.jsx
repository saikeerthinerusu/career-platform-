import { useEffect, useState } from "react";
import { Award, History, Layers } from "lucide-react";
import { toast } from "react-toastify";
import api from "../api";
import AchievementBadge from "../components/AchievementBadge";
import LevelCard from "../components/LevelCard";

export default function Achievements() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await api.get("/api/gamification/overview");
        setOverview(res.data);
      } catch (err) {
        toast.error(err.response?.data?.detail || "Unable to load achievements.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return <div className="cp-card">Loading achievements &amp; career rank...</div>;
  }

  const achievements = overview?.achievements || [];
  const levels = overview?.levels || [];
  const recentXp = overview?.recent_xp || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
      <div>
        <h2 className="cp-title-xl" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Award size={24} color="var(--cp-purple)" /> Achievements &amp; Progression
        </h2>
        <p className="cp-subtitle">
          Earn persistent XP from real learning milestones, project builds, and consistent practice.
        </p>
      </div>

      {overview && <LevelCard overview={overview} />}

      {/* Achievement Collection */}
      <section>
        <h3 style={{ margin: "0 0 12px", fontSize: "18px", fontWeight: 700 }}>
          Badge Collection ({overview?.achievements_unlocked_count ?? 0}/{overview?.achievements_total_count ?? 0})
        </h3>
        <div className="cp-grid-3">
          {achievements.map((ach) => (
            <AchievementBadge key={ach.key} achievement={ach} />
          ))}
        </div>
      </section>

      {/* Level Ladder + Recent XP */}
      <div className="cp-grid-2">
        <section className="cp-card">
          <h3 style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
            <Layers size={18} color="var(--cp-cyan)" /> Career Level Ladder
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {levels.map((lvl) => {
              const reached = (overview?.total_xp ?? 0) >= lvl.min_xp;
              const current = overview?.level === lvl.level;
              return (
                <div
                  key={lvl.level}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    background: current ? "var(--cp-gradient-surface)" : "var(--cp-surface-2)",
                    border: current ? "1px solid var(--cp-border-strong)" : "1px solid var(--cp-border)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span className={`cp-badge ${reached ? "cp-badge-purple" : ""}`}>
                      L{lvl.level}
                    </span>
                    <strong>{lvl.title}</strong>
                  </div>
                  <span style={{ fontSize: "13px", color: "var(--cp-text-secondary)" }}>
                    {lvl.min_xp} XP {current ? "• Current" : reached ? "• Unlocked" : ""}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="cp-card">
          <h3 style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
            <History size={18} color="var(--cp-purple)" /> Recent XP History
          </h3>
          {recentXp.length === 0 ? (
            <p style={{ color: "var(--cp-text-secondary)", fontSize: "14px" }}>
              No XP recorded yet. Complete a mission, roadmap step, or skill milestone to earn your first XP!
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {recentXp.map((tx) => (
                <div
                  key={tx.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    background: "var(--cp-surface-2)",
                    border: "1px solid var(--cp-border)",
                    gap: "10px",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "13.5px", fontWeight: 600 }}>{tx.description}</div>
                    <small style={{ color: "var(--cp-text-muted)" }}>
                      {tx.created_at ? new Date(tx.created_at).toLocaleString() : ""}
                    </small>
                  </div>
                  <span className="cp-badge cp-badge-green">+{tx.xp_amount} XP</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
