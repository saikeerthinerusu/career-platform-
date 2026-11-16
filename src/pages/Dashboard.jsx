import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import api from "../api";

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [agentData, setAgentData] = useState(null);
  const [agentHistory, setAgentHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [agentLoading, setAgentLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchDashboard() {
      try {
        setLoading(true);
        setError("");

        const response = await api.get("/dashboard");

        if (!cancelled) {
          setData(response.data);
        }
      } catch (err) {
        if (!cancelled) {
          const status = err.response?.status;

          setError(
            status === 401 || status === 403
              ? "Your session may have expired. Please log in again."
              : err.response?.data?.detail ||
                "Unable to load dashboard. Please check that the backend is running."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    async function fetchAgentData() {
      try {
        const [recommendationsResult, historyResult] =
          await Promise.allSettled([
            api.get("/career-recommendations"),
            api.get("/agent/action-history"),
          ]);

        if (cancelled) return;

        if (recommendationsResult.status === "fulfilled") {
          setAgentData(recommendationsResult.value.data);
        }

        if (historyResult.status === "fulfilled") {
          setAgentHistory(historyResult.value.data);
        }
      } finally {
        if (!cancelled) setAgentLoading(false);
      }
    }

    fetchDashboard();
    fetchAgentData();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="page-content">
        <h1>Dashboard</h1>
        <p>Loading your career dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-content">
        <h1>Dashboard</h1>
        <p role="alert">{error}</p>
        <button onClick={() => window.location.reload()}>
          Try Again
        </button>
        <p><Link to="/login">Go to Login</Link></p>
      </div>
    );
  }

  const statistics = data?.statistics || {};
  const student = data?.student || {};
  const profile = student.profile || {};

  const displayName =
    profile.name ||
    profile.full_name ||
    student.name ||
    student.full_name ||
    data?.student_name ||
    "Student";

  const skillGap = data?.skill_gap || {
    strong_skills: [],
    partial_skills: [],
    missing_skills: [],
  };

  const recommendations = data?.all_recommendations || [];
  const topCareer = data?.top_recommendation;

  const agentRecommendations = agentData?.recommendations || [];
  const agentTopCareer = agentRecommendations[0];
  const graphGap = agentData?.graph_analysis;
  const roadmap = agentData?.roadmap;

  const chartData = [
    { name: "Strong Skills", value: skillGap.strong_skills?.length || 0 },
    { name: "Partial Skills", value: skillGap.partial_skills?.length || 0 },
    { name: "Missing Skills", value: skillGap.missing_skills?.length || 0 },
  ];

  const chartColors = ["#16a34a", "#f59e0b", "#ef4444"];

  return (
    <div className="page-content">
      <h1>Dashboard</h1>

      <p>
        Welcome, {displayName}! Track your career development progress
        in one place.
      </p>

      <div className="dashboard-stats">
        <div className="dashboard-stat-card">
          <span>My Skills</span>
          <h2>{statistics.total_skills ?? 0}</h2>
          <Link to="/skills">Manage skills →</Link>
        </div>

        <div className="dashboard-stat-card">
          <span>Career Recommendations</span>
          <h2>{recommendations.length}</h2>
          <Link to="/careers">Explore careers →</Link>
        </div>

        <div className="dashboard-stat-card">
          <span>Roadmap Progress</span>
          <h2>{statistics.roadmap_progress_percentage ?? 0}%</h2>
          <Link to="/roadmap">Continue learning →</Link>
        </div>

        <div className="dashboard-stat-card">
          <span>Feedback Submitted</span>
          <h2>{statistics.total_feedback ?? 0}</h2>
          <Link to="/feedback">Share feedback →</Link>
        </div>
      </div>

      <div className="dashboard-panels">
        <section className="dashboard-panel">
          <h2>Skill Gap Analysis</h2>
          <p>
            Your skills compared with the requirements of your top
            recommended career.
          </p>

          {chartData.every((item) => item.value === 0) ? (
            <p>Add your skills to see your skill gap.</p>
          ) : (
            <div className="dashboard-chart">
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {chartData.map((entry, index) => (
                      <Cell
                        key={entry.name}
                        fill={chartColors[index]}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}

          <p>
            <strong>Strong skills:</strong>{" "}
            {skillGap.strong_skills?.join(", ") || "None yet"}
          </p>
          <p>
            <strong>Partial skills:</strong>{" "}
            {skillGap.partial_skills?.join(", ") || "None yet"}
          </p>
          <p>
            <strong>Missing skills:</strong>{" "}
            {skillGap.missing_skills?.join(", ") || "None"}
          </p>

          <Link to="/skill-gap">View complete skill gap →</Link>
        </section>

        <section className="dashboard-panel">
          <h2>Top Career Recommendation</h2>

          {topCareer ? (
            <>
              <h3>{topCareer.career || topCareer.title}</h3>
              <p>{topCareer.description || "Explore this career."}</p>
              <p>
                <strong>Match score:</strong> {topCareer.match_score ?? 0}%
              </p>
              <Link to="/careers">View all recommendations →</Link>
            </>
          ) : (
            <p>No career recommendations available yet.</p>
          )}
        </section>

        {/* AI Agent Recommendations */}
        <section className="dashboard-panel">
          <h2>AI Career Agent</h2>
          <p>
            Personalized recommendations generated using your profile,
            skills and Knowledge Graph.
          </p>

          {agentLoading ? (
            <p>AI Agent is analyzing your profile...</p>
          ) : agentTopCareer ? (
            <>
              <h3>
                {agentTopCareer.career || agentTopCareer.title}
              </h3>

              <p>
                <strong>Match score:</strong>{" "}
                {agentTopCareer.match_score ?? 0}%
              </p>

              <p>
                <strong>Personalized score:</strong>{" "}
                {agentTopCareer.personalized_score ??
                  agentTopCareer.match_score ?? 0}
              </p>

              <p>
                {agentData.agent_explanation}
              </p>

              {agentData.agent_advice?.suggestions?.length > 0 && (
                <>
                  <h4>Agent Suggestions</h4>
                  <ul>
                    {agentData.agent_advice.suggestions.map(
                      (suggestion, index) => (
                        <li key={index}>{suggestion}</li>
                      )
                    )}
                  </ul>
                </>
              )}

              {graphGap && (
                <p>
                  <strong>Knowledge Graph:</strong>{" "}
                  {graphGap.missing_required_skill_count ?? 0} missing
                  required skills out of{" "}
                  {graphGap.required_skill_count ?? 0}.
                </p>
              )}

              {roadmap?.target_role?.career_name && (
                <p>
                  <strong>Graph roadmap:</strong>{" "}
                  {roadmap.target_role.career_name}
                </p>
              )}

              <div style={{ display: "flex", gap: "12px", marginTop: "12px", flexWrap: "wrap" }}>
                <Link to="/agent" style={{ fontWeight: 600, color: "#4338ca" }}>
                  Launch AI Career Agent ⚡ →
                </Link>
                <Link to="/careers">Explore AI recommendations →</Link>
              </div>
            </>
          ) : (
            <p>
              AI recommendations are not available. Add skills and
              update your profile to get started.
            </p>
          )}
        </section>

        {/* Agent Decision History */}
        <section className="dashboard-panel">
          <h2>AI Agent Decision History</h2>

          {agentLoading ? (
            <p>Loading agent history...</p>
          ) : agentHistory.length > 0 ? (
            <ul>
              {agentHistory.slice(0, 5).map((action) => (
                <li key={action.id}>
                  <strong>{action.action_type}</strong>
                  <p>{action.explanation}</p>
                  <small>
                    Policy: {action.policy_name}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              No agent decisions recorded yet. Generate a career
              recommendation to create history.
            </p>
          )}

          <div style={{ display: "flex", gap: "12px", marginTop: "12px", flexWrap: "wrap" }}>
            <Link to="/agent">Chat with AI Agent →</Link>
            <Link to="/careers">View career recommendations →</Link>
          </div>
        </section>

        <section className="dashboard-panel">
          <h2>Quick Actions</h2>
          <p>Choose what you want to work on next.</p>

          <div className="dashboard-quick-links">
            <Link to="/agent" style={{ background: "#4f46e5", color: "#fff", fontWeight: 600 }}>
              ⚡ Launch AI Career Agent
            </Link>
            <Link to="/opportunities">Explore Real Opportunities</Link>
            <Link to="/roadmap">View Dynamic Roadmap</Link>
            <Link to="/skills">+ Manage Skills</Link>
            <Link to="/skill-gap">Analyze Skill Gap</Link>
            <Link to="/profile">Update My Profile</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
