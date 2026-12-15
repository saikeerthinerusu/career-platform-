from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, File, Form, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session
import os
from fastapi import HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.exc import IntegrityError
from auth import hash_password, verify_password, create_access_token
from security import get_current_user
from models import User
import models
from database import Base, engine, get_db
from pydantic import BaseModel, Field
from models import StudentProfile, StudentSkill
from models import Career, CareerSkill, StudentSkill
from career_engine import rank_careers
from skillbridge.graph.knowledge_graph import build_graph
from skillbridge.ml.predictor import (
    find_similar_skills,
    load_evaluation_results,
    predict_links,
    suggest_related_skills_for_missing,
)
from datetime import datetime
from models import RoadmapStep, RoadmapProgress, StudentFeedback
from agent_v1 import generate_career_advice
from agent_v2 import calculate_reward
from models import AgentReward
from agent_v2 import update_linucb_reward
from models import Project, Opportunity, OpportunityBookmark, AgentAction
from agent_service import (
    generate_agent_recommendations,
    chat_with_agent,
    evaluate_voice_interview,
    execute_autonomous_action,
    get_agent_state,
    record_student_reward,
)
from roadmap_service import generate_dynamic_roadmap_for_career
from real_opportunities_data import sync_real_opportunities
from gamification_service import (
    XP_REWARDS,
    award_xp_once,
    build_personalized_missions,
    complete_mission,
    evaluate_and_unlock_achievements,
    get_gamification_overview,
    get_leaderboard_data,
    get_project_arena_data,
    get_skill_tree_data,
    set_leaderboard_opt_in,
    simulate_what_if,
    toggle_skill_tree_milestone,
    update_project_arena_progress,
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db_generator = get_db()
    db = next(db_generator)
    try:
        if db.query(Opportunity).filter(Opportunity.application_url != "").count() == 0:
            sync_real_opportunities(db, fetch_live=False)
    except Exception as e:
        print(f"Startup opportunities check notice: {e}")
    finally:
        db.close()
        db_generator.close()
    yield


app = FastAPI(
    title="Career Recommendation Platform API",
    version="1.0.0",
    lifespan=lifespan,
)

default_cors_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8081",
    "http://127.0.0.1:8081",
    "http://localhost:19006",
    "http://127.0.0.1:19006",
]
extra_cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ALLOW_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys(default_cors_origins + extra_cors_origins)),
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {
        "message": "Career Platform API is running",
        "docs": "/docs",
    }


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {
        "status": "healthy",
        "database": "connected",
    }
@app.get("/api/skillbridge/graph")
def skillbridge_graph():
    try:
        graph = build_graph()

        return {
            "message": "SkillBridge graph loaded successfully",
            "nodes": graph.nodes,
            "edges": graph.edges,
            "node_count": len(graph.nodes),
            "edge_count": len(graph.edges)
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/skillbridge/ml/evaluation")
def skillbridge_ml_evaluation(
    current_user: User = Depends(get_current_user),
):
    try:
        return load_evaluation_results()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/skillbridge/ml/predict-links")
def skillbridge_ml_predict_links(
    node_id: str = Query(..., min_length=1),
    top_k: int = Query(default=10, ge=1, le=50),
    target_type: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
):
    try:
        predictions = predict_links(
            node_id=node_id,
            top_k=top_k,
            target_type=target_type,
        )
        return {
            "node_id": node_id,
            "top_k": top_k,
            "predictions": predictions,
        }
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/skillbridge/ml/similar-skills")
def skillbridge_ml_similar_skills(
    skill: str = Query(..., min_length=1),
    top_k: int = Query(default=10, ge=1, le=50),
    current_user: User = Depends(get_current_user),
):
    try:
        similar = find_similar_skills(skill=skill, top_k=top_k)
        return {
            "skill": skill,
            "top_k": top_k,
            "similar_skills": similar,
        }
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


@app.post("/auth/register", status_code=201)
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    user = User(
        username=data.username.strip(),
        email=str(data.email).lower(),
        password_hash=hash_password(data.password),
    )

    db.add(user)

    try:
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Username or email already registered",
        )

    return {
        "message": "Registration successful",
        "user_id": user.id,
        "username": user.username,
    }


@app.post("/auth/login")
def login(
    form: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    user = (
        db.query(User)
        .filter(User.username == form.username.strip())
        .first()
    )

    if user is None or not verify_password(
        form.password, user.password_hash
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect username or password",
        )

    return {
        "access_token": create_access_token(user.id),
        "token_type": "bearer",
    }


@app.get("/auth/me")
def read_current_user(
    current_user: User = Depends(get_current_user),
):
    return {
        "id": current_user.id,
        "username": current_user.username,
        "email": current_user.email,
    }
class ProfileRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=100)
    college: str = Field(min_length=1, max_length=150)
    year_of_study: int = Field(ge=1, le=6)
    target_role: str = Field(min_length=1, max_length=100)
    interests: str = ""
    weekly_availability: int = Field(default=5, ge=0, le=100)
class ProgressRequest(BaseModel):
    completed: bool


class FeedbackRequest(BaseModel):
    career_id: int = Field(gt=0)
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=1000)


class RoadmapStepRequest(BaseModel):
    career_id: int = Field(gt=0)
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    order_number: int = Field(default=1, ge=1)
    prerequisite_step_id: int | None = None

class AgentChatRequest(BaseModel):
    message: str = Field(min_length=1)

class AgentActionRequest(BaseModel):
    action_type: str = Field(min_length=1)
    params: dict = Field(default_factory=dict)

class AgentFeedbackRequest(BaseModel):
    career_id: int
    rating: int = Field(ge=1, le=5)
    comment: str = ""

class CustomRoadmapRequest(BaseModel):
    career_id: int | None = None
    career_title: str = Field(min_length=1)

@app.get("/profile")
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = (
        db.query(StudentProfile)
        .filter(StudentProfile.user_id == current_user.id)
        .first()
    )

    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")

    return {
        "full_name": profile.full_name,
        "college": profile.college,
        "year_of_study": profile.year_of_study,
        "target_role": profile.target_role,
        "interests": profile.interests,
        "weekly_availability": profile.weekly_availability,
    }


@app.put("/profile")
def save_profile(
    data: ProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = (
        db.query(StudentProfile)
        .filter(StudentProfile.user_id == current_user.id)
        .first()
    )

    if profile is None:
        profile = StudentProfile(user_id=current_user.id)
        db.add(profile)

    profile.full_name = data.full_name
    profile.college = data.college
    profile.year_of_study = data.year_of_study
    profile.target_role = data.target_role
    profile.interests = data.interests
    profile.weekly_availability = data.weekly_availability

    db.commit()
    db.refresh(profile)

    return {
        "message": "Profile saved successfully",
        "full_name": profile.full_name,
    }
class SkillRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    proficiency: int = Field(ge=1, le=5)
    verification_status: str = "self-rated"


@app.get("/skills")
def get_skills(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    skills = (
        db.query(StudentSkill)
        .filter(StudentSkill.user_id == current_user.id)
        .all()
    )

    return [
        {
            "id": skill.id,
            "name": skill.name,
            "proficiency": skill.proficiency,
            "verification_status": skill.verification_status,
        }
        for skill in skills
    ]


@app.post("/skills", status_code=201)
def add_skill(
    data: SkillRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    skill = StudentSkill(
        user_id=current_user.id,
        name=data.name.strip(),
        proficiency=data.proficiency,
        verification_status=data.verification_status,
    )

    db.add(skill)
    db.commit()
    db.refresh(skill)
    newly_unlocked = evaluate_and_unlock_achievements(db, current_user.id)

    return {
        "message": "Skill added successfully",
        "id": skill.id,
        "name": skill.name,
        "proficiency": skill.proficiency,
        "verification_status": skill.verification_status,
        "newly_unlocked_achievements": newly_unlocked,
    }


@app.delete("/skills/{skill_id}")
def delete_skill(
    skill_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    skill = (
        db.query(StudentSkill)
        .filter(
            StudentSkill.id == skill_id,
            StudentSkill.user_id == current_user.id,
        )
        .first()
    )

    if skill is None:
        raise HTTPException(
            status_code=404,
            detail="Skill not found",
        )

    db.delete(skill)
    db.commit()

    return {"message": "Skill deleted successfully"}

@app.get("/career-recommendations")
def get_career_recommendations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        return generate_agent_recommendations(db, current_user)

    except Exception as error:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"AI Agent recommendation failed: {str(error)}"
        )

@app.get("/careers")
def get_all_careers(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    careers = db.query(Career).order_by(Career.title).all()
    return [
        {
            "id": c.id,
            "title": c.title,
            "description": c.description or "",
        }
        for c in careers
    ]

@app.get("/roadmap/{career_id}")
def get_roadmap(
    career_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    career = db.query(Career).filter(Career.id == career_id).first()

    if career is None:
        raise HTTPException(status_code=404, detail="Career not found")

    return generate_dynamic_roadmap_for_career(
        career_id=career.id,
        career_title=career.title,
        user=current_user,
        db=db,
        force_regenerate=False,
    )

@app.post("/roadmap/custom-generate")
def generate_custom_roadmap(
    data: CustomRoadmapRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return generate_dynamic_roadmap_for_career(
        career_id=data.career_id,
        career_title=data.career_title,
        user=current_user,
        db=db,
        force_regenerate=True,
    )

@app.post("/roadmap/regenerate/{career_id}")
def regenerate_roadmap(
    career_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    career = db.query(Career).filter(Career.id == career_id).first()

    if career is None:
        raise HTTPException(status_code=404, detail="Career not found")

    return generate_dynamic_roadmap_for_career(
        career_id=career.id,
        career_title=career.title,
        user=current_user,
        db=db,
        force_regenerate=True,
    )

@app.put("/roadmap/progress/{step_id}")
def update_roadmap_progress(
    step_id: int,
    data: ProgressRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    step = db.query(RoadmapStep).filter(
        RoadmapStep.id == step_id
    ).first()

    if step is None:
        raise HTTPException(
            status_code=404,
            detail="Roadmap step not found"
        )

    progress = db.query(RoadmapProgress).filter(
        RoadmapProgress.user_id == current_user.id,
        RoadmapProgress.step_id == step_id,
    ).first()

    if progress is None:
        progress = RoadmapProgress(
            user_id=current_user.id,
            step_id=step_id,
        )
        db.add(progress)

    progress.completed = data.completed
    progress.completed_at = (
        datetime.utcnow() if data.completed else None
    )

    db.commit()
    db.refresh(progress)

    xp_result = None
    if data.completed:
        xp_result = award_xp_once(
            db=db,
            user_id=current_user.id,
            action_key=f"roadmap_step:{step_id}",
            action_type="roadmap_milestone",
            xp_amount=XP_REWARDS["roadmap_milestone"],
            description=f"Completed roadmap milestone: {step.title}",
        )

    return {
        "message": "Progress updated successfully",
        "step_id": step_id,
        "completed": progress.completed,
        "completed_at": progress.completed_at,
        "xp_result": xp_result,
    }


@app.post("/feedback")
def submit_feedback(
    data: FeedbackRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    career = db.query(Career).filter(
        Career.id == data.career_id
    ).first()

    if career is None:
        raise HTTPException(
            status_code=404,
            detail="Career not found"
        )

    # Save the student's feedback
    feedback = StudentFeedback(
        user_id=current_user.id,
        career_id=data.career_id,
        rating=data.rating,
        comment=data.comment,
    )

    db.add(feedback)
    db.commit()
    db.refresh(feedback)

    # Calculate roadmap progress for this career
    total_steps = db.query(RoadmapStep).filter(
        RoadmapStep.career_id == career.id
    ).count()

    completed_steps = (
        db.query(RoadmapProgress)
        .join(
            RoadmapStep,
            RoadmapProgress.step_id == RoadmapStep.id
        )
        .filter(
            RoadmapProgress.user_id == current_user.id,
            RoadmapStep.career_id == career.id,
            RoadmapProgress.completed == True
        )
        .count()
    )

    # Calculate reward using feedback and roadmap progress
    reward = calculate_reward(
        rating=data.rating,
        completed_steps=completed_steps,
        total_steps=total_steps,
    )
    reward_record = AgentReward(
    user_id=current_user.id,
    career_id=career.id,
    feedback_id=feedback.id,
    reward=reward,
    )
    db.add(reward_record)
    db.commit()
    update_linucb_reward(career.id, reward)
    
    return {
        "message": "Feedback submitted successfully",
        "feedback_id": feedback.id,
        "career_id": feedback.career_id,
        "rating": feedback.rating,
        "completed_steps": completed_steps,
        "total_steps": total_steps,
        "reward": reward,
    }


@app.get("/feedback")
def get_my_feedback(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    feedbacks = (
        db.query(StudentFeedback)
        .filter(StudentFeedback.user_id == current_user.id)
        .order_by(StudentFeedback.created_at.desc())
        .all()
    )

    return [
        {
            "id": item.id,
            "career_id": item.career_id,
            "rating": item.rating,
            "comment": item.comment,
            "created_at": item.created_at,
        }
        for item in feedbacks
    ]

@app.get("/agent/reward-history")
def get_agent_reward_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rewards = (
        db.query(AgentReward)
        .filter(AgentReward.user_id == current_user.id)
        .order_by(AgentReward.created_at.desc())
        .all()
    )

    return {
        "user_id": current_user.id,
        "total_rewards": len(rewards),
        "reward_history": [
            {
                "career_id": item.career_id,
                "feedback_id": item.feedback_id,
                "reward": item.reward,
                "created_at": item.created_at,
            }
            for item in rewards
        ],
    }

@app.get("/dashboard")
def get_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # 1. Student profile
    profile = db.query(StudentProfile).filter(
        StudentProfile.user_id == current_user.id
    ).first()

    # 2. Student skills
    student_records = db.query(StudentSkill).filter(
        StudentSkill.user_id == current_user.id
    ).all()

    student_skills = {
        item.name.strip().lower(): item.proficiency
        for item in student_records
    }

    # 3. Career recommendations
    careers = db.query(Career).all()
    career_data = []

    
    for career in careers:
        required = {}

        for item in career.required_skills:
            required[item.skill_name] = item.importance

        career_data.append({
            "id": career.id,
            "career_id": career.id,
            "title": career.title,
            "description": career.description or "",
            "required_skills": required,
        })


    recommendations = rank_careers(student_skills, career_data)

    # 4. Roadmap progress for this student
    total_steps = db.query(RoadmapStep).count()

    completed_steps = db.query(RoadmapProgress).filter(
        RoadmapProgress.user_id == current_user.id,
        RoadmapProgress.completed.is_(True),
    ).count()

    progress_percentage = (
        round(completed_steps / total_steps * 100)
        if total_steps > 0 else 0
    )

    # 5. Feedback count
    total_feedback = db.query(StudentFeedback).filter(
        StudentFeedback.user_id == current_user.id
    ).count()

    # 6. Skill gap summary for the top recommendation
    skill_gap = {
        "strong_skills": [],
        "partial_skills": [],
        "missing_skills": [],
    }

    if recommendations:
        top_career = recommendations[0]
        missing = top_career.get("missing_skills", [])

        skill_gap = {
            "strong_skills": top_career.get("strong_skills", []),
            "partial_skills": top_career.get("partial_skills", []),
            "missing_skills": missing,
            "related_skills_worth_learning": suggest_related_skills_for_missing(
                missing_skills=missing,
                known_skills=list(student_skills.keys()),
                target_role=top_career.get("career") or top_career.get("title"),
                top_k=6,
            ),
        }

    return {
        "student": {
            "id": current_user.id,
            "username": current_user.username,
            "profile": {
                            "full_name": profile.full_name if profile else None,
                            "college": profile.college if profile else None,
                            "year_of_study": profile.year_of_study if profile else None,
                            "target_role": profile.target_role if profile else None,
                            "interests": profile.interests if profile else None,
                            "weekly_availability": profile.weekly_availability if profile else None,
                        },
                    },
        "statistics": {
            "total_skills": len(student_records),
            "completed_roadmap_steps": completed_steps,
            "total_roadmap_steps": total_steps,
            "roadmap_progress_percentage": progress_percentage,
            "total_feedback": total_feedback,
        },
        "top_recommendation": recommendations[0] if recommendations else None,
        "all_recommendations": recommendations,
        "skill_gap": skill_gap,
        "gamification": get_gamification_overview(db, current_user),
    }

class ProjectRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    technologies: str = ""
    skills: str = ""


@app.get("/projects")
def get_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    projects = (
        db.query(Project)
        .filter(Project.user_id == current_user.id)
        .order_by(Project.created_at.desc())
        .all()
    )

    return [
        {
            "id": project.id,
            "title": project.title,
            "description": project.description,
            "technologies": project.technologies,
            "skills": project.skills,
        }
        for project in projects
    ]


@app.post("/projects", status_code=201)
def create_project(
    data: ProjectRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = Project(
        user_id=current_user.id,
        title=data.title.strip(),
        description=data.description,
        technologies=data.technologies,
        skills=data.skills,
    )

    db.add(project)
    db.commit()
    db.refresh(project)

    return {
        "message": "Project created successfully",
        "id": project.id,
        "title": project.title,
    }


@app.put("/projects/{project_id}")
def update_project(
    project_id: int,
    data: ProjectRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(Project)
        .filter(
            Project.id == project_id,
            Project.user_id == current_user.id,
        )
        .first()
    )

    if project is None:
        raise HTTPException(
            status_code=404,
            detail="Project not found",
        )

    project.title = data.title.strip()
    project.description = data.description
    project.technologies = data.technologies
    project.skills = data.skills

    db.commit()
    db.refresh(project)

    return {"message": "Project updated successfully"}


@app.delete("/projects/{project_id}")
def delete_project(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(Project)
        .filter(
            Project.id == project_id,
            Project.user_id == current_user.id,
        )
        .first()
    )

    if project is None:
        raise HTTPException(
            status_code=404,
            detail="Project not found",
        )

    db.delete(project)
    db.commit()

# ================= OPPORTUNITIES API =================

@app.get("/opportunities")
def get_opportunities(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    opportunities = db.query(Opportunity).order_by(
        Opportunity.created_at.desc()
    ).all()

    saved_ids = {
        item.opportunity_id
        for item in db.query(OpportunityBookmark)
        .filter(OpportunityBookmark.user_id == current_user.id)
        .all()
    }

    student_skills = {
        s.name.strip().lower()
        for s in db.query(StudentSkill).filter(StudentSkill.user_id == current_user.id).all()
    }

    results = []
    for item in opportunities:
        req_skills = [
            skill.strip()
            for skill in (item.skills or "").split(",")
            if skill.strip()
        ]
        matched = [s for s in req_skills if s.lower() in student_skills]
        missing = [s for s in req_skills if s.lower() not in student_skills]
        match_score = (
            round((len(matched) / len(req_skills)) * 100)
            if req_skills else 50
        )

        results.append({
            "id": item.id,
            "title": item.title,
            "company": item.company,
            "type": item.type,
            "location": getattr(item, "location", "Remote") or "Remote",
            "salary": getattr(item, "salary", "") or "Competitive Tech Pay",
            "deadline": getattr(item, "deadline", "") or "Active Posting",
            "description": item.description,
            "skills": req_skills,
            "matched_skills": matched,
            "missing_skills": missing,
            "match_score": match_score,
            "application_url": item.application_url or "",
            "is_bookmarked": item.id in saved_ids,
        })

    return results

@app.post("/opportunities/sync-real")
def sync_opportunities_api(
    fetch_live: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        count = sync_real_opportunities(db, fetch_live=fetch_live)
        return {
            "message": f"Successfully synced {count} real opportunities with verified live application links.",
            "count": count
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to sync opportunities: {str(e)}")


@app.get("/opportunities/saved")
def get_saved_opportunities(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    bookmarks = (
        db.query(OpportunityBookmark)
        .filter(OpportunityBookmark.user_id == current_user.id)
        .all()
    )

    saved_ids = [item.opportunity_id for item in bookmarks]

    return db.query(Opportunity).filter(
        Opportunity.id.in_(saved_ids)
    ).all() if saved_ids else []


@app.post("/opportunities/{opportunity_id}/bookmark")
def add_bookmark(
    opportunity_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    opportunity = db.query(Opportunity).filter(
        Opportunity.id == opportunity_id
    ).first()

    if opportunity is None:
        raise HTTPException(status_code=404, detail="Opportunity not found")

    existing = db.query(OpportunityBookmark).filter(
        OpportunityBookmark.user_id == current_user.id,
        OpportunityBookmark.opportunity_id == opportunity_id,
    ).first()

    if existing:
        return {"message": "Already bookmarked"}

    bookmark = OpportunityBookmark(
        user_id=current_user.id,
        opportunity_id=opportunity_id,
    )

    db.add(bookmark)
    db.commit()

    return {"message": "Opportunity bookmarked successfully"}


@app.delete("/opportunities/{opportunity_id}/bookmark")
def remove_bookmark(
    opportunity_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    bookmark = db.query(OpportunityBookmark).filter(
        OpportunityBookmark.user_id == current_user.id,
        OpportunityBookmark.opportunity_id == opportunity_id,
    ).first()

    if bookmark is None:
        raise HTTPException(status_code=404, detail="Bookmark not found")

    db.delete(bookmark)
    db.commit()

    return {"message": "Bookmark removed successfully"}
@app.post("/admin/opportunities")
def add_opportunity(
    title: str,
    company: str,
    type: str,
    description: str = "",
    skills: str = "",
    application_url: str = "",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    opportunity = Opportunity(
        title=title,
        company=company,
        type=type,
        description=description,
        skills=skills,
        application_url=application_url
    )

    db.add(opportunity)
    db.commit()
    db.refresh(opportunity)

    return {"message": "Opportunity added", "id": opportunity.id}


@app.put("/admin/opportunities/{opportunity_id}")
def update_opportunity(
    opportunity_id: int,
    title: str,
    company: str,
    type: str,
    description: str = "",
    skills: str = "",
    application_url: str = "",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    opportunity = db.query(Opportunity).filter(
        Opportunity.id == opportunity_id
    ).first()

    if not opportunity:
        raise HTTPException(status_code=404, detail="Opportunity not found")

    opportunity.title = title
    opportunity.company = company
    opportunity.type = type
    opportunity.description = description
    opportunity.skills = skills
    opportunity.application_url = application_url

    db.commit()

    return {"message": "Opportunity updated"}


@app.delete("/admin/opportunities/{opportunity_id}")
def delete_opportunity(
    opportunity_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    opportunity = db.query(Opportunity).filter(
        Opportunity.id == opportunity_id
    ).first()

    if not opportunity:
        raise HTTPException(status_code=404, detail="Opportunity not found")

    db.delete(opportunity)
    db.commit()

    return {"message": "Opportunity deleted"}
@app.get("/agent/action-history")
def get_agent_action_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    actions = (
        db.query(AgentAction)
        .filter(AgentAction.user_id == current_user.id)
        .order_by(AgentAction.created_at.desc())
        .limit(20)
        .all()
    )

    return [
        {
            "id": action.id,
            "action_type": action.action_type,
            "context": json.loads(action.context_json or "{}"),
            "explanation": action.explanation,
            "policy_name": action.policy_name,
            "reward": action.reward,
            "created_at": action.created_at,
        }
        for action in actions
    ]

# ================= AI AGENT API =================

@app.post("/agent/chat")
def agent_chat_endpoint(
    data: AgentChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return chat_with_agent(
            message=data.message,
            user=current_user,
            db=db
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI Agent error: {str(e)}")

@app.post("/agent/action")
def agent_action_endpoint(
    data: AgentActionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return execute_autonomous_action(
            action_type=data.action_type,
            params=data.params,
            user=current_user,
            db=db
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI Agent action error: {str(e)}")

@app.get("/agent/state")
def agent_state_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return get_agent_state(user=current_user, db=db)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI Agent state error: {str(e)}")

@app.post("/agent/feedback")
def agent_feedback_endpoint(
    data: AgentFeedbackRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return record_student_reward(
            user=current_user,
            career_id=data.career_id,
            rating=data.rating,
            comment=data.comment,
            db=db
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Feedback error: {str(e)}")


@app.post("/agent/voice-interview")
async def agent_voice_interview_endpoint(
    question: str = Form(..., min_length=1),
    target_role: str = Form(default=""),
    duration_seconds: float = Form(default=0.0),
    transcript: str = Form(default=""),
    audio: UploadFile | None = File(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        audio_bytes = await audio.read() if audio is not None else None
        mime_type = audio.content_type if audio and audio.content_type else "audio/mp4"
        return evaluate_voice_interview(
            question=question,
            user=current_user,
            db=db,
            audio_bytes=audio_bytes,
            audio_mime_type=mime_type,
            duration_seconds=duration_seconds,
            target_role_override=target_role,
            transcript=transcript,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Voice interview evaluation error: {str(e)}")


# ================= GAMIFICATION & WHAT-IF API =================


class MissionCompleteRequest(BaseModel):
    mission_key: str = Field(min_length=1, max_length=120)


class SkillTreeMilestoneRequest(BaseModel):
    milestone_key: str = Field(min_length=1, max_length=120)
    completed: bool = True


class ProjectArenaProgressRequest(BaseModel):
    project_slug: str = Field(min_length=1, max_length=120)
    status: str = Field(min_length=1, max_length=30)
    notes: str = ""
    add_to_portfolio: bool = False


class LeaderboardOptInRequest(BaseModel):
    opt_in: bool
    display_alias: str = Field(default="", max_length=80)


class WhatIfSimulateRequest(BaseModel):
    skills: list[str] = Field(default_factory=list)
    query: str = Field(default="", max_length=500)
    target_career: str = Field(default="", max_length=120)


@app.get("/api/gamification/overview")
def gamification_overview_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_gamification_overview(db, current_user)


@app.get("/api/gamification/missions")
def gamification_missions_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return build_personalized_missions(db, current_user)


@app.post("/api/gamification/missions/complete")
def gamification_mission_complete_endpoint(
    data: MissionCompleteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return complete_mission(db, current_user, data.mission_key)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.get("/api/gamification/achievements")
def gamification_achievements_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    overview = get_gamification_overview(db, current_user)
    return {
        "level": overview["level"],
        "title": overview["title"],
        "total_xp": overview["total_xp"],
        "unlocked_count": overview["achievements_unlocked_count"],
        "total_count": overview["achievements_total_count"],
        "achievements": overview["achievements"],
        "levels": overview["levels"],
        "recent_xp": overview["recent_xp"],
    }


@app.get("/api/gamification/skill-tree")
def gamification_skill_tree_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_skill_tree_data(db, current_user)


@app.post("/api/gamification/skill-tree/milestone")
def gamification_skill_tree_milestone_endpoint(
    data: SkillTreeMilestoneRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return toggle_skill_tree_milestone(
            db, current_user, data.milestone_key, data.completed
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.get("/api/gamification/projects")
def gamification_projects_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_project_arena_data(db, current_user)


@app.post("/api/gamification/projects/progress")
def gamification_project_progress_endpoint(
    data: ProjectArenaProgressRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return update_project_arena_progress(
            db=db,
            user=current_user,
            project_slug=data.project_slug,
            status=data.status,
            notes=data.notes,
            add_to_portfolio=data.add_to_portfolio,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/gamification/leaderboard")
def gamification_leaderboard_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_leaderboard_data(db, current_user)


@app.put("/api/gamification/leaderboard/opt-in")
def gamification_leaderboard_opt_in_endpoint(
    data: LeaderboardOptInRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return set_leaderboard_opt_in(
        db=db,
        user=current_user,
        opt_in=data.opt_in,
        display_alias=data.display_alias,
    )


@app.post("/api/what-if/simulate")
def what_if_simulate_endpoint(
    data: WhatIfSimulateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return simulate_what_if(
        db=db,
        user=current_user,
        hypothetical_skills=data.skills,
        query_text=data.query,
        target_career=data.target_career,
    )