(() => {
  'use strict';
  const id = name => document.getElementById(name);
  const game = id('game'), value = id('value'), menu = id('choices'), dlg = id('installation');
  const note = id('note'), download = id('download'), all = id('all');
  const viewportPage = document.querySelector('.page');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const records = new Map(), validVersion = v => typeof v === 'string' && v.length <= 24 && /^[0-9]+(?:\.[0-9]+)+$/.test(v);
  const cfg = window.SVPCatalog || {};
  const declared = Array.isArray(cfg.versions) ? cfg.versions.filter(validVersion) : [];
  const versions = declared.length ? [...new Set(declared)] : ['26.2'];
  const versionSet = new Set(versions);
  const modVersion = validVersion(cfg.modVersion) ? cfg.modVersion : '1.7.0';
  const expectedFiles = new Map(versions.map(v => ['simple-voice-plus-fabric-' + v + '-' + modVersion + '.jar', v]));
  let label = 'Локальный просмотр. Файлы мода не включены в этот архив.';
  let menuTimer = 0, dialogTimer = 0, typeTimer = 0, typed = '', opener;
  const getCached = () => { try { return localStorage.getItem('svp.minecraft'); } catch { return null; } };
  const setCached = v => { try { localStorage.setItem('svp.minecraft', v); } catch { /* Optional on file://. */ } };
  const cached = getCached();
  let chosen = versionSet.has(cached) ? cached : versions[0];

  // This trusted, opt-in manifest is for local files alongside the HTML, never remote URLs.
  for (const [mc, path] of Object.entries(cfg.localFiles || {})) {
    if (versionSet.has(mc) && typeof path === 'string' && path.length <= 240 &&
        /^(?:[\w.-]+\/)*[\w.-]+\.jar$/i.test(path) && !path.includes('..') && !path.split('/').includes('.')) {
      records.set(mc, { url: path, filename: path.split('/').pop(), local: true });
    }
  }

  const opts = versions.map(v => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'option'; b.dataset.mc = v; b.tabIndex = -1;
    b.setAttribute('role', 'option'); b.textContent = v;
    b.addEventListener('click', () => { if (expanded()) { select(v, true); closeMenu(true); } });
    return b;
  });
  menu.append(...opts);

  function select(v, save = false) {
    if (!versionSet.has(v)) return;
    chosen = v; value.textContent = v;
    if (save) setCached(v);
    opts.forEach(b => b.setAttribute('aria-selected', String(b.dataset.mc === v)));
    const file = records.get(v);
    if (!file) {
      download.removeAttribute('href'); download.removeAttribute('download');
      download.setAttribute('aria-disabled', 'true');
      note.textContent = label;
      return;
    }
    download.href = file.url;
    download.removeAttribute('aria-disabled');
    if (file.local) download.download = file.filename;
    else download.removeAttribute('download');
    const size = file.size === undefined ? '' : ' · ' + (file.size / 1048576).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' МБ';
    note.textContent = file.filename + size;
  }

  const expanded = () => game.getAttribute('aria-expanded') === 'true';
  const activeIdx = () => Math.max(0, opts.indexOf(document.activeElement));
  function focusOpt(i) {
    const b = opts[(i + opts.length) % opts.length];
    b.focus({ preventScroll: true });
    const top = b.offsetTop, bottom = top + b.offsetHeight;
    if (top < menu.scrollTop) menu.scrollTop = top;
    else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
  }
  function ensureMenuSpace() {
    if (!expanded()) return;
    // Use the unanimated height so menu reveal cannot move the layout.
    const trigger = game.getBoundingClientRect();
    const bottom = trigger.bottom + 6 + menu.offsetHeight;
    const needed = Math.max(0, bottom + 12 - viewportPage.getBoundingClientRect().bottom);
    document.body.style.setProperty('--menu-space', Math.ceil(needed) + 'px');
    if (bottom > innerHeight - 8) {
      const delta = Math.min(bottom - innerHeight + 8, Math.max(0, trigger.top - 12));
      if (delta > 0) scrollBy(0, Math.ceil(delta));
    }
  }
  function openMenu() {
    clearTimeout(menuTimer); menu.classList.remove('closing'); menu.hidden = false;
    game.setAttribute('aria-expanded', 'true');
    focusOpt(versions.indexOf(chosen)); ensureMenuSpace();
  }
  function closeMenu(back = false, instant = false) {
    if (!expanded()) return;
    game.setAttribute('aria-expanded', 'false'); clearTimeout(typeTimer); typed = '';
    if (back) game.focus({ preventScroll: true });
    const done = () => {
      if (expanded()) return;
      if (menu.contains(document.activeElement)) game.focus({ preventScroll: true });
      menu.hidden = true; menu.classList.remove('closing');
      document.body.style.removeProperty('--menu-space');
    };
    clearTimeout(menuTimer);
    if (reduce.matches || instant) done();
    else { menu.classList.add('closing'); menuTimer = setTimeout(done, 130); }
  }
  function outsidePicker(e) { if (!(e.target instanceof Element) || !e.target.closest('.picker')) closeMenu(); }
  game.addEventListener('click', () => expanded() ? closeMenu(true) : openMenu());
  game.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openMenu(); }
  });
  menu.addEventListener('keydown', e => {
    if (!expanded()) return;
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); return; }
    // Return focus to the trigger first; do not prevent default Tab / Shift+Tab.
    if (e.key === 'Tab') { closeMenu(true, true); return; }
    const keys = { ArrowDown: activeIdx() + 1, ArrowUp: activeIdx() - 1, Home: 0, End: opts.length - 1 };
    if (Object.prototype.hasOwnProperty.call(keys, e.key)) { e.preventDefault(); focusOpt(keys[e.key]); return; }
    if (/^[0-9.]$/.test(e.key)) {
      e.preventDefault(); clearTimeout(typeTimer); typed += e.key;
      const k = versions.findIndex(v => v.startsWith(typed));
      if (k >= 0) focusOpt(k);
      typeTimer = setTimeout(() => { typed = ''; }, 650);
    }
  });
  document.addEventListener('pointerdown', outsidePicker);
  document.addEventListener('focusin', outsidePicker);
  addEventListener('resize', ensureMenuSpace, { passive: true });
  download.addEventListener('click', e => { if (download.getAttribute('aria-disabled') === 'true') e.preventDefault(); });

  const closeButton = dlg.querySelector('.close');
  function openGuide(button) {
    closeMenu(false, true); clearTimeout(dialogTimer); dlg.classList.remove('closing');
    opener = button;
    if (!dlg.open) dlg.showModal();
    closeButton.focus({ preventScroll: true });
  }
  function closeGuide() {
    if (!dlg.open || dlg.classList.contains('closing')) return;
    if (reduce.matches) { dlg.close(); return; }
    dlg.classList.add('closing');
    dialogTimer = setTimeout(() => { if (dlg.open && dlg.classList.contains('closing')) dlg.close(); }, 140);
  }
  document.querySelectorAll('[data-guide]').forEach(b => b.addEventListener('click', () => openGuide(b)));
  closeButton.addEventListener('click', closeGuide);
  dlg.addEventListener('cancel', e => { e.preventDefault(); closeGuide(); });
  let outsideDown = false;
  function outsideDialog(e) {
    if (e.target !== dlg) return false;
    const r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }
  dlg.addEventListener('pointerdown', e => { outsideDown = outsideDialog(e); });
  dlg.addEventListener('pointercancel', () => { outsideDown = false; });
  dlg.addEventListener('click', e => { if (outsideDown && outsideDialog(e)) closeGuide(); outsideDown = false; });
  dlg.addEventListener('close', () => {
    if (dlg.open) return;
    clearTimeout(dialogTimer); dlg.classList.remove('closing'); outsideDown = false;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });

  function repoParts(input) {
    if (typeof input !== 'string') return null;
    const match = input.trim().match(/^([a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?)\/([-\w.]{1,100})$/i);
    if (!match || match[2] === '.' || match[2] === '..') return null;
    return match.slice(1);
  }
  const http = /^https?:$/.test(location.protocol), host = location.hostname.toLowerCase();
  const user = host.endsWith('.github.io') ? host.slice(0, -10) : '';
  const project = location.pathname.split('/').filter(Boolean)[0];
  const repo = repoParts(cfg.repository) || (user ? repoParts(user + '/' + (!project || project === 'index.html' ? host : project)) : null);
  if (http && !repo) label = 'Для сайта пока не подключён каталог сборок.';
  select(chosen);
  if (!http || !repo || records.size === versions.length) return;
  const releaseBase = 'https://github.com/' + repo.join('/') + '/releases';
  all.hidden = false; all.href = releaseBase;
  label = 'Проверяем опубликованные сборки…'; select(chosen);

  function assetURL(input, filename) {
    if (typeof input !== 'string' || input.length > 1024 || /[\s\\]/.test(input) || !input.startsWith('https://')) return null;
    try {
      const url = new URL(input);
      if (url.origin !== 'https://github.com' || url.username || url.password || url.search || url.hash) return null;
      const p = url.pathname.split('/');
      if (p.length !== 7 || p[1].toLowerCase() !== repo[0].toLowerCase() || p[2].toLowerCase() !== repo[1].toLowerCase() ||
          p[3] !== 'releases' || p[4] !== 'download' || p[6] !== filename) return null;
      const tag = decodeURIComponent(p[5]);
      if (!tag || /^\.{1,2}$/.test(tag) || /[/\\\u0000-\u0020\u007f]/.test(tag)) return null;
      return url.href;
    } catch { return null; }
  }

  (async () => {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const response = await fetch('https://api.github.com/repos/' + repo.join('/') + '/releases?per_page=100', {
        signal: ctl.signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!Array.isArray(data)) throw Error();
      for (const r of data.slice(0, 100)) {
        if (!r || r.draft !== false || r.prerelease !== false || !Array.isArray(r.assets)) continue;
        for (const file of r.assets) {
          if (!file || typeof file.name !== 'string') continue;
          const v = expectedFiles.get(file.name);
          if (!v || records.has(v)) continue;
          const url = assetURL(file.browser_download_url, file.name);
          if (url) records.set(v, { url, filename: file.name, size: Number.isSafeInteger(file.size) && file.size >= 0 ? file.size : undefined });
        }
      }
      label = 'Для этой версии сборка пока не опубликована.';
    } catch {
      label = 'Не удалось загрузить список сборок. Проверь раздел «Все релизы».';
    } finally { clearTimeout(timer); select(chosen); }
  })();
})();
