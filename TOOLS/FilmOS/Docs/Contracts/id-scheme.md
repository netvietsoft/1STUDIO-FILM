# Core Contract: 10-Tier Hierarchy ID Scheme (D-8B)

## 1. Hierarchy Order (10 Tầng Bắt Buộc)
1. `ORGANIZATION`: Tổ chức sở hữu (`ORG_<slug>`)
2. `WORKSPACE`: Không gian làm việc (`WS_<slug>`)
3. `PROJECT`: Dự án / Series (`PRJ_<slug>`)
4. `EPISODE`: Tập phim (`EP<000>`)
5. `SEQUENCE`: Trường đoạn (`SQ<000>`)
6. `SCENE`: Phân cảnh (`SC<000>`)
7. `BEAT`: Nhịp kịch bản (`BT<000>`)
8. `SHOT`: Khung hình / Cảnh quay (`SH<000>`)
9. `TAKE`: Lần bấm máy sinh video (`TK<00>`)
10. `RENDER / ASSET`: File video / Media thành phẩm (`RND_<hash>` / `AST_<hash>`)

---

## 2. Composite Canonical ID Formats

### Canonical Shot ID
`{EPISODE}_{SEQUENCE}_{SCENE}_{BEAT}_{SHOT}`
- Ví dụ: `EP001_SQ002_SC008_BT001_SH003`

### Canonical Take ID
`{CANONICAL_SHOT_ID}_{TAKE}`
- Ví dụ: `EP001_SQ002_SC008_BT001_SH003_TK01`

### Continuity Asset ID
`REF_{CANONICAL_SHOT_ID}_END`
- Ví dụ: `REF_EP001_SQ002_SC008_BT001_SH002_END`

---

## 3. Regex Patterns & Validation Rules

```regex
Organization ID : ^ORG_[A-Z0-9_-]+$
Workspace ID    : ^WS_[A-Z0-9_-]+$
Project ID      : ^PRJ_[A-Z0-9_-]+$
Episode ID      : ^EP\d{3}$
Sequence ID     : ^SQ\d{3}$
Scene ID        : ^SC\d{3}$
Beat ID         : ^BT\d{3}$
Shot ID         : ^SH\d{3}$
Take ID         : ^TK\d{2}$
Render ID       : ^RND_[a-f0-9]{16,64}$
Asset ID        : ^AST_[a-f0-9]{16,64}$
Reference ID    : ^REF_[A-Z0-9_-]+$

Canonical Shot  : ^EP\d{3}_SQ\d{3}_SC\d{3}_BT\d{3}_SH\d{3}$
Canonical Take  : ^EP\d{3}_SQ\d{3}_SC\d{3}_BT\d{3}_SH\d{3}_TK\d{2}$
```
