(function(){
  'use strict';
  var C = window.VXComponents = window.VXComponents || {};
  /** Circular avatar field. Tapping it always opens the same crop/zoom/rotate
   * editor Telegram uses, then hands the cropped square to `upload` (or emits a
   * data URL when no uploader is given).
   * @param {{url?:string,initial?:string,onChange?:(value:string|null)=>void,upload?:(file:File)=>Promise<string>}} opts
   * @returns {HTMLElement & {getValue:()=>string|null}}
   */
  function create(opts){
    var o=opts||{}; var value=o.url||null;
    var wrap=document.createElement('div'); wrap.className='gm-hero';
    var btn=document.createElement('button'); btn.type='button'; btn.className='gm-avatar'; btn.setAttribute('aria-label','تغییر تصویر');
    var gal=document.createElement('input'); gal.type='file'; gal.accept='image/jpeg,image/png,image/webp,image/gif'; gal.style.display='none';
    wrap.appendChild(btn); wrap.appendChild(gal);
    function html(v){ return v?('<img src="'+String(v).replace(/"/g,'&quot;')+'" alt="">'):String(o.initial||'G'); }
    function set(v){ value=v; btn.innerHTML=html(v); if(o.onChange) o.onChange(v); }
    btn.innerHTML=html(value);

    function toFile(blob,name){ try { return new File([blob], name||'avatar.png', { type: blob.type||'image/png' }); } catch(e){ return blob; } }
    function apply(file){
      if(!file) return;
      var finish=function(f){
        if(!f) return;
        if(o.upload){
          btn.classList.add('is-uploading');
          o.upload(f).then(function(url){
            btn.classList.remove('is-uploading');
            if(url) set(url);
          }).catch(function(e){
            btn.classList.remove('is-uploading');
            var t=window.VXShared&&window.VXShared.toastMsg; if(t) t((e&&e.message)||'بارگذاری تصویر انجام نشد');
          });
          return;
        }
        var r=new FileReader(); r.onload=function(){ set(String(r.result)); }; r.readAsDataURL(f);
      };
      if(typeof window.openAvatarCrop==='function'){
        window.openAvatarCrop(file,function(blob,name){ finish(toFile(blob,name)); });
      } else finish(file);
    }

    btn.addEventListener('click',function(){ gal.click(); });
    gal.addEventListener('change',function(){ var f=gal.files&&gal.files[0]; gal.value=''; apply(f); });
    wrap.getValue=function(){ return value; };
    return wrap;
  }
  C.AvatarUploader = { create:create };
})();
