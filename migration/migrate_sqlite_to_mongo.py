"""One-time copy of the old SQLite data into MongoDB. Safe to re-run (upserts by id).

Run this on YOUR computer (not committed to GitHub):
    pip install pymongo
    export MONGODB_URI='mongodb+srv://USER:PASS@dealsure.akfqg0s.mongodb.net/'   # Windows: set MONGODB_URI=...
    python migration/migrate_sqlite_to_mongo.py
"""
import json
import os
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import db  # noqa: E402

SQLITE = Path(__file__).with_name("database.sqlite")


def _j(v, default):
    try:
        return json.loads(v) if v else default
    except Exception:
        return default


def migrate(sqlite_path, mongo_db):
    s = sqlite3.connect(sqlite_path)
    s.row_factory = sqlite3.Row
    db.ensure_indexes(mongo_db)
    counts = {}

    n = 0
    for r in s.execute("SELECT * FROM users"):
        mongo_db.users.replace_one({"_id": r["id"]}, {"_id": r["id"], "username": r["username"],
                                   "password": r["password"], "role": r["role"]}, upsert=True)
        n += 1
    counts["users"] = n

    n = 0
    for r in s.execute("SELECT * FROM campaigns"):
        doc = {"_id": r["id"], "name": r["name"], "brandName": r["brandName"], "creatorName": r["creatorName"],
               "deadline": r["deadline"], "platforms": _j(r["platforms"], []),
               "deliverables": _j(r["deliverables"], {}), "status": r["status"],
               "activityLog": _j(r["activityLog"], []), "currentProposal": _j(r["currentProposal"], None),
               "finalAmount": r["finalAmount"], "submissions": _j(r["submissions"], {}),
               "contractHash": r["contractHash"], "fraudRisk": r["fraudRisk"],
               "brandOwnerId": r["brandOwnerId"], "creatorOwnerId": r["creatorOwnerId"]}
        mongo_db.campaigns.replace_one({"_id": r["id"]}, doc, upsert=True)
        n += 1
    counts["campaigns"] = n

    n = 0
    for r in s.execute("SELECT * FROM profiles"):
        mongo_db.profiles.replace_one({"_id": r["userId"]}, {"_id": r["userId"], "displayName": r["displayName"] or "",
                                      "bio": r["bio"] or "", "description": r["description"] or "",
                                      "profileCode": r["profileCode"]}, upsert=True)
        n += 1
    counts["profiles"] = n

    n = 0
    for r in s.execute("SELECT * FROM settings"):
        mongo_db.settings.replace_one({"_id": r["userId"]}, {"_id": r["userId"],
                                      "emailNotifications": bool(r["emailNotifications"]),
                                      "pushNotifications": bool(r["pushNotifications"])}, upsert=True)
        n += 1
    counts["settings"] = n
    return counts


if __name__ == "__main__":
    if not os.environ.get("MONGODB_URI"):
        sys.exit("Set MONGODB_URI first (see the docstring at the top of this file).")
    mdb = db.get_db()
    mdb.client.admin.command("ping")
    done = migrate(SQLITE, mdb)
    print("Copied from SQLite:", done)
    print("Now in MongoDB:", {c: mdb[c].count_documents({}) for c in ("users", "campaigns", "profiles", "settings")})
