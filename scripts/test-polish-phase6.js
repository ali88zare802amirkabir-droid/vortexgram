'use strict';
/* Phase 6 — group/channel/bot share the new finish; fields stay distinct. */
const path=require('path'),fs=require('fs'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=3429,BASE='http://127.0.0.1:'+PORT,DB=path.join(root,'.tmp-polish6-db.json');
let pass=0,fail=0;const rec=(n,ok,d)=>{if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}))}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}))}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});const child=await start();
const A=await req('POST','/api/register',{username:'p6'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس گروه'});
const g=await req('POST','/api/groups',{name:'گروه پالیش',type:'group'},A.json.token);
const ch=await req('POST','/api/groups',{name:'کانال پالیش',type:'channel'},A.json.token);
const gid=g.json.group.id,cid=ch.json.group.id;
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
 const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
 await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(tag+': '+e.message));await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
 for(const [name,rid] of [['group','group:'+gid],['channel','group:'+cid]]){
   await p.evaluate(r=>window.VXGroupInfo.open(r),rid);await wait(700);
   const st=await p.evaluate(()=>{const pn=document.querySelector('.tg-panel-new');const ring=document.querySelector('.vx-hero-av-ring');const card=document.querySelector('.vx-card');return {entity:pn.dataset.entityType,hero:pn.querySelector('.vx-hero').innerHTML.slice(0,120),rgb:pn.querySelector('.vx-hero').style.getPropertyValue('--vx-hero-rgb'),aura:!!pn.querySelector('.vx-hero-aura'),ring:getComputedStyle(ring,'::before').animationName,blur:getComputedStyle(card).backdropFilter,sub:!!pn.querySelector('.vx-topbar-sub')}});
   rec(name+'-hero-'+tag,!!st.rgb&&st.aura&&st.ring==='vx-ring-spin'&&/blur/.test(st.blur)&&st.sub,st);
   await p.evaluate(()=>{document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove())});await wait(250);
 }
 // bot
 await p.evaluate(()=>window.VXBotInfo.open('vortex_bot'));await wait(700);
 const bot=await p.evaluate(()=>{const v=document.querySelector('.tg-panel-new');return {aura:!!v.querySelector('.vx-hero-aura'),ring:getComputedStyle(v.querySelector('.vx-hero-av-ring'),'::before').animationName,blur:getComputedStyle(v.querySelector('.vx-card')).backdropFilter}});
 rec('bot-hero-'+tag,bot.aura&&bot.ring==='vx-ring-spin'&&/blur/.test(bot.blur),bot);
 // management panel finish + distinct fields
 await p.evaluate(()=>{document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove())});
 await p.evaluate(r=>window.VXComponents.GroupManagementPanel.open(r,'group'),'group:'+gid);await wait(600);
 const gtxt=await p.evaluate(()=>document.querySelector('.gm-panel').textContent);
 const gic=await p.evaluate(()=>{const e=document.querySelector('.gm-panel .gm-iconbtn');return e?getComputedStyle(e).backgroundImage:''});
 rec('gm-gradient-icon-'+tag,gic.includes('gradient'),{gic:gic.slice(0,50)});
 rec('group-fields-'+tag,gtxt.includes('تاپیکها')&&!gtxt.includes('امضای پیامها'),{});
 await p.evaluate(()=>VXComponents.GroupManagementPanel.close());await wait(300);
 await p.evaluate(r=>window.VXComponents.GroupManagementPanel.open(r,'channel'),'group:'+cid);await wait(600);
 const ctxt=await p.evaluate(()=>document.querySelector('.gm-panel').textContent);
 rec('channel-fields-'+tag,ctxt.includes('امضای پیامها')&&!ctxt.includes('تاپیکها'),{});
 await p.evaluate(()=>VXComponents.GroupManagementPanel.close());
 await c.close();
}
rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
await browser.close();child.kill();console.log('SUMMARY '+pass+' / '+(pass+fail));if(fail)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});