from database import get_db
from models import Opportunity

db_generator = get_db()
db = next(db_generator)

try:
    updates = {
        "Java Developer": "ValueLabs",
        "AI/ML Intern": "Fractal Analytics",
        "Frontend Developer Intern": "Zensar Technologies"
    }

    for title, company in updates.items():
        opportunity = db.query(Opportunity).filter(
            Opportunity.title == title
        ).first()

        if opportunity:
            opportunity.company = company

    db.commit()
    print("Opportunity company names updated successfully!")

finally:
    db.close()
    db_generator.close()