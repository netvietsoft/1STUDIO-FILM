'use strict';

/**
 * 1STUDIO Film Control Room V3.4 — Frontend Controller (`studio/public/app.js`)
 * Pure vanilla ES6+ (zero external libraries, zero CDN scripts, zero browser popups).
 */

function escapeHtml(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(currency, amount) {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
    return 'Unknown';
  }
  const n = Number(amount);
  return `${currency} ${n.toFixed(4).replace(/\.?0+$/, (m) => (m.startsWith('.') ? '.00' : ''))}`;
}

function formatShortHash(sha) {
  if (!sha || typeof sha !== 'string') return 'Unbound';
  if (sha.length <= 16) return sha;
  return `${sha.slice(0, 10)}...${sha.slice(-6)}`;
}

function formatTimestamp(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function pillClassForVerdict(verdict) {
  const v = String(verdict || '').toUpperCase();
  if (['PASS', 'APPROVED', 'ACTIVE', 'ONLINE', 'FRESH', 'OUTPUT_READY', 'RELEASED', 'LOCKED', 'CLEARED', 'SUCCEEDED', 'COMPLETED'].includes(v)) {
    return 'pill-pass';
  }
  if (['REVIEW', 'PENDING_REVIEW', 'PENDING_RECOVERY_CHECK', 'STALE', 'WAIT_ASSETS', 'UNKNOWN', 'REVIEW_REQUIRED', 'RETRYABLE', 'DRAFT', 'IMPORTED_UNVERIFIED', 'PAUSED', 'AWAITING_HUMAN_PIN', 'RUNNING'].includes(v)) {
    return 'pill-review';
  }
  if (['FAIL', 'FAILED', 'BLOCKED', 'REJECTED', 'REVOKED', 'HELD', 'OFFLINE', 'ERROR'].includes(v)) {
    return 'pill-fail';
  }
  return 'pill-neutral';
}

function formatFactValue(val) {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'object') {
    if ('value' in val) return formatFactValue(val.value);
    return JSON.stringify(val);
  }
  return String(val);
}

class FilmControlRoom {
  constructor() {
    this.activeView = 'dashboard';
    this.session = null;
    this.sse = null;
    this.dashboard = null;
    this.reviewData = { takes: [], episodes: [], qa_runs: [], approvals: [], policy: null };
    this.seriesData = { series: [], episodes: [], overrides: [], stale_items: [] };
    this.jobsData = { jobs: [], counts_by_state: {} };
    this.pipelinesData = { runs: [], presets: {} };
    this.selectedPipelineRunId = null;
    this.selectedPipelineDetail = null;
    this.selectedReviewItem = null;
    this.activeAudioBus = 'master';

    this.init();
  }

  async init() {
    this.bindNavigation();
    this.bindMobileDrawer();
    this.bindDashboardControls();
    this.bindReviewControls();
    this.bindSeriesControls();
    this.bindAdaptationControls();
    this.bindJobsControls();
    this.bindPipelineControls();
    this.connectSSE();

    await this.loadAuthSession();
    await this.syncAll();
  }

  async apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.session && this.session.csrf_token && options.method && options.method !== 'GET') {
      headers['X-Studio-CSRF'] = this.session.csrf_token;
    }
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers,
    });
    const payload = await res.json().catch(() => ({ ok: false, error: 'INVALID_JSON' }));
    return { status: res.status, ok: res.ok, data: payload };
  }

  toast(message) {
    const region = document.getElementById('toastRegion');
    if (!region) return;
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = message;
    region.appendChild(item);
    window.setTimeout(() => {
      item.remove();
    }, 3600);
  }

  showInlineFeedback(id, text, tone = 'neutral') {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    el.className = `inline-feedback ${tone === 'pass' ? 'is-pass' : tone === 'fail' ? 'is-fail' : tone === 'review' ? 'is-review' : ''}`;
    el.textContent = text;
  }

  // ==========================================
  // Navigation & Mobile Drawer
  // ==========================================
  bindNavigation() {
    const navButtons = document.querySelectorAll('.nav-link[data-view]');
    navButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.switchView(btn.dataset.view);
        this.closeMobileDrawer();
      });
    });

    document.getElementById('refreshAllBtn')?.addEventListener('click', () => {
      this.syncAll();
      this.toast('Synced state from SQLite WAL.');
    });
  }

  switchView(viewName) {
    this.activeView = viewName;
    document.querySelectorAll('.nav-link[data-view]').forEach((btn) => {
      const isMatch = btn.dataset.view === viewName;
      btn.classList.toggle('active', isMatch);
      if (isMatch) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    document.querySelectorAll('.studio-view').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });

    if (viewName === 'dashboard') this.loadDashboard();
    if (viewName === 'review') this.loadReviewQueue();
    if (viewName === 'series') this.loadSeries();
    if (viewName === 'jobs') this.loadJobs();
    if (viewName === 'pipelines') {
      this.loadPipelines();
      this.loadDownloaderStatus();
    }
  }

  bindMobileDrawer() {
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    const sidebar = document.getElementById('studioSidebar');
    const scrim = document.getElementById('sidebarScrim');
    if (!toggleBtn || !sidebar || !scrim) return;

    const setOpen = (open) => {
      sidebar.classList.toggle('open', open);
      scrim.hidden = !open;
      toggleBtn.setAttribute('aria-expanded', String(open));
    };

    toggleBtn.addEventListener('click', () => {
      setOpen(!sidebar.classList.contains('open'));
    });
    scrim.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sidebar.classList.contains('open')) setOpen(false);
    });
    this.closeMobileDrawer = () => setOpen(false);
  }

  closeMobileDrawer() {}

  // ==========================================
  // SSE & Auth Session
  // ==========================================
  connectSSE() {
    const badge = document.getElementById('sseStatusBadge');
    const mobileBadge = document.getElementById('mobileSseState');
    const setStatus = (label, cls) => {
      if (badge) {
        badge.textContent = label;
        badge.className = `pill ${cls}`;
      }
      if (mobileBadge) {
        mobileBadge.textContent = label;
        mobileBadge.className = `pill ${cls}`;
      }
    };

    try {
      this.sse = new EventSource('/api/events/stream');
      this.sse.onopen = () => setStatus('Live', 'pill-pass');
      this.sse.onerror = () => setStatus('Reconnecting', 'pill-review');

      this.sse.addEventListener('holds_updated', () => this.loadDashboard());
      this.sse.addEventListener('review_updated', () => {
        this.loadReviewQueue();
        this.loadDashboard();
      });
      this.sse.addEventListener('release_checked', () => {
        this.loadReviewQueue();
        this.loadDashboard();
      });
      this.sse.addEventListener('series_updated', () => this.loadSeries());
      this.sse.addEventListener('project_updated', () => this.loadDashboard());
      this.sse.addEventListener('pipeline_updated', () => {
        this.loadPipelines();
      });
    } catch {
      setStatus('Offline', 'pill-neutral');
    }
  }

  async loadAuthSession() {
    const { status, ok, data } = await this.apiFetch('/api/v31/auth/session');
    if (ok && data.ok) {
      this.session = data;
      const el = document.getElementById('sidebarSessionId');
      if (el) el.textContent = formatShortHash(data.session_id);
      const badge = document.getElementById('signoffSessionBadge');
      if (badge) {
        badge.textContent = `HMAC ready (${data.actor_id})`;
        badge.className = 'pill pill-pass';
      }
    } else if (status === 401) {
      this.session = null;
      const el = document.getElementById('sidebarSessionId');
      if (el) el.textContent = 'Auth token required';
      const badge = document.getElementById('signoffSessionBadge');
      if (badge) {
        badge.textContent = 'Token required';
        badge.className = 'pill pill-review';
      }
    }
  }

  async syncAll() {
    await Promise.all([
      this.loadDashboard(),
      this.loadReviewQueue(),
      this.loadSeries(),
      this.loadJobs(),
      this.loadPipelines(),
      this.loadDownloaderStatus(),
    ]);
  }

  async loadDownloaderStatus() {
    const slot = document.getElementById('downloaderStatusSlot');
    if (!slot) return;
    try {
      const { ok, data } = await this.apiFetch('/api/v31/tools/downloader/status');
      if (ok && data && data.running) {
        const safeUrl = escapeHtml(data.url || 'http://127.0.0.1:3080');
        const verLabel = data.version ? `v${data.version}` : 'running';
        slot.innerHTML = `<a class="pill pill-pass downloader-link" href="${safeUrl}" target="_blank" rel="noopener noreferrer" title="AI Downloader (${escapeHtml(verLabel)})">Online :3080</a>`;
      } else {
        const tip = data && data.installed ? 'AI Downloader installed locally but port 3080 is offline' : 'AI Downloader offline';
        slot.innerHTML = `<span class="pill pill-neutral" title="${escapeHtml(tip)}">Offline</span>`;
      }
    } catch {
      slot.innerHTML = '<span class="pill pill-neutral">Offline</span>';
    }
  }

  // ==========================================
  // VIEW 1: Operations & Budget
  // ==========================================
  bindDashboardControls() {
    document.getElementById('dashProjectFilter')?.addEventListener('change', () => this.loadDashboard());
    document.getElementById('dashEpisodeFilter')?.addEventListener('change', () => this.loadDashboard());

    document.getElementById('clearHoldForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const account_id = document.getElementById('clearHoldAccountId').value.trim();
      const actor = document.getElementById('clearHoldActor').value.trim();
      const role = document.getElementById('clearHoldRole').value;
      const reason = document.getElementById('clearHoldReason').value.trim();
      const evidence_ref = document.getElementById('clearHoldEvidence').value.trim();

      const res = await this.apiFetch('/api/v31/holds/clear', {
        method: 'POST',
        body: JSON.stringify({ account_id, actor, role, reason, evidence_ref }),
      });

      if (res.ok && res.data.ok) {
        this.showInlineFeedback('clearHoldFeedback', `Hold cleared for ${account_id} (event ${res.data.event_id}).`, 'pass');
        this.toast(`Hold cleared: ${account_id}`);
        await this.loadDashboard();
      } else {
        const msg = res.data?.message || res.data?.code || `HTTP ${res.status}`;
        this.showInlineFeedback('clearHoldFeedback', `Rejected (${res.status} ${res.data?.code || 'ERROR'}): ${msg}`, 'fail');
      }
    });
  }

  async loadDashboard() {
    const projectId = document.getElementById('dashProjectFilter')?.value || '';
    const episodeId = document.getElementById('dashEpisodeFilter')?.value || '';
    const qs = new URLSearchParams();
    if (projectId) qs.set('project_id', projectId);
    if (episodeId) qs.set('episode_id', episodeId);

    const { ok, data } = await this.apiFetch(`/api/v31/dashboard${qs.toString() ? `?${qs}` : ''}`);
    if (!ok || !data.ok) return;
    this.dashboard = data;
    this.renderDashboard(data);
  }

  renderDashboard(d) {
    // Update policy display
    if (d.policy?.policy_version) {
      const polEl = document.getElementById('sidebarPolicyVersion');
      if (polEl) polEl.textContent = d.policy.policy_version;
    }

    // Populate filter dropdowns without losing selection
    const projSel = document.getElementById('dashProjectFilter');
    if (projSel && Array.isArray(d.projects)) {
      const prev = projSel.value;
      const opts = ['<option value="">All projects</option>'].concat(
        d.projects.map((p) => `<option value="${escapeHtml(p.project_id)}">${escapeHtml(p.title || p.project_id)}</option>`)
      );
      projSel.innerHTML = opts.join('');
      projSel.value = prev;
    }

    const epSel = document.getElementById('dashEpisodeFilter');
    if (epSel && Array.isArray(d.episodes)) {
      const prev = epSel.value;
      const opts = ['<option value="">All episodes</option>'].concat(
        d.episodes.map((e) => `<option value="${escapeHtml(e.episode_id)}">${escapeHtml(e.episode_id)}</option>`)
      );
      epSel.innerHTML = opts.join('');
      epSel.value = prev;
    }

    // KPI strip
    document.getElementById('kpiPlannedShots').textContent = String(d.planned_shots ?? 0);
    document.getElementById('kpiJobsFootnote').textContent = `${d.total_jobs ?? 0} total jobs`;
    document.getElementById('kpiApprovedShots').textContent = String(d.approved_shots ?? 0);
    document.getElementById('kpiRejectedFootnote').textContent = `${d.rejected_takes ?? 0} rejected takes`;
    document.getElementById('kpiPendingReview').textContent = String(d.pending_review ?? 0);
    document.getElementById('kpiActiveHolds').textContent = String((d.active_holds || []).length);
    const onlineProfiles = (d.profiles || []).filter((p) => p.status === 'online' || p.status === 'busy').length;
    document.getElementById('kpiProfilesFootnote').textContent = `${onlineProfiles} profiles online`;

    // 3-Column Finance Panel
    this.renderFinancePanel(d.cost_report);

    // Holds table
    const holdsBody = document.getElementById('holdsTableBody');
    const holds = d.active_holds || [];
    if (!holds.length) {
      holdsBody.innerHTML = '<tr><td colspan="7" class="table-empty">No active account holds.</td></tr>';
    } else {
      holdsBody.innerHTML = holds
        .map(
          (h) => `
          <tr>
            <td class="mono-code">${escapeHtml(h.account_id)}</td>
            <td>${escapeHtml(h.scope)}</td>
            <td><span class="pill ${pillClassForVerdict(h.status)}">${escapeHtml(h.status)}</span></td>
            <td>${escapeHtml(h.reason)}</td>
            <td class="mono-code">${escapeHtml(formatTimestamp(h.expires_at))}</td>
            <td class="tabular">${h.cooldown_remaining_sec > 0 ? `${h.cooldown_remaining_sec}s` : 'Elapsed'}</td>
            <td>
              <button type="button" class="btn btn-secondary btn-sm" data-prefill-hold="${escapeHtml(h.account_id)}">Prepare clear</button>
            </td>
          </tr>`
        )
        .join('');
      holdsBody.querySelectorAll('[data-prefill-hold]').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.getElementById('clearHoldAccountId').value = btn.dataset.prefillHold;
          document.getElementById('clearHoldEvidence').focus();
        });
      });
    }

    // Accounts table
    const acctBody = document.getElementById('accountsTableBody');
    const accounts = d.accounts || [];
    if (!accounts.length) {
      acctBody.innerHTML = '<tr><td colspan="5" class="table-empty">No provider accounts configured.</td></tr>';
    } else {
      acctBody.innerHTML = accounts
        .map(
          (a) => `
          <tr>
            <td><strong>${escapeHtml(a.label || a.account_id)}</strong><div class="mono-code">${escapeHtml(a.account_id)}</div></td>
            <td>${escapeHtml(a.provider)}</td>
            <td class="tabular">${escapeHtml(a.max_concurrency)}</td>
            <td class="tabular">${escapeHtml(a.min_spacing_sec)}s</td>
            <td><span class="pill ${pillClassForVerdict(a.status)}">${escapeHtml(a.status)}</span></td>
          </tr>`
        )
        .join('');
    }

    // Profiles table
    const profBody = document.getElementById('profilesTableBody');
    const profiles = d.profiles || [];
    if (!profiles.length) {
      profBody.innerHTML = '<tr><td colspan="4" class="table-empty">No browser worker profiles registered yet.</td></tr>';
    } else {
      profBody.innerHTML = profiles
        .map(
          (p) => `
          <tr>
            <td class="mono-code">${escapeHtml(p.profile_id)}</td>
            <td class="mono-code">${escapeHtml(p.account_id)}</td>
            <td><span class="pill ${pillClassForVerdict(p.status)}">${escapeHtml(p.status)}</span></td>
            <td class="mono-code">${escapeHtml(formatTimestamp(p.last_seen_at))}</td>
          </tr>`
        )
        .join('');
    }
  }

  renderFinancePanel(rep) {
    const covPill = document.getElementById('financeCoveragePill');
    const actualEl = document.getElementById('financeActualList');
    const exposureEl = document.getElementById('financeExposureList');
    const perMinEl = document.getElementById('financeCostPerMinList');
    if (!rep) return;

    covPill.textContent = rep.cost_coverage_pct !== null && rep.cost_coverage_pct !== undefined
      ? `Coverage: ${rep.cost_coverage_pct}%`
      : 'Coverage: N/A';

    // Column 1: Actual verified (strictly separated by currency & credit unit)
    const actualLines = [];
    for (const [curr, amt] of Object.entries(rep.actual_verified_by_currency || {})) {
      actualLines.push(`<div class="finance-line"><span class="finance-key">Verified (${escapeHtml(curr)})</span><span class="finance-amount tabular">${escapeHtml(formatMoney(curr, amt))}</span></div>`);
    }
    for (const [unit, amt] of Object.entries(rep.provider_credits_actual_by_unit || {})) {
      actualLines.push(`<div class="finance-line"><span class="finance-key">Credits (${escapeHtml(unit)})</span><span class="finance-amount tabular">${escapeHtml(amt)}</span></div>`);
    }
    actualEl.innerHTML = actualLines.length
      ? actualLines.join('')
      : '<div class="empty-inline">No verified spend recorded yet.</div>';

    // Column 2: Pending & Unknown exposure (never coerced to $0)
    const expLines = [];
    for (const [curr, amt] of Object.entries(rep.pending_estimates_by_currency || {})) {
      expLines.push(`<div class="finance-line"><span class="finance-key">Pending estimate (${escapeHtml(curr)})</span><span class="finance-amount tabular">${escapeHtml(formatMoney(curr, amt))}</span></div>`);
    }
    for (const [curr, amt] of Object.entries(rep.unknown_exposure_by_currency || {})) {
      expLines.push(`<div class="finance-line"><span class="finance-key">Unknown exposure (${escapeHtml(curr)})</span><span class="finance-amount finance-amount-amber tabular">${escapeHtml(formatMoney(curr, amt))}</span></div>`);
    }
    for (const [unit, amt] of Object.entries(rep.provider_credits_estimated_by_unit || {})) {
      expLines.push(`<div class="finance-line"><span class="finance-key">Estimated credits (${escapeHtml(unit)})</span><span class="finance-amount tabular">${escapeHtml(amt)}</span></div>`);
    }
    if (Number(rep.unknown_usage_events_count || 0) > 0) {
      expLines.push(`<div class="finance-line"><span class="finance-key">Unpriced usage events</span><span class="pill pill-review">${escapeHtml(rep.unknown_usage_events_count)} unknown</span></div>`);
    }
    exposureEl.innerHTML = expLines.length
      ? expLines.join('')
      : '<div class="empty-inline">No pending or unknown exposure.</div>';

    // Column 3: Cost per approved minute (STRICTLY N/A when 0 approved seconds)
    if (!rep.cost_per_approved_minute || !rep.cost_per_approved_minute.by_currency || Number(rep.approved_master_seconds || 0) <= 0) {
      perMinEl.innerHTML = `
        <div class="finance-hero-na">N/A</div>
        <div class="finance-note">${escapeHtml(rep.approved_master_seconds || 0)} approved master seconds</div>
      `;
    } else {
      const pmLines = Object.entries(rep.cost_per_approved_minute.by_currency).map(
        ([curr, vals]) => `
          <div class="finance-line">
            <span class="finance-key">${escapeHtml(curr)} actual / min</span>
            <span class="finance-amount tabular">${escapeHtml(formatMoney(curr, vals.actual_verified_per_minute))}</span>
          </div>
          <div class="finance-line">
            <span class="finance-key">${escapeHtml(curr)} projected / min</span>
            <span class="finance-amount tabular">${escapeHtml(formatMoney(curr, vals.projected_total_per_minute))}</span>
          </div>`
      );
      pmLines.push(`<div class="finance-note">${escapeHtml(rep.approved_master_minutes)} approved min (${escapeHtml(rep.approved_master_seconds)}s)</div>`);
      perMinEl.innerHTML = pmLines.join('');
    }
  }

  // ==========================================
  // VIEW 2: Take & Master Review Room
  // ==========================================
  bindReviewControls() {
    document.getElementById('reloadReviewBtn')?.addEventListener('click', () => this.loadReviewQueue());
    document.getElementById('runReleaseGateBtn')?.addEventListener('click', () => this.runReleaseGate());

    document.querySelectorAll('.bus-btn[data-bus]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeAudioBus = btn.dataset.bus;
        document.querySelectorAll('.bus-btn[data-bus]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        this.syncAudioBusPlayer();
      });
    });

    document.getElementById('forensicV1Select')?.addEventListener('change', () => this.renderForensicComparison());
    document.getElementById('forensicV2Select')?.addEventListener('change', () => this.renderForensicComparison());

    document.getElementById('btnApproveTake')?.addEventListener('click', () => this.submitApproval('take', 'APPROVED'));
    document.getElementById('btnApproveMaster')?.addEventListener('click', () => this.submitApproval('master', 'APPROVED'));
    document.getElementById('btnRequestRetake')?.addEventListener('click', () => this.submitApproval('take', 'REQUEST_RETAKE'));
    document.getElementById('btnRejectItem')?.addEventListener('click', () => {
      const scope = this.selectedReviewItem?.kind === 'episode' ? 'master' : 'take';
      this.submitApproval(scope, 'REJECTED');
    });
  }

  async loadReviewQueue() {
    const { ok, data } = await this.apiFetch('/api/v31/review/queue');
    if (!ok || !data.ok) return;
    this.reviewData = data;
    this.renderReviewQueue();
  }

  renderReviewQueue() {
    const episodes = this.reviewData.episodes || [];
    const takes = this.reviewData.takes || [];
    document.getElementById('reviewQueueCount').textContent = `${episodes.length + takes.length} items`;

    const epList = document.getElementById('reviewEpisodesList');
    if (!episodes.length) {
      epList.innerHTML = '<div class="empty-inline">No episode manifests yet.</div>';
    } else {
      epList.innerHTML = episodes
        .map((ep) => {
          const selected = this.selectedReviewItem?.kind === 'episode' && this.selectedReviewItem.id === ep.episode_id;
          return `
            <button type="button" class="queue-item ${selected ? 'selected' : ''}" data-select-kind="episode" data-select-id="${escapeHtml(ep.episode_id)}">
              <div class="queue-item-head">
                <span>${escapeHtml(ep.episode_id)}</span>
                <span class="pill ${pillClassForVerdict(ep.status)}">${escapeHtml(ep.status)}</span>
              </div>
              <div class="queue-item-sub">Rev ${escapeHtml(ep.manifest_revision)} ${escapeHtml(formatShortHash(ep.master_sha256))}</div>
            </button>`;
        })
        .join('');
    }

    const takeList = document.getElementById('reviewTakesList');
    if (!takes.length) {
      takeList.innerHTML = '<div class="empty-inline">No takes in queue.</div>';
    } else {
      takeList.innerHTML = takes
        .map((t) => {
          const selected = this.selectedReviewItem?.kind === 'take' && this.selectedReviewItem.id === t.take_id;
          return `
            <button type="button" class="queue-item ${selected ? 'selected' : ''}" data-select-kind="take" data-select-id="${escapeHtml(t.take_id)}">
              <div class="queue-item-head">
                <span>${escapeHtml(t.shot_id)} (${escapeHtml(t.take_id)})</span>
                <span class="pill ${pillClassForVerdict(t.approval_status)}">${escapeHtml(t.approval_status)}</span>
              </div>
              <div class="queue-item-sub">${escapeHtml(t.episode_id || 'Unassigned')} ${escapeHtml(formatShortHash(t.sha256))}</div>
            </button>`;
        })
        .join('');
    }

    document.querySelectorAll('[data-select-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectReviewItem(btn.dataset.selectKind, btn.dataset.selectId);
      });
    });

    // Populate forensic V1/V2 dropdowns
    const v1Sel = document.getElementById('forensicV1Select');
    const v2Sel = document.getElementById('forensicV2Select');
    if (v1Sel && v2Sel) {
      const optionsHtml = takes.length
        ? takes.map((t) => `<option value="${escapeHtml(t.take_id)}">${escapeHtml(t.shot_id)} / ${escapeHtml(t.take_id)}</option>`).join('')
        : '<option value="">No takes</option>';
      v1Sel.innerHTML = optionsHtml;
      v2Sel.innerHTML = optionsHtml;
      if (takes.length >= 2) {
        v1Sel.value = takes[1].take_id;
        v2Sel.value = takes[0].take_id;
      } else if (takes.length === 1) {
        v1Sel.value = takes[0].take_id;
        v2Sel.value = takes[0].take_id;
      }
      this.renderForensicComparison();
    }

    // Auto-select first available item if none selected yet
    if (!this.selectedReviewItem) {
      if (takes.length) this.selectReviewItem('take', takes[0].take_id);
      else if (episodes.length) this.selectReviewItem('episode', episodes[0].episode_id);
    } else {
      this.selectReviewItem(this.selectedReviewItem.kind, this.selectedReviewItem.id);
    }
  }

  selectReviewItem(kind, id) {
    const item =
      kind === 'episode'
        ? (this.reviewData.episodes || []).find((e) => e.episode_id === id)
        : (this.reviewData.takes || []).find((t) => t.take_id === id);

    if (!item) return;
    this.selectedReviewItem = { kind, id, item };

    document.querySelectorAll('[data-select-kind]').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.selectKind === kind && btn.dataset.selectId === id);
    });

    const titleEl = document.getElementById('reviewItemTitle');
    const hashEl = document.getElementById('reviewItemHash');
    const badgesEl = document.getElementById('reviewItemBadges');

    const hash = kind === 'episode' ? item.master_sha256 : item.sha256;
    titleEl.textContent = kind === 'episode' ? `Episode master: ${item.episode_id}` : `Take: ${item.shot_id} (${item.take_id})`;
    hashEl.textContent = `SHA-256: ${hash || 'Not computed yet'}`;

    const pills = [];
    if (kind === 'episode') {
      pills.push(`<span class="pill ${pillClassForVerdict(item.status)}">${escapeHtml(item.status)}</span>`);
    } else {
      pills.push(`<span class="pill ${pillClassForVerdict(item.approval_status)}">${escapeHtml(item.approval_status)}</span>`);
      if (item.technical_verdict) pills.push(`<span class="pill ${pillClassForVerdict(item.technical_verdict)}">Tech: ${escapeHtml(item.technical_verdict)}</span>`);
      if (item.semantic_verdict) pills.push(`<span class="pill ${pillClassForVerdict(item.semantic_verdict)}">Semantic: ${escapeHtml(item.semantic_verdict)}</span>`);
    }
    badgesEl.innerHTML = pills.join('');

    // Pre-fill Sign-Off bar bindings
    document.getElementById('signoffEpisodeId').value = item.episode_id || '';
    document.getElementById('signoffSubjectId').value = kind === 'episode' ? item.episode_id : item.take_id;
    document.getElementById('signoffSubjectHash').value = hash || '';

    // Media preview (mounted dynamically only when media is bound)
    const mountEl = document.getElementById('primaryMediaMount');
    const placeholderEl = document.getElementById('primaryMediaPlaceholder');
    const mediaUrl = kind === 'episode' ? item.master_media_url : item.media_url;
    const sheetUrl = item.contact_sheet_url;

    mountEl.innerHTML = '';
    mountEl.hidden = true;
    placeholderEl.hidden = false;

    if (mediaUrl && /\.(mp4|webm|mov)(?:$|\?)/i.test(decodeURIComponent(mediaUrl))) {
      const videoEl = document.createElement('video');
      videoEl.controls = true;
      videoEl.preload = 'metadata';
      videoEl.src = mediaUrl;
      if (sheetUrl) videoEl.poster = sheetUrl;
      mountEl.appendChild(videoEl);
      mountEl.hidden = false;
      placeholderEl.hidden = true;
    } else if (sheetUrl || (mediaUrl && /\.(png|jpe?g|webp)(?:$|\?)/i.test(decodeURIComponent(mediaUrl)))) {
      const imgEl = document.createElement('img');
      imgEl.alt = 'Contact sheet preview';
      imgEl.src = sheetUrl || mediaUrl;
      mountEl.appendChild(imgEl);
      mountEl.hidden = false;
      placeholderEl.hidden = true;
    }

    this.syncAudioBusPlayer();
    this.renderQaChecks(item.qa_checks || []);
  }

  syncAudioBusPlayer() {
    const audioEl = document.getElementById('reviewAudioPlayer');
    const metaEl = document.getElementById('audioBusMeta');
    const buses = this.selectedReviewItem?.item?.audio_buses || {};
    const url = buses[this.activeAudioBus] || null;
    if (url) {
      audioEl.src = url;
      metaEl.textContent = `Auditioning ${this.activeAudioBus} bus via ${url}`;
    } else {
      audioEl.removeAttribute('src');
      audioEl.load();
      metaEl.textContent = `No ${this.activeAudioBus} audio stem bound for this selection.`;
    }
  }

  renderForensicComparison() {
    const takes = this.reviewData.takes || [];
    const renderSlot = (selectId, metaId) => {
      const id = document.getElementById(selectId)?.value;
      const metaEl = document.getElementById(metaId);
      const t = takes.find((x) => x.take_id === id);
      if (!t) {
        metaEl.textContent = 'No take selected.';
        return;
      }
      metaEl.innerHTML = `
        <div><strong>${escapeHtml(t.shot_id)}</strong> (${escapeHtml(t.take_id)})</div>
        <div class="mono-code">SHA: ${escapeHtml(formatShortHash(t.sha256))}</div>
        <div class="pill-group">
          <span class="pill ${pillClassForVerdict(t.technical_verdict || 'PENDING')}">Tech: ${escapeHtml(t.technical_verdict || 'PENDING')}</span>
          <span class="pill ${pillClassForVerdict(t.semantic_verdict || 'PENDING')}">Semantic: ${escapeHtml(t.semantic_verdict || 'PENDING')}</span>
          <span class="pill ${pillClassForVerdict(t.approval_status)}">${escapeHtml(t.approval_status)}</span>
        </div>
        <div class="mono-code">QC rev ${escapeHtml(t.qc_revision ?? 0)} updated ${escapeHtml(formatTimestamp(t.updated_at))}</div>
      `;
    };
    renderSlot('forensicV1Select', 'forensicV1Meta');
    renderSlot('forensicV2Select', 'forensicV2Meta');
  }

  renderQaChecks(checks) {
    const countEl = document.getElementById('qaChecksCount');
    const body = document.getElementById('qaChecksTableBody');
    countEl.textContent = `${checks.length} checks`;
    if (!checks.length) {
      body.innerHTML = '<tr><td colspan="5" class="table-empty">No QA checks recorded for this selection.</td></tr>';
      return;
    }
    body.innerHTML = checks
      .map(
        (c) => `
        <tr>
          <td class="mono-code">${escapeHtml(c.check_id)}</td>
          <td>${escapeHtml(c.execution_status)}</td>
          <td><span class="pill ${pillClassForVerdict(c.verdict)}">${escapeHtml(c.verdict || 'PENDING')}</span></td>
          <td>${escapeHtml(c.severity || 'major')}</td>
          <td class="mono-code">${escapeHtml((c.reason_codes || []).join(', ') || 'None')}</td>
        </tr>`
      )
      .join('');
  }

  async submitApproval(subjectType, decision) {
    const episode_id = document.getElementById('signoffEpisodeId').value.trim();
    const subject_id = document.getElementById('signoffSubjectId').value.trim();
    const subject_hash = document.getElementById('signoffSubjectHash').value.trim();
    const reason = document.getElementById('signoffReason').value.trim();

    if (!subject_id || !subject_hash) {
      this.showInlineFeedback('signoffFeedback', 'Subject ID and 64-character SHA-256 hash are required before signing.', 'review');
      return;
    }

    const payload = {
      subject_type: subjectType,
      subject_id,
      take_id: subjectType === 'take' ? subject_id : undefined,
      episode_id: episode_id || undefined,
      subject_hash,
      master_sha256: subjectType === 'master' ? subject_hash : undefined,
      decision,
      actor_id: this.session?.actor_id || 'tony',
      reason: reason || `${decision} via Control Room Human Pin`,
    };

    const res = await this.apiFetch('/api/v31/review/approvals', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (res.ok && res.data.ok) {
      const apr = res.data.approval;
      this.showInlineFeedback(
        'signoffFeedback',
        `Signed ${apr.decision} (${apr.approval_id}) — HMAC verified: ${res.data.hmac_verified} — policy ${apr.policy_version}.`,
        apr.decision === 'APPROVED' ? 'pass' : 'review'
      );
      this.toast(`Human Pin recorded: ${apr.decision}`);
      await this.loadReviewQueue();
      await this.loadDashboard();
    } else {
      this.showInlineFeedback(
        'signoffFeedback',
        `Approval rejected (${res.status} ${res.data?.error || 'ERROR'}): ${res.data?.message || res.data?.reason || 'Failed'}`,
        'fail'
      );
    }
  }

  async runReleaseGate() {
    const episode_id = document.getElementById('signoffEpisodeId').value.trim() || this.reviewData.episodes?.[0]?.episode_id || '';
    const verdictPill = document.getElementById('releaseVerdictPill');
    const bodyEl = document.getElementById('releaseGateBody');

    verdictPill.textContent = 'Evaluating';
    verdictPill.className = 'pill pill-review';

    const res = await this.apiFetch('/api/v31/release-check', {
      method: 'POST',
      body: JSON.stringify({ episode_id }),
    });

    const data = res.data || {};
    const verdict = data.verdict || 'BLOCKED';
    verdictPill.textContent = `${verdict} (exit ${data.exit_code ?? 4})`;
    verdictPill.className = `pill ${pillClassForVerdict(verdict)}`;

    if (data.release_manifest) {
      const rm = data.release_manifest;
      bodyEl.innerHTML = `
        <div class="manifest-kv"><span class="field-label">Release ID</span><span class="mono-code">${escapeHtml(rm.release_id)}</span></div>
        <div class="manifest-kv"><span class="field-label">Manifest hash</span><span class="mono-code">${escapeHtml(rm.manifest_hash)}</span></div>
        <div class="manifest-kv"><span class="field-label">Master SHA-256</span><span class="mono-code">${escapeHtml(rm.master_sha256)}</span></div>
        <div class="manifest-kv"><span class="field-label">Policy hash</span><span class="mono-code">${escapeHtml(rm.policy_hash)}</span></div>
        <div class="manifest-kv"><span class="field-label">Human approval</span><span class="mono-code">${escapeHtml(rm.human_approval_id || 'None')}</span></div>
      `;
    } else {
      const reasons = (data.reasons || data.reason_codes || []).join(', ') || data.message || 'Gate did not pass.';
      bodyEl.innerHTML = `
        <div class="manifest-kv"><span class="field-label">Verdict</span><span class="pill ${pillClassForVerdict(verdict)}">${escapeHtml(verdict)}</span></div>
        <div class="manifest-kv"><span class="field-label">Policy</span><span class="mono-code">${escapeHtml(data.policy_version || 'pilot-1080p-v1')}</span></div>
        <div class="manifest-kv"><span class="field-label">Reasons</span><span class="mono-code">${escapeHtml(reasons)}</span></div>
      `;
    }

    if (Array.isArray(data.checks) && data.checks.length) {
      this.renderQaChecks(data.checks);
    }
  }

  // ==========================================
  // VIEW 3: Series & World State
  // ==========================================
  bindSeriesControls() {
    document.getElementById('seriesSelect')?.addEventListener('change', () => this.renderSeriesView());

    document.getElementById('addOverrideForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const episode_id = document.getElementById('ovrEpisodeId').value.trim();
      const target_type = document.getElementById('ovrTargetType').value;
      const target_id = document.getElementById('ovrTargetId').value.trim();
      const reason = document.getElementById('ovrReason').value.trim();
      const series_id = document.getElementById('seriesSelect')?.value || null;

      const res = await this.apiFetch('/api/v31/series/overrides', {
        method: 'POST',
        body: JSON.stringify({ series_id, episode_id, target_type, target_id, locked: true, reason }),
      });
      if (res.ok && res.data.ok) {
        this.toast(`Locked ${target_type} ${target_id} on ${episode_id}`);
        document.getElementById('ovrTargetId').value = '';
        await this.loadSeries();
      } else {
        this.toast(res.data?.message || 'Failed to save override');
      }
    });
  }

  async loadSeries() {
    const { ok, data } = await this.apiFetch('/api/v31/series');
    if (!ok || !data.ok) return;
    this.seriesData = data;
    this.renderSeriesView();
  }

  renderSeriesView() {
    const seriesList = this.seriesData.series || [];
    const episodes = this.seriesData.episodes || [];
    const overrides = this.seriesData.overrides || [];
    const staleItems = this.seriesData.stale_items || [];

    const sel = document.getElementById('seriesSelect');
    const prev = sel.value;
    sel.innerHTML = seriesList.length
      ? seriesList.map((s) => `<option value="${escapeHtml(s.series_id)}">${escapeHtml(s.title || s.series_id)} (canon rev ${escapeHtml(s.canon_revision)})</option>`).join('')
      : '<option value="">No series in SQLite</option>';
    if (prev && seriesList.some((s) => s.series_id === prev)) sel.value = prev;

    const stalePill = document.getElementById('staleCountPill');
    stalePill.textContent = `${staleItems.length} stale`;
    stalePill.className = `pill ${staleItems.length > 0 ? 'pill-review' : 'pill-pass'}`;

    // Episodes canon pinning table
    const epBody = document.getElementById('seriesEpisodesTableBody');
    if (!episodes.length) {
      epBody.innerHTML = '<tr><td colspan="6" class="table-empty">No episode manifests registered in series store.</td></tr>';
    } else {
      epBody.innerHTML = episodes
        .map(
          (ep) => `
          <tr>
            <td class="mono-code">${escapeHtml(ep.episode_id)}</td>
            <td class="mono-code">${escapeHtml(ep.series_id || 'Unassigned')}</td>
            <td><span class="pill ${pillClassForVerdict(ep.status)}">${escapeHtml(ep.status)}</span></td>
            <td class="tabular">rev ${escapeHtml(ep.pinned_canon_revision)}</td>
            <td class="tabular">rev ${escapeHtml(ep.latest_canon_revision)}</td>
            <td><span class="pill ${ep.canon_stale ? 'pill-review' : 'pill-pass'}">${ep.canon_stale ? 'STALE' : 'FRESH'}</span></td>
          </tr>`
        )
        .join('');
    }

    // 3-Column World State Diff
    const activeSeries = seriesList.find((s) => s.series_id === sel.value) || seriesList[0] || null;
    const diffRows = activeSeries?.world_state_diff || [];
    const diffBody = document.getElementById('worldDiffTableBody');
    if (!diffRows.length) {
      diffBody.innerHTML = '<tr><td colspan="5" class="table-empty">No world state facts recorded for this series.</td></tr>';
    } else {
      diffBody.innerHTML = diffRows
        .map((row) => {
          const obsText = (row.observed_candidates || []).length
            ? row.observed_candidates.map((o) => formatFactValue(o.value ?? o.observed_value ?? o)).join(', ')
            : '—';
          return `
            <tr>
              <td class="mono-code">${escapeHtml(row.key)}</td>
              <td>${escapeHtml(formatFactValue(row.declared))}</td>
              <td>${escapeHtml(obsText)}</td>
              <td>${escapeHtml(formatFactValue(row.approved))}</td>
              <td><span class="pill ${pillClassForVerdict(row.status)}">${escapeHtml(row.status)}</span></td>
            </tr>`;
        })
        .join('');
    }

    // Director Overrides Table with accessible role="switch"
    const ovrBody = document.getElementById('overridesTableBody');
    if (!overrides.length) {
      ovrBody.innerHTML = '<tr><td colspan="6" class="table-empty">No director overrides locked yet.</td></tr>';
    } else {
      ovrBody.innerHTML = overrides
        .map(
          (o) => `
          <tr>
            <td class="mono-code">${escapeHtml(o.episode_id)}</td>
            <td class="mono-code">${escapeHtml(o.target_id)}</td>
            <td>${escapeHtml(o.target_type)}</td>
            <td>${escapeHtml(o.locked_by)}</td>
            <td>${escapeHtml(o.reason || '—')}</td>
            <td>
              <button
                type="button"
                class="switch-control"
                role="switch"
                aria-checked="${o.locked ? 'true' : 'false'}"
                aria-label="Toggle lock for ${escapeHtml(o.target_id)}"
                data-ovr-episode="${escapeHtml(o.episode_id)}"
                data-ovr-type="${escapeHtml(o.target_type)}"
                data-ovr-target="${escapeHtml(o.target_id)}"
                data-ovr-series="${escapeHtml(o.series_id || '')}"
                data-ovr-locked="${o.locked ? 'true' : 'false'}"
              >
                <span class="switch-thumb"></span>
              </button>
            </td>
          </tr>`
        )
        .join('');

      ovrBody.querySelectorAll('[role="switch"]').forEach((sw) => {
        sw.addEventListener('click', async () => {
          const nextLocked = sw.dataset.ovrLocked !== 'true';
          const res = await this.apiFetch('/api/v31/series/overrides', {
            method: 'POST',
            body: JSON.stringify({
              series_id: sw.dataset.ovrSeries || null,
              episode_id: sw.dataset.ovrEpisode,
              target_type: sw.dataset.ovrType,
              target_id: sw.dataset.ovrTarget,
              locked: nextLocked,
              reason: nextLocked ? 'Re-locked by director' : 'Unlocked by director',
            }),
          });
          if (res.ok && res.data.ok) {
            await this.loadSeries();
            this.toast(`${sw.dataset.ovrTarget} ${nextLocked ? 'locked' : 'unlocked'}`);
          }
        });
      });
    }
  }

  // ==========================================
  // VIEW 4: Novel-to-Film Adaptation
  // ==========================================
  bindAdaptationControls() {
    document.getElementById('loadSampleStoryBtn')?.addEventListener('click', () => {
      document.getElementById('adaptTitle').value = 'Lantern Harbor';
      document.getElementById('adaptSourceText').value = [
        'Minh stood at the wooden pier before dawn while the harbor fog concealed the patrol boat.',
        'Linh arrived carrying the brass compass her grandfather hid inside the lighthouse ledger.',
        'At noon, Captain Tran inspected the docks, unaware that the compass had already changed hands at sunrise.',
      ].join('\n\n');
    });

    document.getElementById('adaptationForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = document.getElementById('adaptTitle').value.trim() || 'Untitled Adaptation';
      const fidelity_mode = document.getElementById('adaptFidelity').value;
      const target_episodes = Number(document.getElementById('adaptEpisodes').value || 1);
      const text = document.getElementById('adaptSourceText').value.trim();

      if (!text) {
        this.showInlineFeedback('adaptationNotice', 'Paste source story prose before previewing adaptation.', 'review');
        return;
      }

      const res = await this.apiFetch('/api/v31/adaptation/preview', {
        method: 'POST',
        body: JSON.stringify({ title, fidelity_mode, target_episodes, text }),
      });

      if (!res.ok || !res.data.ok) {
        this.showInlineFeedback('adaptationNotice', res.data?.message || 'Adaptation preview failed.', 'fail');
        return;
      }

      this.renderAdaptationPreview(res.data);
    });
  }

  renderAdaptationPreview(data) {
    const enginePill = document.getElementById('adaptationEnginePill');
    enginePill.textContent = data.available === false ? 'Structural preview' : 'Film-Core engine';
    enginePill.className = `pill ${data.available === false ? 'pill-review' : 'pill-pass'}`;

    if (data.message) {
      this.showInlineFeedback('adaptationNotice', data.message, 'review');
    } else {
      document.getElementById('adaptationNotice').hidden = true;
    }

    document.getElementById('adaptationResults').hidden = false;

    const sg = data.story_graph || {};
    const chars = sg.characters || [];
    document.getElementById('adaptCharactersBody').innerHTML = chars.length
      ? chars
          .map(
            (c) => `
            <tr>
              <td class="mono-code">${escapeHtml(c.character_id || c.id || '—')}</td>
              <td><strong>${escapeHtml(c.canonical_name || c.name || 'Unnamed')}</strong></td>
              <td>${escapeHtml(c.role || (Array.isArray(c.aliases) && c.aliases.length ? c.aliases.join(', ') : 'character'))}</td>
            </tr>`
          )
          .join('')
      : '<tr><td colspan="3" class="table-empty">No characters extracted.</td></tr>';

    const facts = sg.knowledge_facts || [];
    document.getElementById('adaptFactsBody').innerHTML = facts.length
      ? facts
          .map(
            (f) => `
            <tr>
              <td>${escapeHtml(f.fact || f.statement || f.summary || f.description || JSON.stringify(f))}</td>
              <td class="tabular">${escapeHtml(f.introduced_at_story_time ?? f.story_time_order ?? f.story_time ?? f.source_event_id ?? '—')}</td>
              <td class="tabular">${escapeHtml(f.revealed_at_screen_order ?? f.screen_order ?? f.reveal_event_id ?? '—')}</td>
            </tr>`
          )
          .join('')
      : '<tr><td colspan="3" class="table-empty">No knowledge facts extracted.</td></tr>';

    const events = sg.events || [];
    document.getElementById('adaptEventsBody').innerHTML = events.length
      ? events
          .map(
            (ev, idx) => `
            <tr>
              <td class="mono-code">${escapeHtml(ev.event_id || ev.id || '—')}</td>
              <td class="tabular">${escapeHtml(ev.story_time_index ?? ev.story_time_order ?? ev.story_time ?? (idx + 1))}</td>
              <td class="tabular">${escapeHtml(ev.screen_order_index ?? ev.screen_order ?? (idx + 1))}</td>
              <td class="mono-code">${escapeHtml(ev.episode_id || `EP${String(ev.episode_index || 1).padStart(2, '0')}`)}</td>
              <td>${escapeHtml(ev.summary || ev.title || ev.description || '')}</td>
            </tr>`
          )
          .join('')
      : '<tr><td colspan="5" class="table-empty">No events extracted.</td></tr>';

    const decisions = data.adaptation_brief?.decisions || [];
    document.getElementById('adaptDecisionsList').innerHTML = decisions.length
      ? decisions
          .map(
            (d) => `
            <div class="decision-row">
              <strong>${escapeHtml(d.action || d.kind || d.decision_id)}</strong> (${escapeHtml(d.target_event_id || d.event_id || d.mode || 'plan')}): ${escapeHtml(d.rationale || d.reason || JSON.stringify(d))}
            </div>`
          )
          .join('')
      : '<div class="empty-inline">No adaptation decisions logged.</div>';

    document.getElementById('adaptScreenplayPre').textContent = data.screenplay_fountain || '';

    const shots = data.shot_plan || [];
    document.getElementById('adaptShotPlanBody').innerHTML = shots.length
      ? shots
          .map(
            (s) => `
            <tr>
              <td class="mono-code">${escapeHtml(s.shot_id)}</td>
              <td class="mono-code">${escapeHtml(s.episode_id || data.compiled?.episode_id || 'EP01')}</td>
              <td>${escapeHtml(s.camera || s.camera_move || s.shot_type || 'Standard')}</td>
              <td>${escapeHtml(s.visual_brief || s.visual_prompt || s.prompt || s.action || s.description || '')}</td>
            </tr>`
          )
          .join('')
      : '<tr><td colspan="4" class="table-empty">No shots compiled.</td></tr>';
  }

  // ==========================================
  // VIEW 5: Jobs & Recovery Queue
  // ==========================================
  bindJobsControls() {
    document.getElementById('jobsStatusFilter')?.addEventListener('change', () => this.loadJobs());
    document.getElementById('reloadJobsBtn')?.addEventListener('click', () => this.loadJobs());

    document.querySelectorAll('.state-chip[data-filter-status]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const sel = document.getElementById('jobsStatusFilter');
        if (!sel) return;
        sel.value = sel.value === chip.dataset.filterStatus ? '' : chip.dataset.filterStatus;
        this.loadJobs();
      });
    });
  }

  async loadJobs() {
    const status = document.getElementById('jobsStatusFilter')?.value || '';
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    const { ok, data } = await this.apiFetch(`/api/v31/jobs${qs}`);
    if (!ok || !data.ok) return;
    this.jobsData = data;
    this.renderJobs(data);
  }

  renderJobs(data) {
    const counts = data.counts_by_state || {};
    document.getElementById('cntWaitAssets').textContent = String(counts.WAIT_ASSETS || 0);
    document.getElementById('cntUnknown').textContent = String(counts.UNKNOWN || 0);
    document.getElementById('cntReviewRequired').textContent = String(counts.REVIEW_REQUIRED || 0);
    document.getElementById('cntBlocked').textContent = String(counts.BLOCKED || 0);

    const jobs = data.jobs || [];
    document.getElementById('jobsVisibleCount').textContent = `${jobs.length} jobs`;
    const body = document.getElementById('jobsTableBody');
    if (!jobs.length) {
      body.innerHTML = '<tr><td colspan="8" class="table-empty">No generation jobs match this filter.</td></tr>';
      return;
    }

    body.innerHTML = jobs
      .map(
        (j) => `
        <tr>
          <td class="mono-code">${escapeHtml(j.job_id)}</td>
          <td><strong>${escapeHtml(j.shot_id)}</strong><div class="mono-code">${escapeHtml(j.take_id)}</div></td>
          <td><span class="pill ${pillClassForVerdict(j.status)}">${escapeHtml(j.status)}</span></td>
          <td class="mono-code">${escapeHtml(j.account_id)}<div class="mono-sub">${escapeHtml(j.profile_id || 'Unleased')}</div></td>
          <td class="tabular mono-code">${escapeHtml(j.lease_epoch)}</td>
          <td class="mono-code">${escapeHtml(j.budget_reservation_id || 'None')}</td>
          <td>${escapeHtml(j.error_code || j.error_message || '—')}</td>
          <td class="mono-code">${escapeHtml(formatTimestamp(j.updated_at))}</td>
        </tr>`
      )
      .join('');
  }

  // ==========================================
  // VIEW 6: Pipeline Orchestrator (V3.4)
  // ==========================================
  bindPipelineControls() {
    const presetSel = document.getElementById('pipePresetSelect');
    const syncPresetFields = () => {
      const preset = presetSel?.value || 'novel_to_film_offline';
      const needsNovel = preset === 'novel_to_film_offline' || preset === 'full_film_pipeline';
      const needsPostprod = preset === 'episode_postprod_qa' || preset === 'full_film_pipeline';
      const novelBox = document.getElementById('pipeNovelFields');
      const rightsBox = document.getElementById('pipeRightsField');
      const postBox = document.getElementById('pipePostprodFields');
      if (novelBox) novelBox.hidden = !needsNovel;
      if (rightsBox) rightsBox.hidden = !needsNovel;
      if (postBox) postBox.hidden = !needsPostprod;

      const stageList = this.pipelinesData.presets?.[preset];
      const countPill = document.getElementById('pipePresetStageCount');
      if (countPill && Array.isArray(stageList)) {
        countPill.textContent = `${stageList.length} stages`;
      }
    };

    presetSel?.addEventListener('change', syncPresetFields);
    syncPresetFields();

    document.getElementById('pipeLoadSampleBtn')?.addEventListener('click', () => {
      document.getElementById('pipeTitle').value = 'Lantern Harbor';
      document.getElementById('pipeSourceText').value = [
        '# Chapter 1: Before Dawn',
        '',
        'Minh stood at the wooden pier before dawn while the harbor fog concealed the patrol boat.',
        'Linh arrived carrying the brass compass her grandfather hid inside the lighthouse ledger.',
        '',
        '# Chapter 2: Sunrise at the Docks',
        '',
        'At noon, Captain Tran inspected the docks, unaware that the compass had already changed hands at sunrise.',
      ].join('\n');
      this.toast('Loaded sample story excerpt into pipeline form.');
    });

    document.getElementById('pipeRefreshBtn')?.addEventListener('click', () => {
      this.loadPipelines();
      this.loadDownloaderStatus();
    });

    document.getElementById('pipeStatusFilter')?.addEventListener('change', () => this.loadPipelines());

    document.getElementById('pipeRecoverBtn')?.addEventListener('click', async () => {
      const res = await this.apiFetch('/api/v31/pipelines/recover', {
        method: 'POST',
        body: JSON.stringify({ target_status: 'PAUSED' }),
      });
      if (res.ok && res.data.ok) {
        const cnt = Number(res.data.recovered_count || 0);
        this.showInlineFeedback(
          'pipeFormFeedback',
          cnt > 0
            ? `Recovered ${cnt} interrupted pipeline run(s) back to PAUSED.`
            : 'No interrupted RUNNING pipelines required crash recovery.',
          cnt > 0 ? 'review' : 'pass'
        );
        this.toast(`Crash recovery sweep complete (${cnt} recovered).`);
        await this.loadPipelines();
      } else {
        this.showInlineFeedback(
          'pipeFormFeedback',
          `Recovery rejected (${res.status} ${res.data?.code || res.data?.error || 'ERROR'}): ${res.data?.message || 'Failed'}`,
          'fail'
        );
      }
    });

    document.getElementById('pipelineStartForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pipeline_type = document.getElementById('pipePresetSelect').value;
      const project_id = document.getElementById('pipeProjectId').value.trim();
      const episode_id = document.getElementById('pipeEpisodeId').value.trim();
      const idempotency_key = document.getElementById('pipeIdempotencyKey').value.trim() || undefined;

      const input = {};
      if (pipeline_type === 'novel_to_film_offline' || pipeline_type === 'full_film_pipeline') {
        const text = document.getElementById('pipeSourceText').value.trim();
        if (!text) {
          this.showInlineFeedback('pipeFormFeedback', 'Paste story text or click Load sample story before starting a novel pipeline.', 'review');
          return;
        }
        input.title = document.getElementById('pipeTitle').value.trim() || 'Untitled Adaptation';
        input.rights_status = document.getElementById('pipeRightsStatus').value;
        input.fidelity_mode = document.getElementById('pipeFidelity').value;
        input.target_episodes = Number(document.getElementById('pipeTargetEpisodes').value || 1);
        input.text = text;
      }
      if (pipeline_type === 'episode_postprod_qa' || pipeline_type === 'full_film_pipeline') {
        const project_dir = document.getElementById('pipeProjectDir').value.trim();
        const manifest_path = document.getElementById('pipeManifestPath').value.trim();
        if (project_dir) input.project_dir = project_dir;
        if (manifest_path) input.manifest_path = manifest_path;
      }

      const startBtn = document.getElementById('pipeStartBtn');
      if (startBtn) startBtn.disabled = true;
      try {
        const res = await this.apiFetch('/api/v31/pipelines/start', {
          method: 'POST',
          body: JSON.stringify({
            project_id,
            episode_id,
            pipeline_type,
            idempotency_key,
            input,
            auto_run: true,
          }),
        });

        if (!res.ok || !res.data.ok) {
          this.showInlineFeedback(
            'pipeFormFeedback',
            `Start rejected (${res.status} ${res.data?.code || res.data?.error || 'ERROR'}): ${res.data?.message || 'Failed'}`,
            'fail'
          );
          return;
        }

        const run = res.data.run;
        this.selectedPipelineRunId = run.run_id;
        this.selectedPipelineDetail = {
          run,
          steps: res.data.steps || [],
          events: [],
          context: res.data.context || run.context || {},
          checkpoint_version: run.checkpoint_version,
        };
        this.showInlineFeedback(
          'pipeFormFeedback',
          `Pipeline ${run.run_id} stopped at ${run.status} (checkpoint v${run.checkpoint_version}).`,
          run.status === 'COMPLETED' ? 'pass' : run.status === 'AWAITING_HUMAN_PIN' || run.status === 'PAUSED' ? 'review' : 'fail'
        );
        this.toast(`Pipeline ${run.pipeline_type}: ${run.status}`);
        await this.loadPipelines();
      } finally {
        if (startBtn) startBtn.disabled = false;
      }
    });

    document.getElementById('pipeBtnRun')?.addEventListener('click', () => this.runPipelineAction('run'));
    document.getElementById('pipeBtnStep')?.addEventListener('click', () => this.runPipelineAction('step'));
    document.getElementById('pipeBtnPause')?.addEventListener('click', () => this.runPipelineAction('pause'));
    document.getElementById('pipeBtnResume')?.addEventListener('click', () => this.runPipelineAction('resume'));
    document.getElementById('pipeBtnRetry')?.addEventListener('click', () => this.runPipelineAction('retry'));
    document.getElementById('pipeBtnCancel')?.addEventListener('click', () => this.runPipelineAction('cancel'));
    document.getElementById('pipeSignAndContinueBtn')?.addEventListener('click', () => this.signHumanPinAndContinue());
  }

  async loadPipelines() {
    const status = document.getElementById('pipeStatusFilter')?.value || '';
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    const { ok, data } = await this.apiFetch(`/api/v31/pipelines${qs}`);
    if (!ok || !data.ok) return;
    this.pipelinesData = data;

    const preset = document.getElementById('pipePresetSelect')?.value || 'novel_to_film_offline';
    const stageList = data.presets?.[preset];
    const countPill = document.getElementById('pipePresetStageCount');
    if (countPill && Array.isArray(stageList)) {
      countPill.textContent = `${stageList.length} stages`;
    }

    this.renderPipelineRunsList();

    const runs = data.runs || [];
    if (this.selectedPipelineRunId && runs.some((r) => r.run_id === this.selectedPipelineRunId)) {
      await this.loadPipelineDetail(this.selectedPipelineRunId);
    } else if (runs.length) {
      await this.loadPipelineDetail(runs[0].run_id);
    } else {
      this.selectedPipelineRunId = null;
      this.selectedPipelineDetail = null;
      this.renderPipelineDetail();
    }
  }

  renderPipelineRunsList() {
    const runs = this.pipelinesData.runs || [];
    const countEl = document.getElementById('pipeRunsCount');
    if (countEl) countEl.textContent = `${runs.length} runs`;

    const listEl = document.getElementById('pipeRunsList');
    if (!listEl) return;
    if (!runs.length) {
      listEl.innerHTML = '<div class="empty-inline">No pipeline runs match this filter.</div>';
      return;
    }

    listEl.innerHTML = runs
      .map((r) => {
        const selected = this.selectedPipelineRunId === r.run_id;
        return `
          <button type="button" class="queue-item ${selected ? 'selected' : ''}" data-select-pipeline="${escapeHtml(r.run_id)}">
            <div class="queue-item-head">
              <span>${escapeHtml(r.pipeline_type)}</span>
              <span class="pill ${pillClassForVerdict(r.status)}">${escapeHtml(r.status)}</span>
            </div>
            <div class="queue-item-sub">${escapeHtml(r.project_id)} / ${escapeHtml(r.episode_id)}</div>
            <div class="queue-item-sub">${escapeHtml(r.completed_steps ?? 0)}/${escapeHtml(r.total_steps ?? 0)} stages, v${escapeHtml(r.checkpoint_version)}</div>
          </button>`;
      })
      .join('');

    listEl.querySelectorAll('[data-select-pipeline]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.loadPipelineDetail(btn.dataset.selectPipeline);
      });
    });
  }

  async loadPipelineDetail(runId) {
    if (!runId) return;
    this.selectedPipelineRunId = runId;
    document.querySelectorAll('[data-select-pipeline]').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.selectPipeline === runId);
    });

    const { ok, data } = await this.apiFetch(`/api/v31/pipelines/${encodeURIComponent(runId)}`);
    if (!ok || !data.ok) return;
    this.selectedPipelineDetail = data;
    this.renderPipelineDetail();
  }

  renderPipelineDetail() {
    const detail = this.selectedPipelineDetail;
    const titleEl = document.getElementById('pipeDetailTitle');
    const metaEl = document.getElementById('pipeDetailMeta');
    const statusPill = document.getElementById('pipeDetailStatusPill');
    const cpPill = document.getElementById('pipeCheckpointPill');
    const stepperEl = document.getElementById('pipeStepperList');
    const pinBox = document.getElementById('pipeHumanPinBox');
    const pinSubjectsEl = document.getElementById('pipePinSubjectsList');

    const btnRun = document.getElementById('pipeBtnRun');
    const btnStep = document.getElementById('pipeBtnStep');
    const btnPause = document.getElementById('pipeBtnPause');
    const btnResume = document.getElementById('pipeBtnResume');
    const btnRetry = document.getElementById('pipeBtnRetry');
    const btnCancel = document.getElementById('pipeBtnCancel');

    if (!detail || !detail.run) {
      if (titleEl) titleEl.textContent = 'Select a pipeline run';
      if (metaEl) metaEl.textContent = 'Run ID and checkpoint version will appear here.';
      if (statusPill) {
        statusPill.textContent = 'Idle';
        statusPill.className = 'pill pill-neutral';
      }
      if (cpPill) cpPill.textContent = 'Checkpoint v0';
      if (stepperEl) stepperEl.innerHTML = '<li class="empty-inline">Select or start a pipeline run to inspect stage checkpoints.</li>';
      if (pinBox) pinBox.hidden = true;
      [btnRun, btnStep, btnPause, btnResume, btnRetry, btnCancel].forEach((b) => {
        if (b) b.disabled = true;
      });
      return;
    }

    const run = detail.run;
    const steps = detail.steps || [];
    const isTerminal = run.status === 'COMPLETED' || run.status === 'CANCELLED';

    if (titleEl) titleEl.textContent = `${run.pipeline_type}: ${run.project_id} / ${run.episode_id}`;
    if (metaEl) metaEl.textContent = `Run ${run.run_id} | stage ${run.current_stage || 'done'} | updated ${formatTimestamp(run.updated_at)}`;
    if (statusPill) {
      statusPill.textContent = run.status;
      statusPill.className = `pill ${pillClassForVerdict(run.status)}`;
    }
    if (cpPill) cpPill.textContent = `Checkpoint v${run.checkpoint_version}`;

    if (btnRun) btnRun.disabled = isTerminal || run.status === 'PAUSED' || run.status === 'AWAITING_HUMAN_PIN' || run.status === 'FAILED' || run.status === 'BLOCKED';
    if (btnStep) btnStep.disabled = isTerminal || run.status === 'PAUSED' || run.status === 'AWAITING_HUMAN_PIN' || run.status === 'FAILED' || run.status === 'BLOCKED';
    if (btnPause) btnPause.disabled = isTerminal || run.status === 'PAUSED';
    if (btnResume) btnResume.disabled = !['PAUSED', 'AWAITING_HUMAN_PIN', 'BLOCKED'].includes(run.status);
    if (btnRetry) btnRetry.disabled = !steps.some((s) => s.status === 'FAILED' || s.status === 'BLOCKED');
    if (btnCancel) btnCancel.disabled = isTerminal;

    // Prominent Human Pin Gate Sign-Off Panel
    const pinStep = steps.find((s) => s.stage_name === 'HUMAN_PIN_GATE' && s.status === 'AWAITING_HUMAN_PIN');
    const awaitingSubjects = Array.isArray(pinStep?.output?.awaiting_subjects) ? pinStep.output.awaiting_subjects : [];
    if (pinBox && pinSubjectsEl) {
      if (run.status === 'AWAITING_HUMAN_PIN' && awaitingSubjects.length > 0) {
        pinBox.hidden = false;
        pinSubjectsEl.innerHTML = awaitingSubjects
          .map(
            (subj) => `
            <div class="pin-subject-row">
              <div><strong>${escapeHtml(subj.subject_type || subj.scope || 'subject')}</strong> (${escapeHtml(subj.subject_id || run.episode_id)})</div>
              <div class="mono-code">SHA-256: ${escapeHtml(subj.subject_hash || 'Missing')}</div>
              <div class="mono-code">Episode: ${escapeHtml(subj.episode_id || run.episode_id)} | Policy: ${escapeHtml(formatShortHash(subj.policy_hash))}</div>
            </div>`
          )
          .join('');
      } else {
        pinBox.hidden = true;
        pinSubjectsEl.innerHTML = '';
      }
    }

    // Visual Stage Stepper
    if (stepperEl) {
      stepperEl.innerHTML = steps
        .map((st) => {
          const rowTone =
            st.status === 'SUCCEEDED'
              ? 'is-succeeded'
              : st.status === 'AWAITING_HUMAN_PIN'
                ? 'is-awaiting'
                : st.status === 'FAILED' || st.status === 'BLOCKED'
                  ? 'is-failed'
                  : '';
          const hashText = st.output_hash ? `Output ${formatShortHash(st.output_hash)}` : 'No output hash yet';
          const errLine = st.error_code || st.error_message
            ? `<div class="stepper-error">${escapeHtml(st.error_code || '')}${st.error_code && st.error_message ? ': ' : ''}${escapeHtml(st.error_message || '')}</div>`
            : '';
          return `
            <li class="stepper-row ${rowTone}">
              <span class="stepper-index tabular">${escapeHtml(Number(st.stage_index) + 1)}</span>
              <div class="stepper-body">
                <div class="stepper-title">${escapeHtml(st.stage_name)}</div>
                <div class="stepper-meta">
                  <span class="tabular">Attempt ${escapeHtml(st.attempt_count)}/${escapeHtml(st.max_attempts)}</span>
                  <span class="mono-code">${escapeHtml(hashText)}</span>
                </div>
                ${errLine}
              </div>
              <div class="stepper-right">
                <span class="pill ${pillClassForVerdict(st.status)}">${escapeHtml(st.status)}</span>
                ${st.verdict ? `<span class="mono-sub">Verdict ${escapeHtml(st.verdict)}</span>` : ''}
              </div>
            </li>`;
        })
        .join('');
    }
  }

  async runPipelineAction(action) {
    const runId = this.selectedPipelineRunId;
    if (!runId) return;

    const payload = action === 'retry' ? { reset_attempts: false } : {};
    const res = await this.apiFetch(`/api/v31/pipelines/${encodeURIComponent(runId)}/${action}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (res.status >= 400) {
      this.showInlineFeedback(
        'pipeDetailFeedback',
        `Action ${action} rejected (${res.status} ${res.data?.code || res.data?.error || 'ERROR'}): ${res.data?.message || 'Failed'}`,
        'fail'
      );
      return;
    }

    const st = res.data?.run?.status || action;
    this.showInlineFeedback(
      'pipeDetailFeedback',
      `Action ${action} completed: run is now ${st} (checkpoint v${res.data?.checkpoint_version ?? res.data?.run?.checkpoint_version ?? '?'}).`,
      st === 'COMPLETED' || st === 'QUEUED' ? 'pass' : st === 'AWAITING_HUMAN_PIN' || st === 'PAUSED' ? 'review' : 'fail'
    );
    await this.loadPipelines();
  }

  async signHumanPinAndContinue() {
    const detail = this.selectedPipelineDetail;
    if (!detail || !detail.run) return;
    const run = detail.run;
    const pinStep = (detail.steps || []).find((s) => s.stage_name === 'HUMAN_PIN_GATE' && s.status === 'AWAITING_HUMAN_PIN');
    const awaiting = Array.isArray(pinStep?.output?.awaiting_subjects) ? pinStep.output.awaiting_subjects : [];
    if (!awaiting.length) {
      this.showInlineFeedback('pipeDetailFeedback', 'No awaiting Human Pin subjects found for this run.', 'review');
      return;
    }

    const btn = document.getElementById('pipeSignAndContinueBtn');
    const reason = document.getElementById('pipePinReason')?.value.trim() || 'Approved via Pipeline Orchestrator Human Pin';
    if (btn) btn.disabled = true;

    try {
      // 1. Sign every awaiting subject through hardened POST /api/v31/review/approvals (cookie + X-Studio-CSRF)
      for (const subj of awaiting) {
        if (!subj.subject_hash) {
          this.showInlineFeedback(
            'pipeDetailFeedback',
            `Cannot sign ${subj.subject_type || 'subject'} (${subj.subject_id || subj.shot_id || 'unknown'}): missing SHA-256 hash.`,
            'fail'
          );
          return;
        }
        const subjectType = subj.subject_type || (subj.scope === 'take' ? 'take' : subj.scope === 'screenplay' ? 'screenplay' : 'master');
        const approvalRes = await this.apiFetch('/api/v31/review/approvals', {
          method: 'POST',
          body: JSON.stringify({
            actor_type: 'human',
            actor_id: this.session?.actor_id || 'tony',
            session_id: this.session?.session_id || undefined,
            scope: subj.scope || subjectType,
            subject_type: subjectType,
            subject_id: subj.subject_id || run.episode_id,
            take_id: subjectType === 'take' ? subj.subject_id : undefined,
            shot_id: subj.shot_id || undefined,
            episode_id: subj.episode_id || run.episode_id,
            subject_hash: subj.subject_hash,
            decision: 'APPROVED',
            reason,
          }),
        });
        if (!approvalRes.ok || !approvalRes.data.ok || !approvalRes.data.hmac_verified) {
          this.showInlineFeedback(
            'pipeDetailFeedback',
            `Human Pin signing rejected (${approvalRes.status} ${approvalRes.data?.error || 'ERROR'}): ${approvalRes.data?.message || approvalRes.data?.reason || 'Failed'}`,
            'fail'
          );
          return;
        }
      }

      // 2. Resume paused run via POST /api/v31/pipelines/:runId/resume
      const resumeRes = await this.apiFetch(`/api/v31/pipelines/${encodeURIComponent(run.run_id)}/resume`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'human_pin_signed' }),
      });
      if (!resumeRes.ok || !resumeRes.data.ok) {
        this.showInlineFeedback(
          'pipeDetailFeedback',
          `Resume rejected (${resumeRes.status} ${resumeRes.data?.code || 'ERROR'}): ${resumeRes.data?.message || 'Failed'}`,
          'fail'
        );
        return;
      }

      // 3. Advance pipeline via POST /api/v31/pipelines/:runId/run
      const runRes = await this.apiFetch(`/api/v31/pipelines/${encodeURIComponent(run.run_id)}/run`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const finalStatus = runRes.data?.run?.status || 'UNKNOWN';
      this.showInlineFeedback(
        'pipeDetailFeedback',
        `Human Pin verified (${awaiting.length} approval signed) and pipeline continued to ${finalStatus} (checkpoint v${runRes.data?.checkpoint_version ?? '?'}).`,
        finalStatus === 'COMPLETED' ? 'pass' : finalStatus === 'AWAITING_HUMAN_PIN' ? 'review' : 'fail'
      );
      this.toast(`Human Pin signed: pipeline ${finalStatus}`);
      await Promise.all([this.loadPipelines(), this.loadReviewQueue(), this.loadDashboard()]);
    } finally {
      if (btn) btn.disabled = false;
    }
  }
}

const controlRoom = new FilmControlRoom();
window.filmControlRoom = controlRoom;
