(() => {
  'use strict';
  const id = name => document.getElementById(name);
  const dlg = id('installation'), note = id('note'), download = id('download');
  const viewportPage = document.querySelector('.page');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const cfg = window.SVPCatalog || {};
  const validVersion = v => typeof v === 'string' && v.length <= 24 && /^[0-9]+(?:\.[0-9]+)+$/.test(v);
  const validPath = p => typeof p === 'string' && p.length <= 240 &&
    /^(?:[\w.-]+\/)*[\w.-]+\.jar$/i.test(p) && !p.includes('..') && !p.split('/').includes('.');
  const declared = Array.isArray(cfg.versions) ? cfg.versions.filter(validVersion) : [];
  const releases = new Map();
  const catalog = cfg.releases || (cfg.modVersion && { [cfg.modVersion]: cfg.localFiles });
  for (const [mod, files] of Object.entries(catalog || {})) {
    if (!validVersion(mod) || !files || typeof files !== 'object') continue;
    const pairs = Object.entries(files).filter(([mc, path]) => validVersion(mc) && validPath(path));
    if (pairs.length) releases.set(mod, new Map(pairs));
  }

  let current = null;
  function makePicker(trigger, label, menu, change, { tray = menu, search, empty, scroller } = {}) {
    const wrapper = trigger.parentElement;
    let items = [], visible = [], selected;
    let timer = 0, typeTimer = 0, typed = '';

    function sync(v) {
      selected = v;
      label.textContent = v || 'Нет сборок';
      for (const b of items) b.setAttribute('aria-selected', String(b.dataset.version === v));
    }

    function render(versions, v) {
      items = versions.map(version => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'option'; b.dataset.version = version; b.tabIndex = -1;
        b.setAttribute('role', 'option'); b.textContent = version;
        b.addEventListener('click', () => {
          if (current !== api) return;
          close(true);
          change(version);
        });
        return b;
      });
      tray.replaceChildren(...items);
      if (search) search.hidden = items.length <= 12;
      resetFilter();
      trigger.disabled = !items.length;
      sync(v);
    }

    function filter() {
      const query = search?.value.trim() || '';
      visible = items.filter(b => {
        b.hidden = !b.dataset.version.includes(query);
        return !b.hidden;
      });
      if (empty) empty.hidden = visible.length > 0;
      menu.scrollTop = 0;
    }

    function resetFilter() {
      if (search) search.value = '';
      filter();
    }

    search?.addEventListener('input', filter);

    function focus(i) {
      const b = visible[(i + visible.length) % visible.length];
      if (!b) return;
      b.focus({ preventScroll: true });
      const top = b.offsetTop, bottom = top + b.offsetHeight;
      const inset = search && !search.hidden ? search.offsetHeight : 0;
      if (top < menu.scrollTop + inset) menu.scrollTop = Math.max(0, top - inset);
      else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
    }

    function fit() {
      if (current !== api) return;
      const rect = trigger.getBoundingClientRect();
      const bottom = rect.bottom + 6 + menu.offsetHeight;
      if (scroller) {
        const room = scroller.getBoundingClientRect();
        const extra = bottom + 8 - room.bottom;
        if (extra > 0) scroller.scrollTop += Math.min(extra, Math.max(0, rect.top - room.top - 8));
        return;
      }
      const needed = Math.max(0, bottom + 12 - viewportPage.getBoundingClientRect().bottom);
      document.body.style.setProperty('--menu-space', Math.ceil(needed) + 'px');
      if (bottom > innerHeight - 8) {
        const delta = Math.min(bottom - innerHeight + 8, Math.max(0, rect.top - 12));
        if (delta > 0) scrollBy(0, Math.ceil(delta));
      }
    }

    function open() {
      if (current === api || !items.length) return;
      current?.close(false, true);
      current = api;
      wrapper.classList.add('is-open');
      clearTimeout(timer);
      menu.classList.remove('closing'); menu.hidden = false; menu.inert = false;
      trigger.setAttribute('aria-expanded', 'true');
      resetFilter();
      if (search && !search.hidden && !matchMedia('(pointer: coarse)').matches) search.focus({ preventScroll: true });
      else focus(Math.max(0, visible.findIndex(b => b.dataset.version === selected)));
      fit();
    }

    function close(back = false, instant = false) {
      if (current !== api) return;
      current = null;
      wrapper.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      clearTimeout(typeTimer); typed = '';
      if (back) trigger.focus({ preventScroll: true });
      menu.inert = true;
      const done = () => {
        if (current === api) return;
        menu.hidden = true; menu.classList.remove('closing');
        if (!current) document.body.style.removeProperty('--menu-space');
      };
      clearTimeout(timer);
      if (reduce.matches || instant) done();
      else { menu.classList.add('closing'); timer = setTimeout(done, 130); }
    }

    trigger.addEventListener('click', () => current === api ? close(true) : open());
    trigger.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
    });
    menu.addEventListener('keydown', e => {
      if (current !== api) return;
      if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
      if (e.key === 'Tab' && search && e.target === search && !e.shiftKey && visible.length) {
        e.preventDefault(); focus(0); return;
      }
      if (e.key === 'Tab') { close(true, true); return; }
      if (search && e.target === search) {
        if (e.key === 'ArrowDown' && visible.length) { e.preventDefault(); focus(0); }
        else if (e.key === 'Enter' && visible.length === 1) { e.preventDefault(); visible[0].click(); }
        return;
      }
      const i = Math.max(0, visible.indexOf(document.activeElement));
      if (search && !search.hidden && e.key === 'ArrowUp' && i === 0) {
        e.preventDefault(); search.focus({ preventScroll: true }); return;
      }
      const keys = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: visible.length - 1 };
      if (Object.prototype.hasOwnProperty.call(keys, e.key)) { e.preventDefault(); focus(keys[e.key]); return; }
      if (/^[0-9.]$/.test(e.key)) {
        e.preventDefault(); clearTimeout(typeTimer); typed += e.key;
        const next = visible.findIndex(b => b.dataset.version.startsWith(typed));
        if (next >= 0) focus(next);
        typeTimer = setTimeout(() => { typed = ''; }, 650);
      }
    });
    const api = { wrapper, render, sync, close, fit };
    return api;
  }

  const mods = [...releases.keys()].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  let mod = releases.has(cfg.defaultModVersion) ? cfg.defaultModVersion : mods[0];
  let mc;
  try { mc = localStorage.getItem('svp.minecraft'); } catch { }
  const gamePicker = makePicker(id('game'), id('value'), id('choices'), v => {
    mc = v;
    gamePicker.sync(mc);
    try { localStorage.setItem('svp.minecraft', mc); } catch { }
    updateDownload();
  });
  const modPicker = makePicker(id('mod'), id('mod-value'), id('mod-choices'), selectMod);

  function selectMod(v) {
    if (!releases.has(v)) return;
    mod = v;
    modPicker.sync(mod);
    showMinecraft();
  }

  function showMinecraft() {
    const files = releases.get(mod);
    const versions = files ? [...new Set([...declared, ...files.keys()])].filter(v => files.has(v)) : [];
    if (!files?.has(mc)) mc = versions[0];
    gamePicker.render(versions, mc);
    updateDownload();
  }

  function updateDownload() {
    const path = releases.get(mod)?.get(mc);
    if (!path) {
      download.removeAttribute('href'); download.removeAttribute('download');
      download.setAttribute('aria-disabled', 'true');
      note.textContent = 'Для этой версии сборка пока не опубликована.';
      return;
    }
    const filename = path.split('/').pop();
    download.href = path;
    download.download = filename;
    download.removeAttribute('aria-disabled');
    note.textContent = filename;
  }

  function outsidePicker(e) {
    if (current && !current.wrapper.contains(e.target)) current.close();
  }
  document.addEventListener('pointerdown', outsidePicker);
  document.addEventListener('focusin', outsidePicker);
  addEventListener('resize', () => current?.fit(), { passive: true });
  download.addEventListener('click', e => { if (download.getAttribute('aria-disabled') === 'true') e.preventDefault(); });

  modPicker.render(mods, mod);
  showMinecraft();

  function bindDialog(panel, focusTarget) {
    let source, timer, afterClose, outsideDown = false;
    const closeButton = panel.querySelector('.close');
    function open(button) {
      current?.close(false, true);
      clearTimeout(timer);
      panel.classList.remove('closing');
      source = button;
      afterClose = undefined;
      if (!panel.open) panel.showModal();
      (focusTarget?.() || closeButton).focus({ preventScroll: true });
    }
    function close(onClosed) {
      if (!panel.open || panel.classList.contains('closing')) return;
      afterClose = onClosed;
      current?.close(false, true);
      if (reduce.matches) { panel.close(); return; }
      panel.classList.add('closing');
      timer = setTimeout(() => { if (panel.open) panel.close(); }, 140);
    }
    function outside(e) {
      if (e.target !== panel) return false;
      const r = panel.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    }
    closeButton.addEventListener('click', () => close());
    panel.addEventListener('cancel', e => { e.preventDefault(); close(); });
    panel.addEventListener('pointerdown', e => { outsideDown = outside(e); });
    panel.addEventListener('pointercancel', () => { outsideDown = false; });
    panel.addEventListener('click', e => { if (outsideDown && outside(e)) close(); outsideDown = false; });
    panel.addEventListener('close', () => {
      if (panel.open) return;
      clearTimeout(timer);
      panel.classList.remove('closing');
      outsideDown = false;
      if (afterClose) { const go = afterClose; afterClose = undefined; go(); }
      else if (source?.isConnected) source.focus({ preventScroll: true });
    });
    return { open, close };
  }

  const guide = bindDialog(dlg);
  document.querySelectorAll('[data-guide]').forEach(button =>
    button.addEventListener('click', () => guide.open(button)));

  const changelog = id('changelog');
  const historyButton = id('history-picker');
  const title = id('history-title'), content = id('history-content'), action = id('history-download');
  const compareVersions = new Intl.Collator('en', { numeric: true });
  const readNotes = Array.isArray(window.SVPChangelog) ? window.SVPChangelog : [];
  const archive = [...new Map(readNotes.filter(entry => validVersion(entry?.version) &&
    typeof entry.title === 'string').map(entry => [entry.version, entry])).values()]
    .sort((a, b) => compareVersions.compare(b.version, a.version));
  let active;
  const byVersion = new Map(archive.map(entry => [entry.version, entry]));
  const historyPicker = makePicker(historyButton, id('history-version'), id('history-choices'), version => {
    showEntry(byVersion.get(version));
    historyPicker.sync(version);
  }, { tray: id('history-options'), search: id('history-search'), empty: id('history-empty'), scroller: changelog });
  const notes = bindDialog(changelog, () => historyButton);
  historyPicker.render(archive.map(entry => entry.version), archive[0]?.version);

  function showEntry(entry) {
    active = entry;
    title.textContent = entry.title;
    const blocks = [];
    if (entry.intro) {
      const intro = document.createElement('p');
      intro.className = 'release-summary';
      intro.textContent = entry.intro;
      blocks.push(intro);
    }
    for (const group of entry.groups || []) {
      const heading = document.createElement('h4'), bullets = document.createElement('ul');
      heading.textContent = group.title;
      bullets.className = 'release-points';
      for (const item of group.items || []) {
        const bullet = document.createElement('li');
        bullet.textContent = item;
        bullets.append(bullet);
      }
      blocks.push(heading, bullets);
    }
    content.replaceChildren(...blocks);
    action.querySelector('span').textContent = 'Скачать ' + entry.version;
    action.hidden = !releases.has(entry.version);
  }

  id('updates').disabled = !archive.length;
  id('updates').addEventListener('click', e => {
    if (!archive.length) return;
    if (!active) showEntry(archive[0]);
    changelog.scrollTop = 0;
    notes.open(e.currentTarget);
  });
  action.addEventListener('click', e => {
    e.preventDefault();
    if (!active || !releases.has(active.version)) return;
    selectMod(active.version);
    notes.close(() => {
      id('release').scrollIntoView({ block: 'center', behavior: reduce.matches ? 'instant' : 'smooth' });
      (download.hasAttribute('href') ? download : id('mod')).focus({ preventScroll: true });
    });
  });
})();
