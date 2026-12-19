/* public/tg/user-info.js - Unified info panel (User) - URIDOX identity, Telegram-inspired structure */
(function () {
  'use strict';

  function getState() { try { if (typeof state !== 'undefined' && state) return state; } catch(e){} return window.state || null; }
  function getToken() { var st = getState(); return (st && st.token) || (function(){ try { return localStorage.getItem('ft_token') || ''; } catch(e){ return ''; } })(); }
  function getMe() { var st = getState(); return (st && st.me) || null; }


  function V() { return window.VXGroupSettings; }
  function S() { return V() && V()._S ? V()._S : {}; }
  function escT(s) { return V() && V()._escT ? V()._escT(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]; }); }
/* Human-readable "last seen": the server may hand us an epoch (ms or s) or an
   ISO string. Never print a raw 13-digit timestamp like 1795523179110. */
function vxSeenText(raw) {
  if (raw == null || raw === '') return '';
  var n = 0;
  if (typeof raw === 'number') n = raw;
  else {
    var s = String(raw).trim();
    if (/^\d{9,}$/.test(s)) n = parseInt(s, 10);
    else { var t = Date.parse(s); if (!isNaN(t)) n = t; }
  }
  if (!n || isNaN(n)) return String(raw);
  if (n < 1e12) n *= 1000;
  var d = new Date(n), now = Date.now(), diff = Math.max(0, (now - n) / 1000);
  if (diff < 90) return 'همین حالا';
  if (diff < 3600) return Math.max(1, Math.round(diff / 60)) + ' دقیقه پیش';
  if (diff < 86400) return Math.max(1, Math.round(diff / 3600)) + ' ساعت پیش';
  if (diff < 172800) return 'دیروز';
  try { return new Intl.DateTimeFormat('fa-IR', { month: 'long', day: 'numeric' }).format(d); }
  catch (e) { return d.toLocaleDateString(); }
}
try { window.vxSeenText = vxSeenText; } catch (e) {}
  function escA(s) { return V() && V()._escA ? V()._escA(s) : escT(s); }
  var VX_ICON_MAP = {
    'bell': 'vxi-bell', 'bell-off': 'vxi-bell-off', 'more-vertical': 'vxi-more-h', 'more-horizontal': 'vxi-more-h', 'ellipsis': 'vxi-more-h',
    'ban': 'vxi-ban', 'flag': 'vxi-report', 'alert-triangle': 'vxi-report',
    'at-sign': 'vxi-at', 'phone': 'vxi-phone', 'info': 'vxi-bio',
    'message-circle': 'vxi-msg', 'video': 'vxi-video', 'pencil': 'vxi-edit', 'edit-3': 'vxi-edit',
    'user-plus': 'vxi-user-plus', 'user-minus': 'vxi-user-minus', 'search': 'vxi-search', 'share': 'vxi-share',
    'link': 'vxi-link', 'x': 'vxi-close', 'arrow-right': 'vxi-back', 'copy': 'vxi-copy',
    'cake': 'vxi-bio', 'lock': 'vxi-bio', 'clock': 'vxi-bio'
  };
  function I(n) {
    var id = VX_ICON_MAP[n || ''];
    if (id) return '<svg class="icon vx-ic" aria-hidden="true" focusable="false"><use href="#' + id + '"></use></svg>';
    return V() && V()._I ? V()._I(n) : '<i data-lucide="' + (n || '') + '" class="icon"></i>';
  }
  function rowHTML(o) { return V() && V()._rowHTML ? V()._rowHTML(o) : ''; }
  function sectionHTML(o) { return V() && V()._sectionHTML ? V()._sectionHTML(o) : ''; }
  function emptyHTML(i, t) { return V() && V()._emptyHTML ? V()._emptyHTML(i, t) : '<div class="tg-empty"><span>' + escT(t || '') + '</span></div>'; }
  function skeletonRows(n) { return V() && V()._skeletonRows ? V()._skeletonRows(n) : ''; }

  var VXS = window.VXShared || {};
  var confirmDialog = VXS.confirmDialog;
  var actionSheet = VXS.actionSheet;
  var copyText = VXS.copyText;
  var reloadIcons = VXS.reloadIcons || function(scope){ try { if (window.lucide) lucide.createIcons(scope || document); } catch(e){} };
  var toastMsg = VXS.toastMsg || function(m){ if (typeof toast === 'function') toast(m); };

  function initial(name) {
    var s = String(name || '').trim();
    return (s.charAt(0) || 'U').toUpperCase();
  }
  function nameHash(name) {
    var s = String(name || '').trim() || '?';
    var h = 0;
    for (var i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0;
    return h;
  }
  function gradOf(name) { return 'var(--av-grad-' + (nameHash(name) % 6) + ')'; }
  function gradColors(name) {
    // extract primary color hints for cover based on hash bucket
    var hues = [
      ['79,124,255','47,84,235'],   // blue
      ['99,102,241','67,56,202'],   // indigo
      ['20,184,166','15,118,110'],  // turquoise
      ['16,185,129','4,120,87'],    // emerald
      ['139,122,168','91,75,138'],  // muted purple
      ['59,91,219','30,58,138']     // navy
    ];
    return hues[nameHash(name) % 6];
  }

  var curPanel = null, curScrim = null, isClosing = false, scrollHandler = null, returnFocus = null, openEpoch = 0;
  function cleanupScroll() {
    if (scrollHandler && curPanel) {
      var sc = curPanel.querySelector('.tg-scroll');
      if (sc) sc.removeEventListener('scroll', scrollHandler);
    }
    scrollHandler = null;
  }
  function doClose() {
    if (isClosing) return;
    isClosing = true;
    var epoch = openEpoch;
    cleanupScroll();
    if (curPanel) {
      curPanel.classList.remove('is-open');
      curPanel.style.transform = document.documentElement.getAttribute('dir') === 'rtl' ? 'translateX(-100%)' : 'translateX(100%)';
    }
    if (curScrim) curScrim.classList.remove('is-open');
    document.body.classList.remove('tg-open');
    document.removeEventListener('keydown', onEsc);
    setTimeout(function(){
      // A reopen during the slide-out timeout must not null the live panel refs.
      if (openEpoch === epoch) {
        curPanel = null; curScrim = null;
        if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
        returnFocus = null;
      }
      isClosing = false;
    }, 320);
  }
  function onEsc(e) { if (e.key === 'Escape') { e.preventDefault(); doClose(); } }

  function ensurePanel() {
    var panel = document.querySelector('.tg-panel-new');
    if (!panel) {
      panel = document.createElement('aside');
      panel.className = 'tg-panel-new vx-info-panel';
      panel.dataset.entityType = 'user';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      document.body.appendChild(panel);
    } else {
      panel.classList.add('vx-info-panel');
    }
    var oldScrim = document.querySelector('.tg-scrim-new');
    if (oldScrim) oldScrim.remove();
    var scrim = document.createElement('div');
    scrim.className = 'tg-scrim-new';
    document.body.appendChild(scrim);
    return { panel: panel, scrim: scrim };
  }

  function copyWithToast(text, label) {
    var val = String(text || '').trim();
    if (!val) return;
    var done = function(){ toastMsg(label ? ('کپی شد: ' + label) : 'کپی شد'); };
    if (window.vxCopyText) { window.vxCopyText(val).then(function(ok){ if (ok) done(); else toastMsg('کپی نشد'); }); return; }
    if (copyText) { try { Promise.resolve(copyText(val)).then(done).catch(function(){ fallbackCopy(val, done); }); return; } catch(e){} }
    fallbackCopy(val, done);
  }
  function fallbackCopy(text, cb) {
    try { navigator.clipboard.writeText(text).then(cb).catch(function(){ legacyCopy(text, cb); }); }
    catch(e){ legacyCopy(text, cb); }
  }
  function legacyCopy(text, cb) {
    try { var ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); cb(); } catch(e){}
  }

  function makeEmptySVG(kind) {
    // simple custom SVG (not plain gray icon)
    var paths = {
      media: '<circle cx="48" cy="40" r="18" fill="rgba(79,124,255,0.14)" stroke="rgba(79,124,255,0.75)" stroke-width="2"/><rect x="22" y="62" width="52" height="34" rx="8" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.7)" stroke-width="2"/><path d="M22 86l14-12 10 8 10-14 18 18" fill="none" stroke="rgba(201,169,97,0.85)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
      file: '<rect x="30" y="18" width="36" height="52" rx="6" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.72)" stroke-width="2"/><path d="M54 18v14h12" fill="none" stroke="rgba(79,124,255,0.72)" stroke-width="2"/><path d="M38 46h20M38 56h14" stroke="rgba(201,169,97,0.85)" stroke-width="2.8" stroke-linecap="round"/>',
      link: '<path d="M38 50a10 10 0 0 1 0-14l8-8a10 10 0 1 1 14 14l-4 4" fill="none" stroke="rgba(79,124,255,0.75)" stroke-width="2.8" stroke-linecap="round"/><path d="M58 46a10 10 0 0 1 0 14l-8 8a10 10 0 0 1-14-14l4-4" fill="none" stroke="rgba(201,169,97,0.85)" stroke-width="2.8" stroke-linecap="round"/>',
      music: '<circle cx="36" cy="64" r="10" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.75)" stroke-width="2"/><circle cx="62" cy="58" r="10" fill="rgba(201,169,97,0.18)" stroke="rgba(201,169,97,0.85)" stroke-width="2"/><path d="M46 64V30l26-6v34" fill="none" stroke="rgba(79,124,255,0.75)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
      voice: '<rect x="42" y="22" width="12" height="28" rx="6" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.75)" stroke-width="2"/><path d="M30 44a18 18 0 0 0 36 0M48 62v12M38 74h20" fill="none" stroke="rgba(201,169,97,0.85)" stroke-width="2.8" stroke-linecap="round"/>',
      gif: '<rect x="22" y="28" width="52" height="40" rx="8" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.72)" stroke-width="2"/><text x="48" y="54" text-anchor="middle" font-size="16" font-weight="700" fill="rgba(201,169,97,0.9)">GIF</text>',
      contacts: '<circle cx="38" cy="38" r="12" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.75)" stroke-width="2"/><circle cx="60" cy="42" r="9" fill="rgba(201,169,97,0.18)" stroke="rgba(201,169,97,0.82)" stroke-width="2"/><path d="M18 74c2-12 12-18 20-18s18 6 20 18M50 74c1-8 6-13 12-13 5 0 9 3 11 9" fill="none" stroke="rgba(79,124,255,0.72)" stroke-width="2.8" stroke-linecap="round"/>',
      groups: '<rect x="20" y="30" width="28" height="28" rx="8" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.72)" stroke-width="2"/><rect x="48" y="38" width="28" height="28" rx="8" fill="rgba(201,169,97,0.18)" stroke="rgba(201,169,97,0.8)" stroke-width="2"/><circle cx="34" cy="44" r="5" fill="rgba(79,124,255,0.75)"/><circle cx="62" cy="52" r="5" fill="rgba(201,169,97,0.85)"/>'
    };
    var p = paths[kind] || paths.media;
    return '<svg class="vx-empty-ill" viewBox="0 0 96 96" width="120" height="120" fill="none" aria-hidden="true">' + p + '</svg>';
  }

  function tabEmptyText(kind) {
    var map = { media:'هنوز رسانه‌ای به اشتراک گذاشته نشده', files:'هنوز فایلی ارسال نشده', links:'هنوز پیوندی به اشتراک گذاشته نشده', music:'هنوز موسیقی‌ای ارسال نشده', voice:'هنوز پیام صوتی‌ای وجود ندارد', gif:'هنوز گیفی ارسال نشده', contacts:'هنوز مخاطبی اضافه نشده', groups:'گروه مشترکی پیدا نشد', members:'هنوز عضوی وجود ندارد' };
    return map[kind] || 'هنوز چیزی به اشتراک گذاشته نشده';
  }

  function animateCount(el, to) {
    var target = Number(to) || 0;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = String(target); return; }
    var from = Number(el.dataset.v || 0) || 0;
    if (from === target) { el.textContent = String(target); return; }
    var t0 = performance.now(), dur = 420;
    function step(now) {
      var k = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      var v = Math.round(from + (target - from) * e);
      el.textContent = String(v);
      if (k < 1) requestAnimationFrame(step); else el.dataset.v = String(target);
    }
    requestAnimationFrame(step);
  }

  function haptic(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch(e){} }

  /* Local canvas sampling: dominant avatar tint drives the hero aura. */
  function sampleAvatarColor(url, hero) {
    if (!hero || !url) return;
    try {
      var img = new Image();
      img.onload = function(){
        try {
          var cv = document.createElement('canvas'); cv.width = cv.height = 12;
          var ctx = cv.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, 12, 12);
          var px = ctx.getImageData(0, 0, 12, 12).data, r = 0, g = 0, b = 0, n = 0;
          for (var i = 0; i < px.length; i += 4) {
            if (px[i + 3] < 40) continue;
            r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
          }
          if (n) hero.style.setProperty('--vx-hero-rgb', [Math.round(r/n), Math.round(g/n), Math.round(b/n)].join(', '));
        } catch(e){}
      };
      img.src = url;
    } catch(e){}
  }

  async function openUserInfo(username) {
    if (!username) return;
    openEpoch++; isClosing = false;
    var me = getMe() || {};
    var isSelf = me.username === username;
    returnFocus = document.activeElement;
    var refs = ensurePanel();
    var panel = refs.panel, scrim = refs.scrim;
    curPanel = panel; curScrim = scrim;
    document.addEventListener('keydown', onEsc);

    panel.classList.remove('is-scrolled');
    panel.innerHTML = '<div class="vx-info-scroll tg-scroll"><div class="tg-empty" style="padding:48px 16px">' + skeletonRows(6) + '</div></div>';
    panel.classList.add('is-open');
    panel.style.transform = 'none';
    scrim.classList.add('is-open');
    document.body.classList.add('tg-open');

    try {
      var u = null;
      try {
        var r = await fetch('/api/user/' + encodeURIComponent(username), { headers: { 'Authorization': 'Bearer ' + (getToken()) } });
        var d = await r.json().catch(function(){ return {}; });
        u = d && (d.u || d.user || (d.username ? d : null));
        if (u && u.user) u = u.user;
        if (d && d.username && !u) u = d;
      } catch(e){}
      if (!u && getState() && getState().users) {
        u = (getState() && getState().users).find(function(x){ return x.username === username; });
      }
      if (u && u.isBot && window.VXBotInfo && window.VXBotInfo.open) { doClose(); window.VXBotInfo.open(username); return; }
      if (!u) {
        panel.innerHTML = '<div class="vx-info-scroll tg-scroll"><div class="tg-empty">' + I('user-x') + '<span>کاربر پیدا نشد</span></div></div>';
        reloadIcons(panel);
        return;
      }

      var cd = { firstName: '', lastName: '', note: '', privateNote: '' };
      if (!isSelf) {
        try {
          var cr = await fetch('/api/user/' + encodeURIComponent(username) + '/contact-details', { headers: { 'Authorization': 'Bearer ' + (getToken()) } });
          var cd0 = await cr.json().catch(function(){ return {}; });
          if (cd0 && typeof cd0 === 'object') cd = cd0;
        } catch(e){}
      }
      var counts = {};
      try {
        var cnr = await fetch('/api/user/' + encodeURIComponent(username) + '/media/counts', { headers: { 'Authorization': 'Bearer ' + (getToken()) } });
        var cn = await cnr.json().catch(function(){ return {}; });
        if (cn && typeof cn === 'object') counts = cn;
      } catch(e){}
      var sdSeconds = 0;
      if (!isSelf) {
        try {
          var sdr = await fetch('/api/user/' + encodeURIComponent(username) + '/self-destruct', { headers: { 'Authorization': 'Bearer ' + (getToken()) } });
          var sdd = await sdr.json().catch(function(){ return {}; });
          sdSeconds = Number(sdd.seconds) || 0;
        } catch(e){}
      }
      var display = String(u.displayName || u.username || username || 'کاربر').trim() || 'کاربر';
      var uname = (u.username && String(u.username) !== 'undefined') ? String(u.username) : '';
      var gcols = gradColors(display);
      var init = initial(display);
      var avGrad = gradOf(display);
      var statusCls = u.online ? 'is-online' : '';
      var statusHtml = '';
      if (u.online) {
        statusHtml = '<span class="vx-status-dot" aria-hidden="true"></span><span>آنلاین</span>';
      } else {
        var ls = vxSeenText(u.lastSeen);
        statusHtml = '<span>' + escT(ls ? ('آخرین بازدید: ' + ls) : 'آخرین بازدید: اخیراً') + '</span>';
      }

       var topStatus = u.online ? 'آنلاین' : ('آخرین بازدید: ' + (vxSeenText(u.lastSeen) || 'اخیراً'));
      // badges
      var badges = '';
      if (u.verified || u.isVerified) badges += '<span class="vx-badge">' + I('badge-check') + '<span>تأییدشده</span></span>';
      if (u.isBot || u.bot) badges += '<span class="vx-badge">' + I('bot') + '<span>بات</span></span>';

      var h = '';
      var ridDM = 'dm:' + [meName(), username].sort().join('|');
      var dmFlags = (typeof chatFlags === 'function' ? chatFlags(ridDM) : {}) || {};
      var isMuted = !!dmFlags.muted;

      // topbar (collapsing)
      h += '<div class="vx-info-topbar">';
      h += '  <button type="button" class="vx-topbar-btn vxs-hbtn" data-act="close" aria-label="بازگشت">' + I('arrow-right') + '</button>';
      h += '  <div class="vx-topbar-center">';
      h += '    <div class="vx-topbar-mini-av" style="background:' + (u.avatar ? 'transparent' : avGrad) + '">' + (u.avatar ? '<img src="' + escA(u.avatar) + '" alt="">' : escT(init)) + '</div>';
      h += '    <div class="vx-topbar-txt"><span class="vx-topbar-title">' + escT(display) + '</span><div class="vx-topbar-sub">' + escT(topStatus) + '</div></div>';
      h += '  </div>';
      h += '  <div class="vxs-actions">';
      h += (isSelf ? '  <button type="button" class="vx-topbar-btn" data-act="edit" aria-label="ویرایش پروفایل">' + I('pencil') + '</button>' : '');
      // The contextual menu is in the header at every density: it is the design,
      // not a phone affordance.
      h += '  <button type="button" class="vx-topbar-btn" data-act="more" aria-label="بیشتر">' + I('more-horizontal') + '</button>';
      h += '  </div>';
      h += '</div>';

      h += '<div class="vx-info-scroll tg-scroll">';
      // hero
      h += '<section class="vx-hero" style="--vx-cover-a: rgba(79,124,255,0.62); --vx-cover-b: rgba(' + gcols[0] + ',0.48);">';
      h += '  <div class="vx-hero-aura" aria-hidden="true"></div>';
      h += '  <div class="vx-hero-inner">';
      h += '    <div class="vx-hero-av-wrap">';
      h += '      <button type="button" class="vx-hero-av" data-act="hero-av" aria-label="نمایش تصویر پروفایل">';
      /* The initial is always painted underneath; a photo, when present, covers it.
         A broken image therefore falls back to the letter instead of an empty circle. */
      h += '        <span class="vx-hero-av-ring' + (isSelf ? ' is-me' : '') + '"><span class="vx-hero-av-core" style="background:' + avGrad + '">' + escT(init) + (u.avatar ? '<img src="' + escA(u.avatar) + '" alt="">' : '') + '</span></span>';
      if (u.online) h += '        <span class="vx-online-dot" aria-label="آنلاین"></span>';
      h += '      </button>';
      h += '    </div>';
      h += '    <h1 class="vx-hero-name">' + escT(display) + '</h1>';
      if (badges) h += '    <div class="vx-hero-badges">' + badges + '</div>';
      h += '    <div class="vx-hero-status ' + statusCls + '">' + statusHtml + '</div>';
      h += '  </div>';
      h += '</section>';

      // quick actions (4-5)
      h += '<section class="vx-quick" data-stagger="1">';
      var actions = [];
      if (isSelf) {
        actions.push({ act:'msg', icon:'message-circle', label:'پیام‌ها' });
        actions.push({ act:'call', icon:'phone', label:'تماس' });
        actions.push({ act:'mute', icon: isMuted ? 'bell' : 'bell-off', label: isMuted ? 'صدا دار' : 'بی‌صدا' });
      } else {
        actions.push({ act:'msg', icon:'message-circle', label:'پیام' });
        actions.push({ act:'call', icon:'phone', label:'تماس' });
        actions.push({ act:'mute', icon: isMuted ? 'bell' : 'bell-off', label: isMuted ? 'صدا دار' : 'بیصدا' });
        actions.push({ act: 'more', icon: 'more-horizontal', label: 'بیشتر' });
      }
      actions.forEach(function(a){
        h += '<button type="button" class="vx-action-card" data-act="' + escA(a.act) + '"><span class="vx-action-ic">' + I(a.icon) + '</span><span class="vx-action-label">' + escT(a.label) + '</span></button>';
      });
      h += '</section>';

      // info card (copyable rows)
      var infoRows = '';
      if (u.phone && isSelf) {
        infoRows += infoRowHTML('phone', 'شماره موبایل', String(u.phone), 'ltr', true);
      }
      if (uname) {
        infoRows += infoRowHTML('at-sign', 'نام کاربری', '@' + uname, 'ltr', true);
      }
       /* Show only the public path: the dev origin (localhost:3100) is not
          part of the user's identity. */
       infoRows += infoRowHTML('link', 'لینک پروفایل', '/user/' + encodeURIComponent(username), 'ltr', true);
      if (u.bio) {
        infoRows += infoRowHTML('info', 'درباره', String(u.bio), '', true, 'vx-info-row-multiline');
      }
      if (u.birthday) infoRows += infoRowHTML('cake', 'تاریخ تولد', String(u.birthday), 'ltr', false);
      if (cd.note) infoRows += infoRowHTML('info', 'یادداشت', String(cd.note), '', false, 'vx-info-row-multiline');
      if (cd.privateNote) infoRows += infoRowHTML('lock', 'یادداشت خصوصی', String(cd.privateNote), '', false, 'vx-info-row-multiline');
       var notifRow = '';
       if (!isSelf) {
         // notifications toggle row
         notifRow = '<div class="vx-info-row vx-info-row-toggle" data-stagger="1">'
           + '<div class="vx-info-ic">' + I('bell') + '</div>'
           + '<div class="vx-info-main"><div class="vx-info-label">اعلانها</div><div class="vx-info-value">' + (isMuted ? 'بیصدا' : 'فعال') + '</div></div>'
           + '<label class="vx-toggle"><input type="checkbox"' + (isMuted ? '' : ' checked') + ' data-toggle="mute"><span class="vx-toggle-ui"></span></label>'
           + '</div>';
      }

      if (infoRows) {
        h += '<section class="vx-card vx-info-card" data-stagger="1">' + infoRows + '</section>';
      }
       if (notifRow) h += '<section class="vx-card vx-info-card" data-stagger="1">' + notifRow + '</section>';

      // tabs (sticky)
      var tabs = [];
      if (isSelf) tabs.push({id:'contacts', label:'مخاطبین', count:counts.contacts});
      tabs.push({id:'media', label:'رسانه', count:counts.media});
      tabs.push({id:'files', label:'فایل‌ها', count:counts.files});
      tabs.push({id:'links', label:'پیوندها', count:counts.links});
      tabs.push({id:'music', label:'موسیقی', count:counts.music});
      tabs.push({id:'voice', label:'صدا', count:counts.voice});
      tabs.push({id:'gif', label:'GIF', count:counts.gif});
      if (!isSelf) tabs.push({id:'groups', label:'گروه‌های مشترک', count:counts.groups});

      h += '<div class="vx-tabs-sticky" data-stagger="1">';
      h += '  <div class="vx-tabs" role="tablist">';
      tabs.forEach(function(t, i){
        h += '<button type="button" class="vx-tab' + (i===0?' active':'') + '" data-tab="' + escA(t.id) + '" role="tab" aria-selected="' + (i===0?'true':'false') + '">' + escT(t.label) + (t.count != null ? ' <span class="vx-tab-count" data-count="' + escA(String(t.count)) + '">' + escT(String(t.count)) + '</span>' : '') + '</button>';
      });
      h += '    <span class="vx-tab-underline" aria-hidden="true"></span>';
      h += '  </div>';
      h += '</div>';
      h += '<div id="vx-tab-body" class="vx-tab-body" data-stagger="1">' + skeletonRows(5) + '</div>';

      // danger zone
      var danger = '';
      if (!isSelf) {
        var hasContact = (cd && cd.isContact === true) || (Array.isArray(me.contacts) && me.contacts.includes(username));
        danger += hasContact ? dangerRowHTML('pencil', 'ویرایش کاربر', 'edit-contact', false) : dangerRowHTML('user-plus', 'افزودن به مخاطبین', 'add-contact', false);
        danger += dangerRowHTML('share', 'اشتراک گذاری مخاطب', 'share', false);
        danger += dangerRowHTML('ban', 'مسدود کردن', 'block', true);
        danger += dangerRowHTML('alert-triangle', 'گزارش', 'report', true);
        danger += dangerRowHTML('x', 'پاک کردن تاریخچه', 'clear-history', false);
      }
      if (danger) h += '<section class="vx-card vx-danger-card" data-stagger="1">' + danger + '</section>';

      h += '<div class="vx-info-bottom-space"></div>';
      h += '</div>'; // scroll

      panel.innerHTML = h;
      var firstInfoCardEl = panel.querySelector('.vx-info-card'); if (firstInfoCardEl) firstInfoCardEl.classList.add('vx-glass-card');
      var heroEl = panel.querySelector('.vx-hero');
      if (heroEl) { heroEl.style.setProperty('--vx-hero-rgb', '124, 92, 252'); sampleAvatarColor(u.avatar, heroEl); }
      panel.style.setProperty('--vx-c', '0');
       var scTop = panel.querySelector('.vx-info-scroll'); var heroAvEl = panel.querySelector('.vx-hero-av');
       if (scTop) { scTop.scrollTop = 0; requestAnimationFrame(function(){ scTop.scrollTop = 0; if (heroAvEl) heroAvEl.style.transform = 'none'; }); }
       if (heroAvEl) heroAvEl.style.transform = 'none';
      reloadIcons(panel);

      // Wiring
      wirePanel(panel, scrim, { username: username, isSelf: isSelf, u: u, tabs: tabs, cd: cd, counts: counts, sd: sdSeconds });

    } catch(e) {
      panel.innerHTML = '<div class="vx-info-scroll tg-scroll"><div class="tg-empty">' + I('alert-triangle') + '<span>خطا در بارگذاری</span></div></div>';
      reloadIcons(panel);
    }
  }


  /* Full-screen profile-photo gallery. Reads ONLY real server-stored photos. */
  async function openAvatarViewer(username, isSelf, currentUrl) {
    try {
      var ep = isSelf ? '/api/user/me/avatars' : '/api/user/' + encodeURIComponent(username) + '/avatars';
      var r = await fetch(ep, { headers: { 'Authorization': 'Bearer ' + (getToken()) } });
      var d = await r.json().catch(function(){ return {}; });
      var gallery = Array.isArray(d.avatars) ? d.avatars.filter(Boolean) : [];
      var cur = (d.current || currentUrl || '');
      var view = [];
      if (cur) view.push({ url: cur, gi: -1 });
      gallery.forEach(function(u, i){ if (u !== cur) view.push({ url: u, gi: i }); });
      if (!view.length) { toastMsg('عکس پروفایلی وجود ندارد'); return; }

      var v = document.createElement('div');
      v.className = 'viewer vx-avatar-viewer'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true');
      v.innerHTML = '<img src="' + escA(view[0].url) + '" alt="عکس پروفایل" draggable="false">'
        + '<div class="v-close" role="button" tabindex="0" aria-label="بستن">' + I('x') + '</div>'
        + '<div class="vx-av-count"></div>'
        + '<button type="button" class="vx-av-nav vx-av-prev" aria-label="عکس قبلی">' + I('arrow-right') + '</button>'
        + '<button type="button" class="vx-av-nav vx-av-next" aria-label="عکس بعدی">' + I('arrow-right') + '</button>'
        + (isSelf ? '<div class="vx-av-tools"><button type="button" class="gm-btn primary" data-v="set">انتخاب به عنوان عکس پروفایل</button><button type="button" class="gm-btn" data-v="del">حذف عکس</button></div>' : '');
      document.body.appendChild(v);
      reloadIcons(v);
      if (typeof window.vxOverlayOpen === 'function') window.vxOverlayOpen();

      var i = 0, closed = false;
      var img = v.querySelector('img'), cnt = v.querySelector('.vx-av-count');
      var prev = v.querySelector('.vx-av-prev'), next = v.querySelector('.vx-av-next');
      function paint() {
        img.src = view[i].url;
        cnt.textContent = (i + 1) + ' / ' + view.length;
        prev.hidden = view.length < 2; next.hidden = view.length < 2;
        var tool = v.querySelector('[data-v="set"]');
        if (tool) tool.disabled = view[i].gi < 0;
        var del = v.querySelector('[data-v="del"]');
        if (del) del.disabled = view[i].gi < 0;
        img.style.transform = '';
      }
      function cleanup() { document.removeEventListener('keydown', key); if (typeof window.vxOverlayClose === 'function') window.vxOverlayClose(); }
      function close() { if (closed) return; closed = true; cleanup(); v.remove(); }
      function key(e) { if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') step(1); else if (e.key === 'ArrowRight') step(-1); }
      function step(d) { i = (i + d + view.length) % view.length; paint(); }
      // Gestures: pinch zoom, double-tap zoom, drag-down close, horizontal swipe.
      var scale = 1, tx = 0, ty = 0, startX = 0, startY = 0, baseScale = 1, dragging = false, pinching = false, startDist = 0, moved = false;
      function apply() { img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')'; }
      function dist(a, b) { return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
      v.addEventListener('touchstart', function(e){
        if (e.touches.length === 2) { pinching = true; startDist = dist(e.touches[0], e.touches[1]); baseScale = scale; moved = true; return; }
        startX = e.touches[0].clientX; startY = e.touches[0].clientY; dragging = true; moved = false;
      }, { passive: true });
      v.addEventListener('touchmove', function(e){
        if (pinching && e.touches.length === 2) { scale = Math.max(1, Math.min(4, baseScale * (dist(e.touches[0], e.touches[1]) / startDist))); apply(); return; }
        if (!dragging) return;
        var dx = e.touches[0].clientX - startX, dy = e.touches[0].clientY - startY;
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) moved = true;
        if (scale > 1) { tx += dx; ty += dy; startX = e.touches[0].clientX; startY = e.touches[0].clientY; apply(); }
        else if (dy > 0) { ty = dy; img.style.transform = 'translateY(' + dy + 'px)'; v.style.background = 'rgba(0,0,0,' + (0.9 - Math.min(0.5, dy / 400)) + ')'; }
        else if (Math.abs(dx) > 60 && Math.abs(dy) < 60) { step(dx < 0 ? 1 : -1); dragging = false; }
      }, { passive: true });
      v.addEventListener('touchend', function(){
        pinching = false; dragging = false;
        if (ty > 90 && scale === 1) { close(); return; }
        ty = 0; tx = 0; scale = 1; apply(); v.style.background = '';
      });
      var lastTap = 0;
      v.addEventListener('click', function(e){
        if (moved) { moved = false; return; }
        var now = Date.now();
        if (now - lastTap < 300) { scale = scale === 1 ? 2.4 : 1; tx = 0; ty = 0; apply(); lastTap = 0; return; }
        lastTap = now;
        // single-tap on the backdrop closes; zoom toggling is handled above.
      });

      v._vxClose = close;
      v.querySelector('.v-close').onclick = close;
      prev.onclick = function(e){ e.stopPropagation(); step(-1); };
      next.onclick = function(e){ e.stopPropagation(); step(1); };
      document.addEventListener('keydown', key);
      paint();

      var setBtn = v.querySelector('[data-v="set"]');
      if (setBtn) setBtn.onclick = async function(e){
        e.stopPropagation();
        if (view[i].gi < 0) return;
        setBtn.disabled = true;
        try {
          var sr = await fetch('/api/user/me/avatars/select', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (getToken()) }, body: JSON.stringify({ url: view[i].url }) });
          var sd = await sr.json().catch(function(){ return {}; });
          if (!sr.ok) throw new Error(sd.error || 'خطا');
          toastMsg('عکس پروفایل تنظیم شد'); close(); doClose(); openUserInfo(username);
        } catch(err){ toastMsg(err.message || 'خطا'); setBtn.disabled = false; }
      };
      var delBtn = v.querySelector('[data-v="del"]');
      if (delBtn) delBtn.onclick = async function(e){
        e.stopPropagation();
        if (view[i].gi < 0) return;
        var ok = confirmDialog ? await confirmDialog({ title: 'حذف عکس', text: 'این عکس از گالری حذف شود؟', ok: 'حذف', cancel: 'انصراف', danger: true }) : window.confirm('این عکس حذف شود؟');
        if (!ok) return;
        try {
          var dr = await fetch('/api/user/me/avatars/' + view[i].gi, { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + (getToken()) } });
          var dd = await dr.json().catch(function(){ return {}; });
          if (!dr.ok) throw new Error(dd.error || 'خطا');
          toastMsg('عکس حذف شد'); close(); doClose(); openUserInfo(username);
        } catch(err){ toastMsg(err.message || 'خطا'); }
      };
    } catch(e) { toastMsg('خطا در بارگذاری عکسها'); }
  }

  function infoRowHTML(icon, label, value, dir, copyable, extraClass) {
    var val = String(value == null ? '' : value);
    return '<button type="button" class="vx-info-row' + (extraClass ? ' ' + escA(extraClass) : '') + '" data-copy="' + escA(val) + '" data-copy-label="' + escA(label) + '" data-stagger="1">'
      + '<div class="vx-info-ic">' + I(icon) + '</div>'
      + '<div class="vx-info-main">'
      +   '<div class="vx-info-label">' + escT(label) + '</div>'
      +   '<div class="vx-info-value"' + (dir ? ' dir="' + escA(dir) + '"' : '') + '><bdi' + (dir ? ' dir="' + escA(dir) + '"' : '') + '>' + escT(val) + '</bdi></div>'
      + '</div>'
      + (copyable ? '<span class="vx-info-copy" aria-hidden="true">' + I('copy') + '</span>' : '')
      + '</button>';
  }
  function dangerRowHTML(icon, label, act, danger) {
    return '<button type="button" class="vx-danger-row' + (danger ? ' is-danger' : '') + '" data-act="' + escA(act) + '">'
      + '<span class="vx-danger-ic">' + I(icon) + '</span><span>' + escT(label) + '</span></button>';
  }

  function wirePanel(panel, scrim, ctx) {
    var username = ctx.username, isSelf = ctx.isSelf, u = ctx.u, tabs = ctx.tabs, cd = ctx.cd || {}, counts = ctx.counts || {}, sd = ctx.sd || 0;

    // Close
    scrim.onclick = doClose;
    panel.querySelectorAll('[data-act="close"]').forEach(function(btn){ btn.onclick = doClose; });

    var miniAv = panel.querySelector('.vx-topbar-mini-av');
    if (miniAv) miniAv.addEventListener('click', function(){ openAvatarViewer(username, isSelf, u.avatar); });

    // Scroll effects: collapsing header, avatar scale, parallax
    var scrollEl = panel.querySelector('.tg-scroll');
    var heroAv = panel.querySelector('.vx-hero-av');
    var heroCover = null;
    cleanupScroll();
    scrollHandler = function(){
      var st = scrollEl.scrollTop || 0;
      panel.classList.toggle('is-scrolled', st > 24);
      var maxScroll = Math.max(1, (scrollEl.scrollHeight || 0) - (scrollEl.clientHeight || 0));
      var ct = Math.max(0, Math.min(1, st / maxScroll));
      panel.style.setProperty('--vx-c', ct.toFixed(3));
      // avatar scale 112 -> 40
      var t = ct;
      var scale = 1 - (t * 0.583); // 96px avatar collapses to ~40px
      var ty = t * -10;
      if (heroAv) heroAv.style.transform = 'translateY(' + ty + 'px) scale(' + scale + ')';
      // parallax cover 0.3
      if (heroCover) heroCover.style.transform = 'translateY(' + (st * 0.3) + 'px)';
    };
    if (scrollEl) scrollEl.addEventListener('scroll', scrollHandler, { passive: true });

    // Stagger reveal
    var staggerEls = panel.querySelectorAll('[data-stagger]');
    staggerEls.forEach(function(el, i){ el.style.animationDelay = (30 * i) + 'ms'; el.classList.add('vx-stagger-in'); });

    // Copy rows
    panel.querySelectorAll('[data-copy]').forEach(function(btn){
      btn.addEventListener('click', function(e){
        e.preventDefault();
        copyWithToast(btn.getAttribute('data-copy'), btn.getAttribute('data-copy-label'));
        var flash = document.createElement('span');
        flash.className = 'vx-copy-flash';
        flash.setAttribute('aria-hidden', 'true');
        flash.textContent = 'کپی شد';
        btn.appendChild(flash);
        setTimeout(function(){ flash.remove(); }, 950);
      });
    });

    // General actions — assign (not add) so reopening the reused panel never stacks listeners.
    panel.onclick = async function(e){
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      // ignore if inside copy row (it has data-copy)
      if (btn.hasAttribute('data-copy')) return;
      var act = btn.getAttribute('data-act');
      if (act === 'close') { doClose(); return; }
      if (act === 'msg') {
        if (window.openDM) window.openDM(username);
        else if (window.openRoom) window.openRoom('dm:' + [meName(), username].sort().join('|'));
        doClose(); return;
      }
      if (act === 'call') { if (window.startCall) window.startCall(username, 'audio'); else toastMsg('تماس در دسترس نیست'); return; }
      if (act === 'video') { if (window.startCall) window.startCall(username, 'video'); else toastMsg('تماس تصویری در دسترس نیست'); return; }
      if (act === 'edit-contact') { await openContactEditor(u, cd, username); return; }
      if (act === 'edit') { if (isSelf) { openProfileEditor(u); } else if (window.openProfile) window.openProfile(username); else toastMsg('ویرایش پروفایل'); return; }
      if (act === 'impersonate') { if (window.enterAsUser) window.enterAsUser(username); else toastMsg('ورود به حساب در دسترس نیست'); return; }
      if (act === 'mute') { await openMuteSheet(username); return; }
      if (act === 'share') { await shareUser(username, u); return; }
       if (act === 'qr') { openQRSheet(username, u); return; }
      if (act === 'more') { await handleMore(u, isSelf, username, sd, btn); return; }
      if (act === 'add-contact') { await handleAddContact(username); return; }
      if (act === 'remove-contact') { await handleRemoveContact(username); return; }
      if (act === 'block') { await handleBlock(username); return; }
      if (act === 'report') { await handleReport(username); return; }
      if (act === 'clear-history') { await handleClearHistory(username); return; }
      if (act === 'self-destruct') { await openSelfDestructSheet(username, sd); return; }
      if (act === 'hero-av') { await openAvatarViewer(username, isSelf, u.avatar); return; }
    };

    // Light highlight follows the pointer on cards and rows.
    panel.onpointermove = function(e){
      var t = e.target.closest('.vx-card, .vx-info-row'); if (!t) return;
      var r = t.getBoundingClientRect();
      t.style.setProperty('--vx-px', (((e.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
      t.style.setProperty('--vx-py', (((e.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
    };

    // Notifications row: off opens the real mute sheet, on unmutes immediately.
    var muteToggle = panel.querySelector('[data-toggle="mute"]');
    if (muteToggle) muteToggle.addEventListener('change', async function(){
      if (muteToggle.checked) { try { await applyMute(dmRid(username), null, username); } catch(e){ toastMsg('خطا'); } }
      else { muteToggle.checked = true; await openMuteSheet(username); }
    });
    var notifRow = panel.querySelector('.vx-info-row-toggle');
    if (notifRow) notifRow.addEventListener('click', function(e){ if (!e.target.closest('.vx-toggle')) openMuteSheet(username); });

    // Tabs
    var tabBody = panel.querySelector('#vx-tab-body');
    var tabBar = panel.querySelector('.vx-tabs');
    var underline = panel.querySelector('.vx-tab-underline');
    function moveUnderline(activeTab, animate) {
      if (!activeTab || !underline || !tabBar) return;
      var barRect = tabBar.getBoundingClientRect();
      var r = activeTab.getBoundingClientRect();
      var left = r.left - barRect.left + tabBar.scrollLeft;
      if (!animate) underline.style.transition = 'none';
      underline.style.width = r.width + 'px';
      underline.style.transform = 'translateX(' + left + 'px)';
      if (!animate) { underline.offsetHeight; underline.style.transition = ''; }
    }
    function updateTabFades() {
      if (!tabBar) return;
      var sw = tabBar.scrollWidth, cw = tabBar.clientWidth, sl = tabBar.scrollLeft;
      var max = sw - cw;
      if (max <= 1) {
        tabBar.classList.remove('is-scrollable');

        setTabEdgeFades(tabBar, false, false);
        return;
      }
      var dir = (getComputedStyle(tabBar).direction || document.documentElement.getAttribute('dir') || 'rtl');
      var fromStart, fromEnd;
      if (dir === 'rtl') {
        if (sl < 0) fromStart = Math.abs(sl);
        else fromStart = sl; // 0 or Firefox-like positive from start
        fromEnd = Math.max(0, max - fromStart);
        var fadeRight = fromStart > 1 ? '24px' : '0px'; // physical right = logical start
        var fadeLeft = fromEnd > 1 ? '24px' : '0px';    // physical left = logical end
      } else {
        fromStart = Math.max(0, sl);
        fromEnd = Math.max(0, max - fromStart);
        fadeLeft = fromStart > 1 ? '24px' : '0px';
        fadeRight = fromEnd > 1 ? '24px' : '0px';
      }
      tabBar.classList.toggle('is-scrollable', true);


      setTabEdgeFades(tabBar, fadeLeft !== '0px', fadeRight !== '0px');
    }

    function setTabEdgeFades(tabBar, showLeft, showRight) {
      var sticky = tabBar ? tabBar.parentElement : null;
      if (!sticky || !sticky.classList || !sticky.classList.contains('vx-tabs-sticky')) return;
      var left = sticky.querySelector('.vx-tab-fade-left');
      var right = sticky.querySelector('.vx-tab-fade-right');
      if (!left) {
        left = document.createElement('div'); left.className = 'vx-tab-fade vx-tab-fade-left';
        right = document.createElement('div'); right.className = 'vx-tab-fade vx-tab-fade-right';
        sticky.appendChild(left); sticky.appendChild(right);
      }
      left.classList.toggle('is-visible', !!showLeft);
      right.classList.toggle('is-visible', !!showRight);
    }
    async function loadTab(kind) {
      if (!tabBody) return;
      tabBody.innerHTML = '<div class="vx-media-grid vx-skeleton-grid">' + Array(9).fill('<div class="vx-skel-tile"></div>').join('') + '</div>';
      try {
        if (kind === 'contacts') {
          var cr = await fetch('/api/user/' + encodeURIComponent(username) + '/contacts', { headers: { 'Authorization': 'Bearer ' + (getToken()) } });
          var list = await cr.json().catch(function(){ return []; });
          if (!Array.isArray(list) || !list.length) { tabBody.innerHTML = emptyState('contacts'); return; }
          var html = '<div class="vx-list">';
          list.forEach(function(c){
            var cd = String(c.displayName || c.username || c.name || 'U').trim() || 'U';
            var cg = 'var(--av-grad-' + (nameHash(cd) % 6) + ')';
            html += '<div class="vx-list-row"><div class="vx-list-av" style="background:' + (c.avatar?'transparent':cg) + '">' + (c.avatar?'<img src="'+escA(c.avatar)+'" alt="">':escT(initial(cd))) + '</div><div class="vx-list-main"><div class="vx-list-title">'+escT(c.displayName||c.username||'')+'</div><div class="vx-list-sub">'+(c.online?'آنلاین':'')+'</div></div></div>';
          });
          html += '</div>';
          tabBody.innerHTML = html;
        } else if (kind === 'groups') {
          var gr = await fetch('/api/user/' + encodeURIComponent(username) + '/common-groups', { headers: { 'Authorization': 'Bearer ' + (getToken()) } });
          var gd = await gr.json().catch(function(){ return { groups: [] }; });
          var gl = (gd && Array.isArray(gd.groups)) ? gd.groups : [];
          if (!gl.length) { tabBody.innerHTML = emptyState('groups'); return; }
          var gh = '<div class="vx-list">';
          gl.forEach(function(g){
            var gg = 'var(--av-grad-' + (nameHash(g.name || g.id) % 6) + ')';
            gh += '<div class="vx-list-row"><div class="vx-list-av" style="background:' + (g.avatar ? 'transparent' : gg) + '">' + (g.avatar ? '<img src="' + escA(g.avatar) + '" alt="">' : escT(initial(g.name || 'G'))) + '</div><div class="vx-list-main"><div class="vx-list-title">' + escT(g.name || 'گروه') + '</div><div class="vx-list-sub">' + escT(g.type === 'channel' ? 'کانال' : 'گروه') + '</div></div></div>';
          });
          gh += '</div>';
          tabBody.innerHTML = gh;
        } else {
          var mr = await fetch('/api/user/' + encodeURIComponent(username) + '/media?kind=' + encodeURIComponent(kind), { headers: { 'Authorization': 'Bearer ' + (getToken()) } });
          var items = await mr.json().catch(function(){ return []; });
          if (!Array.isArray(items) || !items.length) { tabBody.innerHTML = emptyState(kind); return; }
          if (kind === 'media' || kind === 'gif') {
            var grid = '<div class="vx-media-grid">';
            items.forEach(function(item){
              var src = item.src || item.url || '';
              grid += '<button type="button" class="vx-media-tile" data-src="' + escA(src) + '"><img src="' + escA(src) + '" loading="lazy" alt="" onload="this.classList.add(&quot;is-loaded&quot;)"></button>';
            });
            grid += '</div>';
            tabBody.innerHTML = grid;
          } else {
            var listHtml = '<div class="vx-list">';
            items.forEach(function(item){
              var title = item.name || item.title || item.text || item.url || 'مورد';
              listHtml += '<div class="vx-list-row"><div class="vx-list-ic">' + I(kind==='files'?'file':kind==='links'?'link':kind==='music'?'music':'mic') + '</div><div class="vx-list-main"><div class="vx-list-title">'+escT(title)+'</div><div class="vx-list-sub">'+escT(item.subtitle||item.date||'')+'</div></div></div>';
            });
            listHtml += '</div>';
            tabBody.innerHTML = listHtml;
          }
        }
      } catch(e) {
        tabBody.innerHTML = emptyState(kind);
      }
      reloadIcons(tabBody);
    }
    function emptyState(kind) {
      return '<div class="vx-empty-state">' + makeEmptySVG(kind) + '<p>' + escT(tabEmptyText(kind)) + '</p></div>';
    }

    var tabBtns = panel.querySelectorAll('.vx-tab');
    tabBtns.forEach(function(t){
      t.addEventListener('click', function(){
        tabBtns.forEach(function(x){ x.classList.remove('active'); x.setAttribute('aria-selected','false'); });
        t.classList.add('active');
        t.setAttribute('aria-selected','true');
        try { t.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch(e){}
        requestAnimationFrame(function(){ moveUnderline(t, true); updateTabFades(); });
        loadTab(t.getAttribute('data-tab'));
      });
    });
    if (tabBar) {
      tabBar.addEventListener('scroll', function(){ moveUnderline(panel.querySelector('.vx-tab.active'), false); updateTabFades(); }, { passive: true });
      window.addEventListener('resize', function(){ moveUnderline(panel.querySelector('.vx-tab.active'), false); updateTabFades(); });
    }
    // Horizontal swipe moves between tabs.
    var tx0 = null, ty0 = null;
    var tBodyEl = panel.querySelector('#vx-tab-body');
    if (tBodyEl) {
      tBodyEl.addEventListener('touchstart', function(e){ if (e.touches.length !== 1) return; tx0 = e.touches[0].clientX; ty0 = e.touches[0].clientY; }, { passive: true });
      tBodyEl.addEventListener('touchend', function(e){
        if (tx0 == null) return;
        var dx = (e.changedTouches[0].clientX - tx0), dy = (e.changedTouches[0].clientY - (ty0 || 0));
        tx0 = null; ty0 = null;
        if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        var dir = getComputedStyle(document.documentElement).direction === 'rtl' ? -1 : 1;
        var step = (dx < 0 ? 1 : -1) * dir;
        var btns = [...panel.querySelectorAll('.vx-tab')];
        var idx = btns.indexOf(panel.querySelector('.vx-tab.active'));
        var next = btns[idx + step];
        if (next) next.click();
      }, { passive: true });
    }

    // Long-press a media tile opens the real full-screen viewer.
    var lpTimer = null;
    if (tBodyEl) {
      tBodyEl.addEventListener('pointerdown', function(e){
        var tile = e.target.closest('.vx-media-tile'); if (!tile) return;
        var src = tile.getAttribute('data-src'); if (!src) return;
        lpTimer = setTimeout(function(){ if (window.openViewer) window.openViewer(src, 'image'); if (navigator.vibrate) try { navigator.vibrate(10); } catch(err){} }, 420);
      });
      ['pointerup','pointerleave','pointercancel'].forEach(function(ev){ tBodyEl.addEventListener(ev, function(){ clearTimeout(lpTimer); lpTimer = null; }); });
      tBodyEl.addEventListener('click', function(e){ var tile = e.target.closest('.vx-media-tile'); if (tile && window.openViewer) window.openViewer(tile.getAttribute('data-src'), 'image'); });
    }

    // init underline and load first tab (after layout: double RAF)
    requestAnimationFrame(function(){
      requestAnimationFrame(function(){
        var a = panel.querySelector('.vx-tab.active');
        if (a) {
          try { a.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' }); } catch(e){}
        }
        moveUnderline(a, false);
        updateTabFades();
        panel.querySelectorAll('.vx-tab-count[data-count]').forEach(function(c){ animateCount(c, c.getAttribute('data-count')); });
        if (a) loadTab(a.getAttribute('data-tab'));
      });
    });
  }

  function meName(){ return (getMe() && getMe().username) || ''; }

  async function shareUser(username, u){
    var url = location.origin + '/user/' + encodeURIComponent(username);
    if (window.shareProfile) { window.shareProfile(username); return; }
    if (navigator.share) { try { await navigator.share({ title: (u && (u.displayName||username)) || username, url: url }); return; } catch(e){} }
    copyWithToast(url, 'لینک');
  }

  function moreItems(u, isSelf, username, sd) {
    var items = [];
    if (!isSelf) items.push({ label: 'ویرایش مخاطب', icon: 'pencil', value: 'edit-contact' });
    items.push({ label: 'QR پروفایل', icon: 'link', value: 'qr' });
    var me = getMe() || {};
    if (!isSelf && me.isAdmin) items.push({ label: 'ورود به حساب', icon: 'log-in', value: 'impersonate' });
    items.push({ sep: true });
    items.push({ label: 'حذف خودکار', icon: 'clock', value: 'auto-delete' });
    items.push({ sep: true });
    items.push({ label: 'اشتراک گذاری مخاطب', icon: 'share', value: 'share' });
    items.push({ label: 'پاک کردن تاریخچه چت', icon: 'x', value: 'clear-history' });
    items.push({ label: 'اضافه کردن به پوشه', icon: 'folder', value: 'add-folder', caret: true, children: true });
    items.push({ label: 'حذف چت', icon: 'trash-2', value: 'delete-chat', danger: true });
    return items;
  }

  async function runMoreAction(v, u, isSelf, username, sd) {
    if (!v) return;
    if (v === 'edit-contact') { var cr = await fetch('/api/user/' + encodeURIComponent(username) + '/contact-details', { headers: { 'Authorization': 'Bearer ' + getToken() } }); var cd0 = await cr.json().catch(function(){ return {}; }); await openContactEditor(u, cd0, username); return; }
    if (v === 'auto-delete') { openUserAutoDeleteSheet(username, sd); return; }
    if (v === 'add-folder') return;
    if (v === 'delete-chat') { await deleteChat(username); return; }
    if (v === 'share') await shareContact(username, u);
    if (v === 'add-contact') await handleAddContact(username);
    if (v === 'remove-contact') await handleRemoveContact(username);
    if (v === 'block') await handleBlock(username);
    if (v === 'report') await handleReport(username);
    if (v === 'clear-history') await handleClearHistory(username);
    if (v === 'self-destruct') await openSelfDestructSheet(username, sd);
    if (v === 'qr') openQRSheet(username, u);
    if (v === 'impersonate') { if (window.enterAsUser) window.enterAsUser(username); else toastMsg('ورود به حساب در دسترس نیست'); }
  }

  function userFolderKey(){ return 'vxFolders:' + ((getMe() && getMe().username) || 'anon'); }
  function readUserFolders(){ try { var raw = localStorage.getItem(userFolderKey()); var a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a : []; } catch(e){ return []; } }
  function toggleUserFolder(rid, folder){ var l = readUserFolders(); var f = l.find(function(x){ return x.id === folder.id; }); if (!f) return; if (!Array.isArray(f.chats)) f.chats = []; var i = f.chats.indexOf(rid); if (i >= 0) f.chats.splice(i, 1); else f.chats.push(rid); try { localStorage.setItem(userFolderKey(), JSON.stringify(l)); } catch(e){} var st = getState(); if (st) st.userFolders = l; if (typeof buildChatList === 'function') { try { buildChatList(); } catch(e){} } toastMsg(i >= 0 ? 'از پوشه حذف شد' : 'به پوشه اضافه شد'); }
  async function deleteChat(username){
    var ok = confirmDialog ? await confirmDialog({ title: 'حذف چت', text: ' این چت فقط برای شما حذف میشود؟', ok: 'حذف چت', cancel: 'انصراف', danger: true }) : window.confirm('چت حذف شود؟');
    if (!ok) return;
    try { var rid = dmRid(username); var r = await fetch('/api/chats/delete', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }, body: JSON.stringify({ roomId: rid }) }); var d = await r.json().catch(function(){ return {}; }); if (!r.ok) throw new Error(d.error || 'خطا'); toastMsg('چت حذف شد'); doClose(); } catch(e){ toastMsg(e.message || 'خطا'); }
  }
  function openUserAutoDeleteSheet(username, sd){
    var sheet = document.createElement('div');
    sheet.className = 'gm-sheet vx-user-sheet gm-sheet-centered vx-form-sheet';
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'حذف خودکار');
    var dayOpts = [ {d:0,l:'خاموش'}, {d:1,l:'پس از ۱ روز'}, {d:7,l:'پس از ۱ هفته'}, {d:30,l:'پس از ۱ ماه'} ];
    var sdOpts = [ {s:0,l:'خاموش'}, {s:86400,l:'پس از ۱ روز'}, {s:604800,l:'پس از ۱ هفته'}, {s:2592000,l:'پس از ۱ ماه'} ];
    var dayRows = dayOpts.map(function(o){
      return '<button type="button" class="gm-row" data-days="' + o.d + '"><div class="gm-row-main"><div class="gm-row-label">' + o.l + '</div></div></button>';
    }).join('');
    var sdRows = sdOpts.map(function(o){
      return '<button type="button" class="gm-row" data-sd="' + o.s + '"><div class="gm-row-main"><div class="gm-row-label">' + o.l + '</div></div>' + (Number(sd) === o.s ? '<span class="gm-badge">فعال</span>' : '') + '</button>';
    }).join('');
    sheet.innerHTML = '<div class="gm-sheet-card vx-form-card">'
      + '<div class="vx-form-toolbar"><button type="button" class="gm-iconbtn" data-act="cancel" aria-label="بازگشت">→</button><div class="gm-topbar-title vx-form-title">حذف خودکار</div></div>'
      + '<div class="vx-form-scroll">'
      + '<div class="vx-form-sec">پیام‌های حساب</div><div class="vx-form-group">' + dayRows + '</div>'
      + '<div class="vx-form-help">برای همهٔ گفتگوهای این حساب اعمال می‌شود.</div>'
      + '<div class="vx-form-sec">تایمر این گفتگو</div><div class="vx-form-group">' + sdRows + '</div>'
      + '<div class="vx-form-help">فقط در گفتگوی شما با این مخاطب اعمال می‌شود.</div>'
      + '</div></div>';
    document.body.appendChild(sheet);
    requestAnimationFrame(function(){ sheet.classList.add('is-open'); });
    function close(){ sheet.classList.remove('is-open'); setTimeout(function(){ sheet.remove(); }, 250); document.removeEventListener('keydown', key); }
    function key(e){ if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    sheet.addEventListener('click', async function(e){
      if (e.target === sheet) { close(); return; }
      if (e.target.closest('[data-act="cancel"]')) { close(); return; }
      var d = e.target.closest('[data-days]');
      if (d) {
        d.disabled = true;
        try {
          var r1 = await fetch('/api/user/auto-delete', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }, body: JSON.stringify({ days: Number(d.dataset.days) }) });
          if (!r1.ok) throw new Error('خطا');
          haptic(8); toastMsg('تنظیم شد'); close();
        } catch(err){ toastMsg(err.message || 'خطا'); d.disabled = false; }
        return;
      }
      var b = e.target.closest('[data-sd]');
      if (!b) return;
      b.disabled = true;
      try {
        var r = await fetch('/api/user/' + encodeURIComponent(username) + '/self-destruct', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }, body: JSON.stringify({ seconds: Number(b.dataset.sd) }) });
        var out = await r.json().catch(function(){ return {}; });
        if (!r.ok) throw new Error(out.error || 'خطا');
        haptic(8); toastMsg(out.seconds ? ('تایمر ' + sdLabel(out.seconds) + ' تنظیم شد') : 'تایمر خاموش شد');
        close();
      } catch(err){ toastMsg(err.message || 'خطا'); b.disabled = false; }
    });
  }
  function openMoreMenu(anchor, u, isSelf, username, sd) {
    if (!window.VXMenu) return;
    var items = moreItems(u, isSelf, username, sd);
    var rid = dmRid(username);
    var out = [];
    var sepPending = false;
    items.forEach(function (it) {
      if (it.sep) { sepPending = true; return; }
      var entry = {
        id: it.value,
        icon: it.icon,
        label: escT(it.label),
        danger: !!it.danger,
        separatorBefore: sepPending && out.length > 0,
        onSelect: function () { runMoreAction(it.value, u, isSelf, username, sd); },
      };
      if (it.children) {
        entry.caret = true;
        entry.onSelect = null;
        entry.onChildren = function (btn) { if (window.VXFolderFlyout) window.VXFolderFlyout.open(btn, rid); };
      }
      out.push(entry);
      sepPending = false;
    });
    /* Anchored to the toolbar button at every width — the phone gets the same
       menu next to the thing that opened it, not a bottom panel. */
    VXMenu.open({
      id: 'user-more',
      anchor: anchor || null,
      ariaLabel: 'بیشتر',
      items: out,
    });
  }

  async function handleMore(u, isSelf, username, sd, anchorBtn) {
    var anchor = anchorBtn || document.querySelector('.vx-info-topbar [data-act="more"]') || document.activeElement;
    openMoreMenu(anchor, u, isSelf, username, sd);
  }

  function syncContactsLocal(list) {
    if (!Array.isArray(list)) return;
    var st = getState();
    if (st && st.me) st.me.contacts = list.slice();
    try {
      var raw = localStorage.getItem('ft_me');
      if (raw) { var m = JSON.parse(raw); m.contacts = list.slice(); localStorage.setItem('ft_me', JSON.stringify(m)); }
    } catch(e){}
    if (typeof window.refreshContacts === 'function') { try { window.refreshContacts(); } catch(e){} }
  }
  async function handleAddContact(username) {
    try {
      var r = await fetch('/api/user/' + encodeURIComponent(username) + '/contact', { method: 'PATCH', headers: { 'Authorization': 'Bearer ' + (getToken()) } });
      var d = await r.json().catch(function(){ return {}; });
      if (!r.ok) throw new Error(d.error || 'خطا');
      syncContactsLocal(d.contacts);
      haptic(8); toastMsg('به مخاطبین افزوده شد');
      doClose(); openUserInfo(username);
    } catch(e){ toastMsg(e.message || 'خطا در افزودن'); }
  }
  async function handleRemoveContact(username) {
    try {
      var r = await fetch('/api/user/' + encodeURIComponent(username) + '/contact', { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + (getToken()) } });
      var d = await r.json().catch(function(){ return {}; });
      if (!r.ok) throw new Error(d.error || 'خطا');
      syncContactsLocal(d.contacts);
      haptic(8); toastMsg('از مخاطبین حذف شد');
      doClose(); openUserInfo(username);
    } catch(e){ toastMsg(e.message || 'خطا در حذف'); }
  }
  async function handleBlock(username) {
    var ok = confirmDialog ? await confirmDialog({ title: 'مسدود کردن', text: 'این کاربر مسدود شود؟', ok: 'مسدود کردن', cancel: 'انصراف', danger: true }) : window.confirm('این کاربر مسدود شود؟');
    if (!ok) return;
    try { await fetch('/api/user/' + encodeURIComponent(username) + '/block', { method: 'POST', headers: { 'Authorization': 'Bearer ' + (getToken()) } }); toastMsg('مسدود شد'); doClose(); }
    catch(e){ toastMsg('خطا در مسدود کردن'); }
  }
  async function handleReport(username) {
    var ok = confirmDialog ? await confirmDialog({ title: 'گزارش', text: 'این کاربر گزارش شود؟', ok: 'گزارش', cancel: 'انصراف', danger: true }) : window.confirm('این کاربر گزارش شود؟');
    if (!ok) return;
    var reason = '';
    if (typeof window.uPrompt === 'function') reason = (await window.uPrompt('دلیل گزارش', '', 'دلیل (اختیاری)')) || '';
    try {
      var r = await fetch('/api/user/' + encodeURIComponent(username) + '/report', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (getToken()) }, body: JSON.stringify({ reason: reason }) });
      var d = await r.json().catch(function(){ return {}; });
      if (!r.ok) throw new Error(d.error || 'خطا');
      haptic(12); toastMsg('گزارش ثبت شد');
    } catch(e){ toastMsg(e.message || 'خطا در گزارش'); }
  }
  async function handleClearHistory(username) {
    var ok = confirmDialog ? await confirmDialog({ title: 'پاک کردن تاریخچه', text: 'تاریخچه این گفتگو فقط برای شما پاک شود؟', ok: 'پاک کردن', cancel: 'انصراف', danger: true }) : window.confirm('تاریخچه پاک شود؟');
    if (!ok) return;
    try {
      var r = await fetch('/api/user/' + encodeURIComponent(username) + '/clear-history', { method: 'POST', headers: { 'Authorization': 'Bearer ' + (getToken()) } });
      var d = await r.json().catch(function(){ return {}; });
      if (!r.ok) throw new Error(d.error || 'خطا');
      var rid = dmRid(username), st0 = getState();
      if (st0 && st0.rooms) delete st0.rooms[rid];
      if (st0 && st0.chatState) delete st0.chatState[rid];
      haptic(12); toastMsg('تاریخچه پاک شد'); doClose();
    } catch(e){ toastMsg(e.message || 'خطا در پاک کردن تاریخچه'); }
  }
  async function shareContact(username, u) {
    var name = (u && u.displayName) || username;
    var phone = (u && u.phone) || '';
    var card = 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:' + name.replace(/[;,\\r\n]/g, ' ') + '\r\nN:;' + username.replace(/[;,\\r\n]/g, ' ') + ';;;\r\n'
      + (phone ? 'TEL;TYPE=CELL:' + phone.replace(/[^0-9+]/g, '') + '\r\n' : '')
      + 'URL:' + location.origin + '/user/' + encodeURIComponent(username) + '\r\nEND:VCARD';
    // Always copy the real contact card; the native share sheet is an optional extra.
    copyWithToast(card, 'کارت مخاطب');
    if (navigator.share) {
      try { await navigator.share({ title: name, text: card, url: location.origin + '/user/' + encodeURIComponent(username) }); } catch(e){}
    }
  }
  // Export
  
  /* Telegram-style mute sheet, backed by the real /api/chats/state endpoint. */
  function dmRid(username) { return 'dm:' + [meName(), username].sort().join('|'); }
  function mutedNow(rid) {
    var f = (getState() && getState().chatState && getState().chatState[rid]) || {};
    if (typeof window.isChatMutedNow === 'function') return window.isChatMutedNow(f);
    if (f.mutedUntil === 'forever') return true;
    if (typeof f.mutedUntil === 'number' && f.mutedUntil > Date.now()) return true;
    return !f.mutedUntil && f.muted === true;
  }
  /* Repaint mute affordances in the already-open panel (no close/reopen). */
  function refreshMuteUI(username) {
    var p = curPanel; if (!p || !document.contains(p)) return;
    var m = mutedNow(dmRid(username));
    var card = p.querySelector('.vx-action-card[data-act="mute"]');
    if (card) {
      card.innerHTML = '<span class="vx-action-ic">' + I(m ? 'bell' : 'bell-off') + '</span><span class="vx-action-label">' + escT(m ? 'صدا دار' : 'بی‌صدا') + '</span>';
      card.setAttribute('aria-pressed', m ? 'true' : 'false');
    }
    var row = p.querySelector('.vx-info-row-toggle');
    if (row) {
      var val = row.querySelector('.vx-info-value');
      if (val) val.innerHTML = '<bdi>' + (m ? 'بی‌صدا' : 'فعال') + '</bdi>';
      var tg = row.querySelector('[data-toggle="mute"]');
      if (tg) tg.checked = !m;
    }
  }
  async function applyMute(rid, until, username) {
    var st = getState();
    if (st && st.chatState) {
      if (!st.chatState[rid]) st.chatState[rid] = {};
      st.chatState[rid].muted = until !== null;
      st.chatState[rid].mutedUntil = until;
    }
    var r = await fetch('/api/chats/state', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (getToken()) }, body: JSON.stringify({ roomId: rid, muted: until !== null, mutedUntil: until }) });
    var d = await r.json().catch(function(){ return {}; });
    if (!r.ok) throw new Error(d.error || 'خطا در ذخیره تنظیم اعلان');
    haptic(8);
    toastMsg(until === null ? 'اعلانفعال شد' : 'گفتگو بیصدا شد');
    if (username) refreshMuteUI(username);
  }
  async function openMuteSheet(username) {
    var rid = dmRid(username);
    return openMuteSheetFor(rid, {
      refresh: function(){ refreshMuteUI(username); }
    });
  }
  /* Shared Telegram mute sheet: works for DMs, groups and channels. */
  async function openMuteSheetFor(rid, opts) {
    opts = opts || {};
    var sheet = document.createElement('div');
    sheet.className = 'gm-sheet vx-user-sheet gm-sheet-centered vx-form-sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'تنظیم اعلان‌ها');
    var muted = mutedNow(rid);
    var choices = [
      { v: '1h', l: 'برای ۱ ساعت' },
      { v: '4h', l: 'برای ۴ ساعت' },
      { v: '8h', l: 'برای ۸ ساعت' },
      { v: '1d', l: 'برای ۱ روز' },
      { v: '3d', l: 'برای ۳ روز' },
      { v: 'forever', l: 'همیشه' }
    ];
    var rows = choices.map(function(o){
      return '<label class="vx-mute-opt"><input type="radio" name="vx-mute-until" value="' + o.v + '"' + (o.v === 'forever' ? ' checked' : '') + '>'
        + '<span class="vx-mute-opt-label">' + o.l + '</span><span class="vx-mute-opt-dot" aria-hidden="true"></span></label>';
    }).join('');
    sheet.innerHTML = '<div class="gm-sheet-card vx-form-card">'
      + '<div class="vx-form-toolbar"><button type="button" class="gm-iconbtn" data-act="cancel" aria-label="بازگشت">→</button><div class="gm-topbar-title vx-form-title">اعلان‌ها</div><button type="button" class="vx-form-save" data-act="apply">ذخیره</button></div>'
      + '<div class="vx-form-scroll">'
      + (muted ? '<button type="button" class="vx-mute-unmute" data-mute="off">' + I('bell') + '<span>روشن کردن اعلان‌ها</span></button>' : '')
      + '<div class="vx-mute-list" role="radiogroup" aria-label="مدت بی‌صدا کردن">' + rows + '</div>'
      + '<div class="vx-form-sec">زمان دلخواه</div><div class="vx-form-group"><div class="vx-form-field"><label class="vx-form-label" for="mu-until">تا این زمان</label><div class="vx-mute-custom-row"><div class="vx-fi-wrap"><input type="datetime-local" id="mu-until" class="vx-fi" aria-label="تا این زمان"></div><button type="button" class="vx-form-inline-save" data-mute="custom">بی‌صدا</button></div><div class="vx-form-help">زمانی در آینده انتخاب کنید؛ اعلان‌ها تا آن لحظه خاموش می‌مانند.</div></div></div>'
      + '</div>';

    document.body.appendChild(sheet);
    requestAnimationFrame(function(){ sheet.classList.add('is-open'); });
    function close(){ sheet.classList.remove('is-open'); setTimeout(function(){ sheet.remove(); }, 200); document.removeEventListener('keydown', key); }
    function key(e){ if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    function untilFor(v) {
      if (v === '1h') return Date.now() + 3600000;
      if (v === '4h') return Date.now() + 4 * 3600000;
      if (v === '8h') return Date.now() + 8 * 3600000;
      if (v === '1d') return Date.now() + 86400000;
      if (v === '3d') return Date.now() + 3 * 86400000;
      if (v === 'off') return null;
      return 'forever';
    }
    async function run(v, btn) {
      if (btn) btn.disabled = true;
      try { await applyMute(rid, untilFor(v), null); close(); if (opts.refresh) opts.refresh(); }
      catch(err){ toastMsg(err.message || 'خطا'); if (btn) btn.disabled = false; }
    }
    sheet.addEventListener('click', async function(e){
      if (e.target === sheet) { close(); return; }
      if (e.target.closest('[data-act="cancel"]')) { close(); return; }
      var apply = e.target.closest('[data-act="apply"]');
      if (apply) {
        var sel = sheet.querySelector('input[name="vx-mute-until"]:checked');
        await run(sel ? sel.value : 'forever', apply);
        return;
      }
      var b = e.target.closest('[data-mute]'); if (!b) return;
      if (b.dataset.mute === 'custom') {
        var dv = sheet.querySelector('#mu-until').value;
        var ts = dv ? new Date(dv).getTime() : NaN;
        if (!Number.isFinite(ts) || ts <= Date.now()) { toastMsg('زمان معتبری انتخاب کنید'); return; }
        if (b.disabled) return;
        b.disabled = true;
        try { await applyMute(rid, ts, null); close(); if (opts.refresh) opts.refresh(); }
        catch(err){ toastMsg(err.message || 'خطا'); b.disabled = false; }
        return;
      }
      await run(b.dataset.mute, b);
    });
  }




  /* Real profile QR — generated locally by VXQR from the real profile URL. */
  function openQRSheet(username, u) {
    var url = location.origin + '/user/' + encodeURIComponent(username);
    var rendered;
    try { rendered = window.VXQR.svg(url, { unit: 4, quiet: 4 }); }
    catch(e){ toastMsg('خطا در ساخت QR'); return; }
    var sheet = document.createElement('div');
    sheet.className = 'gm-sheet vx-user-sheet gm-sheet-centered vx-form-sheet'; sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true');
    sheet.setAttribute('aria-label','QR پروفایل');
    sheet.innerHTML = '<div class="gm-sheet-card vx-form-card">'
      + '<div class="vx-form-toolbar"><button type="button" class="gm-iconbtn" data-act="cancel" aria-label="بازگشت">→</button><div class="gm-topbar-title vx-form-title">QR پروفایل</div><button type="button" class="vx-form-save" data-act="share-qr">اشتراک‌گذاری</button></div>'
      + '<div class="vx-form-scroll">'
      + '<div class="vx-form-sec">' + escT((u && u.displayName) || username) + '</div>'
      + '<div class="vx-qr-box" data-qr>' + rendered.html + '</div>'
      + '<div class="vx-form-group"><div class="vx-form-field"><label class="vx-form-label" for="qr-url">لینک پروفایل</label><div class="vx-fi-wrap"><input class="vx-fi" id="qr-url" readonly dir="ltr" value="' + escA(url) + '"></div></div>'
      + '<div class="vx-form-row" data-act="copy-qr"><div class="vx-form-row-main"><div class="vx-form-row-label">کپی لینک</div></div><span class="vx-form-chevron">←</span></div>'
      + '<div class="vx-form-row" data-act="save-qr"><div class="vx-form-row-main"><div class="vx-form-row-label">ذخیره تصویر</div></div><span class="vx-form-chevron">←</span></div>'
      + '</div></div></div>';

    document.body.appendChild(sheet);
    requestAnimationFrame(function(){ sheet.classList.add('is-open'); });
    function close(){ sheet.classList.remove('is-open'); setTimeout(function(){ sheet.remove(); }, 250); document.removeEventListener('keydown', key); }
    function key(e){ if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    sheet.addEventListener('click', async function(e){
      if (e.target === sheet) { close(); return; }
      var b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'cancel') { close(); return; }
      if (b.dataset.act === 'copy-qr') copyWithToast(url, 'لینک پروفایل');
      if (b.dataset.act === 'save-qr') {
        try { var svgEl = sheet.querySelector('.vx-qr-box svg'); var blob = new Blob([svgEl.outerHTML], { type: 'image/svg+xml' }); var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'vortexgram-qr-' + username + '.svg'; a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); }, 2000); toastMsg('تصویر QR ذخیره شد'); } catch(err){ toastMsg('ذخیره تصویر ممکن نشد'); }
      }
      if (b.dataset.act === 'share-qr') {
        var svgText = sheet.querySelector('.vx-qr-box svg').outerHTML;
        if (navigator.share) { try { await navigator.share({ title: 'QR پروفایل', text: url, url: url }); } catch(err){} }
        else copyWithToast(url, 'لینک پروفایل');
      }
    });
  }

  function sdLabel(sec) {
    sec = Number(sec) || 0;
    return sec === 86400 ? '۱ روز' : sec === 604800 ? '۱ هفته' : sec === 2592000 ? '۱ ماه' : 'خاموش';
  }
  async function openSelfDestructSheet(username, current) {
    var sheet = document.createElement('div');
    sheet.className = 'gm-sheet vx-user-sheet gm-sheet-centered vx-form-sheet'; sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true');
    sheet.setAttribute('aria-label','تایمر خودتخریبی');
    var opts = [ {s:0,l:'خاموش'}, {s:86400,l:'پس از ۱ روز'}, {s:604800,l:'پس از ۱ هفته'}, {s:2592000,l:'پس از ۱ ماه'} ];
    var rows = opts.map(function(o){
      return '<button type="button" class="gm-row" data-sd="' + o.s + '"><div class="gm-row-main"><div class="gm-row-label">' + o.l + '</div></div>' + (Number(current)===o.s ? '<span class="gm-badge">فعال</span>' : '') + '</button>';
    }).join('');
    sheet.innerHTML = '<div class="gm-sheet-card vx-form-card">'
      + '<div class="vx-form-toolbar"><button type="button" class="gm-iconbtn" data-act="cancel" aria-label="بازگشت">→</button><div class="gm-topbar-title vx-form-title">تایمر خودتخریبی</div></div>'
      + '<div class="vx-form-scroll"><div class="vx-form-sec">پیام‌ها به صورت خودکار پاک شوند</div><div class="vx-form-group">' + rows + '</div>'
      + '<div class="vx-form-help">این تایمر فقط روی گفتگوی شما با این مخاطب اعمال می‌شود.</div></div></div>';

    document.body.appendChild(sheet);
    requestAnimationFrame(function(){ sheet.classList.add('is-open'); });
    function close(){ sheet.classList.remove('is-open'); setTimeout(function(){ sheet.remove(); }, 250); document.removeEventListener('keydown', key); }
    function key(e){ if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    sheet.addEventListener('click', async function(e){
      if (e.target === sheet) { close(); return; }
      var c = e.target.closest('[data-act="cancel"]'); if (c) { close(); return; }
      var b = e.target.closest('[data-sd]'); if (!b) return;
      b.disabled = true;
      try {
        var r = await fetch('/api/user/' + encodeURIComponent(username) + '/self-destruct', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (getToken()) }, body: JSON.stringify({ seconds: Number(b.dataset.sd) }) });
        var d = await r.json().catch(function(){ return {}; });
        if (!r.ok) throw new Error(d.error || 'خطا');
        haptic(8); toastMsg(d.seconds ? ('تایمر ' + sdLabel(d.seconds) + ' تنظیم شد') : 'تایمر خاموش شد');
        close(); doClose(); openUserInfo(username);
      } catch(err){ toastMsg(err.message || 'خطا'); b.disabled = false; }
    });
  }

  /* Contact editor — real viewer-scoped server record, no fabricated fields. */
  /* Contact editor lives inside the info panel, like the group/channel editor.
     It reuses the messenger's own field and card styling; no bottom sheet. */
  async function openContactEditor(u, cd, username) {
    var panel = document.querySelector('.tg-panel-new.vx-info-panel') || document.querySelector('.vx-info-panel');
    if (!panel) return;
    var existing = panel.querySelector('.vx-inline-edit'); if (existing) existing.remove();
    var view = document.createElement('div');
    view.className = 'vx-inline-edit vx-form-panel';
    var v = function(x){ return escT(x == null ? '' : x); };
    view.innerHTML =
      '<div class="vx-inline-edit-topbar vx-form-toolbar">' +
        '<button type="button" class="vx-topbar-btn" data-edit="cancel" aria-label="بازگشت">' + I('arrow-right') + '</button>' +
        '<div class="vx-inline-edit-title vx-form-title">ویرایش مخاطب</div>' +
        '<button type="button" class="vx-inline-edit-save vx-form-save" data-edit="save">ذخیره</button>' +
      '</div>' +
      '<div class="vx-inline-edit-body vx-form-scroll">' +
        '<div class="vx-form-sec">اطلاعات مخاطب</div>' +
        '<div class="vx-form-group">' +
          '<div class="vx-form-field"><label class="vx-form-label" for="ct-first">نام</label><div class="vx-fi-wrap"><input id="ct-first" class="vx-fi" maxlength="40" value="' + v(cd.firstName) + '"><span class="vx-form-counter">0/40</span></div></div>' +
          '<div class="vx-form-field"><label class="vx-form-label" for="ct-last">نام خانوادگی</label><div class="vx-fi-wrap"><input id="ct-last" class="vx-fi" maxlength="40" value="' + v(cd.lastName) + '"><span class="vx-form-counter">0/40</span></div></div>' +
        '</div>' +
        '<div class="vx-form-sec">یادداشت‌ها</div>' +
        '<div class="vx-form-group">' +
          '<div class="vx-form-field"><label class="vx-form-label" for="ct-note">یادداشت</label><div class="vx-fi-wrap is-area"><textarea id="ct-note" class="vx-fta" maxlength="280" placeholder="یادداشتی برای این مخاطب…">' + v(cd.note) + '</textarea><span class="vx-form-counter">0/280</span></div><div class="vx-form-help">فقط برای خودتان نمایش داده می‌شود.</div></div>' +
          '<div class="vx-form-field"><label class="vx-form-label" for="ct-private">یادداشت خصوصی</label><div class="vx-fi-wrap is-area"><textarea id="ct-private" class="vx-fta" maxlength="280" placeholder="یادداشت خصوصی…">' + v(cd.privateNote) + '</textarea><span class="vx-form-counter">0/280</span></div><div class="vx-form-help">هرگز با مخاطب به اشتراک گذاشته نمی‌شود.</div></div>' +
        '</div>' +
        (u && u.birthday ? '<div class="vx-form-sec">از سرور</div><div class="vx-form-group"><div class="vx-form-row"><div class="vx-form-row-main"><div class="vx-form-row-label">تاریخ تولد</div></div><span class="vx-form-row-value" dir="ltr">' + v(u.birthday) + '</span></div></div>' : '') +
        '<div class="vx-form-error" id="ct-error" role="alert"></div>' +
      '</div>';
    panel.appendChild(view);
    requestAnimationFrame(function(){ view.classList.add('is-open'); });
    function close(){ view.classList.remove('is-open'); setTimeout(function(){ view.remove(); }, 160); document.removeEventListener('keydown', key); }
    function key(e){ if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    var first = view.querySelector('#ct-first'); if (first) setTimeout(function(){ first.focus(); }, 60);
    view.addEventListener('click', function(e){
      var b = e.target.closest('[data-edit]'); if (!b) return;
      if (b.dataset.edit === 'cancel') { close(); return; }
      b.disabled = true;
      var old = b.textContent; b.textContent = 'در حال ذخیره…';
      var err = view.querySelector('#ct-error'); err.textContent = '';
      var body = {
        firstName: view.querySelector('#ct-first').value,
        lastName: view.querySelector('#ct-last').value,
        note: view.querySelector('#ct-note').value,
        privateNote: view.querySelector('#ct-private').value
      };
      fetch('/api/user/' + encodeURIComponent(username) + '/contact-details', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (getToken()) },
        body: JSON.stringify(body)
      }).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(d){ return { ok: r.ok, d: d }; }); })
        .then(function(res){
          if (!res.ok) throw new Error(res.d.error || 'خطا در ذخیره');
          haptic(8); toastMsg('اطلاعات مخاطب ذخیره شد');
          close(); doClose(); openUserInfo(username);
        })
        .catch(function(e){ err.textContent = e.message || 'خطا'; b.disabled = false; b.textContent = old; });
    });
  }

  /* Telegram-style profile editor — real APIs only. */
  async function openProfileEditor(u) {
    var sheet = document.createElement('div');
    sheet.className = 'gm-sheet vx-user-sheet gm-sheet-centered vx-profile-edit vx-form-sheet';
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'ویرایش پروفایل');
    var name = escT((u && u.displayName) || '');
    var bio = escT((u && u.bio) || '');
    var uname = escA((u && u.username) || '');
    var initial = String((u && (u.displayName || u.username)) || '?').trim().charAt(0) || '?';
    var avHtml = (u && u.avatar)
      ? '<img src="' + escA(u.avatar) + '" alt="">'
      : escT(initial);
    sheet.innerHTML = '<div class="gm-sheet-card vx-form-card">' +
      '<div class="gm-topbar vx-form-toolbar"><button type="button" class="gm-iconbtn" data-act="cancel" aria-label="بازگشت">' + I('arrow-right') + '</button><div class="gm-topbar-title vx-form-title">ویرایش پروفایل</div><button type="button" class="vx-form-save" data-act="save">ذخیره</button></div>' +
      '<div class="vx-form-scroll">' +
      /* تلگرام: عکس پروفایل بالای فرم و با یک ضربه قابل تعویض است (برش/زوم/چرخش). */
      '<div class="gm-hero vx-pf-hero"><button type="button" class="gm-avatar" id="pf-av" aria-label="تغییر عکس پروفایل">' + avHtml + '</button>' +
      '<input id="pf-avatar-file" type="file" accept="image/jpeg,image/png,image/webp" hidden></div>' +
      '<div class="vx-form-sec">اطلاعات پروفایل</div>' +
      '<div class="vx-form-group">' +
      '<div class="vx-form-field"><label class="vx-form-label" for="pf-name">نام نمایشی</label><div class="vx-fi-wrap"><input id="pf-name" class="vx-fi" maxlength="25" value="' + name + '"><span class="vx-form-counter">0/25</span></div><div class="vx-form-help">۲ تا ۲۵ کاراکتر.</div></div>' +
      '<div class="vx-form-field"><label class="vx-form-label" for="pf-uname">نام کاربری</label><div class="vx-fi-wrap"><span class="vx-form-prefix">@</span><input id="pf-uname" class="vx-fi" dir="ltr" maxlength="32" value="' + uname + '"><span class="vx-form-counter">0/32</span></div><div class="vx-form-help">اختیاری؛ فقط حروف انگلیسی، عدد و _.</div></div>' +
      '<div class="vx-form-field"><label class="vx-form-label" for="pf-bio">درباره</label><div class="vx-fi-wrap is-area"><textarea id="pf-bio" class="vx-fta" maxlength="70" placeholder="درباره خودتان…">' + bio + '</textarea><span class="vx-form-counter">0/70</span></div><div class="vx-form-help">تا ۷۰ کاراکتر.</div></div>' +
      '<div class="vx-form-field"><label class="vx-form-label" for="pf-bday">تاریخ تولد</label><div class="vx-fi-wrap"><input id="pf-bday" class="vx-fi" dir="ltr" maxlength="10" value="' + escT((u && u.birthday) || '') + '"><span class="vx-form-counter">0/10</span></div><div class="vx-form-help">YYYY-MM-DD، اختیاری.</div></div>' +
      '</div>' +
      '<div class="vx-form-error" id="pf-error" role="alert"></div>' +
      '</div></div>';
    document.body.appendChild(sheet);
    requestAnimationFrame(function(){ sheet.classList.add('is-open'); });
    function close(){ sheet.classList.remove('is-open'); setTimeout(function(){ sheet.remove(); }, 250); document.removeEventListener('keydown', key); }
    function key(e){ if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);

    /* تعویض عکس پروفایل دقیقاً مثل تلگرام: ضربه روی آواتار → برش/زوم/چرخش → آپلود فوری. */
    var avBtn = sheet.querySelector('#pf-av');
    var avFile = sheet.querySelector('#pf-avatar-file');
    if (avBtn && avFile) {
      avBtn.onclick = function(){ avFile.click(); };
      avFile.onchange = function(){
        var f = avFile.files && avFile.files[0]; avFile.value = '';
        if (!f) return;
        var run = function(blob, nm){
          var fd = new FormData(); fd.append('file', blob, nm || 'avatar.png');
          avBtn.classList.add('is-uploading');
          fetch('/api/profile/avatar', { method: 'POST', headers: { 'Authorization': 'Bearer ' + (getToken()) }, body: fd })
            .then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d || {} }; }); })
            .then(function(res){
              avBtn.classList.remove('is-uploading');
              if (!res.ok) throw new Error(res.d.error || 'خطا در آپلود عکس');
              var url = (res.d.me && res.d.me.avatar) || '';
              if (url) {
                u.avatar = url;
                avBtn.innerHTML = '<img src="' + escA(url) + '" alt="">';
                try { var st = getState(); if (st && st.me) st.me.avatar = url; } catch(e){}
                try { var m = JSON.parse(localStorage.getItem('ft_me') || 'null'); if (m) { m.avatar = url; localStorage.setItem('ft_me', JSON.stringify(m)); } } catch(e){}
                /* پنل زیرِ شیت باز می‌ماند؛ همان‌جا هم عکس تازه دیده شود. */
                try {
                  var core = document.querySelector('.tg-panel-new.vx-info-panel .vx-hero-av-core');
                  if (core) core.innerHTML = '<img src="' + escA(url) + '" alt="">';
                  var mini = document.querySelector('.tg-panel-new.vx-info-panel .vx-topbar-mini-av');
                  if (mini) mini.innerHTML = '<img src="' + escA(url) + '" alt="">';
                } catch(e){}
              }
              toastMsg('عکس پروفایل به‌روز شد');
            })
            .catch(function(e){ avBtn.classList.remove('is-uploading'); toastMsg(e.message || 'خطا در آپلود'); });
        };
        if (typeof window.openAvatarCrop === 'function') window.openAvatarCrop(f, run);
        else run(f);
      };
    }
    sheet.addEventListener('click', function(e){
      if (e.target === sheet) { close(); return; }
      var b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'cancel') { close(); return; }
      b.disabled = true; b.textContent = 'در حال ذخیره…';
      (async function(){
        var err = sheet.querySelector('#pf-error'); err.textContent = '';
        var st = getState();
        var sme = (st && st.me) || {};
        var origUsername = (u && u.username) || sme.username || '';
        var origName = (u && u.displayName) || sme.displayName || '';
        var n = sheet.querySelector('#pf-name').value.trim();
        var un = sheet.querySelector('#pf-uname').value.trim().replace(/^@/, '');
        var ab = sheet.querySelector('#pf-bio').value.trim();
        var bday = sheet.querySelector('#pf-bday').value.trim();
        if (n.length < 2 || n.length > 25) throw new Error('نام نمایشی باید ۲ تا ۲۵ کاراکتر باشد');
        if (ab.length > 70) throw new Error('متن درباره حداکثر ۷۰ کاراکتر است');
        if (un && !/^[a-zA-Z0-9_]{3,32}$/.test(un)) throw new Error('نام کاربری فقط شامل حروف انگلیسی، عدد و _ است');
        if (bday && !/^\d{4}-\d{2}-\d{2}$/.test(bday)) throw new Error('تاریخ تولد باید YYYY-MM-DD باشد');
        var namePending = false;
        /* تغییر نام نمایشی فقط از /api/rename؛ کاربر عادی در صف تأیید ادمین می‌ماند. */
        if (n !== origName) {
          var nr = await fetch('/api/rename', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (getToken()) }, body: JSON.stringify({ displayName: n }) });
          var nd = await nr.json().catch(function(){ return {}; });
          if (!nr.ok) throw new Error(nd.error || 'خطا در ذخیره نام نمایشی');
          if (nd.applied) { if (st && st.me) st.me.displayName = n; }
          else namePending = true;
        }
        if (un && un !== origUsername) {
          var av = await fetch('/api/user/username-available?u=' + encodeURIComponent(un), { headers: { 'Authorization': 'Bearer ' + (getToken()) } });
          var ad = await av.json().catch(function(){ return {}; });
          if (!ad.available) throw new Error('این نام کاربری گرفته شده است');
          var ur = await fetch('/api/profile/username', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (getToken()) }, body: JSON.stringify({ username: un }) });
          var ud = await ur.json().catch(function(){ return {}; });
          if (!ur.ok) throw new Error(ud.error || 'خطا در نام کاربری');
          if (st && st.me) st.me.username = un;
        }
        var r = await fetch('/api/user/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (getToken()) }, body: JSON.stringify({ bio: ab }) });
        var d = await r.json().catch(function(){ return {}; });
        if (!r.ok) throw new Error(d.error || 'خطا در ذخیره');
        var br = await fetch('/api/profile/birthday', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (getToken()) }, body: JSON.stringify({ birthday: bday }) });
        var bd = await br.json().catch(function(){ return {}; });
        if (!br.ok) throw new Error(bd.error || 'خطا در تاریخ تولد');
        if (st && st.me) {
          st.me.bio = ab;
          if (!namePending && n !== origName) st.me.displayName = n;
          if (bday) st.me.birthday = bday;
        }
        if (namePending) toastMsg('اطلاعات ذخیره شد؛ تغییر نام پس از تأیید ادمین اعمال می‌شود');
        else toastMsg('پروفایل ذخیره شد');
        close(); doClose();
        var finalUsername = (un && un !== origUsername) ? un : origUsername;
        if (window.VXUserInfo && window.VXUserInfo.open) window.VXUserInfo.open(finalUsername || meName());
      })().catch(function(e){ err.textContent = e.message || 'خطا'; b.disabled = false; b.textContent = 'ذخیره'; });
    });
  }

  /* Mobile drag-to-dismiss with velocity; scoped to user-panel sheets only. */
  (function(){
    var d = null;
    document.addEventListener('pointerdown', function(e){
      if (window.innerWidth >= 768) return;
      var card = e.target.closest('.vx-user-sheet .gm-sheet-card');
      if (!card || e.target.closest('input, textarea, button, [data-copy]')) return;
      d = { card: card, y0: e.clientY, lastY: e.clientY, lastT: performance.now(), y: 0, vy: 0 };
    });
    document.addEventListener('pointermove', function(e){
      if (!d) return;
      d.y = Math.max(0, e.clientY - d.y0);
      var now = performance.now();
      d.vy = (e.clientY - d.lastY) / Math.max(1, now - d.lastT);
      d.lastY = e.clientY; d.lastT = now;
      d.card.style.transition = 'none';
      d.card.style.transform = 'translateY(' + d.y + 'px) scale(' + (1 - Math.min(.04, d.y / 4000)) + ')';
      d.card.style.opacity = String(Math.max(.35, 1 - d.y / 400));
    });
    document.addEventListener('pointerup', function(){
      if (!d) return;
      var cur = d; d = null;
      cur.card.style.transition = '';
      cur.card.style.transform = '';
      cur.card.style.opacity = '';
      if (cur.y > 110 || cur.vy > .55) {
        var close = cur.card.closest('.vx-user-sheet').querySelector('[data-act="cancel"]');
        if (close) close.click();
        haptic(6);
      }
    });
  })();

  /* Keyboard: Esc closes and Tab stays inside user-panel sheets. */
  (function(){
    document.addEventListener('keydown', function(e){
      var sheet = e.target.closest && e.target.closest('.vx-user-sheet');
      if (!sheet || e.key !== 'Tab') return;
      var f = [...sheet.querySelectorAll('button, input, textarea, [href], [tabindex]:not([tabindex="-1"])')].filter(function(x){ return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  })();

window.VXUserInfo = { open: openUserInfo, close: doClose };
// Shared with group/channel info so every peer gets the same mute sheet.
window.VXInfoMute = { open: openMuteSheetFor, apply: applyMute, mutedNow: mutedNow };

  // Hook openers
  if (typeof window.openProfile === 'function') {
    var origOpenProfile = window.openProfile;
    window.openProfile = function(username){ openUserInfo(username); return; };
  } else {
    window.openProfile = function(username){ openUserInfo(username); };
  }
  if (window.VXGroupSettings && window.VXGroupSettings.openInfo) {
    var origOpenInfo = window.VXGroupSettings.openInfo;
    window.VXGroupSettings.openInfo = function(rid){
      if (typeof rid === 'string' && rid.indexOf('dm:') === 0) {
        var parts = rid.slice(3).split('|');
        var other = parts.find(function(p){ return p !== meName(); });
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
        var other = parts.find(function(p){ return p !== meName(); });
        if (other) { window.VXUserInfo.open(other); return; }
      }
      return origOpenRoomInfo.apply(this, arguments);
    };
  }
})();
