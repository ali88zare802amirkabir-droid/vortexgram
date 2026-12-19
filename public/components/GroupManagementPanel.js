(function(){
  'use strict';
  var C = window.VXComponents = window.VXComponents || {};
  var Shared = function(){ return window.VXShared || {}; };
  var panel=null, backdrop=null, currentRid=null, currentGid=null, isChannel=false, info={}, settings={};

  function svc(gid){ var s=window.VXGroupSettings&&window.VXGroupSettings._svc; if(s&&window.VXGroupSettings._S) window.VXGroupSettings._S.gid=gid; return s; }
  function h(html){ var d=document.createElement('div'); d.innerHTML=html.trim(); return d.firstChild; }
  function esc(t){ return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function rtl(){ return (document.documentElement.getAttribute('dir')||'rtl') !== 'ltr'; }
  /* Sprite icons are the app's own chrome (back, more); everything else comes
     from the local lucide set, so a check really is a check. */
  var SPRITE = { back:'vxi-back', more:'vxi-more-h', close:'vxi-close' };
  function icon(name){
    if(SPRITE[name]) return '<svg class="icon vx-ic" aria-hidden="true" focusable="false"><use href="#'+SPRITE[name]+'"></use></svg>';
    return '<i data-lucide="'+name+'" class="icon vx-ic" aria-hidden="true"></i>';
  }
  function paint(scope){ try{ if(window.lucide&&lucide.createIcons) lucide.createIcons(scope||panel); }catch(e){} }
  function fwd(){ return rtl()?'chevron-left':'chevron-right'; }
  function nameHash(name){ var s=String(name||'').trim()||'?'; var x=0; for(var i=0;i<s.length;i++) x=((x*31)+s.charCodeAt(i))>>>0; return x; }
  /* The same six gradients the info hero paints, so the avatar a person just
     tapped is the avatar this page shows. */
  function gradOf(name){
    var hues=[['79,124,255','47,84,235'],['99,102,241','67,56,202'],['20,184,166','15,118,110'],['16,185,129','4,120,87'],['139,122,168','91,75,138'],['59,91,219','30,58,138']];
    var c=hues[nameHash(name)%6];
    return 'linear-gradient(135deg, rgb('+c[0]+') 0%, rgb('+c[1]+') 100%)';
  }
  function fa(v){ var f=Shared()._faNum; return (typeof f==='function')?f(v):String(v==null?'':v); }

  /* One row is the info page's row: label, its value under it, one trailing
     control (a toggle, a badge or a chevron). Nothing here is a form widget —
     the page must be indistinguishable from the info section it opens over. */
  function row(opts){
    var main = '<div class="vx-info-main"><div class="vx-info-label">'+opts.label
      + (opts.badge?' <span class="gm-badge">'+opts.badge+'</span>':'')+'</div>'
      + (opts.value?'<div class="vx-info-value">'+opts.value+'</div>':'')
      + (!opts.value&&opts.sub?'<div class="vx-info-value">'+opts.sub+'</div>':'')
      + '</div>';
    if(opts.toggle) return '<div class="vx-info-row vx-info-row-toggle"'+(opts.mod?' data-mod="'+opts.mod+'"':'')+'>'+main+opts.toggle+'</div>';
    var chev = (opts.act&&!opts.static&&opts.chev!==false) ? '<span class="vx-form-chevron">'+icon(fwd())+'</span>' : '';
    if(opts.act&&!opts.static) return '<button type="button" class="vx-info-row"'+(opts.mod?' data-mod="'+opts.mod+'"':'')+' data-act="'+opts.act+'">'+main+chev+'</button>';
    return '<div class="vx-info-row"'+(opts.mod?' data-mod="'+opts.mod+'"':'')+'>'+main+chev+'</div>';
  }
  function toggle(key,on){ return '<label class="vx-toggle" data-toggle="'+key+'"><input type="checkbox"'+(on?' checked':'')+' aria-label=""><span class="vx-toggle-ui"></span></label>'; }

  function ensure(){
    if(panel) return;
    backdrop=h('<div class="gm-backdrop"></div>');
    /* The info page's own shell: a floating row of 44px glass capsules (back,
       identity, save) over the same scrolling surface of cards. The 56px row is
       the form kit's toolbar height; the pieces inside are the info chrome. */
    panel=h('<div class="gm-panel vx-info-panel vx-form-panel" role="dialog" aria-modal="true" aria-label="مدیریت گروه">'
      + '<div class="gm-topbar vx-form-toolbar">'
      +   '<button type="button" class="gm-iconbtn" data-act="close" aria-label="بازگشت">'+icon('back')+'</button>'
      +   '<div class="gm-topbar-title"><span class="gm-topbar-av" aria-hidden="true"></span><span class="gm-topbar-txt"><b></b><small></small></span></div>'
      +   '<button type="button" class="gm-save" data-act="save" aria-label="ذخیره" title="ذخیره">'+icon('check')+'</button>'
      + '</div>'
      + '<div class="gm-scroll vx-form-scroll vx-info-scroll" id="gm-body"></div>'
      + '</div>');
    document.body.appendChild(backdrop); document.body.appendChild(panel);
    paint(panel);
    backdrop.addEventListener('click', function(){ close(); });
    panel.addEventListener('click', onClick);
    panel.addEventListener('input', function(){ setDirty(true); });
    panel.addEventListener('change', function(){ setDirty(true); });
  }
  function setDirty(on){
    if(!panel) return;
    var b=panel.querySelector('.gm-save'); if(!b) return;
    b.classList.toggle('is-visible', !!on); b.disabled = !on;
  }
  function pushSub(title, el){
    var sub=h('<div class="gm-sub"><div class="gm-topbar"><button type="button" class="gm-iconbtn" data-act="sub-close" aria-label="بازگشت">'+icon('back')+'</button><div class="gm-topbar-title">'+title+'</div><span class="gm-topbar-spacer" aria-hidden="true"></span></div><div class="gm-scroll vx-info-scroll"></div></div>');
    sub.querySelector('.gm-scroll').appendChild(el);
    sub.querySelector('[data-act="sub-close"]').onclick=function(){ hideSub(sub); };
    panel.appendChild(sub); paint(sub);
    requestAnimationFrame(function(){ sub.classList.add('is-open'); });
  }
  function hideSub(sub){
    if(!sub) return;
    sub.classList.remove('is-open');
    setTimeout(function(){ sub.remove(); }, 240);
  }
  function render(){
    var body=panel.querySelector('#gm-body');
    var n=String(info.name||''); var desc=String(info.description||'');
    var noun=isChannel?'کانال':'گروه';
    var count=info.memberCount||info.subscribersCount||0;

    /* The toolbar carries the same identity as the page underneath. */
    var avEl=panel.querySelector('.gm-topbar-av');
    if(avEl){
      avEl.innerHTML = info.avatar ? '<img src="'+esc(info.avatar)+'" alt="">' : esc(String(n||noun).charAt(0));
      avEl.style.background = info.avatar ? 'transparent' : 'var(--tg-accent)';
    }
    var bEl=panel.querySelector('.gm-topbar-txt b'); if(bEl) bEl.textContent=n||noun;
    var sEl=panel.querySelector('.gm-topbar-txt small'); if(sEl) sEl.textContent='ویرایش '+noun;

    var html='';
    html+='<section class="vx-hero"><div class="vx-hero-inner">'
      +   '<div class="vx-hero-av-wrap"><div id="gm-avatar-host"></div></div>'
      +   '<h1 class="vx-hero-name">'+esc(n||noun)+'</h1>'
      +   '<div class="vx-hero-status">'+esc(fa(count)+' '+(isChannel?'مشترک':'عضو'))+'</div>'
      + '</div></section>';

    html+='<div class="vx-form-sec">اطلاعات '+noun+'</div><div class="vx-form-group">';
    html+='<div class="vx-form-field"><label class="vx-form-label" for="gm-name">نام '+noun+'</label>'
      + '<div class="vx-fi-wrap"><input class="vx-fi" id="gm-name" maxlength="128" value="'+esc(n)+'">'
      + '<span class="vx-form-counter" id="gm-name-count">'+n.length+'/128</span></div></div>';
    html+='<div class="vx-form-field"><label class="vx-form-label" for="gm-desc">توضیحات</label>'
      + '<div class="vx-fi-wrap is-area"><textarea class="vx-fta" id="gm-desc" maxlength="200" placeholder="توضیحات اختیاری">'+esc(desc)+'</textarea>'
      + '<span class="vx-form-counter" id="gm-desc-count">'+desc.length+'/200</span></div></div>';
    html+='</div>';

    html+='<div class="vx-form-sec">نوع و دسترسی</div><div class="vx-form-group">';
    html+=row({static:true, label:(isChannel?'نوع کانال':'نوع گروه'), value:(info.visibility==='public'?'عمومی':'خصوصی')});
    html+=row({static:true, label:(isChannel?'تاریخچه پیام برای مشترکین جدید':'تاریخچه پیام برای اعضای جدید'), value:(settings.historyVisible===false?'پنهان':'قابل مشاهده')});
    if(!isChannel) html+=row({label:'تاپیک‌ها (حالت انجمن)', toggle:toggle('topics',settings.topics!==false)});
    html+='</div>';

    var reactMode=(settings.reactions&&settings.reactions.mode)||'all';
    var reactLabel=reactMode==='all'?'همه':reactMode==='none'?'هیچ':(fa((settings.reactions&&settings.reactions.set||[]).length)+' واکنش');
    html+='<div class="vx-form-sec">مجوزها و دسترسی</div><div class="vx-form-group">';
    html+=row({static:true, label:'واکنش‌ها', value:reactLabel});
    if(!isChannel) html+=row({label:'پیام خوش‌آمد', toggle:toggle('welcome',!!settings.welcome)});
    html+=row({act:'permissions', label:'مجوزها', sub:'ماتریس مجوزها', badge:'14/15'});
    html+=row({act:'invites', label:'لینک‌های دعوت', badge:String((settings.inviteLinks||[]).length||0)});
    html+=row({act:'admins', label:'ادمین‌ها', badge:String((settings.admins||[]).length||0)});
    if(!isChannel) html+=row({act:'members', label:'اعضا', badge:String(info.membersCount||0)});
    html+=row({act:'log', label:'اقدامات اخیر'});
    html+='</div>';

    if(isChannel){
      html+='<div class="vx-form-sec">تنظیمات کانال</div><div class="vx-form-group">';
      html+=row({label:'امضای پیام‌ها', toggle:toggle('signMessages',!!settings.signMessages)});
      html+=row({label:'محدود کردن ذخیره محتوا', toggle:toggle('restrictSaving',!!settings.restrictSaving)});
      html+=row({static:true, label:'گروه گفتگو', value:(settings.discussionGroupId?'متصل':'متصل نیست')});
      html+=row({static:true, label:'تاریخچه پست‌ها', value:(settings.postHistory==='hidden'?'پنهان':'قابل مشاهده')});
      html+=row({label:'ترجمه خودکار', toggle:toggle('autoTranslate',!!settings.autoTranslate)});
      html+=row({static:true, label:'مشترکین', badge:String(info.subscribersCount||0)});
      html+='</div>';
    }

    html+='<div id="gm-bots-host"></div>';
    html+='<div class="vx-form-sec">خطر</div><div class="vx-form-group is-danger">'
      + '<button type="button" class="vx-danger-row is-danger" data-act="delete" data-mod="danger">'
      + '<span class="vx-danger-ic">'+icon('trash-2')+'</span><span>'+(isChannel?'حذف کانال':'حذف گروه')+'</span></button></div>';

    body.innerHTML=html;
    var av=C.AvatarUploader.create({
      url:info.avatar,
      initial:(info.name||noun).charAt(0),
      onChange:function(v){ if(v) info.avatar=v; },
      upload:function(file){
        var s=svc(currentGid); if(!s) return Promise.reject(new Error('سرویس گروه در دسترس نیست'));
        return s.uploadAvatar(file).then(function(r){
          if(!r||!r.ok||!r.avatar) throw new Error((r&&r.error)||'بارگذاری نشد');
          info.avatar=r.avatar;
          /* آواتار در فهرست چت‌ها و هدر از state خوانده می‌شود؛ همان‌جا هم به‌روز شود. */
          try{
            var st=null; try { st=(typeof state!=='undefined')?state:(window.state||null); } catch(e){}
            var room=st&&st.rooms&&st.rooms[currentRid];
            if(room) room.avatar=r.avatar;
            if(typeof window.buildChatList==='function') window.buildChatList();
          }catch(e){}
          var t=Shared().toastMsg; if(t) t('تصویر به‌روز شد');
          return r.avatar;
        });
      }
    });
    var ab=av.querySelector('.gm-avatar');
    if(ab&&!info.avatar) ab.style.background=gradOf(n||noun);
    body.querySelector('#gm-avatar-host').appendChild(av);
    var bots=C.BotManager.create(currentGid,settings,function(list){ settings.bots=list; });
    body.querySelector('#gm-bots-host').appendChild(bots);
    var nameInput=body.querySelector('#gm-name'); nameInput.addEventListener('input',function(){ body.querySelector('#gm-name-count').textContent=nameInput.value.length+'/128'; });
    var descInput=body.querySelector('#gm-desc'); if(descInput){ var auto=function(){ descInput.style.height='auto'; descInput.style.height=Math.max(44,descInput.scrollHeight)+'px'; }; descInput.addEventListener('input',function(){ body.querySelector('#gm-desc-count').textContent=descInput.value.length+'/200'; auto(); }); requestAnimationFrame(auto); }
    body.querySelectorAll('[data-toggle]').forEach(function(lab){
      var inp=lab.querySelector('input'); if(!inp) return;
      inp.addEventListener('change',function(){ settings[lab.dataset.toggle]=!!inp.checked; setDirty(true); });
    });
    paint(body);
    setDirty(false);
    body.scrollTop=0;
  }

  async function onClick(e){
    var b=e.target.closest('[data-act]'); if(!b)return; var act=b.dataset.act;
    if(act==='close'||act==='cancel'){ close(); return; }
    if(act==='save'){ await save(); return; }
    if(act==='permissions'){ var el=C.PermissionMatrix.create(settings.permissions||{},function(p){ settings.permissions=p; }); var card=h('<div class="vx-form-group"></div>'); card.appendChild(el); pushSub('مجوزها',card); return; }
    if(act==='admins'){ var a=document.createElement('div'); var list=settings.admins||[];
      if(!list.length) a.innerHTML='<div class="vx-form-group"><div class="vx-info-row"><div class="vx-info-main"><div class="vx-info-label">ادمینی ثبت نشده است</div></div></div></div>';
      list.forEach(function(x){ var r=h(row({act:'admin-edit',label:esc(x.displayName||x.username),sub:'@'+esc(x.username)})); r.dataset.username=x.username; a.appendChild(r); });
      pushSub('ادمین‌ها',a); return; }
    if(act==='admin-edit'){ var res=await C.AdminRightsPanel.open({name:b.dataset.username,perms:(settings.admins||[]).find(function(x){return x.username===b.dataset.username;})||{}}); if(res) (Shared().toastMsg||function(){})('ذخیره شد'); return; }
    if(act==='invites'){ C.InviteLinkManager.open(currentGid); return; }
    if(act==='members'){ C.MemberList.open(currentGid); return; }
    if(act==='log'){ C.AdminLog.open(currentGid); return; }
    if(act==='delete'){ var ok=await C.confirmModal({title:isChannel?'حذف کانال':'حذف گروه',text:'این عمل قابل بازگشت نیست.',ok:'حذف',danger:true}); if(ok){ var s=svc(currentGid); if(s) await s.destroy(); (Shared().toastMsg||function(){})('حذف شد'); close(); } return; }
  }

  async function save(){
    var s=svc(currentGid); if(!s){ (Shared().toastMsg||alert)('سرویس گروه در دسترس نیست'); return; }
    var name=(panel.querySelector('#gm-name')||{}).value||''; name=name.trim();
    if(name.length<1||name.length>128){ (Shared().toastMsg||alert)('نام '+(isChannel?'کانال':'گروه')+' الزامی است (۱ تا ۱۲۸ کاراکتر)'); return; }
    var desc=(panel.querySelector('#gm-desc')||{}).value||'';
    try{
      await s.updateInfo({name:name,description:desc});
      await s.updateSettings({historyVisible:settings.historyVisible!==false,topics:settings.topics!==false,reactions:settings.reactions,welcome:settings.welcome,permissions:settings.permissions,bots:settings.bots,signMessages:settings.signMessages,restrictSaving:settings.restrictSaving,autoTranslate:settings.autoTranslate});
      (Shared().toastMsg||function(){})('ذخیره شد');
      close(true);
    }catch(e){ (Shared().toastMsg||alert)(e.message||'خطا در ذخیره'); }
  }
  /* Closing returns to the info page, which stayed open underneath all along:
     the management page is a drill-down, not a replacement. Saving also tells
     the info page to re-read, so the new name is what the user lands on. */
  function close(refresh){
    if(!panel) return;
    var rid=currentRid, el=panel, bd=backdrop;
    panel=null; backdrop=null;
    document.removeEventListener('keydown', onDocKey, true);
    el.classList.remove('is-open'); bd.classList.remove('is-open');
    setTimeout(function(){ el.remove(); bd.remove(); },260);
    if(refresh) setTimeout(function(){ if(window.VXGroupInfo&&VXGroupInfo.open) VXGroupInfo.open(rid); },300);
  }
  /* Escape belongs to this page while it is open; a sheet opened from here owns
     the key first, and the info page underneath must not close (group-info.js
     asks isOpen() before it acts). */
  function onDocKey(e){
    if(e.key!=='Escape'||!panel) return;
    if(document.querySelector('.gm-sheet.is-open, .tg-modal, .vx-modal-root.is-open')) return;
    e.preventDefault(); e.stopPropagation();
    var sub=panel.querySelector('.gm-sub');
    if(sub){ hideSub(sub); return; }
    close();
  }
  /** @param {string} rid @param {'group'|'channel'} type @param {string} [sub] */
  async function open(rid,type,sub){
    ensure(); currentRid=rid; currentGid=rid.replace(/^group:/,''); isChannel=type==='channel';
    panel.dataset.entityType = isChannel ? 'channel' : 'group';
    document.addEventListener('keydown', onDocKey, true);
    backdrop.classList.add('is-open'); panel.classList.add('is-open');
    var s=svc(currentGid);
    try{
      var d=await s.getInfo(); info=d.info||{}; settings=Object.assign({},d.settings||{});
      if(!settings.reactions) settings.reactions={mode:'all',set:[]};
      render();
      if(sub){ var rr=panel.querySelector('[data-act="'+sub+'"]'); if(rr) setTimeout(function(){ rr.click(); },180); }
    }
    catch(e){ panel.querySelector('#gm-body').innerHTML='<div class="vx-form-group"><div class="vx-info-row"><div class="vx-info-main"><div class="vx-info-value" style="color:var(--danger)">'+esc(e.message||'خطا')+'</div></div></div></div>'; }
  }
  C.GroupManagementPanel={open:open,close:close,isOpen:function(){ return !!panel; }};
})();
