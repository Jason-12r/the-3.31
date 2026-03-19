(() => {
  const API_BASE = '';

  function getToken() {
    return localStorage.getItem('stitch_token') || '';
  }

  async function api(path, { method = 'GET', body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      const err = new Error(json?.error || `HTTP_${res.status}`);
      err.status = res.status;
      err.payload = json;
      throw err;
    }
    return json;
  }

  function toast(message, type = 'info') {
    const el = document.createElement('div');
    el.textContent = message;
    el.style.position = 'fixed';
    el.style.right = '16px';
    el.style.bottom = '16px';
    el.style.zIndex = '99999';
    el.style.padding = '10px 12px';
    el.style.borderRadius = '10px';
    el.style.fontSize = '12px';
    el.style.maxWidth = '60vw';
    el.style.border = '1px solid rgba(148,163,184,.25)';
    el.style.backdropFilter = 'blur(10px)';
    el.style.background =
      type === 'error'
        ? 'rgba(239,68,68,.18)'
        : type === 'success'
          ? 'rgba(16,185,129,.18)'
          : 'rgba(15,23,42,.78)';
    el.style.color = '#e2e8f0';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function navigate(page) {
    try {
      window.parent?.postMessage({ type: 'NAVIGATE', page }, '*');
    } catch {
      // ignore
    }
  }

  // Make bridge available to per-page scripts
  window.Stitch = {
    api,
    toast,
    navigate,
    setToken(token) {
      if (token) localStorage.setItem('stitch_token', token);
      else localStorage.removeItem('stitch_token');
    },
    getToken,
  };

  // Basic analytics: page_view
  const platform = navigator.userAgent.includes('Windows') ? 'Windows' : 'Web';
  api('/api/analytics/events', {
    method: 'POST',
    body: {
      name: 'page_view',
      path: location.pathname,
      platform,
      status: 'SUCCESS',
      meta: { title: document.title },
    },
  }).catch(() => {});

  // Prevent default on placeholder anchors but keep clicks for scripts
  document.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a[href="#"]');
    if (a) e.preventDefault();
  });
})();

