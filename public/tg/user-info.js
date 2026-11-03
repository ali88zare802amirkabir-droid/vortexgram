/* public/tg/user-info.js — Enhanced Telegram-style user info */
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
      panel.style.cssText = 'position:fixed;inset-block:0;inset-inline-end:0;width:420px;max-width:100%;z-index:1501;display:flex;flex-direction:column;background:var(--tg-surface);border-inline-start:1px solid var(--tg-divider);font-family:var(--font);backdrop-filter:none;';
      document.body.appendChild(panel);
    }
    panel.classList.add('is-open');
    const dir = document.documentElement.getAttribute('dir') || 'rtl';
    panel.style.transform = 'translateX(0)';
    document.body.classList.add('tg-open');

    panel.innerHTML = '<div class="tg-scroll"><div style="height:220px;display:flex;align-items:center;justify-content:center;color:var(--tg-text-2)">' + I('loader') + '</div></div>';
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

      h += '<div class="tg-hero" style="padding:28px 20px 16px 20px;">';
      h += '<div class="tg-hero-av" data-act="hero-av" role="button" tabindex="0" style="width:110px;height:110px;font-size:48px;box-shadow:0 4px 16px rgba(0,0,0,0.08);border:3px solid var(--tg-surface);margin-inline:auto;">';
      h += u.avatar ? '<img src="' + escA(u.avatar) + '" alt="">' : escT((u.displayName || u.username || '?').slice(0, 1).toUpperCase());
      h += '</div>';
      h += '<h1 class="tg-hero-name" style="font-size:22px;font-weight:600;margin-top:14px;letter-spacing:-0.01em;">' + escT(u.displayName || u.username) + '</h1>';
      h += '<div class="tg-hero-sub" style="margin-top:4px;font-size:14px;">' + (u.online ? '<span style="color:#4dcd5e;font-weight:500;">آنلاین</span>' : (u.lastSeen ? escT(u.lastSeen) : '')) + '</div>';
      if (u.bio) h += '<div style="text-align:center;color:var(--tg-text-2);margin-top:10px;font-size:14.5px;max-width:340px;margin-inline:auto;line-height:1.8;white-space:pre-wrap;">' + escT(u.bio) + '</div>';
      h += '</div>';

      h += '<div class="tg-quick" style="gap:8px;padding:0 16px;">';
      h += '<button class="tg-quick-btn" data-act="msg" style="flex:1;min-height:48px;">' + I('message-circle') + '<span style="font-weight:500;">پیام</span></button>';
      if (!isSelf) {
        h += '<button class="tg-quick-btn" data-act="call" style="flex:1;min-height:48px;">' + I('phone') + '<span style="font-weight:500;">تماس</span></button>';
        h += '<button class="tg-quick-btn" data-act="video" style="flex:1;min-height:48px;">' + I('video') + '<span style="font-weight:500;">ویدیو</span></button>';
      } else {
        h += '<button class="tg-quick-btn" data-act="edit" style="flex:1;min-height:48px;">' + I('edit-3') + '<span style="font-weight:500;">ویرایش پروفایل</span></button>';
      }
      h += '</div>';

      let infoBody = '';
      infoBody += rowHTML({ icon: 'at-sign', title: 'نام کاربری', value: '@' + u.username, ltr: true });
      if (isSelf && u.phone) infoBody += rowHTML({ icon: 'phone', title: 'شماره تلفن', value: u.phone, ltr: true });
      if (u.bio) infoBody += rowHTML({ icon: 'info', title: 'درباره', sub: u.bio });
      if (infoBody) h += sectionHTML({ body: infoBody, style: 'margin-top:12px;' });

      h += '</div>';
      panel.innerHTML = h;

      var closePanelFn = function(){
        panel.classList.remove('is-open');
        panel.style.transform = dir === 'rtl' ? 'translateX(-100%)' : 'translateX(100%)';
        document.body.classList.remove('tg-open');
        setTimeout(function(){ try { if(panel && panel.parentNode && !panel.classList.contains('is-open')) panel.remove(); } catch(e){} }, 320);
      };
      panel.querySelectorAll('[data-act="close"]').forEach(function(btn){
        btn.onclick = closePanelFn;
      });
      var escHandler = function(e){
        if(e.key === 'Escape'){
          closePanelFn();
          document.removeEventListener('keydown', escHandler);
        }
      };
      document.addEventListener('keydown', escHandler);
      panel.querySelector('[data-act="msg"]') && panel.querySelector('[data-act="msg"]').addEventListener('click', function(){
        if (window.openDM) window.openDM(username);
        closePanelFn();
      });
      panel.querySelector('[data-act="hero-av"]') && panel.querySelector('[data-act="hero-av"]').addEventListener('click', function(){
        if (u.avatar && window.openViewer) window.openViewer(u.avatar, 'image');
      });
      if (!isSelf) {
        panel.querySelector('[data-act="call"]') && panel.querySelector('[data-act="call"]').addEventListener('click', function(){ if (window.startCall) { window.startCall(username); closePanelFn(); } });
        panel.querySelector('[data-act="video"]') && panel.querySelector('[data-act="video"]').addEventListener('click', function(){ if (window.startVideoCall) { window.startVideoCall(username); closePanelFn(); } });
      }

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
