'use strict';
/* Phase 3 — micro-interactions, sheet drag-dismiss, skeletons, haptics. */
const path=require('path'),fs=require('fs'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=3426,BASE='http://127.0.0.1:'+PORT,DB=path.join(root,'.tmp-polish3-db.json');
let pass=0,fail=0;const rec=(n,ok,d)=>{if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}))}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}))}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});const child=await start();
const A=await req('POST','/api/register',{username:'pm'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس میکرو'});
const B=await req('POST','/api/register',{username:'pb'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بابک میکرو'});
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
 const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
 await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');Object.defineProperty(Navigator.prototype,'vibrate',{configurable:true,value:function(){window.__vibes=(window.__vibes||0)+1;return true}});try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(tag+': '+e.message));await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
 await p.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(650);
 const spring=await p.evaluate(()=>getComputedStyle(document.querySelector('.vx-topbar-btn')).transitionTimingFunction);
 rec('spring-press-'+tag,spring.includes('cubic-bezier'),{spring:spring.slice(0,40)});
 const grad=await p.evaluate(()=>{const i=document.querySelector('.vx-toggle input');const u=document.querySelector('.vx-toggle-ui');return {checked:i?i.checked:false,img:u?getComputedStyle(u).backgroundImage:'none'}});
 rec('gradient-toggle-'+tag,!grad.checked||grad.img.includes('gradient'),{grad});
 const delays=await p.evaluate(()=>[...document.querySelectorAll('[data-stagger]')].slice(0,3).map(x=>x.style.animationDelay));
 rec('stagger-30ms-'+tag,delays[0]==='0ms'&&delays[1]==='30ms'&&delays[2]==='60ms',{delays});
 const sk=await p.evaluate(()=>{const d=document.createElement('div');d.className='vx-skel-tile';document.querySelector('.tg-panel-new').appendChild(d);const a=getComputedStyle(d,'::after').animationName;d.remove();return a});
 rec('skeleton-shimmer-'+tag,sk==='vx-shimmer-slide',{sk});
 // open mute sheet and check the open transition
 await p.evaluate(()=>{var b=document.querySelector('.vx-panel-new [data-act="mute"]')||document.querySelector('.tg-panel-new [data-act="mute"]');if(b)b.click()});await wait(450);
 const sheet=await p.evaluate(()=>{var s=document.querySelector('.vx-user-sheet.is-open .gm-sheet-card');if(!s)return null;var cs=getComputedStyle(s);return {filter:cs.filter,opacity:cs.opacity,transition:cs.transitionDuration,prop:cs.transitionProperty}});
 rec('sheet-open-'+tag,!!sheet&&sheet.filter==='none'&&sheet.opacity==='1',sheet||{});
 if(tag==='desktop'){
   await p.evaluate(()=>{document.querySelectorAll('.vx-user-sheet').forEach(x=>x.remove())});
   await p.evaluate(u=>window.VXUserInfo.open(u),B.json.me.username);await wait(600);
   await p.evaluate(()=>{var b=document.querySelector('.tg-panel-new [data-act="mute"]');if(b)b.click()});await wait(400);
   await p.evaluate(()=>{var b=document.querySelector('.vx-user-sheet [data-mute="1h"]');if(b)b.click()});await wait(600);
   const hv=await p.evaluate(()=>({vibes:window.__vibes||0,vtype:typeof navigator.vibrate,sheet:!!document.querySelector('.vx-user-sheet')}));
   console.log('[INFO] haptic',JSON.stringify(hv));
   rec('haptic-on-action',hv.vibes>0,hv);
 }
 if(tag==='mobile'){
   const box=await p.evaluate(()=>{var t=document.querySelector('.vx-user-sheet .gm-section-title');var r=t.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}});
   await p.mouse.move(box.x,box.y);await p.mouse.down();
   for(let i=1;i<=6;i++){await p.mouse.move(box.x,box.y+i*30);await wait(16)}
   await p.mouse.up();await wait(500);
   rec('sheet-drag-dismiss',await p.evaluate(()=>!document.querySelector('.vx-user-sheet.is-open')),{});
 }
 await c.close();
}
const rc=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'fa-IR',colorScheme:'dark'});
await rc.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
const rp=await rc.newPage();await rp.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1100);await rp.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(500);
const rm=await rp.evaluate(()=>{const d=document.createElement('div');d.className='vx-skel-tile';document.querySelector('.tg-panel-new').appendChild(d);const a=getComputedStyle(d).animationName;d.remove();return {shimmer:a,press:getComputedStyle(document.querySelector('.tg-panel-new .vx-topbar-btn')).transitionDuration,pressProp:getComputedStyle(document.querySelector('.tg-panel-new .vx-topbar-btn')).transitionProperty}});
rec('reduced-motion-micro',rm.shimmer==='none'&&rm.pressProp==='none',rm);
await rc.close();
rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
await browser.close();child.kill();console.log('SUMMARY '+pass+' / '+(pass+fail));if(fail)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
