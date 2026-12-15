import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, FolderGit2, Layers, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import api from "../api";

const CATEGORIES = ["All", "Beginner", "Intermediate", "Advanced"];

export default function Projects() {
  const [arenaData, setArenaData] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [projects, setProjects] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [technologies, setTechnologies] = useState("");
  const [skills, setSkills] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingSlug, setUpdatingSlug] = useState(null);

  const loadAll = useCallback(async () => {
    try {
      const [projRes, arenaRes] = await Promise.allSettled([
        api.get("/projects"),
        api.get("/api/gamification/projects"),
      ]);

      if (projRes.status === "fulfilled") {
        setProjects(
          (projRes.value.data || []).map((project) => ({
            ...project,
            technologies: (project.technologies || "")
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean),
            skills: (project.skills || "")
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean),
          }))
        );
      }

      if (arenaRes.status === "fulfilled") {
        setArenaData(arenaRes.value.data);
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to load projects.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  function resetForm() {
    setTitle("");
    setDescription("");
    setTechnologies("");
    setSkills("");
    setEditingId(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!title.trim() || !description.trim() || !technologies.trim()) {
      toast.error("Please fill in the required fields.");
      return;
    }

    const projectData = {
      title: title.trim(),
      description: description.trim(),
      technologies: technologies
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .join(", "),
      skills: skills
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .join(", "),
    };

    setSaving(true);
    try {
      if (editingId !== null) {
        await api.put(`/projects/${editingId}`, projectData);
        toast.success("Portfolio project updated!");
      } else {
        await api.post("/projects", projectData);
        toast.success("Portfolio project added!");
      }
      resetForm();
      await loadAll();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to save project.");
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(project) {
    setTitle(project.title);
    setDescription(project.description);
    setTechnologies(project.technologies.join(", "));
    setSkills(project.skills.join(", "));
    setEditingId(project.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this project?")) return;
    try {
      await api.delete(`/projects/${id}`);
      setProjects((previous) => previous.filter((project) => project.id !== id));
      if (editingId === id) resetForm();
      toast.success("Project deleted.");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to delete project.");
    }
  }

  async function handleArenaProgress(proj, nextStatus, addToPortfolio = false) {
    setUpdatingSlug(proj.slug);
    try {
      const res = await api.post("/api/gamification/projects/progress", {
        project_slug: proj.slug,
        status: nextStatus,
        add_to_portfolio: addToPortfolio,
      });

      if (nextStatus === "completed" && res.data?.awarded) {
        toast.success(`Project completed! +${res.data.xp_awarded} XP earned`);
      } else {
        toast.success("Project progress updated!");
      }
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to update project status.");
    } finally {
      setUpdatingSlug(null);
    }
  }

  const arenaProjects = (arenaData?.projects || []).filter((p) =>
    categoryFilter === "All" ? true : p.category === categoryFilter
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      <div className="cp-section-header">
        <div>
          <h2 className="cp-title-xl" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <FolderGit2 size={24} color="var(--cp-purple)" /> Project Arena &amp; Portfolio
          </h2>
          <p className="cp-subtitle">
            Applied projects tailored to {arenaData?.target_role || "your target role"} — track builds and add finished work to your portfolio.
          </p>
        </div>
      </div>

      {/* Arena Recommendations */}
      <section>
        <div className="cp-section-header" style={{ marginBottom: "12px" }}>
          <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
            <Layers size={18} color="var(--cp-cyan)" /> Recommended Arena Challenges
          </h3>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`cp-btn ${categoryFilter === cat ? "cp-btn-primary" : "cp-btn-secondary"}`}
                style={{ padding: "7px 13px", fontSize: "12.5px" }}
                onClick={() => setCategoryFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="cp-grid-2">
          {arenaProjects.map((proj) => {
            const isCompleted = proj.status === "completed";
            const isInProgress = proj.status === "in_progress";
            const busy = updatingSlug === proj.slug;

            return (
              <article
                key={proj.slug}
                className="cp-card"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  borderColor: isCompleted ? "rgba(34, 197, 94, 0.45)" : undefined,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    <span className={`cp-badge ${proj.category === "Beginner" ? "cp-badge-green" : proj.category === "Intermediate" ? "cp-badge-blue" : "cp-badge-purple"}`}>
                      {proj.category}
                    </span>
                    {proj.recommended_for_role && (
                      <span className="cp-badge cp-badge-cyan">Role Match</span>
                    )}
                  </div>
                  <span className="cp-badge cp-badge-amber">
                    <Clock size={12} /> {proj.estimated_effort}
                  </span>
                </div>

                <div>
                  <h4 style={{ margin: "0 0 6px", fontSize: "17px", fontWeight: 700 }}>{proj.title}</h4>
                  <p style={{ margin: 0, fontSize: "13.5px", color: "var(--cp-text-secondary)", lineHeight: 1.55 }}>
                    {proj.description}
                  </p>
                </div>

                <div>
                  <strong style={{ fontSize: "12.5px" }}>Technologies &amp; Skills Gained:</strong>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
                    {proj.technologies.map((t) => (
                      <span key={t} className="cp-badge cp-badge-blue">{t}</span>
                    ))}
                    {proj.skills_gained.map((s) => (
                      <span key={s} className="cp-badge cp-badge-purple">+{s}</span>
                    ))}
                  </div>
                </div>

                {proj.learning_outcomes?.length > 0 && (
                  <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12.5px", color: "var(--cp-text-secondary)" }}>
                    {proj.learning_outcomes.map((o, idx) => (
                      <li key={idx}>{o}</li>
                    ))}
                  </ul>
                )}

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "auto", paddingTop: "6px" }}>
                  {!isCompleted && (
                    <button
                      type="button"
                      className="cp-btn cp-btn-secondary"
                      disabled={busy || isInProgress}
                      onClick={() => handleArenaProgress(proj, "in_progress", false)}
                    >
                      {isInProgress ? "In Progress" : "Start Build"}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`cp-btn ${isCompleted ? "cp-btn-success" : "cp-btn-primary"}`}
                    disabled={busy || isCompleted}
                    onClick={() => handleArenaProgress(proj, "completed", true)}
                  >
                    {isCompleted ? (
                      <>
                        <CheckCircle2 size={15} /> Completed (+100 XP)
                      </>
                    ) : busy ? (
                      "Saving..."
                    ) : (
                      <>
                        <Sparkles size={15} /> Mark Done &amp; Add to Portfolio (+100 XP)
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Personal Portfolio Form & List */}
      <section className="cp-card">
        <h3 style={{ margin: "0 0 12px", fontSize: "18px", fontWeight: 700 }}>
          {editingId !== null ? "Edit Portfolio Project" : "Add Custom Portfolio Project"}
        </h3>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label htmlFor="project-title" style={{ display: "block", fontSize: "13px", marginBottom: "6px" }}>
              Project title *
            </label>
            <input
              id="project-title"
              className="cp-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Example: Weather Web Application"
              required
            />
          </div>

          <div>
            <label htmlFor="project-description" style={{ display: "block", fontSize: "13px", marginBottom: "6px" }}>
              Description *
            </label>
            <textarea
              id="project-description"
              className="cp-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does your project do?"
              rows={3}
              required
            />
          </div>

          <div className="cp-grid-2">
            <div>
              <label htmlFor="project-tech" style={{ display: "block", fontSize: "13px", marginBottom: "6px" }}>
                Technologies * (comma-separated)
              </label>
              <input
                id="project-tech"
                className="cp-input"
                value={technologies}
                onChange={(e) => setTechnologies(e.target.value)}
                placeholder="React, FastAPI, SQLite"
                required
              />
            </div>

            <div>
              <label htmlFor="project-skills" style={{ display: "block", fontSize: "13px", marginBottom: "6px" }}>
                Related skills (comma-separated)
              </label>
              <input
                id="project-skills"
                className="cp-input"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="REST APIs, System Design"
              />
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            <button type="submit" className="cp-btn cp-btn-primary" disabled={saving}>
              <Plus size={16} />
              {saving ? "Saving..." : editingId !== null ? "Update Project" : "Add to Portfolio"}
            </button>
            {editingId !== null && (
              <button type="button" className="cp-btn cp-btn-secondary" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section>
        <h3 style={{ margin: "0 0 12px", fontSize: "18px", fontWeight: 700 }}>
          Your Portfolio Projects ({projects.length})
        </h3>
        {loading ? (
          <div className="cp-card">Loading projects...</div>
        ) : projects.length === 0 ? (
          <div className="cp-card">
            <p style={{ margin: 0, color: "var(--cp-text-secondary)" }}>
              No portfolio projects saved yet. Complete an Arena build or add your own project above.
            </p>
          </div>
        ) : (
          <div className="cp-grid-3">
            {projects.map((project) => (
              <article key={project.id} className="cp-card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <h4 style={{ margin: 0, fontSize: "16.5px", fontWeight: 700 }}>{project.title}</h4>
                <p style={{ margin: 0, fontSize: "13px", color: "var(--cp-text-secondary)", lineHeight: 1.5 }}>
                  {project.description}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                  {project.technologies.map((tech) => (
                    <span key={tech} className="cp-badge cp-badge-blue">{tech}</span>
                  ))}
                  {project.skills.map((sk) => (
                    <span key={sk} className="cp-badge cp-badge-purple">{sk}</span>
                  ))}
                </div>
                <div style={{ display: "flex", gap: "8px", marginTop: "auto" }}>
                  <button type="button" className="cp-btn cp-btn-secondary" style={{ flex: 1 }} onClick={() => handleEdit(project)}>
                    Edit
                  </button>
                  <button type="button" className="cp-btn cp-btn-secondary" style={{ color: "var(--cp-red)" }} onClick={() => handleDelete(project.id)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
