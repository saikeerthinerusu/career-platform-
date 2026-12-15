import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, Briefcase, ExternalLink, MapPin, RefreshCw, Search } from "lucide-react";
import { toast } from "react-toastify";
import api from "../api";

const INDIA_LOCATION_KEYWORDS = [
  "india",
  "bengaluru",
  "bangalore",
  "hyderabad",
  "pune",
  "mumbai",
  "chennai",
  "noida",
  "gurugram",
  "gurgaon",
  "delhi",
  "kolkata",
  "remote",
];

function isIndiaRelevant(item) {
  const text = `${item.location || ""} ${item.description || ""} ${item.salary || ""}`.toLowerCase();
  return INDIA_LOCATION_KEYWORDS.some((kw) => text.includes(kw));
}

export default function Opportunities() {
  const [opportunities, setOpportunities] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [skillFilter, setSkillFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("All");
  const [filterType, setFilterType] = useState("All");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [matchMySkillsOnly, setMatchMySkillsOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  async function loadOpportunities(showSpinner = true) {
    try {
      if (showSpinner) setLoading(true);
      const response = await api.get("/opportunities");
      setOpportunities(response.data || []);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to load real opportunities.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    (async () => {
      await loadOpportunities(false);
    })();
  }, []);

  async function handleSyncRealJobs() {
    setSyncing(true);
    try {
      const response = await api.post("/opportunities/sync-real?fetch_live=true");
      toast.success(response.data.message || "Real opportunities synchronized!");
      await loadOpportunities();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to sync real opportunities.");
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

  const filteredOpportunities = opportunities.filter((item) => {
    const search = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !search ||
      item.title?.toLowerCase().includes(search) ||
      item.company?.toLowerCase().includes(search) ||
      item.location?.toLowerCase().includes(search) ||
      item.skills?.some((s) => s.toLowerCase().includes(search));

    const skFilter = skillFilter.trim().toLowerCase();
    const matchesSkillText =
      !skFilter ||
      item.skills?.some((s) => s.toLowerCase().includes(skFilter));

    const locLower = (item.location || "").toLowerCase();
    const matchesLocation =
      locationFilter === "All" ||
      (locationFilter === "India" && isIndiaRelevant(item)) ||
      (locationFilter === "Remote" && locLower.includes("remote")) ||
      (locationFilter === "On-site" && !locLower.includes("remote"));

    const matchesType =
      filterType === "All" ||
      item.type === filterType ||
      (filterType === "Remote" && locLower.includes("remote"));

    const matchesSaved = !showSavedOnly || item.is_bookmarked;
    const matchesSkillFit = !matchMySkillsOnly || (item.match_score || 0) >= 40;

    return (
      matchesSearch &&
      matchesSkillText &&
      matchesLocation &&
      matchesType &&
      matchesSaved &&
      matchesSkillFit
    );
  });

  const sortedOpportunities = [...filteredOpportunities].sort((a, b) => {
    const indiaDelta = Number(isIndiaRelevant(b)) - Number(isIndiaRelevant(a));
    if (matchMySkillsOnly) {
      return (b.match_score || 0) - (a.match_score || 0) || indiaDelta;
    }
    return indiaDelta;
  });

  const bookmarkCount = opportunities.filter((item) => item.is_bookmarked).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="cp-section-header">
        <div>
          <h2 className="cp-title-xl" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Briefcase size={24} color="var(--cp-purple)" /> Opportunity Discovery Hub
          </h2>
          <p className="cp-subtitle">
            Verified internships, full-time roles, and remote openings prioritized for Indian CS &amp; IT students and graduates.
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button
            type="button"
            className="cp-btn cp-btn-primary"
            disabled={syncing || loading}
            onClick={handleSyncRealJobs}
          >
            <RefreshCw size={15} /> {syncing ? "Syncing..." : "Refresh Real Jobs"}
          </button>
          <Link to="/agent" className="cp-btn cp-btn-secondary">
            Ask AI Agent →
          </Link>
        </div>
      </div>

      {/* Filters Card */}
      <section className="cp-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <div className="cp-grid-3">
          <div style={{ position: "relative" }}>
            <Search size={15} style={{ position: "absolute", left: "12px", top: "13px", color: "var(--cp-text-muted)" }} />
            <input
              className="cp-input"
              style={{ paddingLeft: "36px" }}
              placeholder="Search role, company, or keyword..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <input
            className="cp-input"
            placeholder="Filter by skill (e.g. Python, React, SQL)..."
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
          />

          <div style={{ display: "flex", gap: "8px" }}>
            <select
              className="cp-select"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              aria-label="Filter by role type"
            >
              <option value="All">All Types</option>
              <option value="Internship">Internships</option>
              <option value="Job">Full-Time Jobs</option>
              <option value="Remote">Remote Only</option>
            </select>

            <select
              className="cp-select"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              aria-label="Filter by location"
            >
              <option value="All">All Locations</option>
              <option value="India">India / Remote</option>
              <option value="Remote">Remote</option>
              <option value="On-site">On-site / Hybrid</option>
            </select>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className={`cp-btn ${matchMySkillsOnly ? "cp-btn-primary" : "cp-btn-secondary"}`}
              style={{ padding: "7px 13px", fontSize: "12.5px" }}
              onClick={() => setMatchMySkillsOnly((p) => !p)}
            >
              🎯 Best Skill Matches
            </button>
            <button
              type="button"
              className={`cp-btn ${showSavedOnly ? "cp-btn-primary" : "cp-btn-secondary"}`}
              style={{ padding: "7px 13px", fontSize: "12.5px" }}
              onClick={() => setShowSavedOnly((p) => !p)}
            >
              <Bookmark size={14} /> Bookmarks ({bookmarkCount})
            </button>
          </div>

          <span style={{ fontSize: "13px", color: "var(--cp-text-secondary)" }}>
            Showing <strong>{sortedOpportunities.length}</strong> of {opportunities.length} verified listings
          </span>
        </div>
      </section>

      {/* Opportunities Grid */}
      {loading ? (
        <div className="cp-card">Loading verified real opportunities...</div>
      ) : sortedOpportunities.length === 0 ? (
        <div className="cp-card">
          <h3 style={{ marginTop: 0 }}>No matching opportunities found</h3>
          <p style={{ color: "var(--cp-text-secondary)" }}>
            Try resetting your filters or syncing live postings.
          </p>
          <button
            type="button"
            className="cp-btn cp-btn-secondary"
            onClick={() => {
              setSearchTerm("");
              setSkillFilter("");
              setLocationFilter("All");
              setFilterType("All");
              setShowSavedOnly(false);
              setMatchMySkillsOnly(false);
            }}
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="cp-grid-2">
          {sortedOpportunities.map((item) => {
            const matchScore = item.match_score ?? 50;
            const matchTone =
              matchScore >= 70
                ? "cp-badge-green"
                : matchScore >= 40
                  ? "cp-badge-amber"
                  : "cp-badge-blue";

            return (
              <article key={item.id} className="cp-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    <span className="cp-badge cp-badge-purple">{item.type}</span>
                    <span className={`cp-badge ${matchTone}`}>{matchScore}% Skill Fit</span>
                    {isIndiaRelevant(item) && (
                      <span className="cp-badge cp-badge-cyan">India / Remote Fit</span>
                    )}
                  </div>

                  <button
                    type="button"
                    className={`cp-btn ${item.is_bookmarked ? "cp-btn-primary" : "cp-btn-secondary"}`}
                    style={{ padding: "6px 11px", fontSize: "12px" }}
                    onClick={() => toggleBookmark(item)}
                  >
                    <Bookmark size={13} /> {item.is_bookmarked ? "Saved" : "Save"}
                  </button>
                </div>

                <div>
                  <h3 style={{ margin: "0 0 4px", fontSize: "17.5px", fontWeight: 700 }}>{item.title}</h3>
                  <div style={{ fontSize: "13px", color: "var(--cp-text-secondary)", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <strong>{item.company}</strong>
                    <span>•</span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                      <MapPin size={13} /> {item.location || "Remote"}
                    </span>
                    {item.salary && (
                      <>
                        <span>•</span>
                        <span style={{ color: "var(--cp-green)", fontWeight: 600 }}>{item.salary}</span>
                      </>
                    )}
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: "13.5px", color: "var(--cp-text-secondary)", lineHeight: 1.55 }}>
                  {item.description}
                </p>

                {item.skills?.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                    {item.skills.map((skill) => {
                      const isMatched = item.matched_skills?.some(
                        (m) => m.toLowerCase() === skill.toLowerCase()
                      );
                      return (
                        <span
                          key={skill}
                          className={`cp-badge ${isMatched ? "cp-badge-green" : ""}`}
                        >
                          {isMatched ? `✓ ${skill}` : skill}
                        </span>
                      );
                    })}
                  </div>
                )}

                <div style={{ display: "flex", gap: "10px", marginTop: "auto", flexWrap: "wrap" }}>
                  {item.application_url ? (
                    <a
                      href={item.application_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cp-btn cp-btn-primary"
                      style={{ flex: 1 }}
                    >
                      Apply on Company Site <ExternalLink size={14} />
                    </a>
                  ) : (
                    <button type="button" disabled className="cp-btn cp-btn-secondary" style={{ flex: 1 }}>
                      Application URL Unavailable
                    </button>
                  )}
                  <Link to="/agent" className="cp-btn cp-btn-secondary">
                    Interview Prep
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
