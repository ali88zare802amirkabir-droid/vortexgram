(function(){
  'use strict';
  var C = window.VXComponents = window.VXComponents || {};
  function svc(gid){ var s=window.VXGroupSettings&&window.VXGroupSettings._svc; if(s&&window.VXGroupSettings._S) window.VXGroupSettings._S.gid=gid; return s; }
  /** Bot list + add/edit/remove inside a group/channel.
   * @param {string} gid @param {Object} settings @param {(bots:any[])=>void} onChange
   * @returns {HTMLElement}
   */
  function create(gid, settings, onChange){
    var bots = Array.isArray(settings.bots)?settings.bots.slice():[];
    var wrap=document.createElement('div');
    function commit(){ if(onChange) onChange(bots); var s=svc(gid); if(s&&s.updateSettings){ /* TODO: replace with POST /api/groups/:id/bots when backend lands */ s.updateSettings({bots:bots}).catch(function(){}); } render(); }
    function render(){
      wrap.innerHTML='<div class="gm-section-title">رباتها <span class="gm-badge">'+bots.length+'</span></div>'+
        '<div class="gm-card">'+ (bots.length?bots.map(function(b,i){ return '<div class="gm-row" data-i="'+i+'"><div class="gm-row-main"><div class="gm-row-label">'+String(b.name||b.username||'ربات')+'</div><div class="gm-row-sub" dir="ltr">@'+String(b.username||'')+'</div></div><button class="gm-iconbtn" data-act="edit" data-i="'+i+'" aria-label="ویرایش مجوزها">⚙</button><button class="gm-iconbtn gm-danger" data-act="remove" data-i="'+i+'" aria-label="حذف ربات">✕</button></div>'; }).join(''):'<div class="gm-field" style="color:var(--gm-muted)">رباتی اضافه نشده است.</div>')+'</div>'+
        '<button type="button" class="gm-btn" data-act="add" style="margin:0 14px 14px;width:calc(100% - 28px)">افزودن ربات</button>';
    }
    wrap.addEventListener('click',async function(e){
      var b=e.target.closest('[data-act]'); if(!b)return;
      if(b.dataset.act==='add'){
        var username=(window.VXShared.promptDialog)?await window.VXShared.promptDialog({title:'افزودن ربات',text:'نام کاربری ربات را وارد کنید (@bot)'}):window.prompt('نام کاربری ربات');
        if(!username)return; username=String(username).replace(/^@/,'');
        var r=await C.AdminRightsPanel.open({name:username,isBot:true,perms:{}});
        if(r) bots.push({username:username,name:username,perms:r.perms,title:r.title}); commit();
      }
      if(b.dataset.act==='edit'){
        var bot=bots[Number(b.dataset.i)]; if(!bot)return;
        var res=await C.AdminRightsPanel.open({name:bot.username,isBot:true,perms:bot.perms||{},title:bot.title||''});
        if(res){ bot.perms=res.perms; bot.title=res.title; commit(); }
      }
      if(b.dataset.act==='remove'){ bots.splice(Number(b.dataset.i),1); commit(); }
    });
    render();
    return wrap;
  }
  C.BotManager = { create:create };
})();
