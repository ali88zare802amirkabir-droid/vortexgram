(function(){
  'use strict';
  var C = window.VXComponents = window.VXComponents || {};
  function svc(gid){ var s=window.VXGroupSettings&&window.VXGroupSettings._svc; if(s&&window.VXGroupSettings._S) window.VXGroupSettings._S.gid=gid; return s; }
  /** Filterable admin log sheet.
   * @param {string} gid
   * @returns {Promise<void>}
   */
  function open(gid){
    var s=svc(gid); if(!s){ (window.VXShared.toastMsg||alert)('سرویس گروه در دسترس نیست'); return Promise.resolve(); }
    return new Promise(function(resolve){
      var sheet=document.createElement('div'); sheet.className='gm-sheet gm-sheet-centered vx-form-sheet'; sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true'); sheet.setAttribute('aria-label','اقدامات اخیر');
      sheet.innerHTML='<div class="gm-sheet-card vx-form-card"><div class="vx-form-toolbar"><button type="button" class="gm-iconbtn" data-act="close" aria-label="بازگشت">→</button><div class="gm-topbar-title vx-form-title">اقدامات اخیر</div></div><div class="vx-form-scroll"><div class="gm-chips" id="gm-log-filter"><button class="gm-chip on" data-f="all">همه</button><button class="gm-chip" data-f="member">اعضا</button><button class="gm-chip" data-f="settings">تنظیمات</button><button class="gm-chip" data-f="pin">پیام‌ها</button></div><div class="gm-search"><input id="gm-log-q" class="vx-fi" placeholder="فیلتر بر اساس ادمین" aria-label="فیلتر ادمین"></div><div id="gm-log" class="vx-form-group"></div></div></div>';
      document.body.appendChild(sheet); requestAnimationFrame(function(){sheet.classList.add('is-open');});
      var items=[], filter='all', q='';
      function key(e){ if(e.key==='Escape') close(); }
      function close(){ sheet.classList.remove('is-open'); setTimeout(function(){sheet.remove();},250); document.removeEventListener('keydown',key); resolve(); }
      document.addEventListener('keydown',key);
      sheet.addEventListener('click',function(e){ if(e.target===sheet){close();return;} var c=e.target.closest('.gm-chip'); if(c){ sheet.querySelectorAll('.gm-chip').forEach(function(x){x.classList.remove('on');}); c.classList.add('on'); filter=c.dataset.f; render(); return; } var b=e.target.closest('[data-act]'); if(b&&b.dataset.act==='close') close(); });
      sheet.querySelector('#gm-log-q').addEventListener('input',function(e){ q=e.target.value.trim(); render(); });
      function render(){ var list=items.filter(function(x){ var a=String(x.actor||'').toLowerCase(); return (filter==='all'||String(x.action||x.type||'').indexOf(filter)>=0) && (!q||a.indexOf(q)>=0); }); sheet.querySelector('#gm-log').innerHTML=list.length?list.map(function(x){ return '<div class="gm-log-item"><b>'+String(x.actor||'سیستم')+'</b> · '+String(x.action||x.text||'')+' <span style="color:var(--gm-muted)">'+(x.at?new Date(x.at).toLocaleString('fa-IR'):'')+'</span></div>'; }).join(''):'<div class="gm-field" style="color:var(--gm-muted)">موردی یافت نشد.</div>'; }
      s.getLog().then(function(d){ items=d.log||d.actions||[]; render(); }).catch(function(e){ sheet.querySelector('#gm-log').innerHTML='<div class="gm-field" style="color:#ff6b7a">'+(e.message||'خطا')+'</div>'; });
    });
  }
  C.AdminLog = { open:open };
})();
