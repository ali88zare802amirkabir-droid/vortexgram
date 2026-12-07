/* public/tg/group-info.js - Unified info panel (Group/Channel) - URIDOX identity */
(function () {
  'use strict';

  function getState() { try { if (typeof state !== 'undefined' && state) return state; } catch(e){} return window.state || null; }
  function getToken() { var st = getState(); return (st && st.token) || (function(){ try { return localStorage.getItem('ft_token') || ''; } catch(e){ return ''; } })(); }
  function getMe() { var st = getState(); return (st && st.me) || null; }


  function V() { return window.VXGroupSettings; }
  function S() { return V() && V()._S ? V()._S : {}; }
  function svc() { return V()._svc; }
  function escT(s) { return V() && V()._escT ? V()._escT(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]; }); }
  function escA(s) { return V() && V()._escA ? V()._escA(s) : escT(s); }
  var VX_ICON_MAP = {
    'bell': 'vxi-bell', 'bell-off': 'vxi-bell-off', 'more-vertical': 'vxi-more-h', 'more-horizontal': 'vxi-more-h', 'ellipsis': 'vxi-more-h',
    'ban': 'vxi-ban', 'flag': 'vxi-report', 'alert-triangle': 'vxi-report',
    'at-sign': 'vxi-at', 'phone': 'vxi-phone', 'info': 'vxi-bio',
    'message-circle': 'vxi-msg', 'video': 'vxi-video', 'pencil': 'vxi-edit', 'edit-3': 'vxi-edit',
    'user-plus': 'vxi-user-plus', 'user-minus': 'vxi-user-minus', 'search': 'vxi-search', 'share': 'vxi-share',
    'link': 'vxi-link', 'x': 'vxi-close', 'arrow-right': 'vxi-back', 'copy': 'vxi-copy'
  };
  function I(n) {
    var id = VX_ICON_MAP[n || ''];
    if (id) return '<svg class="icon vx-ic" aria-hidden="true" focusable="false"><use href="#' + id + '"></use></svg>';
    return V() && V()._I ? V()._I(n) : '<i data-lucide="' + (n || '') + '" class="icon"></i>';
  }
  function faNum(v) { return V() && V()._faNum ? V()._faNum(v) : String(v == null ? '' : v); }
  function skeletonRows(n) { return V() && V()._skeletonRows ? V()._skeletonRows(n) : ''; }

  var VXS = window.VXShared || {};
  var confirmDialog = VXS.confirmDialog;
  var actionSheet = VXS.actionSheet;
  var copyText = VXS.copyText;
  var reloadIcons = VXS.reloadIcons || function(scope){ try { if (window.lucide) lucide.createIcons(scope || document); } catch(e){} };
  var toastMsg = VXS.toastMsg || function(m){ if (typeof toast === 'function') toast(m); };

  function mobile() { return window.innerWidth < 768; }
  function initial(name) { var s = String(name || '').trim(); return (s.charAt(0) || 'U').toUpperCase(); }
  function nameHash(name) { var s = String(name || '').trim() || '?'; var h = 0; for (var i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0; return h; }
  function gradOf(name) { return 'var(--av-grad-' + (nameHash(name) % 6) + ')'; }
  function gradColors(name) {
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
  function cleanupScroll(){ if (scrollHandler && curPanel) { var sc = curPanel.querySelector('.tg-scroll'); if (sc) sc.removeEventListener('scroll', scrollHandler); } scrollHandler = null; }
  function doClose(){
    if (isClosing) return; isClosing = true;
    var epoch = openEpoch;
    cleanupScroll();
    if (curPanel) { curPanel.classList.remove('is-open'); curPanel.style.transform = document.documentElement.getAttribute('dir') === 'rtl' ? 'translateX(-100%)' : 'translateX(100%)'; }
    if (curScrim) curScrim.classList.remove('is-open');
    document.body.classList.remove('tg-open');
    document.removeEventListener('keydown', onEsc);
    setTimeout(function(){
      // Reopening during the slide-out must keep the fresh panel references.
      if (openEpoch === epoch) {
        curPanel=null; curScrim=null;
        if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
        returnFocus = null;
      }
      isClosing=false;
    }, 320);
  }
  function onEsc(e){ if (e.key==='Escape'){ e.preventDefault(); doClose(); } }

  function ensurePanel(){
    var panel = document.querySelector('.tg-panel-new');
    if (!panel) { panel = document.createElement('aside'); panel.className = 'tg-panel-new vx-info-panel'; panel.setAttribute('role','dialog'); panel.setAttribute('aria-modal','true'); document.body.appendChild(panel); }
    else panel.classList.add('vx-info-panel');
    var oldScrim = document.querySelector('.tg-scrim-new'); if (oldScrim) oldScrim.remove();
    var scrim = document.createElement('div'); scrim.className = 'tg-scrim-new'; document.body.appendChild(scrim);
    return { panel: panel, scrim: scrim };
  }

  function copyWithToast(text, label){
    var val = String(text||'').trim(); if(!val) return;
    var done = function(){ toastMsg(label ? ('کپی شد: ' + label) : 'کپی شد'); };
    if (window.vxCopyText) { window.vxCopyText(val).then(function(ok){ if (ok) done(); else toastMsg('کپی نشد'); }); return; }
    if (copyText) { try { Promise.resolve(copyText(val)).then(done).catch(function(){ fallbackCopy(val,done); }); return; } catch(e){} }
    fallbackCopy(val,done);
  }
  function fallbackCopy(text, cb){ try { navigator.clipboard.writeText(text).then(cb).catch(function(){ legacyCopy(text,cb); }); } catch(e){ legacyCopy(text,cb); } }
  function legacyCopy(text, cb){ try { var ta=document.createElement('textarea'); ta.value=text; ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); cb(); } catch(e){} }

  function makeEmptySVG(kind){
    var paths = {
      media: '<circle cx="48" cy="40" r="18" fill="rgba(79,124,255,0.14)" stroke="rgba(79,124,255,0.75)" stroke-width="2"/><rect x="22" y="62" width="52" height="34" rx="8" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.7)" stroke-width="2"/><path d="M22 86l14-12 10 8 10-14 18 18" fill="none" stroke="rgba(201,169,97,0.85)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
      files: '<rect x="30" y="18" width="36" height="52" rx="6" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.72)" stroke-width="2"/><path d="M54 18v14h12" fill="none" stroke="rgba(79,124,255,0.72)" stroke-width="2"/><path d="M38 46h20M38 56h14" stroke="rgba(201,169,97,0.85)" stroke-width="2.8" stroke-linecap="round"/>',
      links: '<path d="M38 50a10 10 0 0 1 0-14l8-8a10 10 0 1 1 14 14l-4 4" fill="none" stroke="rgba(79,124,255,0.75)" stroke-width="2.8" stroke-linecap="round"/><path d="M58 46a10 10 0 0 1 0 14l-8 8a10 10 0 0 1-14-14l4-4" fill="none" stroke="rgba(201,169,97,0.85)" stroke-width="2.8" stroke-linecap="round"/>',
      music: '<circle cx="36" cy="64" r="10" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.75)" stroke-width="2"/><circle cx="62" cy="58" r="10" fill="rgba(201,169,97,0.18)" stroke="rgba(201,169,97,0.85)" stroke-width="2"/><path d="M46 64V30l26-6v34" fill="none" stroke="rgba(79,124,255,0.75)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
      voice: '<rect x="42" y="22" width="12" height="28" rx="6" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.75)" stroke-width="2"/><path d="M30 44a18 18 0 0 0 36 0M48 62v12M38 74h20" fill="none" stroke="rgba(201,169,97,0.85)" stroke-width="2.8" stroke-linecap="round"/>',
      gif: '<rect x="22" y="28" width="52" height="40" rx="8" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.72)" stroke-width="2"/><text x="48" y="54" text-anchor="middle" font-size="16" font-weight="700" fill="rgba(201,169,97,0.9)">GIF</text>',
      members: '<circle cx="38" cy="38" r="12" fill="rgba(79,124,255,0.18)" stroke="rgba(79,124,255,0.75)" stroke-width="2"/><circle cx="60" cy="42" r="9" fill="rgba(201,169,97,0.18)" stroke="rgba(201,169,97,0.82)" stroke-width="2"/><path d="M18 74c2-12 12-18 20-18s18 6 20 18M50 74c1-8 6-13 12-13 5 0 9 3 11 9" fill="none" stroke="rgba(79,124,255,0.72)" stroke-width="2.8" stroke-linecap="round"/>'
    };
    var p = paths[kind] || paths.media;
    return '<svg class="vx-empty-ill" viewBox="0 0 96 96" width="120" height="120" fill="none" aria-hidden="true">' + p + '</svg>';
  }
  function tabEmptyText(kind){
    var map = { media:'هنوز رسانه‌ای به اشتراک گذاشته نشده', files:'هنوز فایلی ارسال نشده', links:'هنوز پیوندی به اشتراک گذاشته نشده', music:'هنوز موسیقی‌ای ارسال نشده', voice:'هنوز پیام صوتی‌ای وجود ندارد', gif:'هنوز گیفی ارسال نشده', members:'هنوز عضوی وجود ندارد' };
    return map[kind] || 'هنوز چیزی به اشتراک گذاشته نشده';
  }

  function infoRowHTML(icon, label, value, dir, copyable){
    var val = String(value == null ? '' : value);
    return '<button type="button" class="vx-info-row" data-copy="' + escA(val) + '" data-copy-label="' + escA(label) + '">'
      + '<div class="vx-info-ic">' + I(icon) + '</div>'
      + '<div class="vx-info-main"><div class="vx-info-label">' + escT(label) + '</div><div class="vx-info-value"' + (dir ? ' dir="' + escA(dir) + '"' : '') + '>' + escT(val) + '</div></div>'
      + (copyable ? '<span class="vx-info-copy" aria-hidden="true">' + I('copy') + '</span>' : '')
      + '</button>';
  }

  async function openGroupInfo(rid) {
    if (!rid) return;
    openEpoch++; isClosing = false;
    var gidFromRid = String(rid).replace(/^group:/,'');
    var g = null;
    if (getState() && getState().groups) g = (getState() && getState().groups).find(function(x){ return 'group:' + x.id === rid || x.id === gidFromRid; });

    if (S()) { S().gid = g ? g.id : gidFromRid; S().rid = rid; S().isChannel = g ? (g.type||'group') === 'channel' : false; }

    returnFocus = document.activeElement;
    var refs = ensurePanel();
    var panel = refs.panel, scrim = refs.scrim;
    curPanel = panel; curScrim = scrim;
    document.addEventListener('keydown', onEsc);
    panel.classList.remove('is-scrolled');
    panel.innerHTML = '<div class="vx-info-scroll tg-scroll"><div class="tg-empty" style="padding:48px 16px">' + skeletonRows(6) + '</div></div>';
    panel.classList.add('is-open'); panel.style.transform = 'none';
    scrim.classList.add('is-open'); document.body.classList.add('tg-open');

    var fallback = null;
    try { if (window.localStorage) fallback = JSON.parse(localStorage.getItem('vx_group_info_' + gidFromRid) || 'null'); } catch(e){ fallback = null; }
    try {
      var d = await svc().getInfo();      try { if (fallback && window.localStorage) localStorage.setItem('vx_group_info_' + gidFromRid, JSON.stringify({ info: d.info, settings: d.settings, isStaff: d.isStaff })); } catch(e){}

      if (S()) { S().info = d.info; S().settings = d.settings || {}; S().isStaff = !!d.isStaff; S().isOwner = d.info && d.info.myRole === 'owner'; S().isChannel = d.info && (d.info.type || 'group') === 'channel'; }
      var info = d.info || {};
      var isCh = (info.type || (g && g.type) || 'group') === 'channel';
      panel.dataset.entityType = isCh ? 'channel' : 'group';
      var settings = d.settings || {};
      var display = String(info.name || (g && g.name) || (isCh ? 'کانال' : 'گروه')).trim();
      var gcols = gradColors(display); var avGrad = gradOf(display); var init = initial(display);
      var count = info.memberCount || (info.members && info.members.length) || 0;
      var subtitle = isCh ? (faNum(count) + ' مشترک') : (faNum(count) + ' عضو');
      var linkVal = info.inviteLink || (info.username ? ('@' + info.username) : '');
      var roomFlags = (typeof chatFlags === 'function' ? chatFlags(rid) : {}) || {};
      var isMutedRoom = !!roomFlags.muted;

      var badges = '';
      if (info.verified) badges += '<span class="vx-badge">' + I('badge-check') + '<span>تأییدشده</span></span>';
      if (info.restricted) badges += '<span class="vx-badge" style="color:var(--danger);background:rgba(255,107,107,0.12);border-color:rgba(255,107,107,0.25)">' + I('alert-triangle') + '<span>محدود</span></span>';

  /* Local canvas tint sampling for the shared live hero. */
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
          for (var i = 0; i < px.length; i += 4) { if (px[i+3] < 40) continue; r += px[i]; g += px[i+1]; b += px[i+2]; n++; }
          if (n) hero.style.setProperty('--vx-hero-rgb', [Math.round(r/n), Math.round(g/n), Math.round(b/n)].join(', '));
        } catch(e){}
      };
      img.src = url;
    } catch(e){}
  }
      var h = '';
      h += '<div class="vx-info-topbar">';
      h += '  <button type="button" class="vx-topbar-btn" data-act="close" aria-label="بازگشت">' + I('arrow-right') + '</button>';
      h += '  <div class="vx-topbar-center"><div class="vx-topbar-mini-av" style="background:' + (info.avatar?'transparent':avGrad) + '">' + (info.avatar ? '<img src="' + escA(info.avatar) + '" alt="">' : escT(init)) + '</div><span class="vx-topbar-title">' + escT(display) + '</span></div>';
      h += '    <div class="vx-topbar-sub">' + escT(subtitle) + '</div>';
      if (S() && S().isStaff) h += '  <button type="button" class="vx-topbar-btn" data-act="edit" aria-label="ویرایش">' + I('pencil') + '</button>';
      if (mobile()) h += '  <button type="button" class="vx-topbar-btn" data-act="more" aria-label="بیشتر">' + I('more-horizontal') + '</button>';
      h += '</div>';

      h += '<div class="vx-info-scroll tg-scroll">';
       h += '<section class="vx-hero" style="--vx-cover-a: rgba(79,124,255,0.62); --vx-cover-b: rgba(' + gcols[0] + ',0.48);">';
       h += '  <div class="vx-hero-aura" aria-hidden="true"></div>';
      h += '  <div class="vx-hero-inner">';
      h += '    <div class="vx-hero-av-wrap"><button type="button" class="vx-hero-av" data-act="hero-av" aria-label="نمایش تصویر"><span class="vx-hero-av-ring"><span class="vx-hero-av-core" style="background:' + (info.avatar?'var(--surface)':avGrad) + '">' + (info.avatar ? '<img src="' + escA(info.avatar) + '" alt="">' : escT(init)) + '</span></span></button></div>';
      h += '    <h1 class="vx-hero-name">' + escT(display) + '</h1>';
      if (badges) h += '    <div class="vx-hero-badges">' + badges + '</div>';
      h += '    <div class="vx-hero-status">' + escT(subtitle) + '</div>';
      h += '  </div>';
      h += '</section>';

      h += '<section class="vx-quick" data-stagger="1">';
      var quickBtn = function(a){ return '<button type="button" class="vx-action-card' + (a.primary?' vx-action-primary':'') + '" data-act="' + a.act + '"><span class="vx-action-ic">' + I(a.icon) + '</span><span class="vx-action-label">' + a.label + '</span></button>'; };
      var subscribed = !!info.isMember || !!info.subscribed || info.myRole;
      /* Telegram caps the profile action row at 4 tiles, "more" included; leave
         and the rest live in the more menu. Same order as Web K: join, mute,
         share, manage — then more. */
      var quickActs = [];
      if (isCh && !subscribed) quickActs.push({act:'subscribe', label:'عضویت', icon:'plus', primary:true});
      quickActs.push({act:'mute', label: isMutedRoom ? 'اعلان روشن' : 'بی‌صدا', icon: isMutedRoom ? 'bell' : 'bell-off'});
      if (isCh && subscribed) quickActs.push({act:'share', label:'اشتراک', icon:'share'});
      if (S() && S().isStaff) quickActs.push({act:'manage', label: isCh ? 'مدیریت کانال' : 'مدیریت گروه', icon:'settings'});
      quickActs.slice(0, 3).forEach(function(a){ h += quickBtn(a); });
      h += quickBtn({act:'more', label:'بیشتر', icon:'more-horizontal'});
      h += '</section>';

      var infoRows = '';
      if (info.description) infoRows += infoRowHTML('info', 'توضیحات', info.description, '', true);
      if (linkVal) infoRows += infoRowHTML('link', isCh ? 'لینک کانال' : 'لینک دعوت', linkVal, 'ltr', true);
      /* channel-info-rows: Telegram-style channel facts, no fake actions */
      if (isCh) {
        var chRow = function(label, value) { return '<div class="vx-info-row"><div class="vx-info-main"><div class="vx-info-label">' + escT(label) + '</div><div class="vx-info-value">' + escT(value) + '</div></div></div>'; };
        infoRows += chRow('مشترکین', faNum(count));
        infoRows += chRow('نوع کانال', info.visibility === 'public' ? 'عمومی' : 'خصوصی');
        if (info.username) infoRows += chRow('لینک', '@' + info.username);
      }
      var notifRow = '<div class="vx-info-row vx-info-row-toggle"><div class="vx-info-ic">' + I('bell') + '</div><div class="vx-info-main"><div class="vx-info-value"><bdi>' + (isMutedRoom ? 'بیصدا' : 'فعال') + '</bdi></div><div class="vx-info-label">اعلانها</div></div><label class="vx-toggle"><input type="checkbox"' + (isMutedRoom ? '' : ' checked') + ' data-toggle="mute"><span class="vx-toggle-ui"></span></label></div>';
if (infoRows) h += '<section class="vx-card vx-info-card" data-stagger="1">' + infoRows + '</section>';
if (notifRow) h += '<section class="vx-card vx-info-card" data-stagger="1">' + notifRow + '</section>';
      /* Telegram-style management entry points — all wired to real components */
      var manage = '';
      var mgRow = function(act, label, icon, badge) { return '<button type="button" class="vx-info-row" data-act="' + act + '"><div class="vx-info-ic">' + I(icon) + '</div><div class="vx-info-main"><div class="vx-info-label">' + label + '</div></div>' + (badge ? '<span class="gm-badge">' + badge + '</span>' : '') + '</button>'; };
       var memberStack = '';
       if (Array.isArray(info.members) && info.members.length) {
         memberStack = '<span class="vx-stack">' + info.members.slice(0, 3).map(function(m){ var n = String(m.displayName || m.username || 'U'); return '<i style="background:' + gradOf(n) + '">' + escT(initial(n)) + '</i>'; }).join('') + '</span>';
       }
      manage += mgRow('manage-members', 'اعضا', 'user', memberStack + faNum(count));
      if (S() && S().isStaff) {
        manage += mgRow('manage-log', 'اقدامات اخیر', 'clock', '');
      }
      h += '<section class="vx-card vx-info-card" data-stagger="1">' + manage + '</section>';

      var tabs = isCh ? ['media','files','links','music','voice','gif'] : ['members','media','files','links','music','voice','gif'];
      var tabLabels = { members:'اعضا', media:'رسانه', files:'فایل‌ها', links:'پیوندها', music:'موسیقی', voice:'صدا', gif:'GIF' };
      h += '<div class="vx-tabs-sticky" data-stagger="1"><div class="vx-tabs" role="tablist">';
      tabs.forEach(function(t,i){ h += '<button type="button" class="vx-tab' + (i===0?' active':'') + '" data-tab="' + escA(t) + '" role="tab" aria-selected="' + (i===0?'true':'false') + '">' + escT(tabLabels[t] || t) + '</button>'; });
      h += '<span class="vx-tab-underline" aria-hidden="true"></span></div></div>';
      h += '<div id="vx-tab-body" class="vx-tab-body" data-stagger="1">' + skeletonRows(5) + '</div>';

      var danger = '';
      if (S() && S().isOwner) {
        danger += '<button type="button" class="vx-danger-row is-danger" data-act="delete"><span class="vx-danger-ic">' + I('trash-2') + '</span><span>' + (isCh ? 'حذف کانال' : 'حذف گروه') + '</span></button>';
      } else {
        danger += '<button type="button" class="vx-danger-row is-danger" data-act="leave"><span class="vx-danger-ic">' + I('log-out') + '</span><span>' + (isCh ? 'ترک کانال' : 'ترک گروه') + '</span></button>';
      }
      h += '<section class="vx-card vx-danger-card" data-stagger="1">' + danger + '</section>';
      h += '<div class="vx-info-bottom-space"></div></div>';

      panel.innerHTML = h;
      var firstInfoCardEl = panel.querySelector('.vx-info-card'); if (firstInfoCardEl) firstInfoCardEl.classList.add('vx-glass-card');      var heroEl = panel.querySelector('.vx-hero'); if (heroEl) { heroEl.style.setProperty('--vx-hero-rgb', '79, 124, 255'); sampleAvatarColor(info.avatar, heroEl); }
      panel.style.setProperty('--vx-c', '0');
       var scTop = panel.querySelector('.vx-info-scroll'); var heroAvEl = panel.querySelector('.vx-hero-av');
       if (scTop) { scTop.scrollTop = 0; requestAnimationFrame(function(){ scTop.scrollTop = 0; if (heroAvEl) heroAvEl.style.transform = 'none'; }); }
       if (heroAvEl) heroAvEl.style.transform = 'none';
      reloadIcons(panel);
      wirePanel(panel, scrim, { rid: rid, isCh: isCh, info: info, tabs: tabs, gid: gidFromRid, isStaff: S() ? !!S().isStaff : false, isOwner: S() ? !!S().isOwner : false });

    } catch(e) {
      if (fallback && fallback.info) {
        info = fallback.info || {};
        isCh = (info.type || (g && g.type) || 'group') === 'channel';
        panel.dataset.entityType = isCh ? 'channel' : 'group';
        settings = fallback.settings || {};
        display = String(info.name || (g && g.name) || (isCh ? 'کانال' : 'گروه')).trim();
        gcols = gradColors(display); avGrad = gradOf(display); init = initial(display);
        count = info.memberCount || (info.members && info.members.length) || 0;
        subtitle = isCh ? (faNum(count) + ' مشترک') : (faNum(count) + ' عضو');
      } else {
        panel.innerHTML = '<div class="vx-info-scroll tg-scroll"><div class="tg-empty">' + I('alert-triangle') + '<span>اطلاعات بارگذاری نشد. اتصال را بررسی کنید.</span><button type="button" class="vx-retry" data-retry>تلاش مجدد</button></div></div>';
        var retry = panel.querySelector('[data-retry]');
        if (retry) retry.onclick = function(){ document.removeEventListener('keydown', onEsc); openGroupInfo(rid); };
        reloadIcons(panel);
        return;
      }
    }
  }

  function wirePanel(panel, scrim, ctx){
    var rid = ctx.rid, isCh = ctx.isCh, info = ctx.info, tabs = ctx.tabs, gid = ctx.gid;
    scrim.onclick = doClose;
    panel.querySelectorAll('[data-act="close"]').forEach(function(btn){ btn.onclick = doClose; });

    var scrollEl = panel.querySelector('.tg-scroll');
    var heroAv = panel.querySelector('.vx-hero-av');
    var heroCover = null;
    cleanupScroll();
    scrollHandler = function(){
      var st = scrollEl.scrollTop || 0;
      panel.classList.toggle('is-scrolled', st > 24);
      var ct = Math.max(0, Math.min(1, (scrollEl.scrollTop || 0) / 140)); panel.style.setProperty('--vx-c', ct.toFixed(3));
      var t = Math.max(0, Math.min(1, st / 140));
      var scale = 1 - (t * 0.583);
      if (heroAv) heroAv.style.transform = 'translateY(' + (t * -10) + 'px) scale(' + scale + ')';
      if (heroCover) heroCover.style.transform = 'translateY(' + (st * 0.3) + 'px)';
    };
    if (scrollEl) scrollEl.addEventListener('scroll', scrollHandler, { passive: true });

    var staggerEls = panel.querySelectorAll('[data-stagger]');
    staggerEls.forEach(function(el,i){ el.style.animationDelay = (40*i)+'ms'; el.classList.add('vx-stagger-in'); });

    panel.querySelectorAll('[data-copy]').forEach(function(btn){
      btn.addEventListener('click', function(e){ e.preventDefault(); copyWithToast(btn.getAttribute('data-copy'), btn.getAttribute('data-copy-label')); });
    });

    // Notifications row: the switch unmutes instantly, turning it off opens the
    // Telegram duration sheet (same one the DM panel uses).
    var gMuteToggle = panel.querySelector('[data-toggle="mute"]');
    if (gMuteToggle) gMuteToggle.addEventListener('change', async function(){
      if (gMuteToggle.checked) {
        try {
          if (window.VXInfoMute) await window.VXInfoMute.apply('group:' + gid, null, null);
          refreshGroupMuteUI(gid);
        } catch(err){ gMuteToggle.checked = false; }
      } else {
        gMuteToggle.checked = true;
        toggleRoomMute(gid, rid, isCh);
      }
    });
    var gNotifRow = panel.querySelector('.vx-info-row-toggle');
    if (gNotifRow) gNotifRow.addEventListener('click', function(e){ if (!e.target.closest('.vx-toggle')) toggleRoomMute(gid, rid, isCh); });

    panel.onclick = async function(e){
      var btn = e.target.closest('[data-act]'); if (!btn) return;
      if (btn.hasAttribute('data-copy')) return;
      var act = btn.getAttribute('data-act'); e.preventDefault();
      if (act === 'close') { doClose(); return; }
      if (act === 'mute') { await toggleRoomMute(gid, rid, isCh); return; }
      if (act === 'search') { openSearchModal(gid, isCh, info); return; }
       if (act === 'report') { await reportGroup(gid, isCh); return; }
       if (act === 'clear-history') { await clearGroupHistory(gid, isCh); return; }
       if (act === 'add-folder') { openFolderMenu(btn, rid); return; }
       if (act === 'add-member') { openMembersModal(gid, isCh, info, true); return; }
       if (act === 'members-modal') { openMembersModal(gid, isCh, info, false); return; }
       if (act === 'auto-delete') { openAutoDeleteSheet(); return; }
       if (act === 'manage') { doClose(); if (V() && V().open) V().open(rid, isCh ? 'channel' : 'group'); return; }
      if (act === 'msg') { if (window.openRoom) window.openRoom(rid); doClose(); return; }
      if (act === 'share') { var link = info.inviteLink || (info.username ? (location.origin + '/@' + info.username) : ''); if (navigator.share) { try { await navigator.share({ title: info.name, url: link || location.href }); } catch(err){} } else copyWithToast(link || location.href, 'لینک'); return; }
      if (act === 'subscribe') { await handleSubscribe(gid, isCh); return; }
      if (act === 'more') { await handleMore(rid, isCh, info, btn); return; }
      if (act === 'edit') { if (window.VXComponents && window.VXComponents.GroupManagementPanel) { doClose(); window.VXComponents.GroupManagementPanel.open(rid, isCh ? 'channel' : 'group'); } else toastMsg('مدیریت گروه در دسترس نیست'); return; }
       if (act === 'manage-members') { openMembersModal(gid, isCh, info, false); return; }
      if (act === 'manage-media') { var tb = panel.querySelector('.vx-tabs-sticky'); if (tb) tb.scrollIntoView({behavior:'smooth',block:'start'}); return; }
      if (act === 'manage-invites') { if (window.VXComponents && window.VXComponents.InviteLinkManager) window.VXComponents.InviteLinkManager.open(gid); return; }
      if (act === 'manage-log') { if (window.VXComponents && window.VXComponents.AdminLog) window.VXComponents.AdminLog.open(gid); return; }
      if (act === 'manage-admins' || act === 'manage-permissions') { if (window.VXComponents && window.VXComponents.GroupManagementPanel) { doClose(); window.VXComponents.GroupManagementPanel.open(rid, isCh ? 'channel' : 'group', act === 'manage-permissions' ? 'permissions' : 'admins'); } return; }
      if (act === 'hero-av') { if (info.avatar && window.openViewer) window.openViewer(info.avatar, 'image'); return; }
      if (act === 'leave') { await handleLeave(gid, isCh); return; }
      if (act === 'delete') { await handleDelete(gid, isCh); return; }
      if (act === 'member') { var uname = btn.dataset.username; if (uname && typeof openProfile === 'function') { doClose(); openProfile(uname); } return; }
      if (act === 'media') { var src = btn.dataset.src; if (src && window.openViewer) window.openViewer(src, 'image'); return; }
       if (act === 'invite') { btn.disabled = true; var il = await ensureInviteLink(gid); btn.disabled = false; if (il) { if (navigator.share) { try { await navigator.share({ title: info.name || '', url: il }); return; } catch(err){} } copyWithToast(il, 'لینک دعوت'); } else toastMsg('لینک دعوت در دسترس نیست'); return; }
    };

    var tabBody = panel.querySelector('#vx-tab-body');
    var tabBar = panel.querySelector('.vx-tabs');
    var underline = panel.querySelector('.vx-tab-underline');
    function moveUnderline(activeTab, animate){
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
        tabBar.style.webkitMaskImage = 'none';
        tabBar.style.maskImage = 'none';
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
      var mask = 'linear-gradient(90deg, transparent 0, #000 ' + fadeLeft + ', #000 calc(100% - ' + fadeRight + '), transparent 100%)';
      tabBar.style.webkitMaskImage = mask;
      tabBar.style.maskImage = mask;
      // physical edges: left fades when more content hidden on left, right when more content hidden on right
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
    function emptyState(kind){ return '<div class="vx-empty-state">' + makeEmptySVG(kind) + '<p>' + escT(tabEmptyText(kind)) + '</p></div>'; }
    async function loadTab(kind){
      if (!tabBody) return;
      tabBody.innerHTML = (kind==='media'||kind==='gif') ? '<div class="vx-media-grid vx-skeleton-grid">' + Array(9).fill('<div class="vx-skel-tile"></div>').join('') + '</div>' : skeletonRows(5);
      try {
        if (kind === 'members') {
          var d = await svc().listMembers();
          var members = (d && d.members) || [];
          var inviteLink = (ctx && ctx.info && (ctx.info.inviteLink || (ctx.info.username ? (location.origin + '/@' + ctx.info.username) : ''))) || '';
          var canInvite = !!(ctx && (ctx.isStaff || ctx.isOwner || (window.state && state.me && state.me.isAdmin)));
          var inviteCta = '<div class="vx-members-cta">' +
            '<div class="vx-members-cta-txt">برای افزودن عضو، لینک دعوت را ارسال کنید</div>' +
            (inviteLink ? '<button type="button" class="btn sm primary vx-members-invite" data-act="invite" data-link="' + escA(inviteLink) + '">دعوت</button>' : '<button type="button" class="btn sm primary vx-members-invite" data-act="add-members">افزودن عضو</button>') +
            '</div>';
          if (!members.length) {
            tabBody.innerHTML = '<div class="vx-members-empty">' + emptyState('members') + (canInvite ? inviteCta : '') + '</div>';
            reloadIcons(tabBody);
            return;
          }
          var sorted = members.slice().sort(function(a,b){ var rank=function(m){return m.role==='owner'?0:m.role==='admin'?1:2;}; return rank(a)-rank(b) || String(a.displayName||a.username||'').localeCompare(String(b.displayName||b.username||''),'fa'); });
          var html = '<div class="vx-list vx-members-list">';
          sorted.forEach(function(m){
            var md = String(m.displayName||m.username||m.name||'U').trim()||'U';
            var mg = 'var(--av-grad-' + (nameHash(md)%6) + ')';
            var role = m.role==='owner'?'مالک':m.role==='admin'?'مدیر':'';
            var lastSeen = String(m.lastSeen || m.last_seen || m.lastActive || m.lastLogin || '').trim();
            var sub = m.online ? 'آنلاین' : ('آخرین بازدید: ' + (lastSeen || 'اخیراً'));
            html += '<button type="button" class="vx-list-row vx-member-row" data-act="member" data-username="' + escA(m.username) + '">';
            html += '<div class="vx-list-av vx-member-av" style="background:' + (m.avatar?'transparent':mg) + '">' + (m.avatar?'<img src="'+escA(m.avatar)+'" alt="">':escT(initial(md))) + '</div>';
            html += '<div class="vx-list-main"><div class="vx-list-title">'+escT(m.displayName||m.username||'')+'</div><div class="vx-list-sub'+(m.online?' is-online':'')+'">'+escT(sub)+'</div></div>';
            if (role) html += '<span class="vx-badge vx-role-badge' + (m.role==='owner' ? ' vx-role-owner' : '') + '" data-role="' + escA(m.role||'') + '">' + escT(role) + '</span>';
            html += '</button>';
          });
          html += '</div>';
          if (canInvite || members.length <= 3) html += inviteCta;
          tabBody.innerHTML = html;
        } else {
          var md2 = await svc().listMedia(kind);
          var items = (md2 && md2.items) || [];
          if (!items.length) { tabBody.innerHTML = emptyState(kind); return; }
          if (kind === 'media' || kind === 'gif') {
            var grid = '<div class="vx-media-grid">';
            items.forEach(function(item){ var src=item.src||item.url||''; grid += '<button type="button" class="vx-media-tile" data-act="media" data-src="' + escA(src) + '"><img src="' + escA(src) + '" loading="lazy" alt=""></button>'; });
            grid += '</div>'; tabBody.innerHTML = grid;
          } else {
            var listHtml = '<div class="vx-list">';
            items.forEach(function(item){ var title=item.name||item.title||item.text||item.url||'مورد'; listHtml += '<div class="vx-list-row"><div class="vx-list-ic">' + I(kind==='files'?'file':kind==='links'?'link':kind==='music'?'music':'mic') + '</div><div class="vx-list-main"><div class="vx-list-title">'+escT(title)+'</div><div class="vx-list-sub">'+escT(item.subtitle||item.date||'')+'</div></div></div>'; });
            listHtml += '</div>'; tabBody.innerHTML = listHtml;
          }
        }
      } catch(err){ tabBody.innerHTML = emptyState(kind); }
      reloadIcons(tabBody);
    }

    var tabBtns = panel.querySelectorAll('.vx-tab');
    tabBtns.forEach(function(t){
      t.addEventListener('click', function(){
        tabBtns.forEach(function(x){ x.classList.remove('active'); x.setAttribute('aria-selected','false'); });
        t.classList.add('active'); t.setAttribute('aria-selected','true');
        try { t.scrollIntoView({ behavior:'smooth', inline:'center', block:'nearest' }); } catch(err){}
        requestAnimationFrame(function(){ moveUnderline(t, true); updateTabFades(); });
        loadTab(t.getAttribute('data-tab'));
      });
    });
    if (tabBar) {
      tabBar.addEventListener('scroll', function(){ moveUnderline(panel.querySelector('.vx-tab.active'), false); updateTabFades(); }, { passive: true });
      window.addEventListener('resize', function(){ moveUnderline(panel.querySelector('.vx-tab.active'), false); updateTabFades(); });
    }
    requestAnimationFrame(function(){
      requestAnimationFrame(function(){
        var a = panel.querySelector('.vx-tab.active');
        if (a) { try { a.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' }); } catch(err){} }
        moveUnderline(a, false);
        updateTabFades();
        if (a) loadTab(a.getAttribute('data-tab'));
      });
    });
  }

  async function handleSubscribe(gid, isCh){
    try { var r = await fetch('/api/groups/' + encodeURIComponent(gid) + '/join', { method:'POST', headers: { 'Authorization': 'Bearer ' + (getToken()) } }); if (r.ok) toastMsg(isCh ? 'عضو کانال شدید' : 'به گروه پیوستید'); else { var d = await r.json().catch(function(){return{};}); toastMsg(d.error || 'خطا'); } }
    catch(e){ toastMsg('خطا در عضویت'); }
  }
  async function handleLeave(gid, isCh){
    var ok = confirmDialog ? await confirmDialog({ title: isCh?'ترک کانال':'ترک گروه', text: isCh?'از این کانال خارج می‌شوید؟':'از این گروه خارج می‌شوید؟', ok:'ترک کردن', cancel:'انصراف', danger:true }) : window.confirm('خارج می‌شوید؟');
    if (!ok) return;
    try { var r=await fetch('/api/groups/'+encodeURIComponent(gid)+'/leave',{method:'POST',headers:{'Authorization':'Bearer '+(window.state&&window.state.token||'')}}); if(r.ok){ toastMsg(isCh?'کانال ترک شد':'گروه ترک شد'); doClose(); } else { var d=await r.json().catch(function(){return{};}); toastMsg(d.error||'خطا'); } }
    catch(e){ toastMsg('خطا'); }
  }
  async function handleDelete(gid, isCh){
    var ok = confirmDialog ? await confirmDialog({ title: isCh?'حذف کانال':'حذف گروه', text:'این عمل قابل بازگشت نیست.', ok:'حذف', cancel:'انصراف', danger:true }) : window.confirm('حذف شود؟');
    if (!ok) return;
    try { var r=await fetch('/api/groups/'+encodeURIComponent(gid)+'/delete',{method:'POST',headers:{'Authorization':'Bearer '+(window.state&&window.state.token||'')}}); if(r.ok){ toastMsg('حذف شد'); doClose(); } else { var d=await r.json().catch(function(){return{};}); toastMsg(d.error||'خطا'); } }
    catch(e){ toastMsg('خطا'); }
  }  /* ---------- centered dialogs and compact anchored menus ---------- */
  function centeredModal(title, body, opts) {
    opts = opts || {};
    var scrim = document.createElement('div');
    scrim.className = 'tg-dialog-scrim';
    scrim.innerHTML = '<div class="tg-dialog' + (opts.wide ? ' is-wide' : '') + '" role="dialog" aria-modal="true">'
      + '<div class="tg-dialog-body"><div class="tg-dialog-title">' + escT(title) + '</div>' + body + '</div>'
      + '<div class="tg-dialog-actions">' + (opts.actions || '<button type="button" class="tg-btn" data-x="1">بستن</button>') + '</div></div>';
    document.body.appendChild(scrim);
    requestAnimationFrame(function(){ scrim.classList.add('is-open'); });
    function close(){ scrim.classList.remove('is-open'); setTimeout(function(){ scrim.remove(); }, 180); document.removeEventListener('keydown', key); }
    function key(e){ if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    scrim.onclick = function(e){ if (e.target === scrim) close(); };
    scrim.querySelectorAll('[data-x]').forEach(function(b){ b.onclick = close; });
    if (opts.onMount) opts.onMount(scrim, close);
    return { el: scrim, close: close };
  }

  function anchoredMenu(anchorEl, items) {
    document.querySelectorAll('.vx-more-menu').forEach(function(m){ m.remove(); });
    var menu = document.createElement('div');
    menu.className = 'vx-more-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'بیشتر');
    menu.innerHTML = items.map(function(it, i){
      if (it.sep) return '<div class="vx-more-sep" role="separator"></div>';
      var kids = it.children ? '<div class="vx-more-children">' + it.children.map(function(c, j){ return '<button type="button" class="vx-more-child" data-parent="' + i + '" data-ci="' + j + '"' + (c.disabled ? ' disabled' : '') + '>' + escT(c.label) + '</button>'; }).join('') + '</div>' : '';
      return '<div class="vx-more-group">' +
        '<button type="button" role="menuitem" class="vx-more-item' + (it.danger ? ' is-danger' : '') + '" data-mi="' + i + '">' + (it.icon ? I(it.icon) : '<span class="vx-more-spacer"></span>') + '<span>' + escT(it.label) + '</span>' + (it.caret ? '<span class="vx-more-caret" aria-hidden="true">⌄</span>' : '') + '</button>' + kids + '</div>';
    }).join('');
    document.body.appendChild(menu);
    requestAnimationFrame(function(){ menu.classList.add('is-open'); });
    var r = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : { left: 8, right: 8, top: 56, bottom: 56 };
    var w = menu.offsetWidth || 260;
    var left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
    // Always downward; the menu scrolls when the viewport runs out of room.
    var top = Math.min(window.innerHeight - 60, r.bottom + 10);
    menu.style.maxHeight = Math.max(168, window.innerHeight - top - 10) + 'px';
    menu.style.overflowY = 'auto';
    menu.style.left = left + 'px'; menu.style.top = top + 'px';
    function close(){ menu.classList.remove('is-open'); setTimeout(function(){ menu.remove(); }, 140); document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', key); }
    function outside(e){ if (!menu.contains(e.target) && !(anchorEl && anchorEl.contains(e.target))) close(); }
    function key(e){ if (e.key === 'Escape') close(); }
    setTimeout(function(){ document.addEventListener('pointerdown', outside, true); }, 0);
    document.addEventListener('keydown', key);
    menu.addEventListener('click', function(e){
      var child = e.target.closest('[data-ci]');
      if (child) { var p = items[+child.dataset.parent]; var c = p && p.children && p.children[+child.dataset.ci]; close(); if (c && c.run) c.run(child); return; }
      var b = e.target.closest('[data-mi]'); if (!b) return;
      var it = items[+b.dataset.mi];
      if (it.children) { var g = b.parentElement; var open = g.classList.toggle('is-expanded'); b.setAttribute('aria-expanded', open ? 'true' : 'false'); return; }
      close();
      if (it.run) it.run(b);
    });
    menu.addEventListener('pointerover', function(e){
      var b = e.target.closest('[data-mi]'); if (!b) return;
      var it = items[+b.dataset.mi];
      if (it.children) b.parentElement.classList.add('is-expanded');
      if (it.hover) it.hover(b);
    }, true);
    return menu;
  }

  async function ensureInviteLink(gid){
    try {
      var r = await fetch('/api/groups/' + encodeURIComponent(gid) + '/invite', { headers: { 'Authorization': 'Bearer ' + getToken() } });
      var d = await r.json().catch(function(){ return {}; });
      if (!r.ok) return '';
      var link = d.link || '';
      return link && link.charAt(0) === '/' ? location.origin + link : link;
    } catch(e){ return ''; }
  }

  /* Repaint mute state in an already-open panel (Telegram updates in place). */
  function refreshGroupMuteUI(gid){
    var p = document.querySelector('.tg-panel-new.is-open'); if (!p) return;
    var m = false;
    try { m = window.VXInfoMute && window.VXInfoMute.mutedNow ? window.VXInfoMute.mutedNow('group:' + gid) : false; } catch(e){}
    var card = p.querySelector('.vx-action-card[data-act="mute"]');
    if (card) {
      card.innerHTML = '<span class="vx-action-ic">' + I(m ? 'bell' : 'bell-off') + '</span><span class="vx-action-label">' + (m ? 'اعلان روشن' : 'بی‌صدا') + '</span>';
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
  async function toggleRoomMute(gid, rid, isCh){
    if (window.VXInfoMute && window.VXInfoMute.open) {
      window.VXInfoMute.open('group:' + gid, { refresh: function(){ refreshGroupMuteUI(gid); } });
      return;
    }
    try {
      var ridKey = 'group:' + gid;
      var st = getState(); var cur = (st && st.chatState && st.chatState[ridKey]) || {};
      var next = !(cur.muted === true || cur.mutedUntil === 'forever');
      if (st && st.chatState) { st.chatState[ridKey] = Object.assign({}, cur, { muted: next, mutedUntil: next ? 'forever' : null }); }
      var r = await fetch('/api/chats/state', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }, body: JSON.stringify({ roomId: ridKey, muted: next }) });
      var d = await r.json().catch(function(){ return {}; });
      if (!r.ok) throw new Error(d.error || 'خطا');
      toastMsg(next ? 'اعلانها بیصدا شد' : 'اعلانها فعال شد');
      refreshGroupMuteUI(gid);
    } catch(e){ toastMsg(e.message || 'خطا'); }
  }

  async function reportGroup(gid, isCh){
    var reason = '';
    if (typeof window.uPrompt === 'function') reason = (await window.uPrompt('گزارش ' + (isCh ? 'کانال' : 'گروه'), '', 'دلیل (اختیاری)')) || '';
    try {
      var r = await fetch('/api/groups/' + encodeURIComponent(gid) + '/report', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }, body: JSON.stringify({ reason: reason }) });
      var d = await r.json().catch(function(){ return {}; });
      if (!r.ok) throw new Error(d.error || 'خطا');
      toastMsg('گزارش ثبت شد');
    } catch(e){ toastMsg(e.message || 'خطا'); }
  }
  async function clearGroupHistory(gid, isCh){
    var ok = confirmDialog ? await confirmDialog({ title: 'پاک کردن تاریخچه چت', text: 'تاریخچه فقط برای شما پاک میشود؟', ok: 'پاک کردن', cancel: 'انصراف', danger: true }) : window.confirm('تاریخچه پاک شود؟');
    if (!ok) return;
    try {
      var r = await fetch('/api/groups/' + encodeURIComponent(gid) + '/clear-history', { method: 'POST', headers: { 'Authorization': 'Bearer ' + getToken() } });
      var d = await r.json().catch(function(){ return {}; });
      if (!r.ok) throw new Error(d.error || 'خطا');
      var st = getState(); if (st && st.rooms) delete st.rooms['group:' + gid];
      toastMsg('تاریخچه پاک شد'); doClose();
    } catch(e){ toastMsg(e.message || 'خطا'); }
  }

  function folderKey(){ return 'vxFolders:' + ((getMe() && getMe().username) || 'anon'); }
  function readFolders(){ try { var raw = localStorage.getItem(folderKey()); var a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a : []; } catch(e){ return []; } }
  function writeFolders(list){
    try { localStorage.setItem(folderKey(), JSON.stringify(list)); } catch(e){}
    var st = getState(); if (st) st.userFolders = list;
    if (typeof buildChatList === 'function') { try { buildChatList(); } catch(e){} }
  }
  function openFolderMenu(anchorEl, rid){
    var folders = readFolders();
    if (!folders.length) { toastMsg('پوشهای ساخته نشده است'); return; }
    var items = folders.map(function(f){
      var has = Array.isArray(f.chats) && f.chats.indexOf(rid) >= 0;
      return { label: f.name, icon: 'folder', hint: has ? '✓' : '', run: function(){ var l = readFolders(); var t = l.find(function(x){ return x.id === f.id; }); if (!t) return; if (!Array.isArray(t.chats)) t.chats = []; var i = t.chats.indexOf(rid); if (i >= 0) t.chats.splice(i, 1); else t.chats.push(rid); writeFolders(l); toastMsg(i >= 0 ? 'از پوشه حذف شد' : 'به پوشه اضافه شد'); } };
    });
    anchoredMenu(anchorEl, items);
  }

  function openAutoDeleteSheet(){
    var body = '<div class="tg-modal-note">حذف خودکار پیامها برای تمام چتهای حساب شماست.</div>'
      + '<div class="gm-card"><button type="button" class="vx-more-item" data-days="0">خاموش</button>'
      + '<button type="button" class="vx-more-item" data-days="86400">پس از ۱ روز</button>'
      + '<button type="button" class="vx-more-item" data-days="604800">پس از ۱ هفته</button>'
      + '<button type="button" class="vx-more-item" data-days="2592000">پس از ۱ ماه</button></div>';
    var m = centeredModal('حذف خودکار پیامها', body, { onMount: function(scrim, close){
      scrim.querySelectorAll('[data-days]').forEach(function(b){ b.onclick = async function(){
        try { var r = await fetch('/api/user/auto-delete', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }, body: JSON.stringify({ days: Number(b.dataset.days) / 86400 }) }); if (!r.ok) throw new Error('خطا'); toastMsg('تنظیم شد'); close(); } catch(e){ toastMsg(e.message || 'خطا'); }
      }; });
    }});
  }

  async function loadUsersForModal(query){
    var q = String(query || '').trim().replace(/^@/, '');
    if (!q) return [];
    try { var r = await fetch('/api/user/' + encodeURIComponent(q), { headers: { 'Authorization': 'Bearer ' + getToken() } }); var d = await r.json().catch(function(){ return {}; }); if (!r.ok) return []; var u = d.u || d.user || d; return u && u.username ? [u] : []; } catch(e){ return []; }
  }
  function openMembersModal(gid, isCh, info, addMode){
    var body = '<div class="gm-search"><span class="vx-info-ic">' + I('search') + '</span><input class="tg-modal-search" placeholder="جستجو..." aria-label="جستجو"></div><div class="tg-modal-list">' + skeletonRows(4) + '</div>';
    var m = centeredModal(addMode ? 'اضافه کردن کاربر' : 'اعضا', body, { wide: true, onMount: function(scrim){
      var list = scrim.querySelector('.tg-modal-list'), inp = scrim.querySelector('.tg-modal-search');
      async function render(){
        if (!addMode) {
          try { var d = await svc().listMembers(); var ms = (d && d.members) || [];
            list.innerHTML = ms.length ? ms.map(function(u){ return '<div class="vx-list-row"><div class="vx-list-av">' + escT(initial(u.displayName || u.username || 'U')) + '</div><div class="vx-list-main"><div class="vx-list-title">' + escT(u.displayName || u.username || '') + '</div><div class="vx-list-sub">' + escT((u.role === 'owner' ? 'مالک' : u.role === 'admin' ? 'مدیر' : 'عضو')) + '</div></div></div>'; }).join('') : emptyState('members');
          } catch(e){ list.innerHTML = emptyState('members'); }
          return;
        }
        var users = await loadUsersForModal(inp.value);
        list.innerHTML = users.length ? users.map(function(u){ return '<button type="button" class="vx-list-row" data-add="' + escA(u.username) + '"><div class="vx-list-av">' + escT(initial(u.displayName || u.username || 'U')) + '</div><div class="vx-list-main"><div class="vx-list-title">' + escT(u.displayName || u.username || '') + '</div><div class="vx-list-sub">@' + escT(u.username) + '</div></div><span class="gm-btn" style="flex:0 0 auto;min-height:34px">افزودن</span></button>'; }).join('') : '<p class="tg-modal-note">کاربری با این شناسه پیدا نشد.</p>';
        list.querySelectorAll('[data-add]').forEach(function(b){ b.onclick = async function(){
          b.disabled = true;
          try { var r = await fetch('/api/groups/' + encodeURIComponent(gid) + '/members', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }, body: JSON.stringify({ username: b.dataset.add }) }); var d = await r.json().catch(function(){ return {}; }); if (!r.ok) throw new Error(d.error || 'خطا'); toastMsg('کاربر اضافه شد'); m.close(); doClose(); openGroupInfo('group:' + gid); } catch(e){ toastMsg(e.message || 'خطا'); b.disabled = false; }
        }; });
      }
      if (inp) inp.addEventListener('input', function(){ clearTimeout(inp._t); inp._t = setTimeout(render, 260); });
      render();
      if (inp) setTimeout(function(){ inp.focus(); }, 60);
    }});
  }
  function openSearchModal(gid, isCh, info){ openMembersModal(gid, isCh, info, false); }

  function openTransferDialog(gid, isCh, info, leaveModal){
    var body = '<div class="gm-search"><span class="vx-info-ic">' + I('search') + '</span><input class="tg-modal-search" placeholder="جستجوی مدیر..." aria-label="جستجوی مدیر"></div><div class="tg-modal-list">' + skeletonRows(3) + '</div>';
    var m = centeredModal('انتقال مالکیت', body, { wide: true, onMount: function(scrim, close){
      var list = scrim.querySelector('.tg-modal-list'), inp = scrim.querySelector('.tg-modal-search');
      async function render(){
        try { var d = await svc().listMembers(); var ms = ((d && d.members) || []).filter(function(u){ return u.role !== 'owner' && u.username !== (getMe() && getMe().username); });
          if (!ms.length) { leaveModal.close(); centeredModal('خطا', '<p class="tg-modal-note">مدیر دیگری جز شما وجود ندارد تا مالکیت منتقل شود. اگر خارج شوید، ' + (isCh ? 'کانال' : 'گروه') + ' برای همه اعضا حذف میگردد.</p>', { actions: '<button type="button" class="tg-btn is-danger" data-transfer-delete="1">حذف ' + (isCh ? 'کانال' : 'گروه') + '</button><button type="button" class="tg-btn" data-x="1">انصراف</button>', onMount: function(s, c){ s.querySelector('[data-transfer-delete]').onclick = function(){ c(); performDelete(gid, isCh); }; } }); return; }
          var q = String(inp.value || '').trim().replace(/^@/, '');
          var shown = q ? ms.filter(function(u){ return String(u.username || '').includes(q) || String(u.displayName || '').includes(q); }) : ms;
          list.innerHTML = shown.length ? shown.map(function(u){ return '<button type="button" class="vx-list-row" data-transfer="' + escA(u.username) + '"><div class="vx-list-main"><div class="vx-list-title">' + escT(u.displayName || u.username) + '</div><div class="vx-list-sub">@' + escT(u.username) + '</div></div></button>'; }).join('') : '<p class="tg-modal-note">مدیری با این شناسه پیدا نشد.</p>';
          list.querySelectorAll('[data-transfer]').forEach(function(b){ b.onclick = async function(){
            b.disabled = true;
            try { var r = await fetch('/api/groups/' + encodeURIComponent(gid) + '/transfer', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }, body: JSON.stringify({ username: b.dataset.transfer }) }); var dd = await r.json().catch(function(){ return {}; }); if (!r.ok) throw new Error(dd.error || 'خطا'); toastMsg('مالکیت منتقل شد'); leaveModal.close(); close(); doClose(); } catch(e){ toastMsg(e.message || 'خطا'); b.disabled = false; }
          }; });
        } catch(e){ list.innerHTML = emptyState('members'); }
      }
      if (inp) inp.addEventListener('input', function(){ clearTimeout(inp._t); inp._t = setTimeout(render, 200); });
      render();
    }});
  }
  async function performDelete(gid, isCh){
    try { var r = await fetch('/api/groups/' + encodeURIComponent(gid) + '/delete', { method: 'POST', headers: { 'Authorization': 'Bearer ' + getToken() } }); var d = await r.json().catch(function(){ return {}; }); if (!r.ok) throw new Error(d.error || 'خطا'); toastMsg('حذف شد'); doClose(); } catch(e){ toastMsg(e.message || 'خطا'); }
  }
  function openLeaveChoice(gid, isCh, info){
    var body = '<p class="tg-modal-note">آیا ' + (isCh ? 'کانال' : 'گروه') + ' کلاً حذف شود؟ در صورت عدم حذف، باید مالکیت آن را به کاربر دیگری منتقل کنید.</p>';
    var m = centeredModal(isCh ? 'خروج از کانال' : 'خروج از گروه', body, { actions: '<button type="button" class="tg-btn" data-x="1">انصراف</button><button type="button" class="tg-btn" data-leave-transfer="1">انتقال مالکیت و خروج</button><button type="button" class="tg-btn is-danger" data-leave-delete="1">حذف ' + (isCh ? 'کانال' : 'گروه') + '</button>', onMount: function(scrim, close){
      scrim.querySelector('[data-leave-delete]').onclick = function(){ close(); performDelete(gid, isCh); };
      scrim.querySelector('[data-leave-transfer]').onclick = function(){ openTransferDialog(gid, isCh, info, m); };
    }});
  }

  async function handleMore(rid, isCh, info, anchorBtn){
    var gid = String(rid).replace(/^group:/, '');
    var staff = !!(S() && S().isStaff), owner = !!(S() && S().isOwner);
    var anchorEl = anchorBtn || document.querySelector('.vx-info-topbar [data-act="more"]') || document.activeElement;
    var folders = readFolders().map(function(f){ return { label: f.name, icon: 'folder', run: function(){ var l = readFolders(); var t = l.find(function(x){ return x.id === f.id; }); if (!t) return; if (!Array.isArray(t.chats)) t.chats = []; var i = t.chats.indexOf(rid); if (i >= 0) t.chats.splice(i, 1); else t.chats.push(rid); writeFolders(l); toastMsg(i >= 0 ? 'از پوشه حذف شد' : 'به پوشه اضافه شد'); } }; });
    var items = [];
    if (staff) items.push({ label: 'حذف خودکار', icon: 'clock', run: openAutoDeleteSheet });
    if (staff) items.push({ sep: true });
    if (staff) items.push({ label: 'اضافه کردن عضو', icon: 'user-plus', run: function(){ openMembersModal(gid, isCh, info, true); } });
    var realChannel = isCh || info.type === 'channel' || info.isChannel === true;
    var perm = (info.settings && info.settings.permissions) || (S() && S().settings && S().settings.permissions) || {};
    var canClear = owner || (staff && perm.changeInfo !== false);
    if (canClear) items.push({ label: realChannel ? 'پاک کردن تاریخچه چت' : 'پاک کردن تاریخچه گروه', icon: 'x', run: function(){ clearGroupHistory(gid, realChannel); } });
    items.push({ label: 'اضافه کردن به پوشه', icon: 'folder', caret: true, children: folders.length ? folders : [{ label: 'پوشهای ساخته نشده است', disabled: true }] });
    items.push({ label: isCh ? 'خروج از کانال' : 'خروج از گروه', icon: 'log-out', danger: true, run: function(){ if (owner) openLeaveChoice(gid, isCh, info); else handleLeave(gid, isCh); } });
    anchoredMenu(anchorEl, items);
  }

  window.VXGroupInfo = { open: openGroupInfo };
  // Hook group/channel opens
  if (window.VXGroupSettings && window.VXGroupSettings.openInfo) {
    var origOpenInfo = window.VXGroupSettings.openInfo;
    window.VXGroupSettings.openInfo = function(rid){
      if (typeof rid === 'string' && rid.indexOf('dm:') === 0) return origOpenInfo.apply(this, arguments);
      return openGroupInfo(rid);
    };
  }
  if (window.openRoomInfo) {
    var origOpenRoomInfo = window.openRoomInfo;
    window.openRoomInfo = function(rid){
      if (typeof rid === 'string' && rid.indexOf('group:') === 0) { openGroupInfo(rid); return; }
      return origOpenRoomInfo.apply(this, arguments);
    };
  }
})();
