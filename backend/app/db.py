"""SQLite persistence layer for datasets, analysis runs, and active state."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "customer_segmentation.db"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS datasets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                source TEXT NOT NULL DEFAULT 'upload',
                row_count INTEGER NOT NULL,
                col_count INTEGER NOT NULL,
                columns_json TEXT NOT NULL,
                csv_content TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS analysis_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_id INTEGER NOT NULL,
                dataset_name TEXT NOT NULL,
                algorithm TEXT NOT NULL,
                k INTEGER,
                silhouette REAL,
                davies_bouldin REAL,
                calinski_harabasz REAL,
                params_json TEXT NOT NULL,
                summary_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS app_state (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )
        conn.commit()


def create_dataset(
    name: str,
    csv_content: str,
    row_count: int,
    col_count: int,
    columns: list[str],
    source: str = "upload",
) -> int:
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO datasets (name, source, row_count, col_count, columns_json, csv_content, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (name, source, row_count, col_count, json.dumps(columns), csv_content, utc_now_iso()),
        )
        conn.commit()
        return int(cur.lastrowid)


def list_datasets() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, name, source, row_count, col_count, columns_json, created_at FROM datasets ORDER BY id DESC"
        ).fetchall()
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "source": r["source"],
            "row_count": r["row_count"],
            "col_count": r["col_count"],
            "columns": json.loads(r["columns_json"]),
            "created_at": r["created_at"],
        }
        for r in rows
    ]


def get_dataset(dataset_id: int) -> Optional[dict[str, Any]]:
    with get_conn() as conn:
        r = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
    if not r:
        return None
    return {
        "id": r["id"],
        "name": r["name"],
        "source": r["source"],
        "row_count": r["row_count"],
        "col_count": r["col_count"],
        "columns": json.loads(r["columns_json"]),
        "csv_content": r["csv_content"],
        "created_at": r["created_at"],
    }


def delete_dataset(dataset_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM datasets WHERE id = ?", (dataset_id,))
        conn.commit()
        return cur.rowcount > 0


def record_run(
    dataset_id: int,
    dataset_name: str,
    algorithm: str,
    k: Optional[int],
    silhouette: Optional[float],
    davies_bouldin: Optional[float],
    calinski_harabasz: Optional[float],
    params: dict[str, Any],
    summary: dict[str, Any],
) -> int:
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO analysis_runs
            (dataset_id, dataset_name, algorithm, k, silhouette, davies_bouldin, calinski_harabasz, params_json, summary_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                dataset_id,
                dataset_name,
                algorithm,
                k,
                silhouette,
                davies_bouldin,
                calinski_harabasz,
                json.dumps(params),
                json.dumps(summary),
                utc_now_iso(),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)


def list_runs(limit: int = 50) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM analysis_runs ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [
        {
            "id": r["id"],
            "dataset_id": r["dataset_id"],
            "dataset_name": r["dataset_name"],
            "algorithm": r["algorithm"],
            "k": r["k"],
            "silhouette": r["silhouette"],
            "davies_bouldin": r["davies_bouldin"],
            "calinski_harabasz": r["calinski_harabasz"],
            "params": json.loads(r["params_json"]),
            "summary": json.loads(r["summary_json"]),
            "created_at": r["created_at"],
        }
        for r in rows
    ]


def delete_run(run_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM analysis_runs WHERE id = ?", (run_id,))
        conn.commit()
        return cur.rowcount > 0


def set_state(key: str, value: Any) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO app_state (key, value, updated_at) VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at
            """,
            (key, json.dumps(value), utc_now_iso()),
        )
        conn.commit()


def get_state(key: str, default: Any = None) -> Any:
    with get_conn() as conn:
        r = conn.execute("SELECT value FROM app_state WHERE key = ?", (key,)).fetchone()
    if not r:
        return default
    return json.loads(r["value"])
