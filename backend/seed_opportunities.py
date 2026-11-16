
from database import get_db
from models import Opportunity

db_generator = get_db()
db = next(db_generator)

opportunities = [
    {
        "title": "Java Developer",
        "company": "ValueLabs",
        "type": "Job",
        "description": "Develop backend applications and services.",
        "skills": "Java, SQL, Data Structures"
    },
    {
        "title": "AI/ML Intern",
        "company": "Fractal Analytics",
        "type": "Internship",
        "description": "Build and evaluate machine learning models.",
        "skills": "Python, Machine Learning, Statistics"
    },
    {
        "title": "Frontend Developer Intern",
        "company": "Zensar Technologies",
        "type": "Internship",
        "description": "Create responsive web interfaces.",
        "skills": "HTML, CSS, JavaScript, React"
    },
    {
        "title": "Python Developer",
        "company": "Nexora Systems",
        "type": "Job",
        "description": "Develop Python-based applications and APIs.",
        "skills": "Python, Flask, SQL"
    },
    {
        "title": "Data Analyst Intern",
        "company": "AnalyticsEdge",
        "type": "Internship",
        "description": "Analyze datasets and create reports.",
        "skills": "Python, Excel, SQL, Power BI"
    },
    {
        "title": "Data Scientist",
        "company": "DataMinds Labs",
        "type": "Job",
        "description": "Build predictive models from complex datasets.",
        "skills": "Python, Machine Learning, Pandas, Statistics"
    },
    {
        "title": "Backend Developer Intern",
        "company": "CodeSphere Technologies",
        "type": "Internship",
        "description": "Develop server-side applications and REST APIs.",
        "skills": "Python, FastAPI, SQL, REST APIs"
    },
    {
        "title": "Cloud Engineer",
        "company": "CloudNova Systems",
        "type": "Job",
        "description": "Deploy and manage cloud infrastructure.",
        "skills": "AWS, Linux, Networking"
    },
    {
        "title": "Cybersecurity Intern",
        "company": "SecureStack Labs",
        "type": "Internship",
        "description": "Identify vulnerabilities and study security practices.",
        "skills": "Networking, Linux, Python, Cybersecurity"
    },
    {
        "title": "Android Developer Intern",
        "company": "AppOrbit Technologies",
        "type": "Internship",
        "description": "Build Android mobile applications.",
        "skills": "Kotlin, Java, Android Studio"
    },
    {
        "title": "Full Stack Developer",
        "company": "DevSphere Solutions",
        "type": "Job",
        "description": "Develop complete web applications.",
        "skills": "React, Node.js, JavaScript, SQL"
    },
    {
        "title": "QA Automation Intern",
        "company": "QualityNest Technologies",
        "type": "Internship",
        "description": "Test applications and automate test cases.",
        "skills": "Python, Selenium, Software Testing"
    },
    {
        "title": "DevOps Engineer",
        "company": "TechVantage Systems",
        "type": "Job",
        "description": "Automate deployment and development workflows.",
        "skills": "Git, Docker, Linux, CI/CD"
    }
]

try:
    added = 0

    for item in opportunities:
        existing = db.query(Opportunity).filter(
            Opportunity.title == item["title"]
        ).first()

        if not existing:
            db.add(Opportunity(**item))
            added += 1

    db.commit()

    print(f"Added {added} opportunities.")
    print(f"Total opportunities: {db.query(Opportunity).count()}")

finally:
    db.close()
    db_generator.close()
