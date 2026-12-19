(function(){
  'use strict';
  var C = window.VXComponents = window.VXComponents || {};
  /** Reusable admin-rights sheet for humans and bots.
   * @param {{title?:string,name?:string,perms?:Object,isBot?:boolean,onSave?:(p:Object,title:string)=>void}} opts
   * @returns {Promise<{perms:Object,title:string}|null>}
   */
  function open(opts){
    return new Promise(function(resolve){
      var o = opts || {};
      var sheet = document.createElement('div');
      sheet.className = 'gm-sheet gm-sheet-centered vx-form-sheet';
      sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true');
      sheet.setAttribute('aria-label', (o.isBot?'مجوزهای ربات':'حقوق ادمین')+': '+(o.name||''));
      var title = o.title || '';
      sheet.innerHTML = '<div class="gm-sheet-card vx-form-card">'+
        '<div class="vx-form-toolbar">'+
          '<button type="button" class="gm-iconbtn" data-act="cancel" aria-label="بازگشت">→</button>'+
          '<div class="gm-topbar-title vx-form-title">'+(o.isBot?'مجوزهای ربات':'حقوق ادمین')+'</div>'+
          '<button type="button" class="vx-form-save" data-act="save">ذخیره</button></div>'+
        '<div class="vx-form-scroll">'+
          '<div class="vx-form-group"><div class="vx-form-field">'+
            '<label class="vx-form-label" for="gm-adm-title">عنوان سفارشی</label>'+
            '<div class="vx-fi-wrap"><input class="vx-fi" id="gm-adm-title" maxlength="64" value="'+String(title).replace(/"/g,'&quot;')+'" placeholder="مثلاً مدیر گروه"><span class="vx-form-counter">0/64</span></div>'+
            '<div class="vx-form-help">عنوانی که کنار نام '+(o.isBot?'ربات':'ادمین')+' نمایش داده می‌شود.</div>'+
          '</div></div>'+
          '<div class="vx-form-sec">مجوزها</div>'+
          '<div class="vx-form-group" id="gm-adm-perms"></div>'+
        '</div></div>';
      document.body.appendChild(sheet);
      requestAnimationFrame(function(){ sheet.classList.add('is-open'); });
      var matrix = C.PermissionMatrix.create(o.perms || {}, null, !!o.isBot);
      sheet.querySelector('#gm-adm-perms').appendChild(matrix);
      function close(v){ sheet.classList.remove('is-open'); setTimeout(function(){ sheet.remove(); },250); document.removeEventListener('keydown',key); resolve(v); }
      function key(e){ if(e.key==='Escape') close(null); }
      document.addEventListener('keydown',key);
      sheet.addEventListener('click',function(e){ if(e.target===sheet){ close(null); return; } var b=e.target.closest('[data-act]'); if(!b) return; if(b.dataset.act==='cancel') close(null); else { var t=sheet.querySelector('#gm-adm-title').value.trim(); close({perms:matrix.__perms(),title:t}); } });
    });
  }
  C.AdminRightsPanel = { open:open };
})();
