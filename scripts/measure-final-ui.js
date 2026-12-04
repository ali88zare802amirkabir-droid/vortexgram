'use strict';
/* Rendered-browser measurements for the final UI audit (6 viewports, 5 entities). */
const path=require('path'),fs=require('fs'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=process.argv[2]?+process.argv[2]:3445,DB=path.join(root,'.tmp-final-measure.json');
const VIEWPORTS=[['desktop',1440,900],['laptop',1366,768],['compact',1024,768],['tablet',768,1024],['mobile',390,844],['small',360,800]];
const SPEC={panel:424,topbar:56,avatar:96,row:56,icon:24,value:16,label:12,tabs:36,tile:10,member:56,memberAvatar:42,danger:56};
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};
const child=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});
await new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);child.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT))resolve()});child.on('error',reject)});
const A=await req('POST','/api/register',{username:'fm'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس'});
const B=await req('POST','/api/register',{username:'fn'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بابک'});
const g=await req('POST','/api/groups',{name:'گروه اندازه',type:'group'},A.json.token);
const ch=await req('POST','/api/groups',{name:'کانال اندازه',type:'channel'},A.json.token);
const browser=await chromium.launch({channel:'chrome',headless:true});
let fail=0;
for(const [tag,w,h] of VIEWPORTS){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:w<768,hasTouch:w<768,locale:'fa-IR',colorScheme:'dark'});
 await ctx.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
 const p=await ctx.newPage();await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});await new Promise(r=>setTimeout(r,1200));
 const entries=[['user',()=>window.VXUserInfo.open(JSON.parse(localStorage.getItem('ft_me')).username)],['contact',()=>window.VXUserInfo.open(window.__other)],['group',r=>window.VXGroupInfo.open(r),'group:'+g.json.group.id],['channel',r=>window.VXGroupInfo.open(r),'group:'+ch.json.group.id],['bot',()=>window.VXBotInfo.open('vortex_bot')]];
 for(const [name,fn,arg] of entries){
  await p.evaluate(o=>{window.__other=o},B.json.me.username);
  await p.evaluate(fn,arg).catch(()=>{});await new Promise(r=>setTimeout(r,600));
  const m=await p.evaluate(()=>{
   const q=s=>document.querySelector(s);const w=s=>{const e=q(s);return e?parseFloat(getComputedStyle(e).width):null};const hh=s=>{const e=q(s);return e?parseFloat(getComputedStyle(e).height):null};const fs=s=>{const e=q(s);return e?parseFloat(getComputedStyle(e).fontSize):null};
   const val=q('.vx-info-value');const valCs=val?getComputedStyle(val):null;
   return {panel:Math.round(q('.vx-info-panel').getBoundingClientRect().width),topbar:hh('.vx-info-topbar'),avatar:w('.vx-hero-av-core'),row:hh('.vx-info-row'),icon:w('.vx-info-ic'),value:fs('.vx-info-value'),label:fs('.vx-info-label'),tabs:hh('.vx-tabs'),tile:q('.vx-media-tile img')?parseFloat(getComputedStyle(q('.vx-media-tile img')).borderTopLeftRadius):null,member:hh('.vx-info-row'),memberAvatar:w('.vx-stack i'),danger:hh('.vx-danger-row'),ellipsis:valCs?valCs.textOverflow:'',nowrap:valCs?valCs.whiteSpace:'',pageOverflow:document.documentElement.scrollWidth-window.innerWidth,blurCount:[...document.querySelectorAll('.vx-info-panel *')].filter(x=>{const f=getComputedStyle(x).backdropFilter||'';return f&&f!=='none'}).length};
  });
  const spec={...SPEC,panel:w<768?w:SPEC.panel};
  const rows=[];
  for(const k of ['panel','topbar','avatar','row','icon','value','label','tabs','tile','member','memberAvatar','danger']){
   if(m[k]==null)continue;const d=Math.abs(m[k]-spec[k]);if(d>1)fail++;rows.push(`${k}:${spec[k]}/${m[k]}/${d}`);
  }
  console.log(`${tag}/${name}|`+rows.join('|'));
  if(m.pageOverflow>1){fail++;console.log('pageOverflow',m.pageOverflow)}
  if(m.blurCount>4){fail++;console.log('blurCount',m.blurCount,tag,name)}
  if(name==='user'||name==='contact'){const ok=m.ellipsis==='ellipsis'&&m.nowrap==='nowrap';if(!ok)fail++;console.log('linkClamp   ',ok?'pass':'FAIL',m.ellipsis,m.nowrap)}
  await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await new Promise(r=>setTimeout(r,200));
 }
 await ctx.close();
}
console.log('\nFAIL_COUNT',fail);await browser.close();child.kill();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
