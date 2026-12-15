from __future__ import annotations

import re
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from career_engine import rank_careers
from models import (
    Career,
    GamificationProfile,
    MissionProgress,
    OpportunityBookmark,
    Project,
    ProjectProgress,
    RoadmapProgress,
    RoadmapStep,
    SkillMilestoneProgress,
    StudentProfile,
    StudentSkill,
    User,
    UserAchievement,
    XPTransaction,
)

# Configurable XP rewards
XP_REWARDS = {
    "mission_daily": 30,
    "mission_weekly": 50,
    "coding_challenge": 50,
    "roadmap_milestone": 50,
    "project_milestone": 100,
    "skill_milestone": 25,
    "streak_bonus": 15,
}

# 8-tier progression ladder
LEVEL_DEFINITIONS = [
    {"level": 1, "title": "Explorer", "min_xp": 0},
    {"level": 2, "title": "Beginner", "min_xp": 100},
    {"level": 3, "title": "Learner", "min_xp": 250},
    {"level": 4, "title": "Developer", "min_xp": 500},
    {"level": 5, "title": "Skill Builder", "min_xp": 850},
    {"level": 6, "title": "Advanced Learner", "min_xp": 1300},
    {"level": 7, "title": "Career Ready", "min_xp": 1850},
    {"level": 8, "title": "Career Champion", "min_xp": 2500},
]

ACHIEVEMENT_CATALOG = [
    {
        "key": "first_steps",
        "title": "First Steps",
        "description": "Complete your first roadmap milestone or skill-tree milestone.",
        "icon": "footprints",
        "xp_reward": 20,
    },
    {
        "key": "coding_explorer",
        "title": "Coding Explorer",
        "description": "Complete a coding challenge mission or technical skill branch.",
        "icon": "code",
        "xp_reward": 25,
    },
    {
        "key": "skill_master",
        "title": "Skill Master",
        "description": "Add and track at least 5 technical skills in your skill inventory.",
        "icon": "sparkles",
        "xp_reward": 40,
    },
    {
        "key": "roadmap_finisher",
        "title": "Roadmap Finisher",
        "description": "Complete at least 5 roadmap milestones or finish an entire career track.",
        "icon": "flag",
        "xp_reward": 75,
    },
    {
        "key": "project_builder",
        "title": "Project Builder",
        "description": "Complete a hands-on project in Project Arena or log a portfolio project.",
        "icon": "hammer",
        "xp_reward": 50,
    },
    {
        "key": "consistency_champion",
        "title": "Consistency Champion",
        "description": "Maintain an active learning streak of 3 or more consecutive days.",
        "icon": "flame",
        "xp_reward": 60,
    },
]

SKILL_TREE_BLUEPRINT = [
    {
        "id": "branch-fundamentals",
        "title": "Programming Fundamentals",
        "category": "Core CS",
        "description": "Core logic, problem solving, and foundational programming syntax.",
        "prerequisites": [],
        "children": [
            {
                "id": "track-java",
                "title": "Java Basics",
                "skill_name": "Java",
                "prerequisites": ["Programming Fundamentals"],
                "milestones": [
                    {"key": "java-basics", "title": "Java Syntax & Control Flow", "skill_name": "Java"},
                    {"key": "java-oop", "title": "OOP & Design Principles", "skill_name": "OOP"},
                    {"key": "java-collections", "title": "Collections & Generics", "skill_name": "Java"},
                    {"key": "java-advanced", "title": "Streams, Concurrency & Spring Boot", "skill_name": "REST APIs"},
                ],
            },
            {
                "id": "track-python",
                "title": "Python Basics",
                "skill_name": "Python",
                "prerequisites": ["Programming Fundamentals"],
                "milestones": [
                    {"key": "python-basics", "title": "Python Core & Functions", "skill_name": "Python"},
                    {"key": "python-dsa", "title": "Data Structures & Algorithms", "skill_name": "Data Structures"},
                    {"key": "python-libs", "title": "NumPy, Pandas & API Scripting", "skill_name": "Pandas"},
                    {"key": "python-ml", "title": "Machine Learning Foundations", "skill_name": "Machine Learning"},
                ],
            },
            {
                "id": "track-web",
                "title": "Web & Full Stack",
                "skill_name": "JavaScript",
                "prerequisites": ["Programming Fundamentals"],
                "milestones": [
                    {"key": "web-html-css", "title": "Semantic HTML & Responsive CSS", "skill_name": "HTML"},
                    {"key": "web-js", "title": "Modern JavaScript (ES6+)", "skill_name": "JavaScript"},
                    {"key": "web-react", "title": "React Components & Hooks", "skill_name": "React"},
                    {"key": "web-backend", "title": "Node.js, FastAPI & SQL Databases", "skill_name": "SQL"},
                ],
            },
            {
                "id": "track-cloud-cs",
                "title": "Systems, Cloud & Security",
                "skill_name": "Git",
                "prerequisites": ["Programming Fundamentals"],
                "milestones": [
                    {"key": "cs-git", "title": "Git Workflows & Linux CLI", "skill_name": "Git"},
                    {"key": "cs-sql", "title": "Relational Databases & SQL", "skill_name": "SQL"},
                    {"key": "cs-docker", "title": "Docker & Cloud Deployment", "skill_name": "Docker"},
                    {"key": "cs-sec", "title": "API Security & Auth Basics", "skill_name": "Cybersecurity"},
                ],
            },
        ],
    }
]

PROJECT_ARENA_CATALOG = [
    {
        "slug": "cli-dsa-visualizer",
        "title": "DSA & Algorithm Complexity Explorer",
        "category": "Beginner",
        "roles": ["software", "backend", "ai", "data", "full stack"],
        "description": "Build an interactive problem tracker and sorting/graph traversal visualizer with Big-O explanations.",
        "technologies": ["Python", "JavaScript", "Data Structures"],
        "skills_gained": ["Data Structures", "Algorithms", "Python"],
        "estimated_effort": "6-8 hours",
        "learning_outcomes": [
            "Implement BFS, DFS, and binary search cleanly",
            "Analyze time and space complexity across inputs",
        ],
    },
    {
        "slug": "responsive-dev-portfolio",
        "title": "Developer Portfolio & GitHub Showcase",
        "category": "Beginner",
        "roles": ["frontend", "full stack", "software"],
        "description": "Create a fast, accessible student portfolio with project filtering, dark/light themes, and live GitHub repo stats.",
        "technologies": ["HTML", "CSS", "JavaScript", "React"],
        "skills_gained": ["HTML", "CSS", "React", "Responsive Design"],
        "estimated_effort": "8-10 hours",
        "learning_outcomes": [
            "Structure reusable React components and semantic layouts",
            "Integrate external REST APIs with loading and error states",
        ],
    },
    {
        "slug": "student-expense-sql-dashboard",
        "title": "Student Budget & Analytics Dashboard",
        "category": "Beginner",
        "roles": ["data", "backend", "full stack"],
        "description": "Design a normalized SQLite/PostgreSQL schema and visualize monthly spending patterns with SQL aggregations.",
        "technologies": ["Python", "SQL", "FastAPI", "Recharts"],
        "skills_gained": ["SQL", "Python", "Data Analysis"],
        "estimated_effort": "8-12 hours",
        "learning_outcomes": [
            "Write GROUP BY, JOIN, and window-style analytical queries",
            "Expose clean JSON endpoints for chart visualizations",
        ],
    },
    {
        "slug": "smart-resume-skill-extractor",
        "title": "NLP Resume & Job Skill Matcher",
        "category": "Intermediate",
        "roles": ["ai", "machine learning", "data", "backend"],
        "description": "Parse technical resumes, extract CS/IT skills using NLP/embeddings, and rank compatibility against job descriptions.",
        "technologies": ["Python", "Scikit-Learn", "FastAPI", "React"],
        "skills_gained": ["Python", "Machine Learning", "NLP", "REST APIs"],
        "estimated_effort": "15-20 hours",
        "learning_outcomes": [
            "Build TF-IDF and cosine-similarity ranking pipelines",
            "Deploy an ML inference endpoint with Pydantic validation",
        ],
    },
    {
        "slug": "realtime-collab-kanban",
        "title": "Full Stack Team Sprint Board",
        "category": "Intermediate",
        "roles": ["frontend", "backend", "full stack", "software"],
        "description": "Build a multi-user task board with JWT authentication, role-based access, and instant status filtering.",
        "technologies": ["React", "FastAPI", "SQLAlchemy", "JWT"],
        "skills_gained": ["React", "REST APIs", "SQL", "Authentication"],
        "estimated_effort": "16-22 hours",
        "learning_outcomes": [
            "Implement secure JWT auth flows and protected routes",
            "Design relational CRUD APIs with proper error handling",
        ],
    },
    {
        "slug": "cloud-ci-microservice",
        "title": "Containerized URL Shortener & Telemetry API",
        "category": "Intermediate",
        "roles": ["cloud", "backend", "cybersecurity", "software"],
        "description": "Ship a Dockerized microservice with rate limiting, click analytics, and automated GitHub Actions CI checks.",
        "technologies": ["Python", "FastAPI", "Docker", "Git"],
        "skills_gained": ["Docker", "Cloud", "REST APIs", "CI/CD"],
        "estimated_effort": "14-18 hours",
        "learning_outcomes": [
            "Write multi-stage Dockerfiles and healthcheck endpoints",
            "Add request rate limiting and automated pytest suites",
        ],
    },
    {
        "slug": "kg-recommendation-engine",
        "title": "Graph-Learning Career & Course Recommender",
        "category": "Advanced",
        "roles": ["ai", "machine learning", "data"],
        "description": "Train Node2Vec and GraphSAGE link-prediction models over an educational knowledge graph with 5-seed evaluation.",
        "technologies": ["Python", "NetworkX", "PyTorch Geometric", "Node2Vec"],
        "skills_gained": ["Deep Learning", "Graph Neural Networks", "Python", "Machine Learning"],
        "estimated_effort": "25-35 hours",
        "learning_outcomes": [
            "Construct leak-free train/val/test graph edge splits",
            "Benchmark AUC-ROC, Average Precision, and Hits@10",
        ],
    },
    {
        "slug": "zero-trust-api-gateway",
        "title": "API Security Scanner & Auth Gateway",
        "category": "Advanced",
        "roles": ["cybersecurity", "cloud", "backend"],
        "description": "Build a security audit proxy that detects weak JWT configurations, SQLi patterns, and missing security headers.",
        "technologies": ["Python", "FastAPI", "Docker", "OAuth2"],
        "skills_gained": ["Cybersecurity", "API Security", "Docker", "Python"],
        "estimated_effort": "22-30 hours",
        "learning_outcomes": [
            "Audit OWASP API Top 10 vulnerabilities programmatically",
            "Enforce Argon2 hashing, strict CORS, and token validation",
        ],
    },
]

DEMO_LEADERBOARD_COHORT = [
    {"display_name": "Aarav S. (Sample Cohort)", "total_xp": 1420, "weekly_xp": 260, "completed_challenges": 14, "is_sample": True},
    {"display_name": "Diya M. (Sample Cohort)", "total_xp": 980, "weekly_xp": 210, "completed_challenges": 10, "is_sample": True},
    {"display_name": "Rohan K. (Sample Cohort)", "total_xp": 640, "weekly_xp": 150, "completed_challenges": 7, "is_sample": True},
]


def compute_level_info(total_xp: int) -> dict[str, Any]:
    xp = max(0, int(total_xp or 0))
    current = LEVEL_DEFINITIONS[0]
    next_level = LEVEL_DEFINITIONS[1] if len(LEVEL_DEFINITIONS) > 1 else None

    for idx, item in enumerate(LEVEL_DEFINITIONS):
        if xp >= item["min_xp"]:
            current = item
            next_level = (
                LEVEL_DEFINITIONS[idx + 1]
                if idx + 1 < len(LEVEL_DEFINITIONS)
                else None
            )

    if next_level is None:
        return {
            "level": current["level"],
            "title": current["title"],
            "total_xp": xp,
            "current_level_min_xp": current["min_xp"],
            "next_level": None,
            "next_level_title": None,
            "next_level_xp": current["min_xp"],
            "xp_to_next_level": 0,
            "progress_percentage": 100,
        }

    span = max(1, next_level["min_xp"] - current["min_xp"])
    earned_in_level = max(0, xp - current["min_xp"])
    pct = min(100, round((earned_in_level / span) * 100))

    return {
        "level": current["level"],
        "title": current["title"],
        "total_xp": xp,
        "current_level_min_xp": current["min_xp"],
        "next_level": next_level["level"],
        "next_level_title": next_level["title"],
        "next_level_xp": next_level["min_xp"],
        "xp_to_next_level": max(0, next_level["min_xp"] - xp),
        "progress_percentage": pct,
    }


def get_or_create_gamification_profile(db: Session, user_id: int) -> GamificationProfile:
    profile = (
        db.query(GamificationProfile)
        .filter(GamificationProfile.user_id == user_id)
        .first()
    )
    if profile is None:
        profile = GamificationProfile(user_id=user_id, total_xp=0, current_streak=0, longest_streak=0)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def _update_streak_on_activity(db: Session, g_profile: GamificationProfile, user_id: int) -> int:
    today_str = date.today().isoformat()
    yesterday_str = (date.today() - timedelta(days=1)).isoformat()

    if g_profile.last_active_date == today_str:
        return 0

    if g_profile.last_active_date == yesterday_str:
        g_profile.current_streak += 1
    else:
        g_profile.current_streak = 1

    if g_profile.current_streak > g_profile.longest_streak:
        g_profile.longest_streak = g_profile.current_streak
    g_profile.last_active_date = today_str

    # Award daily streak bonus if streak >= 2
    bonus = 0
    if g_profile.current_streak >= 2:
        streak_key = f"streak:{today_str}"
        existing = (
            db.query(XPTransaction)
            .filter(XPTransaction.user_id == user_id, XPTransaction.action_key == streak_key)
            .first()
        )
        if existing is None:
            bonus = XP_REWARDS["streak_bonus"]
            tx = XPTransaction(
                user_id=user_id,
                action_key=streak_key,
                action_type="streak_bonus",
                xp_amount=bonus,
                description=f"{g_profile.current_streak}-day learning streak bonus",
            )
            db.add(tx)
            g_profile.total_xp += bonus
    return bonus


def award_xp_once(
    db: Session,
    user_id: int,
    action_key: str,
    action_type: str,
    xp_amount: int,
    description: str,
    count_for_streak: bool = True,
) -> dict[str, Any]:
    """Award XP atomically once per (user_id, action_key). Never awards duplicate XP."""
    g_profile = get_or_create_gamification_profile(db, user_id)
    existing = (
        db.query(XPTransaction)
        .filter(XPTransaction.user_id == user_id, XPTransaction.action_key == action_key)
        .first()
    )
    if existing is not None:
        return {
            "awarded": False,
            "xp_awarded": 0,
            "streak_bonus": 0,
            "total_xp": g_profile.total_xp,
        }

    tx = XPTransaction(
        user_id=user_id,
        action_key=action_key,
        action_type=action_type,
        xp_amount=xp_amount,
        description=description[:255],
    )
    db.add(tx)
    g_profile.total_xp += xp_amount
    streak_bonus = _update_streak_on_activity(db, g_profile, user_id) if count_for_streak else 0

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        g_profile = get_or_create_gamification_profile(db, user_id)
        return {
            "awarded": False,
            "xp_awarded": 0,
            "streak_bonus": 0,
            "total_xp": g_profile.total_xp,
        }

    newly_unlocked = evaluate_and_unlock_achievements(db, user_id)
    db.refresh(g_profile)
    return {
        "awarded": True,
        "xp_awarded": xp_amount,
        "streak_bonus": streak_bonus,
        "total_xp": g_profile.total_xp,
        "newly_unlocked_achievements": newly_unlocked,
    }


def evaluate_and_unlock_achievements(db: Session, user_id: int) -> list[dict[str, Any]]:
    g_profile = get_or_create_gamification_profile(db, user_id)
    existing_keys = {
        row.achievement_key
        for row in db.query(UserAchievement).filter(UserAchievement.user_id == user_id).all()
    }

    skills_count = db.query(StudentSkill).filter(StudentSkill.user_id == user_id).count()
    roadmap_done_count = (
        db.query(RoadmapProgress)
        .filter(RoadmapProgress.user_id == user_id, RoadmapProgress.completed.is_(True))
        .count()
    )
    skill_milestone_count = (
        db.query(SkillMilestoneProgress)
        .filter(SkillMilestoneProgress.user_id == user_id, SkillMilestoneProgress.completed.is_(True))
        .count()
    )
    coding_missions_done = (
        db.query(MissionProgress)
        .filter(
            MissionProgress.user_id == user_id,
            MissionProgress.completed.is_(True),
            MissionProgress.category == "coding",
        )
        .count()
    )
    arena_projects_done = (
        db.query(ProjectProgress)
        .filter(ProjectProgress.user_id == user_id, ProjectProgress.status == "completed")
        .count()
    )
    portfolio_projects = db.query(Project).filter(Project.user_id == user_id).count()

    criteria = {
        "first_steps": (roadmap_done_count + skill_milestone_count) >= 1,
        "coding_explorer": coding_missions_done >= 1 or skill_milestone_count >= 2,
        "skill_master": skills_count >= 5,
        "roadmap_finisher": roadmap_done_count >= 5,
        "project_builder": (arena_projects_done + portfolio_projects) >= 1,
        "consistency_champion": g_profile.current_streak >= 3 or g_profile.longest_streak >= 3,
    }

    newly_unlocked: list[dict[str, Any]] = []
    for item in ACHIEVEMENT_CATALOG:
        key = item["key"]
        if key in existing_keys or not criteria.get(key, False):
            continue

        ach = UserAchievement(
            user_id=user_id,
            achievement_key=key,
            title=item["title"],
            description=item["description"],
            icon=item["icon"],
            xp_reward=item["xp_reward"],
        )
        db.add(ach)
        tx_key = f"achievement:{key}"
        existing_tx = (
            db.query(XPTransaction)
            .filter(XPTransaction.user_id == user_id, XPTransaction.action_key == tx_key)
            .first()
        )
        if existing_tx is None and item["xp_reward"] > 0:
            db.add(
                XPTransaction(
                    user_id=user_id,
                    action_key=tx_key,
                    action_type="achievement",
                    xp_amount=item["xp_reward"],
                    description=f"Unlocked achievement: {item['title']}",
                )
            )
            g_profile.total_xp += item["xp_reward"]

        newly_unlocked.append(
            {
                "key": key,
                "title": item["title"],
                "description": item["description"],
                "icon": item["icon"],
                "xp_reward": item["xp_reward"],
            }
        )

    if newly_unlocked:
        db.commit()
    return newly_unlocked


def get_weekly_activity(db: Session, user_id: int) -> list[dict[str, Any]]:
    today = date.today()
    start_dt = datetime.combine(today - timedelta(days=6), datetime.min.time())
    txs = (
        db.query(XPTransaction)
        .filter(XPTransaction.user_id == user_id, XPTransaction.created_at >= start_dt)
        .all()
    )

    by_day: dict[str, dict[str, int]] = {}
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        by_day[d.isoformat()] = {"xp": 0, "actions": 0}

    for tx in txs:
        day_key = tx.created_at.date().isoformat()
        if day_key in by_day:
            by_day[day_key]["xp"] += int(tx.xp_amount or 0)
            by_day[day_key]["actions"] += 1

    result = []
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        key = d.isoformat()
        result.append(
            {
                "date": key,
                "day": d.strftime("%a"),
                "xp": by_day[key]["xp"],
                "actions": by_day[key]["actions"],
            }
        )
    return result


def get_gamification_overview(db: Session, user: User) -> dict[str, Any]:
    g_profile = get_or_create_gamification_profile(db, user.id)
    evaluate_and_unlock_achievements(db, user.id)
    db.refresh(g_profile)

    level_info = compute_level_info(g_profile.total_xp)
    unlocked = (
        db.query(UserAchievement)
        .filter(UserAchievement.user_id == user.id)
        .order_by(UserAchievement.unlocked_at.desc())
        .all()
    )
    unlocked_map = {a.achievement_key: a for a in unlocked}

    achievements = []
    for item in ACHIEVEMENT_CATALOG:
        rec = unlocked_map.get(item["key"])
        achievements.append(
            {
                "key": item["key"],
                "title": item["title"],
                "description": item["description"],
                "icon": item["icon"],
                "xp_reward": item["xp_reward"],
                "unlocked": rec is not None,
                "unlocked_at": rec.unlocked_at.isoformat() if rec and rec.unlocked_at else None,
            }
        )

    recent_xp = (
        db.query(XPTransaction)
        .filter(XPTransaction.user_id == user.id)
        .order_by(XPTransaction.created_at.desc())
        .limit(12)
        .all()
    )

    return {
        **level_info,
        "current_streak": g_profile.current_streak,
        "longest_streak": g_profile.longest_streak,
        "last_active_date": g_profile.last_active_date,
        "leaderboard_opt_in": g_profile.leaderboard_opt_in,
        "display_alias": g_profile.display_alias or "",
        "xp_config": XP_REWARDS,
        "levels": LEVEL_DEFINITIONS,
        "achievements_unlocked_count": len(unlocked),
        "achievements_total_count": len(ACHIEVEMENT_CATALOG),
        "achievements": achievements,
        "weekly_activity": get_weekly_activity(db, user.id),
        "recent_xp": [
            {
                "id": tx.id,
                "action_type": tx.action_type,
                "xp_amount": tx.xp_amount,
                "description": tx.description,
                "created_at": tx.created_at.isoformat() if tx.created_at else None,
            }
            for tx in recent_xp
        ],
    }


def _current_periods() -> tuple[str, str]:
    today = date.today()
    iso_year, iso_week, _ = today.isocalendar()
    return today.isoformat(), f"{iso_year}-W{iso_week:02d}"


def build_personalized_missions(db: Session, user: User) -> dict[str, Any]:
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    skills = db.query(StudentSkill).filter(StudentSkill.user_id == user.id).all()
    skill_names = {s.name.strip().lower() for s in skills}
    target_role = (profile.target_role if profile and profile.target_role else "Software Developer").strip()

    # Determine missing skills for top/target career from DB
    careers = db.query(Career).all()
    career_data = []
    for c in careers:
        req = {item.skill_name: item.importance for item in c.required_skills}
        career_data.append({"id": c.id, "career_id": c.id, "title": c.title, "description": c.description or "", "required_skills": req})
    recs = rank_careers({s.name.strip().lower(): s.proficiency for s in skills}, career_data)
    top_rec = next(
        (r for r in recs if target_role.lower() in (r.get("career") or r.get("title") or "").lower()),
        recs[0] if recs else None,
    )
    missing_skills = list(top_rec.get("missing_skills", [])) if top_rec else []
    focus_skill = missing_skills[0] if missing_skills else ("Data Structures" if "data structures" not in skill_names else "System Design")

    completed_steps_count = (
        db.query(RoadmapProgress)
        .filter(RoadmapProgress.user_id == user.id, RoadmapProgress.completed.is_(True))
        .count()
    )
    bookmarks_count = (
        db.query(OpportunityBookmark)
        .filter(OpportunityBookmark.user_id == user.id)
        .count()
    )

    daily_period, weekly_period = _current_periods()
    today_end = f"{daily_period} 23:59"
    week_end = (date.today() + timedelta(days=(6 - date.today().weekday()))).isoformat()

    mission_defs = [
        {
            "mission_key": "daily-dsa-practice",
            "title": "Solve 2 DSA Problems",
            "description": "Practice arrays, trees, or dynamic programming problems to sharpen coding interview speed.",
            "category": "coding",
            "difficulty": "Medium",
            "xp_reward": XP_REWARDS["coding_challenge"],
            "period_key": daily_period,
            "due_date": today_end,
            "target": 2,
            "auto_progress": 0,
            "action_route": "/skills",
        },
        {
            "mission_key": f"daily-focus-skill-{re.sub(r'[^a-z0-9]+', '-', focus_skill.lower())}",
            "title": f"Study Core Concept in {focus_skill}",
            "description": f"Bridge your {target_role} skill gap by reviewing documentation and practicing {focus_skill}.",
            "category": "daily",
            "difficulty": "Easy",
            "xp_reward": XP_REWARDS["mission_daily"],
            "period_key": daily_period,
            "due_date": today_end,
            "target": 1,
            "auto_progress": 1 if focus_skill.lower() in skill_names else 0,
            "action_route": "/skill-gap",
        },
        {
            "mission_key": "daily-roadmap-step",
            "title": f"Advance Your {target_role} Roadmap",
            "description": "Complete or review a milestone task in your personalized learning roadmap.",
            "category": "roadmap",
            "difficulty": "Medium",
            "xp_reward": XP_REWARDS["mission_daily"],
            "period_key": daily_period,
            "due_date": today_end,
            "target": 1,
            "auto_progress": 1 if completed_steps_count > 0 else 0,
            "action_route": "/roadmap",
        },
        {
            "mission_key": "daily-opportunity-explore",
            "title": "Explore & Bookmark 1 Matching Opportunity",
            "description": f"Browse verified internships and jobs aligned with {target_role} and save a target opening.",
            "category": "career",
            "difficulty": "Easy",
            "xp_reward": XP_REWARDS["mission_daily"],
            "period_key": daily_period,
            "due_date": today_end,
            "target": 1,
            "auto_progress": 1 if bookmarks_count > 0 else 0,
            "action_route": "/opportunities",
        },
        {
            "mission_key": "weekly-skill-sprint",
            "title": "Weekly Skill Builder Challenge",
            "description": f"Add or level up at least 3 skills and validate your readiness for {target_role}.",
            "category": "weekly",
            "difficulty": "Hard",
            "xp_reward": XP_REWARDS["mission_weekly"],
            "period_key": weekly_period,
            "due_date": week_end,
            "target": 3,
            "auto_progress": min(3, len(skills)),
            "action_route": "/skills",
        },
        {
            "mission_key": "weekly-project-build",
            "title": "Weekly Project Arena Milestone",
            "description": "Start or finish an applied portfolio project in Project Arena to prove practical mastery.",
            "category": "weekly",
            "difficulty": "Hard",
            "xp_reward": XP_REWARDS["mission_weekly"],
            "period_key": weekly_period,
            "due_date": week_end,
            "target": 1,
            "auto_progress": 0,
            "action_route": "/projects",
        },
    ]

    saved_rows = (
        db.query(MissionProgress)
        .filter(
            MissionProgress.user_id == user.id,
            MissionProgress.period_key.in_([daily_period, weekly_period]),
        )
        .all()
    )
    saved_map = {(r.mission_key, r.period_key): r for r in saved_rows}

    missions = []
    for m in mission_defs:
        rec = saved_map.get((m["mission_key"], m["period_key"]))
        completed = bool(rec and rec.completed)
        progress_val = m["target"] if completed else m["auto_progress"]
        progress_pct = min(100, round((progress_val / max(1, m["target"])) * 100))
        missions.append(
            {
                **m,
                "completed": completed,
                "completed_at": rec.completed_at.isoformat() if rec and rec.completed_at else None,
                "progress_current": progress_val,
                "progress_percentage": progress_pct,
            }
        )

    return {
        "target_role": target_role,
        "daily_period": daily_period,
        "weekly_period": weekly_period,
        "missions": missions,
    }


def complete_mission(db: Session, user: User, mission_key: str) -> dict[str, Any]:
    bundle = build_personalized_missions(db, user)
    target_mission = next(
        (m for m in bundle["missions"] if m["mission_key"] == mission_key), None
    )
    if target_mission is None:
        raise ValueError("Mission not found for current period")

    rec = (
        db.query(MissionProgress)
        .filter(
            MissionProgress.user_id == user.id,
            MissionProgress.mission_key == mission_key,
            MissionProgress.period_key == target_mission["period_key"],
        )
        .first()
    )
    if rec is None:
        rec = MissionProgress(
            user_id=user.id,
            mission_key=mission_key,
            title=target_mission["title"],
            category=target_mission["category"],
            difficulty=target_mission["difficulty"],
            xp_reward=target_mission["xp_reward"],
            period_key=target_mission["period_key"],
            completed=True,
            completed_at=datetime.utcnow(),
        )
        db.add(rec)
        db.commit()
    elif not rec.completed:
        rec.completed = True
        rec.completed_at = datetime.utcnow()
        db.commit()

    action_key = f"mission:{mission_key}:{target_mission['period_key']}"
    reward_res = award_xp_once(
        db=db,
        user_id=user.id,
        action_key=action_key,
        action_type=f"mission_{target_mission['category']}",
        xp_amount=int(target_mission["xp_reward"]),
        description=f"Completed mission: {target_mission['title']}",
    )
    return {
        "mission_key": mission_key,
        "completed": True,
        **reward_res,
    }


def get_skill_tree_data(db: Session, user: User) -> dict[str, Any]:
    skills = db.query(StudentSkill).filter(StudentSkill.user_id == user.id).all()
    skill_map = {s.name.strip().lower(): s for s in skills}

    milestones_rows = (
        db.query(SkillMilestoneProgress)
        .filter(SkillMilestoneProgress.user_id == user.id)
        .all()
    )
    milestone_map = {m.milestone_key: bool(m.completed) for m in milestones_rows}

    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    target_role = (profile.target_role if profile and profile.target_role else "").strip()

    recommended_skills: set[str] = set()
    if target_role:
        careers = db.query(Career).all()
        for c in careers:
            if target_role.lower() in c.title.lower():
                for req in c.required_skills:
                    recommended_skills.add(req.skill_name.strip().lower())

    branches = []
    total_nodes = 0
    completed_nodes = 0

    for root in SKILL_TREE_BLUEPRINT:
        root_children = []
        for track in root["children"]:
            track_milestones = []
            prev_completed = True
            done_in_track = 0

            for idx, m in enumerate(track["milestones"]):
                total_nodes += 1
                is_milestone_done = milestone_map.get(m["key"], False)
                has_skill = m["skill_name"].lower() in skill_map
                prof = skill_map[m["skill_name"].lower()].proficiency if has_skill else 0

                if is_milestone_done:
                    status = "completed"
                    done_in_track += 1
                    completed_nodes += 1
                elif idx == 0 or prev_completed or has_skill:
                    status = "learning" if has_skill else (
                        "recommended" if m["skill_name"].lower() in recommended_skills else "unlocked"
                    )
                else:
                    status = "locked"

                track_milestones.append(
                    {
                        "key": m["key"],
                        "title": m["title"],
                        "skill_name": m["skill_name"],
                        "completed": is_milestone_done,
                        "status": status,
                        "proficiency": prof,
                        "recommended": m["skill_name"].lower() in recommended_skills,
                        "prerequisite": (
                            track["milestones"][idx - 1]["title"]
                            if idx > 0
                            else track["prerequisites"][0]
                        ),
                    }
                )
                prev_completed = is_milestone_done

            pct = round((done_in_track / max(1, len(track["milestones"]))) * 100)
            root_children.append(
                {
                    "id": track["id"],
                    "title": track["title"],
                    "skill_name": track["skill_name"],
                    "prerequisites": track["prerequisites"],
                    "progress_percentage": pct,
                    "completed_count": done_in_track,
                    "total_count": len(track["milestones"]),
                    "milestones": track_milestones,
                }
            )

        branches.append(
            {
                "id": root["id"],
                "title": root["title"],
                "category": root["category"],
                "description": root["description"],
                "children": root_children,
            }
        )

    return {
        "target_role": target_role or "General CS / IT",
        "overall_progress": round((completed_nodes / max(1, total_nodes)) * 100),
        "completed_milestones": completed_nodes,
        "total_milestones": total_nodes,
        "branches": branches,
    }


def toggle_skill_tree_milestone(
    db: Session, user: User, milestone_key: str, completed: bool
) -> dict[str, Any]:
    target_meta = None
    for root in SKILL_TREE_BLUEPRINT:
        for track in root["children"]:
            for m in track["milestones"]:
                if m["key"] == milestone_key:
                    target_meta = m
                    break

    if target_meta is None:
        raise ValueError("Skill tree milestone not found")

    rec = (
        db.query(SkillMilestoneProgress)
        .filter(
            SkillMilestoneProgress.user_id == user.id,
            SkillMilestoneProgress.milestone_key == milestone_key,
        )
        .first()
    )
    if rec is None:
        rec = SkillMilestoneProgress(
            user_id=user.id,
            milestone_key=milestone_key,
            skill_name=target_meta["skill_name"],
            completed=completed,
            completed_at=datetime.utcnow() if completed else None,
        )
        db.add(rec)
    else:
        rec.completed = completed
        rec.completed_at = datetime.utcnow() if completed else None
    db.commit()

    reward_res: dict[str, Any] = {"awarded": False, "xp_awarded": 0}
    if completed:
        reward_res = award_xp_once(
            db=db,
            user_id=user.id,
            action_key=f"skill_milestone:{milestone_key}",
            action_type="skill_milestone",
            xp_amount=XP_REWARDS["skill_milestone"],
            description=f"Mastered skill milestone: {target_meta['title']}",
        )

    return {
        "milestone_key": milestone_key,
        "completed": completed,
        **reward_res,
    }


def get_project_arena_data(db: Session, user: User) -> dict[str, Any]:
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    target_role = (profile.target_role if profile and profile.target_role else "").strip().lower()

    progress_rows = (
        db.query(ProjectProgress).filter(ProjectProgress.user_id == user.id).all()
    )
    progress_map = {p.project_slug: p for p in progress_rows}

    items = []
    for proj in PROJECT_ARENA_CATALOG:
        rec = progress_map.get(proj["slug"])
        is_role_match = any(r in target_role for r in proj["roles"]) if target_role else True
        items.append(
            {
                **proj,
                "recommended_for_role": is_role_match,
                "status": rec.status if rec else "not_started",
                "notes": rec.notes if rec else "",
                "updated_at": rec.updated_at.isoformat() if rec and rec.updated_at else None,
            }
        )

    items.sort(key=lambda x: (not x["recommended_for_role"], x["category"]))
    return {
        "target_role": profile.target_role if profile and profile.target_role else "Software Engineer",
        "projects": items,
    }


def update_project_arena_progress(
    db: Session,
    user: User,
    project_slug: str,
    status: str,
    notes: str = "",
    add_to_portfolio: bool = False,
) -> dict[str, Any]:
    valid_statuses = {"not_started", "in_progress", "completed"}
    if status not in valid_statuses:
        raise ValueError("Invalid project status")

    meta = next((p for p in PROJECT_ARENA_CATALOG if p["slug"] == project_slug), None)
    if meta is None:
        raise ValueError("Project template not found")

    rec = (
        db.query(ProjectProgress)
        .filter(
            ProjectProgress.user_id == user.id,
            ProjectProgress.project_slug == project_slug,
        )
        .first()
    )
    if rec is None:
        rec = ProjectProgress(
            user_id=user.id,
            project_slug=project_slug,
            title=meta["title"],
            category=meta["category"],
            status=status,
            notes=notes,
        )
        db.add(rec)
    else:
        rec.status = status
        rec.notes = notes
    db.commit()

    if add_to_portfolio or status == "completed":
        existing_portfolio = (
            db.query(Project)
            .filter(Project.user_id == user.id, Project.title == meta["title"])
            .first()
        )
        if existing_portfolio is None and add_to_portfolio:
            db.add(
                Project(
                    user_id=user.id,
                    title=meta["title"],
                    description=meta["description"],
                    technologies=", ".join(meta["technologies"]),
                    skills=", ".join(meta["skills_gained"]),
                )
            )
            db.commit()

    reward_res: dict[str, Any] = {"awarded": False, "xp_awarded": 0}
    if status == "completed":
        reward_res = award_xp_once(
            db=db,
            user_id=user.id,
            action_key=f"project_arena:{project_slug}",
            action_type="project_milestone",
            xp_amount=XP_REWARDS["project_milestone"],
            description=f"Completed Project Arena build: {meta['title']}",
        )

    return {
        "project_slug": project_slug,
        "status": status,
        **reward_res,
    }


def get_leaderboard_data(db: Session, current_user: User) -> dict[str, Any]:
    my_profile = get_or_create_gamification_profile(db, current_user.id)
    week_ago = datetime.utcnow() - timedelta(days=7)

    opted_in_rows = (
        db.query(GamificationProfile, User, StudentProfile)
        .join(User, GamificationProfile.user_id == User.id)
        .outerjoin(StudentProfile, StudentProfile.user_id == User.id)
        .filter(GamificationProfile.leaderboard_opt_in.is_(True))
        .all()
    )

    entries = []
    for g_prof, user_obj, s_prof in opted_in_rows:
        weekly_tx = (
            db.query(XPTransaction)
            .filter(XPTransaction.user_id == user_obj.id, XPTransaction.created_at >= week_ago)
            .all()
        )
        weekly_xp = sum(int(t.xp_amount or 0) for t in weekly_tx)
        completed_challenges = (
            db.query(MissionProgress)
            .filter(MissionProgress.user_id == user_obj.id, MissionProgress.completed.is_(True))
            .count()
        )
        # Never expose email; use display_alias or first name / username
        safe_name = (
            (g_prof.display_alias or "").strip()
            or (s_prof.full_name.split()[0] if s_prof and s_prof.full_name else "")
            or f"Student #{user_obj.id}"
        )
        lvl = compute_level_info(g_prof.total_xp)
        entries.append(
            {
                "user_id": user_obj.id,
                "display_name": safe_name,
                "level": lvl["level"],
                "level_title": lvl["title"],
                "total_xp": g_prof.total_xp,
                "weekly_xp": weekly_xp,
                "completed_challenges": completed_challenges,
                "current_streak": g_prof.current_streak,
                "is_current_user": user_obj.id == current_user.id,
                "is_sample": False,
            }
        )

    using_sample_cohort = False
    if len(entries) < 3:
        using_sample_cohort = True
        for sample in DEMO_LEADERBOARD_COHORT:
            lvl = compute_level_info(sample["total_xp"])
            entries.append(
                {
                    "user_id": None,
                    "display_name": sample["display_name"],
                    "level": lvl["level"],
                    "level_title": lvl["title"],
                    "total_xp": sample["total_xp"],
                    "weekly_xp": sample["weekly_xp"],
                    "completed_challenges": sample["completed_challenges"],
                    "current_streak": 4,
                    "is_current_user": False,
                    "is_sample": True,
                }
            )

    entries.sort(key=lambda r: (r["total_xp"], r["weekly_xp"]), reverse=True)
    for idx, row in enumerate(entries, start=1):
        row["rank"] = idx

    return {
        "opt_in": my_profile.leaderboard_opt_in,
        "display_alias": my_profile.display_alias or "",
        "data_source": (
            "Opted-in platform learners + clearly labeled sample cohort peers"
            if using_sample_cohort
            else "Opted-in platform learners"
        ),
        "entries": entries,
    }


def set_leaderboard_opt_in(
    db: Session, user: User, opt_in: bool, display_alias: str = ""
) -> dict[str, Any]:
    g_prof = get_or_create_gamification_profile(db, user.id)
    g_prof.leaderboard_opt_in = bool(opt_in)
    if display_alias is not None:
        g_prof.display_alias = display_alias.strip()[:80]
    db.commit()
    db.refresh(g_prof)
    return {
        "opt_in": g_prof.leaderboard_opt_in,
        "display_alias": g_prof.display_alias,
    }


def simulate_what_if(
    db: Session,
    user: User,
    hypothetical_skills: list[str],
    query_text: str = "",
    target_career: str = "",
) -> dict[str, Any]:
    skill_records = db.query(StudentSkill).filter(StudentSkill.user_id == user.id).all()
    current_skills = {item.name.strip().lower(): item.proficiency for item in skill_records}

    careers = db.query(Career).all()
    known_skill_vocab: set[str] = set()
    career_data = []
    for c in careers:
        req = {}
        for item in c.required_skills:
            req[item.skill_name] = item.importance
            known_skill_vocab.add(item.skill_name)
        career_data.append(
            {
                "id": c.id,
                "career_id": c.id,
                "title": c.title,
                "description": c.description or "",
                "required_skills": req,
            }
        )

    # Extra common CS/IT terms for natural language extraction
    common_terms = known_skill_vocab | {
        "Python", "Java", "JavaScript", "React", "SQL", "DSA", "Data Structures",
        "Algorithms", "Machine Learning", "Deep Learning", "Node.js", "FastAPI",
        "Docker", "Kubernetes", "AWS", "Cloud", "TypeScript", "HTML", "CSS",
        "Cybersecurity", "Git", "Statistics", "Excel", "REST APIs",
    }

    parsed_skills = [s.strip() for s in hypothetical_skills if s and s.strip()]
    if query_text.strip():
        q_lower = query_text.lower()
        for term in common_terms:
            if re.search(rf"(?<![a-z0-9]){re.escape(term.lower())}(?![a-z0-9])", q_lower):
                if term.lower() not in {p.lower() for p in parsed_skills}:
                    parsed_skills.append(term)
        if "dsa" in q_lower and "data structures" not in {p.lower() for p in parsed_skills}:
            parsed_skills.append("Data Structures")

    simulated_skills = dict(current_skills)
    skills_gained = []
    for s in parsed_skills:
        key = s.strip().lower()
        if key not in simulated_skills or simulated_skills[key] < 4:
            simulated_skills[key] = 4
            skills_gained.append(s.strip())

    before_recs = rank_careers(current_skills, career_data)
    after_recs = rank_careers(simulated_skills, career_data)

    before_map = {r["career"]: r for r in before_recs}
    comparisons = []
    for after in after_recs:
        title = after["career"]
        before = before_map.get(title, {})
        before_score = float(before.get("match_score", 0))
        after_score = float(after.get("match_score", 0))
        comparisons.append(
            {
                "career_id": after.get("career_id"),
                "career": title,
                "description": after.get("description", ""),
                "before_score": round(before_score, 1),
                "estimated_after_score": round(after_score, 1),
                "delta": round(after_score - before_score, 1),
                "remaining_gaps": after.get("missing_skills", []),
                "strong_skills": after.get("strong_skills", []),
            }
        )

    if target_career:
        comparisons.sort(
            key=lambda x: (
                target_career.lower() not in x["career"].lower(),
                -x["estimated_after_score"],
            )
        )

    top_after = comparisons[0] if comparisons else None
    suggested_path = []
    for s in skills_gained:
        suggested_path.append(f"Build core proficiency in {s} with guided exercises")
    if top_after and top_after["remaining_gaps"]:
        for gap in top_after["remaining_gaps"][:3]:
            suggested_path.append(f"Next recommended gap for {top_after['career']}: {gap}")

    return {
        "query": query_text,
        "skills_gained": skills_gained,
        "estimated_career_impacts": comparisons,
        "top_projected_career": top_after,
        "suggested_learning_path": suggested_path,
        "is_estimate": True,
        "disclaimer": (
            "Estimated projection based on your saved skills and career requirement weights; "
            "it indicates learning readiness rather than guaranteed hiring outcomes."
        ),
    }
