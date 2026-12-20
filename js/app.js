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

  let current = null, dialogTimer = 0, opener;
  function makePicker(trigger, label, menu, change) {
    const wrapper = trigger.parentElement;
    let items = [], selected;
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
      menu.replaceChildren(...items);
      trigger.disabled = !items.length;
      sync(v);
    }

    function focus(i) {
      const b = items[(i + items.length) % items.length];
      if (!b) return;
      b.focus({ preventScroll: true });
      const top = b.offsetTop, bottom = top + b.offsetHeight;
      if (top < menu.scrollTop) menu.scrollTop = top;
      else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
    }

    function fit() {
      if (current !== api) return;
      const rect = trigger.getBoundingClientRect();
      const bottom = rect.bottom + 6 + menu.offsetHeight;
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
      focus(Math.max(0, items.findIndex(b => b.dataset.version === selected)));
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
      if (e.key === 'Tab') { close(true, true); return; }
      const i = Math.max(0, items.indexOf(document.activeElement));
      const keys = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 };
      if (Object.prototype.hasOwnProperty.call(keys, e.key)) { e.preventDefault(); focus(keys[e.key]); return; }
      if (/^[0-9.]$/.test(e.key)) {
        e.preventDefault(); clearTimeout(typeTimer); typed += e.key;
        const next = items.findIndex(b => b.dataset.version.startsWith(typed));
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
  const modPicker = makePicker(id('mod'), id('mod-value'), id('mod-choices'), v => {
    mod = v;
    modPicker.sync(mod);
    showMinecraft();
  });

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

  const closeButton = dlg.querySelector('.close');
  function openGuide(button) {
    current?.close(false, true); clearTimeout(dialogTimer); dlg.classList.remove('closing');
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

})();
