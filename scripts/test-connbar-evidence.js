const fs=require('fs');const path=require('path');const http=require('http');const {chromium}=require('playwright');
const BASE='http://localhost:3000'; const SHOT='screenshots/phase1-attach';
function req(m,p,b,t){return new Promise((res,rej)=>{const u=new URL(BASE+p);const d=b?JSON.stringify(b):null;const o={method:m,hostname:u.hostname,port:u.port||3000,path:u.pathname+u.search,headers:{'Content-Type':'application/json','Origin':BASE,...(t?{Authorization:'Bearer '+t}:{})}};if(d)o.headers['Content-Length']=Buffer.byteLength(d);const r=http.request(o,x=>{let bf='';x.on('data',c=>bf+=c);x.on('end',()=>{let j;try{j=JSON.parse(bf)}catch{j=bf}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()});}
(async()=>{fs.mkdirSync(SHOT,{recursive:true});const run='cb'+Date.now().toString(36).slice(-4);const R=await req('POST','/api/register',{username:run+'a',password:'Test12345!',displayName:'Conn Bar'});const tok=R.json.token||R.json.accessToken;const me=R.json.me||R.json.user||{username:run+'a'};const browser=await chromium.launch({channel:'chrome',headless:true});for(const t of ['light','dark']){const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'fa-IR',colorScheme:t==='dark'?'dark':'light'});
  await ctx.addInitScript(({token,me,theme})=>{try{localStorage.setItem('ft_token',token);localStorage.setItem('ft_me',JSON.stringify(me));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref',theme);localStorage.setItem('vx_theme',theme==='dark'?'night':'day');}catch(e){}},{token:tok,me,theme:t});
  const p=await ctx.newPage(); await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(1800);
  await p.evaluate(theme=>{try{window.VXDesign&&window.VXDesign.setPref(theme);}catch(e){} try{const bar=document.getElementById('conn-bar'); if(bar){bar.textContent='در حال اتصال...'; bar.classList.remove('hidden','fade-out'); bar.classList.add('show');}}catch(e){}},t);
  await p.waitForTimeout(300);
  await p.screenshot({path:path.join(SHOT,`desktop-1440-${t}-conn-bar.png`),animations:'disabled'});
  console.log('shot',t); await ctx.close();}
await browser.close();})();
