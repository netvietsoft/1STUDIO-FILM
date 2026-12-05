AI FILM FACTORY · TECHNICAL SPECIFICATION
FilmOS Reference System
Schema chuẩn cho quản lý ảnh tham chiếu, Reference Registry, Provider Compiler và Shot Manifest
# Mục lục
# 1. Nguyên tắc kiến trúc
FilmOS không coi ảnh là file đính kèm rời rạc. Mỗi ảnh phải trở thành một Reference Asset có ID, role, scope, version, authority, quality và lịch sử sử dụng.
Luồng chuẩn
# 2. Cấu trúc thư mục Reference Registry
2.1 Cấu trúc tổng
## 2.2 Character Reference
Thư mục identity chỉ chứa ảnh dùng để xác định nhân vật là ai; không chứa ảnh cả phân cảnh.
## 2.3 Costume Reference
Costume là asset độc lập, có version, có thể thay đổi theo tập/cảnh mà không làm thay canonical identity.
## 2.4 Location Reference
Location nên có master wide và các khu vực không gian để hỗ trợ blocking/camera consistency.
## 2.5 Prop / Vehicle Reference
Đạo cụ quan trọng cần canonical reference để tránh tự đổi hình dạng, màu sắc hoặc xuất hiện trùng.
## 2.6 Shot Reference
Ảnh của cả phân cảnh/shot dùng để gen video phải đặt ở Shot Reference, không nhập nhầm vào Character Identity.
## 2.7 Continuity Reference
Continuity frame là frame thực tế extract từ take đã PASS; đây là trạng thái quan sát, khác với storyboard dự kiến.
# 3. JSON metadata chuẩn cho từng ảnh
Mọi ảnh dùng chung một base schema. Provider-specific payload không được lưu vào asset metadata; provider compiler tự chuyển đổi về sau.
3.1 Base ReferenceAsset
## 3.2 Enum `role`
## 3.3 Authority và selection metadata
priority: 0–100, dùng cho ranking trong Reference Selector.
pinned=true: human yêu cầu asset bắt buộc phải được dùng nếu provider có khả năng nhận.
replaceable=false: canonical asset không được tự thay bằng một ảnh sinh mới.
status=approved: chỉ asset approved mới được đưa vào production mặc định.
## 3.4 Metadata riêng cho Shot Reference
# 4. Reference Selector và Provider Compiler
4.1 Selection pipeline
## 4.2 Candidate Query
Selector có thể thu được 10–30 candidate assets, nhưng đây mới chỉ là tập ứng viên; chưa gửi provider.
## 4.3 Filter bắt buộc
Loại asset có `status != approved`, trừ khi user bật chế độ thử nghiệm.
Loại asset `quality.usable == false`.
Loại version deprecated khi đã có version approved mới hơn.
Loại asset sai scope hoặc thuộc nhân vật/location khác.
Asset `pinned=true` chỉ bị loại nếu provider thực sự không hỗ trợ input tương ứng; phải log lý do.
## 4.4 Reference Ranking
## 4.5 Reference Bundle trung gian
# 5. Quy tắc compiler cho Veo / Seedance / Kling
5.1 Provider Profiles
Ví dụ profile Veo
## 5.2 Veo Compiler
Khi provider budget nhỏ, compiler phải tận dụng first/last frame như các kênh riêng thay vì chiếm slot reference image.
## 5.3 Seedance Compiler
## 5.4 Kling Compiler
# 6. Shot Manifest hoàn chỉnh
`Shot Manifest` là contract trung tâm giữa Claude/Director và FilmOS runtime. Claude được quyền sáng tạo nội dung shot nhưng không được bypass manifest để gọi provider trực tiếp.
# 7. Import ảnh và phân loại tự động
Ví dụ metadata AI đề xuất
# 8. Reference Usage, QC và learning loop
QC feedback event
Sau đủ dữ liệu production, hệ thống có thể học xác suất thành công theo tổ hợp: model + shot type + character + reference combination
# 9. Database schema đề xuất
# 10. Quy tắc authority, canon và continuity
# 11. Checklist triển khai v1
Định nghĩa enum `ReferenceRole` và schema `ReferenceAsset`.
Tạo Reference Registry + versioning + approval state.
Tạo storage layout nhưng không dùng thư mục làm nguồn semantic.
Tạo `ShotManifest v1` và validate bằng JSON Schema/Zod/Pydantic.
Tạo Reference Candidate Query theo character/costume/location/prop/shot/continuity.
Tạo Filter + Ranking + pinned asset handling.
Tạo `ReferenceBundle` intermediate object.
Tạo provider profile runtime, versioned.
Tạo Veo compiler trước vì đang là pipeline sản xuất hiện tại.
Tạo profile riêng cho Google Flow UI/extension nếu capability khác Gemini API.
Thêm Seedance/Kling compiler sau, không thay đổi Film DSL.
Ghi `reference_usage` cho mọi generation job.
Gắn QC result vào usage để build corpus.
Chỉ commit observed state sau PASS.
Có UI human confirm khi AI tự phân loại ảnh import.
Có log giải thích vì sao selector chọn/bỏ từng reference.
# Phụ lục A. Quy tắc vàng cho team dev
— END OF SPEC —
--- BẢNG ---
Mục tiêu: Biến toàn bộ ảnh nhân vật, phục trang, bối cảnh, đạo cụ, storyboard và frame continuity thành dữ liệu có cấu trúc để Claude/FilmOS chọn đúng reference cho từng shot và từng provider.
--- BẢNG ---
Thông tin | Giá trị
Tài liệu | FilmOS Reference System Specification
Phiên bản | v1.0
Ngày | 28/08/2026
Đối tượng | Product Owner · AI/Backend Engineer · Prompt/Model Engineer · Film Pipeline Engineer
Phạm vi | References, metadata, selection, compilation, shot manifest, QC feedback loop
Nền tảng kiến trúc | Film DSL → Prompt Compiler → Router → Executor → QC → Continuity
--- BẢNG ---
# | Mục
1 | Nguyên tắc kiến trúc
2 | Cấu trúc thư mục Reference Registry
3 | JSON metadata chuẩn cho từng ảnh
4 | Reference Selector và Provider Compiler
5 | Quy tắc compiler cho Veo / Seedance / Kling
6 | Shot Manifest hoàn chỉnh
7 | Import ảnh và phân loại tự động
8 | Reference Usage, QC và learning loop
9 | Database schema đề xuất
10 | Quy tắc authority, canon và continuity
11 | Checklist triển khai v1
--- BẢNG ---
USER / IMPORT
      ↓
REFERENCE REGISTRY
      ↓
ASSET METADATA
      ↓
SHOT MANIFEST / FILM DSL
      ↓
REFERENCE SELECTOR
      ↓
REFERENCE BUNDLE
      ↓
PROVIDER COMPILER
      ↓
┌──────────┬────────────┬──────────┐
│ Veo      │ Seedance   │ Kling    │
└──────────┴────────────┴──────────┘
      ↓
GENERATION JOB
--- BẢNG ---
Quy tắc lõi: Film DSL/Shot Manifest giữ toàn bộ reference hợp lệ. Số lượng ảnh tối đa của từng model chỉ được xử lý ở Provider Compiler; không hard-code giới hạn provider vào data model lõi.
--- BẢNG ---
Khái niệm | Trả lời câu hỏi | Scope điển hình
Character Identity | Nhân vật này là ai? | Series / Season
Costume | Nhân vật đang mặc gì? | Episode / Scene
Location | Cảnh diễn ra ở đâu? | Series / Episode
Prop / Vehicle | Vật nào phải tồn tại và có hình dạng gì? | Scene / Shot
Shot Reference | Khung hình này phải trông như thế nào? | Shot
Continuity Reference | Shot này phải nối shot trước như thế nào? | Shot
Style / Lighting | Phong cách hình ảnh/ánh sáng cần giữ? | Series / Episode / Scene
--- BẢNG ---
FILMOS_PROJECT/
│
├── project.json
├── series/
│   ├── series-bible.json
│   ├── canon.json
│   └── timeline.json
│
├── references/
│   ├── characters/
│   ├── costumes/
│   ├── locations/
│   ├── props/
│   ├── vehicles/
│   ├── styles/
│   ├── shots/
│   └── continuity/
│
├── episodes/
│   └── EP001/
│       ├── episode.json
│       ├── script/
│       ├── scenes/
│       ├── shots/
│       ├── takes/
│       └── edit/
│
└── registry/
    ├── assets.jsonl
    ├── reference-index.json
    └── embeddings/
--- BẢNG ---
references/
└── characters/
    └── CHAR_NU_CHINH_001/
        ├── character.json
        ├── identity/
        │   ├── FACE_FRONT_v003.png
        │   ├── FACE_3Q_LEFT_v003.png
        │   ├── FACE_3Q_RIGHT_v003.png
        │   ├── PROFILE_LEFT_v002.png
        │   └── FULL_BODY_v002.png
        ├── expressions/
        │   ├── NEUTRAL.png
        │   ├── ANGRY.png
        │   ├── CRYING.png
        │   └── SHOCKED.png
        └── deprecated/
--- BẢNG ---
references/
└── costumes/
    └── COSTUME_NUCHINH_PALACE_RED_01/
        ├── costume.json
        ├── FRONT.png
        ├── BACK.png
        ├── DETAIL_UPPER.png
        └── ACCESSORIES.png
--- BẢNG ---
references/
└── locations/
    └── LOC_PALACE_BEDROOM_01/
        ├── location.json
        ├── MASTER_WIDE.png
        ├── NORTH_WALL.png
        ├── SOUTH_WALL.png
        ├── BED_AREA.png
        └── DOOR_AREA.png
--- BẢNG ---
references/
└── props/
    └── PROP_JADE_001/
        ├── prop.json
        ├── HERO.png
        ├── FRONT.png
        └── SCALE_REF.png
--- BẢNG ---
references/
└── shots/
    └── EP001/
        └── SC008/
            └── SH003/
                ├── shot-reference.json
                ├── STORYBOARD.png
                ├── COMPOSITION.png
                ├── FIRST_FRAME.png
                ├── TARGET_END_FRAME.png
                └── ALT_REFERENCE.png
--- BẢNG ---
references/
└── continuity/
    └── EP001/
        └── SC008/
            ├── SH002_END.png
            ├── SH003_END.png
            └── SH004_END.png
--- BẢNG ---
{
  "asset_id": "REF_01J8Y8P4F8",
  "asset_type": "image",
  "project_id": "SERIES_XK_001",
  "file": {
    "path": "references/characters/CHAR_NUCHINH_001/identity/FACE_FRONT_v003.png",
    "mime_type": "image/png",
    "width": 2048,
    "height": 2048,
    "sha256": "..."
  },
  "role": "character_identity",
  "scope": {
    "series": true,
    "season_id": null,
    "episode_id": null,
    "scene_id": null,
    "shot_id": null
  },
  "subjects": [
    {"type": "character", "id": "CHAR_NUCHINH_001"}
  ],
  "version": 3,
  "status": "approved",
  "quality": {
    "identity_quality": 0.97,
    "sharpness": 0.96,
    "occlusion": 0.02,
    "usable": true
  },
  "selection": {
    "priority": 95,
    "pinned": false,
    "replaceable": true
  },
  "created_by": "filmOS",
  "approved_by": "human",
  "tags": ["female_lead", "front_face", "identity_master"]
}
--- BẢNG ---
role | Ý nghĩa
character_identity | Khóa danh tính/khuôn mặt
character_body | Vóc dáng/toàn thân
character_expression | Biểu cảm
costume | Trang phục
accessory | Phụ kiện
location | Bối cảnh
prop | Đạo cụ
vehicle | Phương tiện
shot_storyboard | Storyboard shot
shot_composition | Bố cục shot
start_frame | First frame
target_end_frame | Target last frame
continuity_previous_frame | End frame của take trước đã PASS
lighting_reference | Ánh sáng
color_reference | Color palette
style_reference | Phong cách hình ảnh
pose_reference | Tư thế
action_reference | Động tác
camera_reference | Góc máy/chuyển động camera
--- BẢNG ---
Không dùng role mơ hồ: Tránh các giá trị như `reference`, `image`, `character_scene`. Role phải diễn đạt đúng chức năng kiểm soát của asset.
--- BẢNG ---
{
  "selection": {
    "priority": 95,
    "pinned": false,
    "replaceable": true
  }
}
--- BẢNG ---
{
  "asset_id": "REF_EP001_SC008_SH003",
  "role": "shot_storyboard",
  "scope": {
    "series": false,
    "episode_id": "EP001",
    "scene_id": "SC008",
    "shot_id": "SH003"
  },
  "contains": {
    "characters": ["CHAR_NUCHINH_001", "CHAR_NAMCHINH_001"],
    "costumes": ["COSTUME_NUCHINH_RED_01"],
    "location": "LOC_PALACE_BEDROOM_01",
    "props": ["PROP_JADE_001"]
  },
  "controls": {
    "composition": 1.0,
    "blocking": 0.95,
    "camera_angle": 0.95,
    "lighting": 0.85,
    "identity": 0.50,
    "costume": 0.80
  },
  "selection": {
    "priority": 100,
    "pinned": true
  }
}
--- BẢNG ---
Ý nghĩa của `controls`: Compiler biết ảnh này kiểm soát yếu tố nào. Storyboard có thể mạnh về composition nhưng yếu về identity; canonical face vẫn phải thắng khi xảy ra xung đột.
--- BẢNG ---
SHOT MANIFEST
      ↓
REFERENCE CANDIDATE QUERY
      ↓
FILTER
      ↓
RANK
      ↓
ROLE RESOLUTION
      ↓
PROVIDER BUDGET
      ↓
REFERENCE BUNDLE
      ↓
PROVIDER COMPILER
--- BẢNG ---
SHOT EP001_SC008_SH003

CHARACTER:
  CHAR_NUCHINH_001
  CHAR_NAMCHINH_001

COSTUME:
  COSTUME_NUCHINH_RED

LOCATION:
  LOC_PALACE_ROOM

PROP:
  PROP_JADE

SHOT:
  SHOT_STORYBOARD

CONTINUITY:
  SH002_END_FRAME
--- BẢNG ---
ReferenceScore =
    RoleImportance       × 0.30
  + ShotRelevance        × 0.25
  + CanonStrength        × 0.20
  + VisualQuality        × 0.10
  + ContinuityValue      × 0.10
  + HumanPriority        × 0.05

if pinned == true:
    score += 10000
--- BẢNG ---
Loại shot | Ưu tiên reference
Close-up | Character Identity → Previous Frame → Shot Composition → Costume → Location
Wide establishing | Shot Composition → Location → Previous Frame → Character Body → Costume
Dialogue 2 người | Previous Frame → Character A → Character B → Shot Composition → Costume
Action/Fight | Previous Frame → Pose/Action → Character Identity → Location → Costume
Hero costume | Character Identity → Costume → Shot Composition → Location
--- BẢNG ---
{
  "bundle_id": "REFB_EP001_SC008_SH003_V4",
  "shot_id": "EP001_SC008_SH003",
  "selected": {
    "characters": ["REF_CHAR_NU_FRONT", "REF_CHAR_NAM_FRONT"],
    "costumes": ["REF_COSTUME_RED"],
    "location": ["REF_LOC_ROOM"],
    "shot": ["REF_STORYBOARD_SH003"],
    "continuity": ["REF_SH002_END"]
  },
  "pinned": ["REF_SH002_END"]
}
--- BẢNG ---
Thiết kế: Các con số capability phải nằm trong `provider-profiles/*.json` để có thể cập nhật khi provider thay đổi. Không để giới hạn model rải rác trong business logic.
--- BẢNG ---
provider-profiles/
├── veo-3.1.json
├── seedance-2.0.json
├── seedance-2.5.json
└── kling-o1.json
--- BẢNG ---
{
  "provider": "veo",
  "model": "veo-3.1",
  "capabilities": {
    "reference_images": true,
    "reference_images_max": 3,
    "first_frame": true,
    "last_frame": true,
    "video_extension": true
  },
  "runtime_verified": true,
  "compiler": "Veo31ReferenceCompiler"
}
--- BẢNG ---
CASE A — Có first frame

FIRST FRAME:
  REF_SH002_END

REFERENCE IMAGES:
  1. CHAR_NUCHINH
  2. CHAR_VUONGGIA
  3. COSTUME / LOCATION / PROP có score cao nhất

LAST FRAME (nếu shot contract cần):
  TARGET_END_FRAME

PROMPT:
  camera + action + emotion + environment + constraints
--- BẢNG ---
CASE B — Không có first frame, 1 nhân vật

1. Character Identity
2. Costume
3. Shot / Location Reference
--- BẢNG ---
CASE C — Hai nhân vật

1. CHAR_A Identity
2. CHAR_B Identity
3. Shot Reference

Costume/location thiếu slot → mô tả bằng prompt hoặc encode trong shot frame.
--- BẢNG ---
Soft budget: Dù provider cho phép nhiều ảnh, FilmOS không nên mặc định đẩy tất cả. Dùng soft max theo loại shot để giảm nhiễu và giữ vai trò từng reference rõ ràng.
--- BẢNG ---
Dialogue shot — bundle gợi ý

Image 1 = Character A front
Image 2 = Character A 3Q
Image 3 = Character B front
Image 4 = Character B 3Q
Image 5 = Costume A
Image 6 = Costume B
Image 7 = Location
Image 8 = Shot composition
Image 9 = Previous frame
--- BẢNG ---
Compiler prompt mapping:

Subject A = woman from Image 1 and Image 2
Subject B = man from Image 3 and Image 4
Location = Image 7
Composition = Image 8
Continuity starting condition = Image 9
--- BẢNG ---
Element 1 = female lead
  - front
  - 3/4
  - profile

Element 2 = prince
  - front
  - 3/4

Image 1 = palace location
Image 2 = storyboard
Start frame = previous accepted frame
--- BẢNG ---
Prompt semantic mapping:

@Element1 stands beside the bed facing @Element2.
Use the spatial composition of @Image2.
Use the palace bedroom design from @Image1.
--- BẢNG ---
Provider | Chiến lược reference | Ghi chú compiler
Veo | Ít slot → ưu tiên first/last frame + canonical identity | Cắt mạnh, tránh gửi ảnh dư; profile riêng nếu chạy qua Google Flow UI
Seedance | Reference-rich → subject + costume + location + storyboard + continuity | Phải map rõ Image N dùng làm gì; dùng soft budget
Kling | Ưu tiên Element cho nhân vật + image cho scene/shot | Group nhiều góc thành subject element khi workflow hỗ trợ
--- BẢNG ---
{
  "schema": "filmos.shot.v1",
  "project_id": "SERIES_XK_001",
  "season_id": "S01",
  "episode_id": "EP001",
  "scene_id": "SC008",
  "shot_id": "SH003",
  "status": "ready_for_generation",

  "story": {
    "purpose": "Nữ chính nhận ra người trước mặt chính là vị vương gia cô từng gặp ở thế giới hiện đại.",
    "beat": "recognition",
    "emotion_start": "confused",
    "emotion_end": "shocked",
    "story_importance": 0.85
  },

  "duration": {
    "target_seconds": 8,
    "min_seconds": 6,
    "max_seconds": 8
  },

  "characters": [
    {
      "id": "CHAR_NUCHINH_001",
      "role": "primary",
      "costume_id": "COSTUME_NUCHINH_RED_01",
      "state": {
        "position": "left foreground",
        "orientation": "toward CHAR_VUONGGIA_001",
        "emotion": "confused",
        "holding": null
      }
    },
    {
      "id": "CHAR_VUONGGIA_001",
      "role": "secondary",
      "costume_id": "COSTUME_VUONGGIA_BLACK_01",
      "state": {
        "position": "right midground",
        "orientation": "toward CHAR_NUCHINH_001",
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
      "id": "PROP_JADE_001",
      "owner": "CHAR_VUONGGIA_001",
      "state": "worn_on_belt"
    }
  ],

  "camera": {
    "shot_size": "medium_close_up",
    "angle": "eye_level",
    "lens_intent": "portrait_compression",
    "movement": {
      "type": "slow_push_in",
      "intensity": 0.25
    },
    "focus": "CHAR_NUCHINH_001"
  },

  "blocking": {
    "start": {
      "CHAR_NUCHINH_001": "looking at the jade pendant",
      "CHAR_VUONGGIA_001": "standing still"
    },
    "action": [
      "female lead raises her eyes from the jade pendant",
      "she looks directly at the prince",
      "recognition slowly appears on her face"
    ],
    "end": {
      "CHAR_NUCHINH_001": "frozen in shock",
      "CHAR_VUONGGIA_001": "maintains calm eye contact"
    }
  },

  "dialogue": null,

  "audio": {
    "native_audio_required": false,
    "ambience": "quiet ancient palace room at night",
    "music_intent": "low suspense pulse"
  },

  "visual": {
    "style_id": "STYLE_XK_REALISTIC_01",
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
      "shot_composition",
      "continuity_previous_frame"
    ],
    "pinned_assets": ["REF_SH002_END"],
    "preferred_assets": [
      "REF_CHAR_NU_FRONT",
      "REF_CHAR_VUONGGIA_FRONT",
      "REF_COSTUME_NU_RED",
      "REF_LOC_ROOM",
      "REF_STORYBOARD_SH003"
    ],
    "allow_selector_to_expand": true
  },

  "continuity": {
    "previous_shot": "EP001_SC008_SH002",
    "previous_frame_asset": "REF_SH002_END",
    "must_preserve": [
      "female lead red costume",
      "prince black costume",
      "jade pendant position",
      "actor positions",
      "night lighting"
    ],
    "must_not_change": [
      "character face",
      "hairstyle",
      "room architecture"
    ]
  },

  "constraints": {
    "negative": [
      "no extra characters",
      "no costume change",
      "no duplicate jade pendant",
      "no modern objects",
      "no facial morphing"
    ]
  },

  "routing": {
    "preferred_provider": null,
    "requirements": {
      "identity_consistency": 0.95,
      "reference_control": 0.95,
      "dialogue": 0.0,
      "action_complexity": 0.2,
      "cinematic_quality": 0.9
    }
  },

  "qc_contract": {
    "identity": {"weight": 0.25, "minimum": 0.90},
    "costume": {"weight": 0.15, "minimum": 0.90},
    "continuity": {"weight": 0.20, "minimum": 0.90},
    "blocking": {"weight": 0.10, "minimum": 0.80},
    "emotion": {"weight": 0.15, "minimum": 0.80},
    "camera": {"weight": 0.05, "minimum": 0.75},
    "artifact_free": {"weight": 0.10, "minimum": 0.90},
    "pass_score": 0.88
  },

  "generation": {
    "take_limit": 3,
    "selected_take": null,
    "retake_strategy": "minimal_delta"
  }
}
--- BẢNG ---
IMAGE UPLOAD
     ↓
VISION ANALYZER
     ↓
CLASSIFY ROLE
     ↓
DETECT SUBJECTS
     ↓
SUGGEST METADATA
     ↓
HUMAN CONFIRM
     ↓
REFERENCE REGISTRY
--- BẢNG ---
Ảnh import | Role gợi ý | Module đích
Cận mặt nhân vật | character_identity | references/characters/.../identity
Toàn thân nhân vật | character_body | references/characters/.../identity
Nhân vật mặc một bộ đồ cụ thể | costume hoặc shot_storyboard tùy mục đích | Costume nếu khóa outfit; Shot nếu khóa cả khung cảnh
Phòng/cung điện/office | location | references/locations
Kiếm/điện thoại/ngọc bội | prop | references/props
Ảnh cả cảnh đã bố cục | shot_storyboard / shot_composition | references/shots/EP/SC/SH
Frame cuối take trước đã PASS | continuity_previous_frame | references/continuity
--- BẢNG ---
{
  "suggested_role": "shot_storyboard",
  "detected": {
    "character": "CHAR_NUCHINH_001",
    "costume": "COSTUME_NU_RED_01",
    "location": "LOC_PALACE_ROOM_01"
  },
  "confidence": 0.94,
  "requires_human_confirmation": true
}
--- BẢNG ---
REFERENCE BUNDLE
       ↓
PROVIDER
       ↓
TAKE
       ↓
VISUAL QC
       ↓
PASS / FAIL
       ↓
REFERENCE_USAGE EVENT
       ↓
CORPUS
       ↓
SELECTOR / ROUTER LEARNING
--- BẢNG ---
{
  "provider": "seedance-2.5",
  "shot_type": "two_person_dialogue",
  "references": ["REF_A", "REF_B", "REF_C"],
  "result": {
    "identity": 0.96,
    "continuity": 0.91,
    "costume": 0.98,
    "pass": true
  }
}
--- BẢNG ---
Seedance + CHAR_001
front + 3/4 + previous_frame
→ identity PASS 94%

Veo + CHAR_001
front + costume + storyboard
→ identity PASS 87%

Kling + Element CHAR_001 + previous_frame
→ identity PASS 96%
--- BẢNG ---
Table | Mục đích | Trường chính
reference_assets | Nguồn sự thật cho mọi asset | asset_id, role, path, version, status, scope, priority, pinned
reference_subjects | Liên kết asset <-> character/location/prop | asset_id, subject_type, subject_id
reference_versions | Lịch sử version | asset_id, version, parent_version, approved_at
reference_relationships | Quan hệ giữa refs | source_ref, relation, target_ref
reference_usage | Mỗi lần reference được dùng để generate | job_id, shot_id, provider, ref_id, ref_role
reference_scores | QC theo từng usage | usage_id, identity, continuity, costume, pass
provider_profiles | Capability runtime | provider, model, caps_json, verified_at
reference_bundles | Bundle được selector sinh cho shot | bundle_id, shot_id, selected_json, selector_version
--- BẢNG ---
Thư mục vs DB: Thư mục là physical storage; database/registry mới là nguồn sự thật cho FilmOS. Không suy luận semantic chỉ từ tên file hoặc đường dẫn.
--- BẢNG ---
AUTHORITY ORDER

HUMAN PIN
      ↓
SERIES CANON
      ↓
APPROVED CHARACTER / COSTUME / LOCATION
      ↓
CONTINUITY OBSERVED STATE
      ↓
SHOT REFERENCE
      ↓
STYLE REFERENCE
      ↓
LLM INFERENCE
--- BẢNG ---
Không commit lỗi model: Observed result chỉ được đưa vào Continuity State sau QC PASS và sau khi xác nhận không vi phạm Canon.
--- BẢNG ---
CHARACTER CANON
Nữ chính tóc dài
        ↓
SHOT REFERENCE
Nữ chính tóc dài
        ↓
MODEL OUTPUT
Nữ chính tóc ngắn  ❌
        ↓
QC FAIL
        ↓
KHÔNG cập nhật Canon / Continuity
--- BẢNG ---
TAKE
 ↓
OBSERVE
 ↓
COMPARE CANON
 ↓
COMPARE SHOT CONTRACT
 ↓
QC
 ↓
PASS
 ↓
COMMIT OBSERVED STATE
 ↓
CONTINUITY STATE
--- BẢNG ---
Nếu ảnh trả lời câu hỏi… | Thì role/module là…
“Nhân vật là ai?” | Character Identity
“Nhân vật mặc gì?” | Costume
“Đang ở đâu?” | Location
“Vật gì phải tồn tại?” | Prop / Vehicle
“Shot này phải trông thế nào?” | Shot Reference
“Shot này phải nối shot trước ra sao?” | Continuity Reference
“Sự thật nào model không được phép tự đổi?” | Series Canon
--- BẢNG ---
Contract bất biến: Provider có thể thay đổi liên tục, nhưng contract `Canon → Assets → Shot Manifest → Reference Bundle → Provider Compiler → QC → Continuity` phải ổn định.
---

# ĐỐI CHIẾU 27/08 — Reference System Spec v1.0 vs 18 quyết định eng-review

## ✅ Spec này ĐÃ tự hấp thụ đúng các quyết định lớn
| Quyết định review | Thể hiện trong spec |
|---|---|
| 1A ExecutorProvider | Checklist v1: "Tạo Veo compiler TRƯỚC vì đang là pipeline sản xuất hiện tại" + "profile RIÊNG cho Google Flow UI/extension nếu capability khác Gemini API" |
| 2A declared/observed | §2.7 "Continuity frame là frame thực tế extract từ take đã PASS — trạng thái quan sát, khác storyboard dự kiến"; §10 "Chỉ commit observed state sau QC PASS + không vi phạm Canon" |
| 4A versioning | Shot Manifest có `"schema": "filmos.shot.v1"`; asset có version/parent_version |
| 7A + registry-as-data | `provider-profiles/*.json` + `runtime_verified` + "KHÔNG hard-code giới hạn provider vào data model lõi" |
| T1/#9 corpus & learning | `reference_usage` + `reference_scores` + QC feedback event → corpus → selector/router learning theo tổ hợp (model × shot type × character × ref combo) |
| T2 human authority | AUTHORITY ORDER: HUMAN PIN đứng đỉnh; import phải human confirm; `approved_by: human`; pinned chỉ bị loại khi provider không hỗ trợ + phải log |
| Ranking không cold-start | ReferenceScore tính từ metadata (role/scope/quality/priority) — không cần lịch sử, hợp 7A |

## ⚠️ 5 bổ sung cần đưa vào bản kế tiếp (v1.1 của spec này)
1. **`qc_contract` thiếu scorer contract (6A/T2):** thêm `scorer{model, prompt_version, calibrated_at}` + ghi chú tường minh: v1 điểm là GỢI Ý, người bấm PASS/RETAKE; auto chỉ mở per failure-class sau pre-study.
2. **Thiếu bảng provider-binding có trạng thái:** Kling Elements cần đăng ký subject → `element_id` (tính phí, hết hạn 30 ngày — bài học cinecraft). Đề xuất bảng `provider_bindings(subject_type, subject_id, provider, binding_id, registered_at, expires_at, source_asset_ids)`.
3. **Shot Manifest chưa có `x_provider` (4A):** thêm namespace tùy chọn để hint provider-specific nằm TRONG manifest (provenance), compiler đọc, core bỏ qua.
4. **`scope` thiếu sequence/beat (8B):** hierarchy đã chốt 10 tầng tường minh → scope object thêm `sequence_id`, `beat_id` cho đủ chuỗi.
5. **Số gate 0.90/0.88 kế thừa câu hỏi cũ:** giữ làm CONTRACT nhưng ý nghĩa thực tế của ngưỡng chỉ xác lập sau pre-study 50 video (T5 trong TASKS).

## Ghi chú nguồn sự thật
File docx kiến trúc gốc (re-save 27/08 16:21) CHƯA chứa 18 quyết định review — nguồn sự thật hiện tại: PHỤ LỤC REVIEW trong `filmos-v1-extracted.md` + spec này. Khi soạn **FilmOS V1.1 hợp nhất** (task T3) cần gộp: kiến trúc V1.0 + 18 quyết định + Reference System v1.0 + 5 bổ sung trên.
