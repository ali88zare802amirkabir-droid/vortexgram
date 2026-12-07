/* VortexGram — Bot information panel (Telegram IA, VortexGram skin).
   Only backend-supported data and actions. No fake commands. */
(function(){
  'use strict';
  function getState(){ return (typeof window !== 'undefined' && window.state) || {}; }
  function token(){ try { return localStorage.getItem('ft_token') || ''; } catch(e){ return ''; } }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function escA(s){ return esc(s).replace(/"/g,'&quot;'); }
  function I(n){ return '<svg class="icon vx-ic" aria-hidden="true" focusable="false"><use href="#vxi-' + n + '"></use></svg>'; }
  function toast(m){ if(window.VXShared && window.VXShared.toastMsg) window.VXShared.toastMsg(m); else if(typeof window.toastMsg==='function') window.toastMsg(m); }

  async function openBot(username){
    if(!username) return;
    var r = await fetch('/api/user/' + encodeURIComponent(username), { headers: { Authorization: 'Bearer ' + token() } });
    var d = await r.json().catch(function(){ return {}; });
    var u = d.u || d.user || (d.username ? d : null);
    if(!u){ toast('ربات یافت نشد'); return; }
    var meObj = getState().me || {};
    var stored = (function(){ try { return JSON.parse(localStorage.getItem('ft_me')||'{}'); } catch(e){ return {}; } })();
    var isAdmin = !!(meObj.isAdmin || stored.isAdmin);
    var sheet = document.createElement('div');
    var returnFocus = document.activeElement;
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
    sheet.className = 'tg-panel-new vx-info-panel is-open';
    sheet.dataset.entityType = 'bot';
    sheet.innerHTML = '<div class="vx-info-topbar"><button class="vx-topbar-btn" data-act="close" aria-label="بازگشت">' + I('arrow-right') + '</button><div class="vx-topbar-title">اطلاعات ربات</div>' + (isAdmin ? '<button class="vx-topbar-btn" data-act="edit" aria-label="مدیریت ربات">' + I('pencil') + '</button>' : '') + (window.innerWidth < 768 ? '<button class="vx-topbar-btn" data-act="more" aria-label="بیشتر">' + I('more-horizontal') + '</button>' : '') + '</div>' +
      '<div class="vx-info-scroll tg-scroll">' +
      '<section class="vx-hero" style="--vx-cover-a:rgba(124,92,252,.42)"><div class="vx-hero-aura" aria-hidden="true"></div><div class="vx-hero-inner"><div class="vx-hero-av-wrap"><button type="button" class="vx-hero-av" data-act="avatar" aria-label="نمایش تصویر"><span class="vx-hero-av-ring"><span class="vx-hero-av-core">' + esc(String(u.displayName||username).charAt(0)) + '</span></span></button></div><h1 class="vx-hero-name">' + esc(u.displayName||username) + '</h1><div class="vx-hero-status">ربات · @' + esc(u.username||username) + '</div></div></section>' +
      '<section class="vx-quick"><button type="button" class="vx-action-card vx-action-primary" data-act="msg"><span class="vx-action-ic">' + I('message-circle') + '</span><span class="vx-action-label">پیام</span></button><button type="button" class="vx-action-card" data-act="share"><span class="vx-action-ic">' + I('share') + '</span><span class="vx-action-label">اشتراک</span></button><button type="button" class="vx-action-card" data-act="more"><span class="vx-action-ic">' + I('more-horizontal') + '</span><span class="vx-action-label">بیشتر</span></button></section>' +
       '<section class="vx-card vx-info-card">' +
      '<div class="vx-info-row"><div class="vx-info-main"><div class="vx-info-value"><bdi>' + esc(u.bio || 'ربات VortexGram') + '</bdi></div><div class="vx-info-label">درباره</div></div></div>' +
      '<div class="vx-info-row"><div class="vx-info-main"><div class="vx-info-value"><bdi dir="ltr">@' + esc(u.username||username) + '</bdi></div><div class="vx-info-label">نام کاربری</div></div></div>' +
      (u && u.privacy ? '<div class="vx-info-row"><div class="vx-info-main"><div class="vx-info-value"><bdi>' + esc(u.privacy) + '</bdi></div><div class="vx-info-label">حریم خصوصی</div></div></div>' : '') +
       (isAdmin ? '<div class="vx-info-row"><div class="vx-info-main"><div class="vx-info-value"><bdi>دسترسی ادمین سایت</bdi></div><div class="vx-info-label">مدیریت رباتها</div></div></div>' : '') +
      '</section></div>';
    var firstInfoCardEl = sheet.querySelector('.vx-info-card'); if (firstInfoCardEl) firstInfoCardEl.classList.add('vx-glass-card');
    var heroEl = sheet.querySelector('.vx-hero'); if (heroEl) { heroEl.style.setProperty('--vx-hero-rgb', '124, 92, 252'); sampleAvatarColor(u.avatar, heroEl); }
    document.body.appendChild(sheet);
    var scrim = document.createElement('div'); scrim.className = 'tg-scrim-new is-open'; document.body.appendChild(scrim);
    function close(){ sheet.remove(); scrim.remove(); if (returnFocus && document.contains(returnFocus)) returnFocus.focus(); }
    scrim.onclick = close;
    sheet.addEventListener('click', async function(e){
      var b = e.target.closest('[data-act]'); if(!b) return;
      var act = b.dataset.act;
      if(act==='close'){ close(); return; }
      if(act==='msg'){ close(); if(window.openDM) window.openDM(username); else if(window.openRoom) window.openRoom('dm:'+[username, getState().me && getState().me.username].sort().join('|')); return; }
      if(act==='share'){ var url=location.origin+'/user/'+encodeURIComponent(username); if(navigator.share) { try{ await navigator.share({title:u.displayName||username,url:url}); }catch(err){} } else if(navigator.clipboard){ navigator.clipboard.writeText(url); toast('کپی شد'); } return; }
      if(act==='avatar'){ if(u.avatar&&window.openViewer) window.openViewer(u.avatar,'image'); return; }
      if(act==='edit'){ if(!isAdmin){ toast('دسترسی ادمین لازم است'); return; } openBotEdit(username, sheet); return; }
      if(act==='more'){ openBotGroupMenu(username, b); return; }
    });
  }
  /* Admin-only bot management — only endpoints that exist. */
  function openBotEdit(username, parent){
    var m = document.createElement('div'); m.className = 'gm-sheet gm-sheet-centered';
    m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-label','مدیریت ربات');
    m.innerHTML = '<div class="gm-sheet-card">' +
      '<div class="gm-topbar"><div class="gm-topbar-title">مدیریت ربات</div><button type="button" class="gm-iconbtn" data-act="close" aria-label="بستن">' + I('x') + '</button></div>' +
      '<div class="gm-section-title">مدیریت ربات · @' + esc(username) + '</div>' +
      '<div class="gm-field" id="bot-edit-msg" style="font-size:12px;color:var(--gm-muted)">چرخاندن کلید، کلید قبلی را باطل میکند و کلید جدید فقط یکبار نمایش داده میشود.</div>' +
      '<div class="gm-footer" style="border:0;background:none">' +
      '<button type="button" class="gm-btn" data-act="close">بستن</button>' +
      '<button type="button" class="gm-btn" data-act="revoke">لغو همه کلیدها</button>' +
      '<button type="button" class="gm-btn primary" data-act="rotate">چرخاندن کلید</button></div></div>';
    document.body.appendChild(m); requestAnimationFrame(function(){ m.classList.add('is-open'); });
    function close(){ m.classList.remove('is-open'); setTimeout(function(){ m.remove(); },250); }
    m.addEventListener('click', async function(e){
      if(e.target===m){ close(); return; }
      var b=e.target.closest('[data-act]'); if(!b) return;
      var act=b.dataset.act;
      if(act==='close'){ close(); return; }
      b.disabled=true; var old=b.textContent; b.textContent='در حال انجام…';
      var msg=m.querySelector('#bot-edit-msg');
      try{
        if(act==='rotate'){
          var r=await fetch('/api/admin/bots/'+encodeURIComponent(username)+'/rotate-key',{method:'POST',headers:{Authorization:'Bearer '+token(),'Content-Type':'application/json'},body:'{}'});
          var d=await r.json().catch(function(){return{};});
          if(!r.ok) throw new Error(d.error||'خطا');
          msg.textContent='کلید جدید (فقط همین یکبار): '+d.apiKey+' — '+d.warning;
        } else {
          var r2=await fetch('/api/admin/bots/'+encodeURIComponent(username)+'/revoke-keys',{method:'POST',headers:{Authorization:'Bearer '+token(),'Content-Type':'application/json'},body:'{}'});
          var d2=await r2.json().catch(function(){return{};});
          if(!r2.ok) throw new Error(d2.error||'خطا');
          msg.textContent=d2.revoked+' کلید لغو شد.';
        }
      }catch(err){ msg.textContent=err.message||'خطا'; }
      b.disabled=false; b.textContent=old;
    });
  }

  function botEligibleGroups(){
    var st = typeof state !== 'undefined' && state ? state : window.state || {};
    var me = (st.me && st.me.username) || (function(){ try { return JSON.parse(localStorage.getItem('ft_me')||'{}').username||''; } catch(e){ return ''; } })();
    return ((st.groups)||[]).filter(function(g){
      if (g.owner === me) return true;
      var m = (g.members||[]).find(function(x){ return x.username === me; });
      return !!(m && (m.role === 'owner' || m.role === 'admin'));
    });
  }
  function openBotGroupMenu(botUsername, anchor){
    document.querySelectorAll('.vx-more-menu').forEach(function(m){ m.remove(); });
    var groups = botEligibleGroups();
    var menu = document.createElement('div'); menu.className = 'vx-more-menu'; menu.setAttribute('role','menu');
    menu.innerHTML = '<div class="vx-more-group"><button type="button" class="vx-more-item" data-root="1">' + I('user-plus') + '<span>اضافه کردن به گروه ها یا کانال ها</span><span class="vx-more-caret">⌄</span></button>' +
      '<div class="vx-more-children">' + (groups.length ? groups.map(function(g,i){ return '<button type="button" class="vx-more-child" data-gi="' + i + '">' + esc(g.name || 'گروه') + '</button>'; }).join('') : '<button type="button" class="vx-more-child" disabled>گروه یا کانالی با دسترسی شما یافت نشد</button>') + '</div></div>';
    document.body.appendChild(menu); requestAnimationFrame(function(){ menu.classList.add('is-open'); });
    var r = anchor.getBoundingClientRect(), w = menu.offsetWidth;
    menu.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + 'px';
    var top = Math.min(window.innerHeight - 60, r.bottom + 8);
    menu.style.maxHeight = Math.max(168, window.innerHeight - top - 10) + 'px';
    menu.style.overflowY = 'auto';
    menu.style.top = top + 'px';
    function close(){ menu.classList.remove('is-open'); setTimeout(function(){ menu.remove(); },140); document.removeEventListener('pointerdown',outside,true); }
    function outside(e){ if(!menu.contains(e.target)&&!anchor.contains(e.target)) close(); }
    setTimeout(function(){ document.addEventListener('pointerdown',outside,true); },0);
    menu.querySelector('[data-root]').onclick = function(){ this.parentElement.classList.toggle('is-expanded'); };
    menu.addEventListener('pointerover', function(e){ if(e.target.closest('[data-root]')) menu.querySelector('.vx-more-group').classList.add('is-expanded'); }, true);
    menu.querySelectorAll('[data-gi]').forEach(function(b){ b.onclick = async function(){
      var g = groups[+b.dataset.gi]; if(!g) return; b.disabled = true;
      try { var r = await fetch('/api/groups/' + encodeURIComponent(g.id) + '/members', { method: 'POST', headers: { 'Content-Type':'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify({ username: botUsername }) }); var d = await r.json().catch(function(){return{};}); if(!r.ok) throw new Error(d.error||'خطا'); toast('ربات اضافه شد'); close(); } catch(e){ toast(e.message||'خطا'); b.disabled = false; }
    }; });
  }
  window.VXBotInfo = { open: openBot };
})();
