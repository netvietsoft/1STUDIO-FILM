#!/usr/bin/env python3
"""
1STUDIO Film Core V3.1 — SQLite WAL Atomic Engine, Online Backup & Restore Helper
Zero external dependencies (Python 3.13 stdlib sqlite3 3.50.4+).

Protocol:
  Reads a single UTF-8 JSON request object from stdin and writes a single UTF-8 JSON
  response object to stdout. All SQL statements are parameterized via ? placeholders.

Supported operations (`op`):
  - migrate: Run ordered .sql migrations atomically inside BEGIN IMMEDIATE + ensure_ddl/columns
  - tx:      Execute ordered SQL ops & atomic SQL guards inside ONE BEGIN IMMEDIATE transaction
  - backup:  Consistent hot WAL backup via sqlite3.Connection.backup() + SHA-256 manifest
  - restore: Integrity-checked restore from backup via sqlite3.Connection.backup()
  - integrity: Check PRAGMA integrity_check, foreign_key_check, journal_mode, table counts
"""

import hashlib
import json
import os
import sqlite3
import sys
import tempfile
from datetime import datetime, timezone


def utc_now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def sha256_text(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def classify_sqlite_error(exc):
    msg = str(exc)
    low = msg.lower()
    if (
        isinstance(exc, (OSError, PermissionError))
        or "readonly" in low
        or "read-only" in low
        or "disk i/o" in low
        or "database or disk is full" in low
        or "unable to open database" in low
        or "attempt to write a readonly" in low
        or "no space left" in low
        or "cannot open" in low
        or "permission denied" in low
    ):
        return {
            "ok": False,
            "code": "STORAGE_UNAVAILABLE",
            "retryable": True,
            "message": msg,
        }
    if "unique constraint failed" in low or "primary key" in low:
        return {
            "ok": False,
            "code": "UNIQUE_CONSTRAINT_VIOLATION",
            "retryable": False,
            "message": msg,
        }
    if "foreign key constraint failed" in low:
        return {
            "ok": False,
            "code": "FOREIGN_KEY_VIOLATION",
            "retryable": False,
            "message": msg,
        }
    if "database is locked" in low or "database table is locked" in low:
        return {
            "ok": False,
            "code": "STORAGE_LOCKED",
            "retryable": True,
            "message": msg,
        }
    return {
        "ok": False,
        "code": "SQLITE_ERROR",
        "retryable": False,
        "message": msg,
    }


def split_sql_statements(sql_text):
    """Split SQL script into individual executable statements while preserving triggers/quotes."""
    statements = []
    buf = []
    for line in sql_text.splitlines():
        stripped = line.strip()
        if not buf and (not stripped or stripped.startswith("--")):
            continue
        buf.append(line)
        candidate = "\n".join(buf)
        if sqlite3.complete_statement(candidate):
            stmt = candidate.strip()
            if stmt:
                # Strip bare transaction control wrappers so outer BEGIN IMMEDIATE controls atomicity
                upper_clean = stmt.rstrip(";").strip().upper()
                if upper_clean not in (
                    "BEGIN",
                    "BEGIN TRANSACTION",
                    "BEGIN IMMEDIATE",
                    "BEGIN DEFERRED",
                    "BEGIN EXCLUSIVE",
                    "COMMIT",
                    "COMMIT TRANSACTION",
                    "END",
                    "END TRANSACTION",
                ):
                    statements.append(stmt)
            buf = []
    leftover = "\n".join(buf).strip()
    if leftover and not all(
        (not ln.strip() or ln.strip().startswith("--")) for ln in leftover.splitlines()
    ):
        statements.append(leftover)
    return statements


def open_conn(db_path, read_only=False, busy_timeout_ms=5000):
    if not read_only:
        parent = os.path.dirname(os.path.abspath(db_path))
        if parent:
            os.makedirs(parent, exist_ok=True)
        conn = sqlite3.connect(
            db_path,
            timeout=max(1.0, busy_timeout_ms / 1000.0),
            isolation_level=None,
        )
    else:
        uri = f"file:{os.path.abspath(db_path)}?mode=ro"
        conn = sqlite3.connect(
            uri,
            uri=True,
            timeout=max(1.0, busy_timeout_ms / 1000.0),
            isolation_level=None,
        )
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute(f"PRAGMA busy_timeout = {int(busy_timeout_ms)};")
    cur.execute("PRAGMA foreign_keys = ON;")
    if not read_only:
        cur.execute("PRAGMA journal_mode = WAL;")
        cur.execute("PRAGMA synchronous = FULL;")
    return conn


def row_to_dict(row):
    if row is None:
        return None
    return {k: row[k] for k in row.keys()}


def list_tables(conn):
    cur = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    )
    return [r[0] for r in cur.fetchall()]


def get_table_counts(conn):
    counts = {}
    for tbl in list_tables(conn):
        row = conn.execute(f'SELECT COUNT(*) AS cnt FROM "{tbl}"').fetchone()
        counts[tbl] = int(row[0]) if row else 0
    return counts


def op_migrate(req):
    db_path = req["db_path"]
    migrations = req.get("migrations") or []
    ensure_sql = req.get("ensure_sql") or ""
    ensure_columns = req.get("ensure_columns") or {}
    ensure_indexes = req.get("ensure_indexes") or []
    simulate_mid_tx_error = bool(req.get("simulate_mid_tx_error", False))
    busy_timeout_ms = int(req.get("busy_timeout_ms", 5000))

    conn = open_conn(db_path, read_only=False, busy_timeout_ms=busy_timeout_ms)
    try:
        cur = conn.cursor()
        jm_row = cur.execute("PRAGMA journal_mode;").fetchone()
        journal_mode = str(jm_row[0]).lower() if jm_row else "unknown"

        cur.execute("BEGIN IMMEDIATE;")
        try:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version INTEGER PRIMARY KEY,
                    name TEXT NOT NULL,
                    applied_at TEXT NOT NULL
                )
                """
            )
            existing_rows = cur.execute(
                "SELECT version, name FROM schema_migrations"
            ).fetchall()
            existing = {int(r["version"]): r["name"] for r in existing_rows}

            applied = []
            skipped = []

            for mig in migrations:
                version = int(mig["version"])
                name = str(mig.get("name", f"migration_{version}"))
                sql_text = str(mig["sql"])
                if version in existing:
                    skipped.append(name)
                    continue
                stmts = split_sql_statements(sql_text)
                for stmt in stmts:
                    # PRAGMA synchronous / journal_mode cannot be executed inside BEGIN IMMEDIATE
                    # (connection already enforces WAL, foreign_keys=ON, busy_timeout before BEGIN)
                    if stmt.lstrip().upper().startswith("PRAGMA "):
                        continue
                    cur.execute(stmt)
                cur.execute(
                    "INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
                    (version, name, utc_now_iso()),
                )
                applied.append(name)

            if simulate_mid_tx_error:
                raise RuntimeError("SIMULATED_MID_TX_MIGRATION_ERROR")

            if ensure_sql:
                for stmt in split_sql_statements(ensure_sql):
                    cur.execute(stmt)

            for table_name, cols in ensure_columns.items():
                info_rows = cur.execute(f'PRAGMA table_info("{table_name}")').fetchall()
                present_cols = {r["name"] for r in info_rows}
                for col_spec in cols:
                    col_name = col_spec["name"]
                    col_def = col_spec["definition"]
                    if col_name not in present_cols:
                        cur.execute(
                            f'ALTER TABLE "{table_name}" ADD COLUMN "{col_name}" {col_def}'
                        )
                        present_cols.add(col_name)

            for idx_sql in ensure_indexes:
                cur.execute(idx_sql)

            cur.execute("COMMIT;")
        except Exception:
            try:
                cur.execute("ROLLBACK;")
            except Exception:
                pass
            raise

        tables = list_tables(conn)
        fk_check = cur.execute("PRAGMA foreign_keys;").fetchone()
        sync_check = cur.execute("PRAGMA synchronous;").fetchone()
        return {
            "ok": True,
            "db_path": os.path.abspath(db_path),
            "sqlite_version": sqlite3.sqlite_version,
            "journal_mode": journal_mode,
            "synchronous": int(sync_check[0]) if sync_check else 0,
            "foreign_keys": int(fk_check[0]) if fk_check else 0,
            "applied": applied,
            "skipped": skipped,
            "tables": tables,
        }
    finally:
        conn.close()


def op_tx(req):
    db_path = req["db_path"]
    ops = req.get("ops") or []
    read_only = bool(req.get("read_only", False))
    simulate_mid_tx_error_at = req.get("simulate_mid_tx_error_at", None)
    busy_timeout_ms = int(req.get("busy_timeout_ms", 5000))

    conn = open_conn(db_path, read_only=read_only, busy_timeout_ms=busy_timeout_ms)
    try:
        cur = conn.cursor()
        cur.execute("BEGIN;" if read_only else "BEGIN IMMEDIATE;")
        results = []
        try:
            for idx, step in enumerate(ops):
                if (
                    simulate_mid_tx_error_at is not None
                    and int(simulate_mid_tx_error_at) == idx
                ):
                    raise RuntimeError(f"SIMULATED_MID_TX_FAILURE_AT_STEP_{idx}")

                mode = step.get("mode", "run")
                sql = step["sql"]
                params = step.get("params") or []

                if mode == "assert_sql":
                    row = cur.execute(sql, params).fetchone()
                    row_dict = row_to_dict(row)
                    passed = bool(row_dict and row_dict.get("ok"))
                    if not passed:
                        cur.execute("ROLLBACK;")
                        return {
                            "ok": False,
                            "aborted": True,
                            "step_index": idx,
                            "code": step.get("fail_code", "ASSERTION_FAILED"),
                            "status": step.get("fail_status", 409),
                            "retryable": bool(step.get("fail_retryable", False)),
                            "message": step.get("fail_message", "SQL guard failed"),
                            "details": row_dict,
                        }
                    results.append({"mode": "assert_sql", "row": row_dict})
                elif mode == "one":
                    row = cur.execute(sql, params).fetchone()
                    results.append(row_to_dict(row))
                elif mode == "all":
                    rows = cur.execute(sql, params).fetchall()
                    results.append([row_to_dict(r) for r in rows])
                elif mode == "run_assert_changes":
                    cur.execute(sql, params)
                    expected = int(step.get("expected_changes", 1))
                    if cur.rowcount != expected:
                        cur.execute("ROLLBACK;")
                        return {
                            "ok": False,
                            "aborted": True,
                            "step_index": idx,
                            "code": step.get("fail_code", "CONCURRENT_MODIFICATION"),
                            "status": step.get("fail_status", 409),
                            "retryable": bool(step.get("fail_retryable", False)),
                            "message": step.get(
                                "fail_message",
                                f"Expected {expected} row changes, got {cur.rowcount}",
                            ),
                            "details": {"changes": cur.rowcount, "expected": expected},
                        }
                    results.append(
                        {"changes": cur.rowcount, "lastInsertRowid": cur.lastrowid}
                    )
                else:
                    cur.execute(sql, params)
                    results.append(
                        {"changes": cur.rowcount, "lastInsertRowid": cur.lastrowid}
                    )

            cur.execute("COMMIT;")
        except Exception:
            try:
                cur.execute("ROLLBACK;")
            except Exception:
                pass
            raise

        return {"ok": True, "results": results}
    finally:
        conn.close()


def op_backup(req):
    db_path = os.path.abspath(req["db_path"])
    dest_path = os.path.abspath(req["dest_path"])
    manifest_path = req.get("manifest_path") or (dest_path + ".manifest.json")
    manifest_path = os.path.abspath(manifest_path)
    busy_timeout_ms = int(req.get("busy_timeout_ms", 5000))

    if not os.path.exists(db_path):
        return {
            "ok": False,
            "code": "SOURCE_DB_NOT_FOUND",
            "retryable": False,
            "message": f"Source database does not exist: {db_path}",
        }

    dest_parent = os.path.dirname(dest_path)
    if dest_parent:
        os.makedirs(dest_parent, exist_ok=True)

    # Remove stale target WAL/SHM if overwriting an old backup path
    for suffix in ("-wal", "-shm"):
        p = dest_path + suffix
        if os.path.exists(p):
            os.unlink(p)

    src_conn = sqlite3.connect(db_path, timeout=max(1.0, busy_timeout_ms / 1000.0))
    dst_conn = sqlite3.connect(dest_path, timeout=max(1.0, busy_timeout_ms / 1000.0))
    try:
        src_conn.execute(f"PRAGMA busy_timeout = {int(busy_timeout_ms)};")
        # Real SQLite Online Backup API — consistent hot WAL snapshot!
        src_conn.backup(dst_conn)
        dst_conn.commit()
    finally:
        dst_conn.close()
        src_conn.close()

    # Verify backup integrity immediately
    verify_conn = sqlite3.connect(dest_path)
    try:
        ic_rows = verify_conn.execute("PRAGMA integrity_check;").fetchall()
        ic_vals = [str(r[0]) for r in ic_rows]
        if ic_vals != ["ok"]:
            return {
                "ok": False,
                "code": "BACKUP_INTEGRITY_FAILED",
                "retryable": False,
                "message": f"Backup integrity_check failed: {ic_vals}",
            }
        table_counts = get_table_counts(verify_conn)
    finally:
        verify_conn.close()

    digest = sha256_file(dest_path)
    byte_size = os.path.getsize(dest_path)
    manifest = {
        "schema_version": "3.1.0",
        "backup_path": dest_path,
        "source_db_path": db_path,
        "sha256": digest,
        "byte_size": byte_size,
        "integrity_check": "ok",
        "sqlite_version": sqlite3.sqlite_version,
        "table_counts": table_counts,
        "created_at": utc_now_iso(),
    }
    manifest_parent = os.path.dirname(manifest_path)
    if manifest_parent:
        os.makedirs(manifest_parent, exist_ok=True)
    with open(manifest_path, "w", encoding="utf-8") as mf:
        json.dump(manifest, mf, indent=2)

    return {
        "ok": True,
        "backup_path": dest_path,
        "manifest_path": manifest_path,
        "manifest": manifest,
    }


def op_restore(req):
    backup_path = os.path.abspath(req["backup_path"])
    target_path = os.path.abspath(req["target_path"])
    manifest_path = req.get("manifest_path")
    if manifest_path is None:
        default_mp = backup_path + ".manifest.json"
        if os.path.exists(default_mp):
            manifest_path = default_mp
    busy_timeout_ms = int(req.get("busy_timeout_ms", 5000))

    if not os.path.exists(backup_path):
        return {
            "ok": False,
            "code": "BACKUP_NOT_FOUND",
            "retryable": False,
            "message": f"Backup file not found: {backup_path}",
        }

    actual_sha = sha256_file(backup_path)
    if manifest_path and os.path.exists(manifest_path):
        with open(manifest_path, "r", encoding="utf-8") as mf:
            manifest = json.load(mf)
        expected_sha = manifest.get("sha256")
        if expected_sha and expected_sha != actual_sha:
            return {
                "ok": False,
                "code": "BACKUP_CHECKSUM_MISMATCH",
                "retryable": False,
                "message": f"Backup SHA-256 mismatch: expected {expected_sha}, got {actual_sha}",
            }

    # Verify backup file integrity BEFORE touching target_path
    src_conn = sqlite3.connect(backup_path, timeout=max(1.0, busy_timeout_ms / 1000.0))
    try:
        ic_rows = src_conn.execute("PRAGMA integrity_check;").fetchall()
        ic_vals = [str(r[0]) for r in ic_rows]
        if ic_vals != ["ok"]:
            return {
                "ok": False,
                "code": "BACKUP_CORRUPT",
                "retryable": False,
                "message": f"Backup failed PRAGMA integrity_check: {ic_vals}",
            }

        target_parent = os.path.dirname(target_path)
        if target_parent:
            os.makedirs(target_parent, exist_ok=True)

        # Stage restore via Online Backup API into temp file, then atomically replace target
        fd, tmp_target = tempfile.mkstemp(
            prefix=".restore_", suffix=".sqlite", dir=target_parent
        )
        os.close(fd)
        try:
            dst_conn = sqlite3.connect(tmp_target)
            try:
                src_conn.backup(dst_conn)
                dst_conn.commit()
            finally:
                dst_conn.close()

            # Verify staged restore
            chk_conn = sqlite3.connect(tmp_target)
            try:
                chk_ic = [
                    str(r[0]) for r in chk_conn.execute("PRAGMA integrity_check;").fetchall()
                ]
                if chk_ic != ["ok"]:
                    raise RuntimeError(f"Restored staging DB corrupt: {chk_ic}")
            finally:
                chk_conn.close()

            # Remove stale WAL/SHM on target before swap so SQLite doesn't replay old WAL!
            for suffix in ("-wal", "-shm"):
                p = target_path + suffix
                if os.path.exists(p):
                    os.unlink(p)
            os.replace(tmp_target, target_path)
        except Exception:
            if os.path.exists(tmp_target):
                try:
                    os.unlink(tmp_target)
                except Exception:
                    pass
            raise
    finally:
        src_conn.close()

    # Re-enable WAL + FK on restored target and inspect counts
    restored_conn = open_conn(target_path, read_only=False, busy_timeout_ms=busy_timeout_ms)
    try:
        ic_final = [
            str(r[0]) for r in restored_conn.execute("PRAGMA integrity_check;").fetchall()
        ]
        fk_violations = [
            row_to_dict(r)
            for r in restored_conn.execute("PRAGMA foreign_key_check;").fetchall()
        ]
        table_counts = get_table_counts(restored_conn)
    finally:
        restored_conn.close()

    return {
        "ok": ic_final == ["ok"] and len(fk_violations) == 0,
        "target_path": target_path,
        "backup_sha256": actual_sha,
        "integrity_check": ic_final[0] if ic_final else "unknown",
        "foreign_key_violations": fk_violations,
        "table_counts": table_counts,
        "restored_at": utc_now_iso(),
    }


def op_integrity(req):
    db_path = os.path.abspath(req["db_path"])
    busy_timeout_ms = int(req.get("busy_timeout_ms", 5000))
    conn = open_conn(db_path, read_only=False, busy_timeout_ms=busy_timeout_ms)
    try:
        ic = [str(r[0]) for r in conn.execute("PRAGMA integrity_check;").fetchall()]
        fk = [row_to_dict(r) for r in conn.execute("PRAGMA foreign_key_check;").fetchall()]
        jm = str(conn.execute("PRAGMA journal_mode;").fetchone()[0]).lower()
        sync_val = int(conn.execute("PRAGMA synchronous;").fetchone()[0])
        counts = get_table_counts(conn)
        return {
            "ok": ic == ["ok"] and len(fk) == 0,
            "sqlite_version": sqlite3.sqlite_version,
            "journal_mode": jm,
            "synchronous": sync_val,
            "integrity_check": ic,
            "foreign_key_violations": fk,
            "table_counts": counts,
        }
    finally:
        conn.close()


def main():
    raw = sys.stdin.read()
    if not raw.strip():
        sys.stdout.write(
            json.dumps({"ok": False, "code": "EMPTY_REQUEST", "message": "Empty stdin JSON"})
        )
        return

    try:
        req = json.loads(raw)
        op = req.get("op")
        if op == "migrate":
            resp = op_migrate(req)
        elif op == "tx":
            resp = op_tx(req)
        elif op == "backup":
            resp = op_backup(req)
        elif op == "restore":
            resp = op_restore(req)
        elif op == "integrity":
            resp = op_integrity(req)
        else:
            resp = {
                "ok": False,
                "code": "UNKNOWN_OP",
                "retryable": False,
                "message": f"Unsupported sqlite_engine op: {op}",
            }
    except Exception as exc:
        resp = classify_sqlite_error(exc)

    sys.stdout.write(json.dumps(resp, ensure_ascii=False))


if __name__ == "__main__":
    main()
