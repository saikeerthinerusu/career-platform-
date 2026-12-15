import { useState } from "react";
import { Compass, LayoutGrid, Map as MapIcon, ArrowRight, BookOpen, FolderGit2, Briefcase } from "lucide-react";
import { Link } from "react-router-dom";

function getSkillLabel(skill) {
  if (typeof skill === "string") return skill;
  return skill?.name || skill?.skill_name || String(skill ?? "");
}

export default function CareerUniverse({
  recommendations = [],
  graphNodes = [],
  graphEdges = [],
  opportunities = [],
}) {
  const [viewMode, setViewMode] = useState("cards");
  const [selectedCareerTitle, setSelectedCareerTitle] = useState(
    recommendations[0]?.career || recommendations[0]?.title || ""
  );

  function getCareerExtras(careerTitle) {
    const roleNode = graphNodes.find(
      (n) =>
        n.type === "career_role" &&
        n.name?.toLowerCase() === careerTitle.toLowerCase()
    );

    const courses = [];
    const projects = [];
    if (roleNode) {
      for (const edge of graphEdges) {
        if (edge.target === roleNode.id || edge.source === roleNode.id) {
          const otherId = edge.target === roleNode.id ? edge.source : edge.target;
          const otherNode = graphNodes.find((n) => n.id === otherId);
          if (otherNode?.type === "course" && !courses.some((c) => c.id === otherNode.id)) {
            courses.push(otherNode);
          }
          if (otherNode?.type === "project" && !projects.some((p) => p.id === otherNode.id)) {
            projects.push(otherNode);
          }
        }
      }
    }

    const relatedJobs = opportunities.filter((opp) =>
      opp.title?.toLowerCase().includes(careerTitle.split(" ")[0].toLowerCase())
    );

    return { courses: courses.slice(0, 3), projects: projects.slice(0, 3), relatedJobs: relatedJobs.slice(0, 3) };
  }

  const activeCareer =
    recommendations.find((c) => (c.career || c.title) === selectedCareerTitle) ||
    recommendations[0];

  return (
    <div>
      <div className="cp-section-header">
        <div>
          <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
            Career Universe
          </h2>
          <p className="cp-subtitle">
            Explore real skill-matched roles, Knowledge Graph courses, projects, and live opportunities.
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            className={`cp-btn ${viewMode === "cards" ? "cp-btn-primary" : "cp-btn-secondary"}`}
            onClick={() => setViewMode("cards")}
          >
            <LayoutGrid size={15} /> Interactive Cards
          </button>
          <button
            type="button"
            className={`cp-btn ${viewMode === "universe" ? "cp-btn-primary" : "cp-btn-secondary"}`}
            onClick={() => setViewMode("universe")}
          >
            <MapIcon size={15} /> Universe Map
          </button>
        </div>
      </div>

      {viewMode === "universe" && recommendations.length > 0 && (
        <div className="cp-card cp-card-accent" style={{ marginBottom: "20px" }}>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center", padding: "12px 0" }}>
            {recommendations.map((career) => {
              const title = career.career || career.title || "Career";
              const score = Math.round(Number(career.match_score ?? 0));
              const isSelected = (activeCareer?.career || activeCareer?.title) === title;
              return (
                <button
                  key={career.career_id || career.id || title}
                  type="button"
                  onClick={() => setSelectedCareerTitle(title)}
                  style={{
                    padding: "14px 18px",
                    borderRadius: "999px",
                    border: isSelected ? "2px solid var(--cp-cyan)" : "1px solid var(--cp-border)",
                    background: isSelected ? "var(--cp-gradient-brand)" : "var(--cp-surface)",
                    color: isSelected ? "#fff" : "var(--cp-text)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    boxShadow: isSelected ? "0 10px 26px rgba(34, 211, 238, 0.25)" : undefined,
                  }}
                >
                  <Compass size={16} />
                  <span style={{ fontWeight: 700 }}>{title}</span>
                  <span
                    style={{
                      fontSize: "12px",
                      fontWeight: 800,
                      padding: "2px 8px",
                      borderRadius: "999px",
                      background: "rgba(0,0,0,0.22)",
                      color: "#fff",
                    }}
                  >
                    {score}%
                  </span>
                </button>
              );
            })}
          </div>

          {activeCareer && (() => {
            const title = activeCareer.career || activeCareer.title;
            const extras = getCareerExtras(title);
            const strong = (activeCareer.strong_skills || []).map(getSkillLabel);
            const missing = (activeCareer.missing_skills || []).map(getSkillLabel);
            return (
              <div style={{ borderTop: "1px solid var(--cp-border)", paddingTop: "16px", marginTop: "8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <h3 style={{ margin: "0 0 4px", fontSize: "19px" }}>{title}</h3>
                    <p style={{ margin: 0, fontSize: "13.5px", color: "var(--cp-text-secondary)" }}>
                      {activeCareer.description}
                    </p>
                  </div>
                  <span className="cp-badge cp-badge-cyan">
                    {Math.round(Number(activeCareer.match_score ?? 0))}% Career Readiness
                  </span>
                </div>

                <div className="cp-grid-3" style={{ marginTop: "14px" }}>
                  <div>
                    <strong style={{ fontSize: "12.5px" }}>Matched ({strong.length})</strong>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
                      {strong.map((s) => (
                        <span key={s} className="cp-badge cp-badge-green">{s}</span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <strong style={{ fontSize: "12.5px" }}>Missing ({missing.length})</strong>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
                      {missing.map((s) => (
                        <span key={s} className="cp-badge cp-badge-red">{s}</span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <strong style={{ fontSize: "12.5px" }}>Graph Courses & Projects</strong>
                    <div style={{ fontSize: "12.5px", color: "var(--cp-text-secondary)", marginTop: "6px" }}>
                      {extras.courses.length > 0
                        ? extras.courses.map((c) => c.name).join(" • ")
                        : "Explore dynamic roadmap for curated courses"}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Cards Grid */}
      <div className="cp-grid-2">
        {recommendations.map((career, idx) => {
          const title = career.career || career.title || "Career";
          const match = Math.max(0, Math.min(100, Number(career.match_score ?? 0)));
          const strong = (career.strong_skills || []).map(getSkillLabel);
          const partial = (career.partial_skills || []).map(getSkillLabel);
          const missing = (career.missing_skills || []).map(getSkillLabel);
          const extras = getCareerExtras(title);

          return (
            <article key={career.career_id || career.id || `${title}-${idx}`} className="cp-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                <div>
                  <h3 style={{ margin: "0 0 4px", fontSize: "18px", fontWeight: 800 }}>
                    {title}
                  </h3>
                  <p style={{ margin: 0, fontSize: "13px", color: "var(--cp-text-secondary)", lineHeight: 1.5 }}>
                    {career.description || "Explore required skills and roadmap."}
                  </p>
                </div>
                <span className="cp-badge cp-badge-purple">{Math.round(match)}% Match</span>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--cp-text-muted)", marginBottom: "5px" }}>
                  <span>Career Readiness</span>
                  <span>{strong.length} matched • {partial.length} improving • {missing.length} missing</span>
                </div>
                <div className="cp-progress-track">
                  <div className="cp-progress-fill" style={{ width: `${match}%` }} />
                </div>
              </div>

              <div>
                <strong style={{ fontSize: "12.5px", color: "var(--cp-text)" }}>Required & Matched Skills</strong>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
                  {strong.map((s) => (
                    <span key={s} className="cp-badge cp-badge-green">✓ {s}</span>
                  ))}
                  {partial.map((s) => (
                    <span key={s} className="cp-badge cp-badge-amber">↗ {s}</span>
                  ))}
                  {missing.map((s) => (
                    <span key={s} className="cp-badge cp-badge-red">{s}</span>
                  ))}
                </div>
              </div>

              {(extras.courses.length > 0 || extras.projects.length > 0 || extras.relatedJobs.length > 0) && (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", padding: "10px 12px", borderRadius: "10px", background: "var(--cp-surface-2)", border: "1px solid var(--cp-border)", fontSize: "12.5px" }}>
                  {extras.courses.length > 0 && (
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--cp-text-secondary)" }}>
                      <BookOpen size={14} color="var(--cp-cyan)" />
                      <span><strong>Courses:</strong> {extras.courses.map((c) => c.name).join(", ")}</span>
                    </div>
                  )}
                  {extras.projects.length > 0 && (
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--cp-text-secondary)" }}>
                      <FolderGit2 size={14} color="var(--cp-purple)" />
                      <span><strong>Projects:</strong> {extras.projects.map((p) => p.name).join(", ")}</span>
                    </div>
                  )}
                  {extras.relatedJobs.length > 0 && (
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--cp-text-secondary)" }}>
                      <Briefcase size={14} color="var(--cp-green)" />
                      <span><strong>Live Jobs:</strong> {extras.relatedJobs.length} matching openings</span>
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: "flex", gap: "10px", marginTop: "auto", flexWrap: "wrap" }}>
                <Link
                  to={`/roadmap?targetRole=${encodeURIComponent(title)}`}
                  className="cp-btn cp-btn-primary"
                  style={{ flex: 1 }}
                >
                  Explore Career <ArrowRight size={15} />
                </Link>
                <Link to="/skill-gap" className="cp-btn cp-btn-secondary">
                  Skill Gap
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
