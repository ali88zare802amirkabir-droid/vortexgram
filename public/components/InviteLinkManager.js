(function(){
  'use strict';
  var C = window.VXComponents = window.VXComponents || {};
  function svc(gid){ var s=window.VXGroupSettings&&window.VXGroupSettings._svc; if(s&&window.VXGroupSettings._S) window.VXGroupSettings._S.gid=gid; return s; }
  /** CRUD manager for group/channel invite links.
   * @param {string} gid
   * @returns {Promise<void>}
   */
  function open(gid){
    var s = svc(gid);
    if(!s){ (window.VXShared.toastMsg||alert)('سرویس گروه در دسترس نیست'); return Promise.resolve(); }
    return new Promise(function(resolve){
      var sheet = document.createElement('div');
      sheet.className='gm-sheet gm-sheet-centered vx-form-sheet'; sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true');
      sheet.setAttribute('aria-label','لینکهای دعوت');
      sheet.innerHTML='<div class="gm-sheet-card vx-form-card"><div class="vx-form-toolbar"><button type="button" class="gm-iconbtn" data-act="close" aria-label="بازگشت">→</button><div class="gm-topbar-title vx-form-title">لینک‌های دعوت</div><button type="button" class="vx-form-save" data-act="create">ساخت لینک</button></div><div class="vx-form-scroll"><div class="vx-form-sec">لینک‌های فعال</div><div class="vx-form-group" id="gm-links"></div></div></div>';
      document.body.appendChild(sheet); requestAnimationFrame(function(){sheet.classList.add('is-open');});
      var box=sheet.querySelector('#gm-links');
      function key(e){ if(e.key==='Escape') close(); }
      function close(){ sheet.classList.remove('is-open'); setTimeout(function(){sheet.remove();},250); document.removeEventListener('keydown',key); resolve(); }
      document.addEventListener('keydown',key);
      sheet.addEventListener('click',function(e){ if(e.target===sheet){close();return;} var b=e.target.closest('[data-act]'); if(!b)return;
        if(b.dataset.act==='close'){close();return;}
        if(b.dataset.act==='create'){ s.createInviteLink({}).then(function(){load(); (window.VXShared.toastMsg||function(){})('لینک ساخته شد'); }).catch(function(e){ (window.VXShared.toastMsg||alert)(e.message); }); return; }
        if(b.dataset.act==='copy'){ var t=b.getAttribute('data-link')||''; if(navigator.clipboard) navigator.clipboard.writeText(t); (window.VXShared.toastMsg||function(){})('کپی شد'); return; }
        if(b.dataset.act==='revoke'){ s.revokeInviteLink(b.dataset.token).then(load).catch(function(e){ (window.VXShared.toastMsg||alert)(e.message); }); }
      });
      function load(){ s.listInviteLinks().then(function(d){ var links=d.links||d.inviteLinks||[]; box.innerHTML = links.length?links.map(function(l){ var url=l.url||l.link||((location.origin)+'/join/'+l.token); return '<div class="gm-row"><div class="gm-row-main"><div class="gm-row-label" dir="ltr" style="font-size:12px">'+String(url).replace(/</g,'&lt;')+'</div><div class="gm-row-sub">'+ (l.uses!=null?('استفاده: '+l.uses):'') +'</div></div><button class="gm-iconbtn" data-act="copy" data-link="'+String(url).replace(/"/g,'&quot;')+'" aria-label="کپی">⧉</button><button class="gm-iconbtn gm-danger" data-act="revoke" data-token="'+String(l.token||'').replace(/"/g,'&quot;')+'" aria-label="لغو">✕</button></div>'; }).join(''):'<div class="gm-field" style="color:var(--gm-muted)">لینکی وجود ندارد.</div>'; }).catch(function(e){ box.innerHTML='<div class="gm-field" style="color:#ff6b7a">'+(e.message||'خطا')+'</div>'; }); }
      load();
    });
  }
  C.InviteLinkManager = { open:open };
})();
