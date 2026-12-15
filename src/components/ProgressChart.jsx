import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const PIE_COLORS = ["#22C55E", "#F59E0B", "#EF4444"];

export default function ProgressChart({
  weeklyActivity = [],
  skillGap = { strong_skills: [], partial_skills: [], missing_skills: [] },
  roadmapPercentage = 0,
  recommendations = [],
}) {
  const gapData = [
    { name: "Strong", value: skillGap.strong_skills?.length || 0 },
    { name: "Partial", value: skillGap.partial_skills?.length || 0 },
    { name: "Missing", value: skillGap.missing_skills?.length || 0 },
  ];

  const careerReadinessData = (recommendations || []).slice(0, 5).map((item) => ({
    name: (item.career || item.title || "Role").split(" ").slice(0, 2).join(" "),
    match: Math.round(Number(item.match_score ?? 0)),
  }));

  return (
    <div className="cp-grid-2">
      {/* Weekly Learning Activity */}
      <section className="cp-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
              Weekly Learning Activity (XP)
            </h3>
            <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "var(--cp-text-secondary)" }}>
              XP earned from missions, milestones, and projects over the last 7 days
            </p>
          </div>
          <span className="cp-badge cp-badge-cyan">Roadmap {roadmapPercentage}%</span>
        </div>

        <div style={{ width: "100%", height: "230px" }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyActivity}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
              <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#101426",
                  border: "1px solid rgba(139,92,246,0.4)",
                  borderRadius: "10px",
                  color: "#f8fafc",
                }}
              />
              <Bar dataKey="xp" name="XP Earned" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Skill Gap & Career Readiness Visualization */}
      <section className="cp-card">
        <div style={{ marginBottom: "10px" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
            Skill Distribution & Career Readiness
          </h3>
          <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "var(--cp-text-secondary)" }}>
            Skill match breakdown for your top recommended role
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr)", gap: "10px", alignItems: "center" }}>
          <div style={{ width: "100%", height: "215px" }}>
            {gapData.every((d) => d.value === 0) ? (
              <div style={{ height: "100%", display: "grid", placeItems: "center", fontSize: "13px", color: "var(--cp-text-muted)" }}>
                Add skills to view chart
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={gapData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={72}
                    paddingAngle={4}
                  >
                    {gapData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#101426",
                      border: "1px solid rgba(139,92,246,0.4)",
                      borderRadius: "10px",
                      color: "#f8fafc",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div style={{ width: "100%", height: "215px" }}>
            {careerReadinessData.length === 0 ? (
              <div style={{ height: "100%", display: "grid", placeItems: "center", fontSize: "13px", color: "var(--cp-text-muted)" }}>
                No role match scores yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={careerReadinessData} layout="vertical">
                  <XAxis type="number" domain={[0, 100]} hide />
                  <YAxis type="category" dataKey="name" width={84} stroke="#94a3b8" fontSize={11.5} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#101426",
                      border: "1px solid rgba(59,130,246,0.4)",
                      borderRadius: "10px",
                      color: "#f8fafc",
                    }}
                  />
                  <Bar dataKey="match" name="Match %" fill="#22D3EE" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
