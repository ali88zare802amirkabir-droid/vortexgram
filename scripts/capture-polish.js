'use strict';
/* Real before/after captures for the polish phases. Usage: node scripts/capture-polish.js <prefix> */
const path=require('path'),fs=require('fs'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PREFIX=process.argv[2]||'before',PORT=3422,BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-polish-db.json'),OUT=path.join(root,'artifacts','screenshots','polish');fs.mkdirSync(OUT,{recursive:true});
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function shot(p,name){await p.evaluate(()=>{document.querySelectorAll('.vx-info-scroll,.gm-scroll,.gm-sheet-card').forEach(s=>{s.scrollTop=0});});await p.screenshot({path:path.join(OUT,PREFIX+'-'+name+'.png'),animations:'disabled'});console.log('SHOT',PREFIX+'-'+name)}
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
let child=await start();
const A=await req('POST','/api/register',{username:'po'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس پالیش'});
const g=await req('POST','/api/groups',{name:'گروه پالیش',type:'group'},A.json.token);
const ch=await req('POST','/api/groups',{name:'کانال پالیش',type:'channel'},A.json.token);
const gid=g.json.group.id,cid=ch.json.group.id;
// No restart: keep the same registered user alive.

const browser=await chromium.launch({channel:'chrome',headless:true});
for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
 const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
 await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:Object.assign({},A.json.me,{isAdmin:true,isPremium:true})});
 const p=await c.newPage();await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1300);
 const open=async(fn,arg)=>{await p.evaluate(fn,arg);await wait(700)};
 await open(u=>window.VXUserInfo.open(u),A.json.me.username);await shot(p,'user-info-'+tag);
 await p.evaluate(()=>{var b=document.querySelector('.tg-panel-new [data-act="more"]');if(b)b.click()});await wait(350);await shot(p,'user-more-'+tag);
 await p.evaluate(()=>{document.querySelectorAll('.tg-sheet-scrim').forEach(x=>x.remove());document.querySelectorAll('.gm-sheet').forEach(x=>x.remove());});
 await open(r=>window.VXGroupSettings.openInfo(r),'group:'+gid);await shot(p,'group-info-'+tag);
 await open(r=>window.VXComponents.GroupManagementPanel.open(r,'group'),'group:'+gid);await shot(p,'group-edit-'+tag);
 await p.evaluate(()=>{if(VXComponents.GroupManagementPanel)VXComponents.GroupManagementPanel.close();document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove())});await wait(350);
 await open(r=>window.VXGroupSettings.openInfo(r),'group:'+cid);await shot(p,'channel-info-'+tag);
 await p.evaluate(()=>{document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove())});
 await open(()=>window.VXBotInfo.open('vortex_bot'));await shot(p,'bot-info-'+tag);
 await c.close();
}
await browser.close();child.kill();console.log('DONE');
})().catch(e=>{console.error(e);process.exit(1)});
