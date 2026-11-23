'use strict';
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const results = [];
function rec(n,p,a){results.push({name:n,pass:!!p,actual:a});console.log(`[${p?'PASS':'FAIL'}] ${n}`+(a!==undefined?' '+JSON.stringify(a).slice(0,300):''));}
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true});
  const c=await b.newContext({viewport:{width:1100,height:800}});
  const p=await c.newPage();
  await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(1400);
  for(const state of ['idle','call','draft','upload']){
    const r=await p.evaluate(async(s)=>{
      document.getElementById('toast').innerHTML='';
      if(typeof CALL!=='undefined'){CALL.active=false;CALL.connecting=false;}
      const ci=document.getElementById('composer-input'); if(ci)ci.value='';
      document.getElementById('upload-bar').classList.add('hidden');
      document.querySelectorAll('.attach-send-progress').forEach(x=>x.classList.add('hidden'));
      window.__reloaded=false;
      if(s==='call'){CALL.active=true;}
      if(s==='draft'){ci.value='پیام ناتمام';}
      if(s==='upload'){document.getElementById('upload-bar').classList.remove('hidden');}
      window.VXUpdateReady(()=>{window.__reloaded=true;});
      const toast=document.getElementById('vx-update-toast');
      return {reloaded:window.__reloaded,busy:window.VXUpdateBusy(),toast:!!toast,btn:toast?toast.querySelector('button').textContent.trim():null};
    },state);
    const expectedReload=state==='idle';
    rec('sw-update-'+state, r.reloaded===expectedReload && r.toast===!expectedReload && (!r.toast||/بارگذاری مجدد/.test(r.btn)), r);
  }
  // clicking the toast button performs the reload callback
  const clicked=await p.evaluate(()=>{const t=document.getElementById('vx-update-toast');if(!t)return false;t.querySelector('button').click();return window.__reloaded===true;});
  rec('sw-update-toast-action',clicked,{clicked});
  await b.close();
  console.log('SUMMARY',results.filter(r=>r.pass).length,'/',results.length);
  require('fs').writeFileSync('docs/sw-update-results.json',JSON.stringify(results,null,2),'utf8');
})().catch(e=>{console.error(e);process.exit(1)});
