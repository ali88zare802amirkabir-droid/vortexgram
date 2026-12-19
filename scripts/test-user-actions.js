'use strict';
/* Feature 4 — real report, clear history, share contact. 1440x900 + 390x844. */
const path=require('path'), fs=require('fs'), http=require('http');
const {spawn}=require('child_process'), {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), PORT=3413, BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-actions-db.json'), OUT=path.join(root,'artifacts','screenshots','user');
let pass=0,fail=0;
const rec=(n,ok,d)=>{ if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}));}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}));} };
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
  fs.rmSync(DB,{force:true}); fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true}); fs.mkdirSync(OUT,{recursive:true});
  const child=await start();
  const A=await req('POST','/api/register',{username:'ac'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس اقدامات'});
  const B=await req('POST','/api/register',{username:'bc'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بهرام'});
  const at=A.json.token, an=A.json.me.username, bn=B.json.me.username;
  const rid='dm:'+[an,bn].sort().join('|');
  const browser=await chromium.launch({channel:'chrome',headless:true}); const errors=[];
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark',permissions:['clipboard-read','clipboard-write']});
    await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:at,m:A.json.me});
    const p=await c.newPage(); p.on('pageerror',e=>errors.push(tag+': '+e.message));
    await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await wait(1100);
    // real DM message to have history to clear
    await p.evaluate(r=>window.openRoom(r),rid); await wait(600);
    await p.evaluate(r=>{var st=(typeof state!=='undefined'&&state)||{};if(st.ws&&st.ws.readyState===1) st.ws.send(JSON.stringify({type:'message',roomId:r,kind:'text',content:'پیام واقعی برای تست'}));},rid); await wait(1100);
    const dbMsg=JSON.parse(fs.readFileSync(DB,'utf8'));
    const before=((dbMsg.messages&&dbMsg.messages[rid])||[]).length;
    rec('dm-has-message-'+tag,before>0,{before});
    // clear history
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(650);
    await p.evaluate(()=>{var b=document.querySelector('.tg-panel-new [data-act="clear-history"]');if(b)b.click()}); await wait(350);
    rec('confirm-dialog-'+tag,await p.evaluate(()=>!!document.querySelector('.tg-dialog-scrim [data-d="1"]')),{});
    await p.evaluate(()=>{var b=document.querySelector('.tg-dialog-scrim [data-d="1"]');if(b)b.click()}); await wait(800);
    await wait(500);
    const db=JSON.parse(fs.readFileSync(DB,'utf8'));
    const hidden=((db.messages&&db.messages[rid])||[]).some(m=>Array.isArray(m.hiddenFor)&&m.hiddenFor.includes(an));
    rec('history-hidden-server-'+tag,hidden,{messages:((db.messages&&db.messages[rid])||[]).length});
    // report through more menu
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(600);
    await p.evaluate(()=>{document.querySelectorAll('.tg-sheet-scrim').forEach(x=>x.remove());if(window.VXMenu)window.VXMenu.close();var b=document.querySelector('.vx-info-topbar [data-act="more"]')||document.querySelector('.tg-panel-new [data-act="more"]');if(b)b.click()}); await p.waitForSelector('.vx-menu-item',{timeout:5000}).catch(()=>{}); await wait(250);
    await p.screenshot({path:path.join(OUT,'contact-actions-'+tag+'.png')});
    const sheetItems=await p.evaluate(()=>[...document.querySelectorAll('.vx-menu-item')].map(x=>x.textContent.trim()));
    rec('more-actions-'+tag,sheetItems.some(x=>x.includes('حذف خودکار'))&&sheetItems.some(x=>x.includes('پاک کردن تاریخچه چت'))&&sheetItems.some(x=>x.includes('حذف چت')),{sheetItems});
    const reportIdx=await p.evaluate(()=>[...document.querySelectorAll('.vx-danger-row')].findIndex(x=>x.textContent.includes('گزارش')));
    await p.evaluate(i=>{var b=document.querySelectorAll('.vx-danger-row')[i];if(b)b.click()},reportIdx); await wait(350);
    await p.evaluate(()=>{var b=document.querySelector('.tg-dialog-scrim [data-d="1"]');if(b)b.click()}); await wait(350);
    if(await p.evaluate(()=>!!document.querySelector('.u-pop [data-k="inp"]'))){ await p.fill('.u-pop [data-k="inp"]','رفتار نامناسب'); await p.evaluate(()=>{var b=document.querySelector('.u-pop [data-k="1"]');if(b)b.click()}); }
    await wait(700);
    const db2=JSON.parse(fs.readFileSync(DB,'utf8'));
    rec('report-persisted-'+tag,(db2.reports||[]).some(r=>r.type==='user'&&r.target===bn&&r.from===an),{reports:(db2.reports||[]).length});
    // share contact: vCard copied to clipboard
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(600);
    await p.evaluate(()=>{document.querySelectorAll('.tg-sheet-scrim').forEach(x=>x.remove());if(window.VXMenu)window.VXMenu.close();var b=document.querySelector('.vx-info-topbar [data-act="more"]')||document.querySelector('.tg-panel-new [data-act="more"]');if(b)b.click()}); await p.waitForSelector('.vx-menu-item',{timeout:5000}).catch(()=>{}); await wait(250);
    const shareIdx=await p.evaluate(()=>[...document.querySelectorAll('.vx-menu-item')].findIndex(x=>x.textContent.includes('اشتراک')));
    await p.evaluate(i=>{var b=document.querySelectorAll('.vx-menu-item')[i];if(b)b.click()},shareIdx); await wait(1000);
    const clip=await p.evaluate(()=>navigator.clipboard.readText().catch(()=>''));
    const shareToast=await p.evaluate(()=>{var t=document.getElementById('toast');return t&&t.textContent;});
    rec('share-vcard-'+tag,clip.includes('BEGIN:VCARD')&&clip.includes(bn),{clip:clip.slice(0,80),toast:shareToast,shareIdx});
    await c.close();
  }
  rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
  await browser.close(); child.kill();
  console.log('SUMMARY '+pass+' / '+(pass+fail)); if(fail) process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
