import json
from datetime import datetime
from sqlalchemy.orm import Session
from models import Career, CareerSkill, StudentSkill, StudentProfile, RoadmapStep, RoadmapProgress, User

# Dynamic Curriculum Templates by Domain / Role Keyword
CAREER_CURRICULUM_BLUEPRINTS = {
    "frontend": [
        {
            "stage": "Phase 1: Modern Web Foundations & Semantic UI",
            "title": "Master Semantic HTML5, Responsive CSS3 & Modern Layouts",
            "duration": "1-2 Weeks",
            "difficulty": "Beginner",
            "skills": ["HTML", "CSS", "Responsive Design", "Flexbox", "CSS Grid"],
            "description": "Establish rock-solid UI foundations using modern semantic HTML, advanced CSS Flexbox, Grid, and mobile-first responsive architecture.",
            "project_task": "Build a responsive, accessible SaaS landing page with dark/light theme switching and fluid typography.",
            "resources": [
                {"name": "MDN Web Docs: HTML & CSS", "url": "https://developer.mozilla.org/en-US/docs/Learn"},
                {"name": "CSS Tricks: A Complete Guide to Flexbox", "url": "https://css-tricks.com/snippets/css/a-guide-to-flexbox/"},
                {"name": "web.dev: Learn Responsive Design", "url": "https://web.dev/learn/design/"}
            ]
        },
        {
            "stage": "Phase 2: JavaScript Mastery & Asynchronous Programming",
            "title": "Modern JavaScript (ES6+), DOM Manipulation & Async/Await",
            "duration": "2-3 Weeks",
            "difficulty": "Intermediate",
            "skills": ["JavaScript", "ES6+", "DOM", "Async/Await", "REST APIs"],
            "description": "Deep-dive into modern JavaScript closures, event loop, Promises, Fetch API, array transformations, and modular code architecture.",
            "project_task": "Build an interactive, asynchronous Stock & Crypto tracker with live search, caching in localStorage, and interactive charts.",
            "resources": [
                {"name": "JavaScript.info: The Modern JavaScript Tutorial", "url": "https://javascript.info/"},
                {"name": "MDN: Asynchronous JavaScript", "url": "https://developer.mozilla.org/en-US/docs/Learn/JavaScript/Asynchronous"},
                {"name": "FreeCodeCamp JavaScript Algorithms", "url": "https://www.freecodecamp.org/learn/javascript-algorithms-and-data-structures/"}
            ]
        },
        {
            "stage": "Phase 3: React Ecosystem & Component State Architecture",
            "title": "React 19+, Hooks, State Management & Routing",
            "duration": "3-4 Weeks",
            "difficulty": "Intermediate",
            "skills": ["React", "JSX", "Hooks", "React Router", "Zustand"],
            "description": "Build single-page applications with reusable component hierarchies, custom hooks, performant state management, and declarative client-side routing.",
            "project_task": "Develop a multi-tenant Kanban Project Management application with drag-and-drop, persistent state, and filtering.",
            "resources": [
                {"name": "Official React Documentation", "url": "https://react.dev/"},
                {"name": "React Router Quick Start", "url": "https://reactrouter.com/"},
                {"name": "Zustand State Management Guide", "url": "https://zustand-demo.pmnd.rs/"}
            ]
        },
        {
            "stage": "Phase 4: TypeScript, Performance Optimization & Testing",
            "title": "TypeScript Integration, Web Vitals & Unit/Integration Testing",
            "duration": "2-3 Weeks",
            "difficulty": "Advanced",
            "skills": ["TypeScript", "Vitest", "Testing Library", "Web Vitals", "Lighthouse"],
            "description": "Add strict type safety with TypeScript, write robust unit and integration tests with Vitest/Testing Library, and optimize Core Web Vitals.",
            "project_task": "Refactor a React application to TypeScript with 90%+ test coverage and a perfect 100 Google Lighthouse score.",
            "resources": [
                {"name": "TypeScript Official Handbook", "url": "https://www.typescriptlang.org/docs/handbook/intro.html"},
                {"name": "Testing Library Documentation", "url": "https://testing-library.com/"},
                {"name": "web.dev: Optimize Core Web Vitals", "url": "https://web.dev/vitals/"}
            ]
        },
        {
            "stage": "Phase 5: Production Capstone, CI/CD & Career Readiness",
            "title": "Full-Featured Production Web App & Technical Interview Preparation",
            "duration": "3-4 Weeks",
            "difficulty": "Advanced",
            "skills": ["Git", "CI/CD", "Vercel", "Tailwind CSS", "Frontend Architecture"],
            "description": "Architect an end-to-end production-grade frontend portfolio project deployed via automated CI/CD pipelines, complete with system design and frontend coding interview preparation.",
            "project_task": "Deploy a complete E-Commerce or Social Analytics Dashboard with authentication, real-time notifications, and full responsive design.",
            "resources": [
                {"name": "GreatFrontend: Frontend System Design", "url": "https://www.greatfrontend.com/"},
                {"name": "Frontend Masters: Complete Guide", "url": "https://frontendmasters.com/guides/"},
                {"name": "GitHub Actions for Automated Deployment", "url": "https://docs.github.com/en/actions"}
            ]
        }
    ],

    "backend": [
        {
            "stage": "Phase 1: Backend Language Fundamentals & Clean Code",
            "title": "Advanced Python / Core Language & Data Structures",
            "duration": "2 Weeks",
            "difficulty": "Beginner",
            "skills": ["Python", "Object-Oriented Programming", "Data Structures", "Git"],
            "description": "Master server-side programming principles, object-oriented design, error handling, modular packaging, and Git version control workflows.",
            "project_task": "Build a command-line developer productivity tool with automated file parsing, logging, and unit tests.",
            "resources": [
                {"name": "Real Python: Python 3 Basics & Best Practices", "url": "https://realpython.com/"},
                {"name": "Refactoring Guru: Design Patterns", "url": "https://refactoring.guru/design-patterns"},
                {"name": "Pro Git Book (Free)", "url": "https://git-scm.com/book/en/v2"}
            ]
        },
        {
            "stage": "Phase 2: Relational Databases & ORM Architecture",
            "title": "Relational Database Design, SQL Query Optimization & SQLAlchemy",
            "duration": "2-3 Weeks",
            "difficulty": "Intermediate",
            "skills": ["SQL", "PostgreSQL", "SQLAlchemy", "Database Indexing", "Transactions"],
            "description": "Design normalized relational schemas, write high-performance complex SQL queries, manage database migrations (Alembic), and enforce ACID transactions.",
            "project_task": "Design and benchmark a scalable database schema for a high-traffic inventory and order-processing platform.",
            "resources": [
                {"name": "Use The Index, Luke: SQL Indexing Guide", "url": "https://use-the-index-luke.com/"},
                {"name": "PostgreSQL Official Documentation", "url": "https://www.postgresql.org/docs/"},
                {"name": "SQLAlchemy 2.0 Tutorial", "url": "https://docs.sqlalchemy.org/en/20/tutorial/"}
            ]
        },
        {
            "stage": "Phase 3: High-Performance REST APIs & Authentication",
            "title": "FastAPI / Node Framework, JWT Security & Middleware",
            "duration": "3 Weeks",
            "difficulty": "Intermediate",
            "skills": ["FastAPI", "REST APIs", "JWT", "OAuth2", "Pydantic", "API Security"],
            "description": "Build asynchronous RESTful microservices with automated documentation (OpenAPI), role-based access control (RBAC), and robust data validation.",
            "project_task": "Build a secure Multi-Tenant REST API with JWT authentication, rate limiting, and automated Swagger/OpenAPI documentation.",
            "resources": [
                {"name": "FastAPI Official Documentation", "url": "https://fastapi.tiangolo.com/"},
                {"name": "OWASP API Security Top 10", "url": "https://owasp.org/www-project-api-security/"},
                {"name": "RESTful API Design Best Practices", "url": "https://restfulapi.net/"}
            ]
        },
        {
            "stage": "Phase 4: Caching, Message Queues & Distributed Systems",
            "title": "Redis Caching, Celery Background Tasks & Microservices",
            "duration": "2-3 Weeks",
            "difficulty": "Advanced",
            "skills": ["Redis", "Celery", "Microservices", "Docker", "Event-Driven Architecture"],
            "description": "Implement caching layers to achieve sub-10ms response times, offload heavy compute tasks to asynchronous message queues, and containerize services with Docker.",
            "project_task": "Build an asynchronous video/image processing service that accepts file uploads, processes them in workers, and notifies via WebSockets.",
            "resources": [
                {"name": "Redis University (Free Courses)", "url": "https://university.redis.com/"},
                {"name": "Docker Getting Started Guide", "url": "https://docs.docker.com/get-started/"},
                {"name": "System Design Primer by Donne Martin", "url": "https://github.com/donnemartin/system-design-primer"}
            ]
        },
        {
            "stage": "Phase 5: Cloud Deployment, System Design & Technical Interviews",
            "title": "Cloud Infrastructure, Observability & Backend System Design",
            "duration": "3-4 Weeks",
            "difficulty": "Advanced",
            "skills": ["AWS", "CI/CD", "Monitoring", "System Design", "Docker Compose"],
            "description": "Deploy distributed backend services to AWS/GCP, configure centralized logging and health checks, and master backend scalability interview questions.",
            "project_task": "Deploy a containerized microservices application on AWS with automated GitHub Actions CI/CD and Prometheus health monitoring.",
            "resources": [
                {"name": "AWS Free Tier Hands-On Labs", "url": "https://aws.amazon.com/getting-started/"},
                {"name": "System Design Interview Handbook", "url": "https://github.com/checkcheckzz/system-design-interview"},
                {"name": "12-Factor App Methodology", "url": "https://12factor.net/"}
            ]
        }
    ],

    "ai": [
        {
            "stage": "Phase 1: Mathematical Foundations & Scientific Python",
            "title": "Scientific Python (NumPy, Pandas) & Applied Mathematics for AI",
            "duration": "2-3 Weeks",
            "difficulty": "Beginner",
            "skills": ["Python", "NumPy", "Pandas", "Linear Algebra", "Calculus", "Probability"],
            "description": "Master matrix vector operations, gradient descent mathematics, probability distributions, and exploratory data analysis with NumPy and Pandas.",
            "project_task": "Implement Linear Regression and Logistic Regression from scratch using pure NumPy with gradient descent and cost visualization.",
            "resources": [
                {"name": "3Blue1Brown: Essence of Linear Algebra", "url": "https://www.3blue1brown.com/topics/linear-algebra"},
                {"name": "Python for Data Analysis (Wes McKinney)", "url": "https://wesmckinney.com/book/"},
                {"name": "Khan Academy: Multivariable Calculus", "url": "https://www.khanacademy.org/math/multivariable-calculus"}
            ]
        },
        {
            "stage": "Phase 2: Classical Machine Learning & Feature Engineering",
            "title": "Supervised & Unsupervised Learning with Scikit-Learn",
            "duration": "3 Weeks",
            "difficulty": "Intermediate",
            "skills": ["Machine Learning", "Scikit-Learn", "Feature Engineering", "Model Evaluation"],
            "description": "Train, evaluate, and tune algorithms including Random Forests, XGBoost, SVMs, and K-Means. Master cross-validation, precision/recall, and ROC-AUC metrics.",
            "project_task": "Build an end-to-end Customer Churn or Loan Default prediction pipeline with advanced feature engineering and hyperparameter tuning.",
            "resources": [
                {"name": "Scikit-Learn Official User Guide", "url": "https://scikit-learn.org/stable/user_guide.html"},
                {"name": "Coursera: Machine Learning Specialization", "url": "https://www.coursera.org/specializations/machine-learning-introduction"},
                {"name": "Google Machine Learning Crash Course", "url": "https://developers.google.com/machine-learning/crash-course"}
            ]
        },
        {
            "stage": "Phase 3: Deep Learning & Neural Network Architectures",
            "title": "PyTorch Fundamentals, CNNs, Transformers & Embeddings",
            "duration": "3-4 Weeks",
            "difficulty": "Intermediate",
            "skills": ["Deep Learning", "PyTorch", "Neural Networks", "NLP", "Computer Vision"],
            "description": "Construct custom neural network architectures in PyTorch, implement backpropagation, fine-tune transformer models, and train computer vision or NLP classifiers.",
            "project_task": "Build and train a custom sentiment classification or image recognition model in PyTorch and export it via TorchScript/ONNX.",
            "resources": [
                {"name": "Deep Learning with PyTorch (Official Tutorials)", "url": "https://pytorch.org/tutorials/"},
                {"name": "Fast.ai: Practical Deep Learning for Coders", "url": "https://course.fast.ai/"},
                {"name": "Hugging Face NLP Course", "url": "https://huggingface.co/learn/nlp-course"}
            ]
        },
        {
            "stage": "Phase 4: Generative AI, RAG & LLM Application Engineering",
            "title": "LLM Fine-Tuning, Prompt Engineering, Vector DBs & RAG",
            "duration": "3 Weeks",
            "difficulty": "Advanced",
            "skills": ["LLMs", "LangChain", "Vector Databases", "RAG", "Embeddings", "FastAPI"],
            "description": "Build generative AI systems leveraging Retrieval-Augmented Generation (RAG), vector databases (ChromaDB/Pinecone), prompt chaining, and evaluation benchmarks.",
            "project_task": "Develop an Enterprise Document Q&A Agent with semantic chunking, hybrid search in vector storage, citation tracking, and FastAPI integration.",
            "resources": [
                {"name": "LangChain Documentation & Architecture", "url": "https://python.langchain.com/"},
                {"name": "DeepLearning.AI: Short Courses on LLMs & RAG", "url": "https://www.deeplearning.ai/short-courses/"},
                {"name": "Pinecone Vector Search Learning Center", "url": "https://www.pinecone.io/learn/"}
            ]
        },
        {
            "stage": "Phase 5: AI Model Deployment, MLOps & Capstone Portfolio",
            "title": "MLOps, Model Serving, Monitoring & AI Technical Interviews",
            "duration": "3-4 Weeks",
            "difficulty": "Advanced",
            "skills": ["MLOps", "Docker", "Model Deployment", "FastAPI", "Hugging Face"],
            "description": "Deploy AI/LLM models as production microservices, set up latency monitoring, model drift detection, and prepare for AI Engineer system design interviews.",
            "project_task": "Deploy a containerized end-to-end multimodal AI application with live inference API, Docker, and a modern web UI demo.",
            "resources": [
                {"name": "Made With ML: MLOps Course", "url": "https://madewithml.com/"},
                {"name": "Chip Huyen: Designing Machine Learning Systems", "url": "https://github.com/chiphuyen/machine-learning-systems-design"},
                {"name": "Full Stack LLM Bootcamp", "url": "https://fullstackdeeplearning.com/"}
            ]
        }
    ]
}

def determine_curriculum_category(career_title: str) -> str:
    """Classify career title into frontend, backend, or ai domain, or default to matching archetype."""
    title_lower = career_title.lower()
    if any(k in title_lower for k in ["front", "web", "react", "ui", "ux", "mobile", "android", "ios"]):
        return "frontend"
    elif any(k in title_lower for k in ["ai", "machine learning", "ml", "deep learning", "data science", "nlp", "vision", "generative"]):
        return "ai"
    elif any(k in title_lower for k in ["back", "data", "cloud", "devops", "platform", "system", "security", "cyber", "qa", "software", "full"]):
        return "backend"
    return "backend"

def generate_dynamic_roadmap_for_career(
    career_id: int | None,
    career_title: str,
    user: User,
    db: Session,
    force_regenerate: bool = False
) -> dict:
    """
    Dynamically generate a personalized learning roadmap based on:
    1. Target career role requirements
    2. Student's current skills and proficiency levels in the database
    3. Progressive pedagogical milestones with practical tasks and resources
    """
    # 1. Fetch student's existing skills from database
    student_skills_records = (
        db.query(StudentSkill)
        .filter(StudentSkill.user_id == user.id)
        .all()
    )
    student_skills_map = {
        s.name.strip().lower(): s.proficiency
        for s in student_skills_records
    }

    # 2. Fetch student profile availability to customize durations
    profile = (
        db.query(StudentProfile)
        .filter(StudentProfile.user_id == user.id)
        .first()
    )
    weekly_hours = profile.weekly_availability if profile and profile.weekly_availability else 10

    # 3. Choose base curriculum template
    category = determine_curriculum_category(career_title)
    base_steps = CAREER_CURRICULUM_BLUEPRINTS.get(category, CAREER_CURRICULUM_BLUEPRINTS["backend"])

    # 4. Check if career exists in db; if career_id provided, verify
    career = None
    if career_id:
        career = db.query(Career).filter(Career.id == career_id).first()
    if not career:
        career = db.query(Career).filter(Career.title.ilike(f"%{career_title}%")).first()

    real_career_id = career.id if career else (career_id or 1)
    resolved_title = career.title if career else career_title

    # 5. Check if steps are already generated in database for this career
    existing_db_steps = (
        db.query(RoadmapStep)
        .filter(RoadmapStep.career_id == real_career_id)
        .order_by(RoadmapStep.order_number)
        .all()
    )

    # If steps exist and are rich dynamic steps, and force_regenerate is False, use them
    needs_generation = force_regenerate or len(existing_db_steps) < 4 or all(not s.resources_json or s.resources_json == "[]" for s in existing_db_steps)

    if needs_generation and career:
        # Delete old static predefined dummy steps
        db.query(RoadmapStep).filter(RoadmapStep.career_id == real_career_id).delete(synchronize_session=False)
        db.commit()

        # Create new dynamic steps in DB
        created_steps = []
        for idx, template in enumerate(base_steps, start=1):
            step = RoadmapStep(
                career_id=real_career_id,
                title=template["title"],
                description=template["description"],
                order_number=idx,
                stage=template["stage"],
                estimated_duration=template["duration"],
                difficulty=template["difficulty"],
                skills=", ".join(template["skills"]),
                resources_json=json.dumps(template["resources"]),
                project_task=template["project_task"]
            )
            db.add(step)
            created_steps.append(step)
        
        db.commit()
        for step in created_steps:
            db.refresh(step)
        existing_db_steps = created_steps

    # 6. Fetch user progress records
    progress_records = (
        db.query(RoadmapProgress)
        .filter(RoadmapProgress.user_id == user.id)
        .all()
    )
    progress_map = {item.step_id: item.completed for item in progress_records}

    # 7. Dynamically evaluate each step against student's current skills
    roadmap_result = []
    total_completed = 0

    for idx, step in enumerate(existing_db_steps, start=1):
        step_skills = [s.strip().lower() for s in (step.skills or "").split(",") if s.strip()]
        
        # Determine if student already knows this step's skills
        matched_skills = [s for s in step_skills if s in student_skills_map]
        high_proficiency_skills = [s for s in matched_skills if student_skills_map[s] >= 3]

        # A step is considered completed if user explicitly marked it, or has mastered its core skills (proficiency >= 3)
        manually_completed = progress_map.get(step.id, False)
        auto_completed = len(high_proficiency_skills) > 0 and len(high_proficiency_skills) >= len(step_skills) / 2
        
        is_completed = manually_completed or auto_completed
        if is_completed:
            total_completed += 1

        # Determine step dynamic status
        if is_completed:
            status = "completed"
            status_label = "Mastered / Completed"
        elif len(matched_skills) > 0:
            status = "in_progress"
            status_label = "In Progress (Skill Level 1-2)"
        else:
            status = "to_learn"
            status_label = "To Learn"

        try:
            resources = json.loads(step.resources_json or "[]")
        except Exception:
            resources = []

        roadmap_result.append({
            "step_id": step.id,
            "order_number": step.order_number or idx,
            "stage": step.stage or f"Phase {idx}",
            "title": step.title,
            "description": step.description,
            "estimated_duration": step.estimated_duration or "2 Weeks",
            "difficulty": step.difficulty or "Intermediate",
            "skills": [s.strip() for s in (step.skills or "").split(",") if s.strip()],
            "project_task": step.project_task or "Build a practical milestone implementation.",
            "resources": resources,
            "status": status,
            "status_label": status_label,
            "completed": is_completed,
            "manually_checked": manually_completed,
            "auto_mastered": auto_completed and not manually_completed,
            "matched_student_skills": matched_skills,
        })

    completion_percentage = (
        round((total_completed / len(roadmap_result)) * 100)
        if roadmap_result else 0
    )

    # 8. Generate dynamic next-step AI guidance
    next_step = next((s for s in roadmap_result if not s["completed"]), None)
    if next_step:
        ai_guidance = (
            f"Focus on '{next_step['title']}' ({next_step['stage']}). "
            f"You currently have {total_completed} of {len(roadmap_result)} milestones completed ({completion_percentage}%). "
            f"Dedicate ~{weekly_hours} hours this week to complete the task: '{next_step['project_task']}'."
        )
    else:
        ai_guidance = (
            f"Outstanding! You have completed all {len(roadmap_result)} milestones for {resolved_title}! "
            "You are ready for technical interviews and senior project submissions."
        )

    from skillbridge.ml.predictor import suggest_related_skills_for_missing

    missing_roadmap_skills = []
    seen_missing = set()
    for step in roadmap_result:
        if not step["completed"]:
            for s in step.get("skills", []):
                key = s.strip().lower()
                if key and key not in student_skills_map and key not in seen_missing:
                    seen_missing.add(key)
                    missing_roadmap_skills.append(s)

    related_skills_worth_learning = suggest_related_skills_for_missing(
        missing_skills=missing_roadmap_skills,
        known_skills=list(student_skills_map.keys()),
        target_role=resolved_title,
        top_k=8,
    )

    return {
        "career_id": real_career_id,
        "career": resolved_title,
        "category": category,
        "weekly_hours_allocated": weekly_hours,
        "total_steps": len(roadmap_result),
        "completed_steps": total_completed,
        "progress_percentage": completion_percentage,
        "ai_guidance": ai_guidance,
        "related_skills_worth_learning": related_skills_worth_learning,
        "roadmap": roadmap_result
    }
