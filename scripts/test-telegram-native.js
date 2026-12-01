'use strict';
/* Visual acceptance: measured Telegram constants, not API-only checks. */
const path=require('path'); const fs=require('fs'); const http=require('http'); const {spawn}=require('child_process'); const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'); const PORT=3401; const BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-native-db.json');
let pass=0, fail=0;
function rec(n,ok,d){ if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}));}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}));} }
function req(method,p,body,token){return new Promise((res,rej)=>{const data=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(data)r.write(data);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  fs.rmSync(DB,{force:true}); fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
  let child=await start();
  const A=await req('POST','/api/register',{username:'nat'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس'});
  const g=await req('POST','/api/groups',{name:'گروه بومی',type:'group'},A.json.token);
  const ch=await req('POST','/api/groups',{name:'کانال بومی',type:'channel'},A.json.token);
  const gid=g.json.group.id, cid=ch.json.group.id;
  // Bot edit is admin-only server-side; visual test elevates the client token only to render it.
  // The buttons still call real /api/admin/bots/* endpoints, which enforce admin on the server.
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'light'});
    await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','day');localStorage.setItem('vx_theme','day');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:Object.assign({},A.json.me,{isAdmin:true})});
    const p=await c.newPage(); p.on('pageerror',e=>errors.push(tag+': '+e.message));
    await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await wait(1200);
    const open=async(fn,arg)=>{await p.evaluate(fn,arg);await wait(700)};
    const measure=async(sel)=>p.evaluate((sel)=>{
      const el=document.querySelector(sel);
      if(!el) return {none:true};
      const cs=getComputedStyle(el);
      const top=el.querySelector('.vx-info-topbar,.gm-topbar');
      const av=el.querySelector('.vx-hero-av');
      const row=el.querySelector('.vx-info-row,.gm-row');
      const btn=el.querySelector('.vx-action-primary .vx-action-ic,.gm-btn.primary');
      return {
        entity:el.dataset.entityType||'',
        bg:cs.backgroundColor,color:cs.color,
        backdrop:cs.backdropFilter||cs.webkitBackdropFilter||'none',
        shadow:cs.boxShadow,
        gradient:cs.backgroundImage,
        topbar:top?Math.round(top.getBoundingClientRect().height):null,
        avatar:av?Math.round(av.getBoundingClientRect().width):null,
        row:row?Math.round(row.getBoundingClientRect().height):null,
        accent:btn?getComputedStyle(btn).backgroundColor:'',
        text:(el.textContent||'').slice(0,1500),
        font:cs.fontFamily,
      };
    }, sel);
    const assertSurface=(name,m)=>{
      rec(name+'-white-'+tag,m.bg==='rgb(255, 255, 255)',{bg:m.bg});
      rec(name+'-no-glass-'+tag,m.backdrop==='none',{backdrop:m.backdrop});
      rec(name+'-no-gradient-'+tag,m.gradient==='none',{gradient:m.gradient});
      rec(name+'-no-shadow-'+tag,m.shadow==='none',{shadow:m.shadow});
      rec(name+'-topbar-56-'+tag,m.topbar===56,{topbar:m.topbar});
      if(m.avatar!==null) rec(name+'-avatar-'+tag,m.avatar===(w<500?100:120),{avatar:m.avatar,expected:w<500?100:120});
      if(m.row!==null) rec(name+'-row-56-'+tag,m.row>=56,{row:m.row});
      if(m.accent && m.accent!=='rgba(0, 0, 0, 0)') rec(name+'-accent-'+tag,m.accent==='rgb(51, 144, 236)',{accent:m.accent});
    };
    await p.evaluate(()=>{document.querySelectorAll('.tg-panel-new,.gm-panel,.gm-backdrop,.tg-scrim-new,.gm-sheet').forEach(x=>x.remove())});
    await open(()=>window.VXUserInfo.open(JSON.parse(localStorage.getItem('ft_me')).username));
    let m=await measure('.tg-panel-new'); assertSurface('user-info',m); rec('user-entity-'+tag,m.entity==='user',{entity:m.entity});
    await p.evaluate(()=>{const b=document.querySelector('.tg-panel-new [data-act="edit"]');if(b)b.click()}); await wait(500);
    m=await measure('.gm-sheet-card'); assertSurface('user-edit',m);
    await p.evaluate(()=>{document.querySelectorAll('.gm-sheet').forEach(x=>x.remove())});
    await open(r=>window.VXGroupSettings.openInfo(r),'group:'+gid);
    m=await measure('.tg-panel-new'); assertSurface('group-info',m); rec('group-entity-'+tag,m.entity==='group',{entity:m.entity});
    await open(r=>window.VXComponents.GroupManagementPanel.open(r,'group'),'group:'+gid);
    m=await measure('.gm-panel'); assertSurface('group-edit',m); rec('group-edit-distinct-'+tag,!m.text.includes('امضای پیامها')&&m.text.includes('نوع گروه'),{hasChannelOnly:m.text.includes('امضای پیامها')});
    await p.evaluate(()=>{if(window.VXComponents&&window.VXComponents.GroupManagementPanel) window.VXComponents.GroupManagementPanel.close();}); await wait(350);
    await open(r=>window.VXGroupSettings.openInfo(r),'group:'+cid);
    m=await measure('.tg-panel-new'); assertSurface('channel-info',m); rec('channel-entity-'+tag,m.entity==='channel',{entity:m.entity});
    await open(r=>window.VXComponents.GroupManagementPanel.open(r,'channel'),'group:'+cid);
    m=await measure('.gm-panel'); assertSurface('channel-edit',m); rec('channel-edit-distinct-'+tag,m.text.includes('امضای پیامها')&&m.text.includes('نوع کانال')&&!m.text.includes('تاپیکها'),{hasChannelOnly:m.text.includes('امضای پیامها'),hasGroupOnly:m.text.includes('تاپیکها')});
    await p.evaluate(()=>{if(window.VXComponents&&window.VXComponents.GroupManagementPanel) window.VXComponents.GroupManagementPanel.close(); document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()); var m=JSON.parse(localStorage.getItem('ft_me')||'{}'); m.isAdmin=true; localStorage.setItem('ft_me',JSON.stringify(m)); if(window.state&&window.state.me) window.state.me.isAdmin=true;});
    await open(()=>window.VXBotInfo.open('vortex_bot'));
    m=await measure('.tg-panel-new'); assertSurface('bot-info',m); rec('bot-entity-'+tag,m.entity==='bot',{entity:m.entity});
    await p.evaluate(()=>{const b=document.querySelector('.tg-panel-new [data-act="edit"]');if(b)b.click()}); await wait(400);
    m=await measure('.gm-sheet-card'); assertSurface('bot-edit',m);
    await c.close();
  }
  rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
  await browser.close(); child.kill();
  console.log(`SUMMARY ${pass} / ${pass+fail}`);
  if(fail) process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
