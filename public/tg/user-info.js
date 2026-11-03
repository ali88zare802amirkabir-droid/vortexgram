(function(){
  'use strict';
  var S = function(){ return window.VXGroupSettings || {}; };
  var I = function(n){ return '<i data-lucide="' + (n||'') + '" class="icon"></i>'; };
  var escT = function(s){ return String(s==null?'':s); };
  var rowHTML = function(){ var f=S().rowHTML; return f?f.apply(S(),arguments):''; };
  var sectionHTML = function(){ var f=S().sectionHTML; return f?f.apply(S(),arguments):''; };
  var topbarHTML = function(){ var f=S().topbarHTML; return f?f.apply(S(),arguments):''; };
  async function openUserInfo(username){
    if(!username) return;
    var panel = document.getElementById('tg-panel-new');
    if(!panel){ panel = document.createElement('div'); panel.id='tg-panel-new'; panel.className='tg-panel-new'; document.body.appendChild(panel); }
    panel.classList.add('is-open'); panel.style.transform='translateX(0)'; document.body.classList.add('tg-open');
    panel.innerHTML = '<div class="tg-scroll"><div style="padding:40px;text-align:center">Loading</div></div>';
    try{
      var u=null;
      try{ var r=await fetch('/api/user/'+encodeURIComponent(username),{headers:{'Authorization':'Bearer '+(window.state&&window.state.token||'')}}); var d=await r.json(); u=d.u||d; }catch(e){}
      if(!u && window.state && window.state.users){ u=window.state.users.find(function(x){return x.username===username;}); }
      if(!u){ panel.innerHTML='<div class="tg-empty">Not found</div>'; return; }
      var h = topbarHTML({close:true,title:'User Info'});
      h += '<div class="tg-scroll"><div class="tg-hero"><h1 class="tg-hero-name">'+escT(u.displayName||u.username)+'</h1></div>';
      h += '<div class="tg-quick"><button class="tg-quick-btn" data-act="msg">'+I('message-circle')+'<span>Message</span></button></div>';
      h += '</div>'; panel.innerHTML=h;
      panel.querySelectorAll('[data-act="close"]').forEach(function(btn){btn.onclick=function(){panel.classList.remove('is-open');panel.style.transform='translateX(100%)';document.body.classList.remove('tg-open');};});
      panel.querySelector('[data-act="msg"]').addEventListener('click',function(){if(window.openDM)window.openDM(username);var c=panel.querySelectorAll('[data-act="close"]');if(c[0])c[0].click();});
    }catch(e){panel.innerHTML='<div class="tg-empty">Error</div>';}
  }
  window.VXUserInfo={open:openUserInfo};
  if(typeof window.openProfile==='function'){var origOpen=window.openProfile;window.openProfile=function(username){openUserInfo(username);return;};}
  if(window.VXGroupSettings&&window.VXGroupSettings.openInfo){var origOpenInfo=window.VXGroupSettings.openInfo;window.VXGroupSettings.openInfo=function(rid){if(typeof rid==='string'&&rid.indexOf('dm:')===0){var parts=rid.slice(3).split('|');var other=parts.find(function(p){return p!==(window.state&&window.state.me&&window.state.me.username);});if(other){openUserInfo(other);return;}}return origOpenInfo.apply(this,arguments);};}
})();
