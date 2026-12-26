/* ==========================================================================
   FOLD® — Hero voxel sea
   Canvas dot-matrix ocean with the giant headline mirrored, refracted and
   distorted across rolling 3D-like ripples. Idle swell + pointer/touch ripples.
   Self-contained classic script (CSP script-src 'self', no inline code).
   ========================================================================== */
(function () {
  'use strict';

  const canvas = document.getElementById('heroSea');
  if (!canvas) return;
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;

  const wrap = canvas.parentElement;
  const hero = canvas.closest('.hero') || wrap;
  const reducedMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const TAU = Math.PI * 2;
  const FONT_STACK = '"Inter Tight", "Helvetica Neue", Helvetica, Arial, sans-serif';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  let reduced = !!reducedMq.matches;
  let W = 1, H = 1, dpr = 1;
  let cols = 0, rows = 0;
  let horizon = 0, bottomY = 0;
  let baseSize = 3;

  // Mobile-only reflection layout (strictly <= 768px; desktop path untouched).
  let isMobile = false;
  let mBandTop = 0, mBandBottom = 0, mBandH = 1;
  const MOBILE_TEXT_SCALE = 0.58;

  // Per-cell projection cache (CSS pixel coordinates + world u/t).
  let gx = null, gy = null, gu = null, gt = null, gs = null, gsize = null;

  // Offscreen mirrored-headline alpha map.
  const textCanvas = document.createElement('canvas');
  const textCtx = textCanvas.getContext('2d', { willReadFrequently: true });
  let textW = 512, textH = 256, textAlpha = null;
  let textReady = false;

  // Palette buckets: ember red → warm cream white.
  const PALETTE_N = 20;
  const palette = [];
  for (let i = 0; i < PALETTE_N; i++) {
    const f = i / (PALETTE_N - 1);
    let r, g, b, a;
    if (f < 0.55) {
      const k = f / 0.55;
      r = lerp(92, 190, k);
      g = lerp(16, 48, k);
      b = lerp(12, 36, k);
      a = lerp(0.16, 0.58, k);
    } else {
      const k = (f - 0.55) / 0.45;
      r = lerp(190, 255, k);
      g = lerp(48, 244, k);
      b = lerp(36, 234, k);
      a = lerp(0.58, 0.96, k);
    }
    palette.push('rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + a.toFixed(3) + ')');
  }
  const buckets = palette.map(() => []);

  // Ripple sources spawned by pointer / touch movement.
  const ripples = [];
  const pointer = { x: -9999, y: -9999, active: false, lastSeen: 0 };
  let dragging = false;
  let lastSpawn = 0;
  let lastX = -9999, lastY = -9999;

  let rafId = 0;
  let running = false;
  let visible = true;
  let lastFrame = 0;

  function mobileHeadlineLines() {
    const nodes = hero.querySelectorAll('.hero__title .line__text');
    if (!nodes.length || !document.createRange) return null;
    const out = [];
    let lastTop = null;
    for (let i = 0; i < nodes.length; i++) {
      const textNode = nodes[i].firstChild;
      if (!textNode || textNode.nodeType !== 3) continue;
      const re = /\S+/g;
      let m;
      while ((m = re.exec(textNode.nodeValue))) {
        const range = document.createRange();
        range.setStart(textNode, m.index);
        range.setEnd(textNode, m.index + m[0].length);
        const rect = range.getBoundingClientRect();
        if (!rect || (!rect.width && !rect.height)) continue;
        if (lastTop === null || Math.abs(rect.top - lastTop) > Math.max(2, rect.height * 0.35)) {
          out.push([m[0]]);
          lastTop = rect.top;
        } else {
          out[out.length - 1].push(m[0]);
        }
      }
    }
    return out.length ? out.map(words => words.join(' ')) : null;
  }

  /* ------------------------------------------------------------------
     OFFSCREEN HEADLINE TEXT MAP
     ------------------------------------------------------------------ */
  function buildTextMap() {
    if (!textCtx) return;
    const aspect = W / Math.max(1, H);
    let lines;
    if (isMobile) lines = mobileHeadlineLines() || ['FOLD —', 'WHERE DESIGN', 'BECOMES', 'GROWTH.'];
    else if (aspect < 1.5) lines = ['FOLD — WHERE', 'DESIGN BECOMES', 'GROWTH.'];
    else if (aspect < 2.5) lines = ['FOLD — WHERE', 'DESIGN BECOMES', 'GROWTH.'];
    else lines = ['FOLD — WHERE DESIGN', 'BECOMES GROWTH.'];

    textW = Math.round(clamp(W * 0.82, 340, 1024));
    textCtx.font = '900 100px ' + FONT_STACK;
    textCtx.textAlign = 'center';
    textCtx.textBaseline = 'middle';

    let widest = 1;
    for (let i = 0; i < lines.length; i++) {
      const m = textCtx.measureText(lines[i]).width;
      if (m > widest) widest = m;
    }
    const fontSize = 100 * (textW * 0.92) / widest;
    const lineH = fontSize * 0.86;
    // Tight vertical crop: the reflection fills the sea plane's full depth
    // instead of sitting in a small band in the middle.
    textH = Math.max(48, Math.round(lineH * (lines.length - 1) + fontSize * 0.98));
    textCanvas.width = textW;
    textCanvas.height = textH;

    textCtx.clearRect(0, 0, textW, textH);
    textCtx.font = '900 ' + fontSize + 'px ' + FONT_STACK;
    textCtx.textAlign = 'center';
    textCtx.textBaseline = 'middle';
    textCtx.fillStyle = '#ffffff';
    const totalH = lineH * (lines.length - 1);
    const startY = textH / 2 - totalH / 2;
    for (let i = 0; i < lines.length; i++) {
      textCtx.fillText(lines[i], textW / 2, startY + i * lineH);
    }

    let data;
    try {
      data = textCtx.getImageData(0, 0, textW, textH).data;
    } catch (err) {
      data = null;
    }
    if (!data) { textAlpha = null; textReady = false; return; }

    const alpha = new Float32Array(textW * textH);
    for (let i = 0, n = textW * textH; i < n; i++) {
      alpha[i] = data[i * 4 + 3] / 255;
    }
    textAlpha = alpha;
    textReady = true;
  }

  function sampleText(u, v) {
    if (!textReady || !textAlpha) return 0;
    if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
    const fx = u * (textW - 1);
    const fy = v * (textH - 1);
    const x0 = fx | 0;
    const y0 = fy | 0;
    const x1 = x0 + 1 < textW ? x0 + 1 : x0;
    const y1 = y0 + 1 < textH ? y0 + 1 : y0;
    const dx = fx - x0;
    const dy = fy - y0;
    const row0 = y0 * textW;
    const row1 = y1 * textW;
    const a = textAlpha[row0 + x0] * (1 - dx) * (1 - dy) +
      textAlpha[row0 + x1] * dx * (1 - dy) +
      textAlpha[row1 + x0] * (1 - dx) * dy +
      textAlpha[row1 + x1] * dx * dy;
    return a;
  }

  /* ------------------------------------------------------------------
     MOBILE REFLECTION BAND
     Measures the empty space between the hero headline and the bottom
     subtitle/buttons so the reflection never overlaps either on <= 768px.
     ------------------------------------------------------------------ */
  function layoutTop(el) {
    let y = 0;
    let node = el;
    while (node && node !== hero) {
      y += node.offsetTop;
      node = node.offsetParent;
    }
    return y;
  }

  function measureMobileBand() {
    const titleEl = hero.querySelector('.hero__title');
    const bottomEl = hero.querySelector('.hero__bottom');
    let topLimit = H * 0.44;
    let botLimit = H * 0.80;
    if (titleEl) {
      const titleBottom = layoutTop(titleEl) + titleEl.offsetHeight;
      if (titleBottom > 0 && titleBottom < H * 0.9) topLimit = titleBottom;
    }
    if (bottomEl) {
      // Layout offsets ignore the hero fade transform, so resizing mid-scroll
      // still measures the real headline / actions gap.
      const top = layoutTop(bottomEl);
      if (top > H * 0.2 && top < H) botLimit = top;
    }
    const padTop = clamp(H * 0.018, 8, 18);
    const padBot = clamp(H * 0.022, 10, 22);
    const avail = botLimit - padBot - (topLimit + padTop);
    if (avail <= 24) {
      // No clear space between headline and bottom actions (e.g. short
      // landscape) — hide the reflection rather than overlap either.
      mBandTop = 0;
      mBandBottom = 0;
      mBandH = 0;
      return;
    }
    // Match the rendered headline's line aspect so the mirror reads as the
    // same text, scaled down, with a light perspective stretch for water.
    const refW = W * MOBILE_TEXT_SCALE;
    const aspectH = textReady && textW ? refW * (textH / textW) : refW * 0.43;
    const idealH = aspectH * 1.1;
    const bandH = clamp(idealH, 48, Math.min(175, avail * 0.9));
    const center = (topLimit + padTop + botLimit - padBot) / 2;
    mBandH = Math.max(40, bandH);
    mBandTop = center - mBandH / 2;
    mBandBottom = center + mBandH / 2;
    // Never let rounding push the band above the measured headline space.
    if (mBandTop < topLimit + padTop) {
      mBandTop = topLimit + padTop;
      mBandBottom = mBandTop + mBandH;
    }
    if (mBandBottom > botLimit - padBot) {
      mBandBottom = Math.max(mBandTop + 32, botLimit - padBot);
      mBandTop = mBandBottom - mBandH;
    }
  }

  /* ------------------------------------------------------------------
     GRID / RESIZE
     ------------------------------------------------------------------ */
  function buildGrid() {
    const count = cols * rows;
    gx = new Float32Array(count);
    gy = new Float32Array(count);
    gu = new Float32Array(count);
    gt = new Float32Array(count);
    gs = new Float32Array(count);
    gsize = new Float32Array(count);

    if (isMobile) {
      horizon = mBandTop;
      bottomY = mBandBottom;
      baseSize = Math.max(0.82, (W / cols) * 0.36);
      let mIdx = 0;
      for (let r = 0; r < rows; r++) {
        const t = (r + 0.5) / rows;
        const y = horizon + (bottomY - horizon) * Math.pow(t, 1.12);
        const scale = 0.38 + 0.62 * Math.pow(t, 1.1);
        const spread = 0.86 + 0.10 * t;
        for (let c = 0; c < cols; c++) {
          const u = (c + 0.5) / cols;
          gx[mIdx] = W * 0.5 + (u - 0.5) * W * spread;
          gy[mIdx] = y;
          gu[mIdx] = u;
          gt[mIdx] = t;
          gs[mIdx] = scale;
          gsize[mIdx] = baseSize * scale;
          mIdx++;
        }
      }
      return;
    }

    horizon = H * 0.055;
    bottomY = H * 1.05;
    baseSize = Math.max(1.15, (W / cols) * 0.31);

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const y = horizon + (bottomY - horizon) * Math.pow(t, 1.85);
      const scale = 0.16 + 0.84 * Math.pow(t, 1.55);
      const spread = 0.64 + 0.54 * t;
      for (let c = 0; c < cols; c++) {
        const u = (c + 0.5) / cols;
        gx[idx] = W * 0.5 + (u - 0.5) * W * spread;
        gy[idx] = y;
        gu[idx] = u;
        gt[idx] = t;
        gs[idx] = scale;
        gsize[idx] = baseSize * scale;
        idx++;
      }
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width || wrap.clientWidth || 1);
    H = Math.max(1, rect.height || wrap.clientHeight || 1);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    isMobile = window.innerWidth <= 768;
    if (isMobile) {
      buildTextMap();
      measureMobileBand();
      if (mBandH > 0) {
        cols = Math.round(clamp(W / 4.0, 64, 168));
        rows = Math.round(clamp(mBandH / 3.8, 18, 54));
      } else {
        cols = 1;
        rows = 1;
      }
    } else {
      cols = Math.round(clamp(W / 12.5, 50, 100));
      rows = Math.round(clamp(H / 11.5, 26, 42));
    }
    buildGrid();
    if (!isMobile) buildTextMap();
    wrap.classList.add('is-ready');

    if (reduced) {
      drawFrame(1.7);
    } else if (!running) {
      start();
    }
  }

  /* ------------------------------------------------------------------
     RENDER
     ------------------------------------------------------------------ */
  function spawnRipple(x, y, strength) {
    if (ripples.length > 9) ripples.shift();
    ripples.push({ x: x, y: y, born: performance.now() / 1000, strength: strength });
  }

  function drawFrame(nowSec) {
    if (!gx || !ctx) return;
    ctx.clearRect(0, 0, W, H);
    if (isMobile && mBandH <= 0) return;

    // Retire expired ripples.
    const nowMs = nowSec * 1000;
    let w = 0;
    for (let i = 0; i < ripples.length; i++) {
      if (nowSec - ripples[i].born < 1.65) ripples[w++] = ripples[i];
    }
    ripples.length = w;

    const pointerActive = pointer.active && !reduced && (nowMs - pointer.lastSeen < 190);
    const rippleCount = ripples.length;

    for (let i = 0; i < buckets.length; i++) buckets[i].length = 0;

    const count = cols * rows;
    for (let idx = 0; idx < count; idx++) {
      const u = gu[idx];
      const t = gt[idx];
      const x = gx[idx];
      const yBase = gy[idx];
      const scale = gs[idx];

      const wx = u * TAU;
      const wz = t * TAU;
      let wave = Math.sin(wx * 1.8 + wz * 1.1 + nowSec * 1.35) * 0.5 +
        Math.sin(wx * 0.8 - wz * 2.2 + nowSec * 1.9) * 0.32 +
        Math.sin(wx * 3.1 + wz * 2.6 - nowSec * 2.6) * 0.18;

      let ripple = 0;
      for (let k = 0; k < rippleCount; k++) {
        const rp = ripples[k];
        const age = nowSec - rp.born;
        if (age < 0 || age > 1.65) continue;
        const radius = age * 230;
        const dx = x - rp.x;
        const dy = yBase - rp.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const delta = d - radius;
        if (delta < -95 || delta > 95) continue;
        const band = Math.exp(-(delta * delta) / (2 * 38 * 38));
        ripple += Math.sin(delta * 0.11) * band * Math.exp(-age * 2.15) * rp.strength;
      }
      if (pointerActive) {
        const dx = x - pointer.x;
        const dy = yBase - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 620 * 620) {
          ripple += Math.sin(Math.sqrt(d2) * 0.065 - nowSec * 6) * Math.exp(-d2 / (170 * 170)) * 0.42;
        }
      }

      const h = wave + ripple;
      if (isMobile) {
        const lift = h * (0.9 + 8.5 * Math.pow(t, 1.2));
        const px = x;
        const py = yBase - lift;
        // Smaller, horizontally compressed mirror map with gentler distortion.
        const su = 0.5 + ((x / W) - 0.5) / MOBILE_TEXT_SCALE + wave * 0.0045 + ripple * 0.018;
        const sv = 1 - t + wave * 0.009 + ripple * 0.026;
        const ta = sampleText(su, sv);
        const edge = clamp(t / 0.10, 0, 1) * clamp((1 - t) / 0.10, 0, 1);
        const crest = clamp(0.5 + wave * 0.5, 0, 1);
        let intensity = (0.05 + crest * 0.08) * (0.55 + 0.45 * t);
        if (ripple > 0) intensity += ripple * 0.08;
        if (ta > 0.015) {
          const ink = Math.min(1, ta * 1.3);
          intensity += ink * (0.98 + 0.20 * crest + Math.max(0, ripple) * 0.10);
        }
        intensity = clamp(intensity * edge, 0, 0.999);

        let size = gsize[idx] * (0.84 + 0.22 * clamp(crest + ripple * 0.3, 0, 1));
        if (ta > 0.16) size *= 1.18;
        if (ripple > 0.08) size *= 1 + ripple * 0.08;
        if (size < 0.66) size = 0.66;

        const bi = (intensity * PALETTE_N) | 0;
        const arr = buckets[bi < PALETTE_N ? bi : PALETTE_N - 1];
        arr.push(px - size * 0.5, py - size * 0.5, size);
        continue;
      }
      const lift = h * (2.0 + 22.0 * Math.pow(t, 1.55));
      const px = x;
      const py = yBase - lift;

      // Headline reflection: sampled in world space, vertically flipped so it
      // reads as a mirror image, then bent by the swell and pointer ripples.
      const su = u + wave * 0.01 + ripple * 0.028;
      const sv = 1 - t + wave * 0.016 + ripple * 0.04;
      const ta = sampleText(su, sv);

      const crest = clamp(0.5 + wave * 0.5, 0, 1);
      let intensity = (0.15 + crest * 0.22) * (0.62 + 0.38 * t);
      if (ripple > 0) intensity += ripple * 0.16;
      if (ta > 0.015) intensity += ta * (0.68 + 0.3 * crest + Math.max(0, ripple) * 0.14);
      intensity = clamp(intensity, 0, 0.999);

      let size = gsize[idx] * (0.84 + 0.3 * clamp(crest + ripple * 0.3, 0, 1));
      if (ta > 0.18) size *= 1.2;
      if (ripple > 0.08) size *= 1 + ripple * 0.14;
      if (size < 0.8) size = 0.8;

      const bi = (intensity * PALETTE_N) | 0;
      const arr = buckets[bi < PALETTE_N ? bi : PALETTE_N - 1];
      arr.push(px - size * 0.5, py - size * 0.5, size);
    }

    for (let b = 0; b < PALETTE_N; b++) {
      const arr = buckets[b];
      if (!arr.length) continue;
      ctx.fillStyle = palette[b];
      for (let k = 0; k < arr.length; k += 3) {
        ctx.fillRect(arr[k], arr[k + 1], arr[k + 2], arr[k + 2]);
      }
    }
  }

  function frame(now) {
    rafId = 0;
    if (!running || reduced || !visible || document.hidden) {
      running = false;
      return;
    }
    if (!lastFrame) lastFrame = now;
    // Keep elapsed time stable even after tab/visibility pauses.
    lastFrame = now;
    drawFrame(now / 1000);
    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduced || !visible || document.hidden) return;
    running = true;
    lastFrame = 0;
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  /* ------------------------------------------------------------------
     POINTER / TOUCH RIPPLES
     ------------------------------------------------------------------ */
  function toLocal(e) {
    const rect = canvas.getBoundingClientRect();
    const rx = rect.width || W;
    const ry = rect.height || H;
    return {
      x: (e.clientX - rect.left) * (W / rx),
      y: (e.clientY - rect.top) * (H / ry)
    };
  }

  function inSea(p) {
    return p.x > -50 && p.x < W + 50 && p.y > -40 && p.y < H + 40;
  }

  function onMove(e) {
    if (reduced) return;
    if (e.pointerType === 'touch' && !dragging) return;
    const p = toLocal(e);
    if (!inSea(p)) {
      if (e.pointerType !== 'touch') pointer.active = false;
      return;
    }
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.active = true;
    pointer.lastSeen = performance.now();

    const nowMs = performance.now();
    const dx = p.x - lastX;
    const dy = p.y - lastY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (nowMs - lastSpawn > 38 && dist > 7) {
      spawnRipple(p.x, p.y, clamp(dist / 46, 0.38, 1.25));
      lastSpawn = nowMs;
      lastX = p.x;
      lastY = p.y;
    }
  }

  function onDown(e) {
    if (reduced) return;
    if (e.target && e.target.closest && e.target.closest('a,button,input,textarea,select')) return;
    const p = toLocal(e);
    if (!inSea(p)) return;
    if (e.pointerType === 'touch') dragging = true;
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.active = true;
    pointer.lastSeen = performance.now();
    spawnRipple(p.x, p.y, e.pointerType === 'touch' ? 0.95 : 0.75);
    lastSpawn = performance.now();
    lastX = p.x;
    lastY = p.y;
  }

  function onUp() {
    if (dragging) dragging = false;
    if (pointer.active) {
      pointer.active = false;
    }
  }

  function onLeave(e) {
    if (e && e.pointerType === 'touch') {
      if (dragging) dragging = false;
      pointer.active = false;
    } else if (e && e.pointerType !== 'touch') {
      pointer.active = false;
    }
  }

  hero.addEventListener('pointermove', onMove, { passive: true });
  hero.addEventListener('pointerdown', onDown, { passive: true });
  hero.addEventListener('pointerup', onUp, { passive: true });
  hero.addEventListener('pointercancel', onUp, { passive: true });
  hero.addEventListener('pointerleave', onLeave, { passive: true });
  window.addEventListener('blur', onUp);

  // touch-action is set in CSS on the sea wrap; keep it explicit for old engines.
  wrap.style.touchAction = 'pan-y';

  /* ------------------------------------------------------------------
     LIFECYCLE
     ------------------------------------------------------------------ */
  let resizeRaf = 0;
  function handleResize() {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      resize();
    });
  }
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(handleResize);
    ro.observe(wrap);
  }
  window.addEventListener('resize', handleResize, { passive: true });

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      for (let i = 0; i < entries.length; i++) {
        if (entries[i].target !== hero) continue;
        visible = entries[i].isIntersecting;
        if (visible) start();
        else stop();
      }
    }, { threshold: 0.01 });
    io.observe(hero);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (visible) start();
  });

  const onReducedChange = () => {
    reduced = !!reducedMq.matches;
    ripples.length = 0;
    pointer.active = false;
    if (reduced) {
      stop();
      drawFrame(1.7);
    } else {
      start();
    }
  };
  if (reducedMq.addEventListener) reducedMq.addEventListener('change', onReducedChange);
  else if (reducedMq.addListener) reducedMq.addListener(onReducedChange);

  resize();

  // Rebuild the reflection once webfonts finish loading.
  function refreshAfterFonts() {
    if (isMobile) {
      // Re-measure the mobile band after webfonts settle the headline height.
      resize();
      return;
    }
    buildTextMap();
    if (reduced) drawFrame(1.7);
  }
  if (document.fonts && document.fonts.load) {
    try {
      document.fonts.load('900 100px "Inter Tight"').then(() => {
        refreshAfterFonts();
      }).catch(() => {});
    } catch (err) {}
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      refreshAfterFonts();
    }).catch(() => {});
  }

  window.FoldHeroSea = {
    resize: resize,
    pause: stop,
    play: start,
    ripple: function (x, y, strength) {
      spawnRipple(x, y, strength || 0.8);
    }
  };
})();
