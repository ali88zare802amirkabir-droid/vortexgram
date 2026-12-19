'use strict';
/* Feature 3 — contact fields, birthday, private note. 1440x900 + 390x844. */
const path=require('path'), fs=require('fs'), http=require('http');
const {spawn}=require('child_process'), {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), PORT=3412, BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-contact-db.json'), OUT=path.join(root,'artifacts','screenshots','user');
let pass=0,fail=0;
const rec=(n,ok,d)=>{ if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}));}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}));} };
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
  fs.rmSync(DB,{force:true}); fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true}); fs.mkdirSync(OUT,{recursive:true});
  const child=await start();
  const A=await req('POST','/api/register',{username:'ct'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس مخاطب'});
  const B=await req('POST','/api/register',{username:'tb'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'تارا'});
  const at=A.json.token, bt=B.json.token, an=A.json.me.username, bn=B.json.me.username;
  // B sets a birthday and allows A to see it (server privacy: contacts).
  await req('POST','/api/profile/birthday',{birthday:'1990-05-12'},bt);
  await req('PATCH','/api/user/'+an+'/contact',null,bt);

  const browser=await chromium.launch({channel:'chrome',headless:true}); const errors=[];
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
    await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:at,m:A.json.me});
    const p=await c.newPage(); p.on('pageerror',e=>errors.push(tag+': '+e.message));
    await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await wait(1100);
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(700);
    const topMore=await p.evaluate(()=>!!document.querySelector('.vx-info-topbar [data-act="more"]'));
    rec('topbar-more-only-mobile-'+tag, tag==='mobile' ? topMore : !topMore, {topMore});
    const hasBtn=await p.evaluate(()=>!!document.querySelector('.vx-quick [data-act="more"]'));
    rec('contact-edit-button-'+tag,hasBtn,{});
    await p.evaluate(()=>{var b=document.querySelector('.vx-quick [data-act="more"]');if(b)b.click()}); await wait(450);
    await p.evaluate(()=>{var b=[...document.querySelectorAll('.vx-menu-item')].find(x=>x.textContent.includes('ویرایش مخاطب'));if(b)b.click()}); await wait(350);
    await p.fill('.vx-inline-edit #ct-first','تارا');
    await p.fill('.vx-inline-edit #ct-last','عزیزی');
    await p.fill('.vx-inline-edit #ct-note','همکار پروژه');
    await p.fill('.vx-inline-edit #ct-private','یادداشت محرمانه من');
    await p.screenshot({path:path.join(OUT,'contact-editor-'+tag+'.png')});
    await p.evaluate(()=>{var b=document.querySelector('.vx-inline-edit [data-edit="save"]');if(b)b.click()}); await wait(900);
    const got=await req('GET','/api/user/'+bn+'/contact-details',null,at);
    rec('contact-details-saved-'+tag,got.status===200&&got.json.firstName==='تارا'&&got.json.privateNote==='یادداشت محرمانه من',{got:got.json});
    const leaked=await req('GET','/api/user/'+bn+'/contact-details',null,bt);
    rec('private-note-not-leaked-'+tag,leaked.json.privateNote==='',{leaked:leaked.json});
    const visible=await p.evaluate(()=>document.querySelector('.tg-panel-new').textContent.includes('یادداشت محرمانه من')&&document.querySelector('.tg-panel-new').textContent.includes('1990-05-12'));
    rec('rows-rendered-'+tag,visible,{});
    // Adding a contact must survive a refresh (server-persisted, hydrated into me.contacts).
    const addc=await req('PATCH','/api/user/'+bn+'/contact',null,at);
    rec('contact-added-'+tag,addc.status===200&&Array.isArray(addc.json.contacts)&&addc.json.contacts.includes(bn),addc.json||{});
    const meAfter=await req('GET','/api/me',null,at);
    rec('me-hydrates-contacts-'+tag,!!(meAfter.json.me&&Array.isArray(meAfter.json.me.contacts)&&meAfter.json.me.contacts.includes(bn)),{contacts:meAfter.json.me&&meAfter.json.me.contacts});
    await p.reload({waitUntil:'domcontentloaded'}); await wait(1200);
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(700);
    const persisted=await p.evaluate(()=>({add:!!document.querySelector('.tg-panel-new [data-act="add-contact"]'),edit:!!document.querySelector('.tg-panel-new [data-act="edit-contact"]')}));
    rec('contact-persists-after-reload-'+tag,!!(persisted.edit&&!persisted.add),persisted);
    const copyOk=await p.evaluate(()=>window.vxCopyText('vortex-copy-ok'));
    rec('copy-text-works-'+tag,copyOk===true,{copyOk});
    // self birthday through the real profile editor
    await p.evaluate(()=>{document.querySelectorAll('.gm-sheet').forEach(x=>x.remove())});
    await p.evaluate(u=>window.VXUserInfo.open(u),an); await wait(600);

    await p.evaluate(()=>{var b=document.querySelector('.tg-panel-new [data-act="edit"]');if(b)b.click()}); await wait(400);
    await p.fill('.gm-sheet #pf-bday','1988-02-03');
    await p.evaluate(()=>{var b=document.querySelector('.gm-sheet [data-act="save"]');if(b)b.click()}); await wait(900);
    const me=await req('GET','/api/me',null,at);
    rec('self-birthday-saved-'+tag,!!(me.json.me&&me.json.me.birthday==='1988-02-03'),{birthday:me.json.me&&me.json.me.birthday});
    await c.close();
  }
  rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
  await browser.close(); child.kill();
  console.log('SUMMARY '+pass+' / '+(pass+fail)); if(fail) process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
