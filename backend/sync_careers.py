import csv
from pathlib import Path
from database import get_db
from models import Career

def sync_careers_from_csv():
    csv_path = Path(__file__).resolve().parent / "skillbridge" / "data_seed" / "careers.csv"
    if not csv_path.exists():
        print("careers.csv not found!")
        return

    db_gen = get_db()
    db = next(db_gen)

    try:
        with open(csv_path, mode="r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            added = 0
            for row in reader:
                career_name = row.get("career_name", "").strip()
                if not career_name:
                    continue
                
                existing = db.query(Career).filter(Career.title.ilike(career_name)).first()
                if not existing:
                    new_career = Career(
                        title=career_name,
                        description=row.get("description", "")
                    )
                    db.add(new_career)
                    added += 1
            
            db.commit()
            print(f"Synced careers from CSV: added {added} new careers.")
            total = db.query(Career).count()
            print(f"Total careers in database: {total}")
    finally:
        db.close()
        db_gen.close()

if __name__ == "__main__":
    sync_careers_from_csv()
