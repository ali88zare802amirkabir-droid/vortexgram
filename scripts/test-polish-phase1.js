'use strict';
/* Phase 1 — live hero, sampled colour, collapse-on-scroll. */
const path=require('path'),fs=require('fs'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=3424,BASE='http://127.0.0.1:'+PORT,DB=path.join(root,'.tmp-polish1-db.json');
let pass=0,fail=0;const rec=(n,ok,d)=>{if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}))}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}))}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});const child=await start();
const A=await req('POST','/api/register',{username:'ph'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس هیرو'});
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
 const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
 await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(tag+': '+e.message));await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
 await p.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(700);
 const hero=await p.evaluate(()=>{const h=document.querySelector('.vx-hero');const av=document.querySelector('.vx-hero-av');const ring=document.querySelector('.vx-hero-av-ring');return {rgb:h.style.getPropertyValue('--vx-hero-rgb'),aura:!!h.querySelector('.vx-hero-aura'),av:Math.round(av.getBoundingClientRect().width),ringAnim:getComputedStyle(ring,'::before').animationName,dot:getComputedStyle(document.querySelector('.vx-online-dot')||document.createElement('i')).animationName}});
 rec('hero-rgb-'+tag,!!hero.rgb,{rgb:hero.rgb});
 rec('hero-aura-'+tag,hero.aura,{});
 rec('avatar-size-'+tag,hero.av===(w<500?112:128),{av:hero.av});
 rec('ring-spin-'+tag,hero.ringAnim==='vx-ring-spin',{ringAnim:hero.ringAnim});
 const scrollInfo=await p.evaluate(()=>{var s=document.querySelector('.vx-info-scroll');if(!s)return {max:0};s.scrollTop=s.scrollHeight;return {max:s.scrollHeight-s.clientHeight,top:s.scrollTop}});
 console.log('[INFO] scrollable-'+tag,JSON.stringify({max:scrollInfo.max}));
 await wait(450);
 const col=await p.evaluate(()=>{const pn=document.querySelector('.tg-panel-new');const sub=document.querySelector('.vx-topbar-sub');return {c:parseFloat(pn.style.getPropertyValue('--vx-c'))||0,op:parseFloat(getComputedStyle(sub).opacity)||0,tr:getComputedStyle(document.querySelector('.vx-hero-inner')).transform}});
 rec('collapse-var-'+tag,scrollInfo.max>0?col.c>0.1:true,{c:col.c,max:scrollInfo.max});
 rec('collapse-header-sub-'+tag,scrollInfo.max>0?col.op>0.1:true,{op:col.op});
 rec('collapse-transform-'+tag,scrollInfo.max>0?col.tr!=='none'&&col.tr!=='matrix(1, 0, 0, 1, 0, 0)':true,{tr:col.tr.slice(0,40)});
 await c.close();
}
const rc=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'fa-IR',colorScheme:'dark'});
await rc.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
const rp=await rc.newPage();await rp.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1100);await rp.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(500);
rec('reduced-ring',await rp.evaluate(()=>getComputedStyle(document.querySelector('.vx-hero-av-ring'),'::before').animationName)==='none',{});
await rc.close();
rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
await browser.close();child.kill();console.log('SUMMARY '+pass+' / '+(pass+fail));if(fail)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
