'use strict';
/* Acceptance: Telegram information structure inside the ORIGINAL VortexGram visual system. */
const path=require('path'), fs=require('fs'), http=require('http');
const {spawn}=require('child_process'), {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), PORT=3404, BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-identity-db.json');
let pass=0, fail=0;
const rec=(n,ok,d)=>{ if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}));}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}));} };
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
  fs.rmSync(DB,{force:true}); fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
  const child=await start();
  const A=await req('POST','/api/register',{username:'id'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس هویت'});
  const g=await req('POST','/api/groups',{name:'گروه هویت',type:'group'},A.json.token);
  const ch=await req('POST','/api/groups',{name:'کانال هویت',type:'channel'},A.json.token);
  const gid=g.json.group.id, cid=ch.json.group.id;
  const browser=await chromium.launch({channel:'chrome',headless:true}); const errors=[];
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
    await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
    const p=await c.newPage(); p.on('pageerror',e=>errors.push(tag+': '+e.message));
    await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await wait(1200);
    const measure=async sel=>p.evaluate(sel=>{
      const el=document.querySelector(sel); if(!el) return {none:true};
      const cs=getComputedStyle(el);
      const top=el.querySelector('.vx-info-topbar,.gm-topbar,.vx-form-toolbar');
      const av=el.querySelector('.vx-hero-av,.gm-avatar');
      const row=el.querySelector('.vx-info-row,.gm-row');
      const glass=[...el.querySelectorAll('*')].some(x=>{const f=getComputedStyle(x).backdropFilter||'';return f.includes('blur');});
      const btn=el.querySelector('.vx-action-primary .vx-action-ic,.gm-btn.primary');
      return {entity:el.dataset.entityType||'',bg:cs.backgroundColor,font:cs.fontFamily,
        blur:cs.backdropFilter||cs.webkitBackdropFilter||'none',glass,
        topbar:top?Math.round(top.getBoundingClientRect().height):null,
        avatar:av?Math.round(av.getBoundingClientRect().width):null,
        row:row?Math.round(row.getBoundingClientRect().height):null,
        accent:btn?getComputedStyle(btn).backgroundColor:'',text:(el.textContent||'').slice(0,1500)};
    },sel);
    const identity=(name,m,glassy,minTop)=>{
      rec(name+'-vortex-surface-'+tag,m.bg!=='rgb(255, 255, 255)',{bg:m.bg});
      rec(name+'-vortex-font-'+tag,m.font.toLowerCase().includes('vazirmatn'),{font:m.font});
      if(glassy) rec(name+'-glass-'+tag,m.glass||m.blur.includes('blur'),{glass:m.glass,blur:m.blur});
      rec(name+'-not-telegram-blue-'+tag,m.accent!=='rgb(51, 144, 236)',{accent:m.accent});
      /* Entity info pages wear the shared floating shell header (44px, same as
         every other screen); the management/edit sheets keep the taller 56px
         bar. */
      rec(name+'-topbar-'+tag,m.topbar>=(minTop===undefined?50:minTop)&&m.topbar<=62,{topbar:m.topbar});
      if(m.avatar!==null) rec(name+'-avatar-'+tag,m.avatar>=36,{avatar:m.avatar});
      if(m.row!==null) rec(name+'-row-'+tag,m.row>=56,{row:m.row});
    };
    const open=async(fn,arg)=>{await p.evaluate(fn,arg);await wait(700)};
    await p.evaluate(()=>{document.querySelectorAll('.tg-panel-new,.tg-scrim-new,.gm-sheet').forEach(x=>x.remove());});
    await open(()=>window.VXUserInfo.open(JSON.parse(localStorage.getItem('ft_me')).username));
    let m=await measure('.tg-panel-new'); identity('user-info',m,true,44); rec('user-entity-'+tag,m.entity==='user',{entity:m.entity});
    await p.evaluate(()=>{const b=document.querySelector('.tg-panel-new [data-act="edit"]');if(b)b.click()}); await wait(450);
    m=await measure('.gm-sheet-card'); identity('user-edit',m,false);
    await p.evaluate(()=>{document.querySelectorAll('.gm-sheet').forEach(x=>x.remove())});
    await open(r=>window.VXGroupSettings.openInfo(r),'group:'+gid);
    m=await measure('.tg-panel-new'); identity('group-info',m,true,44); rec('group-entity-'+tag,m.entity==='group',{entity:m.entity});
    await open(r=>window.VXComponents.GroupManagementPanel.open(r,'group'),'group:'+gid);
    m=await measure('.gm-panel'); identity('group-edit',m,false); rec('group-edit-distinct-'+tag,!m.text.includes('امضای پیامها')&&m.text.includes('نوع گروه'),{});
    await p.evaluate(()=>{if(window.VXComponents&&window.VXComponents.GroupManagementPanel) window.VXComponents.GroupManagementPanel.close();}); await wait(350);
    await open(r=>window.VXGroupSettings.openInfo(r),'group:'+cid);
    m=await measure('.tg-panel-new'); identity('channel-info',m,true,44); rec('channel-entity-'+tag,m.entity==='channel',{entity:m.entity});
    await open(r=>window.VXComponents.GroupManagementPanel.open(r,'channel'),'group:'+cid);
    m=await measure('.gm-panel'); identity('channel-edit',m,false); rec('channel-edit-distinct-'+tag,m.text.includes('امضای پیامها')&&!m.text.includes('تاپیکها'),{});
    await p.evaluate(()=>{if(window.VXComponents&&window.VXComponents.GroupManagementPanel) window.VXComponents.GroupManagementPanel.close();document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove());var u=JSON.parse(localStorage.getItem('ft_me')||'{}');u.isAdmin=true;localStorage.setItem('ft_me',JSON.stringify(u));if(window.state&&window.state.me)window.state.me.isAdmin=true;}); await wait(350);
    await open(()=>window.VXBotInfo.open('vortex_bot'));
    m=await measure('.tg-panel-new'); identity('bot-info',m,true,44); rec('bot-entity-'+tag,m.entity==='bot',{entity:m.entity});
    await p.evaluate(()=>{const ps=[...document.querySelectorAll('.tg-panel-new')];const b=ps[ps.length-1]&&ps[ps.length-1].querySelector('[data-act="edit"]');if(b)b.click()}); await wait(400);
    m=await measure('.gm-sheet-card'); identity('bot-edit',m,false);
    await c.close();
  }
  rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
  await browser.close(); child.kill();
  console.log(`SUMMARY ${pass} / ${pass+fail}`); if(fail) process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
