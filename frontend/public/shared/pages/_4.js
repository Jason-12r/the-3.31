(function () {
  const { api, toast } = window.Stitch || {};
  if (!api) return;

  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const qs = (sel, root = document) => root.querySelector(sel);
  const setText = (el, v) => {
    if (el) el.textContent = v;
  };

  // Top buttons (use data-action to avoid文字乱码)
  const regen = document.querySelector('[data-action="regen"]');
  const exportAudit = document.querySelector('[data-action="export-audit"]');
  const viewLogs = document.querySelector('[data-action="view-logs"]');
  const copyBtn = document.querySelector('[data-action="copy-text"]');
  const fullscreenBtn = document.querySelector('[data-action="fullscreen"]');

  function download(name, content, type = 'application/json') {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }

  function openLogOverlay(lines) {
    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.zIndex = '100000';
    overlay.style.background = 'rgba(0,0,0,.7)';
    overlay.style.backdropFilter = 'blur(8px)';
    overlay.innerHTML = `
      <div style="position:absolute; right:16px; top:16px;">
        <button id="closeOverlay" style="padding:10px 12px; border-radius:12px; background:rgba(15,23,42,.9); border:1px solid rgba(148,163,184,.25); color:#e2e8f0; cursor:pointer;">关闭</button>
      </div>
      <pre style="position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:min(900px,92vw); height:min(70vh,700px); overflow:auto; padding:16px; border-radius:16px; background:rgba(2,6,23,.92); border:1px solid rgba(148,163,184,.18); color:#cbd5e1; font-size:12px; line-height:1.5; white-space:pre-wrap;"></pre>
    `;
    overlay.querySelector('pre').textContent = (lines || []).join('\n') || '（暂无日志）';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
    overlay.querySelector('#closeOverlay').addEventListener('click', () => overlay.remove());
    document.body.appendChild(overlay);
  }

  function renderJob(job) {
    setText(document.querySelector('[data-bind="job-id"]'), `ID: ${String(job.id || '').replace(/^job_/, 'TASK-').toUpperCase()}`);
    const statusEl = document.querySelector('[data-bind="status"]');
    const status = (job.status || '').toUpperCase();
    if (statusEl) {
      setText(statusEl, status || 'UNKNOWN');
      const color =
        status === 'COMPLETED'
          ? 'bg-emerald-500'
          : status === 'RUNNING'
            ? 'bg-amber-500'
            : 'bg-rose-500';
      statusEl.className = `px-2 py-1 rounded ${color} text-white text-[10px] font-bold tracking-wider`;
    }
    const duration = job.output?.duration_ms || (job.updated_at && job.created_at ? new Date(job.updated_at) - new Date(job.created_at) : 0);
    const seconds = Math.max(0, Math.floor(duration / 1000));
    setText(document.querySelector('[data-bind="duration"]'), seconds ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : '--');
    setText(document.querySelector('[data-bind="start-time"]'), (job.created_at || '').replace('T', ' ').slice(0, 19));
    setText(document.querySelector('[data-bind="models"]'), job.output?.model || 'GPT-4o / Claude 3.5');
    setText(document.querySelector('[data-bind="goal"]'), job.input?.goal || job.input?.note || '暂无任务目标');

    // Final output preview
    const article = document.querySelector('article');
    if (article && job.output?.drafts?.length) {
      const p = article.querySelector('p');
      if (p) setText(p, job.output.drafts[0].content || '');
    }

    // Actions
    if (viewLogs) viewLogs.onclick = () => openLogOverlay(job.output?.logs || []);
    if (exportAudit) {
      exportAudit.onclick = () => {
        download('audit-report.json', JSON.stringify({ job }, null, 2));
        toast?.('已导出审计报告', 'success');
      };
    }
    if (regen) {
      regen.onclick = async () => {
        try {
          const res = await api(`/api/jobs/${job.id}/regenerate`, { method: 'POST' });
          localStorage.setItem('stitch_last_job_id', res.id);
          toast?.('已重新生成并刷新当前任务', 'success');
          fetchJob(res.id);
        } catch {
          toast?.('重新生成失败：请先登录', 'error');
        }
      };
    }
    if (copyBtn) {
      copyBtn.onclick = async () => {
        const text = (article?.innerText || '').trim();
        await navigator.clipboard?.writeText(text).catch(() => {});
        toast?.('已复制文本', 'success');
      };
    }
    if (fullscreenBtn) {
      fullscreenBtn.onclick = () => {
        const w = window.open('', '_blank', 'noopener,noreferrer');
        if (!w) return toast?.('无法打开新窗口', 'error');
        w.document.write(`<pre style="white-space:pre-wrap;font-family:ui-monospace,Menlo,Consolas,monospace;padding:16px;">${(article?.innerText || '').replace(/</g, '&lt;')}</pre>`);
        w.document.close();
      };
    }
  }

  let pollTimer = null;
  async function fetchJob(forceId) {
    const id = forceId || localStorage.getItem('stitch_last_job_id');
    if (!id) return toast?.('未找到最近任务：请先在工作台生成一次任务', 'info');
    try {
      const res = await api(`/api/jobs/${id}`);
      const job = res.job;
      renderJob(job);
      const status = (job.status || '').toUpperCase();
      if (!['COMPLETED', 'FAILED', 'CANCELLED'].includes(status)) {
        clearTimeout(pollTimer);
        pollTimer = setTimeout(() => fetchJob(id), 4000);
      }
    } catch {
      toast?.('加载任务详情失败：请先登录', 'error');
    }
  }

  fetchJob();
})();
