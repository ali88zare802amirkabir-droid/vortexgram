/* VortexGram — User Profile & Account Settings — Telegram-faithful glass, RTL */
(function () {
  'use strict';
  if (window.VXProfile) return;

  window.VXProfile = window.VXProfile || {};

  const S = {
    VX: window.VXShared || {},
    mobile: () => (typeof isMobile === 'function' ? isMobile() : window.innerWidth < 768),
  };

  function useShared(name) {
    const f = S.VX[name];
    return f ? f.bind(S.VX) : null;
  }

  /* service layer — real where endpoint exists, mock/TODO elsewhere */
  const svc = {
    apiHeaders() { return { 'Authorization': 'Bearer ' + (state && state.token ? state.token : '') }; },
    async jget(path) {
      const r = await fetch(path, { headers: this.apiHeaders() });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'خطا');
      return d;
    },
    async jsend(method, path, body) {
      const r = await fetch(path, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, this.apiHeaders()), body: body ? JSON.stringify(body) : undefined });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'خطا');
      return d;
    },
    getProfile(u) { return this.jget('/api/user/' + encodeURIComponent(u)); },
    getSharedMedia(u, kind, cursor) { return this.jget('/api/user/' + encodeURIComponent(u) + '/media?kind=' + encodeURIComponent(kind || 'images') + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '')); },
    getCommonGroups(u) { return this.jget('/api/user/' + encodeURIComponent(u) + '/common-groups'); },
    block(u) { return this.jsend('POST', '/api/user/' + encodeURIComponent(u) + '/block'); },
    unblock(u) { return this.jsend('POST', '/api/user/' + encodeURIComponent(u) + '/unblock'); },
    updateContact(u, patch) { return this.jsend('PATCH', '/api/user/' + encodeURIComponent(u) + '/contact', patch); },
    deleteContact(u) { return this.jsend('DELETE', '/api/user/' + encodeURIComponent(u) + '/contact'); },
    report(u) { return this.jsend('POST', '/api/user/' + encodeURIComponent(u) + '/report', { reason: 'spam' }); },
    clearHistory(u) { return this.jsend('POST', '/api/user/' + encodeURIComponent(u) + '/clear-history'); },
    deleteChat(u) { return this.jsend('DELETE', '/api/user/' + encodeURIComponent(u)); },
    getMyProfile() { return this.jget('/api/me'); },
    updateMyProfile(patch) { return this.jsend('PATCH', '/api/user/me', patch); },
    checkUsername(u) { return this.jget('/api/user/username-available?u=' + encodeURIComponent(u)); },
    uploadAvatar(file) {
      const fd = new FormData(); fd.append('avatar', file);
      return fetch('/api/user/me/avatar', { method: 'POST', headers: this.apiHeaders(), body: fd }).then(r => r.json());
    },
    listAvatars() { return this.jget('/api/user/me/avatars'); },
    setMainAvatar(id) { return this.jsend('POST', '/api/user/me/avatars/' + encodeURIComponent(id) + '/main'); },
    deleteAvatar(id) { return this.jsend('DELETE', '/api/user/me/avatars/' + encodeURIComponent(id)); },
    getPrivacy(key) { return this.jget('/api/user/privacy/' + encodeURIComponent(key)); },
    setPrivacy(key, value) { return this.jsend('POST', '/api/user/privacy/' + encodeURIComponent(key), { value }); },
    getNotificationSettings() { return this.jget('/api/user/notifications'); },
    setNotificationSettings(patch) { return this.jsend('PATCH', '/api/user/notifications', patch); },
    listSessions() { return this.jget('/api/user/sessions'); },
    terminateSession(id) { return this.jsend('POST', '/api/user/sessions/' + encodeURIComponent(id) + '/terminate'); },
    terminateOtherSessions() { return this.jsend('POST', '/api/user/sessions/terminate-others'); },
    getAutoDelete() { return this.jget('/api/user/auto-delete'); },
    setAutoDelete(days) { return this.jsend('POST', '/api/user/auto-delete', { days }); },
    getStorageUsage() { return this.jget('/api/user/storage'); },
    clearCache() { return this.jsend('POST', '/api/user/cache/clear'); },
    getChatSettings() { return this.jget('/api/user/chat-settings'); },
    setChatSettings(patch) { return this.jsend('PATCH', '/api/user/chat-settings', patch); },
    getLanguage() { return this.jget('/api/user/language'); },
    setLanguage(code) { return this.jsend('POST', '/api/user/language', { code }); },
  };

  /* --- helpers --- */
  function toastMsg(m) { if (typeof toast === 'function') toast(m); else console.log(m); }
  function reloadIcons(scope) {
    try { if (window.lucide) lucide.createIcons(scope || document); } catch (e) {}
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function openUserProfile(username) {
    const D = window.VXGroupSettings || {};
    if (S.mobile()) {
      // mobile full-screen: push into viewHost
      if (D.pushPage) { D.pushPage({ title: 'پروفایل', builder: buildProfileInfoPage }); }
      else { openProfile(username); }
    } else {
      // desktop side panel
      if (D.openInfo) { D.openInfo({ title: 'پروفایل', builder: buildProfileInfoPage, username }); }
      else { openProfile(username); }
    }
  }

  // entry points wired by app.js will call openUserProfile(userId/username)
  function buildProfileInfoPage(data) {
    const u = data || {};
    const page = document.createElement('div');
    page.className = 'tg-page profile-page';
    const isSelf = !!u.isSelf;
    const blocked = !!u.isBlocked;
    const notContact = !u.isContact && !isSelf;
    const rowHTML = useShared('rowHTML');
    const confirmDialog = useShared('confirmDialog');
    let html = '<div style="padding:24px 16px 8px;text-align:center">';
    html += '<div class="profile-av-wrap" style="width:112px;height:112px;border-radius:50%;margin-inline:auto;overflow:hidden;background:linear-gradient(135deg,var(--surface-container-high),var(--surface-container));box-shadow:0 8px 30px rgba(0,0,0,.35);position:relative">';
    html += u.avatar ? '<img src="' + esc(u.avatar) + '" alt="" style="width:100%;height:100%;object-fit:cover" loading="lazy">' : '<div style="width:100%;height:100%;display:grid;place-items:center;font-size:40px;font-weight:700;color:var(--primary-400,#7FA2FF)">' + esc(String(u.displayName || u.username || u.name || 'U').trim().charAt(0).toUpperCase() || 'U') + '</div>';
    html += '</div>';
    html += '<h1 class="profile-name">' + esc(u.displayName || u.username || '') + (u.verified ? '<span style="font-size:13px;color:var(--primary);margin-inline-start:4px">✓</span>' : '') + '</h1>';
    html += '<div style="font-size:13px;color:var(--on-surface-variant)">' + (u.online ? 'آنلاین' : (u.lastSeen ? 'آخرین بازدید ' + esc(u.lastSeen) : 'یازدهم اخیر')) + '</div>';
    html += '</div>';
    html += '<div style="display:flex;gap:10px;padding:0 16px 16px;justify-content:center">';
    html += '<button type="button" class="tg-btn" data-act="msg"><i data-lucide="message-circle" class="icon"></i><span>پیام</span></button>';
    html += '<button type="button" class="tg-btn" data-act="mute"><i data-lucide="bell-off" class="icon"></i><span>بی‌صدا</span></button>';
    html += '<button type="button" class="tg-btn" data-act="search"><i data-lucide="search" class="icon"></i><span>جستجو</span></button>';
    html += '<button type="button" class="tg-btn" data-act="more"><i data-lucide="more-vertical" class="icon"></i><span>بیشتر</span></button>';
    html += '</div>';
    let infoBody = '';
    if (u.username && String(u.username) !== 'undefined') infoBody += '<div style="display:flex;padding:10px 0;border-bottom:1px solid var(--border-soft, rgba(255,255,255,.06))"><span style="font-size:14px">نام کاربری</span><span style="margin-inline-start:auto;font-size:14px;direction:ltr">@' + esc(u.username) + '</span></div>';
    if (u.bio) infoBody += '<div style="display:flex;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.06);align-items:flex-start"><span style="font-size:14px;color:var(--on-surface-variant)">درباره</span><span style="font-size:14px">' + esc(u.bio) + '</span></div>';
    if (u.phone) infoBody += '<div style="display:flex;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.06)"><span style="font-size:14px;color:var(--on-surface-variant)">شماره</span><span style="font-size:14px;direction:ltr">' + esc(u.phone) + '</span></div>';
    if (u.birthday) infoBody += '<div style="display:flex;padding:10px 0"><span style="font-size:14px;color:var(--on-surface-variant)">تولد</span><span style="font-size:14px">' + esc(u.birthday) + '</span></div>';
    html += '<section class="tg-section"><div class="tg-card">' + infoBody + '</div></section>';
    html += '<div style="padding:8px 12px"><div style="display:flex;gap:8px;overflow-x:auto">';
    ['رسانه','فایل‌ها','لینک‌ها','موسیقی','صدا','GIF','گروه‌های مشترک'].forEach((t,i) => {
      html += '<button type="button" style="flex:none;padding:6px 14px;border-radius:20px;border:1px solid rgba(255,255,255,.10);background:rgba(255,255,255,.04);font-size:13px">' + esc(t) + '</button>';
    });
    html += '</div></div>';
    html += '<div style="padding:8px 12px">';
    html += '<button type="button" class="tg-row" data-act="contact-edit"><span>ویرایش مخاطب</span></button>';
    html += '<button type="button" class="tg-row" data-act="share"><span>اشتراک‌گذاری مخاطب</span></button>';
    if (isSelf) html += '<button type="button" class="tg-row" data-act="self-profile"><span>تنظیمات</span></button>';
    if (blocked) html += '<button type="button" class="tg-row is-danger" data-act="unblock"><span>رفع مسدودیت</span></button>';
    else html += '<button type="button" class="tg-row is-danger" data-act="block"><span>مسدود کردن</span></button>';
    html += '<button type="button" class="tg-row is-danger" data-act="report"><span>گزارش</span></button>';
    html += '</div>';
    page.innerHTML = html;
    reloadIcons(page);
    page.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-act]'); if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'msg') { if (u.username && typeof openDM === 'function') openDM(u.username); else toastMsg('پیام'); }
      else if (act === 'mute') { toastMsg('بی‌صدا'); }
      else if (act === 'search') { toastMsg('جستجو'); }
      else if (act === 'more') { toastMsg('بیشتر'); }
      else if (act === 'contact-edit') { window.VXProfile && window.VXProfile.openEdit ? window.VXProfile.openEdit(u.username) : toastMsg('ویرایش مخاطب'); }
      else if (act === 'share') { if (navigator.share) navigator.share({ title: (u.displayName || u.username), url: location.origin + '/user/' + (u.username || '') }).catch(() => {}); else { navigator.clipboard && navigator.clipboard.writeText(location.origin + '/user/' + (u.username || '')); toastMsg('کپی شد'); } }
      else if (act === 'self-profile') { window.VXProfile && window.VXProfile.openOwn ? window.VXProfile.openOwn() : toastMsg('تنظیمات'); }
      else if (act === 'block') { if (confirmDialog) confirmDialog({ title: 'مسدود کردن', text: 'این کاربر مسدود شود؟', ok: 'مسدود', danger: true }).then(ok => { if (ok && u.username) svc.block(u.username).then(() => toastMsg('مسدود شد')).catch(() => toastMsg('خطا')); }); else if (confirm('مسدود شود؟')) svc.block(u.username); }
      else if (act === 'unblock') { svc.unblock(u.username).then(() => toastMsg('رفع مسدودیت')).catch(() => toastMsg('خطا')); }
      else if (act === 'report') { if (confirmDialog) confirmDialog({ title: 'گزارش', text: 'گزارش شود؟', ok: 'گزارش', danger: true }).then(ok => { if (ok && u.username) svc.report(u.username); }); else if (confirm('گزارش شود؟')) svc.report(u.username); }
    });
    return page;
  }
  window.VXProfile.buildProfileInfoPage = buildProfileInfoPage;

  window.VXProfile.openOwn = function () {
    if (typeof openProfile === 'function') openProfile(state.me ? state.me.username : 'me');
  };
  window.VXProfile.openEdit = function (username) {
    toastMsg('ویرایش مخاطب: ' + (username || ''));
  };
  window.VXProfile.close = function () {
    if (window.VXGroupSettings && window.VXGroupSettings.close) window.VXGroupSettings.close();
    else if (typeof profileGoBack === 'function') profileGoBack();
  };
})();
