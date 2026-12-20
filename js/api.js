/* ==========================================================================
   FOLD® — backend integration layer
   - Loads published projects, services and testimonials from the API before
     app.js initialises, so all existing animations and interactions work on
     the database-driven markup.
   - Falls back to the saved frontend content if the API is unreachable.
   - Exposes window.FOLD_API for the contact form.
   ========================================================================== */
(function () {
  'use strict';

  const BASE = String(window.FOLD_API_BASE || '').replace(/\/+$/, '');
  const PLACEHOLDER = 'assets/images/placeholder.svg';
  const NS = 'http://www.w3.org/2000/svg';

  const apiUrl = path => BASE + path;
  const pad2 = n => String(n).padStart(2, '0');

  function icon(id) {
    const svg = document.createElementNS(NS, 'svg');
    const use = document.createElementNS(NS, 'use');
    use.setAttribute('href', '#' + id);
    svg.appendChild(use);
    return svg;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function safeImgUrl(url) {
    const value = String(url || '').trim();
    if (/^(https?:\/\/|\/|assets\/)/i.test(value)) return value;
    return PLACEHOLDER;
  }

  async function fetchJSON(path, timeout = 3500) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(apiUrl(path), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        mode: 'cors',
        credentials: 'omit',
        signal: ctrl.signal,
      });
      let data = null;
      try { data = await res.json(); } catch { /* ignore non-JSON */ }
      if (!res.ok) throw new Error((data && data.message) || ('Request failed (' + res.status + ')'));
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- section status helper (subtle, non-intrusive) ---------- */
  function setStatus(section, message, kind) {
    if (!section) return;
    let node = section.querySelector('.data-status');
    if (!message) {
      if (node) node.remove();
      return;
    }
    if (!node) {
      node = el('p', 'data-status');
      node.setAttribute('role', 'status');
      const inner = section.querySelector('.inner') || section;
      inner.appendChild(node);
    }
    node.textContent = message;
    node.dataset.kind = kind || 'info';
  }

  /* ---------- Projects ---------- */
  function normalizeProject(p, index) {
    const imgUrl = safeImgUrl(p.image && p.image.url);
    const results = Array.isArray(p.results)
      ? p.results.filter(r => r && (r.value || r.label)).map(r => [String(r.value || ''), String(r.label || '')])
      : [];
    return {
      key: p.slug,
      num: p.num || String(index + 1).padStart(3, '0'),
      tag: p.tag || '',
      title: p.title || 'Untitled project',
      shortTitle: p.shortTitle || '',
      img: imgUrl,
      alt: (p.image && p.image.alt) || ((p.title || 'Project') + ' website mockup'),
      summary: p.summary || '',
      text: p.description || '',
      services: Array.isArray(p.services) ? p.services : [],
      results,
      websiteUrl: p.websiteUrl || '',
      featured: !!p.featured,
    };
  }

  function buildWorkTitle() {
    const wrap = el('div', 'work__title');
    wrap.setAttribute('data-reveal', '');
    const h2 = el('h2');
    h2.id = 'workTitle';
    const line = el('span', 'line');
    const lineText = el('span', 'line__text');
    lineText.appendChild(document.createTextNode('SELECTED '));
    lineText.appendChild(el('em', 'serif', 'WORK'));
    line.appendChild(lineText);
    h2.appendChild(line);
    wrap.appendChild(h2);
    return wrap;
  }

  function renderProjects(projects) {
    const section = document.getElementById('work');
    const grid = section ? section.querySelector('.work__grid') : null;
    if (!grid) return;

    const titleBlock = grid.querySelector('.work__title');
    grid.querySelectorAll('.case').forEach(node => node.remove());
    grid.querySelectorAll('.work__title').forEach(node => { if (node !== titleBlock) node.remove(); });

    const map = {};
    const fragment = document.createDocumentFragment();
    const title = titleBlock || buildWorkTitle();
    let titleInserted = false;

    if (!projects.length) {
      fragment.appendChild(title);
      grid.appendChild(fragment);
      window.__FOLD_PROJECTS__ = map;
      return;
    }

    projects.forEach((raw, i) => {
      const p = normalizeProject(raw, i);
      map[p.key] = p;
      const card = el('button', 'case');
      card.type = 'button';
      card.setAttribute('data-project', p.key);
      card.setAttribute('data-cursor', 'VIEW');
      card.setAttribute('data-reveal', 'fade');

      const fig = el('figure', 'case__img');
      const img = document.createElement('img');
      img.src = p.img;
      img.alt = p.alt;
      img.width = 1200;
      img.height = 900;
      img.loading = 'lazy';
      fig.appendChild(img);
      const view = el('span', 'case__view');
      view.appendChild(document.createTextNode('VIEW CASE '));
      view.appendChild(icon('arrow-ne'));
      fig.appendChild(view);
      card.appendChild(fig);

      const meta = el('div', 'case__meta');
      meta.appendChild(el('span', 'case__num', p.num));
      meta.appendChild(el('span', 'case__name', (p.shortTitle || p.title).toUpperCase()));
      meta.appendChild(el('span', 'case__tag', p.tag));
      card.appendChild(meta);

      fragment.appendChild(card);
      if (i === 3) { fragment.appendChild(title); titleInserted = true; }
    });

    if (!titleInserted) fragment.appendChild(title);
    grid.appendChild(fragment);

    const previewImg = section.querySelector('.work__preview img');
    if (previewImg) previewImg.src = map[projects[0].slug] ? map[projects[0].slug].img : PLACEHOLDER;
    window.__FOLD_PROJECTS__ = map;
  }

  /* ---------- Services ---------- */
  function renderServices(services) {
    const list = document.getElementById('serviceList');
    if (!list) return;
    const section = document.getElementById('services');

    if (!services.length) {
      list.innerHTML = '';
      const emptyCount = document.getElementById('serviceCount');
      if (emptyCount) emptyCount.textContent = '00 / 00';
      const emptyCaption = document.getElementById('serviceCaption');
      if (emptyCaption) emptyCaption.textContent = '';
      const emptySelect = document.getElementById('cf-service');
      if (emptySelect) emptySelect.innerHTML = '<option value="" selected disabled>Select a service</option><option>Not sure yet — let’s talk</option>';
      setStatus(section, 'Services are being updated — please check back shortly.', 'empty');
      window.__FOLD_SERVICES__ = [];
      return;
    }
    setStatus(section, '');

    const fragment = document.createDocumentFragment();
    services.forEach((s, i) => {
      const item = el('li', 'service-item' + (i === 0 ? ' is-active' : ''));
      const btn = el('button', 'service-row');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(i === 0));
      btn.setAttribute('data-img', safeImgUrl(s.image && s.image.url));
      btn.setAttribute('data-alt', (s.image && s.image.alt) || s.title || '');
      btn.setAttribute('data-caption', s.description || '');

      btn.appendChild(el('span', 'service-row__num', pad2(i + 1)));
      const name = el('span', 'service-row__name');
      const line1 = s.line1 || s.title || '';
      name.appendChild(document.createTextNode(line1));
      if (s.line2) {
        name.appendChild(document.createElement('br'));
        name.appendChild(el('em', '', s.line2));
      }
      btn.appendChild(name);

      const iconWrap = el('span', 'service-row__icon');
      iconWrap.appendChild(icon('arrow-ne'));
      btn.appendChild(iconWrap);
      item.appendChild(btn);
      fragment.appendChild(item);
    });
    list.innerHTML = '';
    list.appendChild(fragment);

    const first = services[0];
    const firstImg = safeImgUrl(first.image && first.image.url);
    const firstAlt = (first.image && first.image.alt) || first.title || '';
    const imgA = document.getElementById('serviceImgA');
    const imgB = document.getElementById('serviceImgB');
    if (imgA) { imgA.src = firstImg; imgA.alt = firstAlt; }
    if (imgB) { imgB.src = firstImg; imgB.alt = firstAlt; }
    const caption = document.getElementById('serviceCaption');
    if (caption) caption.textContent = first.description || '';
    const count = document.getElementById('serviceCount');
    if (count) count.textContent = '01 / ' + pad2(services.length);
    const barLabels = section.querySelectorAll('.services__bar .label');
    if (barLabels.length >= 3) barLabels[barLabels.length - 1].textContent = '( ' + services.length + ' disciplines — one partner )';

    const select = document.getElementById('cf-service');
    if (select) {
      const current = select.value;
      select.innerHTML = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.selected = true;
      placeholder.disabled = true;
      placeholder.textContent = 'Select a service';
      select.appendChild(placeholder);
      services.forEach(s => {
        const opt = document.createElement('option');
        opt.textContent = s.title;
        select.appendChild(opt);
      });
      const other = document.createElement('option');
      other.textContent = 'Not sure yet — let’s talk';
      select.appendChild(other);
      if (current && Array.from(select.options).some(o => o.value === current)) select.value = current;
    }
    window.__FOLD_SERVICES__ = services;
  }

  /* ---------- Testimonials ---------- */
  function renderTestimonials(items) {
    const section = document.querySelector('[data-testimonials]');
    if (!section) return;
    const slider = section.querySelector('[data-testimonials-slider]');
    if (!slider) return;

    const controls = slider.querySelector('.t-controls');
    const dotsWrap = slider.querySelector('.t-controls__dots');
    const totalEl = slider.querySelector('.t-controls__count span');
    const currentEl = document.getElementById('tCurrent');

    slider.querySelectorAll('.t-slide').forEach(n => n.remove());
    if (dotsWrap) dotsWrap.innerHTML = '';

    if (!items.length) {
      if (controls) controls.hidden = true;
      setStatus(section, 'Client stories are being updated — please check back shortly.', 'empty');
      return;
    }
    setStatus(section, '');

    const total = items.length;
    items.forEach((t, i) => {
      const name = String(t.name || 'Client').trim();
      const parts = name.split(/\s+/);
      const first = (parts.shift() || '').toUpperCase();
      const rest = parts.join(' ').toUpperCase();
      const rating = Math.min(5, Math.max(1, Number(t.rating) || 5));
      const imgUrl = safeImgUrl(t.image && t.image.url);
      const alt = (t.image && t.image.alt) || ('Portrait of ' + name);

      const article = el('article', 't-slide' + (i === 0 ? ' is-active' : ''));
      article.setAttribute('data-slide', String(i));
      article.setAttribute('aria-hidden', String(i !== 0));

      const bg = el('div', 't-slide__bg');
      bg.style.backgroundImage = 'url("' + imgUrl.replace(/["\\]/g, '\\$&') + '")';
      bg.setAttribute('role', 'img');
      bg.setAttribute('aria-label', alt);
      article.appendChild(bg);
      article.appendChild(el('div', 't-slide__shade')).setAttribute('aria-hidden', 'true');

      const inner = el('div', 't-slide__inner');
      const top = el('div', 't-slide__top');
      top.appendChild(el('span', 'label', 'CLIENT STORIES — ' + pad2(i + 1) + ' / ' + pad2(total)));
      top.appendChild(el('span', 'label', t.tag || ''));
      inner.appendChild(top);

      const quote = el('blockquote', 't-slide__quote');
      const mark = el('span', 't-slide__mark serif', '“');
      mark.setAttribute('aria-hidden', 'true');
      quote.appendChild(mark);
      quote.appendChild(document.createTextNode(t.quote || ''));
      inner.appendChild(quote);

      const stars = el('p', 't-slide__stars', '★'.repeat(rating) + '☆'.repeat(5 - rating));
      stars.setAttribute('aria-label', rating + ' out of 5 stars');
      inner.appendChild(stars);

      const person = el('div', 't-slide__person');
      const h3 = el('h3', 't-slide__name');
      h3.appendChild(el('span', '', first));
      if (rest) {
        h3.appendChild(document.createTextNode(' '));
        h3.appendChild(el('em', 'serif', rest));
      }
      person.appendChild(h3);
      const roleLine = el('p');
      const roleCompany = [t.role, t.company].filter(Boolean).join(', ');
      roleLine.appendChild(document.createTextNode(roleCompany));
      if (t.location) {
        roleLine.appendChild(document.createTextNode(' '));
        roleLine.appendChild(el('span', '', '·'));
        roleLine.appendChild(document.createTextNode(' ' + t.location));
      }
      person.appendChild(roleLine);
      inner.appendChild(person);
      article.appendChild(inner);

      if (controls) slider.insertBefore(article, controls);
      else slider.appendChild(article);

      if (dotsWrap) {
        const dot = el('button', 't-dot' + (i === 0 ? ' is-active' : ''));
        dot.type = 'button';
        dot.setAttribute('role', 'tab');
        dot.setAttribute('aria-selected', String(i === 0));
        dot.setAttribute('aria-label', 'Show testimonial from ' + name);
        dot.setAttribute('data-go', String(i));
        dotsWrap.appendChild(dot);
      }
    });

    if (controls) controls.hidden = false;
    if (currentEl) currentEl.textContent = '01';
    if (totalEl) totalEl.textContent = '/ ' + pad2(total);
    window.__FOLD_TESTIMONIALS__ = items;
  }

  /* ---------- Public API helper for the contact form ---------- */
  async function submitEnquiry(payload, timeout = 15000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(apiUrl('/api/enquiries'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        mode: 'cors',
        credentials: 'omit',
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      let data = null;
      try { data = await res.json(); } catch { /* ignore */ }
      if (!res.ok) {
        const err = new Error((data && data.message) || 'We could not send your inquiry right now. Please try again or email hello@fold.studio.');
        err.status = res.status;
        err.code = data && data.code;
        err.details = data && data.errors;
        throw err;
      }
      return data || { success: true };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        const timeoutErr = new Error('The request timed out. Please check your connection and try again, or email hello@fold.studio.');
        timeoutErr.code = 'TIMEOUT';
        throw timeoutErr;
      }
      if (!err.status) {
        err.message = err.message && err.message !== 'Failed to fetch'
          ? err.message
          : 'Network error — please check your connection and try again, or email hello@fold.studio.';
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  window.FOLD_API = {
    base: BASE,
    apiUrl,
    submitEnquiry,
    request: fetchJSON,
  };

  /* ---------- Boot: fetch public content and render before app.js runs ---------- */
  async function loadContent() {
    const sections = ['work', 'services', 'testimonials'].map(id => document.getElementById(id));
    sections.forEach(s => s && s.setAttribute('aria-busy', 'true'));
    const [projectsRes, servicesRes, testimonialsRes] = await Promise.allSettled([
      fetchJSON('/api/projects'),
      fetchJSON('/api/services'),
      fetchJSON('/api/testimonials'),
    ]);

    try {
      if (projectsRes.status === 'fulfilled' && Array.isArray(projectsRes.value.projects)) {
        renderProjects(projectsRes.value.projects);
        if (!projectsRes.value.projects.length) setStatus(document.getElementById('work'), 'New projects are coming soon.', 'empty');
        else setStatus(document.getElementById('work'), '');
      } else {
        setStatus(document.getElementById('work'), 'Live portfolio unavailable — showing saved work.', 'error');
      }
    } catch (err) { console.warn('[FOLD] projects failed to render:', err); }

    try {
      if (servicesRes.status === 'fulfilled' && Array.isArray(servicesRes.value.services)) {
        renderServices(servicesRes.value.services);
      } else {
        setStatus(document.getElementById('services'), 'Live services unavailable — showing saved services.', 'error');
      }
    } catch (err) { console.warn('[FOLD] services failed to render:', err); }

    try {
      if (testimonialsRes.status === 'fulfilled' && Array.isArray(testimonialsRes.value.testimonials)) {
        renderTestimonials(testimonialsRes.value.testimonials);
      } else {
        setStatus(document.getElementById('testimonials'), 'Live testimonials unavailable — showing saved stories.', 'error');
      }
    } catch (err) { console.warn('[FOLD] testimonials failed to render:', err); }

    sections.forEach(s => s && s.removeAttribute('aria-busy'));
  }

  window.FOLD_DATA_READY = loadContent().catch(err => {
    console.warn('[FOLD] content bootstrap failed:', err);
  });
})();
