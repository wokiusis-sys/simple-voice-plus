/* One time-based loop for the pixel equalizer and the snow inside the download card. */
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const track = window.SVPWave;
  const colors = ['#90bdb3', '#a0ccc0', '#aed8ca', '#bfe2d4', '#cfeadc'];
  const tau = Math.PI * 2;
  const layer = (name, cap) => {
    const canvas = document.getElementById(name);
    const ctx = canvas?.getContext('2d');
    return ctx ? { canvas, ctx, cap, w: 0, h: 0, visible: true } : null;
  };
  const wave = track ? layer('wave', 1.7) : null;
  const snow = layer('card-snow', 1.4);
  const layers = [wave, snow].filter(Boolean);
  if (!layers.length) return;
  let request = 0, last = null, elapsed = 0, lastWave = -Infinity, lastSnow = -Infinity;

  function resize({ canvas, ctx, cap, w, h }) {
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    const iw = Math.max(1, Math.round(w * dpr)), ih = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== iw || canvas.height !== ih) {
      canvas.width = iw; canvas.height = ih;
    }
    ctx.setTransform(w ? iw / w : 1, 0, 0, h ? ih / h : 1, 0, 0);
  }

  function paintWave(t) {
    const { ctx: c, w, h } = wave;
    if (!w || !h) return;
    c.clearRect(0, 0, w, h);
    const cols = track.cols, frame = t * track.hz % track.count, f0 = Math.floor(frame);
    const frac = frame - f0, o0 = f0 * cols, o1 = ((f0 + 1) % track.count) * cols;
    const step = w / cols, edge = Math.max(.58, step * .84);
    const maxRows = Math.min(h * .42, w * .158) / step, mid = h / 2 - edge / 2;
    for (let i = 0; i < cols; i++) {
      const first = track.heights[o0 + i], next = track.heights[o1 + i];
      const half = (first + (next - first) * frac) / 255 * maxRows;
      const x = (i + .5) * step - edge / 2;
      const shine = (.5 + .5 * Math.sin(i * .15 + t * 1.5)) * 1.12;
      for (let j = 0; j <= Math.ceil(half); j++) {
        const tip = Math.min(1, half + .62 - j);
        if (tip <= 0) continue;
        const ratio = j / (half + 1);
        c.fillStyle = colors[Math.min(4, Math.floor((1 - ratio) * 3 + shine))];
        c.globalAlpha = tip * (.93 - .30 * ratio * ratio);
        c.fillRect(x, mid + j * step, edge, edge);
        if (j) c.fillRect(x, mid - j * step, edge, edge);
      }
    }
    c.globalAlpha = 1;
  }

  // Draw three small sprites once. Canvas itself is clipped to the release card.
  function sprites() {
    const create = paint => {
      const img = document.createElement('canvas');
      img.width = img.height = 32;
      const c = img.getContext('2d');
      c.translate(16, 16);
      paint(c);
      return img;
    };
    return [
      create(c => {
        const haze = c.createRadialGradient(0, 0, 2, 0, 0, 16);
        haze.addColorStop(0, '#dffcf4d9'); haze.addColorStop(.44, '#dffcf466'); haze.addColorStop(1, '#dffcf400');
        c.fillStyle = haze; c.fillRect(-16, -16, 32, 32);
      }),
      create(c => {
        c.fillStyle = '#e6fff6';
        c.beginPath(); c.arc(0, 0, 10, 0, tau); c.fill();
      }),
      create(c => {
        c.strokeStyle = '#ddfff5'; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 2.4;
        for (let i = 0; i < 6; i++) {
          c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -13);
          c.moveTo(-4, -10); c.lineTo(0, -6.5); c.lineTo(4, -10);
          c.stroke(); c.rotate(tau / 6);
        }
      }),
    ];
  }
  const flakes = [];
  if (snow) {
    const images = sprites();
    let seed = 42047;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 44; i++) {
      const kind = i % 7 === 0 ? 2 : i % 3 === 0 ? 0 : 1, near = rnd();
      const depth = kind === 2 ? .74 + near * .26 : near;
      flakes.push({
        img: images[kind], kind, x: (i * .618034 + rnd() * .15) % 1, y: rnd(),
        size: kind === 2 ? 9 + 5.5 * near : 2.7 + 4.6 * depth,
        alpha: kind === 2 ? .20 + near * .19 : .13 + .47 * depth,
        speed: 9 + 14 * depth, phase: rnd() * tau, sway: 3 + rnd() * 11,
      });
    }
  }

  function paintSnow(t) {
    const { ctx: c, w, h } = snow;
    if (!w || !h) return;
    c.clearRect(0, 0, w, h);
    const n = Math.min(flakes.length, Math.max(24, Math.round(w * h / 4000)));
    const span = h + 26;
    for (let i = 0; i < n; i++) {
      const f = flakes[i], size = f.size;
      const x = 5 + f.x * (w - 10) + Math.sin(t * .55 + f.phase) * f.sway;
      const y = (f.y * span + t * f.speed) % span - 13;
      const fade = Math.max(0, Math.min(1, (y + 6) / 14, (h - y + 6) / 14));
      if (!fade) continue;
      c.globalAlpha = f.alpha * fade * (.87 + .13 * Math.sin(t * 1.3 + f.phase));
      if (f.kind === 2) {
        c.save(); c.translate(x, y); c.rotate(f.phase + t * .18);
        c.drawImage(f.img, -size / 2, -size / 2, size, size); c.restore();
      } else {
        c.drawImage(f.img, x - size / 2, y - size / 2, size, size);
      }
    }
    c.globalAlpha = 1;
  }

  const canRun = () => !document.hidden && !reduce.matches && layers.some(o => o.visible);
  const frame = () => wave?.w < 430 ? 1000 / 30 : 1000 / 36;
  function tick(now) {
    request = 0;
    if (!canRun()) { last = null; return; }
    if (last !== null) elapsed += Math.min(.09, (now - last) / 1000);
    last = now;
    if (wave?.visible && now - lastWave >= frame() - .8) {
      lastWave = now; paintWave(elapsed);
    }
    if (snow?.visible && now - lastSnow >= 1000 / 26 - .8) {
      lastSnow = now; paintSnow(elapsed);
    }
    request = requestAnimationFrame(tick);
  }
  function updateRun() {
    if (canRun()) {
      if (!request) request = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(request); request = 0; last = null;
    }
  }
  function refresh() {
    for (const o of layers) {
      o.w = o.canvas.clientWidth; o.h = o.canvas.clientHeight;
      resize(o);
    }
    const t = reduce.matches ? .55 : elapsed;
    if (wave) paintWave(t);
    if (snow) paintSnow(t);
  }
  function motionChanged() {
    refresh(); updateRun();
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const o = layers.find(item => item.canvas === entry.target);
        o.visible = entry.isIntersecting;
      }
      updateRun();
    });
    layers.forEach(o => observer.observe(o.canvas));
  }
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(refresh);
    layers.forEach(o => observer.observe(o.canvas));
  } else {
    addEventListener('resize', refresh, { passive: true });
  }
  document.addEventListener('visibilitychange', updateRun);
  if (reduce.addEventListener) reduce.addEventListener('change', motionChanged);
  else reduce.addListener(motionChanged);
  refresh(); updateRun();
})();
