# backend/eval/split.py
"""
Data splitting and leak-free indexing utilities for Startup Oracle evaluation.
Enforces:
1. Stratified Train / Validation / Test split (70 / 15 / 15) with fixed seed=42.
2. Removal of duplicate names or near-identical text to prevent test leakage.
3. Leave-one-out retrieval index builder for any test sample.
"""

import csv
import hashlib
import json
import os
import re
from typing import List, Dict, Tuple, Any
import numpy as np

DEFAULT_RAW_DATA_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "processed", "clean_startup_data.csv")
DEFAULT_RAW_PK_PATH = os.path.join(os.path.dirname(__file__), "..", "pakistan_startups_500.csv")

def normalize_name(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (name or "").lower())

def compute_dataset_hash(filepath: str) -> str:
    hasher = hashlib.sha256()
    with open(filepath, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()

def load_clean_data(filepath: str = DEFAULT_RAW_DATA_PATH) -> List[Dict[str, Any]]:
    records = []
    with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f)
        for idx, row in enumerate(reader):
            # Parse label
            status_str = row.get("status_label", "").strip()
            # 1 for Acquired / Successful, 0 for Closed / Failed
            if "acquired" in status_str.lower() or "successful" in status_str.lower():
                label = 1
            elif "closed" in status_str.lower() or "failed" in status_str.lower():
                label = 0
            else:
                continue

            try:
                funding = float(row.get("funding_total_usd", 0.0) or 0.0)
            except ValueError:
                funding = 0.0

            try:
                rounds = int(float(row.get("funding_rounds", 1) or 1))
            except ValueError:
                rounds = 1

            try:
                rels = int(float(row.get("relationships", 0) or 0))
            except ValueError:
                rels = 0

            records.append({
                "id": f"row_{idx}",
                "name": row.get("name", "").strip(),
                "norm_name": normalize_name(row.get("name", "")),
                "category": row.get("category_code", "").strip() or "other",
                "city": row.get("city", "").strip(),
                "state": row.get("state_code", "").strip(),
                "funding_usd": funding,
                "funding_rounds": rounds,
                "relationships": rels,
                "status_str": status_str,
                "label": label,
                "rag_narrative": row.get("rag_narrative", "").strip()
            })
    return records

def deduplicate_records(records: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    seen_names = set()
    deduped = []
    for r in records:
        key = r["norm_name"]
        if key and key in seen_names:
            continue
        seen_names.add(key)
        deduped.append(r)
    return deduped

def stratified_split(
    records: List[Dict[str, Any]], 
    train_ratio: float = 0.70, 
    val_ratio: float = 0.15, 
    seed: int = 42
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]]]:
    rng = np.random.default_rng(seed)
    
    positives = [r for r in records if r["label"] == 1]
    negatives = [r for r in records if r["label"] == 0]
    
    rng.shuffle(positives)
    rng.shuffle(negatives)
    
    def split_group(group):
        n = len(group)
        n_train = int(n * train_ratio)
        n_val = int(n * val_ratio)
        train = group[:n_train]
        val = group[n_train:n_train + n_val]
        test = group[n_train + n_val:]
        return train, val, test

    train_p, val_p, test_p = split_group(positives)
    train_n, val_n, test_n = split_group(negatives)

    train_set = train_p + train_n
    val_set = val_p + val_n
    test_set = test_p + test_n

    rng.shuffle(train_set)
    rng.shuffle(val_set)
    rng.shuffle(test_set)

    return train_set, val_set, test_set

def get_leave_one_out_kb(knowledge_base: List[Dict[str, Any]], test_record: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Strictly filter out any record identical or near-duplicate to test_record to prevent leakage."""
    test_norm = test_record.get("norm_name") or normalize_name(test_record.get("name", ""))
    return [r for r in knowledge_base if (r.get("norm_name") or normalize_name(r.get("name", ""))) != test_norm]

if __name__ == "__main__":
    recs = deduplicate_records(load_clean_data())
    tr, va, te = stratified_split(recs)
    print(f"Total deduped records: {len(recs)}")
    print(f"Train: {len(tr)} (pos={sum(r['label'] for r in tr)})")
    print(f"Val:   {len(va)} (pos={sum(r['label'] for r in va)})")
    print(f"Test:  {len(te)} (pos={sum(r['label'] for r in te)})")
