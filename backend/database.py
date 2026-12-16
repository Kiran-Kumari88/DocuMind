import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "chats.db"


@contextmanager
def connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        with conn:  # commits on success
            yield conn
    finally:
        conn.close()


def init_db():
    with connect() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS chats (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS documents (
            chat_id TEXT REFERENCES chats(id) ON DELETE CASCADE,
            filename TEXT NOT NULL,
            UNIQUE (chat_id, filename)
        );
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            chat_id TEXT REFERENCES chats(id) ON DELETE CASCADE,
            type TEXT NOT NULL,
            text TEXT NOT NULL,
            sources TEXT NOT NULL DEFAULT '[]'
        );
        """)


def add_document(chat_id, filename):
    with connect() as db:
        db.execute("INSERT OR IGNORE INTO chats (id, title) VALUES (?, ?)",
                   (chat_id, filename))
        db.execute("INSERT OR IGNORE INTO documents VALUES (?, ?)",
                   (chat_id, filename))


def add_exchange(chat_id, question, answer, sources):
    with connect() as db:
        first = db.execute("SELECT 1 FROM messages WHERE chat_id = ?",
                           (chat_id,)).fetchone() is None
        if first:  # name the chat after the first question
            db.execute("UPDATE chats SET title = ? WHERE id = ?",
                       (question.strip()[:40], chat_id))

        sql = "INSERT INTO messages (chat_id, type, text, sources) VALUES (?, ?, ?, ?)"
        db.execute(sql, (chat_id, "user", question, "[]"))
        db.execute(sql, (chat_id, "ai", answer, json.dumps(sources)))
        db.execute("UPDATE chats SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                   (chat_id,))


def list_chats():
    with connect() as db:
        rows = db.execute("SELECT id, title FROM chats ORDER BY updated_at DESC")
        return [dict(r) for r in rows]


def get_chat(chat_id):
    with connect() as db:
        if not db.execute("SELECT 1 FROM chats WHERE id = ?", (chat_id,)).fetchone():
            return None
        docs = db.execute("SELECT filename FROM documents WHERE chat_id = ?", (chat_id,))
        msgs = db.execute(
            "SELECT type, text, sources FROM messages WHERE chat_id = ? ORDER BY id",
            (chat_id,))
        return {
            "documents": [d["filename"] for d in docs],
            "messages": [{**dict(m), "sources": json.loads(m["sources"])} for m in msgs],
        }


def delete_chat(chat_id):
    with connect() as db:
        db.execute("DELETE FROM chats WHERE id = ?", (chat_id,))