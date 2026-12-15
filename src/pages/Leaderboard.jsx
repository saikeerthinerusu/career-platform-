import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, Shield, Trophy } from "lucide-react";
import { toast } from "react-toastify";
import api from "../api";

export default function Leaderboard() {
  const [data, setData] = useState(null);
  const [alias, setAlias] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadLeaderboard = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await api.get("/api/gamification/leaderboard");
      setData(res.data);
      setAlias(res.data?.display_alias || "");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Unable to load leaderboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadLeaderboard(false);
    })();
  }, [loadLeaderboard]);

  async function updatePrivacy(nextOptIn) {
    setSaving(true);
    try {
      await api.put("/api/gamification/leaderboard/opt-in", {
        opt_in: nextOptIn,
        display_alias: alias,
      });
      toast.success(
        nextOptIn
          ? "You opted in to the community leaderboard."
          : "Your ranking is now hidden from the leaderboard."
      );
      await loadLeaderboard();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Unable to update privacy setting.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="cp-section-header">
        <div>
          <h2 className="cp-title-xl" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Trophy size={24} color="var(--cp-amber)" /> Peer Learning Leaderboard
          </h2>
          <p className="cp-subtitle">
            Optional, privacy-first weekly progress &amp; XP momentum. Emails and sensitive data are never shared.
          </p>
        </div>

        {data && (
          <span className="cp-badge cp-badge-cyan">
            <Shield size={13} /> {data.data_source}
          </span>
        )}
      </div>

      {/* Opt-in / Privacy Control */}
      <section className="cp-card cp-card-accent">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "14px", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: "240px" }}>
            <h3 style={{ margin: "0 0 6px", fontSize: "16px", fontWeight: 700 }}>
              Leaderboard Privacy &amp; Display Name
            </h3>
            <p style={{ margin: "0 0 10px", fontSize: "13px", color: "var(--cp-text-secondary)" }}>
              Participation is completely optional. Choose a public alias or hide your ranking anytime.
            </p>
            <input
              className="cp-input"
              style={{ maxWidth: "340px" }}
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              placeholder="Optional display alias (e.g. CodeNinja)"
              maxLength={80}
            />
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="cp-btn cp-btn-primary"
              disabled={saving}
              onClick={() => updatePrivacy(true)}
            >
              <Eye size={15} /> {data?.opt_in ? "Update Alias (Visible)" : "Opt In & Show My Rank"}
            </button>

            {data?.opt_in && (
              <button
                type="button"
                className="cp-btn cp-btn-secondary"
                disabled={saving}
                onClick={() => updatePrivacy(false)}
              >
                <EyeOff size={15} /> Hide My Ranking
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Leaderboard Table */}
      <section className="cp-card">
        {loading ? (
          <p>Loading leaderboard...</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--cp-border)", textAlign: "left", color: "var(--cp-text-secondary)" }}>
                  <th style={{ padding: "12px 10px" }}>Rank</th>
                  <th style={{ padding: "12px 10px" }}>Student</th>
                  <th style={{ padding: "12px 10px" }}>Level</th>
                  <th style={{ padding: "12px 10px" }}>Weekly XP</th>
                  <th style={{ padding: "12px 10px" }}>Total XP</th>
                  <th style={{ padding: "12px 10px" }}>Challenges</th>
                </tr>
              </thead>
              <tbody>
                {(data?.entries || []).map((entry) => (
                  <tr
                    key={`${entry.rank}-${entry.display_name}`}
                    style={{
                      borderBottom: "1px solid var(--cp-border)",
                      background: entry.is_current_user ? "var(--cp-gradient-surface)" : "transparent",
                    }}
                  >
                    <td style={{ padding: "12px 10px", fontWeight: 800 }}>
                      #{entry.rank}
                    </td>
                    <td style={{ padding: "12px 10px", fontWeight: 600 }}>
                      {entry.display_name}{" "}
                      {entry.is_current_user && (
                        <span className="cp-badge cp-badge-purple">You</span>
                      )}
                      {entry.is_sample && (
                        <span className="cp-badge">Sample Cohort</span>
                      )}
                    </td>
                    <td style={{ padding: "12px 10px" }}>
                      L{entry.level} {entry.level_title}
                    </td>
                    <td style={{ padding: "12px 10px", color: "var(--cp-cyan)", fontWeight: 700 }}>
                      +{entry.weekly_xp} XP
                    </td>
                    <td style={{ padding: "12px 10px", fontWeight: 700 }}>
                      {entry.total_xp} XP
                    </td>
                    <td style={{ padding: "12px 10px" }}>
                      {entry.completed_challenges}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
