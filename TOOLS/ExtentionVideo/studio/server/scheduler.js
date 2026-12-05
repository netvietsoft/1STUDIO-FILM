// scheduler.js — Multi-Project, Multi-Account Queue Scheduler
const { db, queryAll, queryOne, run, logEvent } = require('./db');

class StudioScheduler {
  constructor() {
    this.lastDispatchedByAccount = new Map(); // accountId -> timestamp
  }

  // Get next scene for executor
  getNextScene(accountId = 'acc-default') {
    // Check account status
    const account = queryOne('SELECT * FROM accounts WHERE id = ?', [accountId]);
    if (!account || account.status !== 'active') {
      return null;
    }

    // Check rate limit / delay pacing per account (min 30s)
    const lastDispatched = this.lastDispatchedByAccount.get(accountId) || 0;
    const now = Date.now();
    const minDelay = 30000;
    if (now - lastDispatched < minDelay) {
      return null;
    }

    // Find running projects
    const projects = queryAll(`
      SELECT * FROM projects 
      WHERE status = 'running' 
      AND (account_pref = 'any' OR account_pref = ?)
      ORDER BY created_at ASC
    `, [accountId]);

    if (!projects.length) {
      return null;
    }

    for (const proj of projects) {
      // Find first queued scene
      const scene = queryOne(`
        SELECT * FROM scenes 
        WHERE project_id = ? AND status = 'queued'
        ORDER BY idx ASC LIMIT 1
      `, [proj.id]);

      if (scene) {
        // Dispatch scene
        run(`
          UPDATE scenes 
          SET status = 'dispatched', account_id = ?, attempts = attempts + 1, updated_at = datetime('now')
          WHERE id = ?
        `, [accountId, scene.id]);

        this.lastDispatchedByAccount.set(accountId, Date.now());
        logEvent('info', `Cảnh ${scene.label} (${proj.name}) được phân bổ cho ${account.label}`, proj.id, scene.id, accountId);

        return {
          scene: {
            ...scene,
            status: 'dispatched',
            projectName: proj.name,
            aspectRatio: proj.aspect_ratio
          },
          delaySeconds: proj.delay_seconds || 45
        };
      }
    }

    return null;
  }

  // Report scene outcome
  reportOutcome(sceneId, outcome, error = null, videoUrl = null) {
    const scene = queryOne('SELECT * FROM scenes WHERE id = ?', [sceneId]);
    if (!scene) return false;

    let newStatus = outcome;
    if (!['queued', 'dispatched', 'submitting', 'sent', 'rendering', 'done', 'failed', 'skipped'].includes(outcome)) {
      newStatus = 'sent';
    }

    run(`
      UPDATE scenes 
      SET status = ?, last_error = ?, video_url = COALESCE(?, video_url), updated_at = datetime('now')
      WHERE id = ?
    `, [newStatus, error, videoUrl, sceneId]);

    const accountId = scene.account_id || 'acc-default';

    if (newStatus === 'sent' || newStatus === 'done') {
      run(`
        UPDATE accounts 
        SET used_today = used_today + 1, credits_left = MAX(0, credits_left - 1), updated_at = datetime('now')
        WHERE id = ?
      `, [accountId]);
      logEvent('success', `Cảnh ${scene.label} hoàn thành (${newStatus}).`, scene.project_id, sceneId, accountId);
    } else if (newStatus === 'failed') {
      logEvent('error', `Cảnh ${scene.label} thất bại: ${error || 'Lỗi không xác định'}`, scene.project_id, sceneId, accountId);
    } else {
      logEvent('info', `Cảnh ${scene.label} chuyển trạng thái: ${newStatus}`, scene.project_id, sceneId, accountId);
    }

    // Check project completion
    this.checkProjectCompletion(scene.project_id);
    return true;
  }

  checkProjectCompletion(projectId) {
    const remaining = queryOne(`
      SELECT COUNT(*) as count FROM scenes 
      WHERE project_id = ? AND status IN ('queued', 'dispatched', 'submitting', 'rendering')
    `, [projectId]);

    if (remaining && remaining.count === 0) {
      run(`UPDATE projects SET status = 'completed', updated_at = datetime('now') WHERE id = ? AND status = 'running'`, [projectId]);
      logEvent('success', `Dự án đã hoàn thành tất cả các cảnh!`, projectId);
    }
  }

  // Control commands
  startProject(projectId) {
    run(`UPDATE projects SET status = 'running', updated_at = datetime('now') WHERE id = ?`, [projectId]);
    logEvent('info', `Dự án được khởi chạy (Running).`, projectId);
  }

  pauseProject(projectId) {
    run(`UPDATE projects SET status = 'paused', updated_at = datetime('now') WHERE id = ?`, [projectId]);
    logEvent('warn', `Dự án tạm dừng (Paused).`, projectId);
  }

  retryFailedScenes(projectId) {
    run(`
      UPDATE scenes 
      SET status = 'queued', last_error = NULL, updated_at = datetime('now')
      WHERE project_id = ? AND status = 'failed'
    `, [projectId]);
    run(`UPDATE projects SET status = 'running', updated_at = datetime('now') WHERE id = ?`, [projectId]);
    logEvent('info', `Đã đưa các cảnh lỗi vào lại hàng đợi để thử lại.`, projectId);
  }

  // Watchdog for orphaned jobs
  runWatchdog() {
    const orphans = queryAll(`
      SELECT * FROM scenes 
      WHERE status IN ('dispatched', 'submitting') 
      AND (strftime('%s', 'now') - strftime('%s', updated_at)) > 300
    `);

    for (const sc of orphans) {
      run(`
        UPDATE scenes 
        SET status = 'failed', last_error = 'Quá thời gian phản hồi (Worker Timeout > 5m)', updated_at = datetime('now')
        WHERE id = ?
      `, [sc.id]);
      logEvent('warn', `Watchdog: Cảnh ${sc.label} bị đánh dấu thất bại do mất liên lạc với worker.`, sc.project_id, sc.id, sc.account_id);
    }
  }
}

const scheduler = new StudioScheduler();

// Run watchdog every 60 seconds
setInterval(() => scheduler.runWatchdog(), 60000);

module.exports = scheduler;
