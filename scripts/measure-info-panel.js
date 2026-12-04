'use strict';
/* Measure the locked geometry against docs/info-panel-spec.md. */
const path=require('path'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=3438,DB=path.join(root,'.tmp-measure-info.json');
const SPEC={panel:424,topbar:56,avatar:96,name:16,status:14,row:56,value:16,label:12,tabs:36,tile:10};
function req(method,p,b,t){return new Promise((res,rej)=>{const d=b?JSON.stringify(b):null,h={'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let s='';x.on('data',c=>s+=c);x.on('end',()=>res(JSON.parse(s)))});r.on('error',rej);if(d)r.write(d);r.end()})}
(async()=>{
const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};
const child=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});
await new Promise(r=>child.stdout.on('data',d=>d.toString().includes('vortexgram on http://localhost:'+PORT)&&r()));
const A=await req('POST','/api/register',{username:'mi'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس'});
const B=await req('POST','/api/register',{username:'mib'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بابک'});
const g=await req('POST','/api/groups',{name:'گروه اندازه',type:'group'},A.token);
const ch=await req('POST','/api/groups',{name:'کانال اندازه',type:'channel'},A.token);
const browser=await chromium.launch({channel:'chrome',headless:true});
let fails=0;
for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500});
 await ctx.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.token,m:A.me});
 const p=await ctx.newPage();await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});await new Promise(r=>setTimeout(r,1200));
 const openers=[['user',()=>window.VXUserInfo.open(JSON.parse(localStorage.getItem('ft_me')).username)],['contact',()=>window.VXUserInfo.open(window.__other)],['group',r=>window.VXGroupInfo.open(r),'group:'+g.group.id],['channel',r=>window.VXGroupInfo.open(r),'group:'+ch.group.id],['bot',()=>window.VXBotInfo.open('vortex_bot')]];
 for(const [name,fn,arg] of openers){
  await p.evaluate(o=>{window.__other=o},B.me.username);
  await p.evaluate(fn,arg).catch(()=>{});
  await new Promise(r=>setTimeout(r,600));
  const m=await p.evaluate(()=>{const q=s=>document.querySelector(s);const px=s=>{const e=q(s);return e?Math.round(e.getBoundingClientRect().width):null};const cw=s=>{const e=q(s);return e?parseFloat(getComputedStyle(e).width):null};const ph=s=>{const e=q(s);return e?Math.round(e.getBoundingClientRect().height):null};const fs=s=>{const e=q(s);return e?parseFloat(getComputedStyle(e).fontSize):null};return {panel:px('.vx-info-panel'),topbar:ph('.vx-info-topbar'),avatar:cw('.vx-hero-av-core'),name:fs('.vx-hero-name'),status:fs('.vx-hero-status'),row:ph('.vx-info-row'),value:fs('.vx-info-value'),label:fs('.vx-info-label'),tabs:ph('.vx-tabs'),tile:q('.vx-media-tile img')?parseFloat(getComputedStyle(q('.vx-media-tile img')).borderTopLeftRadius):null}});
  const spec={...SPEC,panel:w<500?390:424};
  const rows=Object.entries(m).filter(([,v])=>v!==null);
  console.log(`\n${tag}/${name}`);
  for(const [k,v] of rows){const ref=spec[k];const d=Math.abs(v-ref);if(d>1)fails++;console.log(`${k.padEnd(8)} ref=${String(ref).padStart(4)} actual=${String(v).padStart(4)} diff=${d}`)}
  await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));
  await new Promise(r=>setTimeout(r,200));
 }
 await ctx.close();
}
console.log('\nFAILS',fails);await browser.close();child.kill();process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
