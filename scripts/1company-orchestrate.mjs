#!/usr/bin/env node
/**
 * 1Company V2.7.0 Multi-Agent Orchestration Engine, 7-Role Dynamic Model Router & 14-Gate Hard Auditor
 *
 * Commands:
 *   node scripts/1company-orchestrate.mjs init-project <targetDir> <projectId>
 *   node scripts/1company-orchestrate.mjs spawn-pipeline <projectId> "<brief>" [--execute] [--record-journal]
 *   node scripts/1company-orchestrate.mjs roles-status
 *   node scripts/1company-orchestrate.mjs audit-gates <targetDir>
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FACTORY_ROOT = path.resolve(__dirname, "..");

const DESIGN_PLUGINS_ROOT = "E:\\Skills\\DESINGER\\_antigravity_plugins";
const MARKETING_PLUGINS_ROOT = "E:\\Skills\\_antigravity_plugins";
const DAEMON_DIR = path.join(FACTORY_ROOT, "infra", "studio-daemon");
const ROLES_CONFIG_PATH = path.join(DAEMON_DIR, "studio-roles.config.json");
const JOURNAL_MODULE_PATH = path.join(DAEMON_DIR, "journal-store.mjs");

const STATION_ROLE_IDS = {
  1: "architect-researcher",
  2: "design-director",
  3: "backend-cms-devops",
  4: "frontend-mobile-game",
  5: "qa-verifier-fixer",
  6: "security-legal-auditor",
};

function loadStreamlinedRolesConfig() {
  try {
    if (fs.existsSync(ROLES_CONFIG_PATH)) {
      const raw = fs.readFileSync(ROLES_CONFIG_PATH, "utf8").replace(/^\uFEFF/, "");
      return JSON.parse(raw);
    }
  } catch { /* fallback below */ }
  return {
    schemaVersion: "2.0.0-fallback",
    watchdog: { port: 4789, bindHost: "127.0.0.1" },
    roles: [],
  };
}

async function loadJournalModule() {
  if (!fs.existsSync(JOURNAL_MODULE_PATH)) return null;
  try {
    return await import(pathToFileURL(JOURNAL_MODULE_PATH).href);
  } catch {
    return null;
  }
}

function resolveRoleExecution(rolesCfg, roleId, journalMod) {
  const role = (rolesCfg.roles || []).find((r) => r.id === roleId);
  if (!role) {
    return {
      roleId,
      title: roleId,
      primaryModel: "antigravity/gemini-4-neon",
      fallbackModel: "codex/gpt-6.2-astra",
      activeModel: "antigravity/gemini-4-neon",
      failoverActive: false,
      thinking: "high",
      skills: [],
    };
  }
  const primaryInCooldown = journalMod?.isProviderInCooldown?.(role.primaryModel) || false;
  const activeModel = primaryInCooldown ? role.fallbackModel : role.primaryModel;
  return {
    roleId: role.id,
    title: role.title,
    primaryModel: role.primaryModel,
    fallbackModel: role.fallbackModel,
    activeModel,
    failoverActive: primaryInCooldown,
    thinking: role.thinking || "high",
    skills: role.skills || [],
  };
}

function copyRecursive(src, dst) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dst, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

function initProject(targetDir, projectId) {
  if (!targetDir || !projectId) {
    console.error("Usage: node scripts/1company-orchestrate.mjs init-project <targetDir> <projectId>");
    process.exit(1);
  }
  const absTarget = path.resolve(targetDir);
  fs.mkdirSync(absTarget, { recursive: true });

  const filesToMirror = [
    "AGENTS.md",
    "Docs/rules.md",
    "Docs/Design/DESIGN_SYSTEM.md",
    "Docs/Contracts/CMS_MINIMUM_STANDARD.md",
    "Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md",
    "Docs/Workflows/benchmarking.md",
    "Docs/Workflows/design.md",
    "Docs/Workflows/reconstruction.md",
    "Docs/Agents/README.md",
    ".ai/agents.yaml",
    ".agents/rules/design-gate.md",
    ".agents/rules/workspace-standard.md",
    ".agents/agents/ui-designer/agent.md",
    "scripts/1company-orchestrate.mjs",
  ];

  for (const rel of filesToMirror) {
    const src = path.join(FACTORY_ROOT, rel);
    const dst = path.join(absTarget, rel);
    if (fs.existsSync(src)) copyRecursive(src, dst);
  }

  copyRecursive(path.join(FACTORY_ROOT, ".agents/skills"), path.join(absTarget, ".agents/skills"));
  copyRecursive(path.join(FACTORY_ROOT, ".claude/skills"), path.join(absTarget, ".claude/skills"));

  for (const dir of [
    "AGENT-BAO-CAO",
    "Docs/Benchmarks",
    "Docs/Knowledge",
    ".ai/benchmarks",
    "design/prototypes",
    "PHAN-BIEN/YEU-CAU-CHUNG-MINH",
    "PHAN-BIEN/SO-CAI-DOI-KHANG",
    "NHIEM-VU",
    "NHIEM-VU-LAM-LAI",
  ]) {
    fs.mkdirSync(path.join(absTarget, dir), { recursive: true });
  }

  const benchTemplatePath = path.join(absTarget, ".ai/benchmarks/benchmark-report.json");
  if (!fs.existsSync(benchTemplatePath)) {
    fs.writeFileSync(
      benchTemplatePath,
      JSON.stringify(
        {
          schema_version: "2.7.0",
          project_id: projectId,
          status: "PENDING_AGENT_1",
          source_parity_score: 0,
          critical_missing_flows: 0,
          competitors: [],
          must_match_items: [],
          differentiators: [],
          verified_by_agent_13: false,
        },
        null,
        2
      ),
      "utf8"
    );
  }

  console.log(
    JSON.stringify(
      {
        action: "init-project",
        projectId,
        targetDir: absTarget,
        standard: "1Company V2.7.0",
        status: "READY_FOR_6_STATION_PIPELINE",
      },
      null,
      2
    )
  );
}

function buildSixStationPlan(projectId, brief, rolesCfg = loadStreamlinedRolesConfig(), journalMod = null) {
  const baseStations = [
    {
      station: 1,
      roleId: STATION_ROLE_IDS[1],
      name: `${projectId}-s1-architect-benchmark`,
      agent: "Agent-1 (Architect & Market Analyst)",
      reportFile: "AGENT-BAO-CAO/Agent_1-ARCHITECT_bao-cao-so-01.md",
      prompt: `Bạn là Agent 1 (Architect & Market Analyst) thuộc 1Company V2.7.0 (chuẩn 14/14 hard gates G01..G14). Đọc AGENTS.md, Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md, Docs/Workflows/benchmarking.md và .agents/skills/market-benchmark-and-parity/SKILL.md cùng các skill phân tích đối thủ & kỹ thuật toàn cục tại ${MARKETING_PLUGINS_ROOT} (engineering-security-studio-1studio, superpowers). Thực hiện đối chuẩn 3 trục (Source Parity 1-1 + phân tích tối thiểu 3 đối thủ đầu ngành trên thị trường bằng search_web + Gap-to-Beat) cho nhiệm vụ: "${brief}". Khóa kiến trúc Inline SEO Slug (/novel/:slug, /sitemap.xml, /robots.txt, JSON-LD, canonical — CẤM popup modal cho chi tiết thực thể chính), O(1) Catalog + Delta Persistence và Full CMS Taxonomy CRUD. Xuất Docs/Benchmarks/SO_SANH_THI_TRUONG_VA_NGUON_GOC.md, .ai/benchmarks/benchmark-report.json, Docs/Contracts/openapi.yaml và báo cáo AGENT-BAO-CAO/Agent_1-ARCHITECT_bao-cao-so-01.md.`,
    },
    {
      station: 2,
      roleId: STATION_ROLE_IDS[2],
      name: `${projectId}-s2-designer-antislop`,
      agent: "Agent-11 (UI/UX Designer)",
      reportFile: "AGENT-BAO-CAO/Agent_11-DESIGNER_bao-cao-so-01.md",
      prompt: `Bạn là Agent 11 (Designer) thuộc 1Company V2.7.0 (chuẩn 14/14 hard gates G01..G14). BẮT BUỘC đọc .agents/skills/design-mode/SKILL.md, Docs/Design/DESIGN_SYSTEM.md, Docs/Contracts/CMS_MINIMUM_STANDARD.md, Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md và nạp trực tiếp các skill thiết kế đã cài tại ${DESIGN_PLUGINS_ROOT} (hallmark, interface-design, impeccable v4.13.1, ui-ux-pro-max, 1studio-design-and-icons). Thiết kế Light-First/Domain-Native đạt Ma trận Micro-Craft $10M+/mo (hairline 2px, audio scrubber 3px/4px + 12px circular thumb, .tag-chip display:inline-flex chống lệch hashtag, công tắc trượt role="switch" với [aria-checked="true"] + translateX, cover 3:4 Banana AI, Mobile 390px zero right-edge clipping, CMS sidebar căn trái 0 icon rác & Chapter Studio toàn chiều rộng >=380px, 1 bộ Icon đồng bộ lưới/nét). Chạy hallmark sloplint --render đạt 0 FAIL. Xuất prototype vào design/prototypes/ và báo cáo AGENT-BAO-CAO/Agent_11-DESIGNER_bao-cao-so-01.md.`,
    },
    {
      station: 3,
      roleId: STATION_ROLE_IDS[3],
      name: `${projectId}-s3-backend-cms10`,
      agent: "Agent-2 & 5 (Backend, SEO, Analytics, HLS/R2 & Full-Workspace CMS)",
      reportFile: "AGENT-BAO-CAO/Agent_2-BACKEND_CMS_bao-cao-so-01.md",
      prompt: `Bạn là Agent 2 & 5 (Backend/Payment/CMS/DevOps) thuộc 1Company V2.7.0 (chuẩn 14/14 hard gates G01..G14). Đọc Docs/Contracts/CMS_MINIMUM_STANDARD.md, Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md, .agents/skills/production-cms-standard/SKILL.md và global skill engineering-security-studio-1studio + fastapi-2026-1studio. Dựng Backend TypeScript strict (dò cổng trống kép 0.0.0.0 và 127.0.0.1, JWT+RBAC+AuditLog, HMAC VIP, IAP/Webhook idempotency, O(1) Maps + Delta Persistence < 8ms) đáp ứng đủ 10/10 phân hệ CMS M01..M10; BẮT BUỘC hoàn thiện Gate G11 (5 chiều analytics: funnel, genreBreakdown, platformBreakdown, retention, audioAnalytics), Gate G12 (Backend/src/hls.ts #EXTM3U/#EXT-X-ENDLIST, Backend/src/r2.ts AWS4-HMAC-SHA256 + Local R2 Mirror fallback, application/vnd.apple.mpegurl, Accept-Ranges HTTP 206, /api/v1/admin/r2/, /api/v1/admin/audio/transcode-hls, /api/v1/audio/stream/), Gate G13 (Backend/src/store.ts/types.ts story slug với storyBySlug/getStoryByIdOrSlug; Backend/src/routes.ts phục vụ /novel/, /sitemap.xml, /robots.txt, application/ld+json, rel="canonical") và Gate G14 (/api/v1/admin/story-types CRUD, /api/v1/admin/tags CRUD, lưu bền vững audioUrl & hlsUrl cho chương). Xuất báo cáo AGENT-BAO-CAO/Agent_2-BACKEND_CMS_bao-cao-so-01.md.`,
    },
    {
      station: 4,
      roleId: STATION_ROLE_IDS[4],
      name: `${projectId}-s4-frontend-mobile`,
      agent: "Agent-3 (Frontend Web, Clean CMS Studio, Audio Player & Android Compose)",
      reportFile: "AGENT-BAO-CAO/Agent_3-FRONTEND_MOBILE_bao-cao-so-01.md",
      prompt: `Bạn là Agent 3 (Frontend, Mobile & Game) thuộc 1Company V2.7.0 (chuẩn 14/14 hard gates G01..G14). Đọc Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md và global skill design-product-studio-1studio. Implement Web App, Admin CMS Full-Workspace (Light-First, CẤM transition: all ở cả styles.css và cms.css), HTML5 Games và Android Kotlin+Compose bám sát thiết kế Agent 11. BẮT BUỘC đạt Gate G11 (CMS .nav-item căn trái flex-start/left, CẤM space-between & data-ico=, đủ 5 chiều analytics), Gate G12 (r2StoragePanel, HLS transcode UI, 6 nút audio transport + audioSeekRange/audioBufferBar/audioLoadStatus + parser .m3u8), Gate G13 (chi tiết truyện nội tuyến view-story-detail, history.pushState với /novel/, CẤM popup modal cho chi tiết truyện, .tag-chip { display: inline-flex } trong styles.css) và Gate G14 (CMS có #chapterStudioCard toàn chiều rộng min-height>=380px, #chAudioUrlInput + #chAudioPreviewPlayer, #taxonomySubTabs quản lý Categories + Story Types + Tags, .cms-switch chuẩn role="switch" và cả styles.css & cms.css định nghĩa [aria-checked="true"] + translateX). Khóa AdMob Test 3940256099942544; async MobileAds + null-safe Gson DTOs + material-icons-extended. Xuất báo cáo AGENT-BAO-CAO/Agent_3-FRONTEND_MOBILE_bao-cao-so-01.md.`,
    },
    {
      station: 5,
      roleId: STATION_ROLE_IDS[5],
      name: `${projectId}-s5-qa-playwright-device`,
      agent: "Agent-6 & 7 (QA Tester & Fixer)",
      reportFile: "AGENT-BAO-CAO/Agent_6-TESTER_bao-cao-so-01.md",
      prompt: `Bạn là Agent 6 & 7 (QA Verifier & TDD Fixer) thuộc 1Company V2.7.0 (chuẩn 14/14 hard gates G01..G14 + Superpowers TDD/3-Fix Breaker). Đọc Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md (Mục 7). Mở Chrome DevTools MCP + viết và chạy Playwright Chromium E2E kiểm chứng CHẠY THẬT — BẤM THẬT: 0 console error, 0 ảnh vỡ, 0 SVG placeholder, 0 NaN/undefined, 0 overflow Desktop 1440px & Mobile 390px (đo rect.right <= 390 cho mọi control header); Gate G11 (đo bounding-box .sidebar-nav .nav-item: labelRect.left - itemRect.left <= 24px, 0 data-ico=, 5 chiều analytics); Gate G12 (HTTP 200 application/vnd.apple.mpegurl, HTTP 206 Accept-Ranges, R2 config/test/sync, HLS transcode, bấm thật 6 nút Audio Player); Gate G13 (bấm card mở inline #view-story-detail tại /novel/<slug>, F5 reload giữ nguyên trang, HTTP 200 /sitemap.xml & /robots.txt, JSON-LD & canonical, kiểm tra .tag-chip display:inline-flex 0 lệch chữ); Gate G14 (test CRUD thật Categories + Story Types + Tags trên #taxonomySubTabs, mở #chapterStudioCard đo khung soạn rộng rãi + test #chAudioUrlInput/#chAudioPreviewPlayer, bấm thật .cms-switch đảo aria-checked & translateX). Build & chạy lạnh APK trên thiết bị/AVD (chụp ảnh bằng adb pull, CẤM PowerShell >) và MỞ XEM TRỰC TIẾP toàn bộ ảnh chụp PNG. Xuất báo cáo AGENT-BAO-CAO/Agent_6-TESTER_bao-cao-so-01.md.`,
    },
    {
      station: 6,
      roleId: STATION_ROLE_IDS[6],
      name: `${projectId}-s6-agent13-audit`,
      agent: "Agent-9 & 13 (Security, Legal & Adversary Auditor)",
      reportFile: "PHAN-BIEN/SO-CAI-DOI-KHANG/LEDGER_DOI_KHANG.json",
      prompt: `Bạn là Agent 9 & 13 (Security, Legal & Adversary Auditor) thuộc 1Company V2.7.0. Thực thi .agents/skills/adversary-qa-gate/SKILL.md, engineering-security-studio-1studio và Docs/Knowledge/DISTILLED_ENGINEERING_PLAYBOOK_V2.7.md: chạy node scripts/1company-orchestrate.mjs audit-gates . và kiểm định nghiêm ngặt đủ 14/14 hard gates (G01..G14), kiểm toán an ninh (ship-safe --no-ai / OWASP Agentic 2026 / RLS / 0 secret leak) & kiểm toán bản quyền thương mại (0 AGPL/FSL/NC/EU-ban). KHÔNG duyệt chỉ bằng regex tĩnh — bắt buộc xác minh báo cáo Playwright Runtime Geometry + Real Clicks và MỞ XEM TRỰC TIẾP ảnh PNG thật Desktop/Mobile/CMS/Studio/Android. Chỉ duyệt VERIFIED_AND_ACCEPTED khi đạt 14/14 PASS + visual inspection PASS.`,
    },
  ];

  const watchdogPort = rolesCfg.watchdog?.port || 4789;
  return baseStations.map((s) => {
    const resolved = resolveRoleExecution(rolesCfg, s.roleId, journalMod);
    const journalNote = ` [7-Role Router: role=${resolved.roleId} | model=${resolved.activeModel} | thinking=${resolved.thinking} | skills=${resolved.skills.join(",") || "default"} | Ghi checkpoint Doing/Done qua Watchdog http://127.0.0.1:${watchdogPort}/api/v1/journal/step-done sau mỗi bước hoàn tất.]`;
    return {
      ...s,
      roleTitle: resolved.title,
      primaryModel: resolved.primaryModel,
      fallbackModel: resolved.fallbackModel,
      activeModel: resolved.activeModel,
      failoverActive: resolved.failoverActive,
      thinking: resolved.thinking,
      skills: resolved.skills,
      prompt: `${s.prompt}${journalNote}`,
    };
  });
}

async function spawnPipeline(projectId, brief, execute, recordJournal) {
  if (!projectId || !brief) {
    console.error('Usage: node scripts/1company-orchestrate.mjs spawn-pipeline <projectId> "<brief>" [--execute] [--record-journal]');
    process.exit(1);
  }
  const rolesCfg = loadStreamlinedRolesConfig();
  const journalMod = await loadJournalModule();
  const plan = buildSixStationPlan(projectId, brief, rolesCfg, journalMod);

  let journalTask = null;
  if ((execute || recordJournal) && journalMod?.startOrUpdateTask) {
    journalTask = journalMod.startOrUpdateTask({
      taskId: `PIPELINE-${projectId}`,
      projectId,
      title: `6-Station Pipeline: ${brief.slice(0, 120)}`,
      roleId: plan[0].roleId,
      modelId: plan[0].activeModel,
      currentStep: `Station 1 (${plan[0].roleId}): ${plan[0].name}`,
      pendingSteps: plan.slice(1).map((s) => `Station ${s.station} (${s.roleId}): ${s.name}`),
      invariants: [
        "1Company V2.7.0: 14/14 Hard Gates + Anti Single-Agent Collapse",
        "Zero secrets in logs, zero AGPL/FSL/NC commercial license violations",
        "Playwright Real-Click + DOM Geometry + Visual PNG verification required",
      ],
      workspaceDir: FACTORY_ROOT,
    });
  }

  if (!execute) {
    console.log(
      JSON.stringify(
        {
          mode: "DRY_RUN_PLAN",
          standard: "1Company V2.7.0 + 7-Role Dynamic Model Router",
          projectId,
          journalTaskId: journalTask?.taskId || null,
          stations: plan.map((s) => ({
            station: s.station,
            roleId: s.roleId,
            roleTitle: s.roleTitle,
            activeModel: s.activeModel,
            fallbackModel: s.fallbackModel,
            failoverActive: s.failoverActive,
            thinking: s.thinking,
            name: s.name,
            agent: s.agent,
            reportFile: s.reportFile,
            command: `ao spawn --project ${projectId} --name "${s.name}" --effort ${s.thinking} --prompt "${s.prompt.replace(/"/g, '\\"')}"`,
          })),
        },
        null,
        2
      )
    );
    return;
  }

  // Execute Station 1 first via ao spawn (sequential gate so Station 2 reads Station 1's Benchmark!)
  const s1 = plan[0];
  const out = execFileSync(
    "ao",
    ["spawn", "--project", projectId, "--name", s1.name, "--effort", s1.thinking || "high", "--prompt", s1.prompt],
    { encoding: "utf8" }
  );
  console.log(
    JSON.stringify(
      {
        mode: "EXECUTED_STATION_1",
        standard: "1Company V2.7.0 + 7-Role Dynamic Model Router",
        station: s1.name,
        roleId: s1.roleId,
        activeModel: s1.activeModel,
        thinking: s1.thinking,
        journalTaskId: journalTask?.taskId || null,
        output: out.trim(),
      },
      null,
      2
    )
  );
}

async function printRolesStatus() {
  const rolesCfg = loadStreamlinedRolesConfig();
  const journalMod = await loadJournalModule();
  const host = rolesCfg.watchdog?.bindHost || "127.0.0.1";
  const port = rolesCfg.watchdog?.port || 4789;
  let daemonHealth = { reachable: false, url: `http://${host}:${port}` };
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`http://${host}:${port}/api/v1/health`, { signal: controller.signal });
    clearTimeout(t);
    if (res.ok) daemonHealth = { reachable: true, url: `http://${host}:${port}`, ...(await res.json()) };
  } catch { /* offline */ }

  const roles = (rolesCfg.roles || []).map((r) => {
    const resolved = resolveRoleExecution(rolesCfg, r.id, journalMod);
    return {
      station: r.station,
      roleId: r.id,
      title: r.title,
      activeModel: resolved.activeModel,
      primaryModel: resolved.primaryModel,
      fallbackModel: resolved.fallbackModel,
      failoverActive: resolved.failoverActive,
      thinking: resolved.thinking,
      skillsCount: resolved.skills.length,
    };
  });
  console.log(
    JSON.stringify(
      {
        schemaVersion: rolesCfg.schemaVersion,
        configPath: ROLES_CONFIG_PATH,
        watchdogDaemon: daemonHealth,
        weakSummarizer: rolesCfg.weakSummarizer || null,
        rolesCount: roles.length,
        roles,
      },
      null,
      2
    )
  );
}

function readIfExists(p) {
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
}

function auditFourteenGates(targetDir) {
  const root = path.resolve(targetDir || ".");
  const gates = [];
  const addGate = (id, name, pass, detail) => gates.push({ id, name, status: pass ? "PASS" : "FAIL", detail });

  // Shared source reads
  const webHtml = readIfExists(path.join(root, "apps/web/index.html"));
  const webCss = readIfExists(path.join(root, "apps/web/styles.css"));
  const webJs = readIfExists(path.join(root, "apps/web/app.js"));
  const cmsHtml = readIfExists(path.join(root, "apps/web/cms.html"));
  const cmsCss = readIfExists(path.join(root, "apps/web/cms.css"));
  const cmsJs = readIfExists(path.join(root, "apps/web/cms.js"));
  const routesTs = readIfExists(path.join(root, "Backend/src/routes.ts"));
  const storeTs = readIfExists(path.join(root, "Backend/src/store.ts"));
  const typesTs = readIfExists(path.join(root, "Backend/src/types.ts"));

  // Gate 1: Multi-Agent Execution Proof (AGENT-BAO-CAO/)
  const expectedReports = [
    "AGENT-BAO-CAO/Agent_1-ARCHITECT_bao-cao-so-01.md",
    "AGENT-BAO-CAO/Agent_11-DESIGNER_bao-cao-so-01.md",
    "AGENT-BAO-CAO/Agent_2-BACKEND_CMS_bao-cao-so-01.md",
    "AGENT-BAO-CAO/Agent_3-FRONTEND_MOBILE_bao-cao-so-01.md",
    "AGENT-BAO-CAO/Agent_6-TESTER_bao-cao-so-01.md",
  ];
  const missingReports = expectedReports.filter((r) => !fs.existsSync(path.join(root, r)));
  addGate(
    "G01",
    "Multi-Agent Execution Proof (Anti Single-Agent Collapse)",
    missingReports.length === 0,
    missingReports.length === 0 ? "All 5 independent station reports present" : `Missing station reports: ${missingReports.join(", ")}`
  );

  // Gate 2: Source Parity & Market Benchmark (>= 3 competitors)
  const benchMd = path.join(root, "Docs/Benchmarks/SO_SANH_THI_TRUONG_VA_NGUON_GOC.md");
  const benchJson = path.join(root, ".ai/benchmarks/benchmark-report.json");
  let benchOk = false;
  let benchDetail = "Missing Docs/Benchmarks/SO_SANH_THI_TRUONG_VA_NGUON_GOC.md or .ai/benchmarks/benchmark-report.json";
  if (fs.existsSync(benchMd) && fs.existsSync(benchJson)) {
    try {
      const b = JSON.parse(fs.readFileSync(benchJson, "utf8"));
      const compCount = Array.isArray(b.competitors) ? b.competitors.length : 0;
      const mustCount = Array.isArray(b.must_match_items) ? b.must_match_items.length : 0;
      const diffCount = Array.isArray(b.differentiators) ? b.differentiators.length : 0;
      const parityOk = typeof b.source_parity_score === "number" ? b.source_parity_score >= 90 : true;
      benchOk = compCount >= 3 && mustCount >= 5 && diffCount >= 3 && parityOk;
      benchDetail = `competitors=${compCount} (min 3), must_match=${mustCount} (min 5), differentiators=${diffCount} (min 3), source_parity=${b.source_parity_score ?? "N/A"}%`;
    } catch (e) {
      benchDetail = `Invalid benchmark JSON: ${e.message}`;
    }
  }
  addGate("G02", "Source Parity & Market Competitor Benchmark", benchOk, benchDetail);

  // Gate 3: Anti-AI-Slop Design Gate (Light-First default, no emoji-as-icon in nav/controls, Design tokens, no transition: all in styles.css & cms.css)
  const designIssues = [];
  if (webHtml && /<html[^>]*data-theme=["']dark["']/i.test(webHtml)) {
    designIssues.push("apps/web/index.html defaults to dark theme instead of Light-First editorial");
  }
  if (webHtml && /(&#128269;|&#128276;|🔍|🔔|🔒)/.test(webHtml)) {
    designIssues.push("apps/web/index.html uses emoji glyphs instead of crisp SVG vector icons");
  }
  if (webCss && /transition\s*:\s*all\b/i.test(webCss)) {
    designIssues.push("apps/web/styles.css uses forbidden 'transition: all'");
  }
  if (cmsCss && /transition\s*:\s*all\b/i.test(cmsCss)) {
    designIssues.push("apps/web/cms.css uses forbidden 'transition: all'");
  }
  if (!fs.existsSync(path.join(root, "Docs/Design/DESIGN_SYSTEM.md"))) {
    designIssues.push("Missing Docs/Design/DESIGN_SYSTEM.md");
  }
  addGate(
    "G03",
    "Anti-AI-Slop & Light-First Design Craft Gate",
    designIssues.length === 0,
    designIssues.length === 0 ? "Light-first editorial tokens, crisp SVG icons, zero AI-slop / transition:all flags" : designIssues.join(" | ")
  );

  // Gate 4: 10-Module Production CMS Contract Gate
  const cmsCombined = `${cmsHtml}\n${cmsJs}\n${routesTs}`;
  const cmsModuleChecks = [
    ["M01_Auth_RBAC_Audit", /audit[-_]?log/i.test(cmsCombined) && /admin\/(auth|login)/i.test(cmsCombined)],
    ["M02_OLAP_Export", /export/i.test(cmsCombined) && /olap/i.test(cmsCombined)],
    ["M03_Catalog_Edit_Bulk", /PUT.*admin\/stories|PATCH.*admin\/stories/i.test(cmsCombined) && /bulk/i.test(cmsCombined)],
    ["M04_Chapter_Editor", /PUT.*admin\/chapters|PATCH.*admin\/chapters|DELETE.*admin\/chapters/i.test(cmsCombined)],
    ["M05_Categories_CRUD", /PUT.*admin\/categories|DELETE.*admin\/categories/i.test(cmsCombined)],
    ["M06_Home_Layout_Banners", /admin\/(banners|layout|featured)/i.test(cmsCombined)],
    ["M07_User_CRM_Coin_VIP", /admin\/users\/.*(coins|wallet|vip|ban)/i.test(cmsCombined)],
    ["M08_IAP_Pricing_CRUD", /admin\/(iap|products|pricing)/i.test(cmsCombined)],
    ["M09_Moderation_Center", /admin\/(moderation|reports|comments|feedback)/i.test(cmsCombined)],
    ["M10_Media_Library_Config", /admin\/(media|config|settings|ads)/i.test(cmsCombined) && /purge-orphans/i.test(cmsCombined)],
  ];
  const missingCmsModules = cmsModuleChecks.filter(([, ok]) => !ok).map(([name]) => name);
  addGate(
    "G04",
    "10-Module Production CMS Contract Gate",
    missingCmsModules.length === 0,
    missingCmsModules.length === 0 ? "All 10/10 CMS modules implemented in Backend & UI" : `Missing CMS modules (${10 - missingCmsModules.length}/10): ${missingCmsModules.join(", ")}`
  );

  // Gate 5: Real Visual & Banana AI Media + Playwright E2E Gate
  const hasPlaywright = fs.existsSync(path.join(root, "scripts/e2e-playwright.mjs"));
  const coversDir = path.join(root, "Backend/assets/covers");
  const coverCount = fs.existsSync(coversDir) ? fs.readdirSync(coversDir).filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f)).length : 0;
  const seedTs = readIfExists(path.join(root, "Backend/src/seed.ts"));
  const hasSvgCoverSeed = /\/cdn\/covers\/[^"']+\.svg/i.test(seedTs);
  addGate(
    "G05",
    "Playwright E2E & Real Banana AI Artwork Gate",
    hasPlaywright && coverCount >= 12 && !hasSvgCoverSeed,
    `e2eScript=${hasPlaywright}, rasterCovers=${coverCount} (min 12), svgPlaceholderInSeed=${hasSvgCoverSeed}`
  );

  // Gate 6: Backend Build & Windows 0.0.0.0 Port Probe
  const configTs = readIfExists(path.join(root, "Backend/src/config.ts"));
  const hasDist = fs.existsSync(path.join(root, "Backend/dist/server.js"));
  const dualBindProbe = /0\.0\.0\.0/.test(configTs) && /127\.0\.0\.1/.test(configTs);
  addGate("G06", "Backend Build & Collision-Free Port Scanner", hasDist && dualBindProbe, `distServer=${hasDist}, dualBindProbe=${dualBindProbe}`);

  // Gate 7: Android APK & ANR/Null-Safe Runtime Guard
  const apkPath = path.join(root, "apps/android/app/build/outputs/apk/debug/app-debug.apk");
  const apkSize = fs.existsSync(apkPath) ? fs.statSync(apkPath).size : 0;
  const mainAct = readIfExists(path.join(root, "apps/android/app/src/main/java/com/nextai/solution/novel/MainActivity.kt"));
  const asyncAds = /Dispatchers\.IO/.test(mainAct);
  addGate("G07", "Android APK Artifact & Startup ANR Prevention", apkSize > 1_000_000 && asyncAds, `apkBytes=${apkSize}, asyncMobileAds=${asyncAds}`);

  // Gate 8: Brand Sanitization & Official AdMob Test Key Lock
  const admobRegex = new RegExp("ca-app-" + "pub-(\\d{16})([/~]\\d+)", "g");
  const forbiddenBrands = [["Bed", "Reads"].join(""), ["com.greatest", ".novel"].join(""), ["com.ai", ".novel"].join(""), ["sant", "ngo"].join("")];
  const leaks = [];
  const badAds = [];
  const scanRoots = ["Backend/src", "apps/web", "apps/android/app/src", "SOURCE/games"];
  const exts = new Set([".ts", ".js", ".mjs", ".html", ".css", ".kt", ".xml", ".json"]);
  function walk(d) {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (exts.has(path.extname(e.name).toLowerCase())) {
        const txt = fs.readFileSync(f, "utf8");
        const rel = path.relative(root, f);
        for (const b of forbiddenBrands) if (txt.toLowerCase().includes(b.toLowerCase())) leaks.push(`${rel}:${b}`);
        admobRegex.lastIndex = 0;
        let m;
        while ((m = admobRegex.exec(txt)) !== null) if (m[1] !== "3940256099942544") badAds.push(`${rel}:${m[0]}`);
      }
    }
  }
  scanRoots.forEach((r) => walk(path.join(root, r)));
  addGate("G08", "NextAI Brand Cleanliness & AdMob Test Key Lock", leaks.length === 0 && badAds.length === 0, `brandLeaks=${leaks.length}, liveAdMobIds=${badAds.length}`);

  // Gate 9: Zero-Stub Production Code Check
  const stubMatches = (routesTs.match(/\b(TODO|FIXME|PLACEHOLDER_RESPONSE)\b/g) || []).length;
  addGate("G09", "Zero-Stub Production Backend Check", stubMatches === 0, `stubTokensInRoutes=${stubMatches}`);

  // Gate 10: Governance & Memory Ledgers
  const ledgerFiles = ["PROJECT_ERROR.md", "UPDATETODOS.md", "PHAN-BIEN/SO-CAI-DOI-KHANG/LEDGER_DOI_KHANG.json"];
  const missingLedgers = ledgerFiles.filter((f) => !fs.existsSync(path.join(root, f)));
  addGate("G10", "Governance & Adversary Ledgers Present", missingLedgers.length === 0, missingLedgers.length === 0 ? "All ledgers present" : `Missing: ${missingLedgers.join(", ")}`);

  // Gate 11: CMS Left-Aligned Clean UI, Zero Icon Clutter & Deep Multi-Dimensional Analytics Gate
  const g11Issues = [];
  if (!cmsCss) g11Issues.push("Missing apps/web/cms.css");
  if (!cmsHtml) g11Issues.push("Missing apps/web/cms.html");
  if (!cmsJs) g11Issues.push("Missing apps/web/cms.js");
  if (!routesTs) g11Issues.push("Missing Backend/src/routes.ts");

  if (cmsCss) {
    const cleanCmsCss = cmsCss.replace(/\/\*[\s\S]*?\*\//g, "");
    const navItemBodies = [];
    const ruleRegex = /([^{}]+)\{([^{}]*)\}/g;
    let rm;
    while ((rm = ruleRegex.exec(cleanCmsCss)) !== null) {
      const selectors = rm[1].split(",").map((s) => s.trim());
      if (selectors.some((sel) => /\.nav-item(?:[:.][a-zA-Z0-9_-]+|\[[^\]]*\])*$/.test(sel))) {
        navItemBodies.push(rm[2]);
      }
    }
    if (navItemBodies.length === 0) {
      g11Issues.push("apps/web/cms.css missing .nav-item selector block");
    } else {
      const combinedNavCss = navItemBodies.join("\n");
      if (/justify-content\s*:\s*space-between/i.test(combinedNavCss)) {
        g11Issues.push("apps/web/cms.css .nav-item uses forbidden 'justify-content: space-between' (pushes CMS sidebar labels to right edge)");
      }
      if (!/justify-content\s*:\s*flex-start/i.test(combinedNavCss) && !/text-align\s*:\s*left/i.test(combinedNavCss)) {
        g11Issues.push("apps/web/cms.css .nav-item lacks left-alignment ('justify-content: flex-start' or 'text-align: left')");
      }
    }
  }

  if (cmsHtml) {
    const sidebarNavMatch = cmsHtml.match(/<nav\b[^>]*class=["'][^"']*\bsidebar-nav\b[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i);
    if (!sidebarNavMatch) {
      g11Issues.push('apps/web/cms.html missing <nav class="sidebar-nav">...</nav>');
    } else if (/data-ico\s*=/i.test(sidebarNavMatch[1])) {
      g11Issues.push("apps/web/cms.html .sidebar-nav contains decorative icon clutter ('data-ico=')");
    }
  }

  const backendAnalyticsCombined = `${routesTs}\n${storeTs}`;
  const requiredAnalyticsKeys = ["funnel", "genreBreakdown", "platformBreakdown", "retention", "audioAnalytics"];
  if (routesTs || storeTs) {
    const missingBackendAnalytics = requiredAnalyticsKeys.filter((k) => !new RegExp(`\\b${k}\\b`).test(backendAnalyticsCombined));
    if (missingBackendAnalytics.length > 0) {
      g11Issues.push(`Backend (routes.ts/store.ts) missing deep analytics dimensions: ${missingBackendAnalytics.join(", ")}`);
    }
  }
  const cmsDashboardUi = `${cmsHtml}\n${cmsJs}`;
  if (cmsHtml || cmsJs) {
    const missingUiAnalytics = requiredAnalyticsKeys.filter((k) => !new RegExp(`\\b${k}\\b`).test(cmsDashboardUi));
    if (missingUiAnalytics.length > 0) {
      g11Issues.push(`CMS Dashboard (cms.html/cms.js) missing deep analytics bindings: ${missingUiAnalytics.join(", ")}`);
    }
  }

  addGate(
    "G11",
    "CMS Left-Aligned Clean UI, Zero Icon Clutter & Deep Multi-Dimensional Analytics Gate",
    g11Issues.length === 0,
    g11Issues.length === 0
      ? "CMS .nav-item strictly left-aligned, 0 sidebar icon clutter, all 5 deep multi-dimensional analytics dimensions verified"
      : g11Issues.join(" | ")
  );

  // Gate 12: Production Media Streaming (HLS .m3u8), Cloudflare R2 Delivery & Full Audio Player UX Gate
  const hlsTsPath = path.join(root, "Backend/src/hls.ts");
  const r2TsPath = path.join(root, "Backend/src/r2.ts");
  const hlsTs = readIfExists(hlsTsPath);
  const r2Ts = readIfExists(r2TsPath);
  const g12Issues = [];

  if (!fs.existsSync(hlsTsPath)) {
    g12Issues.push("Missing Backend/src/hls.ts");
  } else if (!hlsTs.includes("#EXTM3U") || !hlsTs.includes("#EXT-X-ENDLIST")) {
    g12Issues.push("Backend/src/hls.ts missing required HLS playlist tags (#EXTM3U and #EXT-X-ENDLIST)");
  }

  if (!fs.existsSync(r2TsPath)) {
    g12Issues.push("Missing Backend/src/r2.ts");
  } else {
    if (!r2Ts.includes("AWS4-HMAC-SHA256")) {
      g12Issues.push("Backend/src/r2.ts missing Cloudflare R2 AWS Signature V4 (AWS4-HMAC-SHA256)");
    }
    if (!(/mirror/i.test(r2Ts) && /(local|fallback)/i.test(r2Ts))) {
      g12Issues.push("Backend/src/r2.ts missing Local R2 Mirror fallback");
    }
  }

  if (!routesTs) {
    g12Issues.push("Missing Backend/src/routes.ts for HLS/R2 streaming endpoints");
  } else {
    if (!routesTs.includes("application/vnd.apple.mpegurl")) {
      g12Issues.push("Backend/src/routes.ts missing HLS MIME type 'application/vnd.apple.mpegurl'");
    }
    if (!/accept-ranges/i.test(routesTs) || !/\b206\b/.test(routesTs)) {
      g12Issues.push("Backend/src/routes.ts missing HTTP Byte-Range support ('Accept-Ranges' and 206)");
    }
    for (const ep of ["/api/v1/admin/r2/", "/api/v1/admin/audio/transcode-hls", "/api/v1/audio/stream/"]) {
      if (!routesTs.includes(ep)) {
        g12Issues.push(`Backend/src/routes.ts missing required endpoint '${ep}'`);
      }
    }
  }

  const webPlayerCombined = `${webHtml}\n${webJs}`;
  const requiredTransportIds = [
    "audioPlayPauseBtn",
    "audioRewBtn",
    "audioFwdBtn",
    "audioPrevBtn",
    "audioNextBtn",
    "audioMuteBtn",
  ];
  const requiredProgressIds = ["audioSeekRange", "audioBufferBar", "audioLoadStatus"];
  if (!webHtml || !webJs) {
    g12Issues.push("Missing apps/web/index.html or apps/web/app.js for Audio Player UX");
  } else {
    const missingTransport = requiredTransportIds.filter((id) => !webPlayerCombined.includes(id) || !webJs.includes(id));
    if (missingTransport.length > 0) {
      g12Issues.push(`Web Audio Player missing wired media transport controls: ${missingTransport.join(", ")}`);
    }
    const missingProgress = requiredProgressIds.filter((id) => !webPlayerCombined.includes(id) || !webJs.includes(id));
    if (missingProgress.length > 0) {
      g12Issues.push(`Web Audio Player missing wired seek/buffering progress controls: ${missingProgress.join(", ")}`);
    }
    if (!/#EXTINF|master\.m3u8/i.test(webJs)) {
      g12Issues.push("apps/web/app.js missing HLS .m3u8 parsing (#EXTINF or master.m3u8)");
    }
  }

  const cmsMediaCombined = `${cmsHtml}\n${cmsJs}`;
  if (!cmsHtml || !cmsJs) {
    g12Issues.push("Missing apps/web/cms.html or apps/web/cms.js for CMS R2/HLS UI");
  } else {
    if (!cmsMediaCombined.includes("r2StoragePanel") || !/admin\/r2/i.test(cmsJs)) {
      g12Issues.push("CMS UI missing Cloudflare R2 storage config/test/sync UI ('r2StoragePanel' + admin/r2 API)");
    }
    if (!/transcode-hls/i.test(cmsJs) || !/(m3u8|hls)/i.test(cmsMediaCombined)) {
      g12Issues.push("CMS UI missing HLS .m3u8 audio upload/transcode UI ('transcode-hls' + HLS/.m3u8 controls)");
    }
  }

  addGate(
    "G12",
    "Production Media Streaming (HLS .m3u8), Cloudflare R2 Delivery & Full Audio Player UX Gate",
    g12Issues.length === 0,
    g12Issues.length === 0
      ? "HLS .m3u8 + HTTP 206 streaming, Cloudflare R2 AWS4-HMAC-SHA256 + Local Mirror, full Audio Player UX & CMS R2/HLS UI verified"
      : g12Issues.join(" | ")
  );

  // Gate 13: Inline SEO Slug Routing, Zero-Popup Detail, Hashtag Containment & Full SEO Gate
  const g13Issues = [];
  if (!routesTs) {
    g13Issues.push("Missing Backend/src/routes.ts for SEO routes");
  } else {
    for (const token of ["/novel/", "/sitemap.xml", "/robots.txt", "application/ld+json"]) {
      if (!routesTs.includes(token)) {
        g13Issues.push(`Backend/src/routes.ts missing SEO requirement '${token}'`);
      }
    }
    if (!/rel=["']canonical["']/i.test(routesTs)) {
      g13Issues.push('Backend/src/routes.ts missing canonical link injection (rel="canonical")');
    }
  }

  const storeAndTypes = `${storeTs}\n${typesTs}`;
  if (!storeTs && !typesTs) {
    g13Issues.push("Missing Backend/src/store.ts and Backend/src/types.ts for story slug model");
  } else {
    if (!/\bslug\b/.test(storeAndTypes)) {
      g13Issues.push("Backend/src/store.ts or types.ts missing story 'slug' property");
    }
    if (!/(storyBySlug|getStoryByIdOrSlug)/i.test(storeAndTypes)) {
      g13Issues.push("Backend/src/store.ts or types.ts missing slug lookup ('storyBySlug' or 'getStoryByIdOrSlug')");
    }
  }

  if (!webHtml || !webJs) {
    g13Issues.push("Missing apps/web/index.html or apps/web/app.js for inline SEO slug view");
  } else {
    if (!webHtml.includes("view-story-detail") || !webJs.includes("view-story-detail")) {
      g13Issues.push("apps/web/index.html & app.js missing inline story detail view ('view-story-detail', zero popup modal)");
    }
    if (!/history\.pushState/.test(webJs) || !webJs.includes("/novel/")) {
      g13Issues.push("apps/web/app.js missing client-side SEO slug routing (history.pushState with '/novel/')");
    }
  }

  if (!webCss) {
    g13Issues.push("Missing apps/web/styles.css for .tag-chip containment check");
  } else {
    const cleanWebCss = webCss.replace(/\/\*[\s\S]*?\*\//g, "");
    const tagChipBodies = [];
    const ruleRegex = /([^{}]+)\{([^{}]*)\}/g;
    let tm;
    while ((tm = ruleRegex.exec(cleanWebCss)) !== null) {
      const selectors = tm[1].split(",").map((s) => s.trim());
      if (selectors.some((sel) => /\.tag-chip(?:[:.][a-zA-Z0-9_-]+|\[[^\]]*\])*$/.test(sel))) {
        tagChipBodies.push(tm[2]);
      }
    }
    if (tagChipBodies.length === 0) {
      g13Issues.push("apps/web/styles.css missing .tag-chip selector block");
    } else if (!/display\s*:\s*inline-flex/i.test(tagChipBodies.join("\n"))) {
      g13Issues.push("apps/web/styles.css .tag-chip must set 'display: inline-flex' to prevent inline hashtag overflow outside pills");
    }
  }

  addGate(
    "G13",
    "Inline SEO Slug Routing, Zero-Popup Detail, Hashtag Containment & Full SEO Gate",
    g13Issues.length === 0,
    g13Issues.length === 0
      ? "Inline /novel/:slug routing, server JSON-LD/canonical/sitemap/robots, slug lookup, view-story-detail & .tag-chip inline-flex verified"
      : g13Issues.join(" | ")
  );

  // Gate 14: Full CMS CRUD (Categories + Story Types + Tags + Spacious Inline Chapter & Audio Studio) & Real Sliding Toggle Switch Gate
  const g14Issues = [];
  if (!routesTs) {
    g14Issues.push("Missing Backend/src/routes.ts for Full CMS Taxonomy & Chapter Audio persistence");
  } else {
    if (!routesTs.includes("/api/v1/admin/story-types")) {
      g14Issues.push("Backend/src/routes.ts missing '/api/v1/admin/story-types' CRUD endpoints");
    }
    if (!routesTs.includes("/api/v1/admin/tags")) {
      g14Issues.push("Backend/src/routes.ts missing '/api/v1/admin/tags' CRUD endpoints");
    }
    const backendChapterAudio = `${routesTs}\n${storeTs}`;
    if (!/\baudioUrl\b/.test(backendChapterAudio) || !/\bhlsUrl\b/.test(backendChapterAudio)) {
      g14Issues.push("Backend (routes.ts/store.ts) missing chapter 'audioUrl' and 'hlsUrl' persistence");
    }
  }

  if (!cmsHtml || !cmsJs) {
    g14Issues.push("Missing apps/web/cms.html or apps/web/cms.js for Full CMS Studio & Switches");
  } else {
    for (const reqId of ["chapterStudioCard", "chAudioUrlInput", "chAudioPreviewPlayer", "taxonomySubTabs"]) {
      if (!cmsHtml.includes(reqId) || !cmsJs.includes(reqId)) {
        g14Issues.push(`CMS UI (cms.html & cms.js) missing wired element '#${reqId}'`);
      }
    }
    if (!cmsMediaCombined.includes("cms-switch") || !/role=["']switch["']/i.test(cmsMediaCombined)) {
      g14Issues.push('CMS UI missing real sliding toggle switches (.cms-switch with role="switch")');
    }
  }

  for (const [label, cssText] of [
    ["apps/web/styles.css", webCss],
    ["apps/web/cms.css", cmsCss],
  ]) {
    if (!cssText) {
      g14Issues.push(`Missing ${label} for sliding toggle switch CSS`);
    } else {
      const cleanCss = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
      if (!/\[aria-checked=["']?true["']?\]/i.test(cleanCss) || !/translateX\s*\(/i.test(cleanCss)) {
        g14Issues.push(`${label} missing real sliding switch CSS ([aria-checked="true"] + translateX)`);
      }
    }
  }

  addGate(
    "G14",
    "Full CMS CRUD (Categories + Story Types + Tags + Spacious Inline Chapter & Audio Studio) & Real Sliding Toggle Switch Gate",
    g14Issues.length === 0,
    g14Issues.length === 0
      ? "Full Taxonomy CRUD (story-types + tags), spacious #chapterStudioCard + audio preview/persistence & sliding role=\"switch\" toggles verified"
      : g14Issues.join(" | ")
  );

  const passedCount = gates.filter((g) => g.status === "PASS").length;
  const verdict = passedCount === gates.length ? "VERIFIED_AND_ACCEPTED" : "REJECTED_NEEDS_REMEDIATION";
  console.log(JSON.stringify({ standard: "1Company V2.7.0", targetDir: root, verdict, score: `${passedCount}/${gates.length}`, gates }, null, 2));
  process.exit(passedCount === gates.length ? 0 : 1);
}

const [, , cmd, ...args] = process.argv;
if (cmd === "init-project") {
  initProject(args[0], args[1]);
} else if (cmd === "spawn-pipeline") {
  await spawnPipeline(args[0], args[1], args.includes("--execute"), args.includes("--record-journal"));
} else if (cmd === "roles-status") {
  await printRolesStatus();
} else if (cmd === "audit-gates") {
  auditFourteenGates(args[0]);
} else {
  console.log(`1Company V2.7.0 Orchestrator CLI (7-Role Dynamic Model Router + Watchdog Journal)
Commands:
  init-project <targetDir> <projectId>
  spawn-pipeline <projectId> "<brief>" [--execute] [--record-journal]
  roles-status
  audit-gates <targetDir>`);
}
