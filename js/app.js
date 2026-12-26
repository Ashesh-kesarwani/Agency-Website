/* ==========================================================================
   FOLD® — Web Design & Development Studio
   Motion, scroll and interaction layer.
   Uses the self-hosted libraries in js/vendor (GSAP, ScrollTrigger, SplitText,
   CustomEase, Lenis) with graceful CSS/native fallbacks when unavailable.
   ========================================================================== */
/* Wait for database-driven content to render before wiring animations/interactions.
   api.js resolves even on network errors so the saved fallback markup still works. */
if (window.FOLD_DATA_READY) {
  try { await window.FOLD_DATA_READY; } catch (err) { console.warn('[FOLD] using fallback content:', err); }
}
/* Wait for webfonts before measuring/splitting headings into lines. */
if (document.fonts && document.fonts.ready) {
  try { await document.fonts.ready; } catch (err) {}
}

(function () {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const pad2 = n => String(n).padStart(2, '0');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const vh = () => window.innerHeight;
  const html = document.documentElement;

  /* ------------------------------------------------------------------
     MOTION STACK — GSAP + ScrollTrigger + SplitText + CustomEase + Lenis
     The same easing curves and timing language as the reference site.
     ------------------------------------------------------------------ */
  const GS = window.gsap;
  const hasGsap = !!(GS && window.ScrollTrigger);
  const motionOk = hasGsap && !reduced;
  const desktopMq = window.matchMedia('(min-width: 901px)');
  if (motionOk) {
    html.classList.add('motion-ready');
    try { GS.registerPlugin(window.ScrollTrigger, window.SplitText, window.CustomEase); } catch (err) {}
    if (window.CustomEase) {
      try {
        window.CustomEase.create('default-ease', '0.24, 1, 0.36, 1');
        window.CustomEase.create('in-out-quint', '0.83, 0, 0.17, 1');
        window.CustomEase.create('out-quint', '0.22, 1, 0.36, 1');
        window.CustomEase.create('out-expo', '0.16, 1, 0.3, 1');
      } catch (err) {}
    }
  }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (!location.hash) window.scrollTo(0, 0);

  /* Lenis smooth scroll — duration 1.2, vertical, smooth wheel; driven by the GSAP ticker. */
  let lenis = null;
  if (window.Lenis && !reduced) {
    lenis = new window.Lenis({ duration: 1.2, orientation: 'vertical', smoothWheel: true });
    html.classList.add('lenis-active');
    if (hasGsap) {
      lenis.scrollSpeed = 0;
      let prevS = lenis.scroll, prevT = performance.now();
      GS.ticker.add(time => {
        const now = time * 1000;
        const dt = Math.max(1, now - prevT);
        const s = lenis.scroll;
        lenis.scrollSpeed = Math.abs((s - prevS) / dt) * 1000;
        prevS = s; prevT = now;
        lenis.raf(now);
      });
      GS.ticker.lagSmoothing(0);
      lenis.on('scroll', window.ScrollTrigger.update);
    } else {
      const raf = time => { lenis.raf(time); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
    lenis.stop();
  }
  function startLenis() { if (lenis && lenis.isStopped) lenis.start(); }
  function stopLenis() { if (lenis && !lenis.isStopped) lenis.stop(); }

  /* ------------------------------------------------------------------
     PRELOADER — reference timing: 1.2s counter on in-out-quint, then exit.
     ------------------------------------------------------------------ */
  const body = document.body;
  const loaderBar = $('#loaderBar');
  const loaderCount = $('#loaderCount');
  const preloader = $('#preloader');
  let loaderDone = false;
  let loaderTl = null;

  function finishLoader() {
    if (loaderDone) return;
    loaderDone = true;
    if (loaderBar) loaderBar.style.transform = 'scaleX(1)';
    if (loaderCount) loaderCount.textContent = '100';
    body.classList.remove('is-loading');
    body.classList.add('is-loaded');
    if (!location.hash) window.scrollTo(0, 0);
    if (lenis) { try { lenis.resize(); lenis.scrollTo(0, { immediate: true, force: true }); } catch (err) {} }
    setTimeout(startLenis, 120);
    syncScrollState();
    scheduleFX();
    startTestimonialTimer();
    if (motionOk && window.ScrollTrigger) setTimeout(() => window.ScrollTrigger.refresh(), 80);
  }

  function runLoader() {
    if (reduced || !motionOk || !preloader) {
      if (preloader) preloader.style.display = 'none';
      // Defer until module evaluation finishes so scroll FX bindings are initialised.
      queueMicrotask(finishLoader);
      return;
    }
    const counter = { value: 0 };
    loaderTl = GS.timeline({ defaults: { ease: 'in-out-quint' } });
    loaderTl.fromTo(counter, { value: 0 }, {
      value: 100, duration: 1.2, roundProps: 'value',
      onUpdate: () => { if (loaderCount) loaderCount.textContent = pad2(Math.round(counter.value)); }
    }, 0);
    loaderTl.fromTo(loaderBar, { scaleX: 0 }, { scaleX: 1, duration: 1.2, ease: 'in-out-quint' }, 0);
    loaderTl.fromTo('.preloader__mark', { yPercent: 24, autoAlpha: 0, scale: 0.88 }, { yPercent: 0, autoAlpha: 1, scale: 1, duration: 0.9, ease: 'out-quint' }, 0);
    loaderTl.fromTo('.preloader__word, .preloader__bar, .preloader__meta', { y: 22, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.75, stagger: 0.07, ease: 'out-quint' }, 0.08);
    loaderTl.add(() => finishLoader(), 1.2);
    loaderTl.to('.preloader__inner', { yPercent: -22, autoAlpha: 0, duration: 0.5, ease: 'in-out-quint' }, 1.2);
    loaderTl.to(preloader, {
      autoAlpha: 0, duration: 1, ease: 'in-out-quint',
      onComplete: () => { preloader.style.display = 'none'; }
    }, 1.2);
    // safety net in case the ticker is throttled (hidden tab)
    setTimeout(finishLoader, 2600);
  }
  runLoader();

  /* ------------------------------------------------------------------
     REVEAL OBSERVER
     ------------------------------------------------------------------ */
  const revealEls = $$('.line, [data-reveal], .reveal-img, .studio__figure');
  // Stagger siblings that reveal together
  const groups = new Map();
  revealEls.forEach(el => {
    const p = el.parentElement;
    if (!groups.has(p)) groups.set(p, []);
    groups.get(p).push(el);
  });
  groups.forEach(list => {
    if (list.length < 2) return;
    list.forEach((el, i) => {
      if (!el.style.getPropertyValue('--d') && el.hasAttribute('data-reveal') && !el.closest('.why__features') ) {
        el.style.setProperty('--d', (i * 0.07).toFixed(2) + 's');
      }
    });
  });

  const inView = new Set();
  let io = null;
  if ('IntersectionObserver' in window && !reduced) {
    io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) {
          en.target.classList.add('is-inview');
          inView.add(en.target);
          io.unobserve(en.target);
        }
      });
    }, { root: null, rootMargin: '0px 0px -9% 0px', threshold: 0.08 });
    revealEls.forEach(el => {
      if (el.closest('.hero')) return; // hero is driven by body.is-loaded
      io.observe(el);
    });
    // Pinned sections: headline lines in the about/hero panels are driven manually
    $$('.about .line, .hero .line').forEach(el => el.classList.add('is-inview'));
  } else {
    revealEls.forEach(el => el.classList.add('is-inview'));
  }

  /* ------------------------------------------------------------------
     HEADER / NAV / MOBILE MENU
     ------------------------------------------------------------------ */
  const sideNav = $('#sideNav');
  const navToggle = $('#navToggle');
  const navToggleSign = $('#navToggleSign');
  const navLinks = $$('#navMini a');
  // Reference-style dual-text hover swap for the fixed navigation links.
  navLinks.forEach(a => {
    if (a.querySelector('.nav-swap')) return;
    const sup = a.querySelector('sup');
    const label = a.textContent.replace(sup ? sup.textContent : '', '').trim();
    if (!label) return;
    a.textContent = '';
    if (sup) a.appendChild(sup);
    const wrap = document.createElement('span');
    wrap.className = 'nav-swap';
    const a1 = document.createElement('span'); a1.className = 'nav-swap__a'; a1.textContent = label;
    const a2 = document.createElement('span'); a2.className = 'nav-swap__b'; a2.setAttribute('aria-hidden', 'true'); a2.textContent = label;
    wrap.appendChild(a1); wrap.appendChild(a2);
    a.appendChild(wrap);
  });
  if (navToggle) {
    navToggle.addEventListener('click', () => {
      const collapsed = sideNav.classList.toggle('is-collapsed');
      navToggle.setAttribute('aria-expanded', String(!collapsed));
      navToggle.setAttribute('aria-label', collapsed ? 'Open quick navigation' : 'Close quick navigation');
      if (navToggleSign) navToggleSign.textContent = collapsed ? '+' : '−';
      if (!collapsed) {
        body.classList.remove('nav-hidden');
        if (motionOk && navLinks.length) {
          GS.killTweensOf(navLinks);
          GS.fromTo(navLinks, { y: -18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.3, stagger: 0.025, ease: 'in-out-quint', clearProps: 'transform,opacity,visibility' });
        }
      }
    });
  }
  // Reference navigation: collapse the quick-nav once the page is scrolled past 150px,
  // unless the visitor is hovering it. Scrolling back to the top re-opens nothing abruptly.
  function collapseNav() {
    if (!sideNav || sideNav.classList.contains('is-collapsed')) return;
    sideNav.classList.add('is-collapsed');
    if (navToggle) {
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.setAttribute('aria-label', 'Open quick navigation');
    }
    if (navToggleSign) navToggleSign.textContent = '+';
  }

  const mobileMenu = $('#mobileMenu');
  const mobileMenuBtn = $('#mobileMenuBtn');
  const mobileMenuClose = $('#mobileMenuClose');
  // Mask each mobile menu link content so it can slide down from behind the row edge.
  $$('.mobile-menu__nav a').forEach(a => {
    if (a.querySelector('.mm-link__in')) return;
    const inner = document.createElement('span');
    inner.className = 'mm-link__in';
    while (a.firstChild) inner.appendChild(a.firstChild);
    a.appendChild(inner);
  });
  let menuOpen = false;
  function openMenu() {
    if (!mobileMenu) return;
    menuOpen = true;
    mobileMenu.classList.add('is-open');
    mobileMenu.setAttribute('aria-hidden', 'false');
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'true');
    body.classList.add('mobile-menu-open');
    stopLenis();
    if (mobileMenuClose) mobileMenuClose.focus();
  }
  function closeMenu() {
    if (!mobileMenu || !menuOpen) return;
    menuOpen = false;
    mobileMenu.classList.remove('is-open');
    mobileMenu.setAttribute('aria-hidden', 'true');
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
    body.classList.remove('mobile-menu-open');
    startLenis();
  }
  if (mobileMenuBtn) mobileMenuBtn.addEventListener('click', openMenu);
  if (mobileMenuClose) mobileMenuClose.addEventListener('click', closeMenu);
  if (mobileMenu) mobileMenu.addEventListener('click', e => {
    if (e.target.closest('a[href^="#"]')) closeMenu();
  });
  if (sideNav) {
    sideNav.addEventListener('mouseenter', () => body.classList.remove('nav-hidden'));
  }

  /* ------------------------------------------------------------------
     SMOOTH SCROLL — Lenis (1.2s duration) + native fallback
     ------------------------------------------------------------------ */
  let modalOpen = false;
  const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  function syncScrollState() {
    if (lenis) { try { lenis.resize(); } catch (err) {} }
    if (window.ScrollTrigger && !reduced) window.ScrollTrigger.refresh();
  }

  window.addEventListener('scroll', () => {
    scheduleFX();
  }, { passive: true });

  window.addEventListener('resize', () => {
    syncScrollState();
    scheduleFX();
  });

  function scrollTarget(el) {
    if (!el) return 0;
    const top = el.getBoundingClientRect().top + window.scrollY;
    // The overlapped About transition lands on its fully revealed editorial state.
    if (el.id === 'about' && !reduced && el.offsetHeight > window.innerHeight + 10) {
      return top + el.offsetHeight - window.innerHeight;
    }
    return top;
  }

  function goTo(el) {
    if (!el) return;
    const dest = clamp(scrollTarget(el), 0, maxScroll());
    if (lenis) {
      lenis.scrollTo(dest, { duration: 1.2, force: true });
    } else {
      window.scrollTo({ top: dest, behavior: reduced ? 'auto' : 'smooth' });
    }
  }

  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (!href || href.charAt(0) !== '#' || href.length < 2) return;
    const el = document.querySelector(href);
    if (!el) return;
    e.preventDefault();
    if (modalOpen) closeModal(true);
    if (menuOpen) closeMenu();
    goTo(el);
  });

  /* ------------------------------------------------------------------
     CUSTOM CURSOR
     ------------------------------------------------------------------ */
  const cursor = $('#cursor');
  const cursorLabel = $('#cursorLabel');
  let cx = -200, cy = -200, tx = -200, ty = -200, cursorRaf = null;
  const canCursor = finePointer && !reduced && cursor;
  if (canCursor) {
    body.classList.add('has-cursor');
    cursor.classList.add('is-hidden');
    window.addEventListener('mousemove', e => {
      tx = e.clientX; ty = e.clientY;
      if (cursorRaf === null) cursorRaf = requestAnimationFrame(cursorLoop);
    }, { passive: true });
    document.addEventListener('mouseleave', () => cursor.classList.add('is-hidden'));
    document.addEventListener('mouseenter', () => cursor.classList.remove('is-hidden'));
    document.addEventListener('mouseover', e => {
      const labelled = e.target.closest('[data-cursor]');
      const hoverEl = e.target.closest('a, button, [role="button"], .loc-tab, .case');
      if (labelled) {
        if (cursorLabel) cursorLabel.textContent = labelled.getAttribute('data-cursor') || '';
        cursor.classList.add('is-label');
        cursor.classList.remove('is-hover');
      } else {
        cursor.classList.remove('is-label');
        cursor.classList.toggle('is-hover', !!hoverEl);
      }
    });
  }
  function cursorLoop() {
    cx += (tx - cx) * 0.2;
    cy += (ty - cy) * 0.2;
    if (cursor) {
      cursor.style.setProperty('--cx', cx.toFixed(2));
      cursor.style.setProperty('--cy', cy.toFixed(2));
    }
    if (Math.abs(tx - cx) > 0.15 || Math.abs(ty - cy) > 0.15) {
      cursorRaf = requestAnimationFrame(cursorLoop);
    } else {
      cursorRaf = null;
    }
  }

  /* ------------------------------------------------------------------
     SERVICES — interactive list + image preview
     ------------------------------------------------------------------ */
  const serviceList = $('#serviceList');
  if (serviceList) {
    const items = $$('.service-item', serviceList);
    const imgA = $('#serviceImgA'), imgB = $('#serviceImgB');
    const countEl = $('#serviceCount'), capEl = $('#serviceCaption');
    const visual = $('.services__visual');
    let active = 0, swapTimer = null;

    function setService(i, scrollActive) {
      i = clamp(i, 0, items.length - 1);
      if (i === active && items[i].classList.contains('is-active')) return;
      active = i;
      items.forEach((it, k) => {
        const on = k === i;
        it.classList.toggle('is-active', on);
        const btn = $('.service-row', it);
        if (btn) btn.setAttribute('aria-pressed', String(on));
      });
      const btn = $('.service-row', items[i]);
      const src = btn.getAttribute('data-img');
      const alt = btn.getAttribute('data-alt') || '';
      const caption = btn.getAttribute('data-caption') || '';
      if (countEl) countEl.textContent = pad2(i + 1) + ' / ' + pad2(items.length);
      if (capEl) {
        if (motionOk) {
          GS.killTweensOf(capEl);
          GS.fromTo(capEl, { autoAlpha: 0, y: 8 }, {
            autoAlpha: 1, y: 0, duration: 0.55, ease: 'out-quint', delay: 0.12,
            onStart: () => { capEl.textContent = caption; }
          });
        } else {
          capEl.textContent = caption;
        }
      }
      const activeBtn = $('.service-row', items[i]);
      const activeName = activeBtn ? $('.service-row__name', activeBtn) : null;
      if (motionOk && activeName) {
        GS.fromTo(activeName, { y: 16, autoAlpha: 0.25 }, { y: 0, autoAlpha: 1, duration: 0.5, ease: 'out-quint', overwrite: 'auto' });
      }
      if (imgA && imgB && src) {
        clearTimeout(swapTimer);
        imgB.src = src;
        imgB.alt = alt;
        visual && visual.setAttribute('aria-label', alt);
        const reveal = () => {
          imgB.classList.add('is-active');
          swapTimer = setTimeout(() => {
            imgA.src = src;
            imgA.alt = alt;
            imgA.classList.add('is-active');
            imgB.classList.remove('is-active');
          }, 820);
        };
        if (imgB.decode) { imgB.decode().then(reveal).catch(reveal); } else { setTimeout(reveal, 60); }
      }
      if (scrollActive) {
        const dest = items[i].getBoundingClientRect().top + window.scrollY - vh() * 0.35;
        if (lenis) lenis.scrollTo(dest, { duration: 1.0 });
        else window.scrollTo({ top: dest, behavior: reduced ? 'auto' : 'smooth' });
      }
    }
    items.forEach((it, i) => {
      const btn = $('.service-row', it);
      if (!btn) return;
      btn.addEventListener('mouseenter', () => { if (finePointer) setService(i); });
      btn.addEventListener('focus', () => setService(i));
      btn.addEventListener('click', () => setService(i));
    });
    $$('[data-service-jump]').forEach(a => {
      a.addEventListener('click', () => {
        setTimeout(() => setService(parseInt(a.getAttribute('data-service-jump'), 10) || 0), 80);
      });
    });
  }

  /* ------------------------------------------------------------------
     TESTIMONIALS SLIDER
     ------------------------------------------------------------------ */
  const tSection = $('[data-testimonials]');
  let tTimer = null, tActive = 0, tInView = false, tPaused = false;
  if (tSection) {
    const slider = $('[data-testimonials-slider]', tSection);
    const slides = $$('.t-slide', slider);
    const dots = $$('.t-dot', slider);
    const curEl = $('#tCurrent');

    let tFirst = true;
    function showT(n, user) {
      const prev = tActive;
      tActive = (n + slides.length) % slides.length;
      slides.forEach((s, i) => {
        const on = i === tActive;
        s.classList.toggle('is-active', on);
        s.setAttribute('aria-hidden', String(!on));
      });
      if (motionOk && !tFirst && prev !== tActive) {
        const incoming = $('.t-slide.is-active .t-slide__inner', slider);
        if (incoming) {
          const parts = $$(':scope > *', incoming);
          GS.killTweensOf(parts);
          GS.fromTo(parts, { y: 34, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, stagger: 0.08, ease: 'out-quint', delay: 0.12, clearProps: 'transform' });
        }
      }
      tFirst = false;
      dots.forEach((d, i) => {
        const on = i === tActive;
        d.classList.toggle('is-active', on);
        d.setAttribute('aria-selected', String(on));
      });
      if (curEl) curEl.textContent = pad2(tActive + 1);
      if (user) restartTimer();
    }
    function restartTimer() {
      clearInterval(tTimer); tTimer = null;
      if (reduced || !tInView || tPaused) return;
      tTimer = setInterval(() => showT(tActive + 1), 6800);
    }
    const prevBtn = $('#tPrev'), nextBtn = $('#tNext');
    if (prevBtn) prevBtn.addEventListener('click', () => showT(tActive - 1, true));
    if (nextBtn) nextBtn.addEventListener('click', () => showT(tActive + 1, true));
    dots.forEach((d, i) => d.addEventListener('click', () => showT(i, true)));
    tSection.addEventListener('mouseenter', () => { tPaused = true; restartTimer(); });
    tSection.addEventListener('mouseleave', () => { tPaused = false; restartTimer(); });
    tSection.addEventListener('focusin', () => { tPaused = true; restartTimer(); });
    tSection.addEventListener('focusout', () => { tPaused = false; restartTimer(); });

    // Swipe / drag
    let sx = null;
    slider.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      sx = e.clientX;
    });
    slider.addEventListener('pointerup', e => {
      if (sx === null) return;
      const dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 48) showT(tActive + (dx < 0 ? 1 : -1), true);
    });
    slider.addEventListener('pointercancel', () => { sx = null; });

    tSection.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') { showT(tActive - 1, true); }
      if (e.key === 'ArrowRight') { showT(tActive + 1, true); }
    });
    if ('IntersectionObserver' in window) {
      const tio = new IntersectionObserver(en => {
        tInView = en[0].isIntersecting && en[0].intersectionRatio > 0.35;
        restartTimer();
      }, { threshold: [0, 0.35, 0.7] });
      tio.observe(tSection);
    }
    window.__startTestimonials = () => { tInView = true; restartTimer(); };
  }
  function startTestimonialTimer() { if (window.__startTestimonials) window.__startTestimonials(); }

  /* ------------------------------------------------------------------
     LOCATIONS — tabs, live local clocks
     ------------------------------------------------------------------ */
  const locSection = $('#locations');
  let locIdx = 0;
  const LOCS = [
    {
      eyebrow: 'DESIGN & ENGINEERING HQ — INDIA',
      title: 'AHMEDABAD.',
      desc: 'Where strategy, design and code come together. Our 14-person team ships websites for ambitious brands across nine countries from Prahlad Nagar — and we like to meet every client face to face, wherever they are.',
      address: '704 Titanium Heights, Prahlad Nagar,<br>Ahmedabad 380015, Gujarat, India',
      phone: '+91 79 4000 1200', phoneHref: 'tel:+917940001200',
      zone: 'IST (UTC +5:30)', tz: 'Asia/Kolkata', bg: 'assets/images/location-1.webp'
    },
    {
      eyebrow: 'CLIENT & PARTNERSHIP HUB — UAE',
      title: 'DUBAI.',
      desc: 'Our gateway to the Gulf. From Bay Square we host client workshops, partner with regional talent and support brands launching across the Middle East — with the same senior team on every call.',
      address: 'Bay Square, Business Bay,<br>Dubai, United Arab Emirates',
      phone: '+971 4 000 1200', phoneHref: 'tel:+97140001200',
      zone: 'GST (UTC +4)', tz: 'Asia/Dubai', bg: 'assets/images/location-2.webp'
    }
  ];
  function locTime(tz) {
    try {
      return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date());
    } catch (err) { return '--:--:--'; }
  }
  let locTl = null;
  let bgCurrent = null, bgOther = null;
  const locTitleEl = locSection ? $('#locTitle', locSection) : null;
  const locDescEl = locSection ? $('[data-loc-desc]', locSection) : null;
  let locTitleIn = null, locDescIn = null;
  if (locSection && locTitleEl && locDescEl) {
    // Mask wrappers for the reference-style slide-out / slide-in title & description transition.
    locTitleIn = document.createElement('span');
    locTitleIn.className = 'loc-title-in';
    while (locTitleEl.firstChild) locTitleIn.appendChild(locTitleEl.firstChild);
    locTitleEl.appendChild(locTitleIn);
    locDescIn = document.createElement('span');
    locDescIn.className = 'loc-desc-in';
    while (locDescEl.firstChild) locDescIn.appendChild(locDescEl.firstChild);
    locDescEl.appendChild(locDescIn);
    locDescEl.removeAttribute('data-loc-desc');
  }

  function swapLocBg(src, animate) {
    if (!locSection) return;
    const bg = bgCurrent || $('#locBgImg', locSection);
    if (!bg) return;
    if (!bgOther) {
      bgCurrent = bg;
      bgOther = document.createElement('img');
      bgOther.alt = '';
      bgOther.setAttribute('aria-hidden', 'true');
      bgOther.width = 1800; bgOther.height = 1012;
      bgOther.decoding = 'async';
      bgOther.style.opacity = '0';
      bgOther.style.zIndex = '1';
      const wrap = bg.parentElement;
      if (wrap) wrap.appendChild(bgOther);
    }
    if (!animate || !motionOk) {
      bgCurrent = bg;
      bg.src = src;
      if (bgOther) { bgOther.style.opacity = '0'; }
      return;
    }
    const prev = bgCurrent, next = bgOther;
    next.src = src;
    const run = () => {
      GS.killTweensOf([prev, next]);
      GS.set(next, { zIndex: 2 });
      GS.set(prev, { zIndex: 1 });
      GS.fromTo(next, { opacity: 0, scale: 1.24 }, { opacity: 1, scale: 1.02, duration: 1.2, ease: 'out-quint' });
      GS.to(prev, {
        opacity: 0, duration: 1.2, ease: 'out-quint',
        onComplete: () => {
          bgCurrent = next; bgOther = prev;
          GS.set(prev, { zIndex: 1 });
        }
      });
    };
    if (next.decode) next.decode().then(run).catch(run);
    else if (next.complete) run(); else { next.onload = run; }
  }

  function setLocation(i, animate) {
    if (!locSection) return;
    i = clamp(i, 0, LOCS.length - 1);
    if (animate && i === locIdx) return;
    locIdx = i;
    const d = LOCS[locIdx];
    $$('.loc-tab', locSection).forEach((t, k) => {
      t.classList.toggle('is-active', k === locIdx);
      t.setAttribute('aria-selected', String(k === locIdx));
    });
    const set = (sel, html) => { const el = $(sel, locSection); if (el) el.innerHTML = html; };
    const updateDOM = () => {
      set('[data-loc-label]', d.eyebrow);
      set('[data-loc-line]', 'STUDIO IN');
      set('[data-loc-title]', d.title);
      if (locDescIn) locDescIn.textContent = d.desc;
      else if (locDescEl) locDescEl.textContent = d.desc;
      set('[data-loc-address]', d.address);
      set('[data-loc-zone]', d.zone);
      const phone = $('[data-loc-phone]', locSection);
      if (phone) { phone.textContent = d.phone; phone.href = d.phoneHref; }
      const panel = $('[data-loc-panel]', locSection);
      if (panel) panel.setAttribute('aria-labelledby', 'locTab' + locIdx);
      set('[data-loc-clock]', locTime(d.tz));
    };
    if (animate && motionOk && locTitleIn && locDescIn) {
      if (locTl) locTl.kill();
      const fadeEls = [
        $('[data-loc-label]', locSection),
        $('[data-loc-address]', locSection),
        $('[data-loc-zone]', locSection),
        $('[data-loc-phone]', locSection)
      ].filter(Boolean);
      locTl = GS.timeline();
      locTl.to(locTitleIn, { yPercent: -112, duration: 0.34, ease: 'out-quint' }, 0)
        .to(locDescIn, { yPercent: -108, duration: 0.32, ease: 'out-quint' }, 0.02)
        .add(() => updateDOM(), 0.18)
        .fromTo(locTitleIn, { yPercent: 112 }, { yPercent: 0, duration: 0.55, ease: 'out-quint', immediateRender: false }, 0.2)
        .fromTo(locDescIn, { yPercent: 108 }, { yPercent: 0, duration: 0.55, ease: 'out-quint', immediateRender: false }, 0.27)
        .fromTo(fadeEls, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.04, ease: 'out-quint', clearProps: 'transform', immediateRender: false }, 0.22);
    } else {
      updateDOM();
    }
    swapLocBg(d.bg, !!animate);
  }
  if (locSection) {
    $$('.loc-tab', locSection).forEach((t, i) => t.addEventListener('click', () => setLocation(i, true)));
    setLocation(0, false);
  }
  setInterval(() => {
    if (!locSection) return;
    const el = $('[data-loc-clock]', locSection);
    if (el) el.textContent = locTime(LOCS[locIdx].tz);
  }, 1000);

  /* ------------------------------------------------------------------
     PROJECT MODAL
     ------------------------------------------------------------------ */
  const PROJECTS = {
    aurelia: {
      num: '001', tag: 'FASHION · SHOPIFY PLUS', title: 'Aurelia Atelier', img: 'assets/images/work-aurelia.webp', alt: 'Aurelia Atelier luxury fashion e-commerce website mockup',
      summary: 'A digital flagship for a modern luxury atelier.',
      text: 'Aurelia Atelier had outgrown a template store that couldn’t tell its craft story. We rebuilt the entire buying experience around editorial pacing, made-to-measure booking and a checkout that feels as considered as the clothes.',
      services: ['Art direction', 'UX & UI design', 'Shopify Plus build', 'Custom theme', 'CRO & analytics'],
      results: [['+38%', 'Conversion rate, first quarter'], ['2.1s', 'LCP on mobile, down from 5.4s'], ['+64%', 'Average order value']]
    },
    northline: {
      num: '002', tag: 'B2B SAAS · PRODUCT SITE', title: 'Northline', img: 'assets/images/work-northline.webp', alt: 'Northline SaaS analytics dashboard website mockup',
      summary: 'Making complex logistics data feel effortless.',
      text: 'Northline’s product was powerful, but their site explained features instead of outcomes. We repositioned the story, designed a modular page system and built a blazing-fast front end that turns traffic into qualified demos.',
      services: ['Positioning & messaging', 'UX architecture', 'UI design system', 'Next.js front end', 'CMS & CRM integration'],
      results: [['2×', 'Qualified demo requests'], ['−46%', 'Bounce rate on pricing'], ['98', 'Lighthouse performance score']]
    },
    oakhouse: {
      num: '003', tag: 'HOSPITALITY · DIRECT BOOKING', title: 'Oakhouse', img: 'assets/images/work-oakhouse.webp', alt: 'Oakhouse boutique hotel website mockup with direct booking bar',
      summary: 'A boutique hotel that finally books direct.',
      text: 'With most reservations leaking to OTAs, Oakhouse needed a direct-booking experience guests would prefer. We paired cinematic storytelling with a frictionless availability bar and a local guide that keeps guests on the site.',
      services: ['Digital direction', 'UX & UI design', 'Headless CMS build', 'Booking engine integration', 'Local SEO'],
      results: [['+52%', 'Direct bookings'], ['−28%', 'OTA commission spend'], ['+3.4pt', 'Search conversion rate']]
    },
    kanso: {
      num: '004', tag: 'HOME · E-COMMERCE', title: 'Kanso', img: 'assets/images/work-kanso.webp', alt: 'Kanso homeware e-commerce website mockup',
      summary: 'Quiet design. Loud results.',
      text: 'Kanso’s handmade homeware deserved a store as calm and tactile as the objects themselves. We built a restrained, editorial storefront with generous photography, smart bundles and a checkout that gets out of the way.',
      services: ['E-commerce strategy', 'Art direction', 'Theme build', 'Subscriptions & bundles', 'Lifecycle email flows'],
      results: [['+47%', 'Revenue per visitor'], ['+31%', 'Repeat purchase rate'], ['1.4s', 'Mobile load time']]
    },
    atlas: {
      num: '005', tag: 'ARCHITECTURE · PORTFOLIO', title: 'Atlas Architecture', img: 'assets/images/work-atlas.webp', alt: 'Atlas Architecture studio portfolio website mockup in monochrome',
      summary: 'A portfolio with the presence of a monograph.',
      text: 'Atlas wanted their built work to feel as considered online as it does in print. The result is a monochrome, grid-led archive with cinematic project pages and a tailor-made CMS the studio can curate in minutes.',
      services: ['Content architecture', 'Art direction', 'Portfolio UI design', 'Sanity CMS', 'Motion & transitions'],
      results: [['3.2×', 'Time on site'], ['+85%', 'Inbound project enquiries'], ['100', 'Accessibility audit score']]
    },
    pulse: {
      num: '006', tag: 'FITNESS · WEBSITE + APP', title: 'Pulse', img: 'assets/images/work-pulse.webp', alt: 'Pulse fitness membership website and mobile app UI mockup',
      summary: 'One brand, one seamless membership journey.',
      text: 'Pulse ran four disconnected tools for classes, memberships and content. We designed a unified digital experience — a conversion-led website plus a companion app — so members can book, train and manage everything in one place.',
      services: ['Service design', 'UX & UI design', 'Web app development', 'API integrations', 'Design system'],
      results: [['+61%', 'Trial-to-member conversion'], ['−35%', 'Admin time per week'], ['4.9★', 'App store rating']]
    },
    juniper: {
      num: '007', tag: 'COFFEE · DTC SUBSCRIPTION', title: 'Juniper Roasters', img: 'assets/images/work-juniper.webp', alt: 'Juniper Coffee Roasters e-commerce storefront mockup',
      summary: 'From local roastery to national DTC brand.',
      text: 'Juniper had a loyal café following, but their online shop couldn’t keep up. We crafted a warm, story-driven storefront and a flexible subscription flow that makes trying new roasts feel like a monthly ritual.',
      services: ['Brand expression online', 'Shopify build', 'Subscription experience', 'Custom checkout', 'Lifecycle email design'],
      results: [['+58%', 'Subscription sign-ups'], ['+24%', 'Checkout completion'], ['+41%', 'Customer lifetime value']]
    },
    ember: {
      num: '008', tag: 'LOGISTICS · ENTERPRISE', title: 'Ember Logistics', img: 'assets/images/work-ember.webp', alt: 'Ember logistics platform landing page mockup in dark amber interface',
      summary: 'A serious platform, with a human face.',
      text: 'Ember’s freight platform could save shippers weeks, but the old site buried the value under jargon. We rebuilt the narrative around real outcomes, designed a clear product tour and engineered a landing system their growth team can ship with.',
      services: ['Value proposition', 'Enterprise web design', 'Landing page system', 'Next.js build', 'A/B testing setup'],
      results: [['+73%', 'Marketing-qualified leads'], ['−37%', 'Cost per acquisition'], ['11', 'Landing pages shipped']]
    }
  };
  const modal = $('#projectModal');
  let lastFocus = null;
  function openModal(key) {
    const live = (window.__FOLD_PROJECTS__ || {})[key];
    const p = live || PROJECTS[key];
    if (!p || !modal) return;
    lastFocus = document.activeElement;
    $('#pmTag').textContent = 'CASE STUDY — ' + p.num;
    $('#pmTitle').textContent = p.title;
    $('#pmSummary').textContent = p.summary;
    $('#pmText').textContent = p.text;
    const img = $('#pmImage'); img.src = p.img; img.alt = p.alt;
    const pmServices = $('#pmServices'), pmResults = $('#pmResults');
    if (pmServices) {
      pmServices.textContent = '';
      (p.services || []).forEach(item => { const li = document.createElement('li'); li.textContent = item; pmServices.appendChild(li); });
    }
    if (pmResults) {
      pmResults.textContent = '';
      (p.results || []).forEach(r => {
        const row = document.createElement('div');
        const dt = document.createElement('dt'); dt.textContent = r[0] || '';
        const dd = document.createElement('dd'); dd.textContent = r[1] || '';
        row.appendChild(dt); row.appendChild(dd); pmResults.appendChild(row);
      });
    }
    const visit = $('#pmVisit');
    if (visit) {
      if (p.websiteUrl && /^https?:\/\//i.test(p.websiteUrl)) {
        visit.href = p.websiteUrl;
        visit.hidden = false;
      } else {
        visit.hidden = true;
        visit.removeAttribute('href');
      }
    }
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    body.classList.add('modal-open');
    modalOpen = true;
    stopLenis();
    setTimeout(() => { const c = $('#projectModalClose'); if (c) c.focus(); }, 60);
  }
  function closeModal(keepFocus) {
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    body.classList.remove('modal-open');
    modalOpen = false;
    if (!menuOpen) startLenis();
    syncScrollState();
    if (!keepFocus && lastFocus) lastFocus.focus();
  }
  if (modal) {
    $$('.case').forEach(c => c.addEventListener('click', () => openModal(c.getAttribute('data-project'))));
    const closeBtn = $('#projectModalClose');
    if (closeBtn) closeBtn.addEventListener('click', () => closeModal());
    const back = $('.project-modal__backdrop', modal);
    if (back) back.addEventListener('click', () => closeModal());
    modal.addEventListener('keydown', e => {
      if (e.key === 'Tab') {
        const focusables = $$('button, a[href], input, select, textarea', modal).filter(el => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0], last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (modalOpen) closeModal();
      else if (menuOpen) closeMenu();
    }
  });

  /* ------------------------------------------------------------------
     CONTACT FORM
     ------------------------------------------------------------------ */
  const form = $('#contactForm');
  if (form) {
    const statusEl = $('#formStatus');
    const submitBtn = $('.btn--submit', form);
    const rules = {
      name: { test: v => v.trim().length >= 2, msg: 'Please tell us your name.' },
      email: { test: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), msg: 'Enter a valid email address.' },
      phone: { test: v => /^[+()\-\s\d]{7,30}$/.test(v.trim()) && v.replace(/\D/g, '').length >= 7, msg: 'Enter a valid phone number (7+ digits).' },
      service: { test: v => v.trim().length > 0, msg: 'Choose the service you need.' },
      message: { test: v => v.trim().length >= 10, msg: 'A few more details, please (10+ characters).' }
    };
    let sending = false;
    function setBtnLabel(text) {
      if (!submitBtn) return;
      const a = $('.swap-a', submitBtn) || $('span', submitBtn);
      const b = $('.swap-b', submitBtn);
      if (a) a.textContent = text;
      if (b) b.textContent = text;
    }
    function setFieldError(input, message) {
      const field = input.closest('.field');
      if (!field) return;
      field.classList.add('is-invalid');
      const err = $('.field__error', field);
      if (err) err.textContent = message || '';
      input.setAttribute('aria-invalid', 'true');
    }
    function validateField(input) {
      const rule = rules[input.name];
      if (!rule) return true;
      const field = input.closest('.field');
      const err = field ? $('.field__error', field) : null;
      const ok = rule.test(input.value || '');
      if (field) field.classList.toggle('is-invalid', !ok);
      if (err) err.textContent = ok ? '' : rule.msg;
      input.setAttribute('aria-invalid', String(!ok));
      return ok;
    }
    Object.keys(rules).forEach(name => {
      const input = form.elements[name];
      if (!input) return;
      input.addEventListener('blur', () => { if (input.value) validateField(input); });
      input.addEventListener('input', () => {
        const field = input.closest('.field');
        if (field && field.classList.contains('is-invalid')) validateField(input);
      });
      input.addEventListener('change', () => {
        const field = input.closest('.field');
        if (field && field.classList.contains('is-invalid')) validateField(input);
      });
    });
    function setStatus(message, kind) {
      if (!statusEl) return;
      statusEl.textContent = message || '';
      statusEl.classList.toggle('is-error', kind === 'error');
      statusEl.classList.toggle('is-success', kind === 'success');
    }
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (sending) return;
      let firstInvalid = null, valid = true;
      Object.keys(rules).forEach(name => {
        const input = form.elements[name];
        if (!input) return;
        const ok = validateField(input);
        if (!ok) { valid = false; if (!firstInvalid) firstInvalid = input; }
      });
      if (!valid) {
        setStatus('Almost there — please check the highlighted fields.', 'error');
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      sending = true;
      setStatus('Sending your inquiry…', 'loading');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.setAttribute('aria-busy', 'true'); }
      setBtnLabel('Sending…');

      const val = name => (form.elements[name] && form.elements[name].value ? form.elements[name].value.trim() : '');
      const firstName = (val('name').split(/\s+/)[0] || 'there');
      const payload = {
        name: val('name'),
        email: val('email'),
        phone: val('phone'),
        company: val('company'),
        service: val('service'),
        budget: val('budget'),
        message: val('message'),
        website: val('website'),
        source: 'website'
      };

      try {
        if (!window.FOLD_API || !window.FOLD_API.submitEnquiry) {
          throw new Error('The enquiry service is unavailable right now. Please email hello@fold.studio directly.');
        }
        const data = await window.FOLD_API.submitEnquiry(payload);
        form.classList.add('is-sent');
        setBtnLabel('Inquiry sent ✓');
        const msg = (data && data.message) || 'Your inquiry is in — we will reply from hello@fold.studio within one business day.';
        setStatus('Thank you, ' + firstName + '. ' + msg, 'success');
        form.querySelectorAll('input, select, textarea').forEach(el => { el.disabled = true; });
        if (submitBtn) submitBtn.removeAttribute('aria-busy');
      } catch (err) {
        sending = false;
        if (submitBtn) { submitBtn.disabled = false; submitBtn.removeAttribute('aria-busy'); }
        setBtnLabel('Send inquiry');
        setStatus(err && err.message ? err.message : 'We could not send your inquiry right now. Please try again or email hello@fold.studio.', 'error');
        if (err && Array.isArray(err.details)) {
          let focusEl = null;
          err.details.forEach(item => {
            if (!item || !item.field) return;
            const input = form.elements[item.field];
            if (!input) return;
            setFieldError(input, item.message);
            if (!focusEl) focusEl = input;
          });
          if (focusEl) focusEl.focus();
        }
      }
    });
  }

  /* ------------------------------------------------------------------
     REFERENCE MOTION ADDITIONS
     ------------------------------------------------------------------ */
  // 1. Dual-text hover swap on buttons + fixed CTA
  $$('.btn > span:first-child').forEach(sp => {
    if (sp.classList.contains('swap-label')) return;
    const txt = sp.textContent.trim();
    if (!txt) return;
    sp.classList.add('swap-label');
    sp.innerHTML = '<i class="swap-a">' + txt + '</i><i class="swap-b" aria-hidden="true">' + txt + '</i>';
  });
  $$('.fixed-cta').forEach(a => {
    if (a.querySelector('.swap-label')) return;
    const txt = Array.from(a.childNodes).filter(n => n.nodeType === 3 && n.textContent.trim()).map(n => n.textContent.trim()).join(' ');
    if (!txt) return;
    Array.from(a.childNodes).forEach(n => { if (n.nodeType === 3) a.removeChild(n); });
    const sp = document.createElement('span');
    sp.className = 'swap-label';
    sp.innerHTML = '<i class="swap-a">' + txt + '</i><i class="swap-b" aria-hidden="true">' + txt + '</i>';
    a.insertBefore(sp, a.firstChild);
  });

  // 2. Text-swap footer / legal links
  $$('.footer__col a, .footer__legal a').forEach(a => {
    if (a.querySelector('span, svg, img')) return;
    const txt = a.textContent.trim();
    if (!txt) return;
    a.textContent = '';
    const t = document.createElement('span');
    t.className = 'swap-t';
    t.textContent = txt;
    a.appendChild(t);
    a.classList.add('swap-link');
    a.setAttribute('data-text', txt);
  });

  // 3. Split words for [data-split] headings
  const splitEls = $$('[data-split]');
  function splitNode(node, counter) {
    Array.from(node.childNodes).forEach(child => {
      if (child.nodeType === 3) {
        const parts = child.textContent.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        parts.forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span');
          w.className = 'split-word';
          const inner = document.createElement('span');
          inner.className = 'split-word__in';
          inner.textContent = part;
          inner.style.setProperty('--i', counter.i++);
          w.appendChild(inner);
          frag.appendChild(w);
        });
        node.replaceChild(frag, child);
      } else if (child.nodeType === 1 && child.tagName !== 'BR') {
        splitNode(child, counter);
      }
    });
  }
  splitEls.forEach(el => { splitNode(el, { i: 0 }); });
  if (splitEls.length) {
    if ('IntersectionObserver' in window && !reduced) {
      const sio = new IntersectionObserver(en => {
        en.forEach(e => {
          if (e.isIntersecting) { e.target.classList.add('is-inview'); sio.unobserve(e.target); }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
      splitEls.forEach(el => sio.observe(el));
    } else {
      splitEls.forEach(el => el.classList.add('is-inview'));
    }
  }

  // 4. Stats digit scrollers
  const numEls = $$('.impact__num');
  numEls.forEach(el => {
    const raw = el.textContent.trim();
    el.setAttribute('aria-label', raw);
    let di = 0;
    const frag = document.createDocumentFragment();
    Array.from(el.childNodes).forEach(node => {
      if (node.nodeType === 3) {
        Array.from(node.textContent).forEach(ch => {
          if (/\d/.test(ch)) {
            const d = document.createElement('span');
            d.className = 'num-d';
            d.setAttribute('aria-hidden', 'true');
            d.style.setProperty('--n', ch);
            d.style.setProperty('--i', di++);
            const strip = document.createElement('span');
            strip.className = 'num-strip';
            for (let k = 0; k <= 9; k++) {
              const s = document.createElement('span');
              s.textContent = String(k);
              strip.appendChild(s);
            }
            d.appendChild(strip);
            frag.appendChild(d);
          } else {
            const p = document.createElement('span');
            p.className = 'num-p';
            p.textContent = ch;
            p.setAttribute('aria-hidden', 'true');
            frag.appendChild(p);
          }
        });
      } else if (node.nodeType === 1) {
        node.setAttribute('aria-hidden', 'true');
        frag.appendChild(node);
      }
    });
    el.textContent = '';
    el.appendChild(frag);
  });
  if (numEls.length && 'IntersectionObserver' in window && !reduced) {
    const nio = new IntersectionObserver(en => {
      en.forEach(e => e.target.classList.toggle('is-counting', e.isIntersecting));
    }, { threshold: 0.35 });
    numEls.forEach(el => nio.observe(el));
  }

  // 5. Work cursor-follow preview
  const workSection = $('#work');
  const workPreview = $('.work__preview');
  const workPreviewImg = workPreview ? $('img', workPreview) : null;
  if (workSection && workPreview && workPreviewImg && !window.matchMedia('(pointer: coarse)').matches) {
    let tvx = -400, tvy = -400, vx = -400, vy = -400, vRaf = null, vOn = false;
    function vLoop() {
      vx += (tvx - vx) * 0.16;
      vy += (tvy - vy) * 0.16;
      const w = workPreview.offsetWidth || 320, h = workPreview.offsetHeight || 240;
      workPreview.style.transform = 'translate3d(' + (vx - w / 2).toFixed(1) + 'px,' + (vy - h / 2).toFixed(1) + 'px,0) rotate(' + (vOn ? -3 : 3) + 'deg) scale(' + (vOn ? 1 : 0.82) + ')';
      if (vOn || Math.abs(tvx - vx) > 0.4 || Math.abs(tvy - vy) > 0.4) vRaf = requestAnimationFrame(vLoop);
      else vRaf = null;
    }
    workSection.addEventListener('mousemove', e => {
      tvx = e.clientX; tvy = e.clientY;
      if (vOn && vRaf === null) vRaf = requestAnimationFrame(vLoop);
    });
    $$('.case', workSection).forEach(c => {
      c.addEventListener('mouseenter', e => {
        tvx = e.clientX; tvy = e.clientY;
        const img = $('img', c);
        if (img) workPreviewImg.src = img.currentSrc || img.src;
        workPreview.classList.add('is-on');
        vOn = true;
        if (vRaf === null) vRaf = requestAnimationFrame(vLoop);
      });
      c.addEventListener('mouseleave', () => {
        workPreview.classList.remove('is-on');
        vOn = false;
        if (vRaf === null) vRaf = requestAnimationFrame(vLoop);
      });
    });
  }

  // 6. Ticker — reference behaviour: ~0.4px/frame, direction follows scroll direction,
  // only while in view. CSS marquee stays as a no-JS / reduced-motion fallback.
  const tickerEl = $('.ticker');
  const tickerTracks = $$('.ticker__track');
  if (tickerEl && tickerTracks.length && motionOk) {
    const rows = tickerTracks.map((track, idx) => ({
      track,
      set: $('.ticker__set', track),
      x: 0,
      baseDir: idx === 0 ? -1 : 1
    }));
    let tickerInView = false, tickerDir = 1, lastY = window.scrollY, lastT = performance.now();
    const tio = new IntersectionObserver(en => {
      tickerInView = en[0].isIntersecting;
      lastT = performance.now();
    }, { rootMargin: '80px 0px' });
    tio.observe(tickerEl);
    function tickerLoop(now) {
      const dt = Math.min(48, Math.max(1, now - lastT));
      lastT = now;
      if (tickerInView && !document.hidden) {
        const y = window.scrollY;
        if (y > lastY + 0.5) tickerDir = 1;
        else if (y < lastY - 0.5) tickerDir = -1;
        lastY = y;
        const step = 0.4 * (dt / 16.667);
        rows.forEach(r => {
          const w = r.set ? r.set.offsetWidth : 0;
          if (!w) return;
          r.x += step * r.baseDir * tickerDir;
          if (r.x <= -w) r.x += w;
          if (r.x > 0) r.x -= w;
          r.track.style.transform = `translate3d(${r.x.toFixed(2)}px,0,0)`;
        });
      } else {
        lastY = window.scrollY;
      }
      requestAnimationFrame(tickerLoop);
    }
    requestAnimationFrame(tickerLoop);
  }

  // 7. Footer live local time per studio
  const footerTimeEls = $$('[data-footer-time]');
  function tickFooterTimes() {
    const now = new Date();
    footerTimeEls.forEach(el => {
      try {
        el.textContent = new Intl.DateTimeFormat('en-GB', { timeZone: el.getAttribute('data-footer-time'), hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
      } catch (err) { el.textContent = '--:--'; }
    });
  }
  if (footerTimeEls.length) { tickFooterTimes(); setInterval(tickFooterTimes, 15000); }

  /* ------------------------------------------------------------------
     SCROLL-DRIVEN FX
     ------------------------------------------------------------------ */
  const heroSection = $('#intro');
  const about = $('#about'), aboutSticky = $('.about__sticky');
  const aboutLine = $('.about__line');
  const aboutCurtain = $('.about__curtain');
  const aboutReveal = $('.about__reveal');
  const aboutEditorial = $('.about__editorial');
  const aboutSlides = $$('.clip-slide');
  const aboutSlideImgs = aboutSlides.map(slide => $('.inner-img', slide));
  const aboutScaleSlide = $('.scale-slide');
  const impact = $('#impact'), impactSticky = $('.impact__sticky');
  const why = $('#why'), whySticky = $('.why__sticky');
  const whyHeadline = $('[data-why-headline]');
  const whyFeatures = $('[data-why-features]');
  const whyFeatureEls = $$('.why__feature', whyFeatures || document);
  const stackStage = $('.stack__stage');
  const stackCard = $('[data-stack-card]');
  const parallaxImgs = $$('[data-parallax]');
  const processSteps = $$('.process-step');
  const processAside = $('.process__aside');
  const locStackEl = $('.locations__stack');
  const footerEl = $('#footer');
  let lastFooterState = null;
  const themedSections = [
    { el: $('#intro'), dark: true, nav: '#intro' },
    { el: about, dark: true, nav: '#about' },
    { el: $('#studio'), dark: false },
    { el: impact, dark: true },
    { el: $('#work'), dark: true, nav: '#work' },
    { el: $('#services'), dark: false, nav: '#services' },
    { el: why, dark: true },
    { el: $('#stack'), dark: false },
    { el: $('#process'), dark: false, nav: '#process' },
    { el: $('#testimonials'), dark: true, nav: '#testimonials' },
    { el: $('#contact'), dark: true, nav: '#contact' },
    { el: $('#locations'), dark: true },
    { el: $('#footer'), dark: false }
  ].filter(s => s.el);
  let lastNav = null, lastWhyIdx = -1, lastProcessIdx = -1;
  let heroSeaStopped = false;
  let fxRaf = null;

  /* ABOUT US — pinned nested zoom-reveal timeline.
     A GSAP timeline (scrub: 1, pin: true) drives a red backdrop strip that
     widens to 78vw on mobile / 100vw on desktop, then four overlapping
     clip-path image reveals (inner image scale .35 → 1 on "<", layers chained
     with "-=0.65") and finally the red About text card. ScrollTrigger drives
     it when available; applyAboutProgress() is the manual scroll fallback. */
  let aboutST = null;
  let aboutTL = null;
  let aboutCleared = false;
  let aboutRevealState = null;
  const ABOUT_CLIP_START = 'inset(50% 50% 50% 50%)';
  const ABOUT_RED_START = 'inset(0% 50% 0% 50%)';
  const ABOUT_T = { red: 0.9, first: 0.75, step: 0.35, clip: 1, cardDur: 1.15, cardLead: 0.45, hold: 0.55 };
  const aboutMobile = () => window.matchMedia('(max-width: 768px)').matches;
  const aboutStage = () => aboutMobile() ? 0.78 : 1;
  const aboutCardDims = () => aboutMobile() ? { w: 60, h: 55 } : { w: 58, h: 55 };
  const aboutCardStart = () => ABOUT_T.first + Math.max(0, aboutSlides.length - 1) * ABOUT_T.step + ABOUT_T.clip - 0.65;
  const aboutTotal = () => aboutCardStart() + ABOUT_T.cardDur + ABOUT_T.hold;
  const aboutReadyTime = () => aboutCardStart() + ABOUT_T.cardDur - 0.04;

  const aboutFmt = n => String(Number(n.toFixed(3)));

  function aboutRedClip(t) {
    const p = clamp(t);
    const half = (1 - aboutStage()) * 50;
    const insetH = aboutFmt(50 - (50 - half) * p);
    return `inset(0% ${insetH}% 0% ${insetH}%)`;
  }

  function aboutLayerClip(t) {
    const p = clamp(t);
    const half = (1 - aboutStage()) * 50;
    const insetV = aboutFmt(50 - 50 * p);
    const insetH = aboutFmt(50 - (50 - half) * p);
    return `inset(${insetV}% ${insetH}% ${insetV}% ${insetH}%)`;
  }

  function aboutCardClip(t) {
    const p = clamp(t);
    const { w, h } = aboutCardDims();
    const targetH = (100 - w) / 2;
    const targetV = (100 - h) / 2;
    const insetH = aboutFmt(50 - (50 - targetH) * p);
    const insetV = aboutFmt(50 - (50 - targetV) * p);
    return `inset(${insetV}% ${insetH}% ${insetV}% ${insetH}%)`;
  }

  const aboutEditorialOpacity = t => smoothstep(0.38, 1, clamp(t));

  function setAboutRevealed(ready) {
    const on = !!ready;
    if (aboutRevealState === on) return;
    aboutRevealState = on;
    if (aboutSticky) aboutSticky.classList.toggle('is-revealed', on);
    if (aboutReveal) aboutReveal.inert = !on;
  }

  function clearAboutProgress() {
    if (!aboutSticky || aboutCleared) return;
    aboutCleared = true;
    aboutRevealState = null;
    if (aboutCurtain) aboutCurtain.style.opacity = '0';
    if (aboutLine) aboutLine.style.clipPath = ABOUT_RED_START;
    aboutSlides.forEach((slide, i) => {
      slide.style.clipPath = ABOUT_CLIP_START;
      if (aboutSlideImgs[i]) aboutSlideImgs[i].style.transform = 'scale(0.35)';
    });
    if (aboutReveal) aboutReveal.style.clipPath = ABOUT_CLIP_START;
    if (aboutEditorial) aboutEditorial.style.opacity = '0';
    setAboutRevealed(false);
    if (reduced && aboutReveal) {
      aboutReveal.inert = false;
      if (aboutSticky) aboutSticky.classList.add('is-revealed');
    }
  }

  function applyAboutProgress(rawP) {
    if (!aboutSticky) return;
    aboutCleared = false;
    const t = clamp(rawP) * aboutTotal();
    if (aboutCurtain) aboutCurtain.style.opacity = clamp(t / 0.8).toFixed(3);
    if (aboutLine) aboutLine.style.clipPath = aboutRedClip(t / ABOUT_T.red);
    aboutSlides.forEach((slide, i) => {
      const start = ABOUT_T.first + i * ABOUT_T.step;
      const p = clamp((t - start) / ABOUT_T.clip);
      slide.style.clipPath = aboutLayerClip(p);
      const img = aboutSlideImgs[i];
      if (img) img.style.transform = `scale(${(0.35 + 0.65 * p).toFixed(4)})`;
    });
    const cp = clamp((t - aboutCardStart()) / ABOUT_T.cardDur);
    if (aboutReveal) aboutReveal.style.clipPath = aboutCardClip(cp);
    if (aboutEditorial) aboutEditorial.style.opacity = aboutEditorialOpacity(cp).toFixed(4);
    setAboutRevealed(cp >= 0.96);
  }

  function initAboutMotion() {
    clearAboutProgress();
    if (motionOk && about && aboutSticky && window.ScrollTrigger) {
      const syncAboutReveal = () => setAboutRevealed(aboutTL ? aboutTL.time() >= aboutReadyTime() : false);
      aboutTL = GS.timeline({
        defaults: { ease: 'none' },
        onUpdate: syncAboutReveal,
        scrollTrigger: {
          trigger: aboutSticky,
          start: 'top top',
          end: () => '+=' + Math.max(1, about.offsetHeight - window.innerHeight),
          scrub: 1,
          pin: true,
          pinSpacing: false,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: syncAboutReveal,
          onRefresh: syncAboutReveal
        }
      });
      if (aboutCurtain) {
        aboutTL.fromTo(aboutCurtain, { opacity: 0 }, { opacity: 1, duration: 0.8 }, 0);
      }
      if (aboutLine) {
        aboutTL.fromTo(aboutLine,
          { clipPath: ABOUT_RED_START },
          { clipPath: () => aboutRedClip(1), duration: ABOUT_T.red, ease: 'power2.inOut' },
          0);
      }
      aboutSlides.forEach((slide, i) => {
        aboutTL.fromTo(slide,
          { clipPath: ABOUT_CLIP_START },
          { clipPath: () => aboutLayerClip(1), duration: ABOUT_T.clip, immediateRender: false },
          i === 0 ? ABOUT_T.first : '-=0.65');
        const img = aboutSlideImgs[i];
        if (img) {
          aboutTL.fromTo(img,
            { scale: 0.35 },
            { scale: 1, duration: ABOUT_T.clip, immediateRender: false },
            '<');
        }
      });
      if (aboutReveal) {
        aboutTL.fromTo(aboutReveal,
          { clipPath: ABOUT_CLIP_START },
          { clipPath: () => aboutCardClip(1), duration: ABOUT_T.cardDur, immediateRender: false },
          '-=0.65');
      }
      if (aboutEditorial) {
        aboutTL.fromTo(aboutEditorial,
          { opacity: 0 },
          { opacity: 1, duration: ABOUT_T.cardDur - ABOUT_T.cardLead, ease: 'power1.out', immediateRender: false },
          '-=' + (ABOUT_T.cardDur - ABOUT_T.cardLead));
      }
      // Hold the finished card for the final stretch before the section unpins.
      aboutTL.to({}, { duration: ABOUT_T.hold }, '+=0');
      aboutST = aboutTL.scrollTrigger;
      setAboutRevealed(false);
    }
  }
  initAboutMotion();

  function scheduleFX() {
    if (fxRaf !== null) return;
    fxRaf = requestAnimationFrame(() => { fxRaf = null; updateFX(); });
  }

  function updateFX() {
    const y = window.scrollY;
    const H = vh();
    const desktop = window.matchMedia('(min-width: 901px)').matches;

    // Hero content fade + baked voxel-sea progress hook
    if (heroSection) {
      const hp = clamp(y / H);
      const cf = smoothstep(0.08, 0.55, hp);
      heroSection.style.setProperty('--heroP', hp.toFixed(3));
      heroSection.style.setProperty('--heroFade', reduced ? '0' : cf.toFixed(3));
      heroSection.style.setProperty('--curtainClip', reduced ? '100%' : ((1 - smoothstep(0.18, 0.98, hp)) * 100).toFixed(2) + '%');
      // The Hero stays sticky behind the overlapped transition; pause its canvas once covered.
      if (window.FoldHeroSea) {
        const shouldStop = y > H * 1.02;
        if (shouldStop !== heroSeaStopped) {
          heroSeaStopped = shouldStop;
          try { shouldStop ? window.FoldHeroSea.pause() : window.FoldHeroSea.play(); } catch (err) {}
        }
      }
    }

    // Studio image parallax
    if (!reduced) {
      parallaxImgs.forEach(img => {
        if (!desktop) { img.style.transform = ''; return; }
        const wrap = img.closest('[data-parallax-wrap]') || img.parentElement;
        const r = wrap.getBoundingClientRect();
        const speed = parseFloat(img.getAttribute('data-parallax')) || 0.06;
        const off = r.top + r.height / 2 - H / 2;
        const py = clamp(off * speed * 0.55, -34, 34);
        img.style.transform = `translate3d(0, ${py.toFixed(1)}px, 0)`;
      });
    }

    // ABOUT pinned transition (ScrollTrigger drives it when available; manual fallback otherwise)
    if (about && aboutSticky) {
      if (reduced) {
        clearAboutProgress();
      } else if (!aboutST) {
        const r = about.getBoundingClientRect();
        const travel = Math.max(1, r.height - H);
        applyAboutProgress(clamp(-r.top / travel));
      }
    }

    // IMPACT pinned stats
    if (impact && impactSticky) {
      if (desktop && !reduced) {
        const r = impact.getBoundingClientRect();
        const travel = Math.max(1, r.height - H);
        const p = clamp(-r.top / travel);
        impactSticky.style.setProperty('--impactShift', (p * 100).toFixed(2));
      } else {
        impactSticky.style.removeProperty('--impactShift');
      }
    }

    // WHY pinned features
    if (why && whySticky && whyHeadline && whyFeatures) {
      if (desktop && !reduced) {
        const r = why.getBoundingClientRect();
        const travel = Math.max(1, r.height - H);
        const p = clamp(-r.top / travel);
        const out = smoothstep(0.105, 0.185, p);
        whyHeadline.style.opacity = (1 - out).toFixed(3);
        whyHeadline.style.setProperty('--whyHeadY', (-p * 110).toFixed(1) + 'px');
        whyHeadline.style.setProperty('--whyHeadS', (1 - p * 0.1).toFixed(3));
        const featO = smoothstep(0.155, 0.235, p);
        whyFeatures.style.opacity = featO.toFixed(3);
        whyFeatures.classList.toggle('is-visible', p > 0.19);
        const q = clamp((p - 0.215) / 0.59);
        const idx = Math.min(whyFeatureEls.length - 1, Math.floor(q * whyFeatureEls.length));
        if (idx !== lastWhyIdx) {
          lastWhyIdx = idx;
          whyFeatureEls.forEach((el, i) => el.classList.toggle('is-active', i === idx));
        }
        whyFeatures.style.setProperty('--whyCardY', ((p - 0.55) * 90).toFixed(1) + 'px');
        whyFeatures.style.setProperty('--whyCardR', (3 - p * 4).toFixed(2) + 'deg');
      } else {
        whyHeadline.style.opacity = '';
        whyHeadline.style.removeProperty('--whyHeadY');
        whyHeadline.style.removeProperty('--whyHeadS');
        whyFeatures.style.opacity = '';
        whyFeatures.classList.remove('is-visible');
        if (lastWhyIdx !== -2) {
          lastWhyIdx = -2;
          whyFeatureEls.forEach(el => el.classList.remove('is-active'));
        }
      }
    }

    // STACK — 3D rotating card follows scroll
    if (stackCard && stackStage && !reduced) {
      const r = stackStage.getBoundingClientRect();
      const raw = clamp((H - r.top) / (H + r.height * 0.55));
      const spin = -28 + raw * 420;
      const tilt = -8 + Math.sin(raw * Math.PI) * 16;
      const roll = Math.sin(raw * Math.PI * 2) * 6;
      stackCard.style.setProperty('--stackSpin', spin.toFixed(2));
      stackCard.style.setProperty('--stackTilt', tilt.toFixed(2));
      stackCard.style.setProperty('--stackRoll', roll.toFixed(2));
    }

    // PROCESS active step
    if (processSteps.length) {
      let idx = 0;
      processSteps.forEach((s, i) => { if (s.getBoundingClientRect().top < H * 0.55) idx = i; });
      if (idx !== lastProcessIdx) {
        lastProcessIdx = idx;
        processSteps.forEach((s, i) => {
          s.classList.toggle('is-active', i === idx);
          if (i === idx) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current');
        });
        if (processAside) processAside.style.setProperty('--stepProg', String(idx + 1));
      }
    }

    // LOCATIONS card stack parallax
    if (locStackEl && !reduced) {
      const r = locStackEl.getBoundingClientRect();
      const off = clamp((r.top + r.height / 2 - H / 2) * -0.055, -36, 36);
      locStackEl.style.setProperty('--locS1', (off * 0.6).toFixed(1) + 'px');
      locStackEl.style.setProperty('--locS2', (off * 1).toFixed(1) + 'px');
      locStackEl.style.setProperty('--locS3', (off * 1.4).toFixed(1) + 'px');
    }

    // NAV theme + active link
    let cur = themedSections[0];
    const probe = H * 0.42;
    for (let i = 0; i < themedSections.length; i++) {
      // The About wrapper overlaps the Hero from scroll 0; keep Intro active until Hero is past.
      if (about && themedSections[i].el === about && y < H * 0.9) continue;
      const r = themedSections[i].el.getBoundingClientRect();
      if (r.top <= probe) cur = themedSections[i];
    }
    const dark = cur ? !!cur.dark : false;
    if (lastNav !== cur) {
      body.classList.toggle('nav-on-dark', dark);
      const activeHref = cur && cur.nav ? cur.nav : null;
      navLinks.forEach(a => a.classList.toggle('is-current', a.getAttribute('href') === activeHref));
      lastNav = cur;
    }
    // Reference navigation behaviour: auto-collapse past 150px unless hovered.
    if (y > 150 && sideNav && !sideNav.classList.contains('is-collapsed') && !sideNav.matches(':hover')) collapseNav();
    if (footerEl) {
      const fa = footerEl.getBoundingClientRect().top < H * 0.6;
      if (fa !== lastFooterState) {
        lastFooterState = fa;
        body.classList.toggle('footer-active', fa);
      }
    }
  }

  /* ------------------------------------------------------------------
     BOOT
     ------------------------------------------------------------------ */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { syncScrollState(); scheduleFX(); });
  }
  window.addEventListener('load', () => { updateFX(); scheduleFX(); });
  // Re-sync once loader finishes & when visibility returns
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { syncScrollState(); scheduleFX(); } });

  if (location.hash) {
    setTimeout(() => {
      const el = document.querySelector(location.hash);
      if (el) window.scrollTo(0, clamp(scrollTarget(el), 0, maxScroll()));
      syncScrollState(); scheduleFX();
    }, 1300);
  } else {
    updateFX();
  }

  // Expose tiny debug hook
  window.__fold = { updateFX, scheduleFX, syncScrollState };
})();
