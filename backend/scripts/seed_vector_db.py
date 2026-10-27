import os
import sys
import csv
from dotenv import load_dotenv
from supabase import create_client, Client

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
ENV_PATH = os.path.join(BACKEND_DIR, ".env")
CSV_PATH = os.path.join(BACKEND_DIR, "pakistan_startup_dataset.csv")

load_dotenv(dotenv_path=ENV_PATH)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("Error: SUPABASE_URL or SUPABASE_KEY not found in environment variables.", file=sys.stderr)
    sys.exit(1)

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

def seed_database():
    if not os.path.exists(CSV_PATH):
        print(f"Error: {CSV_PATH} not found.", file=sys.stderr)
        return

    records = []
    with open(CSV_PATH, mode="r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f)
        for r in reader:
            funding = float(r.get("funding_total_usd", 0) or 0)
            rounds = int(r.get("funding_rounds", 1) or 1)
            labels = int(r.get("labels", 1) or 1)
            is_bootstrap = int(r.get("is_bootstrap", 0) or 0)
            name = r.get("name", "").strip()
            cat = r.get("category_code", "").strip()
            city = r.get("city", "").strip()
            status = r.get("status", "active").strip()
            reason = r.get("primary_reason", "").strip()
            
            # Form clean narrative for semantic search / RAG
            narrative = f"Startup: {name}. Industry: {cat}. Location: {city}, Pakistan. Funding: ${int(funding):,} USD across {rounds} round(s). Outcome: {status.capitalize()}. Context: {reason}"
            
            records.append({
                "id": r.get("id", f"pk:{len(records)}"),
                "name": name,
                "category": cat,
                "category_code": cat,
                "city": city,
                "state_code": r.get("state_code", "PB"),
                "founded_at": r.get("founded_at", "1/1/2022"),
                "funding_total_usd": funding,
                "funding_rounds": rounds,
                "status": status,
                "labels": labels,
                "primary_reason": reason,
                "is_bootstrap": is_bootstrap,
                "rag_narrative": narrative
            })

    print(f"Loaded {len(records)} rows from {CSV_PATH}. Seeding to Supabase table 'startup_knowledge_base'...")

    batch_size = 50
    success_count = 0
    for i in range(0, len(records), batch_size):
        batch = records[i:i + batch_size]
        try:
            supabase.table("startup_knowledge_base").upsert(batch).execute()
            success_count += len(batch)
            print(f"Successfully uploaded batch {i + 1} to {min(i + batch_size, len(records))}")
        except Exception as e:
            print(f"Error uploading batch {i} to {i + len(batch)}: {e}", file=sys.stderr)
            print("\nNote: If 'startup_knowledge_base' does not exist yet, please run the SQL script at:")
            print("backend/scripts/create_startup_knowledge_base.sql in your Supabase SQL editor.")
            return

    print(f"\nSuccessfully seeded all {success_count} Pakistani startups into Supabase!")

if __name__ == "__main__":
    seed_database()
