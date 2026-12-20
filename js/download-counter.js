(() => {
  'use strict';
  const widget = document.getElementById('download-counter');
  const label = widget?.querySelector('[data-count]');
  const download = document.getElementById('download');
  const endpoint = widget?.dataset.endpoint;
  if (!label || !download || !endpoint || location.protocol !== 'https:') return;
  let api;
  try {
    api = new URL(endpoint);
    if (api.protocol !== 'https:' || api.pathname !== '/api/count' ||
        api.username || api.password || api.search || api.hash) return;
  } catch { return; }
  const paths = new Set(Object.values(window.SVPCatalog?.localFiles || {}));
  const key = 'svp.download-browser.v1';
  const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
  const formatter = new Intl.NumberFormat('ru-RU');
  const cachedKey = 'svp.download-total.v1';
  let lastCount;
  try {
    const saved = localStorage.getItem(cachedKey);
    const n = saved === null ? NaN : Number(saved);
    if (Number.isSafeInteger(n) && n >= 0) lastCount = n;
  } catch { /* Optional display cache. */ }
  let getBusy = false, postBusy = false, timer = 0, nextRetry = 0;
  const reachable = () => navigator.onLine !== false;
  function show(state) {
    widget.dataset.state = state;
    label.textContent = lastCount === undefined
      ? (state === 'loading' ? '…' : 'нет связи')
      : (state === 'live' ? '' : '≈ ') + formatter.format(lastCount);
    widget.title = state === 'live' ? 'Учитывается первое скачивание с каждого браузера'
      : lastCount === undefined ? 'Сервер счётчика пока не ответил' : 'Последнее полученное число';
  }
  show(reachable() ? 'loading' : 'unavailable');
  function update(count) {
    if (!Number.isSafeInteger(count) || count < 0) return false;
    lastCount = Math.max(lastCount ?? count, count);
    try { localStorage.setItem(cachedKey, String(lastCount)); } catch {}
    show('live');
    return true;
  }
  async function request(body) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6500);
    try {
      const result = await fetch(api, {
        method: body ? 'POST' : 'GET', mode: 'cors', credentials: 'omit',
        cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
        signal: controller.signal,
        ...(body ? { headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body), keepalive: true } : {})
      });
      if (!result.ok) return false;
      const data = await result.json();
      return update(data?.count);
    } catch { return false; }
    finally { clearTimeout(timeout); }
  }
  function read() {
    try {
      const state = JSON.parse(localStorage.getItem(key));
      return state && typeof state.id === 'string' && uuid.test(state.id) &&
        typeof state.done === 'boolean' ? state : null;
    } catch { return null; }
  }
  function write(state) {
    try { localStorage.setItem(key, JSON.stringify(state)); return true; }
    catch { return false; }
  }
  function reserve() {
    const present = read();
    if (present) return present;
    const id = globalThis.crypto?.randomUUID?.();
    if (!id || !uuid.test(id)) return null;
    const state = { id, done: false };
    return write(state) ? state : null;
  }
  async function submit(state) {
    if (!state || state.done || postBusy || !reachable() || Date.now() < nextRetry) return;
    postBusy = true;
    try {
      const bytes = new TextEncoder().encode('svp-browser-v1:' + state.id);
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      const hash = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
      if (await request({key: hash})) {
        if (read()?.id === state.id) write({ id: state.id, done: true });
        return;
      }
      nextRetry = Date.now() + 45000;
    } catch { nextRetry = Date.now() + 45000; }
    finally { postBusy = false; }
  }
  async function refresh() {
    if (document.hidden || getBusy) return;
    if (!reachable()) { show('unavailable'); return; }
    getBusy = true;
    try { if (!await request()) show('unavailable'); }
    finally { getBusy = false; }
  }
  function cycle() {
    clearInterval(timer);
    timer = 0;
    if (document.hidden) return;
    const tick = () => { void refresh(); void submit(read()); };
    tick();
    timer = setInterval(tick, 12000);
  }
  download.addEventListener('click', event => {
    if (!event.isTrusted || event.defaultPrevented || !reachable() ||
        download.getAttribute('aria-disabled') === 'true' ||
        !download.hasAttribute('download')) return;
    if (!paths.has(download.getAttribute('href'))) return;
    const acquire = reserve;
    if (navigator.locks?.request) {
      void navigator.locks.request(key, acquire).then(submit).catch(() => submit(acquire()));
    } else { void submit(acquire()); }
  });
  document.addEventListener('visibilitychange', cycle);
  addEventListener('online', cycle);
  addEventListener('offline', () => show('unavailable'));
  cycle();
})();
