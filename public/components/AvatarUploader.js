(function(){
  'use strict';
  var C = window.VXComponents = window.VXComponents || {};
  /** Circular avatar field with gallery/camera picker and remove.
   * @param {{url?:string,initial?:string,onChange?:(dataUrl:string|null)=>void}} opts
   * @returns {HTMLElement & {getValue:()=>string|null}}
   */
  function create(opts){
    var o=opts||{}; var value=o.url||null;
    var wrap=document.createElement('div'); wrap.className='gm-hero';
    var btn=document.createElement('button'); btn.type='button'; btn.className='gm-avatar'; btn.setAttribute('aria-label','تغییر تصویر');
    btn.innerHTML = value?('<img src="'+String(value).replace(/"/g,'&quot;')+'" alt="">'):String(o.initial||'G');
    var actions=document.createElement('div'); actions.className='gm-chips'; actions.style.justifyContent='center';
    actions.innerHTML='<button type="button" class="gm-chip" data-a="gallery">گالری</button><button type="button" class="gm-chip" data-a="camera">دوربین</button><button type="button" class="gm-chip" data-a="remove">حذف</button>';
    var gal=document.createElement('input'); gal.type='file'; gal.accept='image/*'; gal.style.display='none';
    var cam=document.createElement('input'); cam.type='file'; cam.accept='image/*'; cam.setAttribute('capture','environment'); cam.style.display='none';
    wrap.appendChild(btn); wrap.appendChild(actions); wrap.appendChild(gal); wrap.appendChild(cam);
    function set(v){ value=v; btn.innerHTML = v?('<img src="'+String(v).replace(/"/g,'&quot;')+'" alt="">'):String(o.initial||'G'); if(o.onChange) o.onChange(v); }
    btn.addEventListener('click',function(){ gal.click(); });
    actions.addEventListener('click',function(e){ var b=e.target.closest('[data-a]'); if(!b)return; if(b.dataset.a==='gallery') gal.click(); if(b.dataset.a==='camera') cam.click(); if(b.dataset.a==='remove') set(null); });
    function pick(input){ input.addEventListener('change',function(){ var f=input.files&&input.files[0]; if(!f)return; var r=new FileReader(); r.onload=function(){ set(String(r.result)); }; r.readAsDataURL(f); input.value=''; }); }
    pick(gal); pick(cam);
    wrap.getValue=function(){ return value; };
    return wrap;
  }
  C.AvatarUploader = { create:create };
})();
