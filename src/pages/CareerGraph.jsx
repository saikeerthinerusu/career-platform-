
import React, { useEffect, useMemo, useState } from "react";
import api from "../api";

const styles = {
  page: { padding: "24px", maxWidth: "1200px", margin: "0 auto", color: "#1f2937" },
  heading: { fontSize: "26px", fontWeight: 700, marginBottom: "8px" },
  description: { color: "#64748b", marginBottom: "22px", lineHeight: 1.6 },
  select: {
    width: "100%", maxWidth: "420px", padding: "12px",
    border: "1px solid #cbd5e1", borderRadius: "9px",
    background: "#fff", fontSize: "15px", marginBottom: "22px"
  },
  section: {
    background: "#fff", border: "1px solid #e2e8f0",
    borderRadius: "12px", padding: "20px", marginBottom: "20px"
  },
  sectionTitle: { fontSize: "19px", fontWeight: 700, marginBottom: "6px" },
  sectionDescription: { color: "#64748b", fontSize: "14px", marginBottom: "16px" },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: "12px"
  },
  skill: {
    border: "1px solid #e2e8f0", borderRadius: "9px",
    padding: "13px", background: "#f8fafc"
  },
  skillName: { fontWeight: 600, marginBottom: "8px" },
  badge: {
    display: "inline-block", fontSize: "12px", fontWeight: 600,
    padding: "4px 8px", borderRadius: "20px", marginRight: "6px"
  },
  green: { background: "#dcfce7", color: "#166534" },
  blue: { background: "#dbeafe", color: "#1d4ed8" },
  gray: { background: "#f1f5f9", color: "#475569" },
  notice: {
    background: "#eff6ff", border: "1px solid #bfdbfe",
    color: "#1e40af", borderRadius: "9px", padding: "13px",
    fontSize: "14px", lineHeight: 1.6, marginBottom: "18px"
  },
  error: { color: "#b91c1c", padding: "12px" },
  muted: { color: "#64748b", fontSize: "14px" }
};

function getResponseData(response) {
  return response?.data ?? response;
}

function getSkillName(skill) {
  if (typeof skill === "string") return skill;

  return (
    skill?.skill_name ||
    skill?.name ||
    skill?.skill?.name ||
    skill?.skill?.skill_name ||
    ""
  );
}

function normalize(value) {
  return String(value || "").trim().toLowerCase();
}

function getProvenance(edge, skill) {
  const edgeProvenance = edge?.provenance;
  const skillProvenance = skill?.provenance;

  return [
    Array.isArray(edgeProvenance) ? edgeProvenance.join(" ") : edgeProvenance,
    Array.isArray(skillProvenance) ? skillProvenance.join(" ") : skillProvenance
  ]
    .filter(Boolean)
    .join(" ");
}

function isHighPriority(provenance) {
  const text = String(provenance || "").toLowerCase();

  return (
    /hot\s*=\s*y/.test(text) &&
    /in_demand\s*=\s*y/.test(text)
  );
}

export default function CareerGraph() {
  const [graph, setGraph] = useState({ nodes: [], edges: [] });
  const [studentSkills, setStudentSkills] = useState([]);
  const [selectedCareerId, setSelectedCareerId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        setLoading(true);
        setError("");

        const [graphResponse, skillsResponse] = await Promise.all([
          api.get("/api/skillbridge/graph"),
          api.get("/skills")
        ]);

        if (!active) return;

        const graphData = getResponseData(graphResponse);
        const skillsData = getResponseData(skillsResponse);

        const nodes = Array.isArray(graphData)
          ? graphData
          : graphData?.nodes || [];

        const edges = graphData?.edges || [];

        setGraph({ nodes, edges });

        const savedSkills = Array.isArray(skillsData)
          ? skillsData
          : skillsData?.skills ||
            skillsData?.items ||
            skillsData?.data ||
            [];

        setStudentSkills(
          savedSkills.map(getSkillName).filter(Boolean)
        );

        const careers = nodes.filter(
          (node) =>
            node?.type === "career_role" ||
            node?.node_type === "career_role"
        );

        if (careers.length > 0) {
          setSelectedCareerId(careers[0].id);
        }
      } catch (err) {
        console.error("Career Graph loading error:", err);

        if (active) {
          setError(
            err?.response?.data?.detail ||
            "Unable to load Career Graph. Please check whether the backend is running."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, []);

  const careers = useMemo(() => {
    return graph.nodes.filter(
      (node) =>
        node?.type === "career_role" ||
        node?.node_type === "career_role"
    );
  }, [graph.nodes]);

  const selectedCareer = useMemo(
    () => careers.find((career) => career.id === selectedCareerId),
    [careers, selectedCareerId]
  );

  const skillGroups = useMemo(() => {
    if (!selectedCareerId) {
      return { highPriority: [], related: [] };
    }

    const nodeMap = new Map(
      graph.nodes.map((node) => [node.id, node])
    );

    const savedSkillNames = new Set(
      studentSkills.map(normalize)
    );

    const connectedSkills = graph.edges
      .filter(
        (edge) =>
          edge.target === selectedCareerId &&
          edge.relation === "required_for"
      )
      .map((edge) => {
        const skill = nodeMap.get(edge.source);

        if (!skill) return null;

        const provenance = getProvenance(edge, skill);

        return {
          id: skill.id,
          name: skill.name || skill.skill_name || skill.id,
          category: skill.category || "General",
          description: skill.description || "",
          provenance,
          isHighPriority: isHighPriority(provenance),
          isStudentSkill: savedSkillNames.has(
            normalize(skill.name || skill.skill_name || skill.id)
          )
        };
      })
      .filter(Boolean);

    const uniqueSkills = Array.from(
      new Map(connectedSkills.map((skill) => [skill.id, skill])).values()
    );

    return {
      highPriority: uniqueSkills
        .filter((skill) => skill.isHighPriority)
        .sort((a, b) => a.name.localeCompare(b.name)),

      related: uniqueSkills
        .filter((skill) => !skill.isHighPriority)
        .sort((a, b) => a.name.localeCompare(b.name))
    };
  }, [graph, selectedCareerId, studentSkills]);

  if (loading) {
    return (
      <div style={styles.page}>
        <h2 style={styles.heading}>Career Exploration Graph</h2>
        <p>Loading career and skill connections...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={styles.page}>
        <h2 style={styles.heading}>Career Exploration Graph</h2>
        <p style={styles.error}>{error}</p>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <h2 style={styles.heading}>Career Exploration Graph</h2>

      <p style={styles.description}>
        Explore skills connected to your selected career.
        Focus on high-priority skills first, then explore other
        related skills based on your interests.
      </p>

      <label
        htmlFor="career-select"
        style={{ display: "block", fontWeight: 600, marginBottom: "8px" }}
      >
        Select a Career
      </label>

      <select
        id="career-select"
        value={selectedCareerId}
        onChange={(event) => setSelectedCareerId(event.target.value)}
        style={styles.select}
      >
        {careers.map((career) => (
          <option key={career.id} value={career.id}>
            {career.name || career.career_name || career.id}
          </option>
        ))}
      </select>

      {!selectedCareer && (
        <p style={styles.muted}>
          No career roles were found in the graph data.
        </p>
      )}

      {selectedCareer && (
        <>
          <div style={styles.notice}>
            <strong>How to use this graph:</strong> High Priority skills
            are flagged as hot and in-demand in the source data.
            Related Skills are other skills mapped to this career.
            Neither group means that every listed skill is compulsory.
          </div>

          <section style={styles.section}>
            <h3 style={styles.sectionTitle}>
              {selectedCareer.name || selectedCareer.career_name}
            </h3>

            <p style={styles.sectionDescription}>
              {selectedCareer.description ||
                "Explore the skills associated with this career."}
            </p>

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <span style={{ ...styles.badge, ...styles.green }}>
                {skillGroups.highPriority.length} High Priority
              </span>

              <span style={{ ...styles.badge, ...styles.blue }}>
                {skillGroups.related.length} Related Skills
              </span>

              <span style={{ ...styles.badge, ...styles.gray }}>
                {skillGroups.highPriority.filter((s) => s.isStudentSkill).length +
                  skillGroups.related.filter((s) => s.isStudentSkill).length}{" "}
                Already in Your Skills
              </span>
            </div>
          </section>

          <section style={styles.section}>
            <h3 style={styles.sectionTitle}>
              High Priority Skills
            </h3>

            <p style={styles.sectionDescription}>
              Skills whose source mapping contains both hot=Y and
              in_demand=Y. Consider these first when planning your learning.
            </p>

            {skillGroups.highPriority.length === 0 ? (
              <p style={styles.muted}>
                No skills in this career currently have both source flags.
                Check the Related Skills below.
              </p>
            ) : (
              <div style={styles.grid}>
                {skillGroups.highPriority.map((skill) => (
                  <div key={skill.id} style={styles.skill}>
                    <div style={styles.skillName}>{skill.name}</div>

                    <span style={{ ...styles.badge, ...styles.green }}>
                      High Priority
                    </span>

                    {skill.isStudentSkill && (
                      <span style={{ ...styles.badge, ...styles.blue }}>
                        Already have
                      </span>
                    )}

                    <div style={{ ...styles.muted, marginTop: "8px" }}>
                      {skill.category}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section style={styles.section}>
            <h3 style={styles.sectionTitle}>Related Skills</h3>

            <p style={styles.sectionDescription}>
              Other skills connected to this career in the knowledge graph.
              Explore these depending on your interests and chosen specialization.
            </p>

            {skillGroups.related.length === 0 ? (
              <p style={styles.muted}>
                No additional related skills found for this career.
              </p>
            ) : (
              <div style={styles.grid}>
                {skillGroups.related.map((skill) => (
                  <div key={skill.id} style={styles.skill}>
                    <div style={styles.skillName}>{skill.name}</div>

                    <span style={{ ...styles.badge, ...styles.blue }}>
                      Related
                    </span>

                    {skill.isStudentSkill && (
                      <span style={{ ...styles.badge, ...styles.blue }}>
                        Already have
                      </span>
                    )}

                    <div style={{ ...styles.muted, marginTop: "8px" }}>
                      {skill.category}
                    </div>

                    {skill.description && (
                      <p style={{ ...styles.muted, marginTop: "8px" }}>
                        {skill.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <p style={styles.muted}>
            Note: Priority labels are based on source metadata and are not
            a guarantee that a skill is mandatory for every employer or job.
            Your learning plan should also consider your current skills,
            experience, and career goals.
          </p>
        </>
      )}
    </div>
  );
}
