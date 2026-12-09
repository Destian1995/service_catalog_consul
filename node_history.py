"""Rolling history of server disappearances from complete Consul snapshots."""

import json
import os
import sqlite3
import time
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from pathlib import Path


RETENTION_HOURS = 72


def _cutoff():
    return time.time() - RETENTION_HOURS * 3600


@contextmanager
def _db():
    default_path = Path(__file__).parent / "data" / "node-history.sqlite3"
    path = Path(os.environ.get("CONSUL_NODE_HISTORY_DB", default_path))
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path, timeout=15)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.executescript("""
            CREATE TABLE IF NOT EXISTS sources (
                source TEXT PRIMARY KEY, checked_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS inventory (
                source TEXT REFERENCES sources(source) ON DELETE CASCADE,
                node_key TEXT, node TEXT NOT NULL,
                PRIMARY KEY (source, node_key)
            );
            CREATE TABLE IF NOT EXISTS disappearances (
                source TEXT, node_key TEXT, node TEXT NOT NULL, cluster TEXT NOT NULL,
                last_seen_at REAL NOT NULL, missing_at REAL NOT NULL, returned_at REAL,
                PRIMARY KEY (source, node_key, missing_at)
            );
            CREATE INDEX IF NOT EXISTS disappearances_by_time ON disappearances(missing_at);
        """)
        yield db


def record_snapshot(source, cluster, nodes, checked_at):
    """Reconcile one connection's latest successful, unfiltered scan."""
    inventory = {}
    for node in nodes:
        key = json.dumps([node["Datacenter"], node["Node"].casefold()])
        inventory[key] = json.dumps({
            "Node": node["Node"], "Address": node["Address"], "Datacenter": node["Datacenter"],
            "Meta": {"system_name": node["Meta"]["system_name"]},
        }, ensure_ascii=False)

    with _db() as db:
        db.execute("BEGIN IMMEDIATE")
        cutoff = _cutoff()
        db.execute("DELETE FROM disappearances WHERE missing_at < ?", (cutoff,))
        db.execute("DELETE FROM sources WHERE checked_at < ?", (cutoff,))
        previous = db.execute("SELECT checked_at FROM sources WHERE source = ?", (source,)).fetchone()
        # Concurrent workers may finish an older scan after a newer scan has committed.
        if checked_at < cutoff or (previous and checked_at <= previous["checked_at"]):
            return

        old_inventory = dict(db.execute("SELECT node_key, node FROM inventory WHERE source = ?", (source,)))
        no_longer_present = old_inventory.keys() - inventory.keys()
        db.executemany(
            """INSERT INTO disappearances (source, node_key, node, cluster, last_seen_at, missing_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            ((source, key, old_inventory[key], cluster, previous["checked_at"], checked_at)
             for key in no_longer_present),
        )
        db.executemany(
            "UPDATE disappearances SET returned_at = ? WHERE source = ? AND node_key = ? AND returned_at IS NULL",
            ((checked_at, source, key) for key in inventory.keys() - old_inventory.keys()),
        )
        db.execute(
            """INSERT INTO sources VALUES (?, ?)
               ON CONFLICT(source) DO UPDATE SET checked_at = excluded.checked_at""",
            (source, checked_at),
        )
        db.executemany("DELETE FROM inventory WHERE source = ? AND node_key = ?",
                       ((source, key) for key in no_longer_present))
        db.executemany(
            """INSERT INTO inventory VALUES (?, ?, ?)
               ON CONFLICT(source, node_key) DO UPDATE SET node = excluded.node""",
            ((source, key, node) for key, node in inventory.items() if old_inventory.get(key) != node),
        )


def _timestamp(value):
    return datetime.fromtimestamp(value, timezone.utc).isoformat() if value is not None else None


def missing_nodes():
    with _db() as db:
        rows = db.execute(
            """SELECT node, cluster, last_seen_at, missing_at, returned_at FROM disappearances
               WHERE missing_at >= ? ORDER BY missing_at DESC, cluster, node_key""",
            (_cutoff(),),
        )
        return [
            dict(json.loads(row["node"]), cluster=row["cluster"],
                 last_seen_at=_timestamp(row["last_seen_at"]), missing_at=_timestamp(row["missing_at"]),
                 returned_at=_timestamp(row["returned_at"]))
            for row in rows
        ]
