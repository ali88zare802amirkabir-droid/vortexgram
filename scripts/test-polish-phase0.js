'use strict';
/* Phase 0 — tab overflow, bidi rows, alignment (1440x900 + 390x844). */
const path=require('path'),fs=require('fs'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=3423,BASE='http://127.0.0.1:'+PORT,DB=path.join(root,'.tmp-polish0-db.json');
let pass=0,fail=0;const rec=(n,ok,d)=>{if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}))}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}))}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});const child=await start();
const A=await req('POST','/api/register',{username:'pz'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس پالیش'});
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
 const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
 await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(tag+': '+e.message));await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
 await p.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(700);
 const tabs=await p.evaluate(()=>{const t=document.querySelector('.vx-tabs');const cs=getComputedStyle(t);return {snap:cs.scrollSnapType,behavior:cs.scrollBehavior,scrollable:t.classList.contains('is-scrollable'),overflow:t.scrollWidth-t.clientWidth,mask:cs.maskImage||cs.webkitMaskImage}});
 rec('tabs-snap-'+tag,/\bx\b/.test(tabs.snap),{snap:tabs.snap});
 rec('tabs-smooth-'+tag,tabs.behavior==='smooth',{behavior:tabs.behavior});
 rec('tabs-fade-class-'+tag,tabs.overflow>1?tabs.scrollable:!tabs.scrollable,{scrollable:tabs.scrollable,overflow:tabs.overflow});
 rec('tabs-mask-'+tag,tabs.overflow>1?(tabs.mask.includes('gradient')):true,{mask:(tabs.mask||'').slice(0,40)});
 await p.evaluate(()=>{const ts=[...document.querySelectorAll('.vx-tab')];const t=ts[ts.length-1];if(t)t.click()});await wait(700);
 const fit=await p.evaluate(()=>{const bar=document.querySelector('.vx-tabs').getBoundingClientRect();const a=document.querySelector('.vx-tab.active').getBoundingClientRect();return {inside:a.left>=bar.left-2&&a.right<=bar.right+2,label:document.querySelector('.vx-tab.active').textContent.trim()}});
 rec('active-tab-in-view-'+tag,fit.inside,fit);
 const bidi=await p.evaluate(()=>{const b=document.querySelector('.vx-info-value bdi');if(!b)return null;const cs=getComputedStyle(b);return {dir:cs.direction,ubi:cs.unicodeBidi}});
 rec('bidi-isolated-'+tag,!!(bidi&&bidi.dir==='ltr'&&bidi.ubi==='isolate'),bidi);
 const heights=await p.evaluate(()=>[...document.querySelectorAll('.vx-info-row')].map(r=>Math.round(r.getBoundingClientRect().height)));
 rec('rows-equal-'+tag,heights.length>=1&&Math.max(...heights)-Math.min(...heights)<=2,{heights});
 await p.evaluate(()=>{const b=[...document.querySelectorAll('[data-copy]')].find(x=>x.textContent.includes('نام کاربری'));if(b)b.click()});await wait(120);
 rec('copy-flash-'+tag,await p.evaluate(()=>!!document.querySelector('.vx-copy-flash')),{});
 await c.close();
}
// reduced motion
const rc=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'fa-IR',colorScheme:'dark'});
await rc.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
const rp=await rc.newPage();await rp.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1100);await rp.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(600);
rec('reduced-motion-tabs',await rp.evaluate(()=>getComputedStyle(document.querySelector('.vx-tabs')).scrollBehavior)==='auto',{});
await rc.close();
rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
await browser.close();child.kill();console.log('SUMMARY '+pass+' / '+(pass+fail));if(fail)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
