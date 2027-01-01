"""Cuenta las visitas y descargas del drive de apps. Sin cuentas ni direcciones IP."""
import json
import os
import re
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = Path(os.environ.get("APPS_DB", ROOT / "data" / "apps.db"))
ORIGIN = os.environ.get("APPS_ORIGIN", "https://nilsonlopezdev.github.io")
KINDS = ("entrada", "apk", "web")
MAX_ROWS = 200_000
lock, hits = threading.Lock(), []


def connect():
    DB.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB, timeout=15)
    con.execute("CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, ts INTEGER, visitor TEXT, kind TEXT, app TEXT, device TEXT)")
    return con


def device(agent):
    for key, name in (("Android", "Android"), ("iPhone", "iPhone"), ("iPad", "iPad"),
                      ("Windows", "Windows"), ("Mac OS", "Mac"), ("Linux", "Linux")):
        if key in agent:
            return name
    return "Otro"


def known_apps():
    return {a["id"] for a in json.loads((ROOT / "apps.json").read_text(encoding="utf-8"))}


def save(data, agent):
    if not isinstance(data, dict):
        return False
    visitor, kind, app = data.get("v"), data.get("t"), data.get("a") or ""
    if not isinstance(visitor, str) or not re.fullmatch(r"[a-z0-9]{6,16}", visitor) or kind not in KINDS:
        return False
    if kind != "entrada" and app not in known_apps():
        return False
    now = time.time()
    with lock:
        hits[:] = [t for t in hits if t > now - 60]
        if len(hits) >= 120:  # freno general contra el abuso
            return False
        hits.append(now)
        con = connect()
        with con:
            cur = con.execute("INSERT INTO events(ts,visitor,kind,app,device) VALUES(?,?,?,?,?)",
                              (int(now), visitor, kind, app if kind != "entrada" else "", device(agent)))
            con.execute("DELETE FROM events WHERE id <= ?", (cur.lastrowid - MAX_ROWS,))
        con.close()
    return True


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def reply(self, code):
        self.send_response(code)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        self.reply(204 if self.path.endswith("/salud") else 404)

    def do_POST(self):
        if not self.path.endswith("/evento") or self.headers.get("Origin") != ORIGIN:
            return self.reply(403)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 300:
                return self.reply(400)
            ok = save(json.loads(self.rfile.read(size)), self.headers.get("User-Agent", ""))
        except ValueError:
            ok = False
        self.reply(204 if ok else 400)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    connect().close()
    ThreadingHTTPServer((os.environ.get("HOST", "127.0.0.1"), int(os.environ.get("PORT", 8097))), Handler).serve_forever()
