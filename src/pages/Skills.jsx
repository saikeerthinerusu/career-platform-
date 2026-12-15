import { useCallback, useEffect, useState } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import api from "../api";
import SkillTree from "../components/SkillTree";

const levels = {
  Beginner: 1,
  Intermediate: 3,
  Advanced: 5,
};

function getLevel(proficiency) {
  if (proficiency >= 4) return "Advanced";
  if (proficiency >= 2) return "Intermediate";
  return "Beginner";
}

export default function Skills() {
  const [skills, setSkills] = useState([]);
  const [skillTree, setSkillTree] = useState(null);
  const [name, setName] = useState("");
  const [level, setLevel] = useState("Beginner");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [savingMilestoneKey, setSavingMilestoneKey] = useState(null);

  const loadSkillsData = useCallback(async () => {
    try {
      const [skillsRes, treeRes] = await Promise.all([
        api.get("/skills"),
        api.get("/api/gamification/skill-tree"),
      ]);
      setSkills(skillsRes.data || []);
      setSkillTree(treeRes.data);
    } catch (error) {
      toast.error(
        error.response?.data?.detail || "Unable to load skills. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadSkillsData();
    })();
  }, [loadSkillsData]);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedName = name.trim();

    if (!trimmedName) {
      toast.error("Please enter a skill name.");
      return;
    }

    const duplicate = skills.some(
      (skill) => skill.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      toast.error("This skill already exists.");
      return;
    }

    setSaving(true);
    try {
      const res = await api.post("/skills", {
        name: trimmedName,
        proficiency: levels[level],
        verification_status: "self_rated",
      });

      toast.success("Skill added successfully!");
      if (res.data?.newly_unlocked_achievements?.length > 0) {
        toast.info(
          `Achievement unlocked: ${res.data.newly_unlocked_achievements.map((a) => a.title).join(", ")}!`
        );
      }
      setName("");
      setLevel("Beginner");
      await loadSkillsData();
    } catch (error) {
      toast.error(
        error.response?.data?.detail || "Unable to add skill. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(skillId) {
    setDeletingId(skillId);
    try {
      await api.delete(`/skills/${skillId}`);
      setSkills((prev) => prev.filter((skill) => skill.id !== skillId));
      toast.success("Skill deleted successfully!");
      const treeRes = await api.get("/api/gamification/skill-tree");
      setSkillTree(treeRes.data);
    } catch (error) {
      toast.error(
        error.response?.data?.detail || "Unable to delete skill. Please try again."
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleToggleMilestone(milestoneKey, completed) {
    setSavingMilestoneKey(milestoneKey);
    try {
      const res = await api.post("/api/gamification/skill-tree/milestone", {
        milestone_key: milestoneKey,
        completed,
      });
      if (completed && res.data?.awarded) {
        toast.success(`Skill milestone mastered! +${res.data.xp_awarded} XP`);
      } else {
        toast.info("Skill milestone updated.");
      }
      await loadSkillsData();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Unable to update milestone.");
    } finally {
      setSavingMilestoneKey(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
      <div>
        <h2 className="cp-title-xl" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Sparkles size={24} color="var(--cp-purple)" /> Gamified Skill Tree &amp; Inventory
        </h2>
        <p className="cp-subtitle">
          Log your technical skills and advance through structured CS &amp; IT skill branches.
        </p>
      </div>

      {/* Add Skill Form */}
      <form className="cp-card" onSubmit={handleSubmit}>
        <h3 style={{ margin: "0 0 12px", fontSize: "16px", fontWeight: 700 }}>
          Add Technical Skill
        </h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 2fr) minmax(160px, 1fr) auto",
            gap: "12px",
            alignItems: "end",
          }}
        >
          <div>
            <label htmlFor="skill-name" style={{ display: "block", fontSize: "13px", marginBottom: "6px" }}>
              Skill name
            </label>
            <input
              id="skill-name"
              className="cp-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Example: Java, React, Python, SQL"
              required
            />
          </div>

          <div>
            <label htmlFor="skill-level" style={{ display: "block", fontSize: "13px", marginBottom: "6px" }}>
              Proficiency level
            </label>
            <select
              id="skill-level"
              className="cp-select"
              value={level}
              onChange={(event) => setLevel(event.target.value)}
            >
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </div>

          <button type="submit" className="cp-btn cp-btn-primary" disabled={saving}>
            <Plus size={16} /> {saving ? "Adding..." : "Add Skill"}
          </button>
        </div>
      </form>

      {/* Saved Skills Inventory */}
      <section className="cp-card">
        <h3 style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: 700 }}>
          Your Saved Skills ({skills.length})
        </h3>
        {loading ? (
          <p>Loading skills...</p>
        ) : skills.length === 0 ? (
          <p style={{ margin: 0, color: "var(--cp-text-secondary)" }}>
            No skills added yet. Add your first skill above.
          </p>
        ) : (
          <div className="cp-grid-3">
            {skills.map((skill) => (
              <div
                key={skill.id}
                style={{
                  padding: "14px",
                  borderRadius: "12px",
                  background: "var(--cp-surface-2)",
                  border: "1px solid var(--cp-border)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: "15px" }}>{skill.name}</div>
                  <div style={{ fontSize: "12.5px", color: "var(--cp-text-secondary)", marginTop: "3px" }}>
                    {getLevel(skill.proficiency)} ({skill.proficiency}/5)
                  </div>
                  <span
                    className={`cp-badge ${skill.verification_status === "verified" ? "cp-badge-green" : "cp-badge-blue"}`}
                    style={{ marginTop: "6px" }}
                  >
                    {skill.verification_status === "verified"
                      ? "Verified"
                      : skill.verification_status === "confirmed"
                        ? "Confirmed"
                        : "Self-rated"}
                  </span>
                </div>

                <button
                  type="button"
                  className="cp-btn cp-btn-secondary"
                  style={{ padding: "8px 10px", color: "var(--cp-red)" }}
                  onClick={() => handleDelete(skill.id)}
                  disabled={deletingId === skill.id}
                  aria-label={`Delete ${skill.name}`}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Interactive Skill Tree */}
      <SkillTree
        skillTree={skillTree}
        onToggleMilestone={handleToggleMilestone}
        savingKey={savingMilestoneKey}
      />
    </div>
  );
}
