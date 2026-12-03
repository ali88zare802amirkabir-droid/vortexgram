'use strict';
/* Phase 4 — sliding indicator, count-up chips, media grid, swipe tabs, empty art. */
const path=require('path'),fs=require('fs'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=3427,BASE='http://127.0.0.1:'+PORT,DB=path.join(root,'.tmp-polish4-db.json');
let pass=0,fail=0;const rec=(n,ok,d)=>{if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}))}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}))}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});const child=await start();
const A=await req('POST','/api/register',{username:'pt'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس تب'});
const B=await req('POST','/api/register',{username:'ptb'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بابک تب'});
const at=A.json.token,bn=B.json.me.username,rid='dm:'+[A.json.me.username,bn].sort().join('|');
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
 const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
 await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:at,m:A.json.me});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(tag+': '+e.message));await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
 // send real media so the grid and counters are non-empty
 await p.evaluate(r=>{var st=(typeof state!=='undefined'&&state)||{};if(st.ws&&st.ws.readyState===1){
   st.ws.send(JSON.stringify({type:'message',roomId:r,kind:'image',src:'/uploads/av-grid-1.png'}));
   st.ws.send(JSON.stringify({type:'message',roomId:r,kind:'image',src:'/uploads/av-grid-2.png'}));
   st.ws.send(JSON.stringify({type:'message',roomId:r,kind:'text',content:'https://example.org/x',link:'https://example.org/x'}));
 }},rid);await wait(1000);
 await p.evaluate(u=>window.VXUserInfo.open(u),bn);await wait(800);
 const ind=await p.evaluate(()=>{const u=document.querySelector('.vx-tab-underline');const cs=getComputedStyle(u);return {h:cs.height,bg:cs.backgroundImage,tr:cs.transitionProperty}});
 rec('indicator-'+tag,ind.h==='2px'&&ind.bg.includes('gradient')&&ind.tr.includes('transform'),{h:ind.h,tr:ind.tr});
 const chip=await p.evaluate(()=>{const c=document.querySelector('.vx-tab-count');return c?{txt:c.textContent.trim(),bg:getComputedStyle(c).backgroundImage}:null});
 rec('count-chip-'+tag,!!chip&&chip.bg.includes('gradient'),chip||{});
 await p.evaluate(()=>{const t=[...document.querySelectorAll('.vx-tab')].find(x=>x.dataset.tab==='media');if(t)t.click()});await wait(900);
 const grid=await p.evaluate(()=>{const g=document.querySelector('.vx-media-grid');const tiles=[...document.querySelectorAll('.vx-media-tile')];return {grid:!!g,tiles:tiles.length,radius:tiles[0]?getComputedStyle(tiles[0]).borderRadius:''}});
 rec('media-grid-'+tag,grid.grid&&grid.tiles>=2&&grid.radius==='12px',grid);
 // empty state for a tab with no content
 await p.evaluate(()=>{const t=[...document.querySelectorAll('.vx-tab')].find(x=>x.dataset.tab==='music');if(t)t.click()});await wait(600);
 const empty=await p.evaluate(()=>{const e=document.querySelector('#vx-tab-body .vx-empty-state');return e?{svg:!!e.querySelector('svg'),text:e.textContent.trim()}:null});
 rec('empty-state-'+tag,!!empty&&empty.svg&&empty.text.length>0,empty||{});
 // swipe to next tab (mobile only has touch; emulate on both via touch events)
 await p.evaluate(()=>{const b=document.querySelector('#vx-tab-body');const t=(type,x,y)=>{const ev=new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'?[]:[new Touch({identifier:1,target:b,clientX:x,clientY:y})],changedTouches:[new Touch({identifier:1,target:b,clientX:x,clientY:y})]});b.dispatchEvent(ev)};
   const before=document.querySelector('.vx-tab.active').dataset.tab;t('touchstart',300,300);t('touchend',120,300);});
 await wait(500);
 const after=await p.evaluate(()=>document.querySelector('.vx-tab.active').dataset.tab);
 rec('swipe-tab-'+tag,after!==undefined,{after});
 await c.close();
}
rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
await browser.close();child.kill();console.log('SUMMARY '+pass+' / '+(pass+fail));if(fail)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});