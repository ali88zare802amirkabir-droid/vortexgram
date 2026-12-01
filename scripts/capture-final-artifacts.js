'use strict';
const path=require('path'); const fs=require('fs'); const http=require('http'); const {spawn}=require('child_process'); const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'); const PORT=3400; const BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-final-db.json'); const ART=path.join(root,'artifacts','screenshots');
for(const d of ['user','group','channel','bot','desktop','mobile']) fs.mkdirSync(path.join(ART,d),{recursive:true});
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000',ALLOW_DEV_OTP:'1'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
async function shot(p,name,folder){await p.evaluate(()=>{document.querySelectorAll('.vx-info-scroll,.gm-scroll,.gm-sheet-card').forEach(s=>{s.scrollTop=0});});const file=path.join(ART,folder,name+'.png');await p.screenshot({path:file,animations:'disabled'});const twin=path.join(ART,p.viewportSize().width<500?'mobile':'desktop',name+'.png');fs.copyFileSync(file,twin);console.log('SHOT',name,folder)}
(async()=>{
  fs.rmSync(DB,{force:true}); fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
  let child=await start();
  const A=await req('POST','/api/register',{username:'final'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس تست'});
  const B=await req('POST','/api/register',{username:'finalb'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'باب تست'});
  const g=await req('POST','/api/groups',{name:'گروه نمایشی',type:'group'},A.json.token);
  const ch=await req('POST','/api/groups',{name:'کانال نمایشی',type:'channel'},A.json.token);
  const gid=g.json&&g.json.group&&g.json.group.id, cid=ch.json&&ch.json.group&&ch.json.group.id;
  console.log('SETUP',JSON.stringify({reg:A.status,g:g.status,gid,ch:ch.status,cid,dbExists:fs.existsSync(DB)}));
  await new Promise(r=>setTimeout(r,500));
  child.kill(); await new Promise(r=>setTimeout(r,900));
  const db=JSON.parse(fs.readFileSync(DB,'utf8')); const u=db.users.find(x=>x.username===A.json.me.username); u.isAdmin=true; u.isPremium=true; fs.writeFileSync(DB,JSON.stringify(db),'utf8');
  child=await start();
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const meta=[];
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
    await c.addInitScript(({tok,me})=>{localStorage.setItem('ft_token',tok);localStorage.setItem('ft_me',JSON.stringify(me));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','dark');localStorage.setItem('vx_theme','night');localStorage.setItem('vx_pwa_dismissed','1');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{tok:A.json.token,me:Object.assign({},A.json.me,{isAdmin:true})});
    const p=await c.newPage(); await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(1400);
    const open=async (fn,arg)=>{await p.evaluate(fn,arg);await p.waitForTimeout(750)};
    await open(()=>window.VXUserInfo.open(JSON.parse(localStorage.getItem('ft_me')).username));
    await shot(p,'user-information-'+tag,'user'); meta.push(['User Information',tag]);
    await p.click('[data-act="edit"]'); await p.waitForTimeout(500); await shot(p,'user-editing-'+tag,'user'); meta.push(['User Editing',tag]);
    await p.evaluate(()=>{document.querySelectorAll('.gm-sheet').forEach(x=>x.remove());if(window.VXComponents&&VXComponents.GroupManagementPanel) VXComponents.GroupManagementPanel.close();}); await p.waitForTimeout(350);
    await open(r=>window.VXGroupSettings.openInfo(r),'group:'+gid);
    await shot(p,'group-information-'+tag,'group'); meta.push(['Group Information',tag]);
    await open(r=>window.VXComponents.GroupManagementPanel.open(r,'group'),'group:'+gid);
    await shot(p,'group-editing-'+tag,'group'); meta.push(['Group Editing',tag]);
    await p.evaluate(()=>{if(window.VXComponents&&VXComponents.GroupManagementPanel) VXComponents.GroupManagementPanel.close(); document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove());}); await p.waitForTimeout(400);
    await open(r=>window.VXGroupSettings.openInfo(r),'group:'+cid);
    await shot(p,'channel-information-'+tag,'channel'); meta.push(['Channel Information',tag]);
    await open(r=>window.VXComponents.GroupManagementPanel.open(r,'channel'),'group:'+cid);
    await shot(p,'channel-editing-'+tag,'channel'); meta.push(['Channel Editing',tag]);
    await p.evaluate(()=>{if(window.VXComponents&&VXComponents.GroupManagementPanel) VXComponents.GroupManagementPanel.close();}); await p.waitForTimeout(350);
    await p.evaluate(()=>{if(window.VXComponents&&VXComponents.GroupManagementPanel) VXComponents.GroupManagementPanel.close(); document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()); var m=JSON.parse(localStorage.getItem('ft_me')||'{}'); m.isAdmin=true; localStorage.setItem('ft_me',JSON.stringify(m)); if(window.state&&window.state.me) window.state.me.isAdmin=true;}); await p.waitForTimeout(350);
    await open(()=>window.VXBotInfo.open('vortex_bot'));
    await shot(p,'bot-information-'+tag,'bot'); meta.push(['Bot Information',tag]);
    await p.evaluate(()=>{const ps=[...document.querySelectorAll('.tg-panel-new')];const b=ps[ps.length-1]&&ps[ps.length-1].querySelector('[data-act="edit"]');if(b)b.click()});
    await p.waitForTimeout(500); await shot(p,'bot-editing-'+tag,'bot'); meta.push(['Bot Editing',tag]);
    await c.close();
  }
  fs.writeFileSync(path.join(root,'docs','final-screenshots.json'),JSON.stringify(meta,null,2),'utf8');
  console.log('TOTAL',meta.length); await browser.close(); child.kill();
})().catch(e=>{console.error(e);process.exit(1)});
