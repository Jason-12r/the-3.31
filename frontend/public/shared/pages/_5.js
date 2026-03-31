(function(){
  const { api, toast } = window.Stitch || {};
  if (!api) return;

  const RECENT_MERCHANTS_KEY = 'stitch_recent_merchants';
  const readRecentMerchants = () => {
    try{
      const raw = localStorage.getItem(RECENT_MERCHANTS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    }catch{
      return [];
    }
  };

  const state = {
    q: '',
    tier: '全部类别',
    status: '全部状态',
    page: 1,
    pageSize: 10,
    total: 0,
    merchants: [],
    recentMerchants: readRecentMerchants(),
  };

  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const qs = (sel, root = document) => root.querySelector(sel);
  const statusMeta = (status) => status === 'DISABLED'
    ? { label: '已拒绝', className: 'px-2 py-1 bg-red-900/30 text-red-400 text-xs rounded border border-red-800/50' }
    : status === 'RISK'
      ? { label: '审核中', className: 'px-2 py-1 bg-blue-900/30 text-blue-400 text-xs rounded border border-blue-800/50' }
      : { label: '已入驻', className: 'px-2 py-1 bg-green-900/30 text-green-400 text-xs rounded border border-green-800/50' };
  const formatDate = (value) => value ? String(value).slice(0, 10) : '--';

  function persistRecentMerchants(){
    localStorage.setItem(RECENT_MERCHANTS_KEY, JSON.stringify(state.recentMerchants.slice(0, 6)));
  }

  function rememberMerchant(merchant){
    if(!merchant?.id) return;
    state.recentMerchants = [merchant, ...state.recentMerchants.filter((item) => item.id !== merchant.id)].slice(0, 6);
    persistRecentMerchants();
  }

  function syncRecentMerchants(merchants){
    if(!state.recentMerchants.length || !merchants?.length) return;
    const merchantMap = new Map(merchants.map((item) => [item.id, item]));
    let changed = false;
    state.recentMerchants = state.recentMerchants.map((item) => {
      const next = merchantMap.get(item.id);
      if(!next) return item;
      changed = true;
      return { ...item, ...next };
    });
    if(changed) persistRecentMerchants();
  }

  function renderMerchantInfoPanel(){
    const grid = document.getElementById('merchantInfoGrid');
    const countEl = document.getElementById('merchantInfoCount');
    const latestTimeEl = document.getElementById('merchantInfoLatestTime');
    const tierCountEl = document.getElementById('merchantInfoTierCount');
    if(!grid || !countEl || !latestTimeEl || !tierCountEl) return;

    const recent = state.recentMerchants.slice(0, 6);
    countEl.textContent = String(recent.length);
    latestTimeEl.textContent = recent[0] ? formatDate(recent[0].updated_at || recent[0].created_at) : '等待新增';
    tierCountEl.textContent = `${new Set(recent.map((item) => item.tier).filter(Boolean)).size} 类`;

    if(!recent.length){
      grid.innerHTML = '<div class="border border-dashed border-border rounded-custom p-6 text-sm text-gray-500 bg-dark/40 md:col-span-2 2xl:col-span-3">暂无新增商户，点击上方“新增商家”后会在这里展示商户资料。</div>';
      return;
    }

    grid.innerHTML = recent.map((merchant) => {
      const meta = statusMeta(merchant.status);
      return `
        <article class="bg-dark/70 border border-border rounded-custom p-5 hover:border-primary/40 transition-colors">
          <div class="flex items-start justify-between gap-4 mb-4">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-12 h-12 rounded-custom overflow-hidden bg-surface border border-border flex-shrink-0">
                <img src="${merchant.logo_url || 'https://via.placeholder.com/96x96?text=Logo'}" alt="${merchant.name || 'Merchant'}" class="w-full h-full object-cover" loading="lazy" />
              </div>
              <div class="min-w-0">
                <h3 class="text-base font-semibold text-white truncate">${merchant.name || '未命名商户'}</h3>
                <p class="text-xs text-gray-500 truncate">ID: ${merchant.id || '--'}</p>
              </div>
            </div>
            <span class="${meta.className}">${meta.label}</span>
          </div>
          <div class="grid grid-cols-2 gap-3 text-sm">
            <div class="rounded-custom border border-border bg-surface/60 p-3">
              <p class="text-gray-500 mb-1">所属行业</p>
              <p class="text-white">${merchant.tier || '--'}</p>
            </div>
            <div class="rounded-custom border border-border bg-surface/60 p-3">
              <p class="text-gray-500 mb-1">店铺评分</p>
              <p class="text-white">${merchant.score ?? '--'}</p>
            </div>
            <div class="rounded-custom border border-border bg-surface/60 p-3">
              <p class="text-gray-500 mb-1">联系人</p>
              <p class="text-white">${merchant.contact_name || '待补充'}</p>
            </div>
            <div class="rounded-custom border border-border bg-surface/60 p-3">
              <p class="text-gray-500 mb-1">联系电话</p>
              <p class="text-white">${merchant.phone || '待补充'}</p>
            </div>
          </div>
          <div class="mt-3 rounded-custom border border-border bg-surface/50 p-3 text-sm">
            <p class="text-gray-500 mb-1">经营地址</p>
            <p class="text-white">${merchant.address || '待补充门店地址'}</p>
          </div>
          <div class="mt-3 flex items-center justify-between text-xs text-gray-500">
            <span>最近更新：${formatDate(merchant.updated_at || merchant.created_at)}</span>
            <button class="text-primary hover:text-primary/80 transition-colors" data-open-merchant="${merchant.id}">查看详情</button>
          </div>
        </article>`;
    }).join('');

    qsa('[data-open-merchant]', grid).forEach((btn) => {
      btn.addEventListener('click', () => openDrawerFor(btn.dataset.openMerchant));
    });
  }

  async function loadMerchants(){
    try{
      const sp = new URLSearchParams();
      if(state.q) sp.set('q', state.q);
      if(state.tier) sp.set('tier', state.tier);
      if(state.status) sp.set('status', state.status);
      sp.set('page', String(state.page));
      sp.set('pageSize', String(state.pageSize));
      const res = await api(`/api/merchants?${sp.toString()}`);
      state.merchants = res.merchants || [];
      state.page = res.page ?? state.page;
      state.pageSize = res.pageSize ?? state.pageSize;
      state.total = res.total ?? state.merchants.length;
      syncRecentMerchants(state.merchants);
      const countP = qsa('p').find((p) => (p.textContent || '').includes('共找到'));
      if(countP) countP.textContent = `共找到 ${state.total} 个商家记录`;
      const summary = qsa('div').find((d) => (d.textContent || '').includes('显示第'));
      if(summary){
        const from = state.total ? (state.page - 1) * state.pageSize + 1 : 0;
        const to = Math.min(state.page * state.pageSize, state.total);
        summary.textContent = `显示第 ${from} 到 ${to} 条，共 ${state.total} 条`;
      }
      return state.merchants;
    }catch(err){
      console.error('加载商家数据错误:', err);
      toast?.('无法加载商家数据：请先登录', 'error');
      return [];
    }
  }

  async function openDrawerFor(id){
    try{
      const res = await api(`/api/merchants/${id}`);
      const m = res.merchant;
      localStorage.setItem('stitch_last_merchant_id', m.id);
      rememberMerchant(m);
      window.toggleDrawer?.(true);
      const drawer = document.getElementById('merchantDrawer');
      if(drawer){
        const nameH3 = drawer.querySelector('h3');
        if(nameH3) nameH3.textContent = m.name;
        const idBadge = drawer.querySelector('h2 span.text-xs');
        if(idBadge) idBadge.textContent = `ID: ${m.id}`;
        const subtitle = qsa('p', drawer).find((p) => (p.className || '').includes('text-primary'));
        if(subtitle) subtitle.textContent = m.subtitle || subtitle.textContent;
        const story = drawer.querySelector('textarea');
        if(story) story.value = m.story || '';
        const scoreP = qsa('p', drawer).find((p) => (p.textContent || '').trim() === '4.8');
        if(scoreP) scoreP.textContent = String(m.score ?? '4.8');
        const blocks = qsa('div', drawer).filter((d) => (d.textContent || '').includes('联系人') || (d.textContent || '').includes('联系电话') || (d.textContent || '').includes('经营地址'));
        for(const block of blocks){
          if((block.textContent || '').includes('联系人')){ const p = qsa('p', block)[1]; if(p) p.textContent = m.contact_name || p.textContent; }
          if((block.textContent || '').includes('联系电话')){ const p = qsa('p', block)[1]; if(p) p.textContent = m.phone || p.textContent; }
          if((block.textContent || '').includes('经营地址')){ const p = qsa('p', block)[1]; if(p) p.textContent = m.address || p.textContent; }
        }
        const logoImg = drawer.querySelector('img[alt="Merchant Logo"]');
        if(logoImg && m.logo_url) logoImg.src = m.logo_url;
      }
      toast?.(`打开商家：${m.name}`, 'info');
      renderMerchantInfoPanel();
    }catch(err){
      toast?.('打开失败：请先登录', 'error');
    }
  }

  function renderTable(merchants){
    const tbody = document.querySelector('tbody');
    if(!tbody) return;
    if(!merchants || merchants.length === 0){
      tbody.innerHTML = '<tr class="ant-table-row"><td colspan="6" class="px-6 py-6 text-center text-gray-500">暂无商家，请点击“新增商家”添加</td></tr>';
      return;
    }
    tbody.innerHTML = merchants.map((m) => {
      const meta = statusMeta(m.status);
      return `
      <tr class="ant-table-row">
        <td class="px-6 py-5 text-sm font-mono text-gray-500">#${m.id.toUpperCase()}</td>
        <td class="px-6 py-5">
          <div class="flex items-center">
            <div class="w-10 h-10 rounded-full bg-gray-700 mr-3 flex-shrink-0 overflow-hidden">
              <img src="${m.logo_url || 'https://via.placeholder.com/80?text=Logo'}" alt="Logo" class="w-full h-full object-cover" loading="lazy" />
            </div>
            <div>
              <div class="text-sm font-semibold text-gray-200">${m.name}</div>
              <div class="text-xs text-gray-500">ID: ${m.id}</div>
            </div>
          </div>
        </td>
        <td class="px-6 py-5 text-sm">${m.tier}</td>
        <td class="px-6 py-5 text-sm text-gray-400 font-serif italic">${formatDate(m.updated_at)}</td>
        <td class="px-6 py-5">
          <span class="${meta.className}">${meta.label}</span>
        </td>
        <td class="px-6 py-5 text-center space-x-4">
          <button class="text-primary hover:text-opacity-80 text-sm font-medium">查看详情</button>
          <button class="text-red-500 hover:text-opacity-80 text-sm font-medium">${m.status === 'DISABLED' ? '启用' : '禁用'}</button>
        </td>
      </tr>`;
    }).join('');

    qsa('tr', tbody).forEach((row, idx) => {
      const merchant = merchants[idx];
      const btns = qsa('button', row);
      const view = btns.find((b) => (b.textContent || '').includes('查看'));
      const toggle = btns.find((b) => (b.textContent || '').includes('禁用') || (b.textContent || '').includes('启用'));
      if(view) view.onclick = () => openDrawerFor(merchant.id);
      if(toggle){
        toggle.onclick = async () => {
          try{
            const cur = await api(`/api/merchants/${merchant.id}`);
            const nextStatus = cur.merchant.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED';
            await api(`/api/merchants/${merchant.id}`, { method: 'PUT', body: { story: cur.merchant.story, score: Number(cur.merchant.score) || 4.5, status: nextStatus } });
            rememberMerchant({ ...cur.merchant, status: nextStatus, updated_at: new Date().toISOString() });
            toast?.(nextStatus === 'DISABLED' ? '已禁用' : '已启用', 'success');
            await refresh();
          }catch(err){
            toast?.('操作失败', 'error');
          }
        };
      }
    });
  }

  function wireTopNav(){
    const form = qs('section[data-purpose="search-filters"] form');
    const nameInput = qs('input[placeholder*="商家名称"]', form || document);
    const tierSel = qsa('select', form || document)[0];
    const statusSel = qsa('select', form || document)[1];
    const queryBtn = qsa('button', form || document).find((b) => (b.textContent || '').includes('查询'));
    const resetBtn = qsa('button', form || document).find((b) => (b.textContent || '').includes('重置'));
    if(nameInput) nameInput.addEventListener('input', () => state.q = nameInput.value.trim());
    if(tierSel) tierSel.addEventListener('change', () => state.tier = tierSel.value);
    if(statusSel) statusSel.addEventListener('change', () => state.status = statusSel.value);
    if(queryBtn) queryBtn.addEventListener('click', (e) => { e.preventDefault(); state.page = 1; refresh(); });
    if(resetBtn){
      resetBtn.addEventListener('click', (e) => {
        e.preventDefault();
        state.q = '';
        state.tier = '全部类别';
        state.status = '全部状态';
        state.page = 1;
        if(nameInput) nameInput.value = '';
        if(tierSel) tierSel.value = '全部类别';
        if(statusSel) statusSel.value = '全部状态';
        refresh();
      });
    }
  }

  function wireToolbar(){
    const addBtn = qsa('button').find((b) => (b.textContent || '').includes('新增商家'));
    const exportBtn = qsa('button').find((b) => (b.textContent || '').includes('批量导出'));
    if(addBtn){
      addBtn.addEventListener('click', async () => {
        try{
          const name = prompt('商家名称', '新商家')?.trim();
          if(!name) return;
          const tier = prompt('入驻类别', '餐饮美食')?.trim() || '餐饮美食';
          const created = await api('/api/merchants', { method: 'POST', body: { name, tier, status: 'ACTIVE', score: 4.6, story: '' } });
          const detail = await api(`/api/merchants/${created.id}`);
          rememberMerchant(detail.merchant);
          toast?.('已新增商家', 'success');
          state.page = 1;
          await refresh();
          openDrawerFor(created.id);
        }catch(err){
          toast?.('新增失败：请先登录', 'error');
        }
      });
    }
    if(exportBtn){
      exportBtn.addEventListener('click', () => {
        const sp = new URLSearchParams();
        if(state.q) sp.set('q', state.q);
        if(state.tier) sp.set('tier', state.tier);
        if(state.status) sp.set('status', state.status);
        const a = document.createElement('a');
        a.href = `/api/merchants.csv?${sp.toString()}`;
        a.download = 'merchants.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast?.('已导出 merchants.csv', 'success');
      });
    }
  }

  function wirePagination(){
    const pager = qsa('div').find((d) => (d.className || '').includes('border-t') && (d.textContent || '').includes('共'));
    const btnWrap = pager?.querySelector('div.flex.space-x-2');
    if(!pager || !btnWrap) return;
    const totalPages = Math.max(1, Math.ceil((state.total || state.merchants.length) / state.pageSize));
    btnWrap.innerHTML = '';
    const makeBtn = (label, active, disabled, handler) => {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.className = (active ? 'px-3 py-1 bg-primary border border-primary rounded text-sm text-white' : 'px-3 py-1 border border-border rounded text-sm hover:bg-dark') + (disabled ? ' disabled:opacity-50 opacity-50' : '');
      btn.disabled = !!disabled;
      if(handler) btn.onclick = handler;
      btnWrap.appendChild(btn);
    };
    makeBtn('上一页', false, state.page === 1, () => { if(state.page > 1){ state.page -= 1; refresh(); } });
    const start = Math.max(1, state.page - 2);
    const end = Math.min(totalPages, start + 4);
    for(let page = start; page <= end; page += 1){
      makeBtn(String(page), page === state.page, false, () => { state.page = page; refresh(); });
    }
    makeBtn('下一页', false, state.page >= totalPages, () => { if(state.page < totalPages){ state.page += 1; refresh(); } });
  }

  function wireSave(){
    const saveBtn = qsa('button').find((b) => (b.textContent || '').includes('保存品牌故事'));
    if(!saveBtn) return;
    saveBtn.addEventListener('click', async () => {
      const merchantId = localStorage.getItem('stitch_last_merchant_id');
      if(!merchantId) return toast?.('未选择商家', 'error');
      const drawer = document.getElementById('merchantDrawer');
      const story = drawer?.querySelector('textarea')?.value || '';
      try{
        const current = await api(`/api/merchants/${merchantId}`);
        await api(`/api/merchants/${merchantId}`, { method: 'PUT', body: { story, score: Number(current.merchant.score) || 4.8, status: current.merchant.status || 'ACTIVE' } });
        rememberMerchant({ ...current.merchant, story, updated_at: new Date().toISOString() });
        toast?.('已保存', 'success');
        await refresh(false);
      }catch(err){
        toast?.('保存失败：请先登录', 'error');
      }
    });
  }

  wireTopNav();
  wireToolbar();
  wireSave();

  async function refresh(fetch = true){
    const merchants = fetch ? await loadMerchants() : state.merchants;
    renderTable(merchants);
    wirePagination();
    renderMerchantInfoPanel();
  }

  refresh();
})();
