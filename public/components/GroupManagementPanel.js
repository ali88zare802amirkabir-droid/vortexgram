(function(){
  'use strict';
  var C = window.VXComponents = window.VXComponents || {};
  var Shared = function(){ return window.VXShared || {}; };
  var panel=null, backdrop=null, currentRid=null, currentGid=null, isChannel=false, info={}, settings={};

  function svc(gid){ var s=window.VXGroupSettings&&window.VXGroupSettings._svc; if(s&&window.VXGroupSettings._S) window.VXGroupSettings._S.gid=gid; return s; }
  function h(html){ var d=document.createElement('div'); d.innerHTML=html.trim(); return d.firstChild; }
  function icon(name){ return '<svg class="icon vx-ic" aria-hidden="true"><use href="#vxi-'+(name||'more-h')+'"></use></svg>'; }
  function row(opts){ var a=opts.static?'':' data-act="'+opts.act+'"'; return '<div class="gm-row"'+a+(opts.mod?' data-mod="'+opts.mod+'"':'')+'><div class="gm-row-main"><div class="gm-row-label">'+opts.label+(opts.badge?' <span class="gm-badge">'+opts.badge+'</span>':'')+'</div>'+(opts.sub?'<div class="gm-row-sub">'+opts.sub+'</div>':'')+'</div>'+(opts.right||'')+'</div>'; }
  function toggle(key,on){ return '<div class="gm-toggle'+(on?' on':'')+'" data-toggle="'+key+'" role="switch" aria-checked="'+(on?'true':'false')+'" tabindex="0"></div>'; }

  function ensure(){
    if(panel) return;
    backdrop=h('<div class="gm-backdrop"></div>');
    panel=h('<div class="gm-panel" role="dialog" aria-modal="true" aria-label="مدیریت گروه"><div class="gm-topbar"><button class="gm-iconbtn" data-act="close" aria-label="بازگشت">'+icon('back')+'</button><div class="gm-topbar-title">ویرایش گروه</div></div><div class="gm-scroll" id="gm-body"></div><button type="button" class="gm-save" data-act="save" aria-label="ذخیره" title="ذخیره">'+icon('check')+'</button></div>');
    document.body.appendChild(backdrop); document.body.appendChild(panel);
    backdrop.addEventListener('click',close);
    panel.addEventListener('click',onClick);
    /* Telegram shows the round Save (check) button only once something changed. */
    panel.addEventListener('input',function(){ setDirty(true); });
    panel.addEventListener('change',function(){ setDirty(true); });
    panel.addEventListener('keydown',function(e){ if(e.key==='Escape'){ var sub=panel.querySelector('.gm-sub.is-open'); if(sub){sub.remove();e.stopPropagation();} else close(); } });
  }
  function setDirty(on){
    if(!panel) return;
    var b=panel.querySelector('.gm-save'); if(!b) return;
    b.classList.toggle('is-visible', !!on); b.disabled = !on;
  }
  function pushSub(title, el){
    var sub=h('<div class="gm-sub"><div class="gm-topbar"><button class="gm-iconbtn" data-act="sub-close" aria-label="بازگشت">'+icon('back')+'</button><div class="gm-topbar-title">'+title+'</div></div><div class="gm-scroll"></div></div>');
    sub.querySelector('.gm-scroll').appendChild(el);
    sub.querySelector('[data-act="sub-close"]').onclick=function(){ sub.remove(); };
    panel.appendChild(sub); requestAnimationFrame(function(){ sub.classList.add('is-open'); });
  }
  function render(){
    var body=panel.querySelector('#gm-body');
    var n=String(info.name||''); var desc=String(info.description||'');
    var html='';
    html+='<div id="gm-avatar-host"></div>';
    html+='<div class="gm-card"><div class="gm-field"><div class="gm-field-label">نام گروه</div><input class="gm-input" id="gm-name" maxlength="128" value="'+n.replace(/"/g,'&quot;')+'"><div class="gm-counter" id="gm-name-count">'+n.length+'/128</div></div>'+
      '<div class="gm-field"><div class="gm-field-label">توضیحات</div><textarea class="gm-textarea" id="gm-desc" placeholder="توضیحات اختیاری">'+desc.replace(/</g,'&lt;')+'</textarea></div></div>';
    html+='<div class="gm-section-title">نوع و دسترسی</div><div class="gm-card">';
    html+=row({act:'visibility',label:(isChannel?'نوع کانال':'نوع گروه'),right:'<span class="gm-value">'+(info.visibility==='public'?'عمومی':'خصوصی')+'</span>'});
    html+=row({act:'history',label:(isChannel?'تاریخچه پیام برای مشترکین جدید':'تاریخچه پیام برای اعضای جدید'),right:'<span class="gm-value">'+(settings.historyVisible===false?'پنهان':'قابل مشاهده')+'</span>'});
    if(!isChannel) html+=row({act:'topics',label:'تاپیکها (حالت انجمن)',right:toggle('topics',settings.topics!==false)});
    html+='</div>';
    var reactMode=(settings.reactions&&settings.reactions.mode)||'all';
    var reactLabel=reactMode==='all'?'همه':reactMode==='none'?'هیچ':(function(){var n=(settings.reactions&&settings.reactions.set||[]).length;var f=Shared()._faNum;return (typeof f==='function'?f(n):String(n))+' واکنش';})();
    html+='<div class="gm-section-title">مجوزها و دسترسی</div><div class="gm-card">';
    html+=row({act:'reactions',label:'واکنشها',right:'<span class="gm-value">'+reactLabel+'</span>'});
    if(!isChannel) html+=row({act:'welcome',label:'پیام خوشآمد',right:toggle('welcome',!!settings.welcome)});
    html+=row({act:'permissions',label:'مجوزها',sub:'ماتریس مجوزها',badge:'14/15'});
    html+=row({act:'invites',label:'لینکهای دعوت',badge:String((settings.inviteLinks||[]).length||0)});
    html+=row({act:'admins',label:'ادمینها',badge:String((settings.admins||[]).length||0)});
    if(!isChannel) html+=row({act:'members',label:'اعضا',badge:String(info.membersCount||0)});
    html+=row({act:'log',label:'اقدامات اخیر'});
    html+='</div>';
    if(isChannel){
      html+='<div class="gm-section-title">تنظیمات کانال</div><div class="gm-card">';
      html+=row({act:'sign',label:'امضای پیامها',right:toggle('signMessages',!!settings.signMessages)});
      html+=row({act:'restrict',label:'محدود کردن ذخیره محتوا',right:toggle('restrictSaving',!!settings.restrictSaving)});
      html+=row({act:'discussion',label:'گروه گفتگو',sub:settings.discussionGroupId?'متصل':'متصل نیست',static:true});
      html+=row({act:'postHistory',label:'تاریخچه پستها',sub:settings.postHistory==='hidden'?'پنهان':'قابل مشاهده',static:true});
      html+=row({act:'translate',label:'ترجمه خودکار',right:toggle('autoTranslate',!!settings.autoTranslate)});
      html+=row({act:'subscribers',label:'مشترکین',badge:String(info.subscribersCount||0),static:true});
      html+='</div>';
    }
    html+='<div id="gm-bots-host"></div>';
    html+='<div class="gm-card">'+row({act:'delete',label:isChannel?'حذف کانال':'حذف گروه',mod:'danger'})+'</div>';
    body.innerHTML=html;
    var av=C.AvatarUploader.create({
      url:info.avatar,
      initial:(info.name||'G').charAt(0),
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
    body.querySelector('#gm-avatar-host').appendChild(av);
    body.querySelector('#gm-bots-host').appendChild(C.BotManager.create(currentGid,settings,function(bots){ settings.bots=bots; }));
    var nameInput=body.querySelector('#gm-name'); nameInput.addEventListener('input',function(){ body.querySelector('#gm-name-count').textContent=nameInput.value.length+'/128'; });
    body.querySelectorAll('[data-toggle]').forEach(function(t){ t.addEventListener('click',function(){ var k=t.dataset.toggle; var on=!t.classList.contains('on'); t.classList.toggle('on',on); t.setAttribute('aria-checked',on?'true':'false'); settings[k]=on; setDirty(true); }); t.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); t.click(); } }); });
    setDirty(false);
  }

  async function onClick(e){
    var b=e.target.closest('[data-act]'); if(!b)return; var act=b.dataset.act;
    if(act==='close'||act==='cancel'){ close(); return; }
    if(act==='save'){ await save(); return; }
    if(act==='permissions'){ var el=C.PermissionMatrix.create(settings.permissions||{},function(p){ settings.permissions=p; }); var card=h('<div class="gm-card"></div>'); card.appendChild(el); pushSub('مجوزها',card); return; }
    if(act==='admins'){ var a=document.createElement('div'); a.innerHTML='<div class="gm-field" style="color:var(--gm-muted)">برای ویرایش حقوق ادمین، روی نام ادمین بزنید.</div>'; var list=settings.admins||[]; list.forEach(function(x){ var r=h(row({act:'admin-edit',label:String(x.displayName||x.username),sub:'@'+x.username})); r.dataset.username=x.username; a.appendChild(r); }); pushSub('ادمینها',a); return; }
    if(act==='admin-edit'){ var res=await C.AdminRightsPanel.open({name:b.dataset.username,perms:(settings.admins||[]).find(function(x){return x.username===b.dataset.username;})||{}}); if(res) (Shared().toastMsg||function(){})('ذخیره شد'); return; }
    if(act==='invites'){ C.InviteLinkManager.open(currentGid); return; }
    if(act==='members'){ C.MemberList.open(currentGid); return; }
    if(act==='log'){ C.AdminLog.open(currentGid); return; }
    if(act==='delete'){ var ok=await C.confirmModal({title:isChannel?'حذف کانال':'حذف گروه',text:'این عمل قابل بازگشت نیست.',ok:'حذف',danger:true}); if(ok){ var s=svc(currentGid); if(s) await s.destroy(); (Shared().toastMsg||function(){})('حذف شد'); close(); } return; }
  }

  async function save(){
    var s=svc(currentGid); if(!s){ (Shared().toastMsg||alert)('سرویس گروه در دسترس نیست'); return; }
    var name=(panel.querySelector('#gm-name')||{}).value||''; name=name.trim();
    if(name.length<1||name.length>128){ (Shared().toastMsg||alert)('نام گروه الزامی است (۱ تا ۱۲۸ کاراکتر)'); return; }
    var desc=(panel.querySelector('#gm-desc')||{}).value||'';
    try{
      await s.updateInfo({name:name,description:desc});
      await s.updateSettings({historyVisible:settings.historyVisible!==false,topics:settings.topics!==false,reactions:settings.reactions,welcome:settings.welcome,permissions:settings.permissions,bots:settings.bots,signMessages:settings.signMessages,restrictSaving:settings.restrictSaving,autoTranslate:settings.autoTranslate});
      (Shared().toastMsg||function(){})('ذخیره شد'); close();
    }catch(e){ (Shared().toastMsg||alert)(e.message||'خطا در ذخیره'); }
  }
  function close(){ if(!panel)return; panel.classList.remove('is-open'); backdrop.classList.remove('is-open'); setTimeout(function(){ panel.remove(); backdrop.remove(); panel=null; backdrop=null; },250); }
  /** @param {string} rid @param {'group'|'channel'} type @param {string} [sub] */
  async function open(rid,type,sub){
    ensure(); currentRid=rid; currentGid=rid.replace(/^group:/,''); isChannel=type==='channel';
    panel.dataset.entityType = isChannel ? 'channel' : 'group';
    panel.querySelector('.gm-topbar-title').textContent=isChannel?'ویرایش کانال':'ویرایش گروه';
    backdrop.classList.add('is-open'); panel.classList.add('is-open');
    var s=svc(currentGid);
    try{ var d=await s.getInfo(); info=d.info||{}; settings=Object.assign({},d.settings||{}); if(!settings.reactions) settings.reactions={mode:'all',set:[]}; render();
      if(sub){ var row=panel.querySelector('.gm-panel [data-act="'+sub+'"]')||panel.querySelector('[data-act="'+sub+'"]'); if(row) setTimeout(function(){ row.click(); },180); }
    }
    catch(e){ panel.querySelector('#gm-body').innerHTML='<div class="gm-field" style="color:#ff6b7a">'+(e.message||'خطا')+'</div>'; }
  }
  C.GroupManagementPanel={open:open,close:close};
})();
