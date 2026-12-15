"""Pytest suite for gamification, missions, skill tree, project arena, leaderboard, and what-if simulation."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("CAREER_JWT_SECRET", "pytest-gamification-secret-key-32bytes")

from database import Base, get_db  # noqa: E402
from gamification_service import XP_REWARDS, compute_level_info  # noqa: E402
from main import app  # noqa: E402
from models import Career, CareerSkill  # noqa: E402


def test_level_progression_thresholds():
    lvl1 = compute_level_info(0)
    assert lvl1["level"] == 1
    assert lvl1["title"] == "Explorer"
    assert lvl1["next_level"] == 2

    lvl3 = compute_level_info(260)
    assert lvl3["level"] == 3
    assert lvl3["title"] == "Learner"

    lvl8 = compute_level_info(3000)
    assert lvl8["level"] == 8
    assert lvl8["title"] == "Career Champion"
    assert lvl8["progress_percentage"] == 100


@pytest.fixture()
def gamified_client(tmp_path):
    db_file = tmp_path / "test_gamification.db"
    test_engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    # Seed a career so recommendations, missions, and what-if have real DB rows
    db = TestingSessionLocal()
    career = Career(title="AI Engineer", description="Build AI systems")
    db.add(career)
    db.commit()
    db.refresh(career)
    db.add_all([
        CareerSkill(career_id=career.id, skill_name="Python", importance=1.0),
        CareerSkill(career_id=career.id, skill_name="Machine Learning", importance=1.0),
        CareerSkill(career_id=career.id, skill_name="SQL", importance=0.8),
    ])
    db.commit()
    db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as client:
            reg = client.post(
                "/auth/register",
                json={
                    "username": "gamify_student",
                    "email": "gamify@example.com",
                    "password": "StrongPassword123",
                },
            )
            assert reg.status_code == 201
            login = client.post(
                "/auth/login",
                data={"username": "gamify_student", "password": "StrongPassword123"},
            )
            assert login.status_code == 200
            token = login.json()["access_token"]
            yield client, {"Authorization": f"Bearer {token}"}
    finally:
        app.dependency_overrides.clear()


def test_missions_and_no_duplicate_xp(gamified_client):
    client, headers = gamified_client

    missions_res = client.get("/api/gamification/missions", headers=headers)
    assert missions_res.status_code == 200
    missions = missions_res.json()["missions"]
    assert len(missions) >= 4

    first_key = missions[0]["mission_key"]
    expected_xp = missions[0]["xp_reward"]

    done1 = client.post(
        "/api/gamification/missions/complete",
        json={"mission_key": first_key},
        headers=headers,
    )
    assert done1.status_code == 200
    assert done1.json()["awarded"] is True
    assert done1.json()["xp_awarded"] == expected_xp

    # Completing the exact same mission again must NOT duplicate XP
    done2 = client.post(
        "/api/gamification/missions/complete",
        json={"mission_key": first_key},
        headers=headers,
    )
    assert done2.status_code == 200
    assert done2.json()["awarded"] is False
    assert done2.json()["xp_awarded"] == 0


def test_skill_tree_projects_whatif_and_leaderboard_privacy(gamified_client):
    client, headers = gamified_client

    # Skill tree milestone awards XP once and unlocks First Steps achievement
    tree_res = client.get("/api/gamification/skill-tree", headers=headers)
    assert tree_res.status_code == 200
    milestone_key = tree_res.json()["branches"][0]["children"][0]["milestones"][0]["key"]

    ms_res = client.post(
        "/api/gamification/skill-tree/milestone",
        json={"milestone_key": milestone_key, "completed": True},
        headers=headers,
    )
    assert ms_res.status_code == 200
    assert ms_res.json()["xp_awarded"] == XP_REWARDS["skill_milestone"]

    # Project arena completion
    proj_list = client.get("/api/gamification/projects", headers=headers)
    assert proj_list.status_code == 200
    slug = proj_list.json()["projects"][0]["slug"]

    proj_done = client.post(
        "/api/gamification/projects/progress",
        json={"project_slug": slug, "status": "completed", "add_to_portfolio": True},
        headers=headers,
    )
    assert proj_done.status_code == 200
    assert proj_done.json()["xp_awarded"] == XP_REWARDS["project_milestone"]

    # What-If simulation
    sim_res = client.post(
        "/api/what-if/simulate",
        json={"query": "What if I learn Python and SQL?"},
        headers=headers,
    )
    assert sim_res.status_code == 200
    sim_data = sim_res.json()
    assert sim_data["is_estimate"] is True
    assert "Python" in sim_data["skills_gained"]
    assert len(sim_data["estimated_career_impacts"]) >= 1

    # Leaderboard opt-in & privacy (no email exposed)
    opt_res = client.put(
        "/api/gamification/leaderboard/opt-in",
        json={"opt_in": True, "display_alias": "CoderZero"},
        headers=headers,
    )
    assert opt_res.status_code == 200
    assert opt_res.json()["opt_in"] is True

    lb_res = client.get("/api/gamification/leaderboard", headers=headers)
    assert lb_res.status_code == 200
    lb_text = str(lb_res.json())
    assert "gamify@example.com" not in lb_text
    assert "CoderZero" in lb_text
