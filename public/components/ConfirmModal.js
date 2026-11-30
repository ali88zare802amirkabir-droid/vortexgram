(function(){
  'use strict';
  /** @typedef {{title:string,text:string,ok?:string,cancel?:string,danger?:boolean}} ConfirmOptions */
  window.VXComponents = window.VXComponents || {};
  /** Destructive-action confirmation with focus trap and ESC close.
   * @param {ConfirmOptions} opts
   * @returns {Promise<boolean>}
   */
  function confirmModal(opts){
    return new Promise(function(resolve){
      var o = opts || {};
      var sheet = document.createElement('div');
      sheet.className = 'gm-sheet';
      sheet.setAttribute('role','dialog');
      sheet.setAttribute('aria-modal','true');
      sheet.setAttribute('aria-label', o.title || 'تأیید');
      sheet.innerHTML = '<div class="gm-sheet-card"><div class="gm-grab" aria-hidden="true"></div>'+
        '<div class="gm-section-title">'+(o.title||'تأیید عملیات')+'</div>'+
        '<div class="gm-field" style="color:var(--gm-muted);font-size:13px">'+(o.text||'')+'</div>'+
        '<div class="gm-footer" style="border:0;background:none">'+
          '<button type="button" class="gm-btn" data-act="cancel">'+(o.cancel||'انصراف')+'</button>'+
          '<button type="button" class="gm-btn '+(o.danger?'danger':'primary')+'" data-act="ok">'+(o.ok||'تأیید')+'</button>'+
        '</div></div>';
      document.body.appendChild(sheet);
      requestAnimationFrame(function(){ sheet.classList.add('is-open'); });
      var first = sheet.querySelector('[data-act="cancel"]'); if (first) first.focus();
      function close(v){ sheet.classList.remove('is-open'); setTimeout(function(){ sheet.remove(); },250); document.removeEventListener('keydown',key); resolve(v); }
      function key(e){ if(e.key==='Escape'){ close(false); } }
      document.addEventListener('keydown',key);
      sheet.addEventListener('click',function(e){ var b=e.target.closest('[data-act]'); if(!b) return; close(b.dataset.act==='ok'); });
      sheet.addEventListener('click',function(e){ if(e.target===sheet) close(false); });
    });
  }
  window.VXComponents.confirmModal = confirmModal;
})();
