(function(){
  'use strict';
  var C = window.VXComponents = window.VXComponents || {};
  function svc(gid){ var s=window.VXGroupSettings&&window.VXGroupSettings._svc; if(s&&window.VXGroupSettings._S) window.VXGroupSettings._S.gid=gid; return s; }
  /** Searchable member list with role badges and actions.
   * @param {string} gid
   * @returns {Promise<void>}
   */
  function open(gid){
    var s=svc(gid); if(!s){ (window.VXShared.toastMsg||alert)('سرویس گروه در دسترس نیست'); return Promise.resolve(); }
    return new Promise(function(resolve){
      var sheet=document.createElement('div'); sheet.className='gm-sheet gm-sheet-centered vx-form-sheet'; sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true'); sheet.setAttribute('aria-label','اعضا');
      sheet.innerHTML='<div class="gm-sheet-card vx-form-card"><div class="vx-form-toolbar"><button type="button" class="gm-iconbtn" data-act="close" aria-label="بازگشت">→</button><div class="gm-topbar-title vx-form-title">اعضا</div></div><div class="vx-form-scroll"><div class="gm-search"><input id="gm-member-q" class="vx-fi" placeholder="جستجوی عضو" aria-label="جستجوی عضو"></div><div id="gm-members" class="vx-form-group"></div></div></div>';
      document.body.appendChild(sheet); requestAnimationFrame(function(){sheet.classList.add('is-open');});
      var all=[];
      function key(e){ if(e.key==='Escape') close(); }
      function close(){ sheet.classList.remove('is-open'); setTimeout(function(){sheet.remove();},250); document.removeEventListener('keydown',key); resolve(); }
      document.addEventListener('keydown',key);
      sheet.addEventListener('click',function(e){ if(e.target===sheet){close();return;} var b=e.target.closest('[data-act]'); if(!b)return; if(b.dataset.act==='close'){close();return;}
        if(b.dataset.act==='member'){ memberAction(b.dataset.username); }
      });
      sheet.querySelector('#gm-member-q').addEventListener('input',function(e){ render(e.target.value); });
      function render(q){ q=(q||'').trim(); var list=all.filter(function(m){ return ((m.username||'')+' '+(m.displayName||'')).indexOf(q)>=0; }); var box=sheet.querySelector('#gm-members'); box.innerHTML=list.length?list.map(function(m){ var role=m.role||'member'; return '<div class="gm-row" data-act="member" data-username="'+String(m.username||'').replace(/"/g,'&quot;')+'"><div class="gm-row-main"><div class="gm-row-label">'+String(m.displayName||m.username)+'</div><div class="gm-row-sub" dir="ltr">@'+String(m.username||'')+'</div></div><span class="gm-badge">'+(role==='owner'?'مالک':role==='admin'?'ادمین':'عضو')+'</span></div>'; }).join(''):'<div class="gm-field" style="color:var(--gm-muted)">عضوی یافت نشد.</div>'; }
      async function memberAction(username){ var v=await (window.VXShared.actionSheet)({title:'مدیریت عضو',items:[{label:'ارتقا به ادمین',icon:'crown',value:'promote'},{label:'محدودسازی',icon:'shield',value:'restrict'},{label:'اخراج',icon:'user-minus',value:'kick',danger:true},{label:'مسدود کردن',icon:'ban',value:'ban',danger:true}]}); if(!v)return; try{ if(v==='promote') await s.setRole(username,'admin'); if(v==='kick') await s.removeMember(username); if(v==='restrict'){ var r=await C.AdminRightsPanel.open({name:username,perms:{}}); if(r) await s.restrict(username,r); } if(v==='ban') await s.restrict(username,{banned:true}); (window.VXShared.toastMsg)('انجام شد'); load(); }catch(e){ (window.VXShared.toastMsg)(e.message); } }
      function load(){ s.listMembers().then(function(d){ all=d.members||[]; render(''); }).catch(function(e){ sheet.querySelector('#gm-members').innerHTML='<div class="gm-field" style="color:#ff6b7a">'+(e.message||'خطا')+'</div>'; }); }
      load();
    });
  }
  C.MemberList = { open:open };
})();
