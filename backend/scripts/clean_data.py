import os
import csv

def clean_data():
    raw_path = os.path.join("data", "raw", "startup_data.csv")
    output_path = os.path.join("data", "processed", "clean_startup_data.csv")

    if not os.path.exists(raw_path):
        raise FileNotFoundError(f"Could not find raw file at: {raw_path}")

    print("Loading raw CSV with built-in csv module...")
    
    seen_names = set()
    cleaned_rows = []

    fieldnames = [
        "name", "category_code", "city", "state_code", 
        "funding_total_usd", "funding_rounds", "relationships", 
        "status_label", "rag_narrative"
    ]

    with open(raw_path, mode="r", encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f)
        for row in reader:
            name = row.get("name", "").strip()
            label_val = row.get("labels", "").strip()

            # Skip rows missing vital identification or status
            if not name or label_val not in ("0", "1"):
                continue

            # Remove duplicates by startup name
            if name.lower() in seen_names:
                continue
            seen_names.add(name.lower())

            category = row.get("category_code", "").strip().lower() or "general_tech"
            city = row.get("city", "").strip() or "Unknown Location"
            state = row.get("state_code", "").strip() or "Global"
            status = "Acquired / Successful" if label_val == "1" else "Closed / Failed"

            # Parse funding amount
            funding_raw = row.get("funding_total_usd", "").replace("$", "").replace(",", "").strip()
            try:
                funding_usd = float(funding_raw) if funding_raw else 0.0
            except ValueError:
                funding_usd = 0.0

            # Parse relationships
            rel_raw = row.get("relationships", "").strip()
            try:
                relationships = int(float(rel_raw)) if rel_raw else 0
            except ValueError:
                relationships = 0

            # Parse funding rounds
            rounds_raw = row.get("funding_rounds", "").strip()
            try:
                funding_rounds = int(float(rounds_raw)) if rounds_raw else 1
            except ValueError:
                funding_rounds = 1

            # Format RAG narrative string
            narrative = (
                f"Startup: {name}. "
                f"Industry: {category}. "
                f"Location: {city}, {state}. "
                f"Funding: ${funding_usd:,.0f} across {funding_rounds} round(s). "
                f"Network score: {relationships} connections. "
                f"Outcome: {status}."
            )

            cleaned_rows.append({
                "name": name,
                "category_code": category,
                "city": city,
                "state_code": state,
                "funding_total_usd": funding_usd,
                "funding_rounds": funding_rounds,
                "relationships": relationships,
                "status_label": status,
                "rag_narrative": narrative
            })

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, mode="w", newline="", encoding="utf-8") as out_f:
        writer = csv.DictWriter(out_f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(cleaned_rows)

    print(f"Dataset successfully cleaned! Saved {len(cleaned_rows)} curated records to {output_path}")

if __name__ == "__main__":
    clean_data()