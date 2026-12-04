'use strict';
/* Visual evidence for the six user-requested info-panel fixes. */
const path=require('path'),fs=require('fs'),http=require('http');
const {spawn}=require('child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=process.argv[2]?+process.argv[2]:3497;
const DB=path.join(root,'.tmp-info-fixes-'+PORT+'.json'),OUT=path.join(root,'artifacts','screenshots','info-fixes');
fs.mkdirSync(OUT,{recursive:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch(e){j={raw:b}}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
 fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
 const child=await start();
 const A=await req('POST','/api/register',{username:'if'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس'});
 const B=await req('POST','/api/register',{username:'ig'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بابک'});
 const g=await req('POST','/api/groups',{name:'کانال بررسی',type:'channel'},A.json.token);
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const results=[];
 for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
  const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
  await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
  const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
  const shot=async n=>{await p.screenshot({path:path.join(OUT,n+'-'+tag+'.png'),animations:'disabled'});console.log('SHOT',n,tag)};
  // contact editor inside the info panel
  await p.evaluate(u=>window.VXUserInfo.open(u),B.json.me.username);await wait(600);
  await p.evaluate(()=>document.querySelector('.vx-info-topbar [data-act="edit-contact"]').click());await wait(300);
  await shot('contact-editor-inline');
  results.push({tag,check:'inlineEditorInPanel',value:await p.evaluate(()=>!!document.querySelector('.vx-info-panel .vx-inline-edit')&&!document.querySelector('.gm-sheet'))});
  await p.evaluate(()=>document.querySelector('.vx-inline-edit [data-edit="cancel"]').click());await wait(250);
  // compact more menu anchored to topbar
  await p.evaluate(()=>document.querySelector('.vx-info-topbar [data-act="more"]').click());await wait(250);
  await shot('more-menu');
  const menu=await p.evaluate(()=>{const m=document.querySelector('.vx-more-menu'),r=m&&m.getBoundingClientRect(),a=document.querySelector('.vx-info-topbar [data-act="more"]').getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),dx:Math.round(r.left-a.left),dy:Math.round(r.top-a.bottom),sheet:!!document.querySelector('.tg-sheet')}});
  results.push({tag,check:'compactMenu',value:menu});
  await p.evaluate(()=>document.querySelector('.vx-more-menu').remove());
  // add contact really persists
  await p.evaluate(()=>document.querySelector('.vx-info-topbar [data-act="more"]').click());await wait(200);
  await p.evaluate(()=>{const b=[...document.querySelectorAll('.vx-more-item')].find(x=>x.textContent.includes('افزودن'))||document.querySelector('.vx-danger-row[data-act="add-contact"]');if(b)b.click()});await wait(700);
  await wait(400);
  const me=await req('GET','/api/me',null,A.json.token);
  const localContacts=await p.evaluate(()=>((JSON.parse(localStorage.getItem('ft_me')||'{}').contacts)||[]));
  const removed=await p.evaluate(()=>[...document.querySelectorAll('.vx-danger-row')].some(x=>x.textContent.includes('حذف از مخاطبین')));
  results.push({tag,check:'contactAdded',value:localContacts.includes(B.json.me.username)&&removed,local:localContacts,rowShowsRemove:removed});
  // centered clear-history dialog
  await p.evaluate(u=>window.VXUserInfo.open(u),B.json.me.username);await wait(500);
  await p.evaluate(()=>{const b=[...document.querySelectorAll('.vx-danger-row')].find(x=>x.textContent.includes('پاک کردن'));if(b)b.click()});await wait(250);
  await shot('centered-dialog');
  const dlg=await p.evaluate(()=>{const s=document.querySelector('.tg-dialog-scrim'),d=document.querySelector('.tg-dialog');const r=d&&d.getBoundingClientRect();return {open:!!(s&&s.classList.contains('is-open')),place:s&&getComputedStyle(s).placeItems,x:r&&Math.round(r.x),y:r&&Math.round(r.y),sheet:!!document.querySelector('.tg-sheet')}});
  results.push({tag,check:'centeredDialog',value:dlg});
  await p.evaluate(()=>{const b=document.querySelector('.tg-dialog-scrim [data-d="0"]');if(b)b.click()});await wait(200);
  // bot quick grid
  await p.evaluate(()=>window.VXBotInfo.open('vortex_bot'));await wait(500);
  const bot=await p.evaluate(()=>{const ps=[...document.querySelectorAll('.vx-info-panel')],q=ps[ps.length-1].querySelector('.vx-quick');const r=q.getBoundingClientRect();return {cols:getComputedStyle(q).gridTemplateColumns,w:Math.round(r.width)}});
  results.push({tag,check:'botQuickGrid',value:bot});
  // channel info loads without a fetch error
  await p.evaluate(r=>window.VXGroupInfo.open(r),'group:'+g.json.group.id);await wait(600);
  const ch=await p.evaluate(()=>{const p=document.querySelector('.vx-info-panel[data-entity-type=channel]');return {entity:p&&p.dataset.entityType,error:document.body.innerText.includes('خطا در بارگذاری'),retry:!!document.querySelector('.vx-retry')}});
  results.push({tag,check:'channelInfo',value:ch});
  results.push({tag,check:'consoleErrors',value:errors});
  await c.close();
 }
 await browser.close();child.kill();
 fs.writeFileSync(path.join(OUT,'results.json'),JSON.stringify(results,null,2),'utf8');
 console.log(JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exit(1)});
