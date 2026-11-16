import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import api from "../api";

export default function Opportunities() {
  const [opportunities, setOpportunities] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("All");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [matchMySkillsOnly, setMatchMySkillsOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    loadOpportunities();
  }, []);

  async function loadOpportunities() {
    try {
      setLoading(true);
      const response = await api.get("/opportunities");
      setOpportunities(response.data || []);
    } catch (error) {
      toast.error(
        error.response?.data?.detail || "Failed to load real opportunities."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSyncRealJobs() {
    setSyncing(true);
    try {
      const response = await api.post("/opportunities/sync-real?fetch_live=true");
      toast.success(response.data.message || "Real opportunities synchronized!");
      await loadOpportunities();
    } catch (error) {
      toast.error(
        error.response?.data?.detail || "Failed to sync real opportunities."
      );
    } finally {
      setSyncing(false);
    }
  }

  async function toggleBookmark(item) {
    try {
      if (item.is_bookmarked) {
        await api.delete(`/opportunities/${item.id}/bookmark`);
        toast.success("Removed from saved bookmarks.");
      } else {
        await api.post(`/opportunities/${item.id}/bookmark`);
        toast.success("Opportunity saved to bookmarks!");
      }

      setOpportunities((prev) =>
        prev.map((opp) =>
          opp.id === item.id ? { ...opp, is_bookmarked: !item.is_bookmarked } : opp
        )
      );
    } catch (error) {
      toast.error(error.response?.data?.detail || "Bookmark operation failed.");
    }
  }

  // Filter and sort opportunities
  const filteredOpportunities = opportunities.filter((item) => {
    // Search filter
    const search = searchTerm.toLowerCase();
    const matchesSearch =
      !searchTerm ||
      item.title?.toLowerCase().includes(search) ||
      item.company?.toLowerCase().includes(search) ||
      item.location?.toLowerCase().includes(search) ||
      item.skills?.some((s) => s.toLowerCase().includes(search));

    // Type filter
    const matchesType =
      filterType === "All" ||
      item.type === filterType ||
      (filterType === "Remote" && item.location?.toLowerCase().includes("remote"));

    // Saved filter
    const matchesSaved = !showSavedOnly || item.is_bookmarked;

    // Skill match filter (> 30% overlap)
    const matchesSkillFit = !matchMySkillsOnly || (item.match_score || 0) >= 40;

    return matchesSearch && matchesType && matchesSaved && matchesSkillFit;
  });

  // Sort by match score if matching enabled, else newest
  const sortedOpportunities = [...filteredOpportunities].sort((a, b) => {
    if (matchMySkillsOnly) {
      return (b.match_score || 0) - (a.match_score || 0);
    }
    return 0;
  });

  const bookmarkCount = opportunities.filter((item) => item.is_bookmarked).length;

  return (
    <div className="page-content real-opportunities-page">
      {/* Header Banner */}
      <div className="opportunities-header-row">
        <div>
          <h1>Real Career Opportunities</h1>
          <p>Verified tech internships and full-time jobs from top companies with direct live application links.</p>
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <button
            type="button"
            className="btn-sync-real"
            disabled={syncing || loading}
            onClick={handleSyncRealJobs}
          >
            {syncing ? "Syncing..." : "🔄 Refresh Real Jobs"}
          </button>
          <Link to="/agent" className="btn-ask-agent">
            Ask AI Agent →
          </Link>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="opportunities-toolbar">
        <div className="search-input-wrapper">
          <span className="search-icon">🔍</span>
          <input
            type="text"
            placeholder="Search by role, company, location, or skill (e.g. Google, React, Python)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              className="clear-search-btn"
              onClick={() => setSearchTerm("")}
            >
              ✕
            </button>
          )}
        </div>

        <div className="filter-controls-row">
          <div className="select-wrapper">
            <label htmlFor="opp-type-filter">Role Type:</label>
            <select
              id="opp-type-filter"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="All">All Types</option>
              <option value="Internship">Internships Only</option>
              <option value="Job">Full-Time Jobs</option>
              <option value="Remote">Remote Only</option>
            </select>
          </div>

          <button
            type="button"
            className={`toggle-filter-btn ${matchMySkillsOnly ? "active" : ""}`}
            onClick={() => setMatchMySkillsOnly((prev) => !prev)}
          >
            🎯 Best Skill Matches
          </button>

          <button
            type="button"
            className={`toggle-filter-btn ${showSavedOnly ? "active" : ""}`}
            onClick={() => setShowSavedOnly((prev) => !prev)}
          >
            ⭐ Bookmarks ({bookmarkCount})
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="opportunities-stats-strip">
        <span>
          Showing <strong>{sortedOpportunities.length}</strong> of {opportunities.length} verified listings
        </span>
        {matchMySkillsOnly && (
          <span className="match-mode-indicator">
            Sorted by highest compatibility with your logged skills
          </span>
        )}
      </div>

      {/* Opportunities Grid */}
      {loading ? (
        <p className="loading-text">Loading verified real opportunities...</p>
      ) : sortedOpportunities.length === 0 ? (
        <div className="empty-opps-card">
          <h3>No matching opportunities found</h3>
          <p>Try clearing your search filters or click "Refresh Real Jobs" to fetch the latest postings.</p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm("");
              setFilterType("All");
              setShowSavedOnly(false);
              setMatchMySkillsOnly(false);
            }}
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="real-opportunities-grid">
          {sortedOpportunities.map((item) => {
            const matchScore = item.match_score ?? 50;
            const isHighMatch = matchScore >= 70;
            const isMediumMatch = matchScore >= 40 && matchScore < 70;

            return (
              <article className="real-opportunity-card" key={item.id}>
                <div className="opp-card-header">
                  <div>
                    <span className={`opp-badge ${item.type?.toLowerCase()}`}>
                      {item.type}
                    </span>
                    {item.location?.toLowerCase().includes("remote") && (
                      <span className="opp-badge remote">🌐 Remote</span>
                    )}
                  </div>

                  <button
                    type="button"
                    className={`bookmark-star-btn ${item.is_bookmarked ? "saved" : ""}`}
                    onClick={() => toggleBookmark(item)}
                    title={item.is_bookmarked ? "Remove Bookmark" : "Save Opportunity"}
                  >
                    {item.is_bookmarked ? "★ Saved" : "☆ Save"}
                  </button>
                </div>

                <div className="opp-title-section">
                  <h3 className="opp-job-title">{item.title}</h3>
                  <div className="opp-company-meta">
                    <span className="company-name">{item.company}</span>
                    <span className="bullet-sep">•</span>
                    <span className="company-location">📍 {item.location || "Remote"}</span>
                  </div>
                </div>

                {item.salary && (
                  <div className="opp-salary-badge">
                    💰 {item.salary}
                  </div>
                )}

                {/* Match Score Indicator */}
                <div className="skill-match-row">
                  <div className="match-score-pill">
                    <span
                      className={`match-dot ${
                        isHighMatch ? "green" : isMediumMatch ? "amber" : "gray"
                      }`}
                    />
                    <strong>{matchScore}% Skill Fit</strong>
                  </div>
                  {item.deadline && (
                    <small className="deadline-text">⏳ {item.deadline}</small>
                  )}
                </div>

                <p className="opp-description">{item.description}</p>

                {/* Skills Breakdown */}
                {item.skills?.length > 0 && (
                  <div className="opp-skills-section">
                    <span className="skills-heading">Required Skills:</span>
                    <div className="skills-pill-cloud">
                      {item.skills.map((skill) => {
                        const isMatched = item.matched_skills?.some(
                          (m) => m.toLowerCase() === skill.toLowerCase()
                        );
                        return (
                          <span
                            key={skill}
                            className={`skill-tag-pill ${isMatched ? "matched" : "unmatched"}`}
                          >
                            {isMatched ? `✓ ${skill}` : skill}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="opp-card-actions">
                  {item.application_url ? (
                    <a
                      href={item.application_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-apply-direct"
                    >
                      Apply on Company Site ↗
                    </a>
                  ) : (
                    <button type="button" disabled className="btn-apply-direct disabled">
                      Apply Online
                    </button>
                  )}

                  <Link
                    to="/agent"
                    className="btn-agent-advice"
                    title="Get AI Agent advice on interviewing for this role"
                  >
                    Ask AI Agent
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
