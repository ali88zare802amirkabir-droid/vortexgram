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
      sheet.className = 'gm-sheet';
      sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true');
      sheet.setAttribute('aria-label', (o.isBot?'مجوزهای ربات':'حقوق ادمین')+': '+(o.name||''));
      var title = o.title || '';
      sheet.innerHTML = '<div class="gm-sheet-card"><div class="gm-grab" aria-hidden="true"></div>'+
        '<div class="gm-section-title">'+(o.isBot?'مجوزهای ربات':'حقوق ادمین')+'</div>'+
        '<div class="gm-field"><div class="gm-field-label">عنوان سفارشی</div><input class="gm-input" id="gm-adm-title" value="'+String(title).replace(/"/g,'&quot;')+'" placeholder="مثلاً مدیر گروه"></div>'+
        '<div id="gm-adm-perms"></div>'+
        '<div class="gm-footer" style="border:0;background:none">'+
          '<button type="button" class="gm-btn" data-act="cancel">انصراف</button>'+
          '<button type="button" class="gm-btn primary" data-act="save">ذخیره</button></div></div>';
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
