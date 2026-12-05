// app.js — AI Film Studio Frontend Logic & SSE Realtime Client

class StudioApp {
  constructor() {
    this.currentProjectId = null;
    this.projects = [];
    this.accounts = [];
    this.events = [];
    this.sse = null;

    this.init();
  }

  async init() {
    this.setupTabs();
    this.setupModalTriggers();
    this.connectSSE();

    await this.loadStats();
    await this.loadProjects();
    await this.loadAccounts();
    await this.loadEvents();

    // Auto-select first project if available
    if (this.projects.length > 0) {
      this.selectProject(this.projects[0].id);
    }
  }

  // ==========================================
  // SSE Realtime Connection
  // ==========================================
  connectSSE() {
    const statusEl = document.getElementById('connectionStatus');
    try {
      this.sse = new EventSource('/api/events/stream');

      this.sse.onopen = () => {
        statusEl.innerHTML = '<span class="status-dot pulsing"></span><span class="status-label">SSE Realtime: Trực tuyến</span>';
        statusEl.style.color = 'var(--accent-emerald)';
      };

      this.sse.addEventListener('event', (e) => {
        const ev = JSON.parse(e.data);
        this.prependActivityItem(ev);
        this.loadStats();
      });

      this.sse.addEventListener('project_updated', (e) => {
        const data = JSON.parse(e.data);
        this.loadProjects();
        if (this.currentProjectId === data.projectId) {
          this.loadProjectDetail(data.projectId);
        }
      });

      this.sse.addEventListener('scene_updated', (e) => {
        if (this.currentProjectId) {
          this.loadProjectDetail(this.currentProjectId);
        }
        this.loadStats();
      });

      this.sse.addEventListener('account_updated', () => {
        this.loadAccounts();
        this.loadStats();
      });

      this.sse.onerror = () => {
        statusEl.innerHTML = '<span class="status-dot" style="background: var(--accent-rose);"></span><span class="status-label">SSE: Mất kết nối (Đang thử lại)</span>';
        statusEl.style.color = 'var(--accent-rose)';
      };
    } catch (err) {
      console.warn('SSE not supported or failed to connect:', err);
    }
  }

  // ==========================================
  // Navigation Tabs
  // ==========================================
  setupTabs() {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        tab.classList.add('active');
        const targetId = `tab-${tab.dataset.tab}`;
        const targetContent = document.getElementById(targetId);
        if (targetContent) {
          targetContent.classList.add('active');
        }

        if (tab.dataset.tab === 'projects' && this.projects.length && !this.currentProjectId) {
          this.selectProject(this.projects[0].id);
        }
        if (tab.dataset.tab === 'corpus') {
          this.loadCorpus();
        }
      });
    });
  }

  // ==========================================
  // Modals & UI Triggers
  // ==========================================
  setupModalTriggers() {
    document.getElementById('openNewProjectModalBtn')?.addEventListener('click', () => {
      this.openModal('newProjectModal');
    });
  }

  openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.style.display = 'flex';
  }

  closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.style.display = 'none';
  }

  // ==========================================
  // Data Loaders
  // ==========================================
  async loadStats() {
    try {
      const res = await fetch('/api/stats');
      const data = await res.json();
      if (data.ok && data.stats) {
        document.getElementById('kpiTotalProjects').innerText = data.stats.totalProjects || 0;
        document.getElementById('kpiTotalCredits').innerText = data.stats.totalCredits || 0;

        let queued = 0;
        let sent = 0;
        (data.stats.sceneStats || []).forEach(s => {
          if (s.status === 'queued') queued += s.count;
          if (['sent', 'rendering', 'done'].includes(s.status)) sent += s.count;
        });
        document.getElementById('kpiQueuedScenes').innerText = queued;
        document.getElementById('kpiSentScenes').innerText = sent;
      }
    } catch (e) {
      console.error('Failed to load stats:', e);
    }
  }

  async loadProjects() {
    try {
      const res = await fetch('/api/projects');
      const data = await res.json();
      if (data.ok) {
        this.projects = data.projects || [];
        this.renderProjectsNav();
        this.renderDashboardActiveProjects();
      }
    } catch (e) {
      console.error('Failed to load projects:', e);
    }
  }

  async loadProjectDetail(projectId) {
    try {
      const res = await fetch(`/api/projects/${projectId}`);
      const data = await res.json();
      if (data.ok && data.project) {
        this.renderProjectDetail(data.project);
      }
    } catch (e) {
      console.error('Failed to load project detail:', e);
    }
  }

  async loadAccounts() {
    try {
      const res = await fetch('/api/accounts');
      const data = await res.json();
      if (data.ok) {
        this.accounts = data.accounts || [];
        this.renderAccountsGrid();
      }
    } catch (e) {
      console.error('Failed to load accounts:', e);
    }
  }

  async loadEvents() {
    try {
      const res = await fetch('/api/events');
      const data = await res.json();
      if (data.ok) {
        this.events = data.events || [];
        this.renderEventsTable();
        this.renderDashboardActivity();
      }
    } catch (e) {
      console.error('Failed to load events:', e);
    }
  }

  async loadCorpus() {
    const list = document.getElementById('corpusList');
    if (!list) return;
    list.innerHTML = `
      <div class="activity-item info">
        <span>Đường dẫn tệp Corpus Ground-Truth: <code>FilmOS/Docs/superpowers/research/corpus/corpus.jsonl</code></span>
      </div>
      <p style="margin-top: 14px; font-size: 13px; color: var(--text-muted);">
        Mỗi khi bạn bấm 👍 Đạt hoặc 👎 Hỏng ở bảng cảnh, sự kiện kèm theo lý do sẽ tự động được ghi nhận thành dữ liệu mẫu chuẩn (Ground Truth) để phục vụ huấn luyện hệ điều hành FilmOS.
      </p>
    `;
  }

  // ==========================================
  // Renderers
  // ==========================================
  renderProjectsNav() {
    const container = document.getElementById('projectsNavList');
    const badge = document.getElementById('projectCountBadge');
    if (badge) badge.innerText = this.projects.length;
    if (!container) return;

    if (!this.projects.length) {
      container.innerHTML = '<div style="color: var(--text-muted); font-size: 13px; padding: 12px;">Chưa có dự án nào.</div>';
      return;
    }

    container.innerHTML = this.projects.map(p => {
      const isSelected = p.id === this.currentProjectId;
      const doneCount = (p.counts?.done || 0) + (p.counts?.sent || 0);
      const total = p.counts?.total || 0;
      return `
        <div class="project-nav-item ${isSelected ? 'active' : ''}" onclick="app.selectProject('${p.id}')">
          <div class="nav-item-title">${p.name}</div>
          <div class="nav-item-meta">
            <span class="badge badge-${p.status}">${p.status}</span>
            <span>${doneCount}/${total} cảnh</span>
          </div>
        </div>
      `;
    }).join('');
  }

  renderDashboardActiveProjects() {
    const container = document.getElementById('activeProjectsList');
    if (!container) return;

    const running = this.projects.filter(p => p.status === 'running' || p.status === 'draft');
    if (!running.length) {
      container.innerHTML = '<div style="color: var(--text-muted); font-size: 13px;">Không có dự án nào đang chạy.</div>';
      return;
    }

    container.innerHTML = running.map(p => {
      const done = (p.counts?.done || 0) + (p.counts?.sent || 0);
      const total = p.counts?.total || 1;
      const pct = Math.round((done / total) * 100);
      return `
        <div class="account-card" style="margin-bottom: 12px; cursor: pointer;" onclick="app.switchToProject('${p.id}')">
          <div class="account-header">
            <h3>${p.name}</h3>
            <span class="badge badge-${p.status}">${p.status}</span>
          </div>
          <div class="account-stats-row">
            <span>Tiến độ: ${done}/${total} cảnh</span>
            <span>${pct}%</span>
          </div>
          <div class="progress-bar-wrapper">
            <div class="progress-bar" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  renderProjectDetail(project) {
    document.getElementById('noProjectSelected').style.display = 'none';
    document.getElementById('projectDetailContainer').style.display = 'block';

    document.getElementById('projDetailTitle').innerText = project.name;
    const statusBadge = document.getElementById('projDetailStatus');
    statusBadge.className = `badge badge-${project.status}`;
    statusBadge.innerText = project.status;

    document.getElementById('projDetailPlatform').innerText = project.aspect_ratio || '16:9';
    document.getElementById('projDetailDirector').innerText = project.director_lens || 'Default Style';

    const vt = document.getElementById('projDetailVisualTheme');
    if (project.visual_theme) {
      vt.innerHTML = `<span>Visual Theme:</span> ${project.visual_theme}`;
      vt.style.display = 'block';
    } else {
      vt.style.display = 'none';
    }

    const ca = document.getElementById('projDetailContinuity');
    if (project.continuity_anchors) {
      ca.innerHTML = `<span>Continuity:</span> ${project.continuity_anchors}`;
      ca.style.display = 'block';
    } else {
      ca.style.display = 'none';
    }

    // Render Shot Table
    const tbody = document.getElementById('shotTableBody');
    const scenes = project.scenes || [];
    document.getElementById('projectSceneStats').innerText = `${scenes.length} cảnh`;

    if (!scenes.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 30px;">Dự án chưa có cảnh nào. Bấm "➕ Thêm cảnh" để bắt đầu.</td></tr>';
      return;
    }

    tbody.innerHTML = scenes.map(s => {
      const isPassed = s.verdict === 'passed';
      const isFailed = s.verdict === 'failed';
      return `
        <tr>
          <td><span class="shot-label">${s.label}</span></td>
          <td>
            <div class="shot-prompt" ondblclick="app.openEditSceneModal('${s.id}')" title="Double click để sửa">${s.prompt}</div>
            ${s.last_error ? `<div style="color: var(--accent-rose); font-size: 11px; margin-top: 4px;">⚠️ ${s.last_error}</div>` : ''}
          </td>
          <td><span style="font-size: 12px; color: var(--text-secondary);">${s.account_id || 'Mặc định'}</span></td>
          <td><span class="status-badge ${s.status}">${s.status}</span></td>
          <td>
            <div class="verdict-actions">
              <button class="btn-verdict ${isPassed ? 'active-passed' : ''}" onclick="app.setVerdict('${s.id}', 'passed')" title="Đạt chuẩn">👍</button>
              <button class="btn-verdict ${isFailed ? 'active-failed' : ''}" onclick="app.setVerdict('${s.id}', 'failed')" title="Hỏng">👎</button>
            </div>
          </td>
          <td>
            <div style="display: flex; gap: 4px;">
              <button class="btn btn-outline btn-sm" onclick="app.openEditSceneModal('${s.id}')" title="Sửa prompt">✏️</button>
              <button class="btn btn-ghost btn-sm" onclick="app.retrySingleScene('${s.id}')" title="Đưa lại vào hàng đợi">🔁</button>
              <button class="btn btn-danger-ghost btn-sm" onclick="app.deleteScene('${s.id}')" title="Xóa cảnh">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  renderAccountsGrid() {
    const grid = document.getElementById('accountsGrid');
    if (!grid) return;

    grid.innerHTML = this.accounts.map(acc => {
      const usedPct = Math.min(100, Math.round((acc.used_today / (acc.daily_limit || 50)) * 100));
      return `
        <div class="account-card">
          <div class="account-header">
            <div>
              <h3>${acc.label}</h3>
              <span style="font-size: 12px; color: var(--text-muted); font-family: 'JetBrains Mono', monospace;">ID: ${acc.id}</span>
            </div>
            <span class="badge badge-${acc.status}">${acc.status}</span>
          </div>
          <div class="account-stats-row">
            <span>Đã dùng hôm nay: <strong>${acc.used_today}/${acc.daily_limit}</strong></span>
            <span>Tín dụng còn: <strong>${acc.credits_left}</strong></span>
          </div>
          <div class="progress-bar-wrapper">
            <div class="progress-bar" style="width: ${usedPct}%"></div>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px;">
            <span style="font-size: 12px; color: var(--text-muted);">${acc.chrome_profile_hint || 'Chrome Profile'}</span>
            <button class="btn btn-outline btn-sm" onclick="app.toggleAccountStatus('${acc.id}', '${acc.status === 'active' ? 'paused' : 'active'}')">
              ${acc.status === 'active' ? '⏸ Tạm dừng' : '▶ Kích hoạt'}
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  renderDashboardActivity() {
    const feed = document.getElementById('liveActivityFeed');
    if (!feed) return;
    feed.innerHTML = this.events.slice(0, 10).map(ev => this.buildActivityHtml(ev)).join('');
  }

  prependActivityItem(ev) {
    const feed = document.getElementById('liveActivityFeed');
    if (!feed) return;
    const item = document.createElement('div');
    item.innerHTML = this.buildActivityHtml(ev);
    feed.insertBefore(item.firstElementChild, feed.firstChild);
  }

  buildActivityHtml(ev) {
    const time = new Date(ev.ts || Date.now()).toLocaleTimeString('vi-VN');
    return `
      <div class="activity-item ${ev.level}">
        <span class="activity-time">${time}</span>
        <span>${ev.message}</span>
      </div>
    `;
  }

  renderEventsTable() {
    const tbody = document.getElementById('eventsFullTableBody');
    if (!tbody) return;
    tbody.innerHTML = this.events.map(ev => `
      <tr>
        <td style="font-family: 'JetBrains Mono', monospace; font-size: 12px;">${new Date(ev.ts).toLocaleString('vi-VN')}</td>
        <td><span class="badge badge-info">${ev.level}</span></td>
        <td>${ev.project_id || '-'}</td>
        <td>${ev.scene_id || '-'}</td>
        <td>${ev.message}</td>
      </tr>
    `).join('');
  }

  // ==========================================
  // Actions & Controls
  // ==========================================
  selectProject(projectId) {
    this.currentProjectId = projectId;
    this.renderProjectsNav();
    this.loadProjectDetail(projectId);
  }

  switchToProject(projectId) {
    document.querySelector('.nav-tab[data-tab="projects"]')?.click();
    this.selectProject(projectId);
  }

  async controlProject(action) {
    if (!this.currentProjectId) return;
    try {
      await fetch(`/api/projects/${this.currentProjectId}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });
      this.loadProjects();
      this.loadProjectDetail(this.currentProjectId);
    } catch (e) {
      alert('Thao tác thất bại: ' + e.message);
    }
  }

  async deleteCurrentProject() {
    if (!this.currentProjectId) return;
    if (!confirm('Bạn có chắc muốn xóa dự án phim này cùng toàn bộ các cảnh?')) return;
    try {
      await fetch(`/api/projects/${this.currentProjectId}`, { method: 'DELETE' });
      this.currentProjectId = null;
      await this.loadProjects();
      if (this.projects.length) {
        this.selectProject(this.projects[0].id);
      } else {
        document.getElementById('noProjectSelected').style.display = 'block';
        document.getElementById('projectDetailContainer').style.display = 'none';
      }
    } catch (e) {
      alert('Lỗi xóa dự án: ' + e.message);
    }
  }

  async submitNewProject() {
    const name = document.getElementById('npName').value.trim();
    const aspect = document.getElementById('npAspect').value;
    const director = document.getElementById('npDirector').value;
    const visualTheme = document.getElementById('npVisualTheme').value.trim();
    const continuity = document.getElementById('npContinuity').value.trim();
    const rawPrompts = document.getElementById('npPrompts').value.trim();
    const delay = parseInt(document.getElementById('npDelay').value, 10) || 45;
    const autoStart = document.getElementById('npAutoStart').checked;

    if (!name) return alert('Vui lòng nhập tên phim');

    let prompts = [];
    if (rawPrompts.startsWith('[') && rawPrompts.endsWith(']')) {
      try { prompts = JSON.parse(rawPrompts); } catch {}
    }
    if (!prompts.length) {
      prompts = rawPrompts.split('\n').map(p => p.trim()).filter(Boolean);
    }

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          aspectRatio: aspect,
          directorLens: director,
          visualTheme,
          continuityAnchors: continuity,
          delaySeconds: delay,
          autoStart,
          prompts
        })
      });
      const data = await res.json();
      if (data.ok) {
        this.closeModal('newProjectModal');
        await this.loadProjects();
        this.switchToProject(data.projectId);
      }
    } catch (e) {
      alert('Lỗi tạo dự án: ' + e.message);
    }
  }

  openAddScenesModal() {
    this.openModal('addScenesModal');
  }

  async submitAddScenes() {
    const raw = document.getElementById('asPrompts').value.trim();
    if (!raw) return;
    const prompts = raw.split('\n').map(p => p.trim()).filter(Boolean);

    try {
      await fetch(`/api/projects/${this.currentProjectId}/scenes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompts })
      });
      this.closeModal('addScenesModal');
      document.getElementById('asPrompts').value = '';
      this.loadProjectDetail(this.currentProjectId);
    } catch (e) {
      alert('Thất bại: ' + e.message);
    }
  }

  openEditSceneModal(sceneId) {
    fetch(`/api/projects/${this.currentProjectId}`)
      .then(r => r.json())
      .then(data => {
        const scene = (data.project?.scenes || []).find(s => s.id === sceneId);
        if (scene) {
          document.getElementById('editSceneId').value = scene.id;
          document.getElementById('editSceneTitle').innerText = `Sửa Cảnh ${scene.label}`;
          document.getElementById('editScenePrompt').value = scene.prompt;
          document.getElementById('editSceneStatus').value = scene.status;
          this.openModal('editSceneModal');
        }
      });
  }

  async saveSceneEdit() {
    const id = document.getElementById('editSceneId').value;
    const prompt = document.getElementById('editScenePrompt').value.trim();
    const status = document.getElementById('editSceneStatus').value;

    try {
      await fetch(`/api/scenes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, status })
      });
      this.closeModal('editSceneModal');
      this.loadProjectDetail(this.currentProjectId);
    } catch (e) {
      alert('Lỗi lưu: ' + e.message);
    }
  }

  async retrySingleScene(sceneId) {
    try {
      await fetch(`/api/scenes/${sceneId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'queued', last_error: null })
      });
      this.loadProjectDetail(this.currentProjectId);
    } catch (e) {
      alert('Lỗi: ' + e.message);
    }
  }

  async deleteScene(sceneId) {
    if (!confirm('Bạn có chắc muốn xóa cảnh này?')) return;
    try {
      await fetch(`/api/scenes/${sceneId}`, { method: 'DELETE' });
      this.loadProjectDetail(this.currentProjectId);
    } catch (e) {
      alert('Lỗi: ' + e.message);
    }
  }

  async setVerdict(sceneId, verdict) {
    let reason = null;
    if (verdict === 'failed') {
      reason = prompt('Nhập lý do cảnh hỏng (VD: sai góc máy, nhân vật bị trôi mặt...):');
    }
    try {
      await fetch(`/api/scenes/${sceneId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verdict, verdict_reason: reason })
      });
      // Also post to corpus
      await fetch('/api/corpus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'verdict',
          scene_id: sceneId,
          verdict,
          reason,
          ts: new Date().toISOString()
        })
      });
      this.loadProjectDetail(this.currentProjectId);
    } catch (e) {
      console.error('Verdict error:', e);
    }
  }

  async toggleAccountStatus(accountId, newStatus) {
    try {
      await fetch(`/api/accounts/${accountId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      this.loadAccounts();
    } catch (e) {
      alert('Lỗi: ' + e.message);
    }
  }
}

const app = new StudioApp();
window.app = app;
