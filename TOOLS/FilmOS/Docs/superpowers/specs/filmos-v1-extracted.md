AI FILM FACTORY
FilmOS — AI Film Studio Operating System
PRODUCT + SYSTEM ARCHITECTURE SPECIFICATION
# 0. Tóm tắt điều hành
FilmOS được thiết kế như một “hệ điều hành xưởng phim AI” thay vì một giao diện gọi model video. Hệ thống phân rã quy trình điện ảnh thành nhiều phòng ban, agent/skill và worker nhỏ, mỗi thành phần có phạm vi trách nhiệm, input/output schema, quyền đọc/ghi và event rõ ràng. LLM đảm nhiệm suy luận sáng tạo; workflow engine đảm nhiệm tính chắc chắn, retry, trạng thái và điều phối; media workers đảm nhiệm tác vụ nặng như image/video/audio/render.
Một yêu cầu đầu vào được chuẩn hóa thành Project Brief, Story Bible, Asset Bible, Screenplay, Scene/Beat/Shot graph và Production DAG.
Tất cả model AI nằm sau Provider Gateway/Adapter; thay Veo/Kling/Seedance/Runway không làm thay đổi business logic.
Continuity Engine lưu “trạng thái thế giới” qua từng shot để giảm lỗi mặt, trang phục, đạo cụ, vị trí, hướng nhìn, ánh sáng và timeline.
QC + Retake Engine chấm điểm từng output và sửa theo lỗi cụ thể thay vì render lại mù quáng.
Cùng một FilmOS Core có thể chạy headless trong Claude Skill/CLI hoặc được bọc bởi Web/Desktop/Enterprise UI.
Giá trị IP dài hạn nằm ở Film DSL, Story/World Bible, continuity/state graph, routing, prompt compiler, evaluation/QC và workflow templates; không nằm ở một model cụ thể.
# Mục lục
1. Vision, phạm vi và nguyên tắc
2. Kiến trúc tổng thể
3. Hierarchy dự án & Film DSL
4. Orchestrator và workflow engine
5. Danh mục phòng ban/agent
6. Story Bible, World State & Continuity
7. Prompt Compiler & Provider Gateway
8. Media generation layer
9. QC, Evaluation & Retake
10. Editing, mastering & delivery
11. Asset/Version/Provenance
12. Data model & storage
13. Event bus, queue & state machine
14. API surface
15. Web Studio UX
16. Skill/CLI/Desktop/SaaS/Self-host
17. Licensing, billing & white-label
18. Security, tenancy & enterprise controls
19. Observability & cost control
20. Deployment & scaling
21. Roadmap triển khai
22. Acceptance criteria
23. Cấu trúc monorepo đề xuất
24. Phụ lục: schema & workflow mẫu
# 1. Vision, phạm vi và nguyên tắc
## 1.1 Vision
FilmOS cho phép người dùng mô tả tác phẩm mong muốn bằng ngôn ngữ tự nhiên hoặc cung cấp nguồn như truyện, screenplay, PDF, ảnh tham chiếu, video tham chiếu, brand guideline. Hệ thống tự tạo một kế hoạch sản xuất có thể kiểm soát và tái lập, sau đó điều phối các bộ phận chuyên trách để tạo ra tác phẩm hoàn chỉnh.
## 1.2 Các loại sản phẩm mục tiêu
## 1.3 Nguyên tắc thiết kế bắt buộc
# 2. Kiến trúc tổng thể
USER / API / FILES / REFERENCES
              │
              ▼
┌──────────────────────────────────────────────┐
│            STUDIO CONTROL PLANE              │
│ Intake • Producer • Orchestrator • Planner  │
└──────────────────────┬───────────────────────┘
                       │ creates Production DAG
                       ▼
┌──────────────────────────────────────────────┐
│            CREATIVE / REASONING LAYER        │
│ Research • Story • Character • World        │
│ Writer • Director • Shot • Prompt Compiler  │
└──────────────────────┬───────────────────────┘
                       │ typed artifacts
                       ▼
┌──────────────────────────────────────────────┐
│              MEDIA EXECUTION LAYER           │
│ Image • Video • Voice • Music • SFX • Lip   │
│ Sync • Render • FFmpeg/Remotion/ComfyUI     │
└──────────────────────┬───────────────────────┘
                       │ outputs + metadata
                       ▼
┌──────────────────────────────────────────────┐
│          CONTINUITY / QC / RETAKE            │
│ Vision QA • Audio QA • Story QA • Repair    │
└──────────────────────┬───────────────────────┘
                       │ approved assets
                       ▼
┌──────────────────────────────────────────────┐
│           EDIT / MASTER / DELIVERY           │
└──────────────────────────────────────────────┘

Cross-cutting: Project State • Asset Store • Event Bus • Cost • Audit • License • RBAC
## 2.1 Năm layer chính
# 3. Hierarchy dự án & Film DSL
## 3.1 Production hierarchy chuẩn
ORGANIZATION
└── WORKSPACE
    └── PROJECT / SERIES
        ├── STORY_BIBLE
        ├── ASSET_BIBLE
        └── EPISODE
            └── SEQUENCE
                └── SCENE
                    └── BEAT
                        └── SHOT
                            └── TAKE
                                └── RENDER / ASSET VERSION
## 3.2 Film DSL — Intermediate Representation
Film DSL là ngôn ngữ trung gian giữa logic điện ảnh và model provider. Nó ngăn việc business logic bị khóa vào format prompt của Veo/Kling/Seedance.
SCENE S04
LOCATION APARTMENT_01
TIME NIGHT
WEATHER RAIN

CHARACTER LINH
COSTUME LINH_RED_DRESS_V2
STATE {hair: wet, prop: PHONE_01_RIGHT_HAND}

SHOT S04_SH03
TYPE MCU
LENS 50MM
CAMERA DOLLY_IN_SLOW
DURATION 6S
AXIS 180_KEEP
ACTION "Linh turns toward the door"
EMOTION FEAR_7
DIALOGUE "Ai đấy?"
LIGHT KEY=WARM_TUNGSTEN FILL=BLUE_MOON
CONTINUITY_FROM S04_SH02
## 3.3 Compiler targets
Veo Prompt IR → Veo API payload
Kling Prompt IR → Kling payload
Seedance Prompt IR → Seedance payload
Image IR → GPT Image/Flux/ComfyUI payload
Audio IR → TTS/Voice payload
Edit IR → EDL/Remotion/FFmpeg timeline
# 4. Orchestrator và Workflow Engine
## 4.1 Studio Orchestrator
Orchestrator là Executive Producer của hệ thống. Nó không tạo asset trực tiếp. Nhiệm vụ của nó là biến mục tiêu thành DAG, cấp context tối thiểu cho từng module, chọn policy, kích hoạt workflow, xử lý dependency và tổng hợp kết quả.
## 4.2 Workflow engine
Temporal phù hợp khi cần durable workflow, long-running job, retries, signals và enterprise reliability.
BullMQ phù hợp MVP/monorepo Node.js: Redis-based queue, dễ triển khai và đủ tốt cho hàng nghìn media jobs.
Không để HTTP request chờ generation dài; API trả job_id ngay và client nhận progress qua WebSocket/SSE/polling.
Mọi activity phải idempotent theo project_id + artifact_id + version + operation hash.
POST /v1/projects/{id}/generate
→ 202 Accepted
{
  "workflow_id": "wf_...",
  "status": "RUNNING"
}

Workflow Engine → queues → workers → events → project state
# 5. Danh mục phòng ban / agent
Bảng dưới đây là decomposition chuẩn. Một implementation nhỏ có thể gộp nhiều specialist vào cùng một service, nhưng contract logic vẫn giữ tách biệt để sau này scale hoặc thay agent không làm vỡ hệ thống.
## 5.1 Intake & Requirement Analysis
Mổ xẻ yêu cầu người dùng và tạo ProjectBrief đủ dữ liệu để pipeline chạy mà không phải hỏi lại ở mọi bước.
Quy tắc:
Không bịa constraint quan trọng.
Nếu AUTO mode, dùng default có ghi provenance; nếu MANUAL, tạo approval question.
Tách “creative intent” khỏi “technical constraints”.
## 5.2 Research Department
Tạo dữ liệu nền xác thực và visual references theo đúng thời kỳ/văn hóa/thương hiệu.
Quy tắc:
Fact có confidence/source.
Không đưa research toàn bộ vào prompt; retrieval theo scene/shot.
Khóa các facts critical sau approval.
## 5.3 Story Architecture
Xây xương sống kể chuyện trước khi viết dialogue.
Quy tắc:
Story Bible là source of truth.
Pacing được biểu diễn bằng beat durations/targets.
Mọi sửa lớn tạo version mới.
## 5.4 Character Studio
Xây nhân vật narrative + visual + voice và tạo identity lock.
Quy tắc:
Tách canonical identity và per-scene state.
Không đổi khuôn mặt/trang phục khóa nếu không có change request.
Reference assets có version và approved flag.
## 5.5 World / Location Studio
Xây location canonical, spatial map và scene state.
Quy tắc:
Lưu cửa, cửa sổ, nguồn sáng, furniture, blocking zones.
Scene chỉ thay đổi state, không tự tái định nghĩa location.
## 5.6 Director & Shot Planning
Chuyển screenplay thành ngôn ngữ quay: blocking, coverage, shot, camera, timing.
Quy tắc:
Giữ 180-degree rule trừ khi cố ý phá.
Mỗi shot có objective, duration, continuity dependency.
Không prompt model video trực tiếp.
## 5.7 Prompt Factory
Compile Film DSL thành payload tối ưu cho từng provider.
Quy tắc:
Không để prompt provider rò ngược vào screenplay.
Provider adapters versioned.
Negative constraints và reference bindings được cấu trúc hóa.
## 5.8 QC & Retake
Đánh giá đầu ra và tạo corrective action nhỏ nhất.
Quy tắc:
Retry network ≠ retake semantic.
Chỉ regenerate phần lỗi.
Mọi retake tiêu budget riêng và có max attempts.
# 6. Story Bible, World State & Continuity
## 6.1 Story Bible
## 6.2 State graph
SCENE_STATE S04_SH03_END

CHAR LINH:
  location: APARTMENT_01.LIVING_ROOM
  costume: LINH_RED_DRESS_V2
  hair: WET
  emotion: FEAR_7
  holding.right_hand: PHONE_01
  injury: NONE

PROP PHONE_01:
  owner: LINH
  state: ACTIVE

DOOR_01:
  state: CLOSED

LIGHT_LAMP_01:
  state: ON

WEATHER:
  rain: HEAVY

CAMERA_CONTINUITY:
  axis_id: AXIS_LINH_DOOR_01
  last_screen_direction: LINH_LOOK_RIGHT
## 6.3 Continuity checks
# 7. Prompt Compiler & Provider Gateway
## 7.1 Master Prompt IR
{
  "shot_id": "E01_S03_SH07",
  "subject": {...},
  "environment": {...},
  "action": {...},
  "performance": {...},
  "camera": {...},
  "lighting": {...},
  "audio_intent": {...},
  "continuity": {...},
  "references": [...],
  "negative_constraints": [...],
  "duration_sec": 6,
  "quality_profile": "MASTER"
}
## 7.2 Provider interface
interface VideoProvider {
  capabilities(): ProviderCapabilities
  estimateCost(request): Money
  submit(request): ProviderJob
  status(jobId): ProviderJobStatus
  cancel(jobId): void
  download(jobId): AssetRef
  normalizeError(error): ProviderError
}
## 7.3 Capability Registry
## 7.4 Smart Router scoring
score(provider, shot) =
  quality_fit        * 0.30 +
  capability_fit     * 0.25 +
  continuity_fit     * 0.15 +
  cost_score         * 0.10 +
  latency_score      * 0.10 +
  reliability_score  * 0.10

Hard constraints (duration, reference mode, region, safety) được lọc trước scoring.
# 8. Media Generation Layer
## 8.1 Image pipeline
ImageSpec → Reference Resolver → Prompt Compiler → Image Router
→ Provider → Asset Store → Vision QC → Approve/Retake → Asset Registry
## 8.2 Video pipeline
ShotSpec
  ├─ Continuity Resolver
  ├─ Reference Resolver
  ├─ Performance Spec
  ├─ Prompt Compiler
  └─ Provider Router
        ↓
     Generate Take
        ↓
     Technical QC
        ↓
     Semantic/Continuity QC
        ↓
  APPROVE or REPAIR/RETAKE
## 8.3 Voice / Audio / Music
# 9. QC, Evaluation & Retake
## 9.1 Multi-axis scoring
## 9.2 Failure taxonomy
## 9.3 Retake policy
Mỗi shot có max semantic retakes (ví dụ 3) và max transient retries riêng.
Repair Agent luôn tạo “delta repair”: chỉ sửa trường gây lỗi trong Prompt IR/Reference bindings.
Nếu 3 retake cùng failure class, escalate lên Director/Shot Planner để thay đổi coverage thay vì tiếp tục đốt tiền.
Giữ tất cả take để user có thể chọn thủ công hoặc dùng ensemble selection.
# 10. Editing, Mastering & Delivery
## 10.1 Edit representation
{
  "timeline": [
    {"track":"V1","asset":"SH001_TAKE4","in":0.0,"out":5.2,"start":0.0},
    {"track":"V1","asset":"SH002_TAKE2","in":0.3,"out":6.0,"start":5.2},
    {"track":"A1","asset":"DIALOGUE_001","start":1.4},
    {"track":"A2","asset":"MUSIC_CUE_01","start":0.0,"gain_db":-12}
  ]
}
Rough Cut Agent chọn take và nhịp cắt.
Pacing Editor kiểm duration so với mục tiêu.
Sound Editor căn dialogue/SFX/music.
Color/Look module match shot và áp grade intent.
Subtitle module tạo SRT/ASS/VTT hoặc burn-in.
Render engine xuất preview trước, master sau.
## 10.2 Deliverable profiles
# 11. Asset, Version & Provenance
## 11.1 Asset registry
Asset
- id
- project_id
- type
- uri
- checksum
- version
- status: DRAFT|APPROVED|REJECTED|ARCHIVED
- parent_asset_ids[]
- created_by_agent
- provider/model
- prompt_artifact_id
- seed/settings
- cost
- created_at
- metadata{}
## 11.2 Versioning rules
Không overwrite canonical reference; tạo v2/v3 và update approved pointer.
Shot version thay đổi creative plan; Take version là generation attempt của cùng shot plan.
Edit timeline có version riêng; Master chỉ tham chiếu approved edit version.
Mỗi output có checksum để phát hiện file lỗi hoặc duplicate.
# 12. Data Model & Storage
## 12.1 Storage choices
# 13. Event Bus, Queue & State Machine
## 13.1 Event taxonomy
project.created
brief.normalized
research.ready
story.draft
story.approved
character.locked
location.locked
script.approved
shots.planned
storyboard.approved
prompt.compiled
generation.submitted
generation.completed
qc.failed
repair.planned
retake.completed
shot.approved
edit.rough.ready
master.ready
delivery.ready
## 13.2 Job states
PENDING → READY → RUNNING → SUCCESS
                      ├→ RETRY_WAIT → RUNNING
                      ├→ REVIEW
                      ├→ FAILED
                      └→ CANCELLED
## 13.3 Queue set
# 14. API Surface đề xuất
## 14.1 Internal command contract
CommandEnvelope<T> {
  command_id
  project_id
  actor
  idempotency_key
  trace_id
  deadline
  budget_context
  payload: T
}

ResultEnvelope<T> {
  status
  artifacts[]
  warnings[]
  cost
  metrics
  payload: T
}
# 15. Web Studio UX
# 16. Skill / CLI / Desktop / SaaS / Self-host
## 16.1 FilmOS Skill package
filmos-skill/
├── SKILL.md
├── agents/
├── workflows/
├── schemas/
├── prompts/
├── skills/
│   ├── screenwriting/
│   ├── cinematography/
│   ├── editing/
│   └── provider/
├── scripts/
├── providers/
└── templates/
## 16.2 CLI
filmos init <project>
filmos brief analyze
filmos story generate
filmos characters build
filmos shots plan --episode 1
filmos storyboard --scene S03
filmos generate --shot S03_SH07 --quality preview
filmos qc --shot S03_SH07
filmos render --profile youtube-1080p
## 16.3 Self-host compose
services:
  web
  api
  orchestrator
  reasoning-worker
  image-worker
  video-worker
  audio-worker
  qc-worker
  render-worker
  postgres
  redis
  minio
  license-agent
# 17. Licensing, Billing & White-label
## 17.1 License architecture
Customer Instance
      │
      ▼
License Agent ───── online validation ─────► License Service
      │                                      │
      ├─ verifies signed entitlements         ├─ customer
      ├─ caches grace period                  ├─ plan
      └─ feature gates                        ├─ expiry
                                             └─ seats/features
## 17.2 Package tiers mẫu
# 18. Security, Tenancy & Enterprise Controls
# 19. Observability & Cost Control
## 19.1 Quality profiles
# 20. Deployment & Scaling
## 20.1 MVP
Next.js + NestJS/FastAPI monorepo
PostgreSQL + pgvector
Redis + BullMQ
S3/MinIO
Workers: reasoning / image / video / audio / qc / render
FFmpeg
Provider Gateway
## 20.2 Scale-out
Tách worker theo loại workload và autoscale theo queue depth.
GPU local workers đăng ký capability vào Worker Registry.
Dedicated render nodes; media cache gần worker.
Kafka/NATS chỉ cần khi event volume/multi-service tăng lớn; MVP có thể dùng Redis streams/BullMQ events.
Kubernetes cho enterprise HA; Docker Compose cho self-host nhỏ.
Provider rate limiter theo tenant + provider + credential.
# 21. Roadmap triển khai
## 21.1 Vertical slice đầu tiên nên làm
1. User nhập brief 1 phim 60–90 giây.
2. LLM tạo ProjectBrief + StoryBible.
3. Tạo 2 nhân vật canonical và 1 location canonical.
4. Tạo screenplay 3 scene.
5. Director/Shot Planner tạo 8–12 shot.
6. Tạo storyboard + first frames.
7. Generate video qua một provider duy nhất.
8. Continuity/QC cơ bản + tối đa 1 retake/shot.
9. Generate voice + music đơn giản.
10. FFmpeg ghép master 1080p.
11. UI chỉ cần Project/Storyboard/Shot/Render/Cost để chứng minh core.
# 22. Acceptance Criteria
# 23. Cấu trúc Monorepo đề xuất
filmos/
├── apps/
│   ├── web/                 # Next.js Studio
│   ├── api/                 # NestJS/FastAPI API
│   ├── desktop/             # Tauri shell
│   └── license-server/
│
├── services/
│   ├── orchestrator/
│   ├── reasoning-worker/
│   ├── image-worker/
│   ├── video-worker/
│   ├── audio-worker/
│   ├── qc-worker/
│   └── render-worker/
│
├── packages/
│   ├── domain/              # Project/Story/Shot/Take entities
│   ├── schemas/             # JSON Schema / Zod / Pydantic
│   ├── film-dsl/
│   ├── workflows/
│   ├── agents/
│   ├── skills/
│   ├── prompt-compiler/
│   ├── provider-sdk/
│   ├── continuity/
│   ├── qc/
│   ├── events/
│   ├── storage/
│   └── licensing/
│
├── providers/
│   ├── llm/
│   ├── image/
│   ├── video/
│   ├── voice/
│   ├── music/
│   └── lipsync/
│
├── workflows/
│   ├── short-film/
│   ├── episodic-drama/
│   ├── ad-film/
│   ├── music-video/
│   └── product-film/
│
├── templates/
├── deployment/
│   ├── docker/
│   ├── compose/
│   └── kubernetes/
└── docs/
# 24. Phụ lục: Schema & Workflow mẫu
## 24.1 ProjectBrief mẫu
{
  "project_id": "PRJ_001",
  "title": "...",
  "type": "SHORT_FILM",
  "genre": ["crime", "thriller"],
  "duration_target_sec": 300,
  "language": "vi-VN",
  "aspect_ratio": "16:9",
  "audience": "16+",
  "platforms": ["youtube"],
  "visual_style": {...},
  "audio_style": {...},
  "constraints": {...},
  "budget": {"currency":"USD","max":100},
  "mode": "ASSISTED"
}
## 24.2 ShotSpec mẫu
{
  "shot_id": "E01_S03_SH07",
  "scene_id": "E01_S03",
  "objective": "Reveal Linh's fear before the door opens",
  "duration_sec": 6,
  "shot_type": "MCU",
  "lens_mm": 50,
  "camera_motion": "SLOW_DOLLY_IN",
  "composition": {...},
  "characters": ["LINH_001"],
  "location_id": "APT_01",
  "action": [...],
  "performance": {"emotion":"FEAR","intensity":7},
  "dialogue_ids": ["DLG_0032"],
  "lighting": {...},
  "continuity_from": "E01_S03_SH06",
  "reference_bindings": [...],
  "provider_requirements": {...},
  "approval_status": "READY"
}
## 24.3 QCResult mẫu
{
  "asset_id": "TAKE_007_03",
  "overall": 0.84,
  "scores": {
    "identity": 0.96,
    "continuity": 0.72,
    "composition": 0.88,
    "motion": 0.81,
    "technical": 1.0
  },
  "findings": [
    {
      "code": "PROP_HAND_MISMATCH",
      "severity": "HIGH",
      "expected": "PHONE_01 in right hand",
      "observed": "phone appears in left hand"
    }
  ],
  "decision": "RETAKE",
  "repair_hint": "Strengthen prop/right-hand state and use prior last frame"
}
## 24.4 End-to-end workflow mẫu
1  Intake.normalize
2  Research.build_pack
3  Story.create_bible
4  Approval.story
5  Character.create_and_lock
6  World.create_and_lock
7  Screenplay.generate
8  Approval.script
9  Director.plan
10 Shots.plan
11 Storyboard.generate_parallel
12 Approval.storyboard
13 For each shot:
      resolve continuity
      compile prompt
      generate take
      run QC
      if fail → repair/retake
      approve take
14 Voice/SFX/Music generate_parallel
15 Build rough edit
16 QC rough edit
17 Color + mix + subtitles
18 Render master
19 Final QC
20 Package deliverables + provenance manifest
# Kết luận & quyết định kiến trúc khuyến nghị
Nếu triển khai thực tế, không nên bắt đầu bằng một Web Studio lớn. Nên khóa các “contract” cốt lõi trước: Project/Story/Character/Location/Shot/Take schemas, Film DSL, event names, Provider interfaces, Continuity State và QCResult. Sau đó xây một vertical slice headless từ brief đến master. Khi lõi chạy ổn, Web/Skill/Desktop chỉ là các lớp trải nghiệm khác nhau dùng chung FilmOS Core.
--- BẢNG ---
Mục tiêu
Biến một yêu cầu tự nhiên của người dùng thành một dây chuyền sản xuất phim AI có thể lập kế hoạch, viết kịch bản, xây nhân vật/bối cảnh, tạo storyboard, ảnh, video, thoại, âm thanh, nhạc, kiểm tra continuity, tự retake, dựng phim và xuất master. Cùng một lõi có thể đóng gói thành Skill/CLI, Web Studio, Desktop hoặc bản Self-host/Enterprise có license.
--- BẢNG ---
Thuộc tính | Giá trị
Tên hệ thống | AI Film Factory / FilmOS
Loại tài liệu | Product Architecture + System Design + Technical Blueprint
Phiên bản | 1.0
Ngày | 27/08/2026
Định hướng đóng gói | Skill • CLI • SaaS Web Studio • Desktop • Self-host Licensed • Enterprise White-label
Nguyên tắc kiến trúc | Headless core • Modular agents • Typed artifacts • Provider-agnostic • Event-driven • Human approval gates
--- BẢNG ---
North-star workflow
USER REQUEST → Intake → Research → Story → Character/World → Screenplay → Director → Shot Planning → Storyboard → Provider Prompt Compiler → Image/Video/Voice/Music → Continuity & QC → Retake → Edit → Master → Deliverables
--- BẢNG ---
Gói sản phẩm | Mô tả | Khách hàng
FilmOS Skill | Skill/agent pack chạy trong Claude Code/Codex/OpenCode; filesystem là workspace. | Power user, dev, studio nhỏ
FilmOS CLI | Headless command-line cho automation, CI/CD, batch generation. | Dev/production pipeline
FilmOS Web Studio | SaaS đa tenant với dashboard, storyboard, shot timeline, asset review. | Creator/agency/studio
FilmOS Desktop | Tauri app; hỗ trợ local media, ComfyUI, offline assets. | Creator/prosumer
FilmOS Self-host | Docker/Kubernetes cài tại server khách; BYOK/BYOM. | Agency/doanh nghiệp
FilmOS Enterprise | SSO, RBAC, audit, offline license, white-label, custom provider. | Studio/enterprise
--- BẢNG ---
Nguyên tắc | Ý nghĩa
Single Responsibility | Mỗi agent/service làm một loại quyết định hoặc tác vụ. Không tạo “mega-agent” vừa viết kịch bản vừa gọi video vừa edit.
Typed Artifacts | Các phòng ban trao đổi qua JSON/YAML/typed objects hoặc files có schema; prompt tự do chỉ là nội dung bên trong artifact, không phải contract.
Headless First | Core hoạt động không phụ thuộc UI. UI chỉ đọc/ghi project state và gọi workflow.
Provider Agnostic | Business layer không import SDK Veo/Kling/Seedance trực tiếp; chỉ gọi Provider Gateway.
Stateful Continuity | Không dựa vào chat history. Mọi continuity quan trọng phải materialize thành structured state.
Deterministic Orchestration | LLM quyết định sáng tạo; workflow engine quyết định thứ tự, dependency, timeout, retry, idempotency.
Human-in-the-loop | Cho phép approval gate ở brief, character, style, storyboard, rough cut, master.
Cost-aware | Mọi generation có estimate, reservation, actual cost và retry budget.
Version Everything | Không overwrite asset quan trọng; mọi shot/take/prompt/reference có version và provenance.
Composable Packaging | Một module có thể chạy như skill, service, worker hoặc plugin mà không phụ thuộc sản phẩm bao ngoài.
--- BẢNG ---
Layer | Trách nhiệm | Ví dụ
Experience Layer | UI/CLI/API/Skill interface. | Next.js Studio, Tauri, Claude Skill, REST API
Control Plane | Project lifecycle, orchestration, approvals, policy, scheduling. | Producer, Orchestrator, Temporal/BullMQ
Creative Intelligence | Suy luận sáng tạo và chuyển đổi artifact. | Story, Director, Shot, Prompt Compiler
Media Execution | Gọi model/tool nặng và lưu kết quả. | Veo, Kling, GPT Image, ElevenLabs, FFmpeg
Data & Governance | State, assets, provenance, budget, audit, license. | PostgreSQL, Redis, S3/MinIO, pgvector
--- BẢNG ---
Quy tắc
Một “shot” là đơn vị kế hoạch. Một “take” là một lần thực thi/generate của shot. Một shot có thể có nhiều take và chỉ một hoặc vài take được approved vào edit.
--- BẢNG ---
Capability | Mô tả
Intent normalization | Chuẩn hóa input tự nhiên thành ProjectBrief.
Workflow selection | Chọn template: short film, episodic drama, ad, music video, product film, anime, documentary.
Task decomposition | Tách project → episode → scene → shot → generation jobs.
Dependency resolution | Không generate shot khi character/location/reference cần thiết chưa locked.
Budget reservation | Giữ ngân sách trước khi submit provider job.
Routing | Chọn agent/model/provider theo capability, chất lượng, chi phí, SLA.
Approval gating | Dừng/tự chạy theo AUTO/ASSISTED/MANUAL.
Recovery | Retry transient error; dùng Repair Agent cho semantic failure.
Progress aggregation | Tính % hoàn thành theo DAG và cost.
Policy enforcement | Rating, safety, brand rules, enterprise restrictions.
--- BẢNG ---
# | Department | Specialists | Input | Output | Primary event
01 | Intake & Requirement | Intent Analyzer; Genre/Audience/Platform/Duration/Style/Budget analyzers | Raw request | ProjectBrief | brief.normalized
02 | Research | Historical; Culture; Location; Costume; Architecture; Fact Checker; Reference Curator | ProjectBrief | ResearchPack | research.ready
03 | Story Architecture | Premise; Theme; Conflict; Plot; Character Arc; Pacing; Cliffhanger | Brief + Research | StoryBible | story.draft
04 | Character Narrative | Character Writer; Psychology; Relationship; Arc | StoryBible | CharacterProfiles | characters.written
05 | Character Visual | Face; Body; Hair; Costume; Accessory; Expression; Gesture | Profiles + style | CharacterBible + refs | character.locked
06 | World & Location | World; Set; Interior/Exterior; Weather; Time; Spatial Map | Story + research | WorldBible/LocationBible | location.locked
07 | Props & Wardrobe | Prop registry; Costume continuity; era validation | World + character | PropBible/WardrobeBible | assets.locked
08 | Screenwriting | Scene Writer; Dialogue; Action; Emotional Beats; Runtime | StoryBible | Screenplay | script.approved
09 | Director | Creative; Performance; Blocking; Pacing; Staging | Screenplay + Bibles | DirectorPlan | director.plan.ready
10 | Shot Planning | Beat→shot; coverage; duration; transitions | DirectorPlan | ShotList | shots.planned
11 | Cinematography | Lens; framing; motion; depth; exposure; composition | ShotList | CinematographySpec | cinema.ready
12 | Lighting & Look | Lighting diagram; palette; contrast; grade intent | Shot + style | LookSpec | look.ready
13 | Storyboard | Composition; pose; frame generation; storyboard QC | Shot + refs | StoryboardFrame(s) | storyboard.approved
14 | Prompt Factory | Master IR; provider prompt adapters; negative constraints | Film DSL + refs | ProviderPrompt | prompt.compiled
15 | Image Generation | Character/location/keyframe/first-last frame/poster | ImagePrompt | ImageAsset | image.generated
16 | Video Generation | Provider routing; submit/status/download | VideoPrompt + refs | VideoTake | video.generated
17 | Acting/Performance | Expression; body; gaze; breathing; gesture | Shot + emotion | PerformanceSpec | performance.ready
18 | Voice | Casting; voice clone; emotion; pronunciation; ADR | Dialogue + VoiceBible | VoiceClip | voice.generated
19 | Lip Sync | Alignment + provider/local lipsync | Video + Voice | LipSyncedTake | lipsync.ready
20 | Sound Design | Room tone; foley; ambience; impacts; SFX continuity | Scene/shot | SFXTracks | sfx.ready
21 | Music | Score; theme; motif; cue sheet; transition | Story/scene | MusicTracks/CueSheet | music.ready
22 | Continuity | World state; character/prop/location/screen direction | All artifacts | ContinuityState + violations | continuity.checked
23 | Visual QC | Face/body/artifacts/camera/ref fidelity | Image/Video | QCResult | qc.visual.done
24 | Narrative QC | Story coherence; pacing; dialogue; emotion | Script/Edit | QCResult | qc.story.done
25 | Audio QC | Noise; clipping; sync; loudness; pronunciation | Audio/video | QCResult | qc.audio.done
26 | Repair & Retake | Failure classification; prompt/state repair; selective regenerate | QC failures | New take/patch | retake.completed
27 | Editing | Rough cut; pacing; dialogue edit; transitions | Approved takes | EditPlan/Timeline | edit.rough.ready
28 | Color & Finishing | Look match; grade; grain; skin; shot matching | Timeline | GradePlan/graded assets | grade.ready
29 | Subtitle/Localization | ASR alignment; translation; subtitle styling | Dialogue/master audio | SRT/ASS/VTT | subtitle.ready
30 | Mastering | Mix; loudness; encode; mux; QC master | Timeline + tracks | Master | master.ready
31 | Packaging/Delivery | Thumbnails; poster; metadata; exports; social cuts | Master + assets | DeliverablePackage | delivery.ready
32 | Cost & Governance | Cost estimate; quota; audit; license; policy | All jobs | CostLedger/Audit | cost.updated
--- BẢNG ---
Input | Output
Raw text/file/link/reference | project_brief.json
User/project defaults | constraint_set.json
Studio policy | missing_information_flags
Budget/quality preference | missing_information_flags
--- BẢNG ---
Input | Output
ProjectBrief | research_pack.json
Story premise | reference_manifest.json
Reference sources | fact_risk_report.json
--- BẢNG ---
Input | Output
Brief | story_bible.json
ResearchPack | episode_map.json
--- BẢNG ---
Input | Output
StoryBible | character_profile.json
LookBible | character_visual.json
ResearchPack | voice_bible.json
--- BẢNG ---
Input | Output
StoryBible | location_bible.json
ResearchPack | spatial_map.json
LookBible | environment_refs
--- BẢNG ---
Input | Output
Screenplay | director_plan.json
Character/World Bible | shot_list.json
--- BẢNG ---
Input | Output
Shot IR | master_prompt_ir.json
References | provider_payload.json
ProviderCapability | provider_payload.json
--- BẢNG ---
Input | Output
Generated asset | qc_result.json
ExpectedSpec | repair_plan.json
ContinuityState | new_take
--- BẢNG ---
Section | Nội dung bắt buộc
Premise & Theme | Logline, central question, genre promise, tone, theme, anti-theme.
World Rules | Luật thế giới, era, geography, technology, social norms, supernatural rules nếu có.
Character Canon | Identity, psychology, goal, wound, arc, relationships, immutable visual traits.
Timeline | Sự kiện trước/trong/sau story; day/time; causal dependencies.
Locations | Canonical location IDs, visual identity, spatial constraints.
Props | Canonical props, owner/state/location, story significance.
Plot Map | Acts/sequences/episodes, reveals, setups/payoffs, cliffhangers.
Continuity Rules | Costume, injury, knowledge state, screen direction, time/weather constraints.
--- BẢNG ---
Check | Ví dụ lỗi | Repair action
Identity | Mặt/hair đổi giữa shot. | Tăng reference binding; regenerate frame/take.
Wardrobe | Cúc/áo/giày đổi. | Inject wardrobe canonical + prior frame.
Prop | Điện thoại chuyển tay. | Update prompt/state; use start frame.
Spatial | Cửa đổi phía; furniture biến mất. | Use location ref/spatial map; constrain composition.
Screen direction | Nhân vật nhảy trái/phải vô lý. | Replan shot or mirror only when safe.
Lighting | Day/night/key light inconsistent. | Apply LookSpec + prior frame analysis.
Timeline | Vết thương biến mất. | Carry injury state across scenes.
Knowledge | Nhân vật biết thông tin chưa được reveal. | Narrative QC → script patch.
--- BẢNG ---
Capability | Dùng để route
text_to_video | Shot không cần image reference.
image_to_video | Shot cần first frame/character consistency.
first_last_frame | Shot transition/continuity mạnh.
multi_reference | Nhiều character/location refs.
native_audio | Có dialogue/SFX trực tiếp.
max_duration | Tách shot nếu vượt giới hạn.
resolution | Preview vs master.
async_webhook | Cách theo dõi job.
region/availability | Fallback khi provider unavailable.
price model | Cost routing.
--- BẢNG ---
Asset type | Mục đích
Canonical Character | Khoá identity.
Expression Sheet | Biểu cảm chuẩn.
Wardrobe Set | Trang phục theo arc/scene.
Location Canonical | Giữ environment.
Prop Canonical | Đạo cụ quan trọng.
Storyboard Frame | Composition preview.
First/Last Frame | Điều khiển video continuity.
Keyframe | Anchor cho shot dài/phức tạp.
Poster/Thumbnail | Packaging cuối.
--- BẢNG ---
Subsystem | Artifacts
Voice casting | voice_bible.json, provider_voice_id, samples.
Dialogue generation | dialogue_clip.wav + timing/alignment.
ADR | Replacement dialogue tied to edit timecode.
Lip sync | lipsync_take.mp4 + sync score.
SFX/Foley | sfx_track.wav + cue list.
Ambience | room_tone.wav / environment beds.
Music | music_cues.json + stems/tracks.
Mix | dialogue/music/sfx stems + loudness report.
--- BẢNG ---
Axis | Ví dụ metric | Gate mặc định
Identity fidelity | Face/body/costume reference match | ≥ 0.90
Continuity | State consistency | ≥ 0.90
Composition | Shot/lens/framing intent | ≥ 0.85
Motion | Action/camera movement correctness | ≥ 0.82
Narrative | Beat/intent delivered | ≥ 0.88
Audio | Clipping/noise/loudness/sync | Pass hard checks
Lip sync | Viseme/audio temporal match | ≥ 0.85
Technical | Resolution/frame rate/black frames/corruption | 100% pass
--- BẢNG ---
Failure class | Ví dụ | Recovery
TRANSIENT_PROVIDER | 429, timeout, 5xx | Exponential retry/fallback provider.
INVALID_REQUEST | Unsupported duration/reference | Recompile provider payload.
IDENTITY_FAIL | Sai mặt/trang phục | Reference repair + regenerate.
MOTION_FAIL | Sai hành động/camera | Rewrite motion block; lower complexity.
CONTINUITY_FAIL | Prop/location/state sai | Inject previous state/frame.
AUDIO_FAIL | Noise/clipping/pronunciation | Regenerate audio only.
NARRATIVE_FAIL | Shot không truyền beat | Replan shot or replace coverage.
TECHNICAL_FAIL | Corrupt/black frames | Re-download/regenerate; no creative rewrite.
--- BẢNG ---
Profile | Ví dụ
YouTube Master | 16:9 4K/1080p, stereo, thumbnail, subtitle.
TikTok/Reels | 9:16, safe area, burned captions, hook cut.
Cinema/TV | High bitrate/mastering profile; stems; captions.
Client Review | Watermarked proxy + review link.
Archive | Master + project manifest + source assets + provenance.
NLE Exchange | Premiere XML / FCPXML / EDL where supported.
--- BẢNG ---
Domain | Tables/Entities
Identity/Tenant | organizations, users, memberships, workspaces, roles, api_keys
Project | projects, project_versions, briefs, workflow_runs, approvals
Story | story_bibles, episodes, sequences, scenes, beats, screenplay_versions
World | characters, character_versions, locations, location_versions, props, wardrobe
Production | shots, shot_versions, takes, director_plans, storyboard_frames
Media | assets, asset_versions, generation_jobs, provider_jobs, prompts, reference_bindings
Continuity | scene_states, shot_states, continuity_rules, continuity_violations
Audio/Edit | voice_profiles, dialogue_clips, music_cues, sfx_cues, edit_timelines, masters
QC | qc_runs, qc_scores, qc_findings, repair_plans
Commercial | usage_ledger, cost_ledger, subscriptions, licenses, entitlements
Governance | audit_logs, policies, secrets_metadata, webhooks
--- BẢNG ---
Need | Recommended
Relational state | PostgreSQL
Semantic retrieval | pgvector initially; optional Qdrant
Queue/cache | Redis
Object media | S3-compatible / MinIO
Workflow durability | Temporal DB or BullMQ/Redis
Analytics | Postgres initially; ClickHouse at scale
Secrets | Vault/KMS/Cloud secret manager
Local desktop | SQLite + local filesystem/cache
--- BẢNG ---
Queue | Worker
reasoning | LLM/agent workers
image | Image provider workers
video | Video provider workers
audio | Voice/music/SFX workers
vision-qc | Vision evaluation workers
audio-qc | Audio analysis workers
render | FFmpeg/Remotion workers
webhook | Provider callback processing
maintenance | Cleanup, cache, archive, reconciliation
--- BẢNG ---
Method | Endpoint | Purpose
POST | /v1/projects | Tạo project.
POST | /v1/projects/{id}/brief:analyze | Chuẩn hóa yêu cầu.
POST | /v1/projects/{id}/story:generate | Generate story bible.
POST | /v1/projects/{id}/characters:generate | Generate character set.
POST | /v1/projects/{id}/screenplay:generate | Generate screenplay.
POST | /v1/scenes/{id}/shots:plan | Tạo shot list.
POST | /v1/shots/{id}/storyboard:generate | Tạo storyboard.
POST | /v1/shots/{id}/takes:generate | Generate video take.
POST | /v1/assets/{id}/qc | Run QC.
POST | /v1/shots/{id}/retake | Repair/retake.
POST | /v1/projects/{id}/edit:build | Tạo rough cut.
POST | /v1/projects/{id}/master:render | Render master.
GET | /v1/workflows/{id} | Progress.
POST | /v1/approvals/{id}:approve | Approval gate.
GET | /v1/providers/capabilities | Capability registry.
GET | /v1/projects/{id}/cost | Budget/cost.
--- BẢNG ---
Screen | Chức năng chính
Dashboard | Projects, status, cost, recent renders.
Project Command Center | Brief, workflow progress, approvals, budget, blockers.
Story | Story Bible, episode/sequence map, versions.
Characters | Profile, canonical refs, wardrobe, voice, lock/unlock.
World/Locations | Location refs, spatial map, props, states.
Screenplay | Script editor, beats, runtime.
Storyboard | Grid/canvas; shot cards; regenerate; reference binding.
Shot Console | ShotSpec, takes, prompts, refs, provider, QC scores.
Generation Monitor | Queues/jobs/provider status/fallback.
Audio Studio | Voice, dialogue, SFX, music, stems.
Edit Timeline | Rough cut, take selection, transitions, subtitles.
QC Center | Issues by severity, retake queue, continuity diff.
Assets | DAM search/filter/version/provenance.
Cost | By project/scene/shot/provider; budget alert.
Settings | Providers, keys, default quality, policy, team, license.
--- BẢNG ---
UX principle
Người dùng phải có thể “zoom” từ Project → Episode → Scene → Shot → Take mà không mất context. Mọi màn đều dùng cùng IDs và approved pointers.
--- BẢNG ---
Mode | Cơ chế
SaaS subscription | Tenant entitlements từ billing service.
Online self-host | License key + periodic signed entitlement token.
Offline enterprise | Signed license file (Ed25519/RSA) chứa expiry/features/machine/org binding.
Air-gapped | Offline activation challenge/response; configurable grace and renewal.
White-label | Brand config + feature entitlements + custom domain/theme.
--- BẢNG ---
Tier | Feature
Starter | Script + storyboard + image; limited projects.
Pro | Video + voice + edit + QC + credits.
Studio | Team, API, higher concurrency, custom workflow.
Self-host | Docker deployment, BYOK, local storage, admin console.
Enterprise | SSO/RBAC/audit, offline license, HA, white-label, custom providers.
--- BẢNG ---
Control | Yêu cầu
Tenant isolation | organization_id/workspace_id enforced at repository/query layer.
RBAC | Owner/Admin/Producer/Editor/Artist/Reviewer/Viewer + custom enterprise roles.
Secrets | Provider keys encrypted; never expose to browser; per-tenant BYOK supported.
Signed URLs | Media download/upload bằng short-lived URLs.
Audit | Who generated/approved/deleted/exported; provider/model/cost.
Content retention | Configurable retention/auto-delete; enterprise legal hold optional.
Encryption | TLS in transit; encrypted object storage/DB at rest.
Plugin/provider sandbox | Timeout, network policy, secret scopes.
License tamper | Signed entitlements; server authoritative; no secret private key in client.
Prompt/data privacy | Tenant-level policy: external model allowed/blocked; local-only workflows.
--- BẢNG ---
Metric | Ví dụ
Workflow | lead time/project, stuck jobs, retries, approval wait.
Generation | success rate/provider, p50/p95 latency, fallback rate.
Quality | first-pass acceptance, retake rate, QC score distributions.
Cost | $/minute master, $/approved shot, waste from failed takes.
Creative | shots/scene, avg take count, story revision count.
Infrastructure | queue depth, worker utilization, storage, egress.
Commercial | credits consumed, gross margin by provider/tier.
--- BẢNG ---
Profile | Policy
DRAFT | Cheap LLM/model, images/storyboards mostly, no expensive video unless needed.
PREVIEW | Low/medium-res video, limited retakes, proxy edit.
MASTER | Best available provider, stricter QC, higher retake budget, final audio/render.
--- BẢNG ---
Phase | Mục tiêu | Deliverable
Phase 0 — Film DSL & Schemas | 2–3 tuần kỹ thuật | Define IDs, schemas, Story/Character/Location/Shot/Take, event names, provider interface. Không làm UI lớn.
Phase 1 — Headless MVP | Core vertical slice | Brief → Story → Character refs → 1 scene → shots → storyboard → 1 video provider → QC basic → FFmpeg master.
Phase 2 — Continuity Core | IP quan trọng | World state graph, prior-frame/reference bindings, identity/wardrobe/prop/location QC, selective retake.
Phase 3 — Multi-provider | Giảm lock-in | Image/video/voice provider registry, routing, cost estimate, fallback.
Phase 4 — Web Studio | Product hóa | Project command center, storyboard, shot console, generation monitor, approvals, cost.
Phase 5 — Audio/Edit | Hoàn thiện phim | Voice bible, dialogue, lipsync, SFX/music, timeline, subtitles, mastering.
Phase 6 — Commercial | Bán được | Multi-tenant, credits, subscription, license server, self-host installer, feature gates.
Phase 7 — Enterprise | Scale | SSO, audit, offline license, white-label, HA, policy/local-only provider.
--- BẢNG ---
Area | Criterion
Reproducibility | Mọi asset truy lại được prompt/model/settings/reference/version/cost.
Modularity | Thay provider video không sửa Story/Shot domain code.
Continuity | State của character/prop/location được carry giữa shot; violation được report.
Reliability | Provider timeout không làm mất workflow; job resume được.
Cost | Trước submit có estimate/budget check; sau job có actual ledger.
Human control | Có thể approve/reject/regenerate tại artifact/shot/take.
Packaging | Headless core chạy được qua CLI/API; UI không chứa business logic cốt lõi.
Self-host | Cài bằng Docker, storage/provider keys cấu hình được.
License | Feature gate hoạt động cả online/offline theo entitlement.
Export | Xuất master + subtitles + manifest/provenance; optional NLE interchange.
--- BẢNG ---
6 tài sản IP nên ưu tiên
1) Film DSL; 2) Story/World Bible; 3) Continuity State Graph; 4) Provider Router + Prompt Compiler; 5) Automated QC/Repair/Retake; 6) Workflow templates theo thể loại/sản phẩm. Đây là các phần tạo lợi thế bền vững hơn việc phụ thuộc vào một model video cụ thể.
---

# PHỤ LỤC REVIEW 2026-08-27 — 18 quyết định đã chốt (căn cứ soạn FilmOS V1.1)

Nguồn: /plan-eng-review (4 section + outside voice cross-model). Tư cách audit: tầm nhìn + hợp đồng, soi kỹ Phase 0–2 (D2=A). Quyết định nền: **FilmOS xây GREENFIELD độc lập** (Issue 3 = 3B, chủ dự án chọn) — pipeline hiện tại tiếp tục sản xuất, không retrofit.

## Sửa đổi kiến trúc đã duyệt
1. **ExecutorProvider transport** (1A): Phase 0 định nghĩa 2 transport — ApiProvider + ExecutorProvider (browser/account-bound: không cancel, concurrency=1/account, status best-effort, credential kiểu phiên).
2. **Continuity 2 lớp** (2A): mọi trường state có `declared` (từ DSL) + `observed` (Vision QC điền từ frame thật cho trường continuity-critical); lệch → `continuity_violation`.
3. **Film DSL** (4A + T3=A): thêm `dsl_version` semver + namespace `x_provider{}`; mỗi field mang cờ `honored|aspirational` theo (provider, transport) dựa trên bằng chứng A/B trong capability registry; **Repair/Router chỉ được vặn field honored**.
4. **Event taxonomy** (5A): thêm nhóm `account.*` (registered/cooldown/quota_exhausted/disabled), `credential.*` (expiring/expired), `executor.*` (online/offline/stalled), `provider.degraded` — payload chuẩn {account_id, provider, reason}.
5. **QC scorer contract** (6A + T2=A): QCResult thêm `scorer{model, prompt_version, calibrated_at}`; luật bảo thủ unsure=pass; **QC v1 = human-in-loop** (VLM gợi ý, người approve/retake 1-click); auto-retake chỉ bật per failure-class sau khi pre-study 50 video đạt chuẩn precision/recall.
6. **Router v1 rule-based** (7A): hard constraints + bảng ưu tiên tĩnh per shot-type; scoring formula là v2 khi ledger QC đủ dữ liệu; mọi route log lý do.
7. **Hierarchy 10 tầng BẮT BUỘC tường minh** (8B — chủ dự án chọn): mọi project khai đủ chuỗi ORGANIZATION→…→TAKE, không tầng suy biến; API/UI nhất quán tuyệt đối.
8. **Test Strategy Phase 0** (9A): schema-validation mọi artifact; golden scenario replay harness (assertion-based); bench_runner regression cho QC gates + router rules; concurrency test job_queue/lease; mock providers cho E2E brief→master; golden eval cho scorer.
9. **Perf contract** (10A): provider adapter bắt buộc `statusBatch` + map đủ mọi terminal state (kể cả FAILED); progress = counter cộng dồn theo event + job reconcile định kỳ (không quét DAG).

## Sửa đổi từ outside voice (cross-model, đã duyệt)
10. **Phase −1 — Đo kinh tế trên transport thật** (T1=A, ~1 tuần): chi phí/throughput/fail-rate 1 phim chuẩn; cost model tách 2 loại tài nguyên **quota-account vs money-API**; retake trên acc subscription mặc định CẦN DUYỆT TAY; acceptance criterion #1 = "sản xuất phim hằng ngày rẻ/nhanh hơn pipeline hiện tại".
11. **Lộ trình tái sắp** (T4=A): Phase −1 đo → P0 khóa LÕI NHỎ (ID scheme, hierarchy, events, provider interface; DSL/QC schema để draft) → P1 vertical slice CÓ voice+edit thô (mini-drama thoại end-to-end) → P2 capability verification → P3 Continuity → P4+ Web Studio/multi-provider. Mỗi phase có duration + kill-criteria.
12. **Trang chung sống 2 hệ** (T5=A): freeze-line (pipeline hiện tại chỉ bugfix — ngoại lệ duy nhất: ghi corpus #17); cutover gate (FilmOS tiếp quản khi đạt acceptance #1 liên tục 2 tuần); kill/pivot-criteria theo mốc.
13. **Skill = thin client** (§16 sửa): gói Skill/CLI gọi FilmOS server qua MCP shim; bỏ tuyên bố "core chạy headless trong skill với filesystem workspace".
14. **Khảo sát vi-VN** (Phase −1): TTS cảm xúc / lipsync viseme / ASR alignment tiếng Việt đạt production không — trước khi hứa Voice dept cho vi-VN.
15. **Idempotency tách 2 khái niệm** (§4.2): dedupe-on-submission (chống double-spend khi replay) ≠ retake chủ đích (attempt mới hợp lệ từ cùng input).
16. **Retention policy** (§11): take rejected giữ N ngày rồi hạ tier/xóa (config); approved take + provenance giữ vĩnh viễn.
17. **Harvest corpus ngay** (TODO=C, gộp Phase −1): ghi JSONL {prompt gửi, video URL, verdict người + lý do} từ pipeline đang chạy — ground-truth cho pre-study scorer (#5), router (#6), DSL honored (#3).
18. Ghi chú phụ lục (medium-confidence): CommandEnvelope nên thêm `account_id/lease_id` khi lệnh media đi qua ExecutorProvider (#1).

## Implementation Tasks (Phase −1 → P0, hành động được ngay)
- [ ] **T1 (P1, CC: ~1 buổi)** — bridge/extension — Ghi corpus JSONL + nút verdict đạt/hỏng (quyết định #17; Surfaced by: outside voice #4b)
- [ ] **T2 (P1, CC: ~2-3 buổi)** — đo lường — Chạy Phase −1: 1 phim chuẩn 90s end-to-end, ghi quota/acc/thời gian/fail-rate; khảo sát vi-VN TTS/lipsync/ASR (quyết định #10, #14)
- [ ] **T3 (P1, CC: ~1 tuần)** — packages/schemas — Soạn FilmOS V1.1: áp 18 quyết định vào doc + viết bộ contract LÕI NHỎ (ID scheme 10 tầng #7, events #4, provider interface 2-transport #1) (quyết định #11)
- [ ] **T4 (P2, CC: ~2 buổi)** — tests — Dựng khung test theo #8: schema validation + golden harness + mock providers (bê mẫu StoryMind/Open Montage/BlueFish)
- [ ] **T5 (P2, CC: ~1 buổi)** — QC — Pre-study: VLM chấm 50 video từ corpus, đo precision/recall vs verdict người (quyết định #5)
- [ ] **T6 (P3)** — docs — Trang chung sống 2 hệ (quyết định #12)
- [ ] **T7 (P1, phát hiện critical gap)** — orchestrator — Progress counter kèm job reconcile định kỳ, không để counter lệch âm thầm (quyết định #9)

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | — | — |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | — | (Codex chưa cài — outside voice dùng Claude subagent) |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAR (PLAN) | 10 issues + 12 outside-voice findings → 18 quyết định, tất cả đã chốt; 1 critical gap → task T7 |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | — | — |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | — | — |

**CROSS-MODEL:** Outside voice (Claude subagent context sạch) phát hiện 5 nhóm móng mà review section bỏ sót (kinh tế quota≠tiền, scorer khả thi, DSL núm chưa nối dây, thứ tự phase, chung sống 2 hệ) — cả 5 đã được chủ dự án duyệt đưa vào V1.1; 2 quyết định chủ dự án chọn ngược khuyến nghị (3B greenfield, 8B hierarchy đầy đủ) được tôn trọng và ghi làm ràng buộc thiết kế.
**VERDICT:** ENG CLEARED — sẵn sàng soạn FilmOS V1.1 + thực thi Phase −1.

NO UNRESOLVED DECISIONS
