(function(){
  'use strict';
  var S = function(){ return window.VXGroupSettings || {}; };
  var I = function(n){ return '<i data-lucide="' + (n||'') + '" class="icon"></i>'; };
  var escT = function(s){ return String(s==null?'':s).replace(/[&<>\"']/g, function(c){ var m={'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}; return m[c]; }); };
  var escA = function(s){ return escT(s).replace(/\"/g, '&quot;'); };
  var rowHTML = function(){ var f=S().rowHTML; return f?f.apply(S(),arguments):''; };
  var sectionHTML = function(){ var f=S().sectionHTML; return f?f.apply(S(),arguments):''; };
  var topbarHTML = function(){ var f=S().topbarHTML; return f?f.apply(S(),arguments):''; };

  async function openUserInfo(username){
    if(!username) return;
    var panel = document.getElementById('tg-panel-new');
    if(!panel){ panel = document.createElement('div'); panel.id='tg-panel-new'; panel.className='tg-panel-new'; document.body.appendChild(panel); }
    panel.classList.add('is-open');
    panel.style.transform = document.documentElement.getAttribute('dir') === 'rtl' ? 'translateX(0)' : 'translateX(0)';
    document.body.classList.add('tg-open');
    panel.innerHTML = '<div class="tg-scroll"><div style="height:200px;display:flex;align-items:center;justify-content:center;color:var(--tg-text-2)">'+I('loader')+'</div></div>';
    if(typeof lucide!=='undefined'){ try{ lucide.createIcons(); }catch(e){} }

    try{
      var u=null;
      try{ var r=await fetch('/api/user/'+encodeURIComponent(username),{headers:{'Authorization':'Bearer '+(window.state&&window.state.token||'')}}); var d=await r.json(); u=d.u||d; }catch(e){}
      if(!u && window.state && window.state.users){ u=window.state.users.find(function(x){return x.username===username;}); }
      if(!u){ panel.innerHTML='<div class="tg-empty">'+I('user-x')+'<span>کاربر یافت نشد</span></div>'; return; }

      var isSelf = window.state && window.state.me && window.state.me.username===username;
      var online = !!u.online;

      var h = topbarHTML({ close:true, title:'', actions:[{act:'more',icon:'more-vertical',label:'بیشتر'}] });
      h += '<div class="tg-scroll">';

      h += '<div class="tg-hero" style="padding-top:32px;">';
      h += '<div class="tg-hero-av" style="width:96px;height:96px;font-size:40px;" data-act="avatar">';
      h += u.avatar ? '<img src="'+escA(u.avatar)+'" alt="">' : escT((u.displayName||u.username||'?').slice(0,1));
      h += '</div>';
      h += '<h1 class="tg-hero-name" style="font-size:24px;margin-top:16px;">'+escT(u.displayName||u.username)+'</h1>';
      h += '<div class="tg-hero-sub">'+(online?'<span style="color:#4dcd5e;">● آنلاین</span>':(u.lastSeen?'آخرین بازدید: '+escT(u.lastSeen):''))+'</div>';
      if(u.bio) h += '<div style="text-align:center;color:var(--tg-text-2);margin-top:8px;font-size:15px;max-width:320px;margin-left:auto;margin-right:auto;">'+escT(u.bio)+'</div>';
      h += '</div>';

      h += '<div class="tg-quick">';
      h += '<button class="tg-quick-btn" data-act="msg">'+I('message-circle')+'<span>پیام</span></button>';
      if(!isSelf){
        h += '<button class="tg-quick-btn" data-act="call">'+I('phone')+'<span>تماس</span></button>';
        h += '<button class="tg-quick-btn" data-act="video">'+I('video')+'<span>ویدیو</span></button>';
      }else{
        h += '<button class="tg-quick-btn" data-act="edit">'+I('edit-3')+'<span>ویرایش</span></button>';
      }
      h += '</div>';

      var infoBody = '';
      infoBody += rowHTML({icon:'at-sign',title:'نام کاربری',value:'@'+u.username,ltr:true});
      if(u.phone && isSelf) infoBody += rowHTML({icon:'phone',title:'شماره تلفن',value:u.phone,ltr:true});
      if(infoBody) h += sectionHTML({body:infoBody});

      h += '</div>';
      panel.innerHTML = h;

      panel.querySelectorAll('[data-act="close"]').forEach(function(btn){ btn.onclick=function(){ panel.classList.remove('is-open'); panel.style.transform = document.documentElement.getAttribute('dir')==='rtl'?'translateX(-100%)':'translateX(100%)'; document.body.classList.remove('tg-open'); }; });
      panel.querySelector('[data-act="msg"]')&&panel.querySelector('[data-act="msg"]').addEventListener('click',function(){ if(window.openDM) window.openDM(username); var c=panel.querySelectorAll('[data-act="close"]'); if(c[0]) c[0].click(); });
      panel.querySelector('[data-act="avatar"]')&&panel.querySelector('[data-act="avatar"]').addEventListener('click',function(){ if(u.avatar && window.openViewer) window.openViewer(u.avatar, 'image'); });

      if(typeof lucide!=='undefined'){ try{ lucide.createIcons(); }catch(e){} }
    }catch(e){ panel.innerHTML='<div class="tg-empty">'+I('alert-triangle')+'<span>خطا</span></div>'; }
  }

  window.VXUserInfo = { open: openUserInfo };
  if(typeof window.openProfile === 'function'){ var origOpen = window.openProfile; window.openProfile = function(username){ openUserInfo(username); return; }; }
  if(window.VXGroupSettings && window.VXGroupSettings.openInfo){ var origOpenInfo = window.VXGroupSettings.openInfo; window.VXGroupSettings.openInfo = function(rid){ if(typeof rid==='string' && rid.indexOf('dm:')===0){ var parts = rid.slice(3).split('|'); var other = parts.find(function(p){ return p !== (window.state&&window.state.me&&window.state.me.username); }); if(other){ openUserInfo(other); return; } } return origOpenInfo.apply(this, arguments); }; }
})();
