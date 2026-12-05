# Core Contract: Event Taxonomy (D-5A)

Mọi sự kiện (Event) trong FilmOS được phát qua Event Bus và ghi nhận theo format Envelope chuẩn:

```json
{
  "id": "evt_01J8Y8P4F8",
  "type": "<domain>.<action>",
  "correlation_id": "EP001_SQ002_SC008_BT001_SH003",
  "timestamp": "2026-08-29T07:30:00Z",
  "payload": {}
}
```

---

## Danh mục Event Domains Đầy Đủ:

### 1. Account & Executor Events
- `account.registered`: `{ "account_id": "acc_01", "kind": "flow_veo", "label": "Google Profile 1" }`
- `account.cooldown`: `{ "account_id": "acc_01", "cooldown_until": "2026-08-29T08:00:00Z", "reason": "rate_limited" }`
- `account.quota_exhausted`: `{ "account_id": "acc_01", "used_today": 100, "daily_limit": 100 }`
- `account.disabled`: `{ "account_id": "acc_01", "reason": "auth_revoked" }`
- `credential.expiring`: `{ "credential_id": "cred_01", "expires_in_seconds": 3600 }`
- `credential.expired`: `{ "credential_id": "cred_01" }`
- `executor.online`: `{ "executor_id": "exec_chrome_01", "transport": "executor_extension", "account_id": "acc_01" }`
- `executor.offline`: `{ "executor_id": "exec_chrome_01", "reason": "browser_closed" }`
- `executor.stalled`: `{ "executor_id": "exec_chrome_01", "last_heartbeat": "2026-08-29T07:25:00Z" }`
- `provider.degraded`: `{ "provider_id": "veo", "model_id": "veo-3.1", "transport": "executor_extension", "failure_rate": 0.45, "reason": "server_busy" }`

### 2. Job Queue Lifecycle Events
- `job.queued`: `{ "job_id": "job_01", "project_id": "PRJ_01", "shot_id": "EP001_SQ002_SC008_BT001_SH003", "attempt_number": 1 }`
- `job.dispatched`: `{ "job_id": "job_01", "account_id": "acc_01", "lease_id": "lease_123", "leased_until": "2026-08-29T07:35:00Z" }`
- `job.submitting`: `{ "job_id": "job_01", "provider_id": "veo", "model_id": "veo-3.1" }`
- `job.rendered`: `{ "job_id": "job_01", "video_url": "file:///d:/renders/SH003_TK01.mp4", "duration_seconds": 6 }`
- `job.failed`: `{ "job_id": "job_01", "error_class": "transient", "error_message": "Generation timed out", "retriable": true }`

### 3. QC & Continuity Events
- `qc.evaluated`: `{ "take_id": "EP001_SQ002_SC008_BT001_SH003_TK01", "scorer": { "model": "gemini-2.5-flash-vision", "prompt_version": "qc-v1.2", "calibrated_at": null }, "scores": { "identity": 0.95, "continuity": 0.92 }, "verdict": "pass", "pass_score": 0.88 }`
- `qc.passed`: `{ "take_id": "EP001_SQ002_SC008_BT001_SH003_TK01", "end_frame_asset_id": "REF_EP001_SQ002_SC008_BT001_SH003_END" }`
- `qc.failed`: `{ "take_id": "EP001_SQ002_SC008_BT001_SH003_TK01", "failure_reasons": ["costume_drift"], "suggested_delta": "emphasize red dress" }`
- `continuity.observed`: `{ "shot_id": "EP001_SQ002_SC008_BT001_SH003", "observed_state": { "hair": "long_black", "costume": "red_palace" } }`
- `continuity.violation`: `{ "shot_id": "EP001_SQ002_SC008_BT001_SH003", "violations": [{ "field": "costume", "expected": "red_palace", "observed": "blue_dress" }] }`
