# FilmOS — AI Film Studio Operating System
## MASTER TECHNICAL SPECIFICATION V1.1 (UNIFIED & COMPLETE)

> **Tài liệu:** FilmOS Unified Architecture & Reference System Specification  
> **Phiên bản:** v1.1 Unified (Cập nhật sau Review Vòng 1 — 29/08/2026)  
> **Nguồn tổng hợp:** 
> - Kiến trúc gốc V1.0 (`filmos-v1-extracted.md`)
> - 18 Quyết định Review Kỹ thuật (`Docs/Decisions/decision-log.md`)
> - Reference System Spec v1.0 (`filmos-reference-system-extracted.md`)
> - 5 Bổ sung D-R5 (`D-R5` review findings)
> - Tiếp thu toàn bộ 29 điểm review đối kháng từ `review-TASK-003.md`
> 
> **Mục tiêu:** Nguồn sự thật kỹ thuật duy nhất cho toàn bộ hệ thống FilmOS.

---

# MỤC LỤC
1. [Tầm nhìn, Nguyên tắc Bất biến & Quyết định Nền tảng](#1-tầm-nhìn-nguyên-tắc-bất-biến--quyết-định-nền-tảng)
2. [Kiến trúc Tổng thể & 5 Tầng Hệ thống](#2-kiến-trúc-tổng-thể--5-tầng-hệ-thống)
3. [Hierarchy Dự án 10 Tầng Bắt Buộc](#3-hierarchy-dự-án-10-tầng-bắt-buộc)
4. [Film DSL & Shot Manifest v1 (Draft)](#4-film-dsl--shot-manifest-v1-draft)
5. [Cờ Honored vs Aspirational & Quy tắc Compiler](#5-cờ-honored-vs-aspirational--quy-tắc-compiler)
6. [Reference System & Registry](#6-reference-system--registry)
7. [Provider Gateway & 2-Transport Adapters](#7-provider-gateway--2-transport-adapters)
8. [Smart Router v1 (Rule-Based)](#8-smart-router-v1-rule-based)
9. [Điều phối, Hàng đợi & State Machine](#9-điều-phối-hàng-đợi--state-machine)
10. [Continuity Engine & 2 Lớp State](#10-continuity-engine--2-lớp-state)
11. [Vision QC, Scorer Contract & Adaptive Retake](#11-vision-qc-scorer-contract--adaptive-retake)
12. [Hậu kỳ, VO-First Audio Clock & Xuất bản](#12-hậu-kỳ-vo-first-audio-clock--xuất-bản)
13. [Data Model & SQLite WAL Schema](#13-data-model--sqlite-wal-schema)
14. [Event Taxonomy Chuẩn](#14-event-taxonomy-chuẩn)
15. [Chiến lược Kiểm thử Phase 0](#15-chiến-lược-kiểm-thử-phase-0)
16. [Trang Chung Sống 2 Hệ, Cutover Gate & Kill Criteria](#16-trang-chung-sống-2-hệ-cutover-gate--kill-criteria)
17. [Kế hoạch Triển khai & Lộ trình Tái sắp](#17-kế-hoạch-triển-khai--lộ-trình-tái-sắp)

---

# 1. TẦM NHÌN, NGUYÊN TẮC BẤT BIẾN & QUYẾT ĐỊNH NỀN TẢNG

## 1.1 Tầm nhìn (Vision)
FilmOS là một **Hệ điều hành xưởng phim AI (AI Film Studio OS)**. Hệ thống phân rã quy trình sản xuất phim thành các phòng ban chuyên trách, agent/skill và worker nhỏ, mỗi thành phần có phân quyền, input/output schema, state machine và event rõ ràng. LLM đảm nhiệm suy luận sáng tạo; Workflow Engine đảm nhiệm tính chắc chắn, retry, idempotency và điều phối; Media Workers đảm nhiệm các tác vụ nặng như image/video/audio render.

## 1.2 Bảng 18 Quyết định Kiến trúc Bắt buộc (Decision Log Ref)
| Mã | Quyết định | Nội dung & Ràng buộc cốt lõi |
|---|---|---|
| **D-3B** | **Greenfield độc lập** | FilmOS xây mới hoàn toàn, không retrofit lên ExtentionVideo hay AI Studio cũ. |
| **D-8B** | **10 Tầng tường minh** | Bắt buộc khai báo đủ 10 tầng hierarchy (`ORGANIZATION` → ... → `TAKE` → `RENDER/ASSET`), không tầng suy biến. |
| **D-1A** | **2-Transport Gateway** | Hỗ trợ song song `ApiProvider` (Kling, Seedance...) và `ExecutorProvider` (Chrome extension CDP). |
| **D-2A** | **Continuity 2 lớp** | Phân định rạch ròi giữa `declared` (ý đồ kịch bản) và `observed` (frame thực tế từ take đã PASS). |
| **D-4A** | **DSL & Schema Semver** | Khai báo `dsl_version` semver, namespace `x_provider` làm escape hatch. |
| **D-T3** | **Honored vs Aspirational** | Mọi field DSL mang cờ `honored\|aspirational` theo `(provider, transport)` dựa trên bằng chứng A/B; Router/Repair chỉ được vặn field `honored`. |
| **D-5A** | **Event Taxonomy mở rộng** | Thêm nhóm `account.*`, `credential.*`, `executor.*`, `provider.degraded` kèm payload chuẩn `{account_id, provider_id, reason}`. |
| **D-6A** | **Scorer Contract & Unsure=Pass** | `QCResult` mang object `scorer{model, prompt_version, calibrated_at}`; áp dụng luật bảo thủ **`unsure = pass`**. |
| **D-T2** | **QC v1 Human-in-the-Loop** | Điểm QC giai đoạn v1 là gợi ý; con người duyệt 1-click; auto-retake chỉ bật per failure-class sau pre-study 50 video. |
| **D-7A** | **Router v1 Rule-Based** | Điều phối model theo hard constraints + bảng ưu tiên tĩnh theo shot-type, luôn log lý do `routing_reason`. |
| **D-9A** | **Test Strategy Phase 0** | Schema-validation mọi artifact, Golden scenario replay harness, Bench runner regression, Concurrency test cho queue, Mock providers E2E. |
| **D-10A**| **StatusBatch & Progress** | Adapter bắt buộc có `statusBatch` + map đủ terminal states; progress là counter cộng dồn + job reconcile định kỳ. |
| **D-T1** | **Phase -1 Đo Kinh tế** | Đo chi phí/quota/fail-rate thực tế 1 phim chuẩn 90s; tách biệt `quota-account` ≠ `money-API`; retake trên subscription account mặc định cần duyệt tay. |
| **D-T4** | **Lộ trình Tái sắp** | P-1 Đo → P0 Khóa Lõi Nhỏ (ID, Event, Provider IF; DSL/QC draft) → P1 Vertical Slice CÓ THOẠI & EDIT THÔ → P2 Capability Verification → P3 Continuity → P4+ Web Studio. |
| **D-T5** | **Chung sống 2 hệ** | Pipeline cũ freeze bugfix-only (+ghi corpus); Cutover gate khi đạt Acceptance #1 liên tục 2 tuần; có Kill/Pivot criteria. |
| **D-M1** | **Skill là Thin Client** | Package Skill/CLI chỉ là thin client giao tiếp với FilmOS server qua MCP shim; bỏ khái niệm core chạy headless trong skill. |
| **D-M2** | **Khảo sát vi-VN** | Khảo sát chất lượng TTS tiếng Việt cảm xúc, lipsync viseme, ASR alignment trong Phase -1 trước khi cam kết Voice Dept vi-VN. |
| **D-M4** | **Idempotency & Retention** | Tách biệt `dedupe-on-submission` ≠ `intentional retake`; take rejected giữ 7 ngày rồi xóa, approved take + provenance giữ vĩnh viễn. |

## 1.3 Thứ bậc Quyền lực Tuyệt đối (Authority Order)
```
HUMAN PIN (Ưu tiên tuyệt đối, điểm thưởng +10000)
      ↓
SERIES CANON (Đặc điểm bất biến của nhân vật & thế giới)
      ↓
APPROVED ASSET (Ảnh tham chiếu đã được duyệt bởi con người)
      ↓
CONTINUITY OBSERVED STATE (Trạng thái trích xuất từ Take đã QC PASS)
      ↓
SHOT REFERENCE (Storyboard / Bố cục dự kiến)
      ↓
STYLE / LIGHTING REFERENCE (Tham chiếu phong cách nghệ thuật)
      ↓
LLM INFERENCE (Suy luận của mô hình AI)
```
> [!CAUTION]
> **Không commit lỗi model:** Trạng thái quan sát (`observed state`) chỉ được commit vào Continuity State sau khi Take đã **QC PASS** và xác nhận không vi phạm Series Canon.

---

# 2. KIẾN TRÚC TỔNG THỂ & 5 TẦNG HỆ THỐNG

```
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. STUDIO CONTROL PLANE                                                 │
│ Project Intake • Production Planner • Script Judges • Budget Guard      │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ creates Production DAG
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 2. CREATIVE & REASONING LAYER                                           │
│ Story Bible • Asset Bible • Film DSL IR • Prompt Compiler • Router      │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Shot Manifest + Reference Bundle
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 3. MEDIA EXECUTION LAYER                                                │
│ Job Queue (SQLite WAL) • Account Pool • 2-Transport Provider Gateway    │
│ [ExecutorProvider: Chrome Extension CDP] | [ApiProvider: Official API]  │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Raw Media Takes
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 4. VISION QC & CONTINUITY ENGINE                                        │
│ Prompt Alignment Check • Multi-weight Scorer • Corpus Logger • Retake   │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Approved Takes + Observed End-Frames
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 5. POST-PRODUCTION & MASTERING                                          │
│ VO-First Clock (vo_durations.json) • 5-Bus Audio • FFmpeg Concat/Master │
└─────────────────────────────────────────────────────────────────────────┘
```

---

# 3. HIERARCHY DỰ ÁN 10 TẦNG BẮT BUỘC

Theo `D-8B`, mọi entity trong hệ thống bắt buộc phải nằm trong chuỗi định danh 10 tầng:

```
1.  ORGANIZATION   : ORG_<slug>                           (Tổ chức sở hữu)
2.  WORKSPACE      : WS_<slug>                            (Không gian làm việc)
3.  PROJECT        : PRJ_<slug>                           (Dự án / Phim / Series)
4.  EPISODE        : EP<000>                              (Tập phim)
5.  SEQUENCE       : SQ<000>                              (Trường đoạn)
6.  SCENE          : SC<000>                              (Phân cảnh)
7.  BEAT           : BT<000>                              (Nhịp kịch bản / Ý kể)
8.  SHOT           : SH<000>                              (Khung hình / Cảnh quay)
9.  TAKE           : TK<00>                               (Lần bấm máy sinh video)
10. RENDER / ASSET : RND_<hash> / AST_<hash>              (File video / Media artifact)
```

### Canonical Composite ID Format:
- **Canonical Shot ID:** `{EPISODE}_{SEQUENCE}_{SCENE}_{BEAT}_{SHOT}`  
  *Ví dụ:* `EP001_SQ002_SC008_BT001_SH003`
- **Canonical Take ID:** `{CANONICAL_SHOT_ID}_{TAKE}`  
  *Ví dụ:* `EP001_SQ002_SC008_BT001_SH003_TK01`

---

# 4. FILM DSL & SHOT MANIFEST V1 (DRAFT)

> [!NOTE]
> **DRAFT STATUS (D-T4):** Schema Shot Manifest v1 được duy trì ở mức **DRAFT** trong Phase 0 và chỉ khóa cứng sau khi hoàn thành Phase 1 Vertical Slice.

```json
{
  "$schema": "https://filmos.ai/schemas/shot-manifest-v1.json",
  "dsl_version": "1.1.0-draft",
  "id": "EP001_SQ002_SC008_BT001_SH003",
  "project_id": "PRJ_XUYEN_KHONG_01",
  "hierarchy": {
    "organization_id": "ORG_NETVIET",
    "workspace_id": "WS_STUDIO_01",
    "project_id": "PRJ_XUYEN_KHONG_01",
    "episode_id": "EP001",
    "sequence_id": "SQ002",
    "scene_id": "SC008",
    "beat_id": "BT001",
    "shot_id": "SH003"
  },
  "story": {
    "purpose": "Nữ chính nhận ra Vương gia ở thế giới hiện đại",
    "beat": "recognition",
    "emotion_start": "confused",
    "emotion_end": "shocked",
    "story_importance": 0.85
  },
  "duration": {
    "target_seconds": 6,
    "min_seconds": 5,
    "max_seconds": 8
  },
  "characters": [
    {
      "id": "CHAR_NU_CHINH_01",
      "role": "primary",
      "costume_id": "COSTUME_NU_RED_01",
      "state": {
        "position": "left foreground",
        "orientation": "toward CHAR_VUONG_GIA_01",
        "emotion": "confused",
        "holding": null
      }
    },
    {
      "id": "CHAR_VUONG_GIA_01",
      "role": "secondary",
      "costume_id": "COSTUME_VUONGGIA_BLACK_01",
      "state": {
        "position": "right midground",
        "orientation": "toward CHAR_NU_CHINH_01",
        "emotion": "calm",
        "holding": null
      }
    }
  ],
  "location": {
    "id": "LOC_PALACE_BEDROOM_01",
    "blocking_zone": "bedside",
    "time": "night"
  },
  "props": [
    {
      "id": "PROP_JADE_01",
      "owner": "CHAR_VUONG_GIA_01",
      "state": "worn_on_belt"
    }
  ],
  "dialogue": {
    "speaker": "CHAR_NU_CHINH_01",
    "text": "Ngươi... tại sao lại có miếng ngọc bội này?",
    "emotion": "shocked_whisper",
    "speed_wpm": 130
  },
  "audio": {
    "native_audio_required": false,
    "ambience": "quiet ancient palace room at night, distant wind",
    "music_intent": "low suspense pulse rising to sharp piano note"
  },
  "camera": {
    "shot_size": "medium_close_up",
    "angle": "eye_level",
    "lens_intent": "portrait_compression",
    "movement": {
      "type": "slow_push_in",
      "intensity": 0.25
    },
    "focus": "CHAR_NU_CHINH_01"
  },
  "blocking": {
    "start": {
      "CHAR_NU_CHINH_01": "looking down at the jade pendant",
      "CHAR_VUONG_GIA_01": "standing still"
    },
    "action": [
      "female lead raises her eyes from the jade pendant",
      "she looks directly into the prince eyes",
      "recognition and shock appear on her face"
    ],
    "end": {
      "CHAR_NU_CHINH_01": "frozen in shock",
      "CHAR_VUONG_GIA_01": "maintains calm eye contact"
    }
  },
  "visual": {
    "style_id": "STYLE_REALISTIC_CINEMATIC",
    "director_lens": "villeneuve",
    "lighting": {
      "key": "warm candlelight",
      "fill": "cool moonlight",
      "contrast": "medium-high"
    },
    "color": "warm amber and muted blue"
  },
  "references": {
    "required_roles": [
      "character_identity",
      "costume",
      "location",
      "continuity_previous_frame"
    ],
    "pinned_assets": ["REF_EP001_SQ002_SC008_BT001_SH002_END"],
    "preferred_assets": [
      "REF_CHAR_NU_FRONT",
      "REF_CHAR_VUONGGIA_FRONT",
      "REF_COSTUME_NU_RED",
      "REF_LOC_PALACE_ROOM"
    ],
    "allow_selector_to_expand": true
  },
  "continuity": {
    "previous_shot": "EP001_SQ002_SC008_BT001_SH002",
    "previous_frame_asset": "REF_EP001_SQ002_SC008_BT001_SH002_END",
    "must_preserve": [
      "female lead red costume",
      "prince black costume",
      "jade pendant position on belt",
      "night candle and moonlight"
    ],
    "must_not_change": [
      "character face identity",
      "hairstyle",
      "room architecture"
    ]
  },
  "constraints": {
    "negative": [
      "no extra characters",
      "no costume change",
      "no modern objects",
      "no facial morphing",
      "no watermark",
      "no text overlay"
    ]
  },
  "routing": {
    "preferred_provider": null,
    "requirements": {
      "identity_consistency": 0.95,
      "reference_control": 0.95,
      "dialogue_complexity": 0.3,
      "action_complexity": 0.2,
      "cinematic_quality": 0.9
    }
  },
  "qc_contract": {
    "scorer": {
      "model": "gemini-2.5-flash-vision",
      "prompt_version": "qc-v1.2",
      "calibrated_at": null
    },
    "weights": {
      "identity": 0.25,
      "continuity": 0.20,
      "costume": 0.15,
      "emotion": 0.15,
      "blocking": 0.10,
      "artifact_free": 0.10,
      "camera": 0.05
    },
    "minimums": {
      "identity": 0.90,
      "costume": 0.90,
      "continuity": 0.90,
      "blocking": 0.80,
      "emotion": 0.80,
      "artifact_free": 0.90,
      "camera": 0.75
    },
    "pass_score": 0.88,
    "mode": "human_in_loop",
    "note": "Ngưỡng 0.90/0.88 là giá trị thiết kế ban đầu, sẽ hiệu chỉnh chính thức sau pre-study 50 video (TASK-005)"
  },
  "generation": {
    "take_limit": 3,
    "selected_take": null,
    "retake_strategy": "minimal_delta"
  },
  "x_provider": {
    "kling": {
      "element_id_female": "elem_nu_01",
      "element_id_male": "elem_nam_01"
    },
    "veo": {
      "camera_priority": "high",
      "prompt_version": "camera_first_v2"
    }
  }
}
```

---

# 5. CỜ HONORED VS ASPIRATIONAL & QUY TẮC COMPILER

Theo `D-T3`, mọi trường dữ liệu trong DSL mang cờ `honored` hoặc `aspirational` tùy thuộc vào cặp **`(provider_id, transport)`** dựa trên bằng chứng A/B thực nghiệm:

| Provider & Transport | Trường Honored (Model tuân thủ thật) | Trường Aspirational (Model chỉ nghe xấp xỉ/bỏ qua) |
|---|---|---|
| **Veo-3.1 (`executor_extension`)** | `camera.movement`, `camera.shot_size`, `first_frame`, `target_seconds` (4s/6s/8s), `constraints.negative` | `lens_intent` (50mm vs 35mm), `lighting.contrast`, `blocking.action[2]` (hành động phức tạp nhiều bước) |
| **Seedance-2.5 (`api`)** | `characters[].id` (Subject elements), `costume_id`, `location.id`, `camera.angle`, `duration` | `camera.lens_intent`, `lighting.fill`, micro-expressions |
| **Kling-O1 (`api`)** | `x_provider.kling.element_id` (Kling Elements), `first_frame`, `last_frame`, `camera.movement` | Complex multi-character gaze tracking, precise spatial meters |

> [!IMPORTANT]
> **Quy tắc Router & Repair:** Module Router và Repair/Retake Engine **CHỈ ĐƯỢC VẶN** các trường có cờ `honored`. Cấm điều chỉnh các trường `aspirational` để sửa lỗi vì model không kiểm soát được các trường này.

---

# 6. REFERENCE SYSTEM & REGISTRY

## 6.1 Cấu trúc Thư mục Registry
```
references/
├── characters/
│   └── CHAR_NU_CHINH_01/
│       ├── character.json
│       ├── identity/
│       │   ├── FACE_FRONT_v003.png
│       │   ├── FACE_3Q_LEFT_v003.png
│       │   ├── FACE_3Q_RIGHT_v003.png
│       │   └── PROFILE_LEFT_v002.png
│       └── expressions/
├── costumes/
│   └── COSTUME_NU_RED_01/
│       ├── costume.json
│       ├── FRONT.png
│       └── DETAIL.png
├── locations/
│   └── LOC_PALACE_BEDROOM_01/
│       ├── location.json
│       └── MASTER_WIDE.png
├── props/
│   └── PROP_JADE_01/
│       └── HERO.png
├── vehicles/
│   └── VEH_HORSE_CART_01/
│       └── HERO.png
├── shots/
│   └── EP001/SQ002/SC008/BT001/SH003/
│       ├── STORYBOARD.png
│       └── COMPOSITION.png
└── continuity/
    └── EP001/SQ002/SC008/BT001/
        └── SH002_END.png
```

## 6.2 19 Role Tham chiếu Chuẩn hóa
1. `character_identity`: Khóa diện mạo, khuôn mặt
2. `character_body`: Vóc dáng, hình thể
3. `character_expression`: Biểu cảm
4. `costume`: Trang phục
5. `accessory`: Phụ kiện
6. `location`: Bối cảnh không gian
7. `prop`: Đạo cụ
8. `vehicle`: Phương tiện
9. `shot_storyboard`: Storyboard của cảnh
10. `shot_composition`: Bố cục khung hình
11. `start_frame`: First frame bắt đầu
12. `target_end_frame`: Target frame kết thúc
13. `continuity_previous_frame`: Frame thực tế từ take trước đã PASS
14. `lighting_reference`: Ánh sáng
15. `color_reference`: Bảng màu
16. `style_reference`: Phong cách nghệ thuật
17. `pose_reference`: Tư thế
18. `action_reference`: Động tác
19. `camera_reference`: Góc quay/chuyển động máy

## 6.3 Thuật toán Xếp hạng Reference Selector Pipeline
$$ \text{ReferenceScore} = 0.30 \cdot \text{Role} + 0.25 \cdot \text{Relevance} + 0.20 \cdot \text{Canon} + 0.10 \cdot \text{Quality} + 0.10 \cdot \text{Continuity} + 0.05 \cdot \text{HumanPriority} $$
$$\text{Nếu } pinned = \text{true} \implies \text{Score} += 10000$$

### Quy tắc Compiler theo Case (Veo Budget Constraint):
- **Case A (Có First Frame):** `First Frame = Continuity Ref`, `Reference Images = [Char A Identity, Char B Identity, Costume/Location có điểm cao nhất]`, `Prompt = Camera + Action + Constraints`.
- **Case B (Không có First Frame, 1 Nhân vật):** `Ref 1 = Character Identity`, `Ref 2 = Costume`, `Ref 3 = Shot/Location Composition`.
- **Case C (Hai Nhân vật):** `Ref 1 = Char A Identity`, `Ref 2 = Char B Identity`, `Ref 3 = Shot Storyboard`; bối cảnh và trang phục được mô tả qua prompt.

---

# 7. PROVIDER GATEWAY & 2-TRANSPORT ADAPTERS

Theo `D-1A`, Provider Gateway phân biệt rạch ròi 2 transport:

```
                         ┌─────────────────────────────────────┐
                         │       PROVIDER GATEWAY ROUTER       │
                         └──────────────────┬──────────────────┘
                                            │
                     ┌──────────────────────┴──────────────────────┐
                     ▼                                             ▼
       ┌───────────────────────────┐                 ┌───────────────────────────┐
       │   ApiProvider Transport   │                 │ ExecutorProvider Transport│
       │ (Seedance, Kling, Runway) │                 │ (Veo / Google Flow Ext)   │
       ├───────────────────────────┤                 ├───────────────────────────┤
       │ • Official REST/gRPC API  │                 │ • Chrome Ext via CDP      │
       │ • Concurrency per API key │                 │ • Concurrency = 1/account │
       │ • Supports cancel()       │                 │ • No cancel (best-effort) │
       │ • Status via Webhook/Poll │                 │ • Status via Ingest/UI    │
       └───────────────────────────┘                 └───────────────────────────┘
```

### Provider Profile Structure (`provider-profiles/*.json`):
```json
{
  "provider_id": "veo",
  "model_id": "veo-3.1",
  "transport": "executor_extension",
  "capabilities": {
    "reference_images_max": 3,
    "first_frame": true,
    "last_frame": true,
    "camera_motion_control": true,
    "aspect_ratios": ["16:9", "9:16"],
    "durations_allowed": [4, 6, 8],
    "supports_cancel": false,
    "max_concurrency_per_account": 1,
    "honored_dsl_fields": ["camera.movement", "camera.shot_size", "first_frame", "target_seconds"],
    "aspirational_dsl_fields": ["camera.lens_intent", "visual.lighting", "blocking.action_steps"]
  },
  "compiler": "VeoFlowCompiler",
  "runtime_verified": true
}
```

---

# 8. SMART ROUTER V1 (RULE-BASED)

Theo `D-7A`, Router v1 hoạt động theo các tập luật tường minh (Hard Constraints & Static Priority Tables), không dùng công thức chấm điểm mờ khi chưa có dữ liệu:

1. **Hard Constraints Check:**
   - Provider phải hỗ trợ `aspect_ratio` và `duration_seconds` của shot.
   - Nếu shot bắt buộc `first_frame` $\implies$ chỉ route đến provider có `capabilities.first_frame == true`.
   - Nếu số lượng nhân vật $\ge 2$ và cần khóa mặt cả hai $\implies$ ưu tiên provider có `reference_images_max >= 3` hoặc hỗ trợ Kling Elements.
2. **Shot-Type Priority Matrix:**
   - *Close-up / Single Hero:* Veo-3.1 (Camera & Facial detail) $\to$ Seedance $\to$ Kling.
   - *Two-Person Dialogue:* Kling-O1 (Elements lock) $\to$ Seedance $\to$ Veo.
   - *Fast Action / Camera Sweep:* Veo-3.1 $\to$ Runway Gen-3 $\to$ Kling.
3. **Audit Logging:** Mọi quyết định điều phối đều phải log lý do tường minh (`routing_reason`).

---

# 9. ĐIỀU PHỐI, HÀNG ĐỢI & STATE MACHINE

- **Hàng đợi:** Bảng `job_queue` trong SQLite WAL với khóa `lease_id` và `leased_until`.
- **Idempotency:** `idempotency_key UNIQUE(project_id, shot_id, attempt_number)`.
- **State Machine Vòng Đời Take (Bao gồm Human Gate - D-T2):**
```
DRAFT ──▶ QUEUED ──▶ DISPATCHED ──▶ SUBMITTING ──▶ RENDERING ──▶ QC_EVALUATION
                                                                       │
                         ┌─────────────────────────────────────────────┴──────────┐
                         ▼                                                        ▼
            AWAITING_HUMAN_APPROVAL                                         AUTO_FAILED
           (VLM Gợi ý: Pass/Retake)                                      (Vi phạm Format/Crash)
                         │
             ┌───────────┴───────────┐
             ▼                       ▼
        PASS (Commit)          RETAKE (Minimal Delta)
             │                       │
             ▼                       ▼
    [Extract End Frame]      [Re-queue with Tweak]
```

---

# 10. CONTINUITY ENGINE & 2 LỚP STATE

Theo `D-2A`, Continuity State được phân chia thành 2 lớp rạch ròi:
1. **Declared State (Ý đồ kịch bản):** Nhân vật A mặc trang phục đỏ, đứng bên trái, hướng nhìn về bên phải.
2. **Observed State (Thực tế Take PASS):** VLM trích xuất từ frame cuối của Take đã **QC PASS**: nhân vật nữ áo đỏ, tóc búi cao, vị trí tọa độ `[0.25, 0.60]`.
- Nếu có độ lệch vượt ngưỡng $\implies$ Bắn sự kiện `continuity.violation`.
- **Chỉ commit Observed State vào Continuity Graph sau khi có phán quyết PASS từ con người hoặc QC Gate đã hiệu chuẩn.**

---

# 11. VISION QC, SCORER CONTRACT & ADAPTIVE RETAKE

## 11.1 Prompt Alignment Check 6 Bước (Unbiased Vision QA)
1. **Blind Description:** VLM mô tả video mà không đọc trước prompt gốc.
2. **Claim Decomposition:** Nổ prompt gốc thành các claim độc lập (Chủ thể, Trang phục, Động tác, Ánh sáng).
3. **Claim Verification:** Đối chiếu từng claim với bản mô tả khách quan.
4. **Side-by-side Reference Check:** So sánh crop khuôn mặt video với `FACE_FRONT_v003.png`.
5. **Scoring & Weighting:** Tính điểm theo hợp đồng `qc_contract`.
6. **Verdict & Routing:** Đưa ra gợi ý PASS hoặc RETAKE kèm delta điều chỉnh.

## 11.2 Luật Bảo thủ `unsure = pass` (D-6A)
Nếu VLM không đạt độ tự tin $\ge 90\%$ về việc phát hiện lỗi $\implies$ mặc định coi là `PASS` ở bước lọc tự động để tránh lãng phí credits render lại do nhận diện sai.

## 11.3 Corpus Logger (`D-C1` & `TASK-001`)
Mọi Take đều được ghi nhận vào `Docs/superpowers/research/corpus/corpus.jsonl`:
```json
{
  "ts": "2026-08-29T07:30:00Z",
  "shot_id": "EP001_SQ002_SC008_BT001_SH003",
  "provider_id": "veo",
  "model_id": "veo-3.1",
  "prompt": "Medium close up of female lead in ancient red palace costume...",
  "references_used": ["REF_CHAR_NU_FRONT", "REF_EP001_SQ002_SC008_BT001_SH002_END"],
  "video_url": "file:///d:/renders/SH003_TK01.mp4",
  "verdict": "pass",
  "verdict_reason": "Face consistent with ref, smooth camera motion",
  "qc_scores": {
    "identity": 0.95,
    "continuity": 0.92,
    "costume": 0.96,
    "emotion": 0.88,
    "blocking": 0.85,
    "artifact_free": 0.94,
    "camera": 0.90
  }
}
```

---

# 12. HẬU KỲ, VO-FIRST AUDIO CLOCK & XUẤT BẢN

1. **VO-First Master Clock:** Thời lượng từng shot được điều chỉnh tự động theo file âm thanh thoại `vo_durations.json` (tốc độ đọc tiếng Việt chuẩn ~140–160 wpm).
2. **5-Bus Audio Stems:**
   - Bus 1: Dialogue (Thoại trực tiếp)
   - Bus 2: Voice-Over (Lời dẫn truyện)
   - Bus 3: Sound FX (Tiếng động va chạm, bước chân)
   - Bus 4: Ambience (Tiếng không gian, gió, mưa)
   - Bus 5: Music (Nhạc nền) kèm Sidechain Ducking tự giảm 8dB khi có thoại.
3. **Mastering:** FFmpeg ghép nối với quy tắc Hard-cut mặc định, fade âm thanh 30ms tại mối cắt, burn-in phụ đề chuẩn ASS.
4. **Retention Policy (D-M4):** Take bị `rejected` lưu giữ 7 ngày rồi tự động dọn dẹp; approved take + provenance lưu vĩnh viễn.

---

# 13. DATA MODEL & SQLITE WAL SCHEMA

```sql
-- 1. Bảng tài khoản thực thi
CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    kind TEXT NOT NULL, -- 'flow_veo' | 'seedance' | 'kling'
    status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'cooldown' | 'quota_exhausted' | 'disabled'
    credits_left INTEGER DEFAULT 0,
    daily_limit INTEGER DEFAULT NULL, -- [chờ số liệu thực tế từ TASK-002]
    used_today INTEGER DEFAULT 0,
    cooldown_until DATETIME,
    chrome_profile_hint TEXT,
    meta_json TEXT
);

-- 2. Bảng Reference Assets
CREATE TABLE reference_assets (
    asset_id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    role TEXT NOT NULL,
    path TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'draft', -- 'draft' | 'approved' | 'deprecated' | 'rejected'
    scope_json TEXT NOT NULL, -- {organization_id, workspace_id, project_id, series, episode_id, sequence_id, scene_id, beat_id, shot_id}
    priority INTEGER DEFAULT 50,
    pinned BOOLEAN DEFAULT 0,
    quality_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. Bảng Provider Bindings (Kling Elements hết hạn 30 ngày - D-R5)
CREATE TABLE provider_bindings (
    id TEXT PRIMARY KEY,
    subject_type TEXT NOT NULL, -- 'character' | 'costume'
    subject_id TEXT NOT NULL,
    provider_id TEXT NOT NULL, -- 'kling'
    binding_id TEXT NOT NULL, -- 'elem_xxx' (có phí tạo, hết hạn 30 ngày)
    registered_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    source_asset_ids TEXT NOT NULL
);

-- 4. Bảng Hàng đợi Sản xuất
CREATE TABLE job_queue (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    shot_id TEXT NOT NULL, -- Canonical Shot ID: EP001_SQ002_SC008_BT001_SH003
    attempt_number INTEGER DEFAULT 1,
    idempotency_key TEXT UNIQUE NOT NULL,
    account_id TEXT,
    lease_id TEXT,
    leased_until DATETIME,
    status TEXT NOT NULL DEFAULT 'queued', -- 'queued' | 'dispatched' | 'submitting' | 'rendering' | 'done' | 'failed'
    payload_json TEXT NOT NULL,
    result_json TEXT,
    last_error TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

# 14. EVENT TAXONOMY CHUẨN

Mọi sự kiện trong FilmOS đều tuân thủ envelope chuẩn:
```json
{
  "id": "evt_01J8Y8P4F8",
  "type": "<domain>.<action>",
  "correlation_id": "EP001_SQ002_SC008_BT001_SH003",
  "timestamp": "2026-08-29T07:30:00Z",
  "payload": {}
}
```

### Danh mục Sự kiện Hoàn chỉnh (D-5A):
- **Account & Executor:** `account.registered`, `account.cooldown`, `account.quota_exhausted`, `account.disabled`, `credential.expiring`, `credential.expired`, `executor.online`, `executor.offline`, `executor.stalled`, `provider.degraded`.
- **Job Lifecycle:** `job.queued`, `job.dispatched`, `job.submitting`, `job.rendered`, `job.failed`.
- **QC & Continuity:** `qc.evaluated`, `qc.passed`, `qc.failed`, `continuity.observed`, `continuity.violation`.

---

# 15. CHIẾN LƯỢC KIỂM THỬ PHASE 0

Theo `D-9A`, bộ khung kiểm thử hệ thống được xây dựng trên 5 trụ cột:
1. **Schema Validation:** Kiểm tra 100% JSON Schema và Zod types cho mọi artifact trước khi ghi xuống đĩa hoặc gửi qua network.
2. **Golden Scenario Replay Harness:** Bộ dữ liệu kịch bản chuẩn (Golden scenarios) phát lại qua pipeline để kiểm tra tính toàn vẹn (Assertion-based, không so sánh từng byte video).
3. **Bench Runner Regression:** Kiểm tra hồi quy các cổng QC gate và bảng luật Router khi có cập nhật mới.
4. **Concurrency & Race Condition Test:** Kiểm tra cơ chế `job_queue` và atomic lease dưới tải song song nhiều worker.
5. **Mock Providers E2E:** Giả lập `MockApiProvider` và `MockExecutorProvider` để kiểm thử toàn tuyến từ Brief $\to$ Master mà không tiêu tốn credits thật.

---

# 16. TRANG CHUNG SỐNG 2 HỆ, CUTOVER GATE & KILL CRITERIA

Theo `D-T5`, sự chuyển giao giữa hệ thống cũ (`ExtentionVideo`) và FilmOS được quản trị chặt chẽ:

```
┌────────────────────────────────────────────────────────────────────────┐
│ TRANG CHUNG SỐNG 2 HỆ THỐNG                                            │
├────────────────────────────────────────────────────────────────────────┤
│ 1. FREEZE LINE        : Pipeline cũ đóng băng (chỉ fix bug + ghi corpus│
│ 2. CUTOVER GATE       : FilmOS tiếp quản khi đạt Acceptance #1 2 tuần  │
│ 3. KILL/PIVOT CRITERIA: Đánh giá lại kiến trúc nếu chi phí vượt 150%   │
└────────────────────────────────────────────────────────────────────────┘
```

1. **Freeze-Line:** Toàn bộ pipeline `ExtentionVideo` đóng băng, tuyệt đối không thêm tính năng mới. Ngoại lệ duy nhất đã duyệt là ghi nhận `corpus.jsonl` (`TASK-001`).
2. **Cutover Gate (Cổng Tiếp Quản):** FilmOS chỉ được thay thế hoàn toàn pipeline cũ khi chứng minh được tiêu chí Acceptance Criterion #1: *"Sản xuất phim hằng ngày rẻ hơn và nhanh hơn pipeline hiện tại liên tục trong 2 tuần"*.
3. **Kill / Pivot Criteria:** Nếu sau 4 tuần triển khai Phase 1, chi phí sản xuất 1 phút phim thành phẩm trên FilmOS cao hơn 150% so với pipeline hiện tại hoặc tỷ lệ lỗi không giảm $\implies$ Dừng dự án để đánh giá lại kiến trúc.

---

# 17. KẾ HOẠCH TRIỂN KHAI & LỘ TRÌNH TÁI SẮP

Theo `D-T4`, lộ trình phát triển được sắp xếp lại đảm bảo ra sản phẩm chạy được sớm nhất:

```
Phase -1 ──▶ Phase 0 ──▶ Phase 1 ──▶ Phase 2 ──▶ Phase 3 ──▶ Phase 4+
  (Đo)       (Khóa Lõi)  (Vertical    (Multi-    (Continuity  (Web Studio
                          Slice CÓ   Provider)     Core)        & Scale)
                         Thoại&Edit)
```

- **Phase -1 (Đo Lường & Khảo sát - Hiện tại):**
  - Chạy 1 phim chuẩn 90s (12 shots) đo kinh tế (`TASK-002`).
  - Khảo sát chất lượng TTS, lipsync, ASR tiếng Việt (`D-M2`).
  - Thu thập Corpus JSONL từ pipeline thật (`TASK-001`).
- **Phase 0 (Khóa Lõi Nhỏ):**
  - Khóa ID Scheme 10 tầng, Event Taxonomy, Provider Interface 2-transport (`TASK-003`).
  - Dựng khung test Mock Provider và Golden Harness (`TASK-004`).
  - Soạn tài liệu Chung Sống 2 Hệ (`TASK-006`).
- **Phase 1 (MVP Vertical Slice - CÓ THOẠI & DỰNG THÔ):**
  - Xây dựng luồng hoàn chỉnh: Brief $\to$ Story $\to$ Nhân vật 4-panel $\to$ 1 Scene $\to$ Shots $\to$ Veo/Flow Executor $\to$ QC Human-in-the-loop $\to$ TTS Lồng tiếng $\to$ FFmpeg Concat Master.
- **Phase 2 (Capability Verification & Multi-Provider):**
  - Tích hợp ApiProvider cho Seedance và Kling O1.
  - Pre-study QC Scorer trên 50 video corpus (`TASK-005`).
- **Phase 3 (Continuity Core & Automated Retake):**
  - Hoàn thiện State Graph, Observed State Commit, Selective Retake.
- **Phase 4+ (Web Studio CMS & Mở rộng):**
  - Xây dựng giao diện Web Studio UI (Vite + React + SSE) và các tính năng Enterprise.
