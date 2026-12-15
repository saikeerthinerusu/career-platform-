from datetime import datetime

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(80), unique=True, nullable=False, index=True)
    email = Column(String(150), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)

    profile = relationship(
        "StudentProfile",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    skills = relationship(
        "StudentSkill",
        back_populates="user",
        cascade="all, delete-orphan",
    )


class StudentProfile(Base):
    __tablename__ = "student_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"),
        unique=True, nullable=False
    )
    full_name = Column(String(120), default="")
    college = Column(String(200), default="")
    year_of_study = Column(Integer, nullable=True)
    target_role = Column(String(120), default="")
    interests = Column(Text, default="")
    weekly_availability = Column(Integer, default=5)

    user = relationship("User", back_populates="profile")


class StudentSkill(Base):
    __tablename__ = "student_skills"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    name = Column(String(100), nullable=False)
    proficiency = Column(Integer, default=1)
    verification_status = Column(String(20), default="self-rated")

    user = relationship("User", back_populates="skills")


class Career(Base):
    __tablename__ = "careers"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(120), unique=True, nullable=False)
    description = Column(Text, default="")

    required_skills = relationship(
        "CareerSkill",
        back_populates="career",
        cascade="all, delete-orphan",
    )


class CareerSkill(Base):
    __tablename__ = "career_skills"

    id = Column(Integer, primary_key=True, index=True)
    career_id = Column(
        Integer, ForeignKey("careers.id", ondelete="CASCADE"),
        nullable=False
    )
    skill_name = Column(String(100), nullable=False)
    importance = Column(Float, default=1.0)

    career = relationship("Career", back_populates="required_skills")


class RoadmapStep(Base):
    __tablename__ = "roadmap_steps"

    id = Column(Integer, primary_key=True, index=True)
    career_id = Column(
        Integer, ForeignKey("careers.id", ondelete="CASCADE"),
        nullable=False
    )
    title = Column(String(200), nullable=False)
    description = Column(Text, default="")
    order_number = Column(Integer, default=1)
    prerequisite_step_id = Column(
        Integer, ForeignKey("roadmap_steps.id"), nullable=True
    )
    stage = Column(String(100), default="Phase 1: Foundations")
    estimated_duration = Column(String(50), default="1-2 Weeks")
    difficulty = Column(String(30), default="Beginner")
    skills = Column(Text, default="")
    resources_json = Column(Text, default="[]")
    project_task = Column(Text, default="")


class RoadmapProgress(Base):
    __tablename__ = "roadmap_progress"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    step_id = Column(
        Integer, ForeignKey("roadmap_steps.id", ondelete="CASCADE"),
        nullable=False
    )
    completed = Column(Boolean, default=False)
    completed_at = Column(DateTime, nullable=True)


class StudentFeedback(Base):
    __tablename__ = "student_feedback"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    career_id = Column(
        Integer, ForeignKey("careers.id", ondelete="CASCADE"),
        nullable=False
    )
    rating = Column(Integer, nullable=False)
    comment = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class AgentAction(Base):
    __tablename__ = "agent_actions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    action_type = Column(String(80), nullable=False)
    context_json = Column(Text, default="{}")
    explanation = Column(Text, default="")
    policy_name = Column(String(40), default="rules")
    reward = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class AgentReward(Base):
    __tablename__ = "agent_rewards"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    career_id = Column(
        Integer,
        ForeignKey("careers.id", ondelete="CASCADE"),
        nullable=False
    )
    feedback_id = Column(
        Integer,
        ForeignKey("student_feedback.id", ondelete="CASCADE"),
        nullable=False
    )
    reward = Column(Float, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
class Project(Base):
    __tablename__ = "student_projects"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    title = Column(String(200), nullable=False)
    description = Column(Text, default="")
    technologies = Column(Text, default="")
    skills = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )
    
class Opportunity(Base):
    __tablename__ = "opportunities"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    company = Column(String(150), nullable=False)
    type = Column(String(30), nullable=False)
    description = Column(Text, default="")
    skills = Column(Text, default="")
    application_url = Column(String(500), default="")
    location = Column(String(120), default="Remote")
    salary = Column(String(100), default="")
    deadline = Column(String(100), default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class OpportunityBookmark(Base):
    __tablename__ = "opportunity_bookmarks"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    opportunity_id = Column(
        Integer,
        ForeignKey("opportunities.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    created_at = Column(DateTime, default=datetime.utcnow)


class GamificationProfile(Base):
    __tablename__ = "gamification_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    total_xp = Column(Integer, default=0, nullable=False)
    current_streak = Column(Integer, default=0, nullable=False)
    longest_streak = Column(Integer, default=0, nullable=False)
    last_active_date = Column(String(20), nullable=True)
    leaderboard_opt_in = Column(Boolean, default=False, nullable=False)
    display_alias = Column(String(80), default="")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class XPTransaction(Base):
    __tablename__ = "xp_transactions"
    __table_args__ = (
        UniqueConstraint("user_id", "action_key", name="uq_xp_user_action"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    action_key = Column(String(160), nullable=False)
    action_type = Column(String(60), nullable=False)
    xp_amount = Column(Integer, nullable=False)
    description = Column(String(255), default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class UserAchievement(Base):
    __tablename__ = "user_achievements"
    __table_args__ = (
        UniqueConstraint("user_id", "achievement_key", name="uq_user_achievement"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    achievement_key = Column(String(80), nullable=False)
    title = Column(String(120), nullable=False)
    description = Column(String(255), default="")
    icon = Column(String(40), default="award")
    xp_reward = Column(Integer, default=0)
    unlocked_at = Column(DateTime, default=datetime.utcnow)


class MissionProgress(Base):
    __tablename__ = "mission_progress"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "mission_key", "period_key", name="uq_user_mission_period"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    mission_key = Column(String(120), nullable=False)
    title = Column(String(200), nullable=False)
    category = Column(String(40), default="daily")
    difficulty = Column(String(30), default="Easy")
    xp_reward = Column(Integer, default=30)
    completed = Column(Boolean, default=False)
    completed_at = Column(DateTime, nullable=True)
    period_key = Column(String(30), nullable=False)


class ProjectProgress(Base):
    __tablename__ = "project_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "project_slug", name="uq_user_project_slug"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    project_slug = Column(String(120), nullable=False)
    title = Column(String(200), nullable=False)
    category = Column(String(40), default="Beginner")
    status = Column(String(30), default="not_started")
    notes = Column(Text, default="")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class SkillMilestoneProgress(Base):
    __tablename__ = "skill_milestone_progress"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "milestone_key", name="uq_user_skill_milestone"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    milestone_key = Column(String(120), nullable=False)
    skill_name = Column(String(120), nullable=False)
    completed = Column(Boolean, default=False)
    completed_at = Column(DateTime, nullable=True)
