import base64
import json
import os
import urllib.request
from datetime import datetime
from functools import lru_cache
from sqlalchemy.orm import Session

from models import (
    User,
    StudentProfile,
    StudentSkill,
    Career,
    Project,
    Opportunity,
    OpportunityBookmark,
    AgentAction,
    AgentReward,
    RoadmapStep,
    RoadmapProgress,
)
from career_engine import rank_careers
from agent_v1 import generate_career_advice
from agent_v2 import update_linucb_reward
from skillbridge.graph.knowledge_graph import build_graph
from roadmap_service import generate_dynamic_roadmap_for_career


@lru_cache(maxsize=1)
def get_knowledge_graph():
    """Load the SkillBridge knowledge graph once and reuse it."""
    return build_graph()


def generate_agent_recommendations(db: Session, user: User):
    """
    Generate personalized career recommendations using:
    1. Student profile and skills
    2. Career matching engine
    3. Knowledge Graph skill-gap and roadmap analysis
    4. Student feedback history
    """
    profile = (
        db.query(StudentProfile)
        .filter(StudentProfile.user_id == user.id)
        .first()
    )

    skill_records = (
        db.query(StudentSkill)
        .filter(StudentSkill.user_id == user.id)
        .all()
    )

    student_skills = {
        item.name.strip().lower(): item.proficiency
        for item in skill_records
    }

    projects = (
        db.query(Project)
        .filter(Project.user_id == user.id)
        .all()
    )

    project_summary = [
        {
            "title": project.title,
            "skills": project.skills or "",
            "technologies": project.technologies or "",
        }
        for project in projects
    ]

    careers = db.query(Career).all()
    career_data = []

    for career in careers:
        required = {}
        for item in career.required_skills:
            required[item.skill_name.strip().lower()] = item.importance

        career_data.append({
            "id": career.id,
            "career_id": career.id,
            "title": career.title,
            "description": career.description or "",
            "required_skills": required,
        })

    recommendations = rank_careers(student_skills, career_data)

    feedback_records = (
        db.query(AgentReward)
        .filter(AgentReward.user_id == user.id)
        .all()
    )

    rewards_by_career = {}
    for record in feedback_records:
        rewards_by_career.setdefault(record.career_id, []).append(record.reward)

    for recommendation in recommendations:
        career_id = recommendation.get("career_id") or recommendation.get("id")
        rewards = rewards_by_career.get(career_id, [])
        average_reward = sum(rewards) / len(rewards) if rewards else 0.0
        base_score = float(recommendation.get("match_score", 0))

        recommendation["feedback_reward_average"] = round(average_reward, 3)
        recommendation["personalized_score"] = round(
            max(0, min(100, base_score + average_reward * 10)), 2
        )

    recommendations.sort(
        key=lambda item: item["personalized_score"],
        reverse=True
    )

    agent_advice = generate_career_advice(
        student_skills,
        recommendations
    )

    graph_analysis = None
    roadmap = None

    if recommendations:
        graph = get_knowledge_graph()
        top_career = recommendations[0]
        target_role = top_career.get("career") or top_career.get("title")

        if target_role:
            role_node = graph.get_node(target_role, "career_role")
            if role_node:
                valid_existing_skills = []
                for skill_name in student_skills:
                    skill_node = graph.get_node(skill_name, "skill")
                    if skill_node:
                        valid_existing_skills.append(skill_node["name"])

                try:
                    roadmap = graph.create_roadmap(
                        student_name=(
                            profile.full_name
                            if profile and profile.full_name
                            else user.username
                        ),
                        existing_skills=valid_existing_skills,
                        target_role=role_node["name"],
                    )
                    graph_analysis = roadmap.get("skill_gap")
                    if graph_analysis is not None:
                        from skillbridge.ml.predictor import suggest_related_skills_for_missing

                        missing_names = [
                            item.get("skill_name", "")
                            for item in graph_analysis.get("missing_skills", [])
                            if item.get("skill_name")
                        ]
                        graph_analysis["related_skills_worth_learning"] = suggest_related_skills_for_missing(
                            missing_skills=missing_names,
                            known_skills=list(student_skills.keys()),
                            target_role=role_node["name"],
                            top_k=8,
                        )
                except (KeyError, ValueError) as error:
                    graph_analysis = {
                        "message": "Graph analysis unavailable for this career.",
                        "reason": str(error),
                    }

    target_role = (
        profile.target_role
        if profile and profile.target_role
        else (recommendations[0].get("career") if recommendations else "Not specified")
    )

    top_title = recommendations[0].get('career', recommendations[0].get('title', 'Unknown')) if recommendations else "Unknown"
    explanation = (
        f"AI Agent evaluated {len(student_skills)} student skills against {len(careers)} tech careers. "
        f"Top recommendation: '{top_title}' with {recommendations[0].get('personalized_score', 0)}% compatibility score."
        if recommendations
        else "No career recommendation could be generated."
    )

    # Log action
    action = AgentAction(
        user_id=user.id,
        action_type="career_recommendation",
        context_json=json.dumps({
            "student_skills": student_skills,
            "target_role": target_role,
            "recommended_career": top_title,
        }),
        explanation=explanation,
        policy_name="knowledge-graph-linucb",
    )
    db.add(action)
    db.commit()

    return {
        "student_id": user.id,
        "student_profile": {
            "target_role": target_role,
            "interests": profile.interests if profile else "",
            "weekly_availability": profile.weekly_availability if profile else 10,
        },
        "student_skills": student_skills,
        "student_projects": project_summary,
        "recommendations": recommendations,
        "agent_advice": agent_advice,
        "graph_analysis": graph_analysis,
        "roadmap": roadmap,
        "agent_explanation": explanation,
        "feedback_adaptation": {
            "previous_feedback_count": len(feedback_records),
            "personalized": len(feedback_records) > 0,
            "method": "LinUCB feedback reward adaptation",
        },
    }


def chat_with_agent(message: str, user: User, db: Session, history: list = None) -> dict:
    """
    Conversational AI Career Advisor that deeply understands the student's
    actual profile, current skills, projects, and career aspirations.
    """
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    skill_records = db.query(StudentSkill).filter(StudentSkill.user_id == user.id).all()
    student_skills = {s.name.strip(): s.proficiency for s in skill_records}
    projects = db.query(Project).filter(Project.user_id == user.id).all()

    target_role = (profile.target_role if profile and profile.target_role else "Software Engineer").strip()
    student_name = (profile.full_name if profile and profile.full_name else user.username)

    # Optional external LLM call if API key configured
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("OPENAI_API_KEY")
    if api_key and os.getenv("GEMINI_API_KEY"):
        try:
            gemini_reply = _call_gemini_api(
                prompt=message,
                student_context={
                    "name": student_name,
                    "target_role": target_role,
                    "skills": student_skills,
                    "projects": [p.title for p in projects]
                },
                api_key=api_key
            )
            if gemini_reply:
                _log_agent_action(db, user.id, "agent_chat_llm", message, gemini_reply[:150])
                return {
                    "reply": gemini_reply,
                    "source": "Gemini AI Agent",
                    "suggested_actions": ["Run Skill Audit", "Generate Custom Roadmap", "View Matched Jobs"]
                }
        except Exception as e:
            print(f"Gemini API call failed, falling back to autonomous engine: {e}")

    # Built-in Autonomous Career Reasoning Engine
    reply, action_suggestions = _generate_autonomous_career_reply(
        message=message,
        name=student_name,
        target_role=target_role,
        skills=student_skills,
        projects=projects,
        db=db,
        user=user
    )

    _log_agent_action(db, user.id, "agent_chat", message, reply[:150])

    return {
        "reply": reply,
        "source": "CareerPath Autonomous AI Agent",
        "suggested_actions": action_suggestions,
        "context_used": {
            "target_role": target_role,
            "skills_count": len(student_skills),
            "projects_count": len(projects)
        }
    }


def execute_autonomous_action(action_type: str, params: dict, user: User, db: Session) -> dict:
    """
    Execute high-impact automated agent workflows for the student.
    """
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    skill_records = db.query(StudentSkill).filter(StudentSkill.user_id == user.id).all()
    skills_map = {s.name.strip(): s.proficiency for s in skill_records}
    target_role = (params.get("target_role") or (profile.target_role if profile else "Software Engineer")).strip()

    if action_type == "career_audit":
        # Calculate SWOT and readiness score
        strong_skills = [name for name, prof in skills_map.items() if prof >= 3]
        developing_skills = [name for name, prof in skills_map.items() if prof < 3]
        
        # Target role expected skills
        expected = _get_role_expected_skills(target_role)
        missing = [s for s in expected if not any(s.lower() == k.lower() for k in skills_map)]
        overlap = [s for s in expected if any(s.lower() == k.lower() for k in skills_map)]
        
        fit_score = round((len(overlap) / len(expected) * 100)) if expected else 50

        result = {
            "target_role": target_role,
            "fit_score": fit_score,
            "readiness_level": "Job Ready" if fit_score >= 80 else ("Interview Ready" if fit_score >= 60 else "Skill Building Phase"),
            "strengths": strong_skills or ["Strong learning agility and commitment"],
            "developing_skills": developing_skills,
            "critical_gaps": missing,
            "action_plan_30_days": f"Master priority missing skills: {', '.join(missing[:3]) if missing else 'Build advanced capstone projects'}.",
            "action_plan_60_days": f"Develop a production-ready portfolio project featuring {target_role} architecture.",
            "action_plan_90_days": f"Conduct mock interviews, refine resume for {target_role}, and submit applications."
        }
        _log_agent_action(db, user.id, "career_audit", json.dumps(params), f"Fit Score {fit_score}% for {target_role}")
        return {"action_type": action_type, "status": "completed", "data": result}

    elif action_type == "generate_tailored_roadmap":
        roadmap = generate_dynamic_roadmap_for_career(
            career_id=None,
            career_title=target_role,
            user=user,
            db=db,
            force_regenerate=True
        )
        _log_agent_action(db, user.id, "generate_tailored_roadmap", target_role, f"Generated {roadmap['total_steps']} milestones")
        return {"action_type": action_type, "status": "completed", "data": roadmap}

    elif action_type == "match_real_opportunities":
        opportunities = db.query(Opportunity).all()
        scored = []
        user_skills_lower = {k.lower(): v for k, v in skills_map.items()}

        for opp in opportunities:
            opp_skills = [s.strip().lower() for s in (opp.skills or "").split(",") if s.strip()]
            if not opp_skills:
                continue
            matched = [s for s in opp_skills if s in user_skills_lower]
            missing = [s for s in opp_skills if s not in user_skills_lower]
            score = round((len(matched) / len(opp_skills)) * 100)
            
            scored.append({
                "id": opp.id,
                "title": opp.title,
                "company": opp.company,
                "type": opp.type,
                "location": opp.location or "Remote",
                "salary": opp.salary or "Competitive",
                "application_url": opp.application_url,
                "match_score": score,
                "matched_skills": matched,
                "missing_skills": missing,
                "description": opp.description[:200] + "..." if opp.description else ""
            })

        scored.sort(key=lambda x: x["match_score"], reverse=True)
        _log_agent_action(db, user.id, "match_real_opportunities", target_role, f"Matched {len(scored)} opportunities")
        return {"action_type": action_type, "status": "completed", "data": scored[:10]}

    elif action_type == "generate_portfolio_projects":
        expected = _get_role_expected_skills(target_role)
        missing = [s for s in expected if not any(s.lower() == k.lower() for k in skills_map)]
        project_ideas = _create_custom_project_ideas(target_role, missing)
        _log_agent_action(db, user.id, "generate_portfolio_projects", target_role, f"Created {len(project_ideas)} project specs")
        return {"action_type": action_type, "status": "completed", "data": project_ideas}

    elif action_type == "technical_interview_prep":
        questions = _create_mock_interview_questions(target_role)
        _log_agent_action(db, user.id, "technical_interview_prep", target_role, f"Generated {len(questions)} interview questions")
        return {"action_type": action_type, "status": "completed", "data": questions}

    else:
        raise ValueError(f"Unknown action_type: {action_type}")


def get_agent_state(user: User, db: Session) -> dict:
    """Get current AI agent state, intelligence metrics, and student readiness."""
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    skill_records = db.query(StudentSkill).filter(StudentSkill.user_id == user.id).all()
    skills_map = {s.name.strip(): s.proficiency for s in skill_records}

    target_role = (profile.target_role if profile and profile.target_role else "Software Engineer").strip()
    expected = _get_role_expected_skills(target_role)
    overlap = [s for s in expected if any(s.lower() == k.lower() for k in skills_map)]
    fit_score = round((len(overlap) / len(expected) * 100)) if expected else 50

    actions_count = db.query(AgentAction).filter(AgentAction.user_id == user.id).count()
    rewards = db.query(AgentReward).filter(AgentReward.user_id == user.id).all()
    avg_reward = sum(r.reward for r in rewards) / len(rewards) if rewards else 0.0

    return {
        "agent_name": "Antigravity Career AI Agent",
        "status": "Online & Actively Learning",
        "policy": "LinUCB Multi-Armed Bandit with Graph Closure",
        "target_role": target_role,
        "readiness_score": fit_score,
        "total_skills_logged": len(skills_map),
        "total_agent_actions": actions_count,
        "average_feedback_reward": round(avg_reward, 3),
        "last_updated": datetime.utcnow().isoformat()
    }


def record_student_reward(user: User, career_id: int, rating: int, comment: str, db: Session) -> dict:
    """Record student reinforcement learning feedback."""
    reward = round((rating - 3) / 2.0, 3)
    
    agent_reward = AgentReward(
        user_id=user.id,
        career_id=career_id,
        feedback_id=1,  # fallback linkage
        reward=reward,
        created_at=datetime.utcnow()
    )
    db.add(agent_reward)
    db.commit()

    # Update LinUCB state
    try:
        update_linucb_reward(career_id, reward)
    except Exception as e:
        print(f"LinUCB reward update warning: {e}")

    return {
        "message": "Feedback recorded. AI Agent updated its recommendation policy.",
        "rating": rating,
        "reward": reward
    }


# ================= Helper Functions =================

def _log_agent_action(db: Session, user_id: int, action_type: str, context: str, explanation: str):
    try:
        action = AgentAction(
            user_id=user_id,
            action_type=action_type,
            context_json=json.dumps({"input": context}),
            explanation=explanation,
            policy_name="contextual-career-reasoning",
            created_at=datetime.utcnow()
        )
        db.add(action)
        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Error logging agent action: {e}")


def _get_role_expected_skills(target_role: str) -> list[str]:
    title = target_role.lower()
    if any(k in title for k in ["front", "web", "react"]):
        return ["JavaScript", "React", "TypeScript", "HTML", "CSS", "REST APIs", "Git", "Testing"]
    elif any(k in title for k in ["ai", "machine learning", "ml", "data science"]):
        return ["Python", "Machine Learning", "PyTorch", "Pandas", "NumPy", "SQL", "Statistics", "Deep Learning"]
    elif any(k in title for k in ["data analyst", "bi", "analytics"]):
        return ["SQL", "Python", "Tableau", "Power BI", "Excel", "Data Visualization", "Statistics"]
    elif any(k in title for k in ["devops", "cloud", "platform", "sre"]):
        return ["AWS", "Docker", "Kubernetes", "Linux", "Terraform", "CI/CD", "Python", "Networking"]
    elif any(k in title for k in ["cyber", "security"]):
        return ["Networking", "Linux", "Cybersecurity", "Python", "Vulnerability Assessment", "Wireshark"]
    elif any(k in title for k in ["mobile", "android", "ios"]):
        return ["Kotlin", "Java", "Android SDK", "React Native", "Git", "REST APIs"]
    else:
        return ["Python", "FastAPI", "SQL", "PostgreSQL", "Docker", "Git", "REST APIs", "Data Structures"]


def _generate_autonomous_career_reply(message: str, name: str, target_role: str, skills: dict, projects: list, db: Session, user: User) -> tuple[str, list[str]]:
    msg_lower = message.lower()
    skills_list = list(skills.keys())

    if any(w in msg_lower for w in ["hello", "hi", "hey", "who are you"]):
        reply = (
            f"Hello {name}! I am your **AI Career Agent**. I monitor your skills, portfolio projects, "
            f"and target career ({target_role}) in real-time.\n\n"
            f"**Your Profile Snapshot:**\n"
            f"- **Target Career:** `{target_role}`\n"
            f"- **Current Skills ({len(skills)}):** {', '.join(skills_list) if skills_list else 'No skills added yet'}\n"
            f"- **Projects ({len(projects)}):** {', '.join([p.title for p in projects]) if projects else 'No portfolio projects logged'}\n\n"
            "How can I assist your career progression today? You can ask me to analyze your skill gap, recommend real jobs, generate a custom learning roadmap, or prepare interview questions."
        )
        suggestions = ["Analyze My Career Fit", "Generate Custom Roadmap", "Find Matching Real Jobs", "Project Ideas"]

    elif any(w in msg_lower for w in ["audit", "gap", "readiness", "fit", "missing", "evaluate", "review"]):
        expected = _get_role_expected_skills(target_role)
        missing = [s for s in expected if not any(s.lower() == k.lower() for k in skills)]
        matched = [s for s in expected if any(s.lower() == k.lower() for k in skills)]
        score = round((len(matched) / len(expected)) * 100) if expected else 50

        reply = (
            f"### 🎯 Career Fit Diagnostic for **{target_role}**\n\n"
            f"- **Overall Match Score:** **{score}%**\n"
            f"- **Core Strengths:** {', '.join([f'`{s}`' for s in matched]) if matched else 'None recorded yet'}\n"
            f"- **Priority Missing Skills:** {', '.join([f'`{s}`' for s in missing]) if missing else 'All baseline skills satisfied!'}\n\n"
            f"**Actionable Next Steps:**\n"
            f"1. Focus on mastering: **{missing[0] if missing else 'System Design'}** over the next 2 weeks.\n"
            f"2. Build a project demonstrating practical application of these skills.\n"
            f"3. You can click **Generate Custom Roadmap** to generate a step-by-step curriculum immediately."
        )
        suggestions = ["Generate Custom Roadmap", "Recommend Projects", "Prepare Interview Questions"]

    elif any(w in msg_lower for w in ["roadmap", "path", "curriculum", "learn next", "learning plan"]):
        expected = _get_role_expected_skills(target_role)
        missing = [s for s in expected if not any(s.lower() == k.lower() for k in skills)]
        reply = (
            f"### 🗺️ Tailored Learning Roadmap for **{target_role}**\n\n"
            f"Based on your profile, here is your high-priority progression sequence:\n\n"
            f"1. **Phase 1 (Foundations):** Solidify core programming syntax, Git workflows, and Data Structures.\n"
            f"2. **Phase 2 (Core Stack):** Master key frameworks and database modeling required for {target_role}.\n"
            f"3. **Phase 3 (Bridge Skill Gaps):** Focus immediately on missing skills: **{', '.join(missing[:3]) if missing else 'Advanced Architecture'}**.\n"
            f"4. **Phase 4 (Production Capstone):** Build and deploy a multi-service web or AI application.\n"
            f"5. **Phase 5 (Job Readiness):** Technical mock interview preparation and portfolio review.\n\n"
            "👉 Head to the **Learning Roadmap** tab to track and check off dynamic milestones with real tutorial links!"
        )
        suggestions = ["Open Learning Roadmap", "Recommend Projects", "Interview Prep"]

    elif any(w in msg_lower for w in ["job", "opportunity", "opportunities", "internship", "apply", "vacancies"]):
        reply = (
            f"### 💼 Real Opportunities for **{target_role}**\n\n"
            "We have verified live tech openings from **Google, Spotify, Microsoft, Amazon, Stripe, Meta, and Netflix** with direct application links in our **Opportunities** portal.\n\n"
            f"Your current skill stack matches roles requiring: {', '.join(skills_list[:4])}.\n\n"
            "**Recommended Action:** Visit the **Opportunities** page and use the *'Match My Skills'* toggle to sort listings by your exact percentage compatibility!"
        )
        suggestions = ["Match My Skills", "Open Opportunities Page", "Run Skill Audit"]

    elif any(w in msg_lower for w in ["project", "portfolio", "capstone", "build"]):
        expected = _get_role_expected_skills(target_role)
        missing = [s for s in expected if not any(s.lower() == k.lower() for k in skills)]
        ideas = _create_custom_project_ideas(target_role, missing)
        reply = (
            f"### 💡 High-Impact Portfolio Project Ideas for **{target_role}**\n\n"
            f"Here are tailored project briefs engineered to showcase your skills to recruiters:\n\n"
        )
        for idx, idea in enumerate(ideas, 1):
            reply += (
                f"**{idx}. {idea['title']}**\n"
                f"- **Tech Stack:** {idea['stack']}\n"
                f"- **What it solves:** {idea['description']}\n"
                f"- **Resume Bullet:** *\"{idea['resume_bullet']}\"*\n\n"
            )
        suggestions = ["Prepare Interview Questions", "Generate Custom Roadmap", "Audit Career Fit"]

    elif any(w in msg_lower for w in ["interview", "questions", "prepare", "prep", "mock"]):
        questions = _create_mock_interview_questions(target_role)
        reply = (
            f"### 🎙️ Technical Interview Questions for **{target_role}**\n\n"
            f"Practice these common technical and behavioral questions asked at top tech companies:\n\n"
        )
        for idx, q in enumerate(questions, 1):
            reply += (
                f"**Q{idx} ({q['category']}):** {q['question']}\n"
                f"- **Ideal Answer Tip:** {q['tip']}\n\n"
            )
        suggestions = ["More Technical Questions", "Recommend Projects", "Skill Audit"]

    else:
        reply = (
            f"I have analyzed your query regarding **'{message}'** in the context of your target role (**{target_role}**) "
            f"and {len(skills)} logged skills.\n\n"
            f"To accelerate your journey towards becoming a successful **{target_role}**:\n"
            f"1. **Continuous Project Execution:** Apply new concepts immediately into portfolio code.\n"
            f"2. **Target High-Demand Skills:** Bridge identified gaps in your profile.\n"
            f"3. **Track Your Milestones:** Follow the dynamic roadmap stages.\n\n"
            "What specific area would you like to explore next?"
        )
        suggestions = ["Career Fit Audit", "Generate Custom Roadmap", "View Opportunities", "Project Ideas"]

    return reply, suggestions


def _create_custom_project_ideas(target_role: str, missing_skills: list) -> list[dict]:
    role = target_role.lower()
    if any(k in role for k in ["front", "web", "react"]):
        return [
            {
                "title": "Real-Time Collaborative Design Canvas",
                "stack": "React 19, TypeScript, Tailwind CSS, WebSockets, Canvas API",
                "description": "Multi-user whiteboard allowing real-time shape manipulation, conflict resolution via CRDTs, and export to SVG/PDF.",
                "resume_bullet": "Architected real-time collaboration canvas supporting sub-50ms latency using React and WebSocket synchronization."
            },
            {
                "title": "High-Performance Analytics SaaS Dashboard",
                "stack": "React, TypeScript, Recharts, Vite, Zustand, Vitest",
                "description": "Enterprise financial telemetry dashboard handling 50k+ data points with virtualized lists and 100 Lighthouse performance.",
                "resume_bullet": "Engineered responsive analytics dashboard with virtualized rendering, reducing client-side bundle size by 35%."
            }
        ]
    elif any(k in role for k in ["ai", "machine learning", "data science"]):
        return [
            {
                "title": "Multimodal Enterprise Document RAG Agent",
                "stack": "Python, PyTorch, LangChain, ChromaDB, FastAPI, Hugging Face",
                "description": "Hybrid search vector retrieval system extracting insights from PDFs and technical schematics with citation verification.",
                "resume_bullet": "Built enterprise RAG pipeline reducing query hallucinations by 40% using reranking models and ChromaDB vector indexing."
            },
            {
                "title": "Real-Time Fraud & Anomaly Detection Pipeline",
                "stack": "Python, Scikit-Learn, XGBoost, Docker, FastAPI, Redis",
                "description": "High-throughput streaming anomaly classifier flagging anomalous transactions with precision of 94% under 15ms latency.",
                "resume_bullet": "Deployed real-time XGBoost inference service processing 1,000 requests/sec with automated model drift monitoring."
            }
        ]
    else:
        return [
            {
                "title": "Distributed Task Scheduler & Worker Queue",
                "stack": "Python, FastAPI, Redis, PostgreSQL, Docker, GitHub Actions",
                "description": "Asynchronous job execution engine featuring rate limiting, priority queues, automated retries, and Prometheus metrics.",
                "resume_bullet": "Engineered distributed job queue processing 10k background jobs daily with 99.9% uptime on containerized infrastructure."
            },
            {
                "title": "Multi-Tenant E-Commerce RESTful Microservice",
                "stack": "Python, FastAPI, SQLAlchemy 2.0, PostgreSQL, JWT, Stripe API",
                "description": "Production API implementing role-based access control, database indexing, caching layer, and webhook processing.",
                "resume_bullet": "Designed normalized relational schema and optimized SQL queries, reducing API response times by 50% under load."
            }
        ]


def _create_mock_interview_questions(target_role: str) -> list[dict]:
    role = target_role.lower()
    if any(k in role for k in ["front", "web", "react"]):
        return [
            {"category": "React Architecture", "question": "Explain the difference between useEffect, useLayoutEffect, and how React 19 handles concurrent rendering.", "tip": "Mention reconciliation, commit phases, and the importance of non-blocking state transitions."},
            {"category": "Performance", "question": "How do you diagnose and fix unnecessary re-renders in a large-scale React application?", "tip": "Discuss React Profiler, memoization strategies (useMemo, useCallback), and component colocation."},
            {"category": "JavaScript Core", "question": "How does the JavaScript Event Loop handle Microtasks (Promises) versus Macrotasks (setTimeout)?", "tip": "Explain execution order: synchronous call stack, microtask queue emptying, and rendering cycles."}
        ]
    elif any(k in role for k in ["ai", "machine learning", "data science"]):
        return [
            {"category": "Machine Learning", "question": "How do you identify and mitigate overfitting in deep neural networks versus tree-based models?", "tip": "Discuss dropout, L1/L2 regularization, early stopping, and max depth / subsampling parameters."},
            {"category": "Generative AI", "question": "Explain the trade-offs between Fine-Tuning an LLM and using Retrieval-Augmented Generation (RAG).", "tip": "Compare knowledge latency, dynamic data freshness, training compute costs, and hallucination reduction."},
            {"category": "Math & Optimization", "question": "What is the vanishing gradient problem in backpropagation, and how do modern architectures solve it?", "tip": "Discuss activation functions (ReLU, GELU), residual connections (ResNet), and layer normalization."}
        ]
    else:
        return [
            {"category": "System Design", "question": "How would you design a rate limiter for an API with millions of daily requests?", "tip": "Discuss token bucket or leaky bucket algorithms with Redis atomic operations and sliding window counters."},
            {"category": "Databases", "question": "Explain the difference between Optimistic and Pessimistic locking in high-concurrency database transactions.", "tip": "Highlight write conflict frequency, rollback overhead, and version column implementations."},
            {"category": "Backend Architecture", "question": "How do you ensure idempotency in payment processing or order submission APIs?", "tip": "Explain unique Idempotency-Key headers stored with request signatures and database transaction states."}
        ]


def _call_gemini_api(prompt: str, student_context: dict, api_key: str) -> str:
    """Optional helper to call Google Gemini API if valid key is available."""
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"
    system_instruction = (
        f"You are the official CareerPath AI Agent. You are mentoring {student_context['name']}, whose target career is "
        f"{student_context['target_role']}. Their skills: {student_context['skills']}. Their projects: {student_context['projects']}. "
        "Provide inspiring, specific, structured career advice in clean GitHub Markdown."
    )
    payload = {
        "contents": [
            {"role": "user", "parts": [{"text": f"Context: {system_instruction}\n\nStudent asks: {prompt}"}]}
        ]
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        candidates = res.get("candidates", [])
        if candidates:
            return candidates[0]["content"]["parts"][0]["text"]
    return ""


def evaluate_voice_interview(
    question: str,
    user: User,
    db: Session,
    audio_bytes: bytes | None = None,
    audio_mime_type: str = "audio/mp4",
    duration_seconds: float = 0.0,
    target_role_override: str = "",
    transcript: str = "",
) -> dict:
    """
    Evaluate a student's spoken mock-interview recording from the mobile app.
    Uses Gemini multimodal audio if GEMINI_API_KEY is configured, otherwise
    provides structured pacing & role-aligned rubric feedback.
    """
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    skill_records = db.query(StudentSkill).filter(StudentSkill.user_id == user.id).all()
    skills_map = {s.name.strip(): s.proficiency for s in skill_records}
    target_role = (
        target_role_override.strip()
        or (profile.target_role if profile and profile.target_role else "Software Engineer").strip()
    )
    student_name = profile.full_name if profile and profile.full_name else user.username

    api_key = os.getenv("GEMINI_API_KEY")
    if api_key and audio_bytes:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
            prompt_text = (
                f"You are an expert technical interviewer mentoring undergraduate CS/IT student {student_name} "
                f"for the role {target_role}. Their logged skills are {list(skills_map.keys())}. "
                f"Interview Question: '{question}'. Duration: {duration_seconds:.1f}s. "
                "Listen to the attached audio answer, briefly summarize what they said, "
                "give 2 strengths, 2 concrete improvements, and an ideal bullet-point outline."
            )
            payload = {
                "contents": [
                    {
                        "role": "user",
                        "parts": [
                            {"text": prompt_text},
                            {
                                "inline_data": {
                                    "mime_type": audio_mime_type or "audio/mp4",
                                    "data": base64.b64encode(audio_bytes).decode("ascii"),
                                }
                            },
                        ],
                    }
                ]
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                res = json.loads(resp.read().decode("utf-8"))
                candidates = res.get("candidates", [])
                if candidates:
                    feedback_text = candidates[0]["content"]["parts"][0]["text"]
                    _log_agent_action(
                        db,
                        user.id,
                        "voice_mock_interview",
                        question,
                        f"Evaluated {duration_seconds:.1f}s voice response via Gemini Audio",
                    )
                    return {
                        "source": "Gemini Multimodal Audio Coach",
                        "target_role": target_role,
                        "duration_seconds": round(duration_seconds, 1),
                        "audio_received_bytes": len(audio_bytes),
                        "pacing_status": _pacing_label(duration_seconds),
                        "feedback": feedback_text,
                        "key_points_to_cover": _matching_question_tips(question, target_role),
                    }
        except Exception as e:
            print(f"Gemini audio evaluation failed, using structured coach fallback: {e}")

    # Deterministic structured voice coach fallback
    pacing = _pacing_label(duration_seconds)
    tips = _matching_question_tips(question, target_role)
    expected = _get_role_expected_skills(target_role)
    missing = [s for s in expected if not any(s.lower() == k.lower() for k in skills_map)]

    if duration_seconds < 12:
        pacing_advice = (
            "Your recording was quite short. Aim for 35–75 seconds: start with a 1-sentence direct definition, "
            "give a concrete trade-off or example, and connect it to a project."
        )
    elif duration_seconds <= 85:
        pacing_advice = (
            "Great pacing! 15–85 seconds is the sweet spot for concise, high-signal technical answers."
        )
    else:
        pacing_advice = (
            "Your answer ran over 85 seconds. Practice summarizing the core architecture first, "
            "then waiting for the interviewer to ask follow-ups."
        )

    feedback_lines = [
        f"Voice Answer Recorded ({duration_seconds:.1f}s • {pacing})",
        "",
        f"Pacing Feedback: {pacing_advice}",
        f"Role Context ({target_role}): Connect your explanation to skills like {', '.join(expected[:4])}.",
    ]
    if transcript.strip():
        feedback_lines.append(f"Notes Provided: {transcript.strip()}")
    if missing:
        feedback_lines.append(
            f"Skill Gap Focus: Mentioning or reviewing {missing[0]} will strengthen answers for {target_role}."
        )

    _log_agent_action(
        db,
        user.id,
        "voice_mock_interview",
        question,
        f"Recorded {duration_seconds:.1f}s mock interview response ({pacing})",
    )

    return {
        "source": "CareerPath Voice Interview Coach",
        "target_role": target_role,
        "duration_seconds": round(duration_seconds, 1),
        "audio_received_bytes": len(audio_bytes or b""),
        "pacing_status": pacing,
        "feedback": "\n".join(feedback_lines),
        "key_points_to_cover": tips,
    }


def _pacing_label(duration_seconds: float) -> str:
    if duration_seconds < 12:
        return "Too Brief"
    if duration_seconds <= 85:
        return "Optimal Pacing"
    return "Detailed / Long"


def _matching_question_tips(question: str, target_role: str) -> list[str]:
    q_lower = (question or "").lower()
    for item in _create_mock_interview_questions(target_role):
        if any(word in q_lower for word in item["question"].lower().split()[:4]):
            return [
                item["tip"],
                "Structure your answer: Definition -> Real Example -> Trade-offs",
            ]
    return [
        "Define the core concept clearly in the first 10 seconds.",
        "Support your explanation with a concrete project example or time/space trade-off.",
    ]