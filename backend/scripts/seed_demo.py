"""Creates demo accounts in the LOCAL store for development and demos. Never run against production.

    cd backend && python -m scripts.seed_demo

Accounts (password for all: demo-pass-123):
    founder@demo.test   (Founder)
    investor@demo.test  (Investor)
    talent@demo.test    (Talent)
"""
from app import store
from app.routes.auth import hash_pw

DEMO_PASSWORD = "demo-pass-123"
ACCOUNTS = {
    "founder@demo.test": "entrepreneur",
    "investor@demo.test": "investor",
    "talent@demo.test": "team",
}

if __name__ == "__main__":
    for email, role in ACCOUNTS.items():
        if not store.get_user(email) or not store.get_user(email).get("password_hash"):
            store.create_user(email, hash_pw(DEMO_PASSWORD))
            store.set_password(email, hash_pw(DEMO_PASSWORD))
        store.set_role(email, role)
        print(f"ready: {email} ({role})")
