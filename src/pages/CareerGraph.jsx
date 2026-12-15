import { useEffect, useMemo, useRef, useState } from "react";
import { DataSet } from "vis-data";
import { Network } from "vis-network";
import api from "../api";

const NODE_TYPE_COLORS = {
  career_role: { background: "#4f46e5", border: "#3730a3", font: "#ffffff" },
  skill: { background: "#059669", border: "#047857", font: "#ffffff" },
  course: { background: "#0284c7", border: "#0369a1", font: "#ffffff" },
  project: { background: "#d97706", border: "#b45309", font: "#ffffff" },
  certification: { background: "#9333ea", border: "#7e22ce", font: "#ffffff" },
  student: { background: "#db2777", border: "#be185d", font: "#ffffff" },
  opportunity: { background: "#dc2626", border: "#b91c1c", font: "#ffffff" },
};

const METHOD_ORDER = [
  "Common Neighbours",
  "Node2Vec + Logistic Regression",
  "GraphSAGE",
];

const styles = {
  page: { padding: "0", maxWidth: "1300px", margin: "0 auto", color: "var(--cp-text)" },
  heading: { fontSize: "26px", fontWeight: 800, marginBottom: "8px", color: "var(--cp-text)" },
  description: { color: "var(--cp-text-secondary)", marginBottom: "22px", lineHeight: 1.6 },
  select: {
    width: "100%", maxWidth: "420px", padding: "12px",
    border: "1px solid var(--cp-border)", borderRadius: "10px",
    background: "var(--cp-input-bg)", color: "var(--cp-text)", fontSize: "15px", marginBottom: "22px"
  },
  section: {
    background: "var(--cp-surface)", border: "1px solid var(--cp-border)",
    borderRadius: "16px", padding: "20px", marginBottom: "20px"
  },
  sectionTitle: { fontSize: "19px", fontWeight: 700, marginBottom: "6px", color: "var(--cp-text)" },
  sectionDescription: { color: "var(--cp-text-secondary)", fontSize: "14px", marginBottom: "16px" },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: "12px"
  },
  skill: {
    border: "1px solid var(--cp-border)", borderRadius: "10px",
    padding: "13px", background: "var(--cp-surface-2)"
  },
  skillName: { fontWeight: 600, marginBottom: "8px", color: "var(--cp-text)" },
  badge: {
    display: "inline-block", fontSize: "12px", fontWeight: 600,
    padding: "4px 8px", borderRadius: "20px", marginRight: "6px"
  },
  green: { background: "rgba(34, 197, 94, 0.16)", color: "var(--cp-green)" },
  blue: { background: "rgba(59, 130, 246, 0.16)", color: "var(--cp-cyan)" },
  gray: { background: "rgba(148, 163, 184, 0.14)", color: "var(--cp-text-secondary)" },
  notice: {
    background: "rgba(59, 130, 246, 0.12)", border: "1px solid rgba(59, 130, 246, 0.35)",
    color: "var(--cp-text)", borderRadius: "10px", padding: "13px",
    fontSize: "14px", lineHeight: 1.6, marginBottom: "18px"
  },
  error: { color: "var(--cp-red)", padding: "12px" },
  muted: { color: "var(--cp-text-secondary)", fontSize: "14px" },
  graphContainer: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 2fr) minmax(260px, 1fr)",
    gap: "16px",
    alignItems: "stretch",
  },
  visCanvas: {
    height: "440px",
    border: "1px solid var(--cp-border)",
    borderRadius: "12px",
    background: "var(--cp-surface-2)",
  },
  detailsPanel: {
    border: "1px solid var(--cp-border)",
    borderRadius: "12px",
    padding: "14px",
    background: "var(--cp-surface-2)",
    overflowY: "auto",
    maxHeight: "440px",
    color: "var(--cp-text)",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "13px",
    marginTop: "10px",
  },
  th: {
    textAlign: "left",
    padding: "8px 10px",
    borderBottom: "2px solid var(--cp-border)",
    background: "var(--cp-surface-2)",
    color: "var(--cp-text)",
  },
  td: {
    padding: "8px 10px",
    borderBottom: "1px solid var(--cp-border)",
    color: "var(--cp-text-secondary)",
  },
  toggleBtn: {
    padding: "7px 12px",
    borderRadius: "8px",
    border: "1px solid var(--cp-border)",
    background: "var(--cp-surface-2)",
    color: "var(--cp-text)",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: 600,
  },
  toggleBtnActive: {
    padding: "7px 12px",
    borderRadius: "8px",
    border: "1px solid var(--cp-purple)",
    background: "var(--cp-purple)",
    color: "#fff",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: 600,
  },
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

function formatMetric(metricObj) {
  if (!metricObj || typeof metricObj.mean !== "number") return "—";
  return `${metricObj.mean.toFixed(3)} ± ${Number(metricObj.std || 0).toFixed(3)}`;
}

export default function CareerGraph() {
  const [graph, setGraph] = useState({ nodes: [], edges: [] });
  const [studentSkills, setStudentSkills] = useState([]);
  const [selectedCareerId, setSelectedCareerId] = useState("");
  const [graphScope, setGraphScope] = useState("career");
  const [selectedNode, setSelectedNode] = useState(null);
  const [nodePredictions, setNodePredictions] = useState([]);
  const [predLoading, setPredLoading] = useState(false);
  const [evaluation, setEvaluation] = useState(null);
  const [evalError, setEvalError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const networkContainerRef = useRef(null);
  const networkInstanceRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        setLoading(true);
        setError("");

        const [graphResult, skillsResult, evalResult] = await Promise.allSettled([
          api.get("/api/skillbridge/graph"),
          api.get("/skills"),
          api.get("/api/skillbridge/ml/evaluation"),
        ]);

        if (!active) return;

        if (graphResult.status === "rejected") {
          throw graphResult.reason;
        }

        const graphData = getResponseData(graphResult.value);
        const nodes = Array.isArray(graphData)
          ? graphData
          : graphData?.nodes || [];
        const edges = graphData?.edges || [];
        setGraph({ nodes, edges });

        if (skillsResult.status === "fulfilled") {
          const skillsData = getResponseData(skillsResult.value);
          const savedSkills = Array.isArray(skillsData)
            ? skillsData
            : skillsData?.skills ||
              skillsData?.items ||
              skillsData?.data ||
              [];
          setStudentSkills(savedSkills.map(getSkillName).filter(Boolean));
        }

        if (evalResult.status === "fulfilled") {
          setEvaluation(getResponseData(evalResult.value));
        } else {
          setEvalError("Run `python -m skillbridge.ml.run_all` to generate evaluation metrics.");
        }

        const careers = nodes.filter(
          (node) =>
            node?.type === "career_role" ||
            node?.node_type === "career_role"
        );

        if (careers.length > 0) {
          setSelectedCareerId(careers[0].id);
          setSelectedNode(careers[0]);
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

  const nodeMap = useMemo(
    () => new Map(graph.nodes.map((n) => [n.id, n])),
    [graph.nodes]
  );

  const visibleSubgraph = useMemo(() => {
    if (!graph.nodes.length) return { nodes: [], edges: [] };

    if (graphScope === "overview") {
      const includedNodes = graph.nodes.filter((n) => n.type !== "skill").slice(0, 80);
      const includedIds = new Set(includedNodes.map((n) => n.id));
      const extraSkillIds = new Set();
      const keptEdges = [];
      for (const edge of graph.edges) {
        if (includedIds.has(edge.source) || includedIds.has(edge.target)) {
          if (keptEdges.length < 180) {
            keptEdges.push(edge);
            extraSkillIds.add(edge.source);
            extraSkillIds.add(edge.target);
          }
        }
      }
      const allIds = new Set([...includedIds, ...extraSkillIds]);
      const finalNodes = graph.nodes.filter((n) => allIds.has(n.id));
      return { nodes: finalNodes, edges: keptEdges };
    }

    if (!selectedCareerId) return { nodes: [], edges: [] };

    const includedIds = new Set([selectedCareerId]);
    const skillIds = new Set();

    for (const edge of graph.edges) {
      if (edge.target === selectedCareerId && edge.relation === "required_for") {
        includedIds.add(edge.source);
        skillIds.add(edge.source);
      }
    }

    // Include prerequisite skills and courses/projects/certifications teaching these skills
    const keptEdges = [];
    for (const edge of graph.edges) {
      if (edge.target === selectedCareerId && edge.relation === "required_for") {
        keptEdges.push(edge);
      } else if (
        edge.relation === "prerequisite_for" &&
        (skillIds.has(edge.source) || skillIds.has(edge.target))
      ) {
        includedIds.add(edge.source);
        includedIds.add(edge.target);
        keptEdges.push(edge);
      } else if (
        ["teaches", "demonstrates", "validates"].includes(edge.relation) &&
        skillIds.has(edge.target)
      ) {
        includedIds.add(edge.source);
        keptEdges.push(edge);
      }
    }

    const finalNodes = graph.nodes.filter((n) => includedIds.has(n.id));
    return { nodes: finalNodes, edges: keptEdges };
  }, [graph, graphScope, selectedCareerId]);

  useEffect(() => {
    if (!networkContainerRef.current || !visibleSubgraph.nodes.length) {
      return;
    }

    const visNodes = new DataSet(
      visibleSubgraph.nodes.map((node) => {
        const type = node.type || "skill";
        const palette = NODE_TYPE_COLORS[type] || {
          background: "#64748b",
          border: "#475569",
          font: "#ffffff",
        };
        const isFocus = node.id === selectedCareerId;
        return {
          id: node.id,
          label: node.name || node.id,
          color: {
            background: palette.background,
            border: palette.border,
            highlight: { background: "#1e293b", border: "#0f172a" },
          },
          font: { color: "#1e293b", size: isFocus ? 15 : 12, bold: isFocus },
          shape: type === "career_role" ? "box" : "dot",
          size: isFocus ? 26 : type === "skill" ? 14 : 18,
          title: `${node.name || node.id} (${type})`,
        };
      })
    );

    const visEdges = new DataSet(
      visibleSubgraph.edges.map((edge, idx) => ({
        id: `${edge.source}-${edge.target}-${edge.relation}-${idx}`,
        from: edge.source,
        to: edge.target,
        label: edge.relation,
        font: { size: 9, color: "#64748b", align: "middle" },
        arrows: "to",
        color: { color: "#cbd5e1", highlight: "#4f46e5" },
      }))
    );

    const options = {
      interaction: { hover: true, tooltipDelay: 120, zoomView: true, dragView: true },
      physics: {
        stabilization: { iterations: 120 },
        barnesHut: { gravitationalConstant: -3500, springLength: 130 },
      },
      layout: { improvedLayout: true },
    };

    const network = new Network(
      networkContainerRef.current,
      { nodes: visNodes, edges: visEdges },
      options
    );
    networkInstanceRef.current = network;

    network.on("click", (params) => {
      if (params.nodes && params.nodes.length > 0) {
        const clickedId = params.nodes[0];
        const found = nodeMap.get(clickedId);
        if (found) {
          setSelectedNode(found);
        }
      }
    });

    return () => {
      network.destroy();
      networkInstanceRef.current = null;
    };
  }, [visibleSubgraph, nodeMap, selectedCareerId]);

  useEffect(() => {
    let active = true;
    async function loadPredictions() {
      if (!selectedNode?.id) {
        setNodePredictions([]);
        return;
      }
      setPredLoading(true);
      try {
        const res = await api.get("/api/skillbridge/ml/predict-links", {
          params: { node_id: selectedNode.id, top_k: 5 },
        });
        if (active) {
          setNodePredictions(res.data?.predictions || []);
        }
      } catch {
        if (active) setNodePredictions([]);
      } finally {
        if (active) setPredLoading(false);
      }
    }
    loadPredictions();
    return () => {
      active = false;
    };
  }, [selectedNode?.id]);

  const skillGroups = useMemo(() => {
    if (!selectedCareerId) {
      return { highPriority: [], related: [] };
    }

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
  }, [graph, nodeMap, selectedCareerId, studentSkills]);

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
        Explore skills connected to your selected career in the interactive knowledge graph.
        Click any node to inspect its metadata and ML-predicted links.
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
        onChange={(event) => {
          const nextId = event.target.value;
          setSelectedCareerId(nextId);
          const found = nodeMap.get(nextId);
          if (found) setSelectedNode(found);
        }}
        style={styles.select}
      >
        {careers.map((career) => (
          <option key={career.id} value={career.id}>
            {career.name || career.career_name || career.id}
          </option>
        ))}
      </select>

      {/* Interactive vis-network Graph View */}
      <section style={styles.section}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
          <div>
            <h3 style={styles.sectionTitle}>Interactive Knowledge Graph</h3>
            <p style={{ ...styles.muted, margin: 0 }}>
              Showing {visibleSubgraph.nodes.length} nodes and {visibleSubgraph.edges.length} edges • Click a node to inspect details
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              style={graphScope === "career" ? styles.toggleBtnActive : styles.toggleBtn}
              onClick={() => setGraphScope("career")}
            >
              Selected Career Subgraph
            </button>
            <button
              type="button"
              style={graphScope === "overview" ? styles.toggleBtnActive : styles.toggleBtn}
              onClick={() => setGraphScope("overview")}
            >
              Graph Overview
            </button>
          </div>
        </div>

        {/* Color Legend */}
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
          {Object.entries(NODE_TYPE_COLORS).map(([type, palette]) => (
            <span
              key={type}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                padding: "3px 9px",
                borderRadius: "999px",
                background: "#f1f5f9",
                color: "#334155",
              }}
            >
              <span
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "50%",
                  background: palette.background,
                }}
              />
              {type}
            </span>
          ))}
        </div>

        <div style={styles.graphContainer}>
          <div ref={networkContainerRef} style={styles.visCanvas} />
          <div style={styles.detailsPanel}>
            <h4 style={{ marginTop: 0, marginBottom: "8px" }}>Node Details</h4>
            {selectedNode ? (
              <>
                <div style={{ fontWeight: 700, fontSize: "16px", marginBottom: "4px" }}>
                  {selectedNode.name || selectedNode.id}
                </div>
                <div style={{ marginBottom: "8px" }}>
                  <span style={{ ...styles.badge, ...styles.blue }}>
                    {selectedNode.type || "unknown"}
                  </span>
                  {selectedNode.category && (
                    <span style={{ ...styles.badge, ...styles.gray }}>
                      {selectedNode.category}
                    </span>
                  )}
                </div>
                <p style={{ fontSize: "12px", color: "#64748b", wordBreak: "break-all" }}>
                  ID: {selectedNode.id}
                </p>
                {selectedNode.description && (
                  <p style={{ fontSize: "13px", lineHeight: 1.5 }}>{selectedNode.description}</p>
                )}
                {selectedNode.source_url && (
                  <p style={{ fontSize: "13px" }}>
                    <a href={selectedNode.source_url} target="_blank" rel="noopener noreferrer">
                      View Source ↗
                    </a>
                  </p>
                )}

                <hr style={{ border: "none", borderTop: "1px solid #e2e8f0", margin: "12px 0" }} />
                <h5 style={{ margin: "0 0 6px" }}>Predicted New Links (ML)</h5>
                {predLoading ? (
                  <p style={styles.muted}>Scoring candidate links...</p>
                ) : nodePredictions.length ? (
                  <ul style={{ paddingLeft: "16px", margin: 0, fontSize: "13px" }}>
                    {nodePredictions.map((pred) => (
                      <li key={pred.node_id} style={{ marginBottom: "4px" }}>
                        <strong>{pred.name}</strong> ({pred.type}) — {Number(pred.score).toFixed(3)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p style={styles.muted}>No link predictions available for this node.</p>
                )}
              </>
            ) : (
              <p style={styles.muted}>Click any node in the graph to view its details.</p>
            )}
          </div>
        </div>
      </section>

      {/* Model Evaluation Card */}
      <section style={styles.section}>
        <h3 style={styles.sectionTitle}>Model Evaluation</h3>
        <p style={styles.sectionDescription}>
          5-seed link-prediction benchmark (80% train / 10% validation / 10% test with 1:1 random negative sampling).
        </p>
        {evaluation ? (
          <>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
              <span style={{ ...styles.badge, ...styles.green }}>
                Best Model: {evaluation.best_method}
              </span>
              {evaluation.graph_summary && (
                <span style={{ ...styles.badge, ...styles.gray }}>
                  Graph: {evaluation.graph_summary.undirected_node_count} nodes, {evaluation.graph_summary.undirected_edge_count} edges
                </span>
              )}
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Method</th>
                    <th style={styles.th}>AUC-ROC</th>
                    <th style={styles.th}>AP</th>
                    <th style={styles.th}>F1</th>
                    <th style={styles.th}>Accuracy</th>
                    <th style={styles.th}>Hits@10</th>
                    <th style={styles.th}>Precision@10</th>
                  </tr>
                </thead>
                <tbody>
                  {METHOD_ORDER.filter((m) => evaluation.methods?.[m]).map((method) => {
                    const summary = evaluation.methods[method].summary;
                    return (
                      <tr key={method}>
                        <td style={{ ...styles.td, fontWeight: 600 }}>{method}</td>
                        <td style={styles.td}>{formatMetric(summary.auc_roc)}</td>
                        <td style={styles.td}>{formatMetric(summary.average_precision)}</td>
                        <td style={styles.td}>{formatMetric(summary.f1)}</td>
                        <td style={styles.td}>{formatMetric(summary.accuracy)}</td>
                        <td style={styles.td}>{formatMetric(summary.hits_at_10)}</td>
                        <td style={styles.td}>{formatMetric(summary.precision_at_10)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p style={styles.muted}>{evalError || "Evaluation metrics unavailable."}</p>
        )}
      </section>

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
