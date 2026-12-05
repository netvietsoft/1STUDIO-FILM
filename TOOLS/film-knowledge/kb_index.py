#!/usr/bin/env python3
"""
1STUDIO Film Knowledge Distillation Factory — SQLite WAL + FTS5 Retrieval Index
Pure Python 3.13 stdlib (sqlite3 WAL mode + FTS5, json, argparse, pathlib, hashlib).
Zero external packages, zero hardcoded workspace paths.

Commands:
  build   --kb-dir <path> --db <path>
  search  --query <q> [--domain <d>] [--scope production|research|all] [--limit <n>] [--db <path>]

Hard Production Retrieval Filter (--scope production, default):
  - status IN ('APPROVED', 'VERIFIED_STATIC', 'VERIFIED_EXPERIMENT')
  - rights_status NOT IN ('UNKNOWN', 'REVOKED', 'EXPIRED', 'RESEARCH_ONLY', 'PROHIBITED')
  - is_stale = 0
  NEVER returns HYPOTHESIS, DRAFT, REJECTED, DEPRECATED, REVOKED, RESEARCH_ONLY, or stale items!
"""

import argparse
import hashlib
import json
import os
import re
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

PRODUCTION_ALLOWED_STATUSES = ("APPROVED", "VERIFIED_STATIC", "VERIFIED_EXPERIMENT")
PRODUCTION_BLOCKED_RIGHTS = ("UNKNOWN", "REVOKED", "EXPIRED", "RESEARCH_ONLY", "PROHIBITED")


def default_kb_dir() -> Path:
    env_root = os.environ.get("STUDIO_ROOT")
    if env_root:
        return Path(env_root).resolve() / "PROJECTS" / "ai-film-knowledge-base"
    return Path(__file__).resolve().parents[2] / "PROJECTS" / "ai-film-knowledge-base"


def default_db_path(kb_dir: Path) -> Path:
    return kb_dir / "registry" / ".kb_index.sqlite"


def parse_iso_dt(value: str | None) -> datetime | None:
    if not value or not isinstance(value, str):
        return None
    try:
        cleaned = value.strip()
        if cleaned.endswith("Z"):
            cleaned = cleaned[:-1] + "+00:00"
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def is_date_stale(date_str: str | None, now_dt: datetime) -> int:
    dt = parse_iso_dt(date_str)
    if dt is None:
        return 0
    return 1 if dt <= now_dt else 0


def read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    rows: list[dict] = []
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            s = line.strip()
            if not s:
                continue
            rows.append(json.loads(s))
    return rows


def strictest_rights(values: list[str]) -> str:
    norm = [str(v or "UNKNOWN").strip().upper() for v in values if v is not None]
    if not norm:
        return "UNKNOWN"
    for bad in ("REVOKED", "PROHIBITED", "EXPIRED", "UNKNOWN", "RESEARCH_ONLY", "RESTRICTED"):
        if bad in norm:
            return bad
    return norm[0]


def connect_wal(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        DROP TABLE IF EXISTS kb_fts;
        DROP TABLE IF EXISTS records;
        DROP TABLE IF EXISTS sources;
        DROP TABLE IF EXISTS evidence;
        DROP TABLE IF EXISTS rights_registry;
        DROP TABLE IF EXISTS index_meta;

        CREATE TABLE index_meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE sources (
            source_id TEXT PRIMARY KEY,
            source_tier TEXT NOT NULL,
            title TEXT NOT NULL,
            rights_status TEXT NOT NULL,
            validation_status TEXT,
            review_due_at TEXT,
            raw_json TEXT NOT NULL
        );

        CREATE TABLE evidence (
            evidence_id TEXT PRIMARY KEY,
            source_id TEXT NOT NULL,
            locator TEXT NOT NULL,
            content_hash TEXT NOT NULL,
            observation TEXT NOT NULL,
            raw_json TEXT NOT NULL
        );

        CREATE TABLE rights_registry (
            rights_id TEXT PRIMARY KEY,
            subject_id TEXT NOT NULL,
            rights_status TEXT NOT NULL,
            expires_at TEXT,
            raw_json TEXT NOT NULL
        );

        CREATE TABLE records (
            record_id TEXT PRIMARY KEY,
            record_type TEXT NOT NULL,
            domain TEXT NOT NULL,
            status TEXT NOT NULL,
            rights_status TEXT NOT NULL,
            is_stale INTEGER NOT NULL DEFAULT 0,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            tags TEXT NOT NULL,
            source_ids_json TEXT NOT NULL,
            evidence_ids_json TEXT NOT NULL,
            exceptions_json TEXT NOT NULL,
            test_ids_json TEXT NOT NULL,
            raw_json TEXT NOT NULL
        );

        CREATE VIRTUAL TABLE kb_fts USING fts5(
            record_id UNINDEXED,
            record_type UNINDEXED,
            domain,
            title,
            body,
            tags,
            tokenize='unicode61'
        );
        """
    )


def build_index(kb_dir: Path, db_path: Path, now_dt: datetime) -> dict:
    reg_dir = kb_dir / "registry"
    sources = read_jsonl(reg_dir / "sources.jsonl")
    evidence = read_jsonl(reg_dir / "evidence.jsonl")
    claims = read_jsonl(reg_dir / "claims.jsonl")
    models = read_jsonl(reg_dir / "model-capabilities.jsonl")
    tools = read_jsonl(reg_dir / "tool-registry.jsonl")
    rights = read_jsonl(reg_dir / "rights-registry.jsonl")

    rules_path = kb_dir / "rules" / "film-rules.json"
    rules = json.loads(rules_path.read_text(encoding="utf-8")).get("rules", []) if rules_path.exists() else []

    cw_path = kb_dir / "failures" / "af-err-crosswalk.json"
    crosswalk = json.loads(cw_path.read_text(encoding="utf-8")).get("crosswalk", []) if cw_path.exists() else []

    sources_by_id = {s["source_id"]: s for s in sources if "source_id" in s}
    rights_by_subject = {r["subject_id"]: r for r in rights if "subject_id" in r}

    conn = connect_wal(db_path)
    try:
        journal_mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
        init_schema(conn)

        for s in sources:
            conn.execute(
                "INSERT INTO sources VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    s["source_id"],
                    s.get("source_tier", "E"),
                    s.get("title", ""),
                    s.get("rights_status", "UNKNOWN"),
                    s.get("validation_status", "DRAFT"),
                    s.get("review_due_at"),
                    json.dumps(s, ensure_ascii=False),
                ),
            )

        for e in evidence:
            conn.execute(
                "INSERT INTO evidence VALUES (?, ?, ?, ?, ?, ?)",
                (
                    e["evidence_id"],
                    e.get("source_id", ""),
                    e.get("locator", ""),
                    e.get("content_hash", ""),
                    e.get("observation", ""),
                    json.dumps(e, ensure_ascii=False),
                ),
            )

        for r in rights:
            conn.execute(
                "INSERT INTO rights_registry VALUES (?, ?, ?, ?, ?)",
                (
                    r["rights_id"],
                    r.get("subject_id", ""),
                    r.get("rights_status", "UNKNOWN"),
                    r.get("expires_at"),
                    json.dumps(r, ensure_ascii=False),
                ),
            )

        indexed_count = 0
        prod_eligible_count = 0

        def insert_record(
            record_id: str,
            record_type: str,
            domain: str,
            status: str,
            rights_status: str,
            stale: int,
            title: str,
            body: str,
            tags: str,
            source_ids: list[str],
            evidence_ids: list[str],
            exceptions: list[str],
            test_ids: list[str],
            raw_obj: dict,
        ) -> None:
            nonlocal indexed_count, prod_eligible_count
            norm_status = str(status or "DRAFT").upper()
            norm_rights = str(rights_status or "UNKNOWN").upper()
            conn.execute(
                "INSERT INTO records VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    record_id,
                    record_type,
                    domain,
                    norm_status,
                    norm_rights,
                    stale,
                    title,
                    body,
                    tags,
                    json.dumps(source_ids, ensure_ascii=False),
                    json.dumps(evidence_ids, ensure_ascii=False),
                    json.dumps(exceptions, ensure_ascii=False),
                    json.dumps(test_ids, ensure_ascii=False),
                    json.dumps(raw_obj, ensure_ascii=False),
                ),
            )
            conn.execute(
                "INSERT INTO kb_fts (record_id, record_type, domain, title, body, tags) VALUES (?, ?, ?, ?, ?, ?)",
                (record_id, record_type, domain, title, body, tags),
            )
            indexed_count += 1
            if (
                norm_status in PRODUCTION_ALLOWED_STATUSES
                and norm_rights not in PRODUCTION_BLOCKED_RIGHTS
                and stale == 0
            ):
                prod_eligible_count += 1

        # Claims
        for c in claims:
            s_ids = c.get("source_ids", []) or []
            e_ids = c.get("evidence_ids", []) or []
            r_vals = [c.get("rights_status")]
            stale_flag = is_date_stale(c.get("review_due_at"), now_dt)
            for sid in s_ids:
                src = sources_by_id.get(sid)
                if src:
                    r_vals.append(src.get("rights_status"))
                    if is_date_stale(src.get("review_due_at"), now_dt):
                        stale_flag = 1
                rr = rights_by_subject.get(sid)
                if rr:
                    r_vals.append(rr.get("rights_status"))
                    if is_date_stale(rr.get("expires_at"), now_dt):
                        stale_flag = 1
            eff_rights = strictest_rights(r_vals)
            tags = " ".join(
                (c.get("scope") or [])
                + (c.get("conditions") or [])
                + (c.get("test_ids") or [])
                + [c.get("claim_type", "")]
            )
            insert_record(
                record_id=c["id"],
                record_type="claim",
                domain=c.get("domain", "general"),
                status=c.get("status", "DRAFT"),
                rights_status=eff_rights,
                stale=stale_flag,
                title=f"{c['id']} ({c.get('domain', 'general')})",
                body=c.get("claim", ""),
                tags=tags,
                source_ids=s_ids,
                evidence_ids=e_ids,
                exceptions=c.get("exceptions") or [],
                test_ids=c.get("test_ids") or [],
                raw_obj=c,
            )

        # Rules
        for r in rules:
            sid = r.get("source_id")
            src = sources_by_id.get(sid) if sid else None
            eff_rights = strictest_rights([src.get("rights_status") if src else "APPROVED_COMMERCIAL"])
            stale_flag = is_date_stale(src.get("review_due_at"), now_dt) if src else 0
            body = json.dumps({"when": r.get("when"), "assert": r.get("assert"), "on_fail": r.get("on_fail")}, ensure_ascii=False)
            tags = " ".join((r.get("scope") or []) + (r.get("test_ids") or []) + [r.get("stage", ""), r.get("severity", "")])
            insert_record(
                record_id=r["id"],
                record_type="rule",
                domain=r.get("domain", "continuity"),
                status=r.get("status", "DRAFT"),
                rights_status=eff_rights,
                stale=stale_flag,
                title=f"{r['id']} [{r.get('severity', 'blocking')}] {r.get('stage', '')}",
                body=body,
                tags=tags,
                source_ids=[sid] if sid else [],
                evidence_ids=[r["evidence_id"]] if r.get("evidence_id") else [],
                exceptions=r.get("exceptions") or [],
                test_ids=r.get("test_ids") or [],
                raw_obj=r,
            )

        # Model capabilities
        for m in models:
            rid = f"MODEL::{m['provider_id']}::{m['model_id']}"
            rr = rights_by_subject.get(m["provider_id"])
            eff_rights = strictest_rights([m.get("rights_status"), rr.get("rights_status") if rr else None])
            stale_flag = is_date_stale(m.get("expires_at"), now_dt)
            body = json.dumps(
                {
                    "supported_modes": m.get("supported_modes"),
                    "max_reference_count": m.get("max_reference_count"),
                    "start_end_support": m.get("start_end_support"),
                    "commercial_scope": m.get("commercial_scope"),
                },
                ensure_ascii=False,
            )
            tags = " ".join((m.get("supported_modes") or []) + [m.get("transport", ""), m.get("provider_id", "")])
            insert_record(
                record_id=rid,
                record_type="model_capability",
                domain="generation",
                status=m.get("status", "DRAFT"),
                rights_status=eff_rights,
                stale=stale_flag,
                title=f"{m['provider_id']} / {m['model_id']}",
                body=body,
                tags=tags,
                source_ids=[],
                evidence_ids=[m["license_evidence_id"]] if m.get("license_evidence_id") else [],
                exceptions=[],
                test_ids=[],
                raw_obj=m,
            )

        # Tool registry
        for t in tools:
            rid = t["tool_id"]
            rr = rights_by_subject.get(rid)
            eff_rights = strictest_rights([t.get("rights_status"), rr.get("rights_status") if rr else None])
            insert_record(
                record_id=rid,
                record_type="tool",
                domain="technical-engineering",
                status=t.get("status", "DRAFT"),
                rights_status=eff_rights,
                stale=0,
                title=f"{t['tool_id']} {t.get('name', '')}",
                body=f"path={t.get('path')} license={t.get('license')} runtime={t.get('runtime')}",
                tags=" ".join((t.get("restrictions") or []) + [t.get("license", "")]),
                source_ids=[],
                evidence_ids=[],
                exceptions=[],
                test_ids=[],
                raw_obj=t,
            )

        # Crosswalk AF-ERR -> FC_*
        for item in crosswalk:
            rid = f"CROSSWALK::{item['af_err_id']}"
            tags = " ".join((item.get("failure_classes") or []) + (item.get("test_ids") or []) + [item.get("default_retake_level", "")])
            insert_record(
                record_id=rid,
                record_type="crosswalk",
                domain="failure-engineering",
                status="APPROVED",
                rights_status="APPROVED_COMMERCIAL",
                stale=0,
                title=f"{item['af_err_id']}: {item.get('title', '')}",
                body=f"{item.get('title', '')} | FC: {', '.join(item.get('failure_classes') or [])} | Gate: {item.get('sop_gate', '')}",
                tags=tags,
                source_ids=["SRC-INTERNAL-BRUNO-EP01-FORENSIC"],
                evidence_ids=["EVID-BRUNO-EP01-FORENSIC"],
                exceptions=[],
                test_ids=item.get("test_ids") or [],
                raw_obj=item,
            )

        digest = hashlib.sha256(f"{indexed_count}:{prod_eligible_count}:{now_dt.isoformat()}".encode("utf-8")).hexdigest()
        meta_rows = [
            ("built_at", now_dt.isoformat()),
            ("journal_mode", str(journal_mode)),
            ("total_records", str(indexed_count)),
            ("production_eligible_records", str(prod_eligible_count)),
            ("build_digest", digest),
        ]
        conn.executemany("INSERT INTO index_meta VALUES (?, ?)", meta_rows)
        conn.commit()

        return {
            "ok": True,
            "db_path": str(db_path),
            "journal_mode": str(journal_mode),
            "total_records": indexed_count,
            "production_eligible_records": prod_eligible_count,
            "counts": {
                "sources": len(sources),
                "evidence": len(evidence),
                "claims": len(claims),
                "rules": len(rules),
                "models": len(models),
                "tools": len(tools),
                "rights": len(rights),
                "crosswalk": len(crosswalk),
            },
            "built_at": now_dt.isoformat(),
        }
    finally:
        conn.close()


def sanitize_fts_query(raw_query: str) -> str:
    tokens = re.findall(r"[\w]+", raw_query or "", flags=re.UNICODE)
    if not tokens:
        return ""
    return " OR ".join(f'"{t}"' for t in tokens)


def search_index(
    db_path: Path,
    query: str,
    domain: str | None = None,
    scope: str = "production",
    record_type: str | None = None,
    limit: int = 10,
) -> dict:
    if not db_path.exists():
        return {"ok": False, "code": "INDEX_NOT_FOUND", "db_path": str(db_path), "results": []}

    fts_expr = sanitize_fts_query(query)
    if not fts_expr:
        return {"ok": False, "code": "EMPTY_QUERY", "results": []}

    conn = connect_wal(db_path)
    try:
        where_clauses = ["kb_fts MATCH ?"]
        params: list = [fts_expr]

        if scope == "production":
            status_placeholders = ",".join("?" for _ in PRODUCTION_ALLOWED_STATUSES)
            rights_placeholders = ",".join("?" for _ in PRODUCTION_BLOCKED_RIGHTS)
            where_clauses.append(f"r.status IN ({status_placeholders})")
            params.extend(PRODUCTION_ALLOWED_STATUSES)
            where_clauses.append(f"r.rights_status NOT IN ({rights_placeholders})")
            params.extend(PRODUCTION_BLOCKED_RIGHTS)
            where_clauses.append("r.is_stale = 0")
        elif scope == "research":
            where_clauses.append("r.status NOT IN ('REVOKED', 'REJECTED')")
            where_clauses.append("r.rights_status NOT IN ('REVOKED', 'PROHIBITED')")
        # scope == 'all' applies no status/rights filter (audit only)

        if domain:
            where_clauses.append("r.domain = ?")
            params.append(domain)
        if record_type:
            where_clauses.append("r.record_type = ?")
            params.append(record_type)

        sql = f"""
            SELECT
                r.record_id,
                r.record_type,
                r.domain,
                r.status,
                r.rights_status,
                r.is_stale,
                r.title,
                r.body,
                r.source_ids_json,
                r.evidence_ids_json,
                r.exceptions_json,
                r.test_ids_json,
                bm25(kb_fts) AS rank_score
            FROM kb_fts
            JOIN records r ON r.record_id = kb_fts.record_id
            WHERE {' AND '.join(where_clauses)}
            ORDER BY rank_score ASC, r.record_id ASC
            LIMIT ?
        """
        params.append(max(1, int(limit)))

        rows = conn.execute(sql, params).fetchall()
        results = []
        for row in rows:
            results.append(
                {
                    "record_id": row["record_id"],
                    "record_type": row["record_type"],
                    "domain": row["domain"],
                    "status": row["status"],
                    "rights_status": row["rights_status"],
                    "is_stale": bool(row["is_stale"]),
                    "production_eligible": (
                        row["status"] in PRODUCTION_ALLOWED_STATUSES
                        and row["rights_status"] not in PRODUCTION_BLOCKED_RIGHTS
                        and not bool(row["is_stale"])
                    ),
                    "title": row["title"],
                    "body": row["body"],
                    "source_ids": json.loads(row["source_ids_json"]),
                    "evidence_ids": json.loads(row["evidence_ids_json"]),
                    "exceptions": json.loads(row["exceptions_json"]),
                    "test_ids": json.loads(row["test_ids_json"]),
                    "bm25_score": round(float(row["rank_score"]), 6),
                }
            )

        return {
            "ok": True,
            "scope": scope,
            "query": query,
            "domain": domain,
            "count": len(results),
            "results": results,
        }
    finally:
        conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="1STUDIO Film Knowledge SQLite WAL + FTS5 Index")
    sub = parser.add_subparsers(dest="command", required=True)

    p_build = sub.add_parser("build", help="Build SQLite WAL + FTS5 knowledge index")
    p_build.add_argument("--kb-dir", type=str, default=None, help="Path to ai-film-knowledge-base directory")
    p_build.add_argument("--db", type=str, default=None, help="Output SQLite DB path")
    p_build.add_argument("--now", type=str, default=None, help="ISO timestamp for staleness calculation")

    p_search = sub.add_parser("search", help="Search knowledge index with scope/rights/freshness gates")
    p_search.add_argument("--query", "-q", type=str, required=True, help="Search query")
    p_search.add_argument("--domain", type=str, default=None, help="Filter by domain")
    p_search.add_argument("--scope", type=str, choices=["production", "research", "all"], default="production")
    p_search.add_argument("--type", type=str, default=None, help="Filter by record_type")
    p_search.add_argument("--limit", type=int, default=10, help="Max results")
    p_search.add_argument("--kb-dir", type=str, default=None, help="Path to ai-film-knowledge-base directory")
    p_search.add_argument("--db", type=str, default=None, help="SQLite DB path")

    args = parser.parse_args()
    kb_dir = Path(args.kb_dir).resolve() if args.kb_dir else default_kb_dir()
    db_path = Path(args.db).resolve() if args.db else default_db_path(kb_dir)

    if args.command == "build":
        now_dt = parse_iso_dt(args.now) if args.now else datetime.now(timezone.utc)
        if now_dt is None:
            print(json.dumps({"ok": False, "error": "Invalid --now ISO timestamp"}), file=sys.stderr)
            return 2
        res = build_index(kb_dir, db_path, now_dt)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0 if res.get("ok") else 1

    if args.command == "search":
        res = search_index(
            db_path=db_path,
            query=args.query,
            domain=args.domain,
            scope=args.scope,
            record_type=args.type,
            limit=args.limit,
        )
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0 if res.get("ok") else 1

    return 2


if __name__ == "__main__":
    raise SystemExit(main())
