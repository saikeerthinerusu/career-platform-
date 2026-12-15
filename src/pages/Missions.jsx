import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Flame, Target } from "lucide-react";
import api from "../api";
import DailyMissionCard from "../components/DailyMissionCard";
import LevelCard from "../components/LevelCard";

const CATEGORY_TABS = [
  { key: "all", label: "All Quests" },
  { key: "daily", label: "Daily" },
  { key: "coding", label: "Coding Challenges" },
  { key: "roadmap", label: "Roadmap" },
  { key: "career", label: "Career" },
  { key: "weekly", label: "Weekly Challenges" },
];

export default function Missions() {
  const [missionsBundle, setMissionsBundle] = useState(null);
  const [overview, setOverview] = useState(null);
  const [category, setCategory] = useState("all");
  const [completingKey, setCompletingKey] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [mRes, oRes] = await Promise.all([
        api.get("/api/gamification/missions"),
        api.get("/api/gamification/overview"),
      ]);
      setMissionsBundle(mRes.data);
      setOverview(oRes.data);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Unable to load missions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadData(false);
    })();
  }, [loadData]);

  async function handleComplete(mission) {
    setCompletingKey(mission.mission_key);
    try {
      const res = await api.post("/api/gamification/missions/complete", {
        mission_key: mission.mission_key,
      });
      if (res.data?.awarded) {
        toast.success(
          `Mission complete! +${res.data.xp_awarded} XP${res.data.streak_bonus ? ` (+${res.data.streak_bonus} streak bonus!)` : ""}`
        );
      } else {
        toast.info("Mission already completed for this period.");
      }
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Unable to complete mission.");
    } finally {
      setCompletingKey(null);
    }
  }

  const missions = missionsBundle?.missions || [];
  const filtered = missions.filter((m) =>
    category === "all" ? true : m.category === category
  );
  const completedCount = missions.filter((m) => m.completed).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="cp-section-header">
        <div>
          <h2 className="cp-title-xl" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Target size={24} color="var(--cp-purple)" /> Daily Quests &amp; Weekly Challenges
          </h2>
          <p className="cp-subtitle">
            Tailored to your target role ({missionsBundle?.target_role || "CS / IT"}) and active skill gaps.
          </p>
        </div>

        <span className="cp-badge cp-badge-amber">
          <Flame size={14} /> {completedCount}/{missions.length} Completed
        </span>
      </div>

      {overview && <LevelCard overview={overview} />}

      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`cp-btn ${category === tab.key ? "cp-btn-primary" : "cp-btn-secondary"}`}
            onClick={() => setCategory(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="cp-card">Loading personalized quests...</div>
      ) : filtered.length === 0 ? (
        <div className="cp-card">No missions in this category right now.</div>
      ) : (
        <div className="cp-grid-3">
          {filtered.map((mission) => (
            <DailyMissionCard
              key={`${mission.mission_key}-${mission.period_key}`}
              mission={mission}
              completing={completingKey === mission.mission_key}
              onComplete={handleComplete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
