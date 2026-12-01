'use strict';
/* Phase 2 — glass depth tokens, light edges, pointer highlight. */
const path=require('path'),fs=require('fs'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=3425,BASE='http://127.0.0.1:'+PORT,DB=path.join(root,'.tmp-polish2-db.json');
let pass=0,fail=0;const rec=(n,ok,d)=>{if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}))}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}))}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});const child=await start();
const A=await req('POST','/api/register',{username:'pg'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس شیشه'});
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
 const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
 await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(tag+': '+e.message));await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
 await p.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(700);
 const glass=await p.evaluate(()=>{const card=document.querySelector('.vx-card');const cs=getComputedStyle(card);const pn=getComputedStyle(document.querySelector('.tg-panel-new'));return {blur:cs.backdropFilter||cs.webkitBackdropFilter,shadow:cs.boxShadow,border:cs.borderTopWidth,radius:pn.getPropertyValue('--vx-radius').trim(),edge:getComputedStyle(card,'::before').backgroundImage.slice(0,30)}});
 rec('glass-blur-'+tag,/blur/.test(glass.blur)&&/saturate/.test(glass.blur),{blur:glass.blur});
 rec('glass-shadow-'+tag,glass.shadow!=='none',{shadow:glass.shadow.slice(0,40)});
 rec('glass-border-'+tag,glass.border==='1px',{border:glass.border});
 rec('radius-token-'+tag,glass.radius==='16px',{radius:glass.radius});
 rec('light-edge-'+tag,glass.edge.includes('gradient'),{edge:glass.edge});
 const box=await p.evaluate(()=>{const r=document.querySelector('.vx-info-row').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}});
 await p.mouse.move(box.x,box.y);await wait(120);
 const hl=await p.evaluate(()=>{const r=document.querySelector('.vx-info-row');return {px:r.style.getPropertyValue('--vx-px'),py:r.style.getPropertyValue('--vx-py')}});
 rec('pointer-highlight-'+tag,!!hl.px&&!!hl.py,{px:hl.px,py:hl.py});
 await c.close();
}
rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
await browser.close();child.kill();console.log('SUMMARY '+pass+' / '+(pass+fail));if(fail)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
