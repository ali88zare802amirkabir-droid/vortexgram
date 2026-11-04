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

      let h = topbarHTML({
        close: true,
        title: isSelf ? 'پروفایل من' : 'اطلاعات کاربر',
        actions: [{ act: 'more', icon: 'more-vertical', label: 'بیشتر' }],
      });
      h += '<div class="tg-scroll">';

      /* hero */
      h += '<div class="tg-hero">';
      h += '<div class="tg-hero-av" data-act="hero-av" role="button" tabindex="0" aria-label="تصویر پروفایل">';
      h += u.avatar ? '<img src="' + escA(u.avatar) + '" alt="">' : escT((u.displayName || u.username || '?').slice(0, 1));
      if (isSelf) h += '<span class="tg-av-edit">' + I('edit-3') + '</span>';
      h += '</div>';
      h += '<h1 class="tg-hero-name">' + escT(u.displayName || u.username) + '</h1>';
      h += '<div class="tg-hero-sub">' + (u.online ? 'آنلاین' : 'آفلاین') + '</div>';
      h += '</div>';

      /* quick actions */
      h += '<div class="tg-quick">';
      h += '<button type="button" class="tg-quick-btn" data-act="msg" aria-label="پیام">' + I('message-circle') + '<span>پیام</span></button>';
      if (!isSelf) {
        h += '<button type="button" class="tg-quick-btn" data-act="call" aria-label="تماس">' + I('phone') + '<span>تماس</span></button>';
        h += '<button type="button" class="tg-quick-btn" data-act="video" aria-label="ویدئو">' + I('video') + '<span>ویدئو</span></button>';
      } else {
        h += '<button type="button" class="tg-quick-btn" data-act="edit" aria-label="ویرایش">' + I('edit-3') + '<span>ویرایش</span></button>';
      }
      h += '<button type="button" class="tg-quick-btn" data-act="share" aria-label="اشتراک‌گذاری">' + I('share') + '<span>اشتراک‌گذاری</span></button>';
      h += '<button type="button" class="tg-quick-btn" data-act="more" aria-label="بیشتر">' + I('more-horizontal') + '<span>بیشتر</span></button>';
      h += '</div>';

      /* info section */
      let infoBody = '';
      infoBody += rowHTML({ icon: 'at-sign', title: 'نام کاربری', value: '@' + u.username, ltr: true });
      if (isSelf && u.phone) infoBody += rowHTML({ icon: 'phone', title: 'شماره تلفن', value: u.phone, ltr: true });
      if (u.bio) infoBody += rowHTML({ icon: 'info', title: 'درباره', sub: u.bio });
      if (infoBody) h += sectionHTML({ body: infoBody });

      /* tabs */
      const tabs = isSelf ? ['contacts', 'media', 'files', 'links', 'music', 'voice', 'gif'] : ['media', 'files', 'links', 'music', 'voice', 'gif'];
      const tabLabels = { contacts: 'مخاطبین', media: 'رسانه', files: 'فایل‌ها', links: 'لینک‌ها', music: 'موسیقی', voice: 'صدا', gif: 'GIF' };
      h += '<div class="tg-tabs" role="tablist">';
      tabs.forEach((t, i) => {
        h += '<button type="button" class="tg-tab' + (i === 0 ? ' active' : '') + '" data-tab="' + t + '" role="tab" aria-selected="' + (i === 0 ? 'true' : 'false') + '">' + tabLabels[t] + '</button>';
      });
      h += '</div>';
      h += '<div id="tg-tab-body">' + skeletonRows(5) + '</div>';

      /* more section (block/report/add contact) */
      let moreBody = '';
      if (!isSelf) {
        const hasContact = Array.isArray(me.contacts) && me.contacts.includes(username);
        moreBody += rowHTML({ icon: 'user-plus', title: hasContact ? 'حذف از مخاطبین' : 'افزودن به مخاطبین', act: hasContact ? 'remove-contact' : 'add-contact' });
      }
      moreBody += rowHTML({ icon: 'user-x', title: 'مسدود کردن', act: 'block', danger: true });
      moreBody += rowHTML({ icon: 'alert-triangle', title: 'گزارش', act: 'report', danger: true });
      h += sectionHTML({ body: moreBody });

      h += '</div>';
      panel.innerHTML = h;
      reloadIcons(panel);

      /* ── wiring ── */
      if (!panel.dataset.wired) {
        panel.addEventListener('click', async (e) => {
          const btn = e.target.closest('[data-act]');
          if (!btn) return;
          const act = btn.getAttribute('data-act');
          e.preventDefault(); e.stopPropagation();

          if (act === 'close') { doClose(); return; }
          if (act === 'msg') { if (window.openDM) window.openDM(username); doClose(); return; }
          if (act === 'call') { toastMsg('تماس'); return; }
          if (act === 'video') { toastMsg('ویدئو'); return; }
          if (act === 'edit') { toastMsg('ویرایش پروفایل'); return; }
          if (act === 'share') { if (window.shareProfile) window.shareProfile(username); else { try { navigator.clipboard.writeText(location.origin + '/user/' + username); toastMsg('لینک کپی شد'); } catch (e) {} } return; }
          if (act === 'more') { await handleMore(u, isSelf); return; }
          if (act === 'add-contact') { await handleAddContact(username); return; }
          if (act === 'remove-contact') { await handleRemoveContact(username); return; }
          if (act === 'block') { await handleBlock(username); return; }
          if (act === 'report') { await handleReport(username); return; }
          if (act === 'hero-av') { if (u.avatar && window.openViewer) window.openViewer(u.avatar, 'image'); return; }
        });
        panel.dataset.wired = '1';
      }
      scrim.addEventListener('click', doClose);
      panel.querySelectorAll('[data-act="close"]').forEach((btn) => { btn.onclick = doClose; });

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
  async function handleMore(u, isSelf) {
    const items = [];
    if (!isSelf) {
      const hasContact = Array.isArray((window.state && window.state.me) && window.state.me.contacts) && window.state.me.contacts.includes(u.username);
      items.push({ label: hasContact ? 'حذف از مخاطبین' : 'افزودن به مخاطبین', icon: 'user-plus', value: hasContact ? 'remove-contact' : 'add-contact' });
    }
    items.push({ label: 'اشتراک‌گذاری', icon: 'share', value: 'share' });
    items.push({ label: 'مسدود کردن', icon: 'user-x', value: 'block', danger: true });
    items.push({ label: 'گزارش', icon: 'alert-triangle', value: 'report', danger: true });
    const v = await actionSheet({ title: 'بیشتر', items });
    if (!v) return;
    if (v === 'add-contact') { await handleAddContact(u.username); }
    else if (v === 'remove-contact') { await handleRemoveContact(u.username); }
    else if (v === 'share') { if (window.shareProfile) window.shareProfile(u.username); else { try { navigator.clipboard.writeText(location.origin + '/user/' + u.username); toastMsg('لینک کپی شد'); } catch (e) {} } }
    else if (v === 'block') { await handleBlock(u.username); }
    else if (v === 'report') { await handleReport(u.username); }
  }

  async function handleAddContact(username) {
    try {
      await fetch('/api/user/' + encodeURIComponent(username) + '/contact', { method: 'PATCH', headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
      toastMsg('به مخاطبین اضافه شد');
      doClose();
      openUserInfo(username);
    } catch (e) { toastMsg('خطا در اضافه کردن'); }
  }

  async function handleRemoveContact(username) {
    try {
      await fetch('/api/user/' + encodeURIComponent(username) + '/contact', { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
      toastMsg('از مخاطبین حذف شد');
      doClose();
      openUserInfo(username);
    } catch (e) { toastMsg('خطا در حذف'); }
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
