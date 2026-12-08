import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import closing
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

SITE = "https://list.complexmedia.ru"
POLICY = os.environ.get("CONTACT_POLICY_VERSION", "")
DAYS = int(os.environ.get("CONTACT_RETENTION_DAYS", "0"))
ENABLED = os.environ.get("CONTACT_ENABLED") == "true" and bool(re.fullmatch(r"[\w.-]{1,80}", POLICY, re.ASCII)) and 1 <= DAYS <= 365
DB = Path(os.environ["CONTACT_STATE_DIRECTORY"]) / "feedback.sqlite3"
MAX_BODY = 8192
MAX_ROWS = 10000

def connect():
    db = sqlite3.connect(DB, timeout=3)
    db.execute("PRAGMA secure_delete=ON")
    return db

def init():
    with closing(connect()) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS feedback (
            key TEXT PRIMARY KEY, digest TEXT NOT NULL, receipt TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL, phone TEXT NOT NULL, message TEXT NOT NULL,
            policy TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
        )""")
        db.execute("CREATE INDEX IF NOT EXISTS feedback_expiry ON feedback(expires_at)")

def accept(key, fields):
    now = int(time.time())
    digest = hashlib.sha256(json.dumps(fields, ensure_ascii=False).encode()).hexdigest()
    with closing(connect()) as db, db:
        db.execute("DELETE FROM feedback WHERE expires_at <= ?", (now,))
        row = db.execute("SELECT digest, receipt FROM feedback WHERE key=?", (key,)).fetchone()
        if row:
            return (200, {"receipt": row[1]}) if secrets.compare_digest(row[0], digest) else (409, {"error": "different_feedback"})
        if db.execute("SELECT count(*) FROM feedback").fetchone()[0] >= MAX_ROWS:
            return 503, {"error": "contact_unavailable"}
        receipt = secrets.token_urlsafe(18)
        db.execute("INSERT INTO feedback VALUES (?,?,?,?,?,?,?,?,?)", (key, digest, receipt, *fields, now, now + DAYS * 86400))
        return 200, {"receipt": receipt}

class ContactHandler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(4)

    def log_message(self, _format, *_args):
        pass

    def send_json(self, status, value=None):
        data = b"" if value is None else json.dumps(value).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Vary", "Origin")
        if self.headers.get("Origin") == SITE:
            self.send_header("Access-Control-Allow-Origin", SITE)
            if self.command == "OPTIONS":
                self.send_header("Access-Control-Allow-Methods", "POST")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key")
                self.send_header("Access-Control-Max-Age", "300")
        self.end_headers()
        if data:
            self.wfile.write(data)

    def do_GET(self):
        self.send_json(200, {"ok": True, "enabled": ENABLED}) if self.path == "/healthz" else self.send_json(404, {"error": "not_found"})

    def do_OPTIONS(self):
        if self.path == "/contact" and self.headers.get("Origin") == SITE and self.headers.get("Access-Control-Request-Method") == "POST":
            self.send_json(204)
        else:
            self.send_json(403, {"error": "request_rejected"})

    def do_POST(self):
        if self.path != "/contact":
            return self.send_json(404, {"error": "not_found"})
        if not ENABLED:
            return self.send_json(503, {"error": "contact_disabled"})
        if self.headers.get("Origin") != SITE:
            return self.send_json(403, {"error": "request_rejected"})
        if self.headers.get("Transfer-Encoding") or self.headers.get_content_type() != "application/json":
            return self.send_json(415, {"error": "request_rejected"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_BODY:
                return self.send_json(413, {"error": "request_rejected"})
            obj = json.loads(self.rfile.read(length))
            key = self.headers.get("Idempotency-Key", "")
            if not isinstance(obj, dict) or set(obj) - {"name", "phone", "message", "website", "consentAccepted", "consentVersion"}:
                raise ValueError()
            if obj.get("website") or obj.get("consentAccepted") is not True or obj.get("consentVersion") != POLICY:
                raise ValueError()
            if not re.fullmatch(r"[\w-]{16,128}", key, re.ASCII):
                raise ValueError()
            name, phone, message = (obj[field].strip() if isinstance(obj.get(field), str) else "" for field in ("name", "phone", "message"))
            digits = re.sub(r"\D", "", phone)
            if not 0 < len(name) <= 120 or not 0 < len(message) <= 1000 or not re.fullmatch(r"\+?[0-9 ()-]{10,24}", phone) or not 10 <= len(digits) <= 15:
                raise ValueError()
            if any(ord(ch) < 32 and ch not in "\r\n\t" for field in (name, message) for ch in field):
                raise ValueError()
            response = accept(key, (name, phone, message, POLICY))
        except (ValueError, TimeoutError, UnicodeError):
            return self.send_json(400, {"error": "request_rejected"})
        except sqlite3.Error:
            return self.send_json(503, {"error": "contact_unavailable"})
        return self.send_json(*response)

if __name__ == "__main__":
    os.umask(0o077)
    init()
    HTTPServer(("127.0.0.1", int(os.environ.get("CONTACT_PORT", "45819"))), ContactHandler).serve_forever()
