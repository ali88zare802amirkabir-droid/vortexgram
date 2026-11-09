/* public/tg/user-info.js — Beautiful Telegram-style user info panel
   Complete: hero, quick actions (msg/call/video/edit/share/more), info sections,
   tabs (contacts/media/files/…), block/report/add-to-contacts, scrim close.
   Reuses VXGroupSettings data layer + VXShared UI primitives. */
(function () {
  'use strict';

  function V() { return window.VXGroupSettings; }
  function S() { return V() && V()._S ? V()._S : {}; }
  function escT(s) { return V() && V()._escT ? V()._escT(s) : String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function escA(s) { return V() && V()._escA ? V()._escA(s) : escT(s); }
  function I(n) { return V() && V()._I ? V()._I(n) : '<i data-lucide="' + (n || '') + '" class="icon"></i>'; }
  function topbarHTML(o) { return V() && V()._topbarHTML ? V()._topbarHTML(o) : ''; }
  function rowHTML(o) { return V() && V()._rowHTML ? V()._rowHTML(o) : ''; }
  function sectionHTML(o) { return V() && V()._sectionHTML ? V()._sectionHTML(o) : ''; }
  function emptyHTML(i, t) { return V() && V()._emptyHTML ? V()._emptyHTML(i, t) : '<div class="tg-empty"><span>' + (t || '') + '</span></div>'; }
  function skeletonRows(n) { return V() && V()._skeletonRows ? V()._skeletonRows(n) : ''; }

  const VXS = window.VXShared || {};
  const confirmDialog = VXS.confirmDialog;
  const actionSheet = VXS.actionSheet;
  const copyText = VXS.copyText;
  const reloadIcons = VXS.reloadIcons;
  const toastMsg = VXS.toastMsg || ((m) => { if (typeof toast === 'function') toast(m); else console.log(m); });

  const mobile = () => window.innerWidth < 768;

  /* ── current panel state ── */
  let curPanel = null, curScrim = null, isClosing = false;
  let curCtx = { u: null, isSelf: false, username: '' };
  function doClose() {
    if (isClosing) return;
    isClosing = true;
    if (curPanel) {
      curPanel.classList.remove('is-open');
      curPanel.style.transform = document.documentElement.getAttribute('dir') === 'rtl' ? 'translateX(-100%)' : 'translateX(100%)';
    }
    if (curScrim) curScrim.classList.remove('is-open');
    document.body.classList.remove('tg-open');
    document.removeEventListener('keydown', onEsc);
    setTimeout(() => { isClosing = false; curPanel = null; curScrim = null; }, 300);
  }
  function onEsc(e) { if (e.key === 'Escape') { e.preventDefault(); doClose(); } }

  async function openUserInfo(username) {
    if (!username) return;
    const me = (window.state && window.state.me) ? window.state.me : {};
    const isSelf = me.username === username;

    let panel = document.querySelector('.tg-panel-new');
    if (!panel) {
      panel = document.createElement('aside');
      panel.className = 'tg-panel-new';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-label', 'اطلاعات کاربر');
      document.body.appendChild(panel);
    }
    const oldScrim = document.querySelector('.tg-scrim-new');
    if (oldScrim) oldScrim.remove();
    const scrim = document.createElement('div');
    scrim.className = 'tg-scrim-new';
    document.body.appendChild(scrim);

    curPanel = panel; curScrim = scrim;
    document.addEventListener('keydown', onEsc);

    panel.classList.add('is-open');
    panel.style.transform = 'none';
    scrim.classList.add('is-open');
    document.body.classList.add('tg-open');

    panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty"><span>در حال بارگذاری…</span></div></div>';

    try {
      let u = null;
      try {
        const r = await fetch('/api/user/' + encodeURIComponent(username), { headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
        const d = await r.json();
        u = d.u || d;
      } catch (e) {}
      if (!u && window.state && window.state.users) {
        u = window.state.users.find(function (x) { return x.username === username; });
      }
      if (!u) {
        panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty">' + I('user-x') + '<span>کاربر یافت نشد</span></div></div>';
        reloadIcons(panel);
        return;
      }

      const displayName = isSelf ? (u.displayName || u.username) : getContactDisplay(u);
      const alias = !isSelf ? (getContactAliases()[u.username] || '') : '';
      let h = topbarHTML({
        close: true,
        title: isSelf ? 'پروفایل من' : 'اطلاعات کاربر',
        actions: [{ act: 'more', icon: 'more-vertical', label: 'بیشتر' }],
      });
      h += '<div class="tg-scroll">';

      /* hero */
      h += '<div class="tg-hero">';
      h += '<div class="tg-hero-av" data-act="hero-av" role="button" tabindex="0" aria-label="تصویر پروفایل">';
      h += u.avatar ? '<img src="' + escA(u.avatar) + '" alt="">' : escT((displayName || u.username || '?').slice(0, 1));
      if (isSelf) h += '<span class="tg-av-edit" data-act="edit">' + I('edit-3') + '</span>';
      h += '</div>';
      h += '<h1 class="tg-hero-name">' + escT(displayName) + '</h1>';
      h += '<div class="tg-hero-sub">' + (u.online ? 'آنلاین' : 'آخرین بازدید اخیراً') + '</div>';
      h += '</div>';

      /* quick actions (Telegram-like) */
      h += '<div class="tg-quick">';
      h += '<button type="button" class="tg-quick-btn" data-act="msg" aria-label="پیام">' + I('message-circle') + '<span>پیام</span></button>';
      if (!isSelf) {
        h += '<button type="button" class="tg-quick-btn" data-act="mute" aria-label="بی‌صدا">' + I('bell-off') + '<span>بی‌صدا</span></button>';
        h += '<button type="button" class="tg-quick-btn" data-act="' + (Array.isArray(me.contacts) && me.contacts.includes(username) ? 'edit-contact' : 'add-contact') + '" aria-label="مخاطب">' + I(Array.isArray(me.contacts) && me.contacts.includes(username) ? 'pencil' : 'user-plus') + '<span>' + (Array.isArray(me.contacts) && me.contacts.includes(username) ? 'ویرایش' : 'افزودن') + '</span></button>';
      } else {
        h += '<button type="button" class="tg-quick-btn" data-act="edit" aria-label="ویرایش پروفایل">' + I('edit-3') + '<span>ویرایش</span></button>';
      }
      h += '<button type="button" class="tg-quick-btn" data-act="share" aria-label="اشتراک‌گذاری">' + I('share') + '<span>اشتراک‌گذاری</span></button>';
      h += '<button type="button" class="tg-quick-btn" data-act="more" aria-label="بیشتر">' + I('more-horizontal') + '<span>بیشتر</span></button>';
      h += '</div>';

      /* info & actions (Telegram-style, in same page) */
      let infoGroup = '';
      if (!isSelf && alias && u.displayName && alias !== u.displayName) infoGroup += rowHTML({ icon: 'user', title: 'نام اصلی', sub: u.displayName });
      if (u.username) infoGroup += rowHTML({ icon: 'at-sign', title: 'نام کاربری', value: '@' + (u.username || username), ltr: true, act: 'copy-username' });
      if (isSelf && u.phone) infoGroup += rowHTML({ icon: 'phone', title: 'شماره موبایل', value: u.phone, ltr: true });
      if (u.bio) infoGroup += rowHTML({ icon: 'info', title: 'بیوگرافی', sub: u.bio });
      if (isSelf && !u.bio) infoGroup += rowHTML({ icon: 'edit-3', title: 'افزودن بیوگرافی', sub: 'چند کلمه درباره خودتان', act: 'edit' });
      if (!isSelf) infoGroup += rowHTML({ icon: 'bell', title: 'اعلان‌ها', sub: 'بی‌صدا / تنظیم صدا', act: 'mute' });
      if (infoGroup) h += sectionHTML({ body: infoGroup });

      let actGroup = '';
      if (isSelf) {
        actGroup += rowHTML({ icon: 'edit-3', title: 'ویرایش پروفایل', act: 'edit' });
        actGroup += rowHTML({ icon: 'settings', title: 'تنظیمات', act: 'open-settings' });
        actGroup += rowHTML({ icon: 'share-2', title: 'اشتراک‌گذاری پروفایل', act: 'share' });
      } else {
        const hasContact = Array.isArray(me.contacts) && me.contacts.includes(username);
        actGroup += rowHTML({ icon: hasContact ? 'user-check' : 'user-plus', title: hasContact ? 'حذف از مخاطبین' : 'افزودن به مخاطبین', act: hasContact ? 'remove-contact' : 'add-contact' });
        actGroup += rowHTML({ icon: 'pencil', title: 'ویرایش مخاطب', sub: (alias ? ('نام نمایشی: ' + alias) : 'تنظیم نام نمایشی فقط برای شما'), act: 'edit-contact' });
        actGroup += rowHTML({ icon: 'share-2', title: 'اشتراک‌گذاری مخاطب', act: 'share' });
      }
      if (actGroup) h += '<div id="tg-inline-more" class="tg-inline-more">' + sectionHTML({ body: actGroup }) + '</div>';

      /* tabs */
      const tabs = isSelf ? ['contacts', 'media', 'files', 'links', 'music', 'voice', 'gif'] : ['media', 'files', 'links', 'music', 'voice', 'gif'];
      const tabLabels = { contacts: 'مخاطبین', media: 'رسانه', files: 'فایل‌ها', links: 'لینک‌ها', music: 'موسیقی', voice: 'صدا', gif: 'GIF' };
      h += '<div class="tg-tabs" role="tablist">';
      tabs.forEach((t, i) => {
        h += '<button type="button" class="tg-tab' + (i === 0 ? ' active' : '') + '" data-tab="' + t + '" role="tab" aria-selected="' + (i === 0 ? 'true' : 'false') + '">' + tabLabels[t] + '</button>';
      });
      h += '</div>';
      h += '<div id="tg-tab-body">' + skeletonRows(5) + '</div>';


      if (!isSelf) {
        let dangerGroup = '';
        dangerGroup += rowHTML({ icon: 'slash', title: 'مسدود کردن کاربر', act: 'block', danger: true });
        dangerGroup += rowHTML({ icon: 'flag', title: 'گزارش کاربر', act: 'report', danger: true });
        h += sectionHTML({ body: dangerGroup });
      }


      h += '</div>';
      panel.innerHTML = h;
      reloadIcons(panel);

      curCtx = { u, isSelf, username };

      /* ── wiring (robust; uses current context) ── */
      if (!panel.dataset.wired) {
        panel.addEventListener('click', async (e) => {
          const btn = e.target.closest('[data-act]');
          if (!btn) return;
          const act = btn.getAttribute('data-act');
          const ctx = curCtx || {};
          const cu = ctx.u || {};
          const cun = ctx.username || '';
          const cis = !!ctx.isSelf;
          e.preventDefault(); e.stopPropagation();

          if (act === 'close') { doClose(); return; }
          if (act === 'msg') { if (window.openDM) window.openDM(cun); doClose(); return; }
          if (act === 'call') { toastMsg('تماس صوتی به‌زودی'); return; }
          if (act === 'video') { toastMsg('تماس تصویری به‌زودی'); return; }
          if (act === 'edit') { if (cis) await handleEditProfile(cu); else await handleEditContact(cun); return; }
          if (act === 'edit-contact') { await handleEditContact(cun); return; }
          if (act === 'open-settings') { doClose(); if (typeof window.openSettingsPage === 'function') window.openSettingsPage('profile'); else if (typeof window.openSettings === 'function') window.openSettings(); return; }
          if (act === 'share') { if (window.shareProfile) window.shareProfile(cun); else { try { navigator.clipboard.writeText(location.origin + '/user/' + cun); toastMsg('لینک کپی شد'); } catch (e2) {} } return; }
          if (act === 'more') { revealInlineMore(); return; }
          if (act === 'add-contact') { await handleAddContact(cun); return; }
          if (act === 'remove-contact') { await handleRemoveContact(cun); return; }
          if (act === 'block') { await handleBlock(cun); return; }
          if (act === 'report') { await handleReport(cun); return; }
          if (act === 'mute') { await handleMute(cun, cis); return; }
          if (act === 'copy-username') { try { await navigator.clipboard.writeText(location.origin + '/user/' + cun); toastMsg('انجام شد'); } catch(e){ toastMsg('@' + cun); } return; }
          if (act === 'hero-av') { if (cu.avatar && window.openViewer) window.openViewer(cu.avatar, 'image', cu.avatar, { profile: true }); else if (cis) await handleEditProfile(cu); return; }
        });
        panel.dataset.wired = '1';
      }
      scrim.onclick = doClose;
      panel.querySelectorAll('[data-act="close"]').forEach((btn) => { btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); doClose(); }; });

      /* ── tabs ── */
      const tabBody = panel.querySelector('#tg-tab-body');
      async function loadTab(kind) {
        tabBody.innerHTML = skeletonRows(5);
        try {
          if (kind === 'contacts') {
            const d = await fetch('/api/user/' + encodeURIComponent(username) + '/contacts', { headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
            const list = await d.json();
            if (!list || !list.length) { tabBody.innerHTML = emptyHTML('user-x', 'مخاطبینی وجود ندارد'); return; }
            let html = '';
            list.forEach((c) => {
              html += '<div class="tg-cell">';
              html += '<div class="tg-cell-avatar">' + (c.avatar ? '<img src="' + escA(c.avatar) + '" alt="">' : escT((c.displayName || c.username || '?').slice(0, 2))) + '</div>';
              html += '<div class="tg-cell-info"><div class="tg-cell-name">' + escT(c.displayName || c.username) + '</div><div class="tg-cell-status">' + (c.online ? 'آنلاین' : '') + '</div></div>';
              html += '</div>';
            });
            tabBody.innerHTML = html;
          } else {
            const d = await fetch('/api/user/' + encodeURIComponent(username) + '/media?kind=' + kind, { headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
            const items = await d.json();
            if (!items || !items.length) { tabBody.innerHTML = emptyHTML('inbox', 'موردی یافت نشد'); return; }
            let gridHtml = '<div class="tg-media-grid">';
            items.forEach((item) => {
              gridHtml += '<button type="button" class="tg-media-cell" data-act="media" data-src="' + escA(item.src || item.url || '') + '"><img src="' + escA(item.src || item.url) + '" loading="lazy" alt=""><span class="tg-media-kind">' + I(item.kind === 'video' ? 'film' : 'file') + '</span></button>';
            });
            gridHtml += '</div>';
            tabBody.innerHTML = gridHtml;
          }
        } catch (e) {
          tabBody.innerHTML = emptyHTML('alert-triangle', (e && e.message) || 'خطا در بارگذاری');
        }
      }

      panel.querySelectorAll('.tg-tab').forEach((t) => {
        t.onclick = () => {
          panel.querySelectorAll('.tg-tab').forEach((x) => { x.classList.remove('active'); x.setAttribute('aria-selected', 'false'); });
          t.classList.add('active');
          t.setAttribute('aria-selected', 'true');
          loadTab(t.dataset.tab);
        };
      });

      await loadTab(tabs[0]);
      reloadIcons(panel);

    } catch (e) {
      panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty">' + I('alert-triangle') + '<span>خطا</span></div></div>';
      reloadIcons(panel);
    }
  }

  /* ── more actions ── */
  function getContactAliases() {
    try { return JSON.parse(localStorage.getItem('vortex_contact_aliases') || '{}') || {}; } catch (e) { return {}; }
  }
  function setContactAlias(username, name) {
    const map = getContactAliases();
    const v = String(name || '').trim().slice(0, 40);
    if (v) map[username] = v; else delete map[username];
    try { localStorage.setItem('vortex_contact_aliases', JSON.stringify(map)); } catch (e) {}
    return v;
  }
  function getContactDisplay(u) {
    if (!u) return '';
    const alias = getContactAliases()[u.username];
    return alias || u.displayName || u.username || '';
  }

  async function handleEditProfile(u) {
    const meState = (window.state && window.state.me) ? window.state.me : u || {};
    const currentName = String(meState.displayName || u.displayName || '').trim();
    const currentBio = String(meState.bio || u.bio || '').trim();
    const wrap = document.createElement('div');
    wrap.className = 'tg-edit-sheet';
    wrap.innerHTML = ''
      + '<div class="tg-edit-field"><label class="tg-edit-label">نام</label><input class="tg-edit-input" id="tg-edit-name" type="text" maxlength="25" value="' + escA(currentName) + '" placeholder="نام نمایشی" /></div>'
      + '<div class="tg-edit-field"><label class="tg-edit-label">درباره</label><textarea class="tg-edit-input tg-edit-textarea" id="tg-edit-bio" maxlength="70" rows="3" placeholder="چند کلمه درباره خودتان">' + escT(currentBio) + '</textarea></div>'
      + '<div class="tg-edit-hint">نام کاربری و شماره از بخش تنظیمات حساب قابل مدیریت است.</div>';
    reloadIcons(wrap);

    // Use app modal system if available, else simple overlay fallback
    if (typeof window.openModal === 'function') {
      window.openModal({
        title: 'ویرایش پروفایل',
        body: wrap,
        actions: [
          { label: 'انصراف', variant: 'ghost', close: true },
          { label: 'ذخیره', variant: 'primary', onClick: async () => {
              const name = (wrap.querySelector('#tg-edit-name') || {}).value;
              const bio = (wrap.querySelector('#tg-edit-bio') || {}).value;
              await saveSelfProfileEdits({ displayName: name, bio: bio }, u.username);
            } }
        ]
      });
      return;
    }

    // Fallback sheet
    const scr = document.createElement('div'); scr.className = 'tg-edit-scrim';
    const card = document.createElement('div'); card.className = 'tg-edit-card';
    card.innerHTML = '<div class="tg-edit-head"><span>ویرایش پروفایل</span><button type="button" class="tg-iconbtn" data-x aria-label="بستن">' + I('x') + '</button></div>';
    card.appendChild(wrap);
    const actions = document.createElement('div'); actions.className = 'tg-edit-actions';
    actions.innerHTML = '<button type="button" class="tg-edit-btn ghost" data-x>انصراف</button><button type="button" class="tg-edit-btn primary" data-save>ذخیره</button>';
    card.appendChild(actions);
    scr.appendChild(card); document.body.appendChild(scr);
    requestAnimationFrame(() => scr.classList.add('is-open'));
    const close = () => { scr.classList.remove('is-open'); setTimeout(() => scr.remove(), 180); };
    scr.addEventListener('click', (e) => { if (e.target === scr || e.target.closest('[data-x]')) close(); });
    card.querySelector('[data-save]').onclick = async () => {
      const name = (wrap.querySelector('#tg-edit-name') || {}).value;
      const bio = (wrap.querySelector('#tg-edit-bio') || {}).value;
      await saveSelfProfileEdits({ displayName: name, bio: bio }, u.username);
      close();
    };
    reloadIcons(card);
  }

  async function saveSelfProfileEdits(patch, username) {
    const token = (window.state && window.state.token) || '';
    const headers = { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' };
    try {
      if (Object.prototype.hasOwnProperty.call(patch, 'displayName')) {
        const r = await fetch('/api/user/me', { method: 'PATCH', headers, body: JSON.stringify({ displayName: patch.displayName }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.error) throw new Error(d.error || 'خطا در ذخیره نام');
        if (d.me && window.state) window.state.me = Object.assign({}, window.state.me, d.me);
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'bio')) {
        const r = await fetch('/api/profile/bio', { method: 'POST', headers, body: JSON.stringify({ bio: patch.bio }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.error) throw new Error(d.error || 'خطا در ذخیره درباره');
        if (d.me && window.state) window.state.me = Object.assign({}, window.state.me, d.me);
      }
      if (window.state && window.state.me) {
        try { localStorage.setItem('ft_me', JSON.stringify(window.state.me)); } catch (e) {}
      }
      toastMsg('ذخیره شد');
      if (typeof window.renderNav === 'function') try { window.renderNav(); } catch (e) {}
      doClose();
      openUserInfo(username);
    } catch (e) {
      toastMsg((e && e.message) || 'خطا در ذخیره');
    }
  }

  async function handleEditContact(username) {
    const aliases = getContactAliases();
    const current = aliases[username] || '';
    let next = null;
    if (typeof window.promptModal === 'function') {
      try { next = await window.promptModal({ title: 'ویرایش مخاطب', label: 'نام نمایشی', value: current, placeholder: 'نام نمایشی' }); } catch(e) {}
    }
    if (next === null || next === undefined) {
      next = await new Promise((resolve) => {
        const scrim = document.createElement('div'); scrim.className = 'tg-sheet-scrim';
        const sheet = document.createElement('div'); sheet.className = 'tg-sheet'; sheet.setAttribute('role','dialog');
        sheet.innerHTML = '<div class="tg-sheet-handle"></div>'
          + '<div class="tg-sheet-title">ویرایش مخاطب</div>'
          + '<div style="padding:4px 10px 12px"><label style="display:block;font-size:13px;color:var(--chrono-text-3,#9fb0c9);margin:0 2px 8px">نام نمایشی (فقط برای شما)</label>'
          + '<input id="tg-alias-input" type="text" maxlength="40" value="' + escA(current) + '" placeholder="نام نمایشی" style="width:100%;box-sizing:border-box;padding:13px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);color:var(--chrono-text,#f3f7ff);font:inherit;outline:none" />'
          + '<div style="font-size:12px;color:var(--chrono-text-3,#9fb0c9);margin-top:8px">خالی = حذف نام نمایشی</div></div>'
          + '<div style="display:flex;gap:8px;padding:4px 8px 2px">'
          + '<button type="button" class="tg-sheet-item" data-x style="justify-content:center;flex:1;background:rgba(255,255,255,.05)!important">انصراف</button>'
          + '<button type="button" class="tg-sheet-item" data-save style="justify-content:center;flex:1;background:rgba(78,161,255,.16)!important;color:var(--chrono-accent-2,#4ea1ff)!important">ذخیره</button>'
          + '</div>';
        scrim.appendChild(sheet); document.body.appendChild(scrim);
        requestAnimationFrame(() => scrim.classList.add('is-open'));
        const inp = sheet.querySelector('#tg-alias-input');
        setTimeout(() => { try { inp && inp.focus(); inp && inp.select(); } catch(e){} }, 60);
        const done = (v) => { scrim.classList.remove('is-open'); setTimeout(()=>scrim.remove(),180); resolve(v); };
        scrim.onclick = (e) => { if (e.target === scrim || e.target.closest('[data-x]')) done(null); };
        sheet.querySelector('[data-save]').onclick = () => done(inp ? inp.value : null);
        if (inp) inp.onkeydown = (e) => { if (e.key === 'Enter') done(inp.value); if (e.key === 'Escape') done(null); };
        if (typeof reloadIcons === 'function') reloadIcons(sheet);
      });
    }
    if (next === null || next === undefined) return;
    setContactAlias(username, next);
    toastMsg(String(next).trim() ? 'نام نمایشی ذخیره شد' : 'نام نمایشی حذف شد');
    doClose();
    openUserInfo(username);
  }

  function revealInlineMore() {
    const target = (curPanel || document).querySelector('#tg-inline-more');
    if (!target) return;
    target.classList.add('is-highlight');
    try { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { target.scrollIntoView(true); }
    setTimeout(() => target.classList.remove('is-highlight'), 1400);
  }

  async function handleMute(username, isSelf) {
    if (isSelf) { toastMsg('انجام شد'); return; }
    // Try app-level mute hooks if present; else local toggle for UX feedback
    try {
      if (typeof window.toggleMuteUser === 'function') { await window.toggleMuteUser(username); return; }
      if (typeof window.muteChat === 'function') { await window.muteChat('dm:' + [username, (window.state&&window.state.me&&window.state.me.username)||''].sort().join('|')); return; }
    } catch (e) {}
    const key = 'vortex_muted_users';
    let list = [];
    try { list = JSON.parse(localStorage.getItem(key) || '[]') || []; } catch (e) {}
    const i = list.indexOf(username);
    if (i >= 0) { list.splice(i,1); toastMsg('انجام شد'); } else { list.push(username); toastMsg('انجام شد'); }
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) {}
  }

  async function handleMore(u, isSelf) {
    // In-page details: reveal inline section (no overlay sheet)
    revealInlineMore();
  }

  async function handleAddContact(username) {
    try {
      const r = await fetch('/api/user/' + encodeURIComponent(username) + '/contact', { method: 'PATCH', headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error) throw new Error(d.error || 'خطا');
      if (window.state && window.state.me && Array.isArray(d.contacts)) window.state.me.contacts = d.contacts;
      else if (window.state && window.state.me) { if (!Array.isArray(window.state.me.contacts)) window.state.me.contacts = []; if (!window.state.me.contacts.includes(username)) window.state.me.contacts.push(username); }
      toastMsg('به مخاطبین اضافه شد');
      doClose();
      openUserInfo(username);
    } catch (e) { toastMsg((e && e.message) || 'خطا در اضافه کردن'); }
  }

  async function handleRemoveContact(username) {
    try {
      const r = await fetch('/api/user/' + encodeURIComponent(username) + '/contact', { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error) throw new Error(d.error || 'خطا');
      if (window.state && window.state.me && Array.isArray(d.contacts)) window.state.me.contacts = d.contacts;
      else if (window.state && window.state.me && Array.isArray(window.state.me.contacts)) window.state.me.contacts = window.state.me.contacts.filter(x => x !== username);
      toastMsg('از مخاطبین حذف شد');
      doClose();
      openUserInfo(username);
    } catch (e) { toastMsg((e && e.message) || 'خطا در حذف'); }
  }

  async function handleBlock(username) {
    const ok = await confirmDialog({ title: 'مسدود کردن', text: 'این کاربر مسدود شود؟', ok: 'مسدود', cancel: 'انصراف', danger: true });
    if (!ok) return;
    try {
      await fetch('/api/user/' + encodeURIComponent(username) + '/block', { method: 'POST', headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
      toastMsg('مسدود شد');
      doClose();
    } catch (e) { toastMsg('خطا در مسدود کردن'); }
  }

  async function handleReport(username) {
    const ok = await confirmDialog({ title: 'گزارش', text: 'این کاربر گزارش شود؟', ok: 'گزارش', cancel: 'انصراف', danger: true });
    if (!ok) return;
    try {
      await fetch('/api/user/' + encodeURIComponent(username) + '/report', { method: 'POST', headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
      toastMsg('گزارش ارسال شد');
    } catch (e) { toastMsg('خطا در گزارش'); }
  }

  /* ── export ── */
  window.VXUserInfo = { open: openUserInfo };

  if (typeof window.openProfile === 'function') {
    var origOpenProfile = window.openProfile;
    window.openProfile = function (username) { openUserInfo(username); return; };
  }
  if (window.VXGroupSettings && window.VXGroupSettings.openInfo) {
    var origOpenInfo = window.VXGroupSettings.openInfo;
    window.VXGroupSettings.openInfo = function (rid) {
      if (typeof rid === 'string' && rid.indexOf('dm:') === 0) {
        var parts = rid.slice(3).split('|');
        var other = parts.find(function (p) { return p !== (window.state && window.state.me && window.state.me.username); });
        if (other) { openUserInfo(other); return; }
      }
      return origOpenInfo.apply(this, arguments);
    };
  }
  if (window.openRoomInfo) {
    var origOpenRoomInfo = window.openRoomInfo;
    window.openRoomInfo = function (rid) {
      if (typeof rid === 'string' && rid.indexOf('dm:') === 0 && window.VXUserInfo && window.VXUserInfo.open) {
        var parts = rid.slice(3).split('|');
        var other = parts.find(function (p) { return p !== (window.state && window.state.me && window.state.me.username); });
        if (other) { window.VXUserInfo.open(other); return; }
      }
      return origOpenRoomInfo.apply(this, arguments);
    };
  }
})();

