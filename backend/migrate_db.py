import sqlite3
import os

def run_migration(db_path="backend/career_platform.db"):
    if not os.path.exists(db_path):
        db_path = "career_platform.db"
    
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    def add_col(table, col, col_type, default_val):
        cursor.execute(f"PRAGMA table_info({table})")
        cols = [r[1] for r in cursor.fetchall()]
        if col not in cols:
            cursor.execute(f"ALTER TABLE {table} ADD COLUMN {col} {col_type} DEFAULT {default_val}")
            print(f"Added {col} to {table}")

    add_col("opportunities", "location", "VARCHAR(120)", "'Remote'")
    add_col("opportunities", "salary", "VARCHAR(100)", "''")
    add_col("opportunities", "deadline", "VARCHAR(100)", "''")

    add_col("roadmap_steps", "stage", "VARCHAR(100)", "'Phase 1: Foundations'")
    add_col("roadmap_steps", "estimated_duration", "VARCHAR(50)", "'1-2 Weeks'")
    add_col("roadmap_steps", "difficulty", "VARCHAR(30)", "'Beginner'")
    add_col("roadmap_steps", "skills", "TEXT", "''")
    add_col("roadmap_steps", "resources_json", "TEXT", "'[]'")
    add_col("roadmap_steps", "project_task", "TEXT", "''")

    conn.commit()
    conn.close()

    # Ensure any newly added SQLAlchemy tables (gamification, missions, etc.) exist
    from database import Base, engine
    import models  # noqa: F401
    Base.metadata.create_all(bind=engine)

    print("Database migration successfully finished!")

if __name__ == "__main__":
    run_migration()
