import { useEffect, useState } from "react";
import { Award, FolderGit2, History, Save, Sparkles, User } from "lucide-react";
import { toast } from "react-toastify";
import api from "../api";
import AchievementBadge from "../components/AchievementBadge";
import LevelCard from "../components/LevelCard";

export default function Profile() {
  const savedUser = (() => {
    try {
      return JSON.parse(localStorage.getItem("currentUser") || "{}");
    } catch {
      return {};
    }
  })();

  const [username] = useState(savedUser.username || "");
  const [form, setForm] = useState({
    full_name: "",
    college: "",
    year_of_study: 3,
    target_role: "",
    interests: "",
    weekly_availability: 5,
  });
  const [skills, setSkills] = useState([]);
  const [projects, setProjects] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function loadProfileBundle() {
      const [profRes, skillsRes, projRes, gamRes] = await Promise.allSettled([
        api.get("/profile"),
        api.get("/skills"),
        api.get("/projects"),
        api.get("/api/gamification/overview"),
      ]);

      if (profRes.status === "fulfilled") {
        const data = profRes.value.data;
        setForm({
          full_name: data.full_name || "",
          college: data.college || "",
          year_of_study: data.year_of_study ?? 3,
          target_role: data.target_role || "",
          interests: data.interests || "",
          weekly_availability: data.weekly_availability ?? 5,
        });
      } else if (profRes.reason?.response?.status !== 404) {
        toast.error(profRes.reason?.response?.data?.detail || "Unable to load profile.");
      }

      if (skillsRes.status === "fulfilled") setSkills(skillsRes.value.data || []);
      if (projRes.status === "fulfilled") setProjects(projRes.value.data || []);
      if (gamRes.status === "fulfilled") setOverview(gamRes.value.data);
      setLoading(false);
    }

    loadProfileBundle();
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({
      ...prev,
      [name]:
        name === "year_of_study" || name === "weekly_availability"
          ? Number(value)
          : value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!form.full_name.trim() || !form.college.trim() || !form.target_role.trim()) {
      toast.error("Full name, college, and target role are required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        full_name: form.full_name.trim(),
        college: form.college.trim(),
        target_role: form.target_role.trim(),
        interests: form.interests.trim(),
      };

      const response = await api.put("/profile", payload);
      localStorage.setItem(
        "currentUser",
        JSON.stringify({
          ...savedUser,
          name: payload.full_name,
          full_name: payload.full_name,
          username,
        })
      );
      toast.success(response.data?.message || "Profile updated successfully!");
    } catch (error) {
      const detail = error.response?.data?.detail;
      toast.error(typeof detail === "string" ? detail : "Unable to save profile.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="cp-card">Loading your profile...</div>;
  }

  const unlockedBadges = (overview?.achievements || []).filter((a) => a.unlocked);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
      <div>
        <h2 className="cp-title-xl" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <User size={24} color="var(--cp-purple)" /> Student Profile &amp; Portfolio Summary
        </h2>
        <p className="cp-subtitle">
          Undergraduate CS &amp; IT profile, career interests, XP rank, badges, and learning history.
        </p>
      </div>

      {overview && <LevelCard overview={overview} />}

      <div className="cp-grid-2">
        {/* Profile Edit Form */}
        <section className="cp-card">
          <h3 style={{ margin: "0 0 14px", fontSize: "17px", fontWeight: 700 }}>
            Academic &amp; Career Details
          </h3>
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div>
              <label htmlFor="profile-name" style={{ display: "block", fontSize: "13px", marginBottom: "5px" }}>
                Full Name
              </label>
              <input
                id="profile-name"
                className="cp-input"
                name="full_name"
                value={form.full_name}
                onChange={handleChange}
                placeholder="Enter your full name"
                maxLength={100}
                required
              />
            </div>

            <div>
              <label htmlFor="profile-username" style={{ display: "block", fontSize: "13px", marginBottom: "5px" }}>
                Username
              </label>
              <input id="profile-username" className="cp-input" value={username} readOnly />
            </div>

            <div>
              <label htmlFor="profile-college" style={{ display: "block", fontSize: "13px", marginBottom: "5px" }}>
                College Name
              </label>
              <input
                id="profile-college"
                className="cp-input"
                name="college"
                value={form.college}
                onChange={handleChange}
                placeholder="Enter your college name"
                maxLength={150}
                required
              />
            </div>

            <div className="cp-grid-2">
              <div>
                <label htmlFor="profile-year" style={{ display: "block", fontSize: "13px", marginBottom: "5px" }}>
                  Undergraduate Year
                </label>
                <select
                  id="profile-year"
                  className="cp-select"
                  name="year_of_study"
                  value={form.year_of_study}
                  onChange={handleChange}
                >
                  {[1, 2, 3, 4].map((year) => (
                    <option key={year} value={year}>
                      Year {year} (B.Tech / B.E. / B.Sc)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="profile-availability" style={{ display: "block", fontSize: "13px", marginBottom: "5px" }}>
                  Weekly Learning Hours
                </label>
                <input
                  id="profile-availability"
                  className="cp-input"
                  type="number"
                  name="weekly_availability"
                  value={form.weekly_availability}
                  onChange={handleChange}
                  min={0}
                  max={100}
                />
              </div>
            </div>

            <div>
              <label htmlFor="profile-role" style={{ display: "block", fontSize: "13px", marginBottom: "5px" }}>
                Target Career Role
              </label>
              <input
                id="profile-role"
                className="cp-input"
                name="target_role"
                value={form.target_role}
                onChange={handleChange}
                placeholder="e.g. Full Stack Developer, AI Engineer"
                maxLength={100}
                required
              />
            </div>

            <div>
              <label htmlFor="profile-interests" style={{ display: "block", fontSize: "13px", marginBottom: "5px" }}>
                Career Interests
              </label>
              <textarea
                id="profile-interests"
                className="cp-textarea"
                name="interests"
                value={form.interests}
                onChange={handleChange}
                placeholder="e.g. Web Development, AI, Cloud Systems"
                rows={3}
              />
            </div>

            <button type="submit" className="cp-btn cp-btn-primary" disabled={saving}>
              <Save size={16} /> {saving ? "Saving..." : "Save Profile Changes"}
            </button>
          </form>
        </section>

        {/* Skills, Projects & Learning History */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <section className="cp-card">
            <h3 style={{ margin: "0 0 10px", fontSize: "16px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
              <Sparkles size={16} color="var(--cp-cyan)" /> Technical Skills ({skills.length})
            </h3>
            {skills.length === 0 ? (
              <p style={{ margin: 0, fontSize: "13px", color: "var(--cp-text-secondary)" }}>No skills added yet.</p>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {skills.map((s) => (
                  <span key={s.id} className="cp-badge cp-badge-blue">
                    {s.name} ({s.proficiency}/5)
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="cp-card">
            <h3 style={{ margin: "0 0 10px", fontSize: "16px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
              <FolderGit2 size={16} color="var(--cp-purple)" /> Completed &amp; Saved Projects ({projects.length})
            </h3>
            {projects.length === 0 ? (
              <p style={{ margin: 0, fontSize: "13px", color: "var(--cp-text-secondary)" }}>No portfolio projects yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {projects.slice(0, 4).map((p) => (
                  <div key={p.id} style={{ padding: "9px 11px", borderRadius: "10px", background: "var(--cp-surface-2)", border: "1px solid var(--cp-border)" }}>
                    <strong style={{ fontSize: "13.5px" }}>{p.title}</strong>
                    <div style={{ fontSize: "12px", color: "var(--cp-text-muted)" }}>{p.technologies}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="cp-card">
            <h3 style={{ margin: "0 0 10px", fontSize: "16px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
              <History size={16} color="var(--cp-green)" /> Recent Learning History
            </h3>
            {(overview?.recent_xp || []).length === 0 ? (
              <p style={{ margin: 0, fontSize: "13px", color: "var(--cp-text-secondary)" }}>Complete missions or milestones to record XP history.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {(overview?.recent_xp || []).slice(0, 5).map((tx) => (
                  <div key={tx.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                    <span style={{ color: "var(--cp-text-secondary)" }}>{tx.description}</span>
                    <strong style={{ color: "var(--cp-green)" }}>+{tx.xp_amount} XP</strong>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Unlocked Badges */}
      <section>
        <h3 style={{ margin: "0 0 12px", fontSize: "18px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
          <Award size={18} color="var(--cp-purple)" /> Unlocked Achievement Badges ({unlockedBadges.length})
        </h3>
        {unlockedBadges.length === 0 ? (
          <div className="cp-card">
            <p style={{ margin: 0, color: "var(--cp-text-secondary)" }}>
              Complete your first milestone, mission, or project build to unlock badges!
            </p>
          </div>
        ) : (
          <div className="cp-grid-3">
            {unlockedBadges.map((ach) => (
              <AchievementBadge key={ach.key} achievement={ach} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
