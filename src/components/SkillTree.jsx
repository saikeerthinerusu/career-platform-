import { CheckCircle2, Lock, Sparkles, BookOpen } from "lucide-react";

const STATUS_META = {
  completed: { label: "Completed", badge: "cp-badge-green", icon: CheckCircle2 },
  learning: { label: "In Progress", badge: "cp-badge-blue", icon: BookOpen },
  recommended: { label: "Recommended", badge: "cp-badge-purple", icon: Sparkles },
  unlocked: { label: "Unlocked", badge: "cp-badge-cyan", icon: BookOpen },
  locked: { label: "Locked", badge: "cp-badge-amber", icon: Lock },
};

export default function SkillTree({
  skillTree,
  onToggleMilestone,
  savingKey,
}) {
  if (!skillTree || !Array.isArray(skillTree.branches)) {
    return null;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Tree Overview */}
      <div className="cp-card cp-card-accent">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "10px",
          }}
        >
          <div>
            <span className="cp-badge cp-badge-cyan">Skill Progression Tree</span>
            <h2 style={{ margin: "6px 0 2px", fontSize: "20px", fontWeight: 800 }}>
              Target Track: {skillTree.target_role}
            </h2>
            <p style={{ margin: 0, fontSize: "13.5px", color: "var(--cp-text-secondary)" }}>
              {skillTree.completed_milestones} of {skillTree.total_milestones} skill milestones mastered. Complete prerequisites to unlock deeper branches.
            </p>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "26px", fontWeight: 800, color: "var(--cp-cyan)" }}>
              {skillTree.overall_progress}%
            </div>
            <small style={{ color: "var(--cp-text-muted)" }}>Tree Mastery</small>
          </div>
        </div>
        <div className="cp-progress-track">
          <div
            className="cp-progress-fill"
            style={{ width: `${skillTree.overall_progress || 0}%` }}
          />
        </div>
      </div>

      {/* Branches */}
      {skillTree.branches.map((root) => (
        <div key={root.id} className="cp-card">
          <div style={{ marginBottom: "16px" }}>
            <span className="cp-badge cp-badge-purple">{root.category}</span>
            <h3 style={{ margin: "8px 0 4px", fontSize: "19px", fontWeight: 800 }}>
              {root.title}
            </h3>
            <p style={{ margin: 0, fontSize: "13.5px", color: "var(--cp-text-secondary)" }}>
              {root.description}
            </p>
          </div>

          <div className="cp-grid-2">
            {(root.children || []).map((track) => (
              <div
                key={track.id}
                style={{
                  background: "var(--cp-surface)",
                  border: "1px solid var(--cp-border)",
                  borderRadius: "14px",
                  padding: "16px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                    marginBottom: "8px",
                  }}
                >
                  <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
                    {track.title}
                  </h4>
                  <span className="cp-badge cp-badge-blue">
                    {track.completed_count}/{track.total_count} ({track.progress_percentage}%)
                  </span>
                </div>

                <div className="cp-progress-track" style={{ marginBottom: "14px", height: "8px" }}>
                  <div
                    className="cp-progress-fill"
                    style={{ width: `${track.progress_percentage || 0}%` }}
                  />
                </div>

                <div className="cp-tree-branch">
                  {(track.milestones || []).map((ms) => {
                    const meta = STATUS_META[ms.status] || STATUS_META.unlocked;
                    const StatusIcon = meta.icon;
                    const isLocked = ms.status === "locked" && !ms.completed;
                    const isSaving = savingKey === ms.key;

                    return (
                      <div
                        key={ms.key}
                        className={`cp-tree-node ${ms.completed ? "completed" : ""} ${isLocked ? "locked" : ""}`}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            gap: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, fontSize: "14px", color: "var(--cp-text)" }}>
                              {ms.title}
                            </div>
                            <div style={{ fontSize: "12px", color: "var(--cp-text-muted)", marginTop: "3px" }}>
                              Skill: <strong>{ms.skill_name}</strong> • Prereq: {ms.prerequisite}
                            </div>
                          </div>

                          <span className={`cp-badge ${meta.badge}`}>
                            <StatusIcon size={12} /> {meta.label}
                          </span>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginTop: "10px",
                            gap: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          {ms.proficiency > 0 ? (
                            <span style={{ fontSize: "12px", color: "var(--cp-cyan)" }}>
                              Saved proficiency: {ms.proficiency}/5
                            </span>
                          ) : (
                            <span style={{ fontSize: "12px", color: "var(--cp-text-muted)" }}>
                              {ms.recommended ? "Needed for target career" : "+25 XP on completion"}
                            </span>
                          )}

                          <label
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              fontSize: "12.5px",
                              fontWeight: 600,
                              cursor: isLocked || isSaving ? "not-allowed" : "pointer",
                              color: ms.completed ? "var(--cp-green)" : "var(--cp-text)",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(ms.completed)}
                              disabled={isLocked || isSaving}
                              onChange={(e) =>
                                onToggleMilestone?.(ms.key, e.target.checked)
                              }
                            />
                            {isSaving
                              ? "Saving..."
                              : ms.completed
                                ? "Mastered (+25 XP)"
                                : isLocked
                                  ? "Complete previous step"
                                  : "Mark Milestone Complete"}
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
