"""Persist observation times; Consul Raft indices are not wall-clock dates."""

import json
import os
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path


def observe_nodes(nodes, source):
    """Annotate one successful DC snapshot, keeping its initial inventory unknown.

    A changed ID/CreateIndex represents a new catalog incarnation. Missing nodes
    are never deleted, so an outage or filtered response cannot reset their date.
    """
    if not nodes:
        return nodes
    path = Path(os.environ.get("CONSUL_REGISTRATIONS_DB", "data/node-registrations.sqlite3"))
    path.parent.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc).isoformat()
    with closing(sqlite3.connect(path, timeout=30)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS sources (source TEXT PRIMARY KEY)")
        db.execute("""CREATE TABLE IF NOT EXISTS observations (
            source TEXT, identity TEXT, first_seen TEXT NOT NULL, baseline INTEGER NOT NULL,
            PRIMARY KEY (source, identity))""")
        db.execute("BEGIN IMMEDIATE")
        baseline = db.execute("SELECT 1 FROM sources WHERE source=?", (source,)).fetchone() is None
        db.execute("INSERT OR IGNORE INTO sources VALUES (?)", (source,))
        result = []
        for node in nodes:
            identity = json.dumps([node.get("Datacenter", ""), node.get("Node", ""),
                                   node.get("ID", ""), node.get("CreateIndex", 0)])
            db.execute("INSERT OR IGNORE INTO observations VALUES (?, ?, ?, ?)",
                       (source, identity, now, int(baseline)))
            first_seen, initial = db.execute(
                "SELECT first_seen, baseline FROM observations WHERE source=? AND identity=?",
                (source, identity)).fetchone()
            result.append(dict(node, Registration={"first_seen_at": first_seen,
                                                   "initial_inventory": bool(initial)}))
    return result
