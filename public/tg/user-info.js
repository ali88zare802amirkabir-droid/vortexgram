/* public/tg/user-info.js — Telegram-style user info */
(function () {
  'use strict';

  function V() { return window.VXGroupSettings; }
  function escT(s) { return V() && V()._escT ? V()._escT(s) : String(s==null?'':s).replace(/[&<>\"']/g, function(c){ var m={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}; return m[c]; }); }
  function escA(s) { return V() && V()._escA ? V()._escA(s) : escT(s).replace(/\"/g, '&quot;'); }
  function I(n) { return V() && V()._I ? V()._I(n) : '<i data-lucide="' + (n||'') + '" class="icon"></i>'; }
  function topbarHTML(o) { return V() && V()._topbarHTML ? V()._topbarHTML(o) : ''; }
  function rowHTML(o) { return V() && V()._rowHTML ? V()._rowHTML(o) : ''; }
  function sectionHTML(o) { return V() && V()._sectionHTML ? V()._sectionHTML(o) : ''; }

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
      panel.style.cssText = 'position:fixed;inset-block:0;inset-inline-end:0;width:424px;max-width:100%;z-index:1501;display:flex;flex-direction:column;background:var(--tg-surface);border-inline-start:1px solid var(--tg-divider);font-family:var(--font);';
      document.body.appendChild(panel);
    }
    panel.classList.add('is-open');
    const dir = document.documentElement.getAttribute('dir') || 'rtl';
    panel.style.transform = dir === 'rtl' ? 'translateX(0)' : 'translateX(0)';
    document.body.classList.add('tg-open');

    panel.innerHTML = '<div class="tg-scroll"><div style="height:200px;display:flex;align-items:center;justify-content:center;color:var(--tg-text-2)">' + I('loader') + '</div></div>';
    if (typeof lucide !== 'undefined') { try { lucide.createIcons(); } catch(e){} }

    try {
      let u = null;
      try {
        const r = await fetch('/api/user/' + encodeURIComponent(username), { headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
        const d = await r.json();
        u = d.u || d;
      } catch (e) {}
      if (!u && window.state && window.state.users) {
        u = window.state.users.find(function(x){ return x.username === username; });
      }
      if (!u) {
        panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty">' + I('user-x') + '<span>کاربر یافت نشد</span></div></div>';
        if (typeof lucide !== 'undefined') { try { lucide.createIcons(); } catch(e){} }
        return;
      }

      let h = topbarHTML({ close: true, title: '', actions: [{ act: 'more', icon: 'more-vertical', label: 'بیشتر' }] });
      h += '<div class="tg-scroll">';

      h += '<div class="tg-hero">';
      h += '<div class="tg-hero-av" data-act="hero-av" role="button" tabindex="0">';
      h += u.avatar ? '<img src="' + escA(u.avatar) + '" alt="">' : escT((u.displayName || u.username || '?').slice(0, 1));
      h += '</div>';
      h += '<h1 class="tg-hero-name">' + escT(u.displayName || u.username) + '</h1>';
      h += '<div class="tg-hero-sub">' + (u.online ? '<span style="color:#4dcd5e;">● آنلاین</span>' : '') + '</div>';
      if (u.bio) h += '<div style="text-align:center;color:var(--tg-text-2);margin-top:8px;font-size:15px;max-width:340px;margin-inline:auto;line-height:1.7;">' + escT(u.bio) + '</div>';
      h += '</div>';

      h += '<div class="tg-quick">';
      h += '<button class="tg-quick-btn" data-act="msg">' + I('message-circle') + '<span>پیام</span></button>';
      if (!isSelf) {
        h += '<button class="tg-quick-btn" data-act="call">' + I('phone') + '<span>تماس</span></button>';
        h += '<button class="tg-quick-btn" data-act="video">' + I('video') + '<span>ویدیو</span></button>';
        h += '<button class="tg-quick-btn" data-act="search">' + I('search') + '<span>جستجو</span></button>';
      } else {
        h += '<button class="tg-quick-btn" data-act="edit">' + I('edit-3') + '<span>ویرایش</span></button>';
      }
      h += '</div>';

      let infoBody = '';
      infoBody += rowHTML({ icon: 'at-sign', title: 'نام کاربری', value: '@' + u.username, ltr: true });
      if (isSelf && u.phone) infoBody += rowHTML({ icon: 'phone', title: 'شماره تلفن', value: u.phone, ltr: true });
      if (infoBody) h += sectionHTML({ body: infoBody });

      h += '</div>';
      panel.innerHTML = h;

      panel.querySelectorAll('[data-act="close"]').forEach(function(btn){
        btn.onclick = function(){
          panel.classList.remove('is-open');
          panel.style.transform = dir === 'rtl' ? 'translateX(-100%)' : 'translateX(100%)';
          document.body.classList.remove('tg-open');
        };
      });
      panel.querySelector('[data-act="msg"]') && panel.querySelector('[data-act="msg"]').addEventListener('click', function(){
        if (window.openDM) window.openDM(username);
        var c = panel.querySelectorAll('[data-act="close"]'); if (c[0]) c[0].click();
      });
      panel.querySelector('[data-act="hero-av"]') && panel.querySelector('[data-act="hero-av"]').addEventListener('click', function(){
        if (u.avatar && window.openViewer) window.openViewer(u.avatar, 'image');
      });

      if (typeof lucide !== 'undefined') { try { lucide.createIcons(); } catch(e){} }
    } catch (e) {
      panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty">' + I('alert-triangle') + '<span>خطا</span></div></div>';
      if (typeof lucide !== 'undefined') { try { lucide.createIcons(); } catch(e){} }
    }
  }

  window.VXUserInfo = { open: openUserInfo };
  if (typeof window.openProfile === 'function') {
    var origOpenProfile = window.openProfile;
    window.openProfile = function(username){ openUserInfo(username); return; };
  }
  if (window.VXGroupSettings && window.VXGroupSettings.openInfo) {
    var origOpenInfo = window.VXGroupSettings.openInfo;
    window.VXGroupSettings.openInfo = function(rid){
      if (typeof rid === 'string' && rid.indexOf('dm:') === 0) {
        var parts = rid.slice(3).split('|');
        var other = parts.find(function(p){ return p !== (window.state && window.state.me && window.state.me.username); });
        if (other) { openUserInfo(other); return; }
      }
      return origOpenInfo.apply(this, arguments);
    };
  }
  if (window.openRoomInfo) {
    var origOpenRoomInfo = window.openRoomInfo;
    window.openRoomInfo = function(rid){
      if (typeof rid === 'string' && rid.indexOf('dm:') === 0 && window.VXUserInfo && window.VXUserInfo.open) {
        var parts = rid.slice(3).split('|');
        var other = parts.find(function(p){ return p !== (window.state && window.state.me && window.state.me.username); });
        if (other) { window.VXUserInfo.open(other); return; }
      }
      return origOpenRoomInfo.apply(this, arguments);
    };
  }
})();
