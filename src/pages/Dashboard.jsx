import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bot,
  Calendar,
  Compass,
  Flame,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { toast } from "react-toastify";
import api from "../api";
import DailyMissionCard from "../components/DailyMissionCard";
import LevelCard from "../components/LevelCard";
import ProgressChart from "../components/ProgressChart";

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [agentData, setAgentData] = useState(null);
  const [missions, setMissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [completingKey, setCompletingKey] = useState(null);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setError("");
    const [dashRes, recRes, missionRes] = await Promise.allSettled([
      api.get("/dashboard"),
      api.get("/career-recommendations"),
      api.get("/api/gamification/missions"),
    ]);

    if (dashRes.status === "fulfilled") {
      setData(dashRes.value.data);
    } else {
      const err = dashRes.reason;
      const status = err?.response?.status;
      setError(
        status === 401 || status === 403
          ? "Your session may have expired. Please log in again."
          : err?.response?.data?.detail ||
              "Unable to load dashboard. Please check that the backend is running."
      );
    }

    if (recRes.status === "fulfilled") {
      setAgentData(recRes.value.data);
    }
    if (missionRes.status === "fulfilled") {
      setMissions(missionRes.value.data?.missions || []);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) {
        await loadDashboard();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadDashboard]);

  async function handleCompleteMission(mission) {
    setCompletingKey(mission.mission_key);
    try {
      const res = await api.post("/api/gamification/missions/complete", {
        mission_key: mission.mission_key,
      });
      if (res.data?.awarded) {
        toast.success(`Quest complete! +${res.data.xp_awarded} XP earned`);
      }
      await loadDashboard();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Unable to claim mission XP.");
    } finally {
      setCompletingKey(null);
    }
  }

  if (loading) {
    return <div className="cp-card">Loading your career dashboard...</div>;
  }

  if (error) {
    return (
      <div className="cp-card">
        <h2 style={{ marginTop: 0 }}>Dashboard Unavailable</h2>
        <p role="alert">{error}</p>
        <div style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
          <button type="button" className="cp-btn cp-btn-primary" onClick={loadDashboard}>
            Try Again
          </button>
          <Link to="/login" className="cp-btn cp-btn-secondary">
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  const statistics = data?.statistics || {};
  const student = data?.student || {};
  const profile = student.profile || {};
  const gamification = data?.gamification || {};

  const displayName =
    profile.full_name ||
    profile.name ||
    student.full_name ||
    student.name ||
    student.username ||
    "Student";

  const skillGap = data?.skill_gap || {
    strong_skills: [],
    partial_skills: [],
    missing_skills: [],
  };

  const recommendations =
    agentData?.recommendations?.length > 0
      ? agentData.recommendations
      : data?.all_recommendations || [];
  const topCareer = recommendations[0] || data?.top_recommendation;
  const readinessScore = Math.round(Number(topCareer?.match_score ?? 0));

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  const pendingMissionsCount = missions.filter((m) => !m.completed).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
      {/* A. Welcome Section */}
      <section className="cp-card cp-card-accent">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "16px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ maxWidth: "700px" }}>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "8px" }}>
              <span className="cp-badge cp-badge-cyan">
                <Calendar size={12} /> {todayFormatted}
              </span>
              <span className="cp-badge cp-badge-purple">
                <Bot size={12} /> AI Companion: {pendingMissionsCount > 0 ? `${pendingMissionsCount} quests ready today` : "All daily quests clear"}
              </span>
            </div>

            <h2 className="cp-title-xl">Welcome back, {displayName}!</h2>
            <p className="cp-subtitle" style={{ lineHeight: 1.6 }}>
              {agentData?.agent_explanation ||
                `Consistent daily progress compounds fast. Focus on ${profile.target_role || topCareer?.career || "your target CS/IT role"} one milestone at a time.`}
            </p>
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <Link to="/missions" className="cp-btn cp-btn-primary">
              <Target size={16} /> Daily Missions
            </Link>
            <Link to="/agent" className="cp-btn cp-btn-secondary">
              <Bot size={16} /> AI Mentor
            </Link>
          </div>
        </div>
      </section>

      {/* B. Student Progress Overview */}
      <LevelCard overview={gamification} />

      <section className="cp-grid-4">
        <Link to="/skills" className="cp-card" style={{ textDecoration: "none", color: "inherit" }}>
          <div style={{ fontSize: "12.5px", color: "var(--cp-text-secondary)", fontWeight: 600 }}>
            Skills Completed
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, margin: "6px 0", color: "var(--cp-cyan)" }}>
            {statistics.total_skills ?? 0}
          </div>
          <span style={{ fontSize: "12.5px", color: "var(--cp-purple)", fontWeight: 600 }}>
            Open Skill Tree →
          </span>
        </Link>

        <Link to="/roadmap" className="cp-card" style={{ textDecoration: "none", color: "inherit" }}>
          <div style={{ fontSize: "12.5px", color: "var(--cp-text-secondary)", fontWeight: 600 }}>
            Roadmap Completion
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, margin: "6px 0", color: "var(--cp-purple)" }}>
            {statistics.roadmap_progress_percentage ?? 0}%
          </div>
          <span style={{ fontSize: "12.5px", color: "var(--cp-cyan)", fontWeight: 600 }}>
            {statistics.completed_roadmap_steps ?? 0}/{statistics.total_roadmap_steps ?? 0} steps done →
          </span>
        </Link>

        <Link to="/careers" className="cp-card" style={{ textDecoration: "none", color: "inherit" }}>
          <div style={{ fontSize: "12.5px", color: "var(--cp-text-secondary)", fontWeight: 600 }}>
            Career Readiness
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, margin: "6px 0", color: "var(--cp-green)" }}>
            {readinessScore}%
          </div>
          <span style={{ fontSize: "12.5px", color: "var(--cp-text-secondary)", fontWeight: 600 }}>
            {topCareer?.career || topCareer?.title || "Add skills to match"}
          </span>
        </Link>

        <Link to="/achievements" className="cp-card" style={{ textDecoration: "none", color: "inherit" }}>
          <div style={{ fontSize: "12.5px", color: "var(--cp-text-secondary)", fontWeight: 600 }}>
            Learning Streak &amp; XP
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, margin: "6px 0", color: "var(--cp-amber)", display: "flex", alignItems: "center", gap: "6px" }}>
            <Flame size={22} /> {gamification.current_streak ?? 0}d
          </div>
          <span style={{ fontSize: "12.5px", color: "var(--cp-cyan)", fontWeight: 600 }}>
            {gamification.total_xp ?? 0} Total XP →
          </span>
        </Link>
      </section>

      {/* C. Daily Missions */}
      <section>
        <div className="cp-section-header">
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
              <Sparkles size={19} color="var(--cp-purple)" /> Daily Missions
            </h2>
            <p className="cp-subtitle">
              Actionable tasks generated from your skills, target career, and roadmap progress.
            </p>
          </div>
          <Link to="/missions" className="cp-btn cp-btn-secondary">
            View All Missions <ArrowRight size={15} />
          </Link>
        </div>

        <div className="cp-grid-3">
          {missions.slice(0, 3).map((mission) => (
            <DailyMissionCard
              key={`${mission.mission_key}-${mission.period_key}`}
              mission={mission}
              completing={completingKey === mission.mission_key}
              onComplete={handleCompleteMission}
            />
          ))}
        </div>
      </section>

      {/* E. Learning Progress Charts */}
      <section>
        <div className="cp-section-header">
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
              <TrendingUp size={19} color="var(--cp-cyan)" /> Learning Progress &amp; Readiness
            </h2>
          </div>
        </div>
        <ProgressChart
          weeklyActivity={gamification.weekly_activity || []}
          skillGap={skillGap}
          roadmapPercentage={statistics.roadmap_progress_percentage ?? 0}
          recommendations={recommendations}
        />
      </section>

      {/* D. Career Recommendations */}
      <section>
        <div className="cp-section-header">
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
              <Compass size={19} color="var(--cp-blue)" /> Top Career Recommendations
            </h2>
            <p className="cp-subtitle">
              Powered by weighted skill proficiency matching &amp; LinUCB reinforcement adaptation.
            </p>
          </div>
          <Link to="/careers" className="cp-btn cp-btn-secondary">
            Explore Career Universe <ArrowRight size={15} />
          </Link>
        </div>

        {recommendations.length === 0 ? (
          <div className="cp-card">
            <p style={{ margin: 0 }}>
              No career recommendations available yet. Add your skills in My Skills to unlock role matches.
            </p>
          </div>
        ) : (
          <div className="cp-grid-3">
            {recommendations.slice(0, 3).map((career, index) => {
              const title = career.career || career.title || "Career";
              const match = Math.round(Number(career.match_score ?? 0));
              const required = [
                ...(career.strong_skills || []),
                ...(career.partial_skills || []),
              ].slice(0, 4);
              const missing = (career.missing_skills || []).slice(0, 4);

              return (
                <article key={career.career_id || career.id || index} className="cp-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                    <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700 }}>{title}</h3>
                    <span className="cp-badge cp-badge-purple">{match}% Match</span>
                  </div>

                  <p style={{ margin: 0, fontSize: "13px", color: "var(--cp-text-secondary)", lineHeight: 1.5 }}>
                    {career.description || "Explore skills and learning milestones for this career."}
                  </p>

                  <div className="cp-progress-track">
                    <div className="cp-progress-fill" style={{ width: `${match}%` }} />
                  </div>

                  <div style={{ fontSize: "12.5px" }}>
                    <strong style={{ display: "block", marginBottom: "4px" }}>Matched / Partial:</strong>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                      {required.length > 0 ? (
                        required.map((s) => (
                          <span key={String(s)} className="cp-badge cp-badge-green">
                            {typeof s === "string" ? s : s.name || s.skill_name}
                          </span>
                        ))
                      ) : (
                        <span style={{ color: "var(--cp-text-muted)" }}>None yet</span>
                      )}
                    </div>
                  </div>

                  <div style={{ fontSize: "12.5px" }}>
                    <strong style={{ display: "block", marginBottom: "4px" }}>Missing Skills:</strong>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                      {missing.length > 0 ? (
                        missing.map((s) => (
                          <span key={String(s)} className="cp-badge cp-badge-red">
                            {typeof s === "string" ? s : s.name || s.skill_name}
                          </span>
                        ))
                      ) : (
                        <span style={{ color: "var(--cp-green)" }}>All core skills matched!</span>
                      )}
                    </div>
                  </div>

                  <Link
                    to={`/roadmap?targetRole=${encodeURIComponent(title)}`}
                    className="cp-btn cp-btn-primary"
                    style={{ marginTop: "auto" }}
                  >
                    Explore Career <ArrowRight size={15} />
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
