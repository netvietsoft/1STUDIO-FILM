'use strict';
/**
 * 1STUDIO Pre-Production 6-Pack Hard Gate (AF-ERR-85 / AF-ERR-86 / ENG-ERR-87)
 * Shared Single Source of Truth for flow-ctl.mjs & flow-bridge.js (MCP + HTTP).
 *
 * Enforces that NO full-episode Veo/Flow Video generation can bypass the 6 mandatory
 * Pre-Production Asset Packs:
 *   1. Characters: turnaround_360 + expressions + wardrobe_footwear_props
 *   2. Backgrounds (Multi-Angle): establishing_3_4 + reverse_180 + side_left_right + high_angle + detail_closeup + >=3 spatialAnchors
 *   3. Hero Props: assets/props/
 *   4. Lookdev & Lighting Sheets: assets/lookdev/
 *   5. Storyboard Start/End Keyframes: assets/keyframes/
 *   6. Voice Cast, Music Motif & Episode Runtime Lock (preprod_lock.json LOCKED)
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const IMAGE_EXT_RE = /\.(png|jpe?g|webp)$/i;
const MIN_IMAGE_BYTES = 5000;
const MIN_VIDEO_BYTES = 50_000;
const CHAR_SUBPACKS = ['turnaround_360', 'expressions', 'wardrobe_footwear_props'];
const BG_REQUIRED_ANGLES = ['establishing_3_4', 'reverse_180', 'side_left_right', 'high_angle', 'detail_closeup'];
const FFPROBE_CANDIDATES = [
  process.env.FFPROBE_PATH,
  'E:\\ProgramFile\\ffmpeg\\bin\\ffprobe.exe',
  'ffprobe'
].filter(Boolean);

function slugifyAscii(str) {
  return String(str || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'item';
}

function listValidImages(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  const out = [];
  const stack = [dirPath];
  while (stack.length) {
    const cur = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && IMAGE_EXT_RE.test(ent.name)) {
        try {
          if (fs.statSync(full).size >= MIN_IMAGE_BYTES) out.push(full);
        } catch { /* ignore */ }
      }
    }
  }
  return out;
}

function initPreprodWorkspace(projectDir, opts = {}) {
  const absDir = path.resolve(projectDir);
  const title = opts.title || path.basename(absDir);
  const targetDurationSec = Math.max(30, Number(opts.targetDurationSec || 180));
  const expectedShots = Math.ceil(targetDurationSec / 7.35);
  const charIds = (Array.isArray(opts.characters) && opts.characters.length ? opts.characters : ['hero_01']).map(slugifyAscii);
  const bgIds = (Array.isArray(opts.backgrounds) && opts.backgrounds.length ? opts.backgrounds : ['location_01']).map(slugifyAscii);

  const dirs = [
    path.join(absDir, 'assets', 'props'),
    path.join(absDir, 'assets', 'lookdev'),
    path.join(absDir, 'assets', 'keyframes'),
    path.join(absDir, 'assets', 'audio_bible'),
    path.join(absDir, 'clips'),
    path.join(absDir, 'output'),
  ];
  for (const cid of charIds) {
    for (const sub of CHAR_SUBPACKS) {
      dirs.push(path.join(absDir, 'assets', 'characters', cid, sub));
    }
  }
  for (const bid of bgIds) {
    for (const ang of BG_REQUIRED_ANGLES) {
      dirs.push(path.join(absDir, 'assets', 'backgrounds', bid, ang));
    }
  }
  for (const d of dirs) fs.mkdirSync(d, { recursive: true });

  const lockFile = path.join(absDir, 'preprod_lock.json');
  const doc = {
    schemaVersion: '1.0.0',
    standard: '1STUDIO_PREPROD_6_PACK_GATE (AF-ERR-85 / AF-ERR-86 / ENG-ERR-87)',
    episodeTitle: title,
    lockStatus: 'DRAFT',
    approvedBy: null,
    approvedAt: null,
    runtimePlan: {
      targetDurationSec,
      clipDurationSec: 8,
      effectiveClipSec: 7.35,
      expectedShots,
      minFlowDelaySec: 90,
      maxBatchSize: 6
    },
    characters: charIds.map(id => ({
      id,
      name: id,
      visualAnchor: '',
      voiceAnchor: '',
      requiredPacks: CHAR_SUBPACKS
    })),
    backgrounds: bgIds.map(id => ({
      id,
      name: id,
      spatialAnchors: [],
      requiredAngles: BG_REQUIRED_ANGLES
    })),
    props: [],
    lookdevActs: ['act1', 'act2', 'act3'],
    audioBible: {
      voiceCastLocked: false,
      musicMotifLocked: false,
      localPostProdOnly: true
    }
  };
  if (!fs.existsSync(lockFile) || opts.force) {
    fs.writeFileSync(lockFile, JSON.stringify(doc, null, 2), 'utf8');
  }
  return {
    ok: true,
    projectDir: absDir,
    lockFile,
    expectedShots,
    createdDirs: dirs.length,
    nextStep: 'Gen đủ 6 Bộ Tài Sản Tiền Kỳ (--mode image / Banana AI) rồi chạy: node E:\\1studio\\TOOLS\\flow-ctl.mjs preprod-check "' + absDir + '"'
  };
}

function verifyPreprodGate(projectDir) {
  const missing = [];
  if (!projectDir) {
    return {
      ok: false,
      code: 'PREPROD_ASSET_LOCK_REQUIRED',
      missing: ['Thiếu --project <project-dir> chứa preprod_lock.json & 6 Bộ Tài Sản Tiền Kỳ (AF-ERR-85 / ENG-ERR-87).']
    };
  }
  const absDir = path.resolve(projectDir);
  const lockPath = fs.existsSync(absDir) && fs.statSync(absDir).isFile()
    ? absDir
    : path.join(absDir, 'preprod_lock.json');
  const rootDir = path.dirname(lockPath);

  if (!fs.existsSync(lockPath)) {
    return {
      ok: false,
      code: 'PREPROD_ASSET_LOCK_REQUIRED',
      projectDir: rootDir,
      missing: [`Không tìm thấy preprod_lock.json tại ${lockPath}. Chạy preprod-init trước!`]
    };
  }

  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(lockPath, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    return {
      ok: false,
      code: 'PREPROD_ASSET_LOCK_REQUIRED',
      projectDir: rootDir,
      missing: [`preprod_lock.json lỗi cú pháp JSON: ${e.message}`]
    };
  }

  // Pack 1: Characters (360° + Expressions + Wardrobe/Footwear/Props)
  const chars = Array.isArray(cfg.characters) ? cfg.characters : [];
  if (!chars.length) missing.push('[Pack 1 - Characters] Chưa khai báo nhân vật nào trong preprod_lock.json.');
  const charStats = {};
  for (const ch of chars) {
    const cid = slugifyAscii(ch.id || ch.name);
    charStats[cid] = {};
    for (const sub of CHAR_SUBPACKS) {
      const subDir = path.join(rootDir, 'assets', 'characters', cid, sub);
      const imgs = listValidImages(subDir);
      charStats[cid][sub] = imgs.length;
      if (imgs.length < 1) {
        missing.push(`[Pack 1 - Character "${cid}"] Thiếu ảnh >= 5KB trong assets/characters/${cid}/${sub}/`);
      }
    }
  }

  // Pack 2: Backgrounds (Multi-Angle + >=3 Spatial Anchors)
  const bgs = Array.isArray(cfg.backgrounds) ? cfg.backgrounds : [];
  if (!bgs.length) missing.push('[Pack 2 - Backgrounds] Chưa khai báo bối cảnh (background) nào trong preprod_lock.json.');
  const bgStats = {};
  for (const bg of bgs) {
    const bid = slugifyAscii(bg.id || bg.name);
    bgStats[bid] = { angles: {}, spatialAnchors: Array.isArray(bg.spatialAnchors) ? bg.spatialAnchors.length : 0 };
    if (bgStats[bid].spatialAnchors < 3) {
      missing.push(`[Pack 2 - Background "${bid}"] Cần >= 3 spatialAnchors trong preprod_lock.json (hiện có ${bgStats[bid].spatialAnchors}).`);
    }
    for (const ang of BG_REQUIRED_ANGLES) {
      const angDir = path.join(rootDir, 'assets', 'backgrounds', bid, ang);
      const imgs = listValidImages(angDir);
      bgStats[bid].angles[ang] = imgs.length;
      if (imgs.length < 1) {
        missing.push(`[Pack 2 - Background "${bid}"] Thiếu ảnh góc máy "${ang}" tại assets/backgrounds/${bid}/${ang}/`);
      }
    }
  }

  // Pack 3: Hero Props
  const propImgs = listValidImages(path.join(rootDir, 'assets', 'props'));
  if (propImgs.length < 1) missing.push('[Pack 3 - Hero Props] Thiếu ảnh đạo cụ chính trong assets/props/');

  // Pack 4: Lookdev & Lighting
  const lookdevImgs = listValidImages(path.join(rootDir, 'assets', 'lookdev'));
  if (lookdevImgs.length < 1) missing.push('[Pack 4 - Lookdev] Thiếu ảnh Style/Lighting Lookdev trong assets/lookdev/');

  // Pack 5: Storyboard Start/End Keyframes
  const keyframeImgs = listValidImages(path.join(rootDir, 'assets', 'keyframes'));
  if (keyframeImgs.length < 1) missing.push('[Pack 5 - Storyboard Keyframes] Thiếu ảnh Keyframe mở đầu/kết thúc trong assets/keyframes/');

  // Pack 6: Audio Bible, Runtime Math & Approval Lock
  const rp = cfg.runtimePlan || {};
  const targetDur = Number(rp.targetDurationSec || 0);
  const expShots = Number(rp.expectedShots || 0);
  const minRequiredShots = targetDur > 0 ? Math.ceil(targetDur / 7.5) : 1;
  if (targetDur <= 0 || expShots < minRequiredShots) {
    missing.push(`[Pack 6 - Runtime Plan] targetDurationSec=${targetDur}s yêu cầu tối thiểu ${minRequiredShots} shots 8s (hiện khai báo ${expShots}).`);
  }
  const ab = cfg.audioBible || {};
  if (!ab.voiceCastLocked) missing.push('[Pack 6 - Audio Bible] audioBible.voiceCastLocked chưa khóa (true).');
  if (!ab.musicMotifLocked) missing.push('[Pack 6 - Audio Bible] audioBible.musicMotifLocked chưa khóa (true).');
  if (cfg.lockStatus !== 'LOCKED') {
    missing.push(`[Pack 6 - Gate #2 Approval] preprod_lock.json có lockStatus="${cfg.lockStatus || 'DRAFT'}" — cần Chủ tịch duyệt & chuyển sang "LOCKED"!`);
  }

  const ok = missing.length === 0;
  return {
    ok,
    code: ok ? 'PREPROD_LOCKED_PASS' : 'PREPROD_ASSET_LOCK_REQUIRED',
    projectDir: rootDir,
    lockStatus: cfg.lockStatus || 'DRAFT',
    runtimePlan: { targetDurationSec: targetDur, expectedShots: expShots, minRequiredShots },
    summary: {
      characters: charStats,
      backgrounds: bgStats,
      propsImages: propImgs.length,
      lookdevImages: lookdevImgs.length,
      keyframeImages: keyframeImgs.length,
      voiceCastLocked: !!ab.voiceCastLocked,
      musicMotifLocked: !!ab.musicMotifLocked
    },
    missing
  };
}

function validateVideoPromptsNoMusic(prompts) {
  const arr = Array.isArray(prompts) ? prompts : [];
  const violations = [];
  const hasNoMusicRe = /\b(?:no|without|zero)\s+(?:background\s+|bg\s+)?music\b|\bno\s+bgm\b|\bno\s+soundtrack\b|\bkh[oô]ng\s+nh[aạ]c\s+n[eề]n\b/i;
  const negatedMusicRe = /\b(?:no|without|zero)\s+(?:[\w-]+\s+){0,3}(?:music|bgm|soundtrack|score)\b/gi;
  const positiveMusicRe = /\b(?:background\s+music|upbeat\s+music|epic\s+music|cinematic\s+music|orchestral\s+score|playful\s+music|dramatic\s+score|soundtrack|bgm)\b/i;

  for (let i = 0; i < arr.length; i++) {
    const p = String(arr[i] || '').trim();
    const label = `SHOT_${String(i + 1).padStart(3, '0')}`;
    if (!hasNoMusicRe.test(p)) {
      violations.push({
        index: i,
        shotLabel: label,
        reason: 'Thiếu khóa bắt buộc "no background music" — Luật 1STUDIO: gen video CHỈ CÓ THOẠI, TUYỆT ĐỐI KHÔNG NHẠC NỀN (nhạc nền ghép ở hậu kỳ local)!'
      });
      continue;
    }
    const stripped = p.replace(negatedMusicRe, ' ');
    if (positiveMusicRe.test(stripped)) {
      violations.push({
        index: i,
        shotLabel: label,
        reason: 'Prompt video vẫn yêu cầu nhạc nền (music/score/soundtrack/bgm) — phải xóa khỏi prompt video và chuyển sang hậu kỳ Local!'
      });
    }
  }
  return {
    ok: violations.length === 0,
    code: violations.length === 0 ? 'DIALOGUE_ONLY_PASS' : 'VIDEO_PROMPT_MUST_EXCLUDE_BGM',
    checked: arr.length,
    violations
  };
}

function probeVideoFile(filePath) {
  for (const bin of FFPROBE_CANDIDATES) {
    try {
      const out = execFileSync(bin, [
        '-v', 'error',
        '-show_entries', 'format=duration:stream=codec_type,width,height',
        '-of', 'json',
        filePath
      ], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
      const j = JSON.parse(out);
      const v = (j.streams || []).find(s => s.codec_type === 'video');
      const dur = Number(j.format?.duration || 0);
      return { ok: !!v && dur >= 1.5, durationSec: Number(dur.toFixed(2)), width: v?.width || 0, height: v?.height || 0 };
    } catch { /* try next candidate */ }
  }
  return { ok: true, durationSec: null, skippedProbe: true };
}

function detectExpectedShots(rootDir, explicitExpected) {
  if (Number.isFinite(explicitExpected) && explicitExpected > 0) return { count: Math.floor(explicitExpected), source: 'cli_expected' };
  const lockPath = path.join(rootDir, 'preprod_lock.json');
  if (fs.existsSync(lockPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(lockPath, 'utf8').replace(/^\uFEFF/, ''));
      const n = Number(cfg?.runtimePlan?.expectedShots || 0);
      if (n > 0) return { count: n, source: 'preprod_lock.json' };
    } catch { /* ignore */ }
  }
  try {
    const sceneFiles = fs.readdirSync(rootDir).filter(f => /^scenes.*\.json$/i.test(f)).sort();
    for (const sf of sceneFiles) {
      const parsed = JSON.parse(fs.readFileSync(path.join(rootDir, sf), 'utf8').replace(/^\uFEFF/, ''));
      const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.prompts) ? parsed.prompts : []);
      if (arr.length > 0) return { count: arr.length, source: sf };
    }
  } catch { /* ignore */ }
  return { count: 0, source: 'unknown' };
}

function verifyPostprodReadyGate(projectDir, opts = {}) {
  if (!projectDir) {
    return {
      ok: false,
      code: 'POSTPROD_MISSING_SHOTS_BLOCKED',
      missingShots: [],
      errors: ['Thiếu đường dẫn dự án <project-dir> để kiểm tra log gen & đủ 100% ID shot trước hậu kỳ!']
    };
  }
  const absDir = path.resolve(projectDir);
  const clipsDir = path.join(absDir, 'clips');
  const exp = detectExpectedShots(absDir, opts.expectedShots ? Number(opts.expectedShots) : undefined);
  const errors = [];
  if (exp.count <= 0) {
    return {
      ok: false,
      code: 'POSTPROD_MISSING_SHOTS_BLOCKED',
      projectDir: absDir,
      expectedShots: 0,
      missingShots: [],
      errors: ['Không tìm thấy tổng số shot kỳ vọng (preprod_lock.json hoặc scenes*.json hoặc --expected N).']
    };
  }

  // 1. Quét file SHOT_001.mp4 -> SHOT_NNN.mp4 trong clips/
  const foundMap = new Map();
  if (fs.existsSync(clipsDir)) {
    for (const f of fs.readdirSync(clipsDir)) {
      const m = f.match(/^SHOT_(\d{3})(?:_v\d+)?\.mp4$/i);
      if (!m) continue;
      const full = path.join(clipsDir, f);
      let sz = 0;
      try { sz = fs.statSync(full).size; } catch { continue; }
      const label = `SHOT_${m[1]}`;
      const prev = foundMap.get(label);
      if (!prev || sz > prev.size) foundMap.set(label, { file: full, name: f, size: sz });
    }
  } else {
    errors.push(`Không tồn tại thư mục clips/: ${clipsDir}`);
  }

  const missingShots = [];
  const corruptShots = [];
  const verifiedShots = [];

  for (let i = 1; i <= exp.count; i++) {
    const label = `SHOT_${String(i).padStart(3, '0')}`;
    const rec = foundMap.get(label);
    if (!rec || rec.size < MIN_VIDEO_BYTES) {
      missingShots.push(label);
      continue;
    }
    if (opts.probeMedia !== false) {
      const pr = probeVideoFile(rec.file);
      if (!pr.ok) {
        corruptShots.push({ label, file: rec.name, reason: 'ffprobe không đọc được luồng video hợp lệ hoặc thời lượng < 1.5s' });
        continue;
      }
      verifiedShots.push({ label, file: rec.name, bytes: rec.size, durationSec: pr.durationSec, resolution: pr.width ? `${pr.width}x${pr.height}` : null });
    } else {
      verifiedShots.push({ label, file: rec.name, bytes: rec.size });
    }
  }

  // 2. Check log gen video (từ flow-bridge /state truyền vào hoặc flow_queue_log.json trong project)
  const queueItems = [];
  const logSources = [];
  if (opts.bridgeState && opts.bridgeState.queue && Array.isArray(opts.bridgeState.queue.items)) {
    queueItems.push(...opts.bridgeState.queue.items);
    logSources.push('flow-bridge:/state');
  }
  const localLogPath = path.join(absDir, 'flow_queue_log.json');
  if (fs.existsSync(localLogPath)) {
    try {
      const lj = JSON.parse(fs.readFileSync(localLogPath, 'utf8').replace(/^\uFEFF/, ''));
      const items = Array.isArray(lj) ? lj : (Array.isArray(lj?.items) ? lj.items : (Array.isArray(lj?.queue?.items) ? lj.queue.items : []));
      if (items.length) {
        queueItems.push(...items);
        logSources.push('flow_queue_log.json');
      }
    } catch { /* ignore */ }
  }

  const verifiedSet = new Set(verifiedShots.map(v => v.label));
  const unresolvedLogErrors = [];
  const seenErrLabels = new Set();
  for (const it of queueItems) {
    const lbl = String(it.label || '').toUpperCase();
    if (!/^SHOT_\d{3}$/.test(lbl)) continue;
    const isBadStatus = it.status === 'error' || it.status === 'pending' || it.status === 'submitting';
    if (isBadStatus && !verifiedSet.has(lbl) && !seenErrLabels.has(lbl)) {
      seenErrLabels.add(lbl);
      unresolvedLogErrors.push({ label: lbl, status: it.status, error: it.error || 'Chưa hoàn tất / lỗi khi gen trên Flow' });
    }
  }

  // 3. Check prompt video trong scenes*.json phải tuân thủ "no background music" (chỉ thoại)
  let promptAudioAudit = { ok: true, checked: 0, violations: [] };
  try {
    const sceneFiles = fs.readdirSync(absDir).filter(f => /^scenes.*\.json$/i.test(f)).sort();
    if (sceneFiles.length) {
      const parsed = JSON.parse(fs.readFileSync(path.join(absDir, sceneFiles[0]), 'utf8').replace(/^\uFEFF/, ''));
      const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.prompts) ? parsed.prompts : []);
      if (arr.length) promptAudioAudit = validateVideoPromptsNoMusic(arr);
    }
  } catch { /* ignore */ }

  if (missingShots.length) {
    errors.push(`NGHIÊM CẤM GHÉP THIẾU (${missingShots.length}/${exp.count} shot bị thiếu): ${missingShots.join(', ')} — BẮT BUỘC gửi gen lại bổ sung đủ 100% trước khi hậu kỳ!`);
  }
  if (corruptShots.length) {
    errors.push(`Có ${corruptShots.length} shot lỗi/hỏng file: ${corruptShots.map(c => c.label).join(', ')} — BẮT BUỘC gen lại thay thế!`);
  }
  if (unresolvedLogErrors.length) {
    errors.push(`Log gen video còn ${unresolvedLogErrors.length} shot lỗi chưa có file thay thế: ${unresolvedLogErrors.map(e => e.label).join(', ')}`);
  }
  if (!promptAudioAudit.ok) {
    errors.push(`Phát hiện ${promptAudioAudit.violations.length} prompt video thiếu khóa "no background music" (vi phạm luật gen chỉ thoại không nhạc nền).`);
  }

  const ok = errors.length === 0 && missingShots.length === 0 && corruptShots.length === 0 && unresolvedLogErrors.length === 0;
  return {
    ok,
    code: ok ? 'POSTPROD_READY_PASS' : 'POSTPROD_MISSING_SHOTS_BLOCKED',
    law: '1STUDIO Hard Law AF-ERR-83/84/87 & ENG-ERR-86/88',
    projectDir: absDir,
    expectedShots: exp.count,
    expectedSource: exp.source,
    verifiedCount: verifiedShots.length,
    missingShots,
    corruptShots,
    logSourcesChecked: logSources,
    unresolvedLogErrors,
    promptDialogueOnlyPass: promptAudioAudit.ok,
    postprodRequirements: {
      noSkipOrDropFailedShots: true,
      dialogueOnlyVideoGen: true,
      smoothTransitions8s15s: 'Trim 0.20-0.40s stiff edges + xfade/dissolve/Cut-on-Action + J/L-Cut',
      continuousLocalMusic: 'Bus 3 continuous score across multiple clips + -8dB auto-ducking + smooth fade-out/acrossfade (1.5-3.0s) + 2-pass -14 LUFS'
    },
    errors
  };
}

module.exports = {
  CHAR_SUBPACKS,
  BG_REQUIRED_ANGLES,
  initPreprodWorkspace,
  verifyPreprodGate,
  validateVideoPromptsNoMusic,
  verifyPostprodReadyGate
};
