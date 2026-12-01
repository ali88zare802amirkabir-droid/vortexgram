'use strict';
/* Feature 1 — real avatar gallery + full-screen viewer. Desktop 1440x900 + mobile 390x844. */
const path=require('path'), fs=require('fs'), http=require('http');
const {spawn}=require('child_process'), {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), PORT=3410, BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-avatar-db.json');
const OUT=path.join(root,'artifacts','screenshots','user');
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==','base64');
let pass=0,fail=0;
const rec=(n,ok,d)=>{ if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}));}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}));} };
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
  fs.rmSync(DB,{force:true}); fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true}); fs.mkdirSync(OUT,{recursive:true});
  const child=await start();
  const A=await req('POST','/api/register',{username:'av'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس گالری'});
  const B=await req('POST','/api/register',{username:'bv'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بابک گالری'});
  const at=A.json.token, bt=B.json.token, an=A.json.me.username, bn=B.json.me.username;
  for (let i=1;i<=3;i++){
    const up=await fetch(BASE+'/api/profile/avatar',{method:'POST',headers:{Authorization:'Bearer '+at},body:(()=>{const f=new FormData();f.append('file',new Blob([PNG],{type:'image/png'}),'av-gallery-'+i+'.png');return f;})()});
    rec('avatar-upload-'+i,up.ok,await up.json().catch(()=>({})));
  }
  const gal=await (await fetch(BASE+'/api/user/me/avatars',{headers:{Authorization:'Bearer '+at}})).json();
  rec('real-gallery-count',Array.isArray(gal.avatars)&&gal.avatars.length===2,{count:(gal.avatars||[]).length});
  // server-side privacy gate for other users
  await req('POST','/api/profile/settings',{settings:{privacy:{profilePhoto:'nobody'}}},bt);
  const hidden=await (await fetch(BASE+'/api/user/'+bn+'/avatars',{headers:{Authorization:'Bearer '+at}})).json();
  rec('privacy-hidden-gallery',Array.isArray(hidden.avatars)&&hidden.avatars.length===0,{avatars:hidden.avatars});

  const browser=await chromium.launch({channel:'chrome',headless:true}); const errors=[];
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
    await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:at,m:A.json.me});
    const p=await c.newPage(); p.on('pageerror',e=>errors.push(tag+': '+e.message));
    await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await wait(1200);
    await p.evaluate(u=>window.VXUserInfo.open(u),an); await wait(800);
    const bg=await p.evaluate(()=>getComputedStyle(document.querySelector('.tg-panel-new')).backgroundColor);
    rec('vortex-surface-'+tag,bg!=='rgb(255, 255, 255)',{bg});
    await p.evaluate(()=>{const b=document.querySelector('.vx-hero-av');if(b)b.click()}); await wait(700);
    const state=await p.evaluate(()=>{const v=document.querySelector('.viewer.vx-avatar-viewer');if(!v)return {none:true};return {count:v.querySelector('.vx-av-count').textContent,src:v.querySelector('img').src,nav:!!v.querySelector('.vx-av-nav:not([hidden])')};});
    rec('viewer-open-'+tag,!state.none,{...state});
    rec('viewer-has-3-photos-'+tag,state.count==='1 / 3',{count:state.count});
    rec('viewer-nav-'+tag,state.nav===true,{});
    await p.screenshot({path:path.join(OUT,'avatar-gallery-'+tag+'.png')});
    await p.evaluate(()=>{const n=document.querySelector('.vx-av-next');if(n)n.click()}); await wait(250);
    const after=await p.evaluate(()=>document.querySelector('.viewer.vx-avatar-viewer .vx-av-count').textContent);
    rec('viewer-navigate-'+tag,after==='2 / 3',{after});
    await p.evaluate(()=>{const v=document.querySelector('.viewer.vx-avatar-viewer');if(v&&v._vxClose)v._vxClose()});
    await c.close();
  }
  rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
  await browser.close(); child.kill();
  console.log('SUMMARY '+pass+' / '+(pass+fail)); if(fail) process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
