import { useEffect, useMemo, useState } from "react";
import api from "../api";

export default function SkillGap() {
  const [careers, setCareers] = useState([]);
  const [careerId, setCareerId] = useState("");
  const [skills, setSkills] = useState([]);
  const [graph, setGraph] = useState({ nodes: [], edges: [] });
  const [relatedMlSkills, setRelatedMlSkills] = useState([]);
  const [mlLoading, setMlLoading] = useState(false);
  const [mlError, setMlError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadData() {
      try {
        const [graphResponse, skillsResponse] = await Promise.all([
          api.get("/api/skillbridge/graph"),
          api.get("/skills"),
        ]);

        const nodes = graphResponse.data.nodes || [];
        setGraph({
          nodes,
          edges: graphResponse.data.edges || [],
        });

        setSkills(skillsResponse.data || []);

        const available = nodes.filter(
          (node) => node.type === "career_role"
        );

        setCareers(available);

        if (available.length) {
          setCareerId(available[0].id);
        }
      } catch (err) {
        setError(
          err.response?.data?.detail || "Unable to load skill gap data."
        );
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  const selectedCareer = careers.find(
    (career) => career.id === careerId
  );

  const requiredSkills = useMemo(
    () =>
      graph.edges
        .filter(
          (edge) =>
            edge.target === careerId &&
            edge.relation === "required_for"
        )
        .map((edge) =>
          graph.nodes.find((node) => node.id === edge.source)
        )
        .filter(Boolean),
    [graph.edges, graph.nodes, careerId]
  );

  const studentSkillNames = useMemo(
    () => new Set(skills.map((skill) => skill.name.trim().toLowerCase())),
    [skills]
  );

  const matchedSkills = useMemo(
    () =>
      requiredSkills.filter((skill) =>
        studentSkillNames.has(skill.name.trim().toLowerCase())
      ),
    [requiredSkills, studentSkillNames]
  );

  const missingSkills = useMemo(
    () =>
      requiredSkills.filter(
        (skill) =>
          !studentSkillNames.has(skill.name.trim().toLowerCase())
      ),
    [requiredSkills, studentSkillNames]
  );

  useEffect(() => {
    let active = true;

    async function loadRelatedGraphSkills() {
      if (!careerId) {
        setRelatedMlSkills([]);
        return;
      }
      setMlLoading(true);
      setMlError("");

      try {
        const requests = [
          api.get("/api/skillbridge/ml/predict-links", {
            params: { node_id: careerId, top_k: 8, target_type: "skill" },
          }),
        ];

        const topMissing = missingSkills[0];
        if (topMissing) {
          requests.push(
            api.get("/api/skillbridge/ml/similar-skills", {
              params: { skill: topMissing.id, top_k: 6 },
            })
          );
        }

        const [predResult, simResult] = await Promise.allSettled(requests);
        if (!active) return;

        const merged = new Map();

        if (predResult.status === "fulfilled") {
          for (const item of predResult.value.data?.predictions || []) {
            const nameLower = String(item.name || "").trim().toLowerCase();
            if (studentSkillNames.has(nameLower)) continue;
            merged.set(item.node_id, {
              skill_id: item.node_id,
              skill_name: item.name,
              category: item.category || "General",
              score: item.score,
              reason: `Predicted career link (${item.model})`,
            });
          }
        }

        if (simResult && simResult.status === "fulfilled" && topMissing) {
          for (const item of simResult.value.data?.similar_skills || []) {
            const nameLower = String(item.skill_name || "").trim().toLowerCase();
            if (studentSkillNames.has(nameLower)) continue;
            const existing = merged.get(item.skill_id);
            if (!existing) {
              merged.set(item.skill_id, {
                skill_id: item.skill_id,
                skill_name: item.skill_name,
                category: item.category || "General",
                score: item.similarity,
                reason: `Similar to ${topMissing.name} (Node2Vec)`,
              });
            }
          }
        }

        const list = Array.from(merged.values())
          .sort((a, b) => b.score - a.score)
          .slice(0, 10);
        setRelatedMlSkills(list);

        if (predResult.status === "rejected" && (!simResult || simResult.status === "rejected")) {
          setMlError("Graph-learning predictions are unavailable until ML artifacts are trained.");
        }
      } catch {
        if (active) {
          setMlError("Unable to load graph-learning skill suggestions.");
        }
      } finally {
        if (active) setMlLoading(false);
      }
    }

    loadRelatedGraphSkills();

    return () => {
      active = false;
    };
  }, [careerId, missingSkills, studentSkillNames]);

  const percentage = requiredSkills.length
    ? Math.round(
        (matchedSkills.length / requiredSkills.length) * 100
      )
    : 0;

  if (loading) return <div className="page-content">Loading skill gap...</div>;

  return (
    <div className="page-content">
      <h1>Skill Gap Analysis</h1>
      <p>Compare your saved skills with your target career requirements.</p>

      {error && <p role="alert">{error}</p>}

      <div className="roadmap-selector">
        <label htmlFor="career-select">Choose Career</label>
        <select
          id="career-select"
          value={careerId}
          onChange={(e) => setCareerId(e.target.value)}
        >
          {careers.map((career) => (
            <option key={career.id} value={career.id}>
              {career.name}
            </option>
          ))}
        </select>
      </div>

      {selectedCareer && (
        <>
          <div className="roadmap-progress-card">
            <h2>{selectedCareer.name}</h2>
            <h2>{percentage}% Career Skill Match</h2>
            <p>
              {matchedSkills.length} of {requiredSkills.length} skills matched
            </p>
            <div className="roadmap-progress-track">
              <div
                className="roadmap-progress-fill"
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>

          <div className="skill-gap-grid">
            <section className="roadmap-progress-card">
              <h2>✅ Skills You Have ({matchedSkills.length})</h2>
              {matchedSkills.length ? (
                matchedSkills.map((skill) => (
                  <p key={skill.id}>🟢 {skill.name}</p>
                ))
              ) : (
                <p>No matching saved skills yet.</p>
              )}
            </section>

            <section className="roadmap-progress-card">
              <h2>📚 Skills to Learn ({missingSkills.length})</h2>
              {missingSkills.map((skill) => (
                <p key={skill.id}>🔴 {skill.name}</p>
              ))}
            </section>
          </div>

          <section className="roadmap-progress-card" style={{ marginTop: "20px" }}>
            <h2>🧠 Related skills (graph learning)</h2>
            <p style={{ color: "#64748b", marginBottom: "12px" }}>
              Adjacent skills worth learning next to your missing skills, predicted from the SkillBridge knowledge graph.
            </p>
            {mlLoading ? (
              <p>Loading graph-learning recommendations...</p>
            ) : mlError ? (
              <p style={{ color: "#64748b" }}>{mlError}</p>
            ) : relatedMlSkills.length ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "12px" }}>
                {relatedMlSkills.map((item) => (
                  <div
                    key={item.skill_id}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: "10px",
                      padding: "12px",
                      background: "#f8fafc",
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: "4px" }}>
                      {item.skill_name}
                    </div>
                    <div style={{ fontSize: "12px", color: "#4f46e5", fontWeight: 600 }}>
                      Score: {Number(item.score).toFixed(3)} • {item.category}
                    </div>
                    <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                      {item.reason}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p>No additional related skills found for this selection.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}