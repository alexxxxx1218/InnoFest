from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import sqlite3
import time
import urllib.error
import urllib.request
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Literal

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("aqyl_uy")

ROOT = Path(__file__).resolve().parents[2]
DATABASE_PATH = Path(os.getenv("DATABASE_PATH", str(ROOT / "data" / "aqyl_uy.sqlite3")))
BUILDINGS = {
    "12": "Қызылорда, Самал шағын ауданы, 12-үй / Кызылорда, микрорайон Самал, дом 12",
    "18": "Қызылорда, Ақмешіт көшесі, 18-үй / Кызылорда, улица Акмешит, дом 18",
    "7": "Қызылорда, Достық көшесі, 7-үй / Кызылорда, улица Достык, дом 7",
    "25": "Қызылорда, Сырдария көшесі, 25-үй / Кызылорда, улица Сырдарья, дом 25",
}
CATEGORIES = ("Протечка", "Электричество", "Отопление", "Лифт", "Другое")
STATUSES = ("Принято", "В работе", "Решено")
SIMILARITY_SIGNALS = {
    "water": (
        "су", "вода", "воды", "водой", "суы", "судың", "water",
    ),
    "leak": (
        "капает", "капать", "тамып", "тамшылап", "протечка", "течет", "течёт",
        "течь", "leak", "drip", "dripping",
    ),
    "ceiling": (
        "потолок", "потолка", "төбеден", "төбе", "ceiling",
    ),
    "pipe": (
        "труба", "трубы", "құбыр", "құбырдан", "pipe",
    ),
    "light": (
        "свет", "света", "жарық", "лампа", "светильник", "light", "electricity",
    ),
    "heating": (
        "отопление", "батарея", "батареи", "жылыту", "радиатор", "heating",
    ),
    "elevator": (
        "лифт", "elevator", "подъемник", "көтергіш",
    ),
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def connection():
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DATABASE_PATH, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("PRAGMA journal_mode = WAL")
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def seed_demo_data(db: sqlite3.Connection) -> None:
    samples = [
        ("18", 1, "В подъезде не закрывается дверь, нужен осмотр доводчика.", "Другое", "Принято"),
        ("7", 3, "Батареи в квартире холодные, отопление почти не работает.", "Отопление", "В работе"),
        ("25", 1, "Лифт остановился между этажами, диспетчер вызвал службу.", "Лифт", "Решено"),
    ]
    for building_id, entrance, description, category, ticket_status in samples:
        incident_id = secrets.token_urlsafe(12)
        ticket_id = secrets.token_hex(4).upper()
        token = secrets.token_urlsafe(32)
        created_at = now_iso()
        db.execute(
            "INSERT INTO incidents (id, status, created_at) VALUES (?, ?, ?)",
            (incident_id, ticket_status, created_at),
        )
        db.execute(
            """INSERT INTO tickets
               (id, token, building_id, entrance, description, category, summary,
                analysis_source, incident_id, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'rules', ?, ?)""",
            (
                ticket_id, token, building_id, entrance, description, category,
                description, incident_id, created_at,
            ),
        )
    db.execute("INSERT INTO metadata (key, value) VALUES ('seeded', 'yes')")


def initialize_database() -> None:
    with connection() as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS metadata (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS incidents (
                id TEXT PRIMARY KEY,
                status TEXT NOT NULL CHECK (status IN ('Принято', 'В работе', 'Решено')),
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS tickets (
                id TEXT PRIMARY KEY,
                token TEXT NOT NULL UNIQUE,
                building_id TEXT NOT NULL,
                entrance INTEGER NOT NULL,
                description TEXT NOT NULL,
                category TEXT NOT NULL,
                summary TEXT NOT NULL,
                analysis_source TEXT NOT NULL CHECK (analysis_source IN ('ai', 'rules')),
                incident_id TEXT NOT NULL REFERENCES incidents(id),
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS tickets_incident_idx ON tickets(incident_id);
            CREATE INDEX IF NOT EXISTS tickets_location_idx ON tickets(building_id, entrance);
            CREATE TABLE IF NOT EXISTS dismissed_pairs (
                first_ticket_id TEXT NOT NULL,
                second_ticket_id TEXT NOT NULL,
                PRIMARY KEY (first_ticket_id, second_ticket_id)
            );
            CREATE TABLE IF NOT EXISTS activity (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ticket_id TEXT NOT NULL,
                action TEXT NOT NULL,
                value TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
        exists = db.execute("SELECT 1 FROM metadata WHERE key='seeded'").fetchone()
        if not exists:
            seed_demo_data(db)


def rules_analysis(text: str) -> tuple[str, str]:
    lowered = text.casefold()
    category_words = {
        "Протечка": ("су", "вода", "теч", "там", "кап", "протеч", "leak", "drip", "water"),
        "Электричество": ("жарық", "свет", "ламп", "электр", "тоқ", "сым", "light", "electric"),
        "Отопление": ("жылыту", "отоп", "батар", "радиатор", "жылу", "heating"),
        "Лифт": ("лифт", "elevator", "көтергіш"),
    }
    for category, words in category_words.items():
        if any(word in lowered for word in words):
            return category, concise_summary(text)
    return "Другое", concise_summary(text)


def concise_summary(text: str) -> str:
    summary = text.strip()
    if len(summary) > 180:
        return summary[:177].rstrip() + "..."
    return summary


def ai_analysis(text: str) -> tuple[str, str] | None:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        return None
    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    body = {
        "model": model,
        "temperature": 0,
        "response_format": {"type": "json_object"},
        "messages": [
            {
                "role": "system",
                "content": (
                    "Classify an apartment maintenance report. Return JSON with keys "
                    '"category" and "summary". category must be exactly one of '
                    '"Протечка", "Электричество", "Отопление", "Лифт", "Другое". '
                    "Write a concise summary in the same language as the report. "
                    "Preserve only stated facts; do not infer a cause or add details."
                ),
            },
            {"role": "user", "content": text},
        ],
    }
    request = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            payload = json.loads(response.read().decode("utf-8"))
        result = json.loads(payload["choices"][0]["message"]["content"])
        category = result.get("category")
        summary = result.get("summary")
        if category not in CATEGORIES or not isinstance(summary, str) or not summary.strip():
            raise ValueError("AI response did not contain a valid category and summary")
        return category, summary.strip()[:500]
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, KeyError, IndexError, ValueError) as error:
        logger.warning("AI analysis unavailable; using rules analysis: %s", error)
        return None


def analyze(text: str) -> tuple[str, str, str]:
    try:
        result = ai_analysis(text)
    except Exception:
        logger.exception("Unexpected AI analysis failure; using rules analysis")
        result = None
    if result:
        return result[0], result[1], "ai"
    category, summary = rules_analysis(text)
    return category, summary, "rules"


def semantic_signals(text: str) -> set[str]:
    words = set(re.findall(r"[a-zа-яәіңғүұқөһ]+", text.casefold()))
    signals: set[str] = set()
    for concept, variants in SIMILARITY_SIGNALS.items():
        if any(variant.casefold() in words for variant in variants):
            signals.add(concept)
    return signals


def public_ticket(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "building_id": row["building_id"],
        "building": BUILDINGS.get(row["building_id"], row["building_id"]),
        "entrance": row["entrance"],
        "description": row["description"],
        "category": row["category"],
        "summary": row["summary"],
        "analysis_source": row["analysis_source"],
        "status": row["status"],
        "created_at": row["created_at"],
    }


class TicketCreate(BaseModel):
    building_id: str = Field(pattern=r"^(12|18|7|25)$")
    entrance: int = Field(ge=1, le=30)
    description: str = Field(min_length=5, max_length=2000)


class LoginRequest(BaseModel):
    password: str = Field(min_length=1, max_length=256)


class TicketUpdate(BaseModel):
    category: str | None = None
    status: str | None = None


class MergeRequest(BaseModel):
    first_ticket_id: str
    second_ticket_id: str


class DismissRequest(BaseModel):
    first_ticket_id: str
    second_ticket_id: str


app = FastAPI(title="Aqyl Üy API", version="1.0.0")
origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.on_event("startup")
def startup() -> None:
    initialize_database()


def encode_token(payload: dict) -> str:
    secret = os.getenv("DISPATCHER_TOKEN_SECRET", "")
    if len(secret.encode()) < 32:
        raise HTTPException(
            status_code=503,
            detail="Dispatcher authentication is not configured",
        )
    encoded = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode()
    ).decode().rstrip("=")
    signature = hmac.new(secret.encode(), encoded.encode(), hashlib.sha256).digest()
    return f"{encoded}.{base64.urlsafe_b64encode(signature).decode().rstrip('=')}"


def require_dispatcher(
    authorization: Annotated[str | None, Header()] = None,
) -> None:
    secret = os.getenv("DISPATCHER_TOKEN_SECRET", "")
    if len(secret.encode()) < 32:
        raise HTTPException(status_code=503, detail="Dispatcher authentication is not configured")
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Dispatcher sign-in required")
    try:
        encoded, supplied = authorization[7:].split(".", 1)
        expected = hmac.new(secret.encode(), encoded.encode(), hashlib.sha256).digest()
        actual = base64.urlsafe_b64decode(supplied + "=" * (-len(supplied) % 4))
        payload = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
        if not hmac.compare_digest(expected, actual) or payload.get("exp", 0) < time.time():
            raise ValueError("Invalid or expired token")
    except (ValueError, json.JSONDecodeError, TypeError):
        raise HTTPException(status_code=401, detail="Invalid or expired dispatcher session")


Dispatcher = Annotated[None, Depends(require_dispatcher)]


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.get("/api/config")
def config() -> dict:
    return {
        "buildings": [{"id": key, "label": value} for key, value in BUILDINGS.items()],
        "categories": CATEGORIES,
        "statuses": STATUSES,
    }


@app.post("/api/tickets", status_code=status.HTTP_201_CREATED)
def create_ticket(payload: TicketCreate) -> dict:
    description = payload.description.strip()
    if not description:
        raise HTTPException(status_code=422, detail="Description cannot be blank")
    category, summary, source = analyze(description)
    incident_id = secrets.token_urlsafe(18)
    ticket_id = secrets.token_hex(4).upper()
    token = secrets.token_urlsafe(32)
    created_at = now_iso()
    with connection() as db:
        db.execute(
            "INSERT INTO incidents (id, status, created_at) VALUES (?, 'Принято', ?)",
            (incident_id, created_at),
        )
        db.execute(
            """INSERT INTO tickets
               (id, token, building_id, entrance, description, category, summary,
                analysis_source, incident_id, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                ticket_id, token, payload.building_id, payload.entrance, description,
                category, summary, source, incident_id, created_at,
            ),
        )
        db.execute(
            "INSERT INTO activity (ticket_id, action, value, created_at) VALUES (?, 'created', ?, ?)",
            (ticket_id, category, created_at),
        )
    return {
        "id": ticket_id,
        "status_token": token,
        "status_url": f"/status/{token}",
        "category": category,
        "summary": summary,
        "analysis_source": source,
    }


@app.get("/api/status/{token}")
def get_status(token: str) -> dict:
    with connection() as db:
        row = db.execute(
            """SELECT t.*, i.status FROM tickets t
               JOIN incidents i ON i.id=t.incident_id WHERE t.token=?""",
            (token,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Status link not found")
        return public_ticket(row)


@app.post("/api/dispatcher/login")
def login(payload: LoginRequest) -> dict:
    expected_password = os.getenv("DISPATCHER_PASSWORD", "")
    if not expected_password:
        raise HTTPException(status_code=503, detail="Dispatcher password is not configured")
    if not hmac.compare_digest(payload.password.encode(), expected_password.encode()):
        raise HTTPException(status_code=401, detail="Incorrect password")
    token = encode_token({"sub": "dispatcher", "exp": int(time.time()) + 12 * 60 * 60})
    return {"access_token": token, "token_type": "bearer"}


@app.get("/api/dispatcher/tickets", dependencies=[Depends(require_dispatcher)])
def list_tickets() -> list[dict]:
    with connection() as db:
        rows = db.execute(
            """SELECT t.*, i.status FROM tickets t
               JOIN incidents i ON i.id=t.incident_id
               ORDER BY CASE i.status WHEN 'Принято' THEN 0 WHEN 'В работе' THEN 1 ELSE 2 END,
                        t.created_at DESC"""
        ).fetchall()
    return [public_ticket(row) for row in rows]


def get_open_tickets(db: sqlite3.Connection) -> list[sqlite3.Row]:
    return db.execute(
        """SELECT t.*, i.status FROM tickets t
           JOIN incidents i ON i.id=t.incident_id WHERE i.status != 'Решено'
           ORDER BY t.created_at"""
    ).fetchall()


@app.get("/api/dispatcher/similar", dependencies=[Depends(require_dispatcher)])
def similar_tickets() -> list[dict]:
    with connection() as db:
        rows = get_open_tickets(db)
        dismissed_rows = db.execute(
            "SELECT first_ticket_id, second_ticket_id FROM dismissed_pairs"
        ).fetchall()
        dismissed = {(row[0], row[1]) for row in dismissed_rows}
        pairs = []
        for index, first in enumerate(rows):
            first_signals = semantic_signals(first["description"])
            if not first_signals:
                continue
            for second in rows[index + 1:]:
                if (
                    first["building_id"] != second["building_id"]
                    or first["entrance"] != second["entrance"]
                    or first["incident_id"] == second["incident_id"]
                ):
                    continue
                first_id, second_id = sorted((first["id"], second["id"]))
                if (first_id, second_id) in dismissed:
                    continue
                overlap = first_signals & semantic_signals(second["description"])
                if len(overlap) < 2:
                    continue
                labels = {
                    "water": "water / су",
                    "leak": "leak or dripping / ағу немесе тамшылау",
                    "ceiling": "ceiling / төбе",
                    "pipe": "pipe / құбыр",
                    "light": "lighting / жарық",
                    "heating": "heating / жылыту",
                    "elevator": "elevator / лифт",
                }
                pairs.append({
                    "first": public_ticket(first),
                    "second": public_ticket(second),
                    "reason": "Shared issue details: " + ", ".join(labels[item] for item in sorted(overlap)),
                    "signals": sorted(overlap),
                })
        return pairs


@app.patch(
    "/api/dispatcher/tickets/{ticket_id}",
    dependencies=[Depends(require_dispatcher)],
)
def update_ticket(ticket_id: str, payload: TicketUpdate) -> dict:
    if payload.category is None and payload.status is None:
        raise HTTPException(status_code=422, detail="Provide a category or status")
    if payload.category is not None and payload.category not in CATEGORIES:
        raise HTTPException(status_code=422, detail="Invalid category")
    if payload.status is not None and payload.status not in STATUSES:
        raise HTTPException(status_code=422, detail="Invalid status")
    with connection() as db:
        row = db.execute(
            "SELECT incident_id FROM tickets WHERE id=?", (ticket_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Ticket not found")
        if payload.category is not None:
            db.execute("UPDATE tickets SET category=? WHERE id=?", (payload.category, ticket_id))
            db.execute(
                "INSERT INTO activity (ticket_id, action, value, created_at) VALUES (?, 'category', ?, ?)",
                (ticket_id, payload.category, now_iso()),
            )
        if payload.status is not None:
            db.execute(
                "UPDATE incidents SET status=? WHERE id=?",
                (payload.status, row["incident_id"]),
            )
            db.execute(
                """INSERT INTO activity (ticket_id, action, value, created_at)
                   SELECT id, 'status', ?, ? FROM tickets WHERE incident_id=?""",
                (payload.status, now_iso(), row["incident_id"]),
            )
        updated = db.execute(
            """SELECT t.*, i.status FROM tickets t JOIN incidents i ON i.id=t.incident_id
               WHERE t.id=?""",
            (ticket_id,),
        ).fetchone()
    return public_ticket(updated)


def normalized_pair(first: str, second: str) -> tuple[str, str]:
    if first == second:
        raise HTTPException(status_code=422, detail="Select two different reports")
    return tuple(sorted((first, second)))


@app.post("/api/dispatcher/merge", dependencies=[Depends(require_dispatcher)])
def merge_tickets(payload: MergeRequest) -> dict:
    with connection() as db:
        first = db.execute(
            """SELECT t.*, i.status FROM tickets t JOIN incidents i ON i.id=t.incident_id
               WHERE t.id=?""",
            (payload.first_ticket_id,),
        ).fetchone()
        second = db.execute(
            """SELECT t.*, i.status FROM tickets t JOIN incidents i ON i.id=t.incident_id
               WHERE t.id=?""",
            (payload.second_ticket_id,),
        ).fetchone()
        if not first or not second:
            raise HTTPException(status_code=404, detail="One or both reports were not found")
        if first["building_id"] != second["building_id"] or first["entrance"] != second["entrance"]:
            raise HTTPException(status_code=422, detail="Reports must be from the same building and entrance")
        if first["incident_id"] == second["incident_id"]:
            raise HTTPException(status_code=409, detail="Reports are already part of the same incident")
        if first["status"] == "Решено" or second["status"] == "Решено":
            raise HTTPException(status_code=409, detail="Resolved reports cannot be merged")
        winner_id = first["incident_id"]
        loser_id = second["incident_id"]
        db.execute("UPDATE tickets SET incident_id=? WHERE incident_id=?", (winner_id, loser_id))
        db.execute("DELETE FROM incidents WHERE id=?", (loser_id,))
        pair = normalized_pair(first["id"], second["id"])
        db.execute(
            "DELETE FROM dismissed_pairs WHERE first_ticket_id=? AND second_ticket_id=?",
            pair,
        )
        db.execute(
            "INSERT INTO activity (ticket_id, action, value, created_at) VALUES (?, 'merged', ?, ?)",
            (first["id"], second["id"], now_iso()),
        )
        result = db.execute(
            "SELECT status FROM incidents WHERE id=?", (winner_id,)
        ).fetchone()
    return {"merged": True, "status": result["status"], "ticket_ids": [first["id"], second["id"]]}


@app.post("/api/dispatcher/dismiss", dependencies=[Depends(require_dispatcher)])
def dismiss_pair(payload: DismissRequest) -> dict:
    pair = normalized_pair(payload.first_ticket_id, payload.second_ticket_id)
    with connection() as db:
        ids = db.execute(
            "SELECT id FROM tickets WHERE id IN (?, ?)",
            pair,
        ).fetchall()
        if len(ids) != 2:
            raise HTTPException(status_code=404, detail="One or both reports were not found")
        db.execute(
            "INSERT OR IGNORE INTO dismissed_pairs (first_ticket_id, second_ticket_id) VALUES (?, ?)",
            pair,
        )
    return {"dismissed": True}


initialize_database()
