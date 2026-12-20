/* ==========================================================================
   FOLD® Studio Admin Dashboard — vanilla JS, cookie/JWT session
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const STATUSES = ['new', 'pending', 'contacted', 'completed'];
  const STATUS_LABEL = { new: 'New', pending: 'Pending', contacted: 'Contacted', completed: 'Completed' };

  const state = {
    admin: null,
    view: 'overview',
    enquiry: { page: 1, limit: 10, status: '', search: '', total: 0, pages: 1 },
    projects: [],
    services: [],
    testimonials: [],
    enquiryCache: new Map(),
  };

  /* ---------- utils ---------- */
  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtDate(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function badge(status) {
    const s = STATUSES.includes(status) ? status : 'new';
    return '<span class="badge badge--' + s + '">' + esc(STATUS_LABEL[s]) + '</span>';
  }
  function badgeOn(on, onText = 'Active', offText = 'Hidden') {
    return '<span class="badge ' + (on ? 'badge--completed' : 'badge--muted') + '">' + esc(on ? onText : offText) + '</span>';
  }

  let toastTimer = null;
  function toast(message, isError) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.toggle('is-error', !!isError);
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), 3600);
  }

  async function api(path, options = {}) {
    const { method = 'GET', body, skipAuth = false } = options;
    const isForm = body instanceof FormData;
    const headers = { Accept: 'application/json' };
    if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch('/api' + path, {
        method,
        headers,
        credentials: 'include',
        body: body === undefined ? undefined : (isForm ? body : JSON.stringify(body)),
      });
    } catch {
      throw new Error('Network error — could not reach the server.');
    }
    let data = null;
    try { data = await res.json(); } catch { /* ignore non-JSON */ }
    if (!res.ok) {
      if (res.status === 401 && !skipAuth) showLogin();
      const err = new Error((data && data.message) || ('Request failed (' + res.status + ')'));
      err.status = res.status;
      err.code = data && data.code;
      err.details = data && data.errors;
      throw err;
    }
    return data || {};
  }

  function formError(form, message) {
    const el = form.querySelector('.form-error');
    if (el) el.textContent = message || '';
  }
  function setBusy(btn, busy, label) {
    if (!btn) return;
    if (busy) { btn.dataset.label = btn.textContent; btn.disabled = true; btn.textContent = label || 'Working…'; }
    else { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
  }

  /* ---------- auth / shell ---------- */
  const loginView = $('#loginView');
  const dashboardView = $('#dashboardView');

  function showLogin() {
    state.admin = null;
    dashboardView.hidden = true;
    loginView.hidden = false;
    closeModal();
    const err = $('#loginError');
    if (err) err.textContent = '';
    setTimeout(() => { const e = $('#loginEmail'); if (e && !e.value) e.focus(); else $('#loginPassword')?.focus(); }, 30);
  }

  async function showDashboard(admin) {
    state.admin = admin;
    loginView.hidden = true;
    dashboardView.hidden = false;
    const who = $('#adminWho');
    if (who) who.innerHTML = '<span>' + esc(admin.name || 'Admin') + '</span><span class="badge badge--muted">' + esc(admin.role || 'admin') + '</span>';
    await switchView(state.view || 'overview');
  }

  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const errEl = $('#loginError');
    const btn = $('#loginSubmit');
    errEl.textContent = '';
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    if (!email || !password) { errEl.textContent = 'Enter your email and password.'; return; }
    setBusy(btn, true, 'Signing in…');
    try {
      const data = await api('/auth/login', { method: 'POST', body: { email, password }, skipAuth: true });
      form.reset();
      toast('Welcome back, ' + (data.admin?.name || 'Admin'));
      await showDashboard(data.admin);
    } catch (err) {
      errEl.textContent = err.message || 'Sign in failed.';
    } finally {
      setBusy(btn, false);
    }
  });

  $('#logoutBtn').addEventListener('click', async () => {
    try { await api('/auth/logout', { method: 'POST', skipAuth: true }); } catch { /* ignore */ }
    showLogin();
    toast('Signed out.');
  });

  const sidebar = $('#sidebar');
  const scrim = $('#sidebarScrim');
  function closeSidebar() { sidebar.classList.remove('is-open'); scrim.classList.remove('is-open'); }
  $('#menuBtn')?.addEventListener('click', () => { sidebar.classList.add('is-open'); scrim.classList.add('is-open'); });
  scrim?.addEventListener('click', closeSidebar);

  /* ---------- navigation ---------- */
  const VIEW_TITLES = { overview: 'Overview', enquiries: 'Enquiries', projects: 'Portfolio', services: 'Services', testimonials: 'Testimonials' };
  const loaders = {
    overview: loadOverview,
    enquiries: loadEnquiries,
    projects: loadProjects,
    services: loadServices,
    testimonials: loadTestimonials,
  };

  function switchView(view) {
    if (!loaders[view]) view = 'overview';
    state.view = view;
    $('#pageTitle').textContent = VIEW_TITLES[view];
    $$('.nav__item').forEach(b => b.classList.toggle('is-active', b.dataset.view === view));
    $$('.view').forEach(v => { v.hidden = v.id !== 'view-' + view; });
    closeSidebar();
    return loaders[view]().catch(err => {
      if (err.status !== 401) toast(err.message || 'Failed to load data.', true);
    });
  }

  /* ---------- modal ---------- */
  const modal = $('#modal');
  const modalTitle = $('#modalTitle');
  const modalBody = $('#modalBody');
  function openModal(title, html) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
      const first = modalBody.querySelector('input:not([type=hidden]):not([type=file]), select, textarea, button');
      if (first) first.focus();
    }, 30);
  }
  function closeModal() {
    modal.hidden = true;
    modalBody.innerHTML = '';
    document.body.style.overflow = '';
  }
  modal.addEventListener('click', e => {
    if (e.target.closest('[data-modal-close]')) closeModal();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  /* ---------- image field helper ---------- */
  function imageFieldHtml(prefix, image = {}) {
    const url = image.url || '';
    const alt = image.alt || '';
    return `
      <div class="image-field">
        <div class="image-field__preview${url ? ' has-img' : ''}" id="${prefix}Preview">
          ${url ? `<img src="${esc(url)}" alt="">` : 'No image'}
        </div>
        <div class="image-field__controls">
          <div class="field">
            <label for="${prefix}Url">Image URL</label>
            <input id="${prefix}Url" name="imageUrl" type="text" value="${esc(url)}" placeholder="https://res.cloudinary.com/... or assets/images/...">
          </div>
          <div class="image-field__row">
            <input type="file" id="${prefix}File" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" aria-label="Upload image file">
            <span class="upload-status" id="${prefix}UploadStatus">JPG, PNG, WebP, GIF or AVIF · max 6 MB</span>
          </div>
          <input type="hidden" id="${prefix}PublicId" name="imagePublicId" value="${esc(image.publicId || '')}">
          <div class="field">
            <label for="${prefix}Alt">Image alt text</label>
            <input id="${prefix}Alt" name="imageAlt" type="text" value="${esc(alt)}" placeholder="Describe the image for accessibility">
          </div>
        </div>
      </div>`;
  }

  function bindImageField(prefix) {
    const urlInput = $('#' + prefix + 'Url');
    const pubInput = $('#' + prefix + 'PublicId');
    const altInput = $('#' + prefix + 'Alt');
    const fileInput = $('#' + prefix + 'File');
    const preview = $('#' + prefix + 'Preview');
    const status = $('#' + prefix + 'UploadStatus');
    if (!urlInput || !preview) return;

    const paint = () => {
      const url = urlInput.value.trim();
      if (url) {
        preview.classList.add('has-img');
        preview.innerHTML = '';
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        img.onerror = () => { preview.innerHTML = 'Image not found'; preview.classList.remove('has-img'); };
        preview.appendChild(img);
      } else {
        preview.classList.remove('has-img');
        preview.textContent = 'No image';
      }
    };
    urlInput.addEventListener('change', () => { pubInput.value = ''; paint(); });

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (file.size > 6 * 1024 * 1024) {
        status.textContent = 'File is too large (max 6 MB).';
        fileInput.value = '';
        return;
      }
      status.textContent = 'Uploading to Cloudinary…';
      const fd = new FormData();
      fd.append('image', file);
      try {
        const data = await api('/admin/uploads', { method: 'POST', body: fd });
        urlInput.value = data.image.url;
        pubInput.value = data.image.publicId || '';
        if (!altInput.value.trim() && file.name) altInput.value = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        paint();
        status.textContent = 'Uploaded ✓';
        toast('Image uploaded');
      } catch (err) {
        status.textContent = err.message || 'Upload failed.';
        toast(err.message || 'Upload failed.', true);
      } finally {
        fileInput.value = '';
      }
    });
  }

  /* ---------- OVERVIEW ---------- */
  async function loadOverview() {
    const statsGrid = $('#statsGrid');
    const recentBody = $('#recentBody');
    statsGrid.innerHTML = '<div class="stat"><div class="stat__label">Loading…</div><div class="stat__value">—</div></div>';
    recentBody.innerHTML = '<tr><td colspan="6" class="empty">Loading recent enquiries…</td></tr>';
    const data = await api('/admin/stats');
    const s = data.stats;
    statsGrid.innerHTML = `
      <div class="stat stat--new"><div class="stat__label">Total enquiries</div><div class="stat__value">${s.totalEnquiries}</div><div class="stat__sub">${s.totalProjects} projects · ${s.totalServices} services · ${s.totalTestimonials} testimonials</div></div>
      <div class="stat stat--new"><div class="stat__label">New</div><div class="stat__value">${s.newEnquiries}</div><div class="stat__sub">Awaiting first response</div></div>
      <div class="stat stat--pending"><div class="stat__label">Pending</div><div class="stat__value">${s.pendingEnquiries}</div><div class="stat__sub">${s.contactedEnquiries} currently contacted</div></div>
      <div class="stat stat--done"><div class="stat__label">Completed</div><div class="stat__value">${s.completedEnquiries}</div><div class="stat__sub">Closed projects &amp; won work</div></div>`;
    const recent = data.recentEnquiries || [];
    recentBody.innerHTML = recent.length ? recent.map(enquiryRowHtml).join('') : '<tr><td colspan="6" class="empty">No enquiries yet — new website enquiries will appear here.</td></tr>';
  }

  function enquiryRowHtml(e) {
    return `<tr>
      <td><div class="cell-title">${esc(e.name)}</div><div class="cell-sub">${esc(e.email)}</div></td>
      <td>${esc(e.service)}</td>
      <td>${esc(e.budget || '—')}</td>
      <td>${badge(e.status)}</td>
      <td>${fmtDate(e.createdAt)}</td>
      <td><div class="actions"><button type="button" class="btn btn--ghost btn--sm" data-action="view-enquiry" data-id="${esc(e._id)}">View</button></div></td>
    </tr>`;
  }

  /* ---------- ENQUIRIES ---------- */
  const enquiryFilters = $('#enquiryFilters');
  enquiryFilters.addEventListener('submit', e => {
    e.preventDefault();
    state.enquiry.search = $('#enquirySearch').value.trim();
    state.enquiry.status = $('#enquiryStatus').value;
    state.enquiry.page = 1;
    loadEnquiries().catch(err => { if (err.status !== 401) toast(err.message, true); });
  });
  $('#enquiryStatus').addEventListener('change', () => enquiryFilters.requestSubmit());
  $('#enquiryReset').addEventListener('click', () => {
    $('#enquirySearch').value = '';
    $('#enquiryStatus').value = '';
    state.enquiry.search = '';
    state.enquiry.status = '';
    state.enquiry.page = 1;
    loadEnquiries().catch(err => { if (err.status !== 401) toast(err.message, true); });
  });

  async function loadEnquiries() {
    const body = $('#enquiriesBody');
    const pager = $('#enquiryPagination');
    body.innerHTML = '<tr><td colspan="6" class="empty">Loading enquiries…</td></tr>';
    pager.innerHTML = '';
    const params = new URLSearchParams({ page: String(state.enquiry.page), limit: String(state.enquiry.limit) });
    if (state.enquiry.status) params.set('status', state.enquiry.status);
    if (state.enquiry.search) params.set('search', state.enquiry.search);
    const data = await api('/admin/enquiries?' + params.toString());
    const list = data.enquiries || [];
    list.forEach(e => state.enquiryCache.set(e._id, e));
    state.enquiry.page = data.pagination.page;
    state.enquiry.pages = data.pagination.pages;
    state.enquiry.total = data.pagination.total;

    if (!list.length) {
      body.innerHTML = '<tr><td colspan="6" class="empty">No enquiries match these filters.</td></tr>';
    } else {
      body.innerHTML = list.map(e => `<tr>
        <td><div class="cell-title">${esc(e.name)}</div><div class="cell-sub">${esc(e.company || 'Individual')}</div></td>
        <td><div>${esc(e.email)}</div><div class="cell-sub">${esc(e.phone || '')}</div></td>
        <td><div>${esc(e.service)}</div><div class="cell-sub">${esc(e.budget || 'Budget not set')}</div></td>
        <td>
          <select data-action="status-select" data-id="${esc(e._id)}" aria-label="Change status for ${esc(e.name)}">
            ${STATUSES.map(st => `<option value="${st}"${st === e.status ? ' selected' : ''}>${STATUS_LABEL[st]}</option>`).join('')}
          </select>
        </td>
        <td>${fmtDate(e.createdAt)}</td>
        <td><div class="actions"><button type="button" class="btn btn--ghost btn--sm" data-action="view-enquiry" data-id="${esc(e._id)}">View</button></div></td>
      </tr>`).join('');
    }
    const from = state.enquiry.total ? (state.enquiry.page - 1) * state.enquiry.limit + 1 : 0;
    const to = Math.min(state.enquiry.total, state.enquiry.page * state.enquiry.limit);
    pager.innerHTML = `
      <span>Showing ${from}–${to} of ${state.enquiry.total} enquiries</span>
      <div class="pagination__btns">
        <button type="button" class="btn btn--ghost btn--sm" data-page="${state.enquiry.page - 1}" ${state.enquiry.page <= 1 ? 'disabled' : ''}>← Previous</button>
        <button type="button" class="btn btn--ghost btn--sm" data-page="${state.enquiry.page + 1}" ${state.enquiry.page >= state.enquiry.pages ? 'disabled' : ''}>Next →</button>
      </div>`;
  }

  async function openEnquiryModal(id) {
    let e = state.enquiryCache.get(id);
    try {
      if (!e) {
        const data = await api('/admin/enquiries/' + encodeURIComponent(id));
        e = data.enquiry;
      }
    } catch (err) {
      toast(err.message || 'Could not load enquiry.', true);
      return;
    }
    openModal('Enquiry from ' + e.name, `
      <div class="detail-grid">
        <div class="detail"><div class="detail__label">Name</div><div class="detail__value">${esc(e.name)}</div></div>
        <div class="detail"><div class="detail__label">Email</div><div class="detail__value"><a href="mailto:${esc(e.email)}">${esc(e.email)}</a></div></div>
        <div class="detail"><div class="detail__label">Phone</div><div class="detail__value"><a href="tel:${esc(e.phone)}">${esc(e.phone || '—')}</a></div></div>
        <div class="detail"><div class="detail__label">Company</div><div class="detail__value">${esc(e.company || '—')}</div></div>
        <div class="detail"><div class="detail__label">Service required</div><div class="detail__value">${esc(e.service)}</div></div>
        <div class="detail"><div class="detail__label">Budget</div><div class="detail__value">${esc(e.budget || '—')}</div></div>
        <div class="detail"><div class="detail__label">Submitted</div><div class="detail__value">${fmtDate(e.createdAt)}</div></div>
        <div class="detail"><div class="detail__label">Email notification</div><div class="detail__value">Owner: ${esc(e.emailStatus?.owner || 'pending')}${e.emailStatus?.visitor && e.emailStatus.visitor !== 'skipped' ? ' · Visitor: ' + esc(e.emailStatus.visitor) : ''}</div></div>
      </div>
      <div class="detail__label">Project details</div>
      <div class="detail__message">${esc(e.message)}</div>
      <form id="enquiryDetailForm">
        <div class="form-grid">
          <div class="field">
            <label for="enqStatus">Status</label>
            <select id="enqStatus" name="status">
              ${STATUSES.map(st => `<option value="${st}"${st === e.status ? ' selected' : ''}>${STATUS_LABEL[st]}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="enqNotes">Internal notes</label>
          <textarea id="enqNotes" name="adminNotes" placeholder="Call summary, next steps, proposal sent…">${esc(e.adminNotes || '')}</textarea>
        </div>
        <p class="form-error" role="alert"></p>
        <div class="detail-actions">
          <button type="submit" class="btn btn--primary">Save changes</button>
          <button type="button" class="btn btn--ghost" data-modal-close>Close</button>
          ${state.admin?.role === 'admin' ? `<button type="button" class="btn btn--danger" data-action="delete-enquiry" data-id="${esc(e._id)}">Delete enquiry</button>` : ''}
        </div>
      </form>`);

    const form = $('#enquiryDetailForm');
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const btn = form.querySelector('button[type=submit]');
      formError(form, '');
      setBusy(btn, true, 'Saving…');
      try {
        const payload = { status: form.elements.status.value, adminNotes: form.elements.adminNotes.value };
        await api('/admin/enquiries/' + encodeURIComponent(e._id), { method: 'PATCH', body: payload });
        state.enquiryCache.delete(e._id);
        toast('Enquiry updated');
        closeModal();
        await loaders[state.view]();
      } catch (err) {
        formError(form, err.message || 'Could not update enquiry.');
        setBusy(btn, false);
      }
    });
  }

  async function deleteEnquiry(id) {
    if (!window.confirm('Delete this enquiry permanently? This cannot be undone.')) return;
    try {
      await api('/admin/enquiries/' + encodeURIComponent(id), { method: 'DELETE' });
      state.enquiryCache.delete(id);
      toast('Enquiry deleted');
      closeModal();
      await loaders[state.view]();
    } catch (err) {
      toast(err.message || 'Could not delete enquiry.', true);
    }
  }

  /* ---------- PROJECTS ---------- */
  async function loadProjects() {
    const body = $('#projectsBody');
    body.innerHTML = '<tr><td colspan="5" class="empty">Loading projects…</td></tr>';
    const data = await api('/admin/projects');
    state.projects = data.projects || [];
    if (!state.projects.length) {
      body.innerHTML = '<tr><td colspan="5" class="empty">No projects yet. Add your first case study.</td></tr>';
      return;
    }
    body.innerHTML = state.projects.map(p => `<tr>
      <td><div style="display:flex;gap:11px;align-items:center;min-width:220px">
        <img class="thumb" src="${esc(p.image?.url || '/assets/images/placeholder.svg')}" alt="">
        <div><div class="cell-title">${esc(p.num ? p.num + ' · ' : '')}${esc(p.title)}</div><div class="cell-sub">/${esc(p.slug)}</div></div>
      </div></td>
      <td><div>${esc(p.tag || '—')}</div><div class="cell-sub">${esc(p.summary || '')}</div></td>
      <td>${Number(p.order) || 0}</td>
      <td>${badgeOn(p.published, 'Published', 'Draft')}${p.featured ? ' <span class="badge badge--contacted">Featured</span>' : ''}</td>
      <td><div class="actions">
        <button type="button" class="btn btn--ghost btn--sm" data-action="edit-project" data-id="${esc(p._id)}">Edit</button>
        ${state.admin?.role === 'admin' ? `<button type="button" class="btn btn--danger btn--sm" data-action="delete-project" data-id="${esc(p._id)}">Delete</button>` : ''}
      </div></td>
    </tr>`).join('');
  }

  function openProjectForm(item) {
    const p = item || { title: '', shortTitle: '', slug: '', num: '', tag: '', summary: '', description: '', websiteUrl: '', image: {}, services: [], results: [], featured: false, published: true, order: state.projects.length + 1 };
    const servicesText = Array.isArray(p.services) ? p.services.join('\n') : '';
    const resultsText = Array.isArray(p.results) ? p.results.map(r => `${r.value || ''} | ${r.label || ''}`).join('\n') : '';
    openModal(item ? 'Edit project' : 'New project', `
      <form id="projectForm">
        <div class="form-grid">
          <div class="field"><label for="pTitle">Project title *</label><input id="pTitle" name="title" type="text" value="${esc(p.title)}" required maxlength="120"></div>
          <div class="field"><label for="pShortTitle">Card label</label><input id="pShortTitle" name="shortTitle" type="text" value="${esc(p.shortTitle || '')}" placeholder="e.g. Aurelia (defaults to title)" maxlength="60"><span class="hint">Short uppercase name shown on the Selected Work grid.</span></div>
          <div class="field"><label for="pSlug">Slug</label><input id="pSlug" name="slug" type="text" value="${esc(p.slug)}" placeholder="auto-generated from title" pattern="[a-z0-9]+(?:-[a-z0-9]+)*"><span class="hint">Lowercase letters, numbers and hyphens only.</span></div>
          <div class="field"><label for="pNum">Display number</label><input id="pNum" name="num" type="text" value="${esc(p.num || '')}" placeholder="e.g. 009" maxlength="8"></div>
          <div class="field"><label for="pTag">Category / tag</label><input id="pTag" name="tag" type="text" value="${esc(p.tag || '')}" placeholder="FASHION · SHOPIFY PLUS" maxlength="120"></div>
          <div class="field field--full"><label for="pSummary">Summary</label><input id="pSummary" name="summary" type="text" value="${esc(p.summary || '')}" placeholder="One-line project hook shown in the case study" maxlength="400"></div>
          <div class="field field--full"><label for="pDescription">Description</label><textarea id="pDescription" name="description" maxlength="6000" placeholder="The challenge, what we did and the outcome…">${esc(p.description || '')}</textarea></div>
          <div class="field"><label for="pServices">Services delivered</label><textarea id="pServices" name="services" placeholder="One service per line">${esc(servicesText)}</textarea></div>
          <div class="field"><label for="pResults">Results</label><textarea id="pResults" name="results" placeholder="One per line: +38% | Conversion rate, first quarter">${esc(resultsText)}</textarea><span class="hint">Format each line as: value | label</span></div>
          <div class="field"><label for="pWebsite">Live website URL</label><input id="pWebsite" name="websiteUrl" type="url" value="${esc(p.websiteUrl || '')}" placeholder="https://client-website.com"></div>
          <div class="field"><label for="pOrder">Display order</label><input id="pOrder" name="order" type="number" value="${esc(p.order ?? 0)}" step="1"></div>
          <div class="check"><input id="pPublished" name="published" type="checkbox" ${p.published !== false ? 'checked' : ''}><label for="pPublished">Published on website</label></div>
          <div class="check"><input id="pFeatured" name="featured" type="checkbox" ${p.featured ? 'checked' : ''}><label for="pFeatured">Featured project</label></div>
          ${imageFieldHtml('pImg', p.image || {})}
        </div>
        <p class="form-error" role="alert"></p>
        <div class="form-actions">
          <button type="button" class="btn btn--ghost" data-modal-close>Cancel</button>
          <button type="submit" class="btn btn--primary">${item ? 'Save changes' : 'Create project'}</button>
        </div>
      </form>`);
    bindImageField('pImg');
    const form = $('#projectForm');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = form.querySelector('button[type=submit]');
      formError(form, '');
      setBusy(btn, true, 'Saving…');
      const payload = {
        title: form.elements.title.value.trim(),
        shortTitle: form.elements.shortTitle.value.trim(),
        slug: form.elements.slug.value.trim(),
        num: form.elements.num.value.trim(),
        tag: form.elements.tag.value.trim(),
        summary: form.elements.summary.value.trim(),
        description: form.elements.description.value.trim(),
        services: form.elements.services.value,
        results: form.elements.results.value,
        websiteUrl: form.elements.websiteUrl.value.trim(),
        order: form.elements.order.value === '' ? 0 : Number(form.elements.order.value),
        published: form.elements.published.checked,
        featured: form.elements.featured.checked,
        image: { url: form.elements.imageUrl.value.trim(), publicId: form.elements.imagePublicId.value, alt: form.elements.imageAlt.value.trim() },
      };
      try {
        if (item) await api('/admin/projects/' + encodeURIComponent(item._id), { method: 'PUT', body: payload });
        else await api('/admin/projects', { method: 'POST', body: payload });
        toast(item ? 'Project updated' : 'Project created');
        closeModal();
        await loadProjects();
      } catch (err) {
        formError(form, err.message || 'Could not save project.');
        setBusy(btn, false);
      }
    });
  }

  async function deleteProject(id) {
    const p = state.projects.find(x => x._id === id);
    if (!window.confirm('Delete project "' + (p?.title || '') + '"? This also removes its uploaded image if stored on Cloudinary.')) return;
    try {
      await api('/admin/projects/' + encodeURIComponent(id), { method: 'DELETE' });
      toast('Project deleted');
      await loadProjects();
    } catch (err) { toast(err.message || 'Could not delete project.', true); }
  }

  /* ---------- SERVICES ---------- */
  async function loadServices() {
    const body = $('#servicesBody');
    body.innerHTML = '<tr><td colspan="5" class="empty">Loading services…</td></tr>';
    const data = await api('/admin/services');
    state.services = data.services || [];
    if (!state.services.length) {
      body.innerHTML = '<tr><td colspan="5" class="empty">No services yet. Add your first service.</td></tr>';
      return;
    }
    body.innerHTML = state.services.map(s => `<tr>
      <td><div style="display:flex;gap:11px;align-items:center;min-width:200px">
        <img class="thumb" src="${esc(s.image?.url || '/assets/images/placeholder.svg')}" alt="">
        <div><div class="cell-title">${esc(s.title)}</div><div class="cell-sub">${esc([s.line1, s.line2].filter(Boolean).join(' / '))}</div></div>
      </div></td>
      <td><div class="cell-sub" style="-webkit-line-clamp:2;max-width:320px">${esc(s.description || '—')}</div></td>
      <td>${Number(s.order) || 0}</td>
      <td>${badgeOn(s.active, 'Active', 'Hidden')}</td>
      <td><div class="actions">
        <button type="button" class="btn btn--ghost btn--sm" data-action="edit-service" data-id="${esc(s._id)}">Edit</button>
        ${state.admin?.role === 'admin' ? `<button type="button" class="btn btn--danger btn--sm" data-action="delete-service" data-id="${esc(s._id)}">Delete</button>` : ''}
      </div></td>
    </tr>`).join('');
  }

  function openServiceForm(item) {
    const s = item || { title: '', line1: '', line2: '', description: '', image: {}, order: state.services.length + 1, active: true };
    openModal(item ? 'Edit service' : 'New service', `
      <form id="serviceForm">
        <div class="form-grid">
          <div class="field field--full"><label for="sTitle">Service title *</label><input id="sTitle" name="title" type="text" value="${esc(s.title)}" required maxlength="140" placeholder="Custom website development"></div>
          <div class="field"><label for="sLine1">List line 1</label><input id="sLine1" name="line1" type="text" value="${esc(s.line1 || '')}" maxlength="80" placeholder="Custom website"></div>
          <div class="field"><label for="sLine2">List line 2 (accent)</label><input id="sLine2" name="line2" type="text" value="${esc(s.line2 || '')}" maxlength="80" placeholder="development"></div>
          <div class="field field--full"><label for="sDescription">Description / caption</label><textarea id="sDescription" name="description" maxlength="600" placeholder="Shown below the service image">${esc(s.description || '')}</textarea></div>
          <div class="field"><label for="sOrder">Display order</label><input id="sOrder" name="order" type="number" value="${esc(s.order ?? 0)}" step="1"></div>
          <div class="check"><input id="sActive" name="active" type="checkbox" ${s.active !== false ? 'checked' : ''}><label for="sActive">Active on website</label></div>
          ${imageFieldHtml('sImg', s.image || {})}
        </div>
        <p class="form-error" role="alert"></p>
        <div class="form-actions">
          <button type="button" class="btn btn--ghost" data-modal-close>Cancel</button>
          <button type="submit" class="btn btn--primary">${item ? 'Save changes' : 'Create service'}</button>
        </div>
      </form>`);
    bindImageField('sImg');
    const form = $('#serviceForm');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = form.querySelector('button[type=submit]');
      formError(form, ''); setBusy(btn, true, 'Saving…');
      const payload = {
        title: form.elements.title.value.trim(),
        line1: form.elements.line1.value.trim(),
        line2: form.elements.line2.value.trim(),
        description: form.elements.description.value.trim(),
        order: form.elements.order.value === '' ? 0 : Number(form.elements.order.value),
        active: form.elements.active.checked,
        image: { url: form.elements.imageUrl.value.trim(), publicId: form.elements.imagePublicId.value, alt: form.elements.imageAlt.value.trim() },
      };
      try {
        if (item) await api('/admin/services/' + encodeURIComponent(item._id), { method: 'PUT', body: payload });
        else await api('/admin/services', { method: 'POST', body: payload });
        toast(item ? 'Service updated' : 'Service created');
        closeModal();
        await loadServices();
      } catch (err) {
        formError(form, err.message || 'Could not save service.');
        setBusy(btn, false);
      }
    });
  }

  async function deleteService(id) {
    const s = state.services.find(x => x._id === id);
    if (!window.confirm('Delete service "' + (s?.title || '') + '"?')) return;
    try {
      await api('/admin/services/' + encodeURIComponent(id), { method: 'DELETE' });
      toast('Service deleted');
      await loadServices();
    } catch (err) { toast(err.message || 'Could not delete service.', true); }
  }

  /* ---------- TESTIMONIALS ---------- */
  async function loadTestimonials() {
    const body = $('#testimonialsBody');
    body.innerHTML = '<tr><td colspan="6" class="empty">Loading testimonials…</td></tr>';
    const data = await api('/admin/testimonials');
    state.testimonials = data.testimonials || [];
    if (!state.testimonials.length) {
      body.innerHTML = '<tr><td colspan="6" class="empty">No testimonials yet. Add your first client story.</td></tr>';
      return;
    }
    body.innerHTML = state.testimonials.map(t => `<tr>
      <td><div style="display:flex;gap:11px;align-items:center;min-width:190px">
        <img class="thumb" src="${esc(t.image?.url || '/assets/images/placeholder.svg')}" alt="" style="width:48px;height:48px;border-radius:50%">
        <div><div class="cell-title">${esc(t.name)}</div><div class="cell-sub">${esc([t.role, t.company].filter(Boolean).join(', '))}${t.location ? ' · ' + esc(t.location) : ''}</div></div>
      </div></td>
      <td><div class="cell-sub" style="max-width:300px">${esc(t.quote || '')}</div></td>
      <td>${'★'.repeat(Number(t.rating) || 5)}</td>
      <td>${Number(t.order) || 0}</td>
      <td>${badgeOn(t.active, 'Active', 'Hidden')}</td>
      <td><div class="actions">
        <button type="button" class="btn btn--ghost btn--sm" data-action="edit-testimonial" data-id="${esc(t._id)}">Edit</button>
        ${state.admin?.role === 'admin' ? `<button type="button" class="btn btn--danger btn--sm" data-action="delete-testimonial" data-id="${esc(t._id)}">Delete</button>` : ''}
      </div></td>
    </tr>`).join('');
  }

  function openTestimonialForm(item) {
    const t = item || { name: '', role: '', company: '', location: '', tag: '', quote: '', rating: 5, image: {}, order: state.testimonials.length + 1, active: true };
    openModal(item ? 'Edit testimonial' : 'New testimonial', `
      <form id="testimonialForm">
        <div class="form-grid">
          <div class="field"><label for="tName">Client name *</label><input id="tName" name="name" type="text" value="${esc(t.name)}" required maxlength="100"></div>
          <div class="field"><label for="tTag">Category / tag</label><input id="tTag" name="tag" type="text" value="${esc(t.tag || '')}" maxlength="120" placeholder="FASHION · SHOPIFY PLUS"></div>
          <div class="field"><label for="tRole">Role</label><input id="tRole" name="role" type="text" value="${esc(t.role || '')}" maxlength="100" placeholder="Founder"></div>
          <div class="field"><label for="tCompany">Company</label><input id="tCompany" name="company" type="text" value="${esc(t.company || '')}" maxlength="120" placeholder="Aurelia Atelier"></div>
          <div class="field"><label for="tLocation">Location</label><input id="tLocation" name="location" type="text" value="${esc(t.location || '')}" maxlength="100" placeholder="New York"></div>
          <div class="field"><label for="tRating">Rating (1–5)</label><input id="tRating" name="rating" type="number" min="1" max="5" value="${esc(t.rating || 5)}"></div>
          <div class="field field--full"><label for="tQuote">Client feedback *</label><textarea id="tQuote" name="quote" required maxlength="2000" placeholder="What the client said about working with FOLD…">${esc(t.quote || '')}</textarea></div>
          <div class="field"><label for="tOrder">Display order</label><input id="tOrder" name="order" type="number" value="${esc(t.order ?? 0)}" step="1"></div>
          <div class="check"><input id="tActive" name="active" type="checkbox" ${t.active !== false ? 'checked' : ''}><label for="tActive">Active on website</label></div>
          ${imageFieldHtml('tImg', t.image || {})}
        </div>
        <p class="form-error" role="alert"></p>
        <div class="form-actions">
          <button type="button" class="btn btn--ghost" data-modal-close>Cancel</button>
          <button type="submit" class="btn btn--primary">${item ? 'Save changes' : 'Create testimonial'}</button>
        </div>
      </form>`);
    bindImageField('tImg');
    const form = $('#testimonialForm');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = form.querySelector('button[type=submit]');
      formError(form, ''); setBusy(btn, true, 'Saving…');
      const payload = {
        name: form.elements.name.value.trim(),
        tag: form.elements.tag.value.trim(),
        role: form.elements.role.value.trim(),
        company: form.elements.company.value.trim(),
        location: form.elements.location.value.trim(),
        rating: Math.min(5, Math.max(1, Number(form.elements.rating.value) || 5)),
        quote: form.elements.quote.value.trim(),
        order: form.elements.order.value === '' ? 0 : Number(form.elements.order.value),
        active: form.elements.active.checked,
        image: { url: form.elements.imageUrl.value.trim(), publicId: form.elements.imagePublicId.value, alt: form.elements.imageAlt.value.trim() },
      };
      try {
        if (item) await api('/admin/testimonials/' + encodeURIComponent(item._id), { method: 'PUT', body: payload });
        else await api('/admin/testimonials', { method: 'POST', body: payload });
        toast(item ? 'Testimonial updated' : 'Testimonial created');
        closeModal();
        await loadTestimonials();
      } catch (err) {
        formError(form, err.message || 'Could not save testimonial.');
        setBusy(btn, false);
      }
    });
  }

  async function deleteTestimonial(id) {
    const t = state.testimonials.find(x => x._id === id);
    if (!window.confirm('Delete testimonial from "' + (t?.name || '') + '"?')) return;
    try {
      await api('/admin/testimonials/' + encodeURIComponent(id), { method: 'DELETE' });
      toast('Testimonial deleted');
      await loadTestimonials();
    } catch (err) { toast(err.message || 'Could not delete testimonial.', true); }
  }

  /* ---------- global event delegation ---------- */
  document.addEventListener('click', e => {
    const viewBtn = e.target.closest('[data-view]');
    if (viewBtn) { switchView(viewBtn.dataset.view); return; }
    const gotoBtn = e.target.closest('[data-goto]');
    if (gotoBtn) { switchView(gotoBtn.dataset.goto); return; }
    const pageBtn = e.target.closest('[data-page]');
    if (pageBtn && !pageBtn.disabled) {
      const page = Number(pageBtn.dataset.page);
      if (page >= 1 && page <= state.enquiry.pages) {
        state.enquiry.page = page;
        loadEnquiries().catch(err => { if (err.status !== 401) toast(err.message, true); });
      }
      return;
    }
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const id = actionEl.dataset.id;
    if (action === 'view-enquiry') openEnquiryModal(id);
    else if (action === 'delete-enquiry') deleteEnquiry(id);
    else if (action === 'new-project') openProjectForm(null);
    else if (action === 'edit-project') openProjectForm(state.projects.find(p => p._id === id));
    else if (action === 'delete-project') deleteProject(id);
    else if (action === 'new-service') openServiceForm(null);
    else if (action === 'edit-service') openServiceForm(state.services.find(s => s._id === id));
    else if (action === 'delete-service') deleteService(id);
    else if (action === 'new-testimonial') openTestimonialForm(null);
    else if (action === 'edit-testimonial') openTestimonialForm(state.testimonials.find(t => t._id === id));
    else if (action === 'delete-testimonial') deleteTestimonial(id);
  });

  document.addEventListener('change', async e => {
    const sel = e.target.closest('[data-action="status-select"]');
    if (!sel) return;
    const id = sel.dataset.id;
    const previous = state.enquiryCache.get(id)?.status;
    sel.disabled = true;
    try {
      const data = await api('/admin/enquiries/' + encodeURIComponent(id), { method: 'PATCH', body: { status: sel.value } });
      if (state.enquiryCache.has(id)) state.enquiryCache.set(id, data.enquiry);
      toast('Status updated to ' + STATUS_LABEL[sel.value]);
    } catch (err) {
      if (err.status !== 401) toast(err.message || 'Could not update status.', true);
      if (previous) sel.value = previous;
    } finally {
      sel.disabled = false;
    }
  });

  /* ---------- boot ---------- */
  (async function boot() {
    try {
      const data = await api('/auth/me', { skipAuth: true });
      if (data.admin) await showDashboard(data.admin);
      else showLogin();
    } catch {
      showLogin();
    }
  })();
})();
