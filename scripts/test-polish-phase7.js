'use strict';
/* Phase 7 — contrast, 44px targets, focus rings, focus trap, reduced motion. */
const path=require('path'),fs=require('fs'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=3430,BASE='http://127.0.0.1:'+PORT,DB=path.join(root,'.tmp-polish7-db.json');
let pass=0,fail=0;const rec=(n,ok,d)=>{if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}))}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}))}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
function lum(rgb){const c=rgb.match(/[\d.]+/g).slice(0,3).map(v=>{v=+v/255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*c[0]+.7152*c[1]+.0722*c[2]}
function contrast(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});const child=await start();
const A=await req('POST','/api/register',{username:'p7'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس دسترس'});
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
 const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
 await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(tag+': '+e.message));await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
 await p.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(650);
 const sizes=await p.evaluate(()=>[...document.querySelectorAll('.vx-topbar-btn,.vx-action-card,.vx-tab')].map(x=>Math.min(x.getBoundingClientRect().width,x.getBoundingClientRect().height)));
 rec('touch-targets-'+tag,sizes.every(x=>x>=44),{min:Math.min(...sizes)});
 const col=await p.evaluate(()=>{const v=document.querySelector('.vx-info-value');const c=document.querySelector('.vx-card');return {fg:getComputedStyle(v).color,bg:getComputedStyle(c).backgroundColor}});
 const ratio=contrast(col.fg,col.bg);
 rec('contrast-'+tag,ratio>=4.5,{fg:col.fg,bg:col.bg,ratio:+ratio.toFixed(2)});
 // focus ring via keyboard
 await p.keyboard.press('Tab');await wait(120);
 const focus=await p.evaluate(()=>{const e=document.activeElement;return {tag:e.tagName,outline:getComputedStyle(e).outlineWidth,style:getComputedStyle(e).outlineStyle}});
 rec('focus-ring-'+tag,focus.style!=='none'&&parseFloat(focus.outline)>=2,focus);
 // sheet focus trap
 await p.evaluate(()=>{var b=document.querySelector('.tg-panel-new [data-act="edit"]');if(b)b.click()});await wait(500);
 const trap=await p.evaluate(()=>{const s=document.querySelector('.vx-user-sheet.is-open');if(!s)return null;const f=[...s.querySelectorAll('button,input,textarea')].filter(x=>!x.disabled&&x.offsetParent!==null);if(!f.length)return null;f[f.length-1].focus();return {n:f.length,last:document.activeElement===f[f.length-1],active:document.activeElement.tagName+'.'+document.activeElement.className}});
 await p.keyboard.press('Tab');await wait(100);
 const wrapped=await p.evaluate(()=>{const s=document.querySelector('.vx-user-sheet.is-open');const f=[...s.querySelectorAll('button,input,textarea')].filter(x=>!x.disabled&&x.offsetParent!==null);return document.activeElement===f[0]});
 rec('focus-trap-'+tag,!!trap&&trap.last&&wrapped,{trap,wrapped});
 await c.close();
}
const rc=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'fa-IR',colorScheme:'dark'});
await rc.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
const rp=await rc.newPage();await rp.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1100);await rp.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(500);
const sh=await rp.evaluate(()=>{const d=document.createElement('div');d.className='vx-skel-tile';document.querySelector('.tg-panel-new').appendChild(d);const a=getComputedStyle(d,'::after').animationName;d.remove();return a});
rec('reduced-shimmer',sh==='none',{sh});
await rc.close();
rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
await browser.close();child.kill();console.log('SUMMARY '+pass+' / '+(pass+fail));if(fail)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});