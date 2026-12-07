# Startup Oracle

Validate a startup idea before spending on it. Describe a business in plain words and get a feasibility
score with its breakdown, a 24-month cash projection, unit economics, comparable Pakistani startups, risks,
and a 90-day action plan. Founders can stress-test decisions in the Decision lab, compare ideas, share
read-only reports, request investor intros and find teammates. Investors get vetted deal flow and an
intro inbox; talent gets a searchable profile.

## Run it locally

Requirements: Python 3.10+ and Node 20+.

```bash
# Backend (http://127.0.0.1:8000)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # optional keys, see below
uvicorn app.main:app --reload --port 8000
```

```bash
# Frontend (http://localhost:3000)
cd frontend
cp .env.example .env.local    # set NEXT_PUBLIC_API_URL if the backend isn't on :8000
npm install
npm run dev
```

Optional demo accounts for local testing (founder, investor and talent): `python -m scripts.seed_demo`
from `backend/`. The script's docstring lists the logins. Never run it against production.

### Works with zero configuration

With no API keys the app is fully usable: accounts, reports, listings and profiles are stored in SQLite
(`backend/data/oracle.db`), and the written parts of a report come from built-in sector playbooks. Reports
say clearly when they were produced this way. Adding keys upgrades it:

| Variable | Effect |
| --- | --- |
| `GROQ_API_KEY` or `GEMINI_API_KEY` | AI-written business plan, risks and summary |
| `TAVILY_API_KEY` | Live web research for each analysis |
| `SUPABASE_URL`, `SUPABASE_KEY` (+ frontend `NEXT_PUBLIC_SUPABASE_*`) | Google sign-in and cloud mirroring |
| `SESSION_SECRET` | Fixed signing key for session tokens (set this in production) |

Settings → Service status in the app shows which of these are active.

## How the numbers are made

The financial engine (`backend/app/engine.py`) is deterministic: the same inputs always give the same
report. It parses the budget (PKR or USD, ranges, lakh/crore), applies sector assumptions (price, margin,
customer acquisition cost, churn, fixed costs), simulates 36 months of customer growth and cash, and
derives break-even, runway, funding gap, LTV:CAC and payback. The feasibility score is a weighted blend of
peer survival (30%), unit economics (25%), break-even speed (20%), capital sufficiency (15%) and market
timing (10%). Each report shows this breakdown and every assumption used.

## Tests

```bash
cd backend && python -m pytest -q
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

## Project layout

```
backend/app/engine.py         financial model and scoring
backend/app/routes/predict.py analysis, report library, sharing, investor listing
backend/app/routes/portal.py  investor directory, intro requests, talent network
backend/app/routes/simulate.py decision lab (Monte Carlo)
backend/app/routes/auth.py    accounts, password reset; security.py signs session tokens
backend/app/store.py          SQLite persistence
frontend/src/app/             pages (App Router)
frontend/src/components/      app shell, report view, UI kit
```

## Known limitations

- Password-reset codes are written to the server log; connect an email provider before launch.
- The comparable-startup dataset is partly illustrative. Reports label documented companies separately
  from illustrative records, and only documented companies are shown as competitors.
- Contact between users happens over email (mailto links); there is no in-app messaging yet.
