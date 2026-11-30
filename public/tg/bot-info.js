/* VortexGram — Bot information panel (Telegram IA, VortexGram skin).
   Only backend-supported data and actions. No fake commands. */
(function(){
  'use strict';
  function state(){ return (typeof state !== 'undefined' && state) || window.state || {}; }
  function token(){ try { return localStorage.getItem('ft_token') || ''; } catch(e){ return ''; } }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function escA(s){ return esc(s).replace(/"/g,'&quot;'); }
  function toast(m){ if(typeof toast==='function') toast(m); }

  async function openBot(username){
    if(!username) return;
    var r = await fetch('/api/user/' + encodeURIComponent(username), { headers: { Authorization: 'Bearer ' + token() } });
    var d = await r.json().catch(function(){ return {}; });
    var u = d.u || d.user || (d.username ? d : null);
    if(!u){ toast('ربات یافت نشد'); return; }
    var isAdmin = !!(state().me && state().me.isAdmin);
    var sheet = document.createElement('div');
    sheet.className = 'tg-panel-new is-open';
    sheet.innerHTML = '<div class="vx-info-topbar"><button class="vx-topbar-btn" data-act="close" aria-label="بستن">✕</button><div class="vx-topbar-title">اطلاعات ربات</div><button class="vx-topbar-btn" data-act="more" aria-label="بیشتر">⋯</button></div>' +
      '<div class="vx-info-scroll tg-scroll">' +
      '<section class="vx-hero" style="--vx-cover-a:rgba(124,92,252,.42)"><div class="vx-hero-inner"><div class="vx-hero-av-wrap"><button type="button" class="vx-hero-av" data-act="avatar" aria-label="نمایش تصویر"><span class="vx-hero-av-ring"><span class="vx-hero-av-core">' + esc(String(u.displayName||username).charAt(0)) + '</span></span></button></div><h1 class="vx-hero-name">' + esc(u.displayName||username) + '</h1><div class="vx-hero-status">ربات · @' + esc(u.username||username) + '</div></div></section>' +
      '<section class="vx-quick"><button type="button" class="vx-action-card vx-action-primary" data-act="msg"><span class="vx-action-label">پیام</span></button><button type="button" class="vx-action-card" data-act="share"><span class="vx-action-label">اشتراک</span></button></section>' +
      '<section class="vx-card vx-info-card">' +
      '<div class="vx-info-row"><div class="vx-info-main"><div class="vx-info-label">درباره</div><div class="vx-info-value">' + esc(u.bio || 'ربات VortexGram') + '</div></div></div>' +
      '<div class="vx-info-row"><div class="vx-info-main"><div class="vx-info-label">نام کاربری</div><div class="vx-info-value" dir="ltr">@' + esc(u.username||username) + '</div></div></div>' +
      (isAdmin ? '<div class="vx-info-row"><div class="vx-info-main"><div class="vx-info-label">مدیریت رباتها</div><div class="vx-info-value">دسترسی ادمین سایت</div></div></div>' : '') +
      '</section></div>';
    document.body.appendChild(sheet);
    var scrim = document.createElement('div'); scrim.className = 'tg-scrim-new is-open'; document.body.appendChild(scrim);
    function close(){ sheet.remove(); scrim.remove(); }
    scrim.onclick = close;
    sheet.addEventListener('click', async function(e){
      var b = e.target.closest('[data-act]'); if(!b) return;
      var act = b.dataset.act;
      if(act==='close'){ close(); return; }
      if(act==='msg'){ close(); if(window.openDM) window.openDM(username); else if(window.openRoom) window.openRoom('dm:'+[username, state().me && state().me.username].sort().join('|')); return; }
      if(act==='share'){ var url=location.origin+'/user/'+encodeURIComponent(username); if(navigator.share) { try{ await navigator.share({title:u.displayName||username,url:url}); }catch(err){} } else if(navigator.clipboard){ navigator.clipboard.writeText(url); toast('کپی شد'); } return; }
      if(act==='avatar'){ if(u.avatar&&window.openViewer) window.openViewer(u.avatar,'image'); return; }
      if(act==='more'){ toast('اقدام دیگری برای این ربات موجود نیست'); return; }
    });
  }
  window.VXBotInfo = { open: openBot };
})();
