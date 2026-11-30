(function(){
  'use strict';
  var C = window.VXComponents = window.VXComponents || {};
  /** @typedef {Record<string,boolean>} Perms */
  /** @type {{key:string,label:string}[]} */
  var GROUP_KEYS = [
    {key:'sendMessages',label:'ارسال پیام'},
    {key:'sendMedia',label:'ارسال رسانه'},
    {key:'sendStickers',label:'استیکر و GIF'},
    {key:'sendPolls',label:'نظرسنجی'},
    {key:'embedLinks',label:'جاسازی پیوند'},
    {key:'changeInfo',label:'تغییر اطلاعات گروه'},
    {key:'addMembers',label:'افزودن اعضا'},
    {key:'pinMessages',label:'سنجاق پیام'}
  ];
  /** @type {{key:string,label:string}[]} */
  var BOT_KEYS = [
    {key:'readMessages',label:'خواندن پیامها'},
    {key:'sendMessages',label:'ارسال پیام'},
    {key:'manageTopics',label:'مدیریت تاپیکها'},
    {key:'deleteMessages',label:'حذف پیامها'},
    {key:'banMembers',label:'مسدود کردن اعضا'},
    {key:'inviteUsers',label:'دعوت کاربران'},
    {key:'pinMessages',label:'سنجاق پیام'},
    {key:'manageVideoChats',label:'مدیریت تماسها'},
    {key:'anonymousAdmin',label:'ادمین ناشناس'},
    {key:'manageGroup',label:'مدیریت گروه'}
  ];
  /** @param {Perms} perms @param {(perms:Perms)=>void} onChange @param {boolean} [isBot] @returns {HTMLElement} */
  function create(perms, onChange, isBot){
    var p = Object.assign({}, perms || {});
    var list = isBot ? BOT_KEYS : GROUP_KEYS;
    var wrap = document.createElement('div');
    wrap.className = 'gm-perm-grid';
    list.forEach(function(item){
      var lab = document.createElement('label');
      lab.className = 'gm-perm-item';
      lab.innerHTML = '<input type="checkbox" '+(p[item.key]!==false?'checked':'')+'><span>'+item.label+'</span>';
      var cb = lab.querySelector('input');
      cb.addEventListener('change',function(){ p[item.key] = cb.checked; if(onChange) onChange(p); });
      wrap.appendChild(lab);
    });
    wrap.__perms = function(){ return p; };
    return wrap;
  }
  C.PermissionMatrix = { create:create, GROUP_KEYS:GROUP_KEYS, BOT_KEYS:BOT_KEYS };
})();
