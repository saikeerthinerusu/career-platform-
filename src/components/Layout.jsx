import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate, Link } from "react-router-dom";
import {
  Award,
  BarChart3,
  Bot,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Compass,
  FolderGit2,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Moon,
  Network,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Trophy,
  User,
  X,
} from "lucide-react";
import api from "../api";
import { useTheme } from "../context/themeContextValue";
import AICompanion from "./AICompanion";
import NotificationPanel from "./NotificationPanel";

const MENU_ITEMS = [
  { name: "Dashboard", path: "/", icon: LayoutDashboard },
  { name: "My Skills", path: "/skills", icon: Sparkles },
  { name: "Skill Gap Analysis", path: "/skill-gap", icon: BarChart3 },
  { name: "Explore Careers", path: "/careers", icon: Compass },
  { name: "Career Graph", path: "/graph", icon: Network },
  { name: "My Roadmap", path: "/roadmap", icon: Map },
  { name: "Project Arena", path: "/projects", icon: FolderGit2 },
  { name: "Opportunities", path: "/opportunities", icon: Briefcase },
  { name: "Daily Missions", path: "/missions", icon: Target },
  { name: "Achievements", path: "/achievements", icon: Award },
  { name: "Leaderboard", path: "/leaderboard", icon: Trophy },
  { name: "What-If Simulator", path: "/what-if", icon: GitBranch },
  { name: "AI Career Mentor", path: "/agent", icon: Bot },
  { name: "My Profile", path: "/profile", icon: User },
];

const SECONDARY_ITEMS = [
  { name: "Career Preferences", path: "/feedback", icon: SlidersHorizontal },
  { name: "Admin Console", path: "/admin", icon: Settings },
];

const PAGE_TITLES = {
  "/": { title: "Dashboard", sub: "Your AI-powered career command center" },
  "/skills": { title: "Gamified Skill Tree", sub: "Track mastery & unlock technical branches" },
  "/skill-gap": { title: "Skill Gap Analysis", sub: "Compare skills with target roles & Graph Learning" },
  "/careers": { title: "Career Universe", sub: "Explore skill-matched CS & IT career trajectories" },
  "/graph": { title: "Career Knowledge Graph", sub: "Interactive SkillBridge graph & ML evaluation" },
  "/roadmap": { title: "Learning Roadmap", sub: "Mission-based milestone progression" },
  "/projects": { title: "Project Arena", sub: "Applied CS/IT builds & portfolio showcase" },
  "/opportunities": { title: "Opportunity Discovery Hub", sub: "Internships, full-time & remote tech roles" },
  "/missions": { title: "Daily Quests & Challenges", sub: "Earn XP & keep your learning streak alive" },
  "/achievements": { title: "Achievements & Levels", sub: "Badges, career rank, and XP history" },
  "/leaderboard": { title: "Community Leaderboard", sub: "Opt-in peer learning momentum" },
  "/what-if": { title: "What-If Career Simulator", sub: "Simulate future skills & estimated readiness" },
  "/agent": { title: "AI Career Mentor", sub: "Conversational guidance & autonomous career tools" },
  "/profile": { title: "My Profile", sub: "Academic profile, skills, badges & preferences" },
  "/notifications": { title: "Notifications", sub: "Reminders and milestone updates" },
  "/feedback": { title: "Career Preferences", sub: "Train the LinUCB recommendation policy" },
  "/admin": { title: "Admin Console", sub: "Manage catalog roles and opportunities" },
};

export default function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isDark, toggleTheme } = useTheme();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpenPath, setMobileOpenPath] = useState(null);
  const [userName, setUserName] = useState("Student");
  const [gamification, setGamification] = useState(null);
  const [pendingMissions, setPendingMissions] = useState(0);

  const mobileOpen = mobileOpenPath === location.pathname;
  const setMobileOpen = (open) =>
    setMobileOpenPath(open ? location.pathname : null);

  useEffect(() => {
    let active = true;

    async function loadHeaderContext() {
      try {
        const savedUser = JSON.parse(localStorage.getItem("currentUser") || "null");
        const savedName =
          savedUser?.profile?.name ||
          savedUser?.name ||
          savedUser?.full_name ||
          savedUser?.username;
        if (savedName && active) {
          setUserName(savedName);
        }
      } catch {
        // Ignore parse failures
      }

      const [dashRes, missionsRes] = await Promise.allSettled([
        api.get("/dashboard"),
        api.get("/api/gamification/missions"),
      ]);

      if (!active) return;

      if (dashRes.status === "fulfilled") {
        const d = dashRes.value.data;
        const student = d?.student || {};
        const profile = student.profile || {};
        const name =
          profile.full_name ||
          profile.name ||
          student.full_name ||
          student.name ||
          student.username;
        if (name) setUserName(name);
        if (d?.gamification) setGamification(d.gamification);
      }

      if (missionsRes.status === "fulfilled") {
        const list = missionsRes.value.data?.missions || [];
        setPendingMissions(list.filter((m) => !m.completed).length);
      }
    }

    loadHeaderContext();
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const firstLetter = userName.trim().charAt(0).toUpperCase() || "S";
  const pageMeta = PAGE_TITLES[location.pathname] || {
    title: "CareerPath AI",
    sub: "Build your future, one skill at a time",
  };

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("accessToken");
    localStorage.removeItem("currentUser");
    navigate("/login", { replace: true });
  }

  return (
    <div className="cp-shell">
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(2, 6, 23, 0.55)",
            zIndex: 35,
          }}
        />
      )}

      <aside
        className={`cp-sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}
        aria-label="Primary sidebar navigation"
      >
        <div className="cp-sidebar-top">
          <div className="cp-brand-wrap">
            <div className="cp-brand-logo">CP</div>
            {!collapsed && (
              <div>
                <span className="cp-brand-title">CareerPath AI</span>
                <span className="cp-brand-sub">CS &amp; IT Career Studio</span>
              </div>
            )}
          </div>

          <button
            type="button"
            className="cp-collapse-btn"
            onClick={() =>
              mobileOpen ? setMobileOpen(false) : setCollapsed((prev) => !prev)
            }
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {mobileOpen ? (
              <X size={16} />
            ) : collapsed ? (
              <ChevronRight size={16} />
            ) : (
              <ChevronLeft size={16} />
            )}
          </button>
        </div>

        <nav className="cp-sidebar-nav">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/"}
                title={collapsed ? item.name : undefined}
                className={({ isActive }) =>
                  isActive ? "cp-nav-item active" : "cp-nav-item"
                }
              >
                <Icon size={17} style={{ flexShrink: 0 }} />
                {!collapsed && <span>{item.name}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="cp-sidebar-footer">
          {SECONDARY_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                title={collapsed ? item.name : undefined}
                className={({ isActive }) =>
                  isActive ? "cp-nav-item active" : "cp-nav-item"
                }
              >
                <Icon size={16} style={{ flexShrink: 0 }} />
                {!collapsed && <span>{item.name}</span>}
              </NavLink>
            );
          })}
        </div>
      </aside>

      <div className="cp-main">
        <header className="cp-topbar">
          <div className="cp-topbar-left">
            <button
              type="button"
              className="cp-mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <div>
              <h1 className="cp-page-heading">{pageMeta.title}</h1>
              <p className="cp-page-subheading">{pageMeta.sub}</p>
            </div>
          </div>

          <div className="cp-topbar-right">
            {gamification && (
              <Link to="/achievements" className="cp-xp-pill" title="View Levels & Achievements">
                <Sparkles size={14} color="var(--cp-purple)" />
                <span>L{gamification.level} {gamification.title}</span>
                <span style={{ color: "var(--cp-cyan)" }}>{gamification.total_xp} XP</span>
              </Link>
            )}

            <button
              type="button"
              className="cp-icon-btn"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Light Mode" : "Dark Mode"}
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <NotificationPanel />

            <Link to="/profile" className="cp-avatar-chip" title={userName}>
              <span className="cp-avatar-circle">{firstLetter}</span>
              <span style={{ maxWidth: "110px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {userName}
              </span>
            </Link>

            <button
              type="button"
              className="cp-logout-btn"
              onClick={handleLogout}
            >
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main className="cp-content">
          <Outlet />
        </main>
      </div>

      <AICompanion studentName={userName} pendingTasksCount={pendingMissions} />
    </div>
  );
}
