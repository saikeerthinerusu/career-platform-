import json
import sys

sys.stdout.reconfigure(encoding='utf-8')

from database import get_db
from models import User, Career
from main import (
    home,
    get_all_careers,
    get_roadmap,
    generate_custom_roadmap,
    get_opportunities,
    agent_chat_endpoint,
    agent_action_endpoint,
    agent_state_endpoint,
    AgentChatRequest,
    AgentActionRequest,
    CustomRoadmapRequest,
)

def run_tests():
    print("=== 1. Testing Home / Root ===")
    res = home()
    print("Home response:", res)

    print("\n=== 2. Loading Test User & DB Session ===")
    db_gen = get_db()
    db = next(db_gen)
    user = db.query(User).first()
    assert user is not None, "Test user not found!"
    print(f"Test user: '{user.username}' (id: {user.id})")

    print("\n=== 3. Testing Careers Catalog ===")
    careers = get_all_careers(db=db, current_user=user)
    print(f"Total careers catalog count: {len(careers)}")
    assert len(careers) >= 3, "Careers count should be at least 3!"
    for c in careers[:3]:
        print(f"  - [{c['id']}] {c['title']}")

    print("\n=== 4. Testing Dynamic Learning Roadmap ===")
    sample_career = careers[0]
    roadmap_resp = get_roadmap(career_id=sample_career["id"], current_user=user, db=db)
    print(f"Roadmap Career: {roadmap_resp['career']}")
    print(f"Total Steps: {roadmap_resp['total_steps']}, Completed: {roadmap_resp['completed_steps']}, Progress: {roadmap_resp['progress_percentage']}%")
    print(f"AI Guidance: {roadmap_resp['ai_guidance']}")
    assert len(roadmap_resp['roadmap']) > 0, "Roadmap should have steps!"
    print(f"Step 1: [{roadmap_resp['roadmap'][0]['stage']}] {roadmap_resp['roadmap'][0]['title']}")
    print(f"Project Task: {roadmap_resp['roadmap'][0]['project_task']}")
    print(f"Resources: {roadmap_resp['roadmap'][0]['resources']}")

    print("\n=== 5. Testing Custom Dynamic Roadmap Generation ===")
    custom_resp = generate_custom_roadmap(
        data=CustomRoadmapRequest(career_title="Cloud DevOps Engineer"),
        current_user=user,
        db=db
    )
    print(f"Custom Dynamic Roadmap: '{custom_resp['career']}' ({custom_resp['total_steps']} steps)")
    assert custom_resp['total_steps'] > 0

    print("\n=== 6. Testing Real Opportunities with Real Data ===")
    opps = get_opportunities(current_user=user, db=db)
    print(f"Total Real Opportunities: {len(opps)}")
    assert len(opps) > 0, "Opportunities should not be empty!"
    sample = opps[0]
    print(f"Real Opportunity Sample:")
    print(f"  Title: {sample['title']}")
    print(f"  Company: {sample['company']}")
    print(f"  Location: {sample['location']}")
    print(f"  Salary: {sample['salary']}")
    print(f"  Apply URL: {sample['application_url']}")
    print(f"  Match Score: {sample['match_score']}%")
    print(f"  Matched Skills: {sample['matched_skills']}")
    assert sample['application_url'] != "", "Application URL must be present!"

    print("\n=== 7. Testing AI Agent Chat ===")
    chat_resp = agent_chat_endpoint(
        data=AgentChatRequest(message="What skills should I learn next for an AI Engineer role?"),
        current_user=user,
        db=db
    )
    print("AI Agent Source:", chat_resp["source"])
    print("AI Agent Reply snippet:\n", chat_resp["reply"][:250], "...")
    print("Suggested Actions:", chat_resp["suggested_actions"])

    print("\n=== 8. Testing AI Agent Autonomous Actions ===")
    audit_resp = agent_action_endpoint(
        data=AgentActionRequest(action_type="career_audit", params={"target_role": "AI Engineer"}),
        current_user=user,
        db=db
    )
    print("Career Audit Status:", audit_resp["status"])
    audit_data = audit_resp["data"]
    print(f"  Target: {audit_data['target_role']} | Fit Score: {audit_data['fit_score']}% | Readiness: {audit_data['readiness_level']}")
    print(f"  30-Day Plan: {audit_data['action_plan_30_days']}")

    interview_resp = agent_action_endpoint(
        data=AgentActionRequest(action_type="technical_interview_prep", params={"target_role": "Backend Developer"}),
        current_user=user,
        db=db
    )
    print(f"Generated {len(interview_resp['data'])} mock technical interview questions.")

    print("\n=== 9. Testing AI Agent State & Intelligence Overview ===")
    state = agent_state_endpoint(current_user=user, db=db)
    print(f"Agent State: {state['agent_name']} | Status: {state['status']}")
    print(f"Policy: {state['policy']} | Readiness: {state['readiness_score']}%")

    db.close()
    db_gen.close()

    print("\n" + "=" * 65)
    print(" ALL BACKEND INTEGRATION TESTS PASSED WITH 100% SUCCESS!")
    print("=" * 65)

if __name__ == "__main__":
    run_tests()
