'use strict';
/* Evidence for group/channel info and management corrections. */
const path=require('path'),fs=require('fs'),http=require('http');
const {spawn}=require('child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=process.argv[2]?+process.argv[2]:3511;
const DB=path.join(root,'.tmp-group-fixes-'+PORT+'.json'),OUT=path.join(root,'artifacts','screenshots','group-fixes');
fs.mkdirSync(OUT,{recursive:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch(e){j={raw:b}}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
 fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
 const child=await start();
 const A=await req('POST','/api/register',{username:'go'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'مالک'});
 const B=await req('POST','/api/register',{username:'gm'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'عضو'});
 const g=await req('POST','/api/groups',{name:'گروه بررسی',type:'group'},A.json.token);
 const ch=await req('POST','/api/groups',{name:'کانال بررسی',type:'channel'},A.json.token);
 await req('POST','/api/groups/'+g.json.group.id+'/members',{username:B.json.me.username},A.json.token);
 await req('POST','/api/groups/'+ch.json.group.id+'/members',{username:B.json.me.username},A.json.token);
 const browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
 for(const [who,tok,me] of [['owner',A.json.token,A.json.me],['member',B.json.token,B.json.me]]){
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
   const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark',permissions:['clipboard-read','clipboard-write']});
   await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:tok,m:me});
   const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));
   await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
   const shot=async n=>{await p.screenshot({path:path.join(OUT,n+'-'+who+'-'+tag+'.png'),animations:'disabled'});console.log('SHOT',n,who,tag)};
   const quick=async rid=>{
    await p.evaluate(r=>window.VXGroupInfo.open(r),rid);await wait(700);
    return p.evaluate(()=>{const panel=[...document.querySelectorAll('.vx-info-panel')].pop();const q=panel.querySelector('.vx-quick');return {quick:[...q.querySelectorAll('.vx-action-card')].map(x=>x.textContent.trim()),topEdit:!!panel.querySelector('.vx-info-topbar [data-act="edit"]'),topMore:!!panel.querySelector('.vx-info-topbar [data-act="more"]'),rows:[...panel.querySelectorAll('.vx-info-row')].map(x=>x.textContent.trim()),entity:panel.dataset.entityType}});
   };
   const gq=await quick('group:'+g.json.group.id);
   await shot('group-info');
   results.push({who,tag,check:'groupQuick',value:gq});
   const cq=await quick('group:'+ch.json.group.id);
   await shot('channel-info');
   results.push({who,tag,check:'channelQuick',value:cq});
   // compact menu
   await p.evaluate(()=>document.querySelector('.vx-info-topbar [data-act="more"]').click());await wait(250);
   await shot('more-menu');
   const menu=await p.evaluate(()=>{const m=document.querySelector('.vx-more-menu');const r=m&&m.getBoundingClientRect();return {items:m?[...m.querySelectorAll('.vx-more-item')].map(x=>x.textContent.trim()):[],sep:m?!!m.querySelector('.vx-more-sep'):false,w:r&&Math.round(r.width),sheet:!!document.querySelector('.tg-sheet')}});
   results.push({who,tag,check:'moreMenu',value:menu});
   // members row -> centered modal with search
   await p.evaluate(()=>{document.querySelectorAll('.vx-more-menu').forEach(x=>x.remove());const b=[...document.querySelectorAll('.vx-info-row')].find(x=>x.textContent.includes('اعضا'));if(b)b.click()});await wait(350);
   await shot('members-modal');
   const mm=await p.evaluate(()=>{const s=document.querySelector('.tg-dialog-scrim'),d=document.querySelector('.tg-dialog');return {open:!!s&&s.classList.contains('is-open'),search:!!document.querySelector('.tg-modal-search'),users:document.querySelectorAll('.tg-dialog .vx-list-row').length,place:s&&getComputedStyle(s).placeItems}});
   results.push({who,tag,check:'membersModal',value:mm});
   await p.evaluate(()=>{const b=document.querySelector('.tg-dialog-scrim [data-x]');if(b)b.click()});await wait(200);
   // invite button in members tab (groups only)
   await p.evaluate(r=>window.VXGroupInfo.open(r),'group:'+g.json.group.id);await wait(600);
   await p.evaluate(()=>{const t=[...document.querySelectorAll('.vx-tab')].find(x=>x.dataset.tab==='members');if(t)t.click()});await wait(500);
   await p.evaluate(()=>{const b=document.querySelector('.vx-members-invite');if(b)b.click()});await wait(500);
   const clip=await p.evaluate(()=>navigator.clipboard.readText().catch(()=>''));
   results.push({who,tag,check:'invite',value:clip});
   // management panel geometry
   await p.evaluate(r=>{try{VXComponents.GroupManagementPanel.close()}catch(e){} VXComponents.GroupManagementPanel.open(r,'channel')},'group:'+ch.json.group.id);await wait(500);
   const gp=await p.evaluate(()=>{const m=document.querySelector('.gm-panel');const r=m&&m.getBoundingClientRect();return {w:r&&Math.round(r.width),bg:m&&getComputedStyle(m).backgroundImage,topbar:m&&Math.round(m.querySelector('.gm-topbar').getBoundingClientRect().height)}});
   results.push({who,tag,check:'managementPanel',value:gp});
   await p.evaluate(()=>{try{VXComponents.GroupManagementPanel.close()}catch(e){}});await wait(300);
   results.push({who,tag,check:'consoleErrors',value:errors});
   await c.close();
  }
 }
 await browser.close();child.kill();
 fs.writeFileSync(path.join(OUT,'results.json'),JSON.stringify(results,null,2),'utf8');
 console.log(JSON.stringify(results.map(x=>({who:x.who,tag:x.tag,check:x.check,value:x.check==='consoleErrors'?x.value.length:x.check==='groupQuick'?x.value.quick:x.check==='channelQuick'?x.value.quick:x.check==='moreMenu'?x.value.items:x.check==='membersModal'?x.value.open:x.check==='managementPanel'?x.value.w:x.value}))).slice(0,40));
})().catch(e=>{console.error(e);process.exit(1)});
