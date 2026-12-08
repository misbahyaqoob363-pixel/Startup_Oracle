# backend/app/store.py
"""Local persistence used when Supabase is not configured (and as a cache when it is).

A single SQLite file keeps accounts, saved reports and public share links across restarts, so the
product works end-to-end on a laptop with no external services. Location: ORACLE_DB_PATH, or
backend/data/oracle.db by default.
"""
import json
import os
import sqlite3
import tempfile
import threading
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

_DEFAULT_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "oracle.db")
if os.getenv("ORACLE_DB_PATH"):
    DB_PATH = os.environ["ORACLE_DB_PATH"]
elif os.getenv("VERCEL"):
    DB_PATH = os.path.join(tempfile.gettempdir(), "oracle.db")
else:
    DB_PATH = _DEFAULT_PATH
_lock = threading.Lock()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _connect() -> sqlite3.Connection:
    global DB_PATH
    try:
        os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
        conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    except (OSError, sqlite3.OperationalError):
        DB_PATH = os.path.join(tempfile.gettempdir(), "oracle.db")
        conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


_conn = _connect()
with _lock:
    _conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            email TEXT PRIMARY KEY,
            password_hash TEXT,
            name TEXT,
            role TEXT,
            created_at TEXT
        );
        CREATE TABLE IF NOT EXISTS reports (
            id TEXT PRIMARY KEY,
            email TEXT NOT NULL,
            data TEXT NOT NULL,
            created_at TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_reports_email ON reports(email);
        CREATE TABLE IF NOT EXISTS shares (
            share_id TEXT PRIMARY KEY,
            report_id TEXT,
            data TEXT NOT NULL,
            created_at TEXT
        );
        CREATE TABLE IF NOT EXISTS portal_items (
            kind TEXT NOT NULL,
            id TEXT NOT NULL,
            email TEXT,
            data TEXT NOT NULL,
            created_at TEXT,
            PRIMARY KEY (kind, id)
        );
        CREATE INDEX IF NOT EXISTS idx_portal_email ON portal_items(kind, email);
        """
    )
    for _ddl in ("ALTER TABLE shares ADD COLUMN owner TEXT", "ALTER TABLE users ADD COLUMN profile TEXT"):
        try:
            _conn.execute(_ddl)
        except sqlite3.OperationalError:
            pass  # column already exists
    _conn.commit()


def ping() -> None:
    """Round-trips a trivial query; raises if the database is unusable."""
    with _lock:
        _conn.execute("SELECT 1").fetchone()


# --- Users -----------------------------------------------------------------

def get_user(email: str) -> Optional[Dict[str, Any]]:
    with _lock:
        row = _conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    return dict(row) if row else None


def create_user(email: str, password_hash: Optional[str], name: Optional[str] = None) -> Dict[str, Any]:
    with _lock:
        _conn.execute(
            "INSERT OR IGNORE INTO users (email, password_hash, name, role, created_at) VALUES (?, ?, ?, NULL, ?)",
            (email, password_hash, name, _now()),
        )
        _conn.commit()
    return get_user(email) or {}


def set_password(email: str, password_hash: str) -> None:
    with _lock:
        _conn.execute("UPDATE users SET password_hash = ? WHERE email = ?", (password_hash, email))
        _conn.commit()


def set_role(email: str, role: str) -> None:
    with _lock:
        _conn.execute(
            "INSERT INTO users (email, role, created_at) VALUES (?, ?, ?) "
            "ON CONFLICT(email) DO UPDATE SET role = excluded.role",
            (email, role, _now()),
        )
        _conn.commit()


def get_role(email: str) -> Optional[str]:
    user = get_user(email)
    return user.get("role") if user else None


def get_profile(email: str) -> Dict[str, Any]:
    user = get_user(email)
    try:
        return json.loads(user.get("profile") or "{}") if user else {}
    except (TypeError, ValueError):
        return {}


def set_profile(email: str, profile: Dict[str, Any]) -> Dict[str, Any]:
    with _lock:
        _conn.execute(
            "INSERT INTO users (email, profile, created_at) VALUES (?, ?, ?) "
            "ON CONFLICT(email) DO UPDATE SET profile = excluded.profile",
            (email, json.dumps(profile), _now()),
        )
        if profile.get("full_name"):
            _conn.execute("UPDATE users SET name = ? WHERE email = ?", (profile["full_name"], email))
        _conn.commit()
    return profile


# --- Reports ---------------------------------------------------------------

def save_report(email: str, report_id: str, report: Dict[str, Any]) -> None:
    with _lock:
        _conn.execute(
            "INSERT INTO reports (id, email, data, created_at) VALUES (?, ?, ?, ?) "
            "ON CONFLICT(id) DO UPDATE SET data = excluded.data",
            (report_id, email, json.dumps(report), report.get("created_at") or _now()),
        )
        _conn.commit()


def list_reports(email: str) -> List[Dict[str, Any]]:
    with _lock:
        rows = _conn.execute(
            "SELECT data FROM reports WHERE email = ? ORDER BY created_at DESC", (email,)
        ).fetchall()
    out = []
    for r in rows:
        try:
            out.append(json.loads(r["data"]))
        except (TypeError, ValueError):
            continue
    return out


def delete_report(email: str, report_id: str) -> bool:
    with _lock:
        cur = _conn.execute("DELETE FROM reports WHERE email = ? AND id = ?", (email, report_id))
        _conn.commit()
    return cur.rowcount > 0


# --- Public share links ----------------------------------------------------

def save_share(share_id: str, report_id: Optional[str], report: Dict[str, Any], owner: Optional[str] = None) -> None:
    with _lock:
        _conn.execute(
            "INSERT OR REPLACE INTO shares (share_id, report_id, data, created_at, owner) VALUES (?, ?, ?, ?, ?)",
            (share_id, report_id, json.dumps(report), _now(), (owner or "").lower()),
        )
        _conn.commit()


def get_report(email: str, report_id: str) -> Optional[Dict[str, Any]]:
    with _lock:
        row = _conn.execute("SELECT data FROM reports WHERE email = ? AND id = ?", (email, report_id)).fetchone()
    if not row:
        return None
    try:
        return json.loads(row["data"])
    except (TypeError, ValueError):
        return None


def get_share(share_id: str) -> Optional[Dict[str, Any]]:
    with _lock:
        row = _conn.execute("SELECT data FROM shares WHERE share_id = ?", (share_id,)).fetchone()
    if not row:
        return None
    try:
        return json.loads(row["data"])
    except (TypeError, ValueError):
        return None


def delete_share(share_id: Optional[str] = None, report_id: Optional[str] = None, owner: Optional[str] = None) -> int:
    """Removes share links. When owner is given, only that owner's links are removed."""
    clause, args = ("", ()) if owner is None else (" AND owner = ?", (owner.lower(),))
    with _lock:
        if share_id:
            cur = _conn.execute("DELETE FROM shares WHERE share_id = ?" + clause, (share_id, *args))
        elif report_id:
            cur = _conn.execute("DELETE FROM shares WHERE report_id = ?" + clause, (report_id, *args))
        else:
            return 0
        _conn.commit()
    return cur.rowcount


# --- Portal directory items (investor profiles, talent profiles, listings, intro requests) ----

def portal_put(kind: str, item_id: str, email: Optional[str], data: Dict[str, Any]) -> None:
    with _lock:
        _conn.execute(
            "INSERT INTO portal_items (kind, id, email, data, created_at) VALUES (?, ?, ?, ?, ?) "
            "ON CONFLICT(kind, id) DO UPDATE SET email = excluded.email, data = excluded.data",
            (kind, item_id, (email or "").lower(), json.dumps(data), data.get("created_at") or _now()),
        )
        _conn.commit()


def _rows_to_items(rows) -> List[Dict[str, Any]]:
    out = []
    for r in rows:
        try:
            out.append(json.loads(r["data"]))
        except (TypeError, ValueError):
            continue
    return out


def portal_list(kind: str, email: Optional[str] = None) -> List[Dict[str, Any]]:
    with _lock:
        if email is None:
            rows = _conn.execute(
                "SELECT data FROM portal_items WHERE kind = ? ORDER BY created_at DESC", (kind,)
            ).fetchall()
        else:
            rows = _conn.execute(
                "SELECT data FROM portal_items WHERE kind = ? AND email = ? ORDER BY created_at DESC",
                (kind, email.lower()),
            ).fetchall()
    return _rows_to_items(rows)


def portal_get(kind: str, item_id: str) -> Optional[Dict[str, Any]]:
    with _lock:
        row = _conn.execute("SELECT data FROM portal_items WHERE kind = ? AND id = ?", (kind, item_id)).fetchone()
    items = _rows_to_items([row]) if row else []
    return items[0] if items else None


def portal_delete(kind: str, item_id: str) -> bool:
    with _lock:
        cur = _conn.execute("DELETE FROM portal_items WHERE kind = ? AND id = ?", (kind, item_id))
        _conn.commit()
    return cur.rowcount > 0


def purge_users_like(pattern: str, created_before: str) -> int:
    """Deletes users matching a LIKE pattern created before a timestamp, with their reports, shares and portal items."""
    with _lock:
        emails = [r["email"] for r in _conn.execute(
            "SELECT email FROM users WHERE email LIKE ? AND created_at < ?", (pattern, created_before)).fetchall()]
        for e in emails:
            _conn.execute("DELETE FROM reports WHERE email = ?", (e,))
            _conn.execute("DELETE FROM shares WHERE owner = ?", (e,))
            _conn.execute("DELETE FROM portal_items WHERE email = ?", (e,))
            _conn.execute("DELETE FROM users WHERE email = ?", (e,))
        _conn.commit()
    return len(emails)
