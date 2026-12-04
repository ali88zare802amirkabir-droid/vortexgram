'use strict';
/* Real before/after screenshots for the final UI audit: 5 entities x 6 viewports. */
const path=require('path'),fs=require('fs'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PREFIX=process.argv[2]||'after',PORT=process.argv[3]?+process.argv[3]:3442;
const DB=path.join(root,'.tmp-final-ui-'+PORT+'.json'),OUT=path.join(root,'artifacts','screenshots','final-ui-audit');
const VIEWPORTS=[['desktop',1440,900],['laptop',1366,768],['compact',1024,768],['tablet',768,1024],['mobile',390,844],['small',360,800]];
fs.mkdirSync(OUT,{recursive:true});
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
const child=await start();
const A=await req('POST','/api/register',{username:'fa'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس'});
const B=await req('POST','/api/register',{username:'fb'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بابک'});
const g=await req('POST','/api/groups',{name:'گروه بررسی',type:'group'},A.json.token);
const ch=await req('POST','/api/groups',{name:'کانال بررسی',type:'channel'},A.json.token);
const browser=await chromium.launch({channel:'chrome',headless:true});
for(const [tag,w,h] of VIEWPORTS){
 const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<768,hasTouch:w<768,locale:'fa-IR',colorScheme:'dark'});
 await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
 const p=await c.newPage();await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
 const shot=async name=>{await p.evaluate(()=>{document.querySelectorAll('.vx-info-scroll,.gm-scroll').forEach(s=>{s.scrollTop=0})});await p.screenshot({path:path.join(OUT,`${name}-${tag}-${PREFIX}.png`),animations:'disabled'});console.log('SHOT',name,tag,PREFIX)};
 const open=async(fn,arg)=>{await p.evaluate(fn,arg);await wait(650)};
 await open(u=>window.VXUserInfo.open(u),A.json.me.username);await shot('user');
 await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(200);
 await open(u=>window.VXUserInfo.open(u),B.json.me.username);await shot('contact');
 await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(200);
 await open(r=>window.VXGroupInfo.open(r),'group:'+g.json.group.id);await shot('group');
 await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(200);
 await open(r=>window.VXGroupInfo.open(r),'group:'+ch.json.group.id);await shot('channel');
 await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(200);
 await open(()=>window.VXBotInfo.open('vortex_bot'));await shot('bot');
 await c.close();
}
await browser.close();child.kill();console.log('DONE',PREFIX);
})().catch(e=>{console.error(e);process.exit(1)});
