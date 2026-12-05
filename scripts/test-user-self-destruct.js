'use strict';
/* Feature 6 — real per-contact self-destruct timer. 1440x900 + 390x844. */
const path=require('path'), fs=require('fs'), http=require('http');
const {spawn}=require('child_process'), {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), PORT=3415, BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-sd-db.json'), OUT=path.join(root,'artifacts','screenshots','user');
let pass=0,fail=0;
const rec=(n,ok,d)=>{ if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}));}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}));} };
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
  fs.rmSync(DB,{force:true}); fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true}); fs.mkdirSync(OUT,{recursive:true});
  const child=await start();
  const A=await req('POST','/api/register',{username:'sd'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس تایمر'});
  const B=await req('POST','/api/register',{username:'sdb'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'دینا'});
  const at=A.json.token, an=A.json.me.username, bn=B.json.me.username;
  const initial=await req('GET','/api/user/'+bn+'/self-destruct',null,at);
  rec('initial-off',initial.json.seconds===0,{seconds:initial.json.seconds});
  const browser=await chromium.launch({channel:'chrome',headless:true}); const errors=[];
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
    await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:at,m:A.json.me});
    const p=await c.newPage(); p.on('pageerror',e=>errors.push(tag+': '+e.message));
    await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await wait(1100);
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(700);
    await p.evaluate(()=>{document.querySelectorAll('.tg-sheet-scrim').forEach(x=>x.remove());var b=document.querySelector('.tg-panel-new [data-act="more"]');if(b)b.click()}); await wait(400);
    const idx=await p.evaluate(()=>[...document.querySelectorAll('.vx-more-item')].findIndex(x=>x.textContent.includes('حذف خودکار')));
    rec('more-item-'+tag,idx>=0,{idx});
    await p.evaluate(i=>{var b=document.querySelectorAll('.vx-more-item')[i];if(b)b.click()},idx); await wait(300); await p.evaluate(()=>{var b=document.querySelector('.tg-dialog [data-sd="86400"]');if(b)b.click()}); await wait(350);
    const opts=await p.evaluate(()=>[...document.querySelectorAll('.gm-sheet [data-sd]')].map(x=>x.dataset.sd));
    rec('timer-options-'+tag,['0','86400','604800','2592000'].every(x=>opts.includes(x)),{opts});
    await p.screenshot({path:path.join(OUT,'self-destruct-sheet-'+tag+'.png')});
    await p.evaluate(()=>{var b=document.querySelector('.gm-sheet [data-sd="86400"]');if(b)b.click()}); await wait(800);
    const set=await req('GET','/api/user/'+bn+'/self-destruct',null,at);
    rec('timer-set-'+tag,set.json.seconds===86400,{seconds:set.json.seconds});
    const row=await p.evaluate(()=>{var t=document.getElementById('toast');return !!t&&/تایمر|تنظیم/.test(t.textContent||'');});
    rec('timer-row-'+tag,row,{});
    // turn off through the real endpoint
    await p.evaluate(()=>{document.querySelectorAll('.tg-sheet-scrim').forEach(x=>x.remove());var b=document.querySelector('.tg-panel-new [data-act="more"]');if(b)b.click()}); await wait(400);
    const idx2=await p.evaluate(()=>[...document.querySelectorAll('.vx-more-item')].findIndex(x=>x.textContent.includes('حذف خودکار')));
    await p.evaluate(i=>{var b=document.querySelectorAll('.vx-more-item')[i];if(b)b.click()},idx2); await wait(300); await p.evaluate(()=>{var b=document.querySelector('.tg-dialog [data-sd="0"]');if(b)b.click()}); await wait(350);
    await p.evaluate(()=>{var b=document.querySelector('.gm-sheet [data-sd="0"]');if(b)b.click()}); await wait(700);
    const off=await req('GET','/api/user/'+bn+'/self-destruct',null,at);
    rec('timer-off-'+tag,off.json.seconds===0,{seconds:off.json.seconds});
    await c.close();
  }
  rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
  await browser.close(); child.kill();
  console.log('SUMMARY '+pass+' / '+(pass+fail)); if(fail) process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
