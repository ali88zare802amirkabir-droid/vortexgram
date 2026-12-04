'use strict';
/* Rendered-DOM geometry measurement for the full-app Telegram Desktop transformation.
   Output: artifacts/tg-geometry-measurements.json + readable terminal table. */
const path=require('path'),fs=require('fs'),http=require('http');
const {spawn}=require('child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const PORT=process.argv[2]?+process.argv[2]:3485;
const DB=path.join(root,'.tmp-tg-geo-'+PORT+'.json');
const OUT=path.join(root,'artifacts','tg-geometry-measurements.json');
const VIEWPORTS=[['1920x1080',1920,1080],['1600x900',1600,900],['1440x900',1440,900],['1366x768',1366,768],['1024x768',1024,768],['768x1024',768,1024],['430x932',430,932],['390x844',390,844],['360x800',360,800]];
const SPEC={rail:72,list:336,row:62,avatar:46,header:54,msgMax:430,bubblePadY:11,bubblePadX:8,bubbleRadius:16,composer:52,composerBtn:44,panel:424,infoTopbar:56,infoRow:56,settingsRow:56,modalRadius:12,touch:44,mediaGap:2};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{
 const d=body?JSON.stringify(body):null;
 const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};
 const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch(e){j={raw:b}}res({status:x.statusCode,json:j})})});
 r.on('error',rej);if(d)r.write(d);r.end();
});}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};
 const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});
 return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);
  c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)});
}
function rec(area,view,element,metric,expected,actual,pass,note,tol){
 const diff=(typeof expected==='number'&&typeof actual==='number')?+(actual-expected).toFixed(2):(expected===actual?0:1);
 return {entity:area,viewport:view,element,metric,expected,actual,diff,pass:!!pass,note:note||'',tolerance:tol??0};
}
(async()=>{
 fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
 const child=await start();
 const A=await req('POST','/api/register',{username:'mg'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس'});
 const B=await req('POST','/api/register',{username:'mh'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بابک'});
 const g=await req('POST','/api/groups',{name:'گروه اندازه',type:'group'},A.json.token);
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const records=[],consoleErrors=[];
 for(const [view,w,h] of VIEWPORTS){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:w<768,hasTouch:w<768,locale:'fa-IR',colorScheme:'dark'});
  await ctx.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
  const p=await ctx.newPage();p.on('pageerror',e=>consoleErrors.push(view+': '+String(e)));
  await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
  await p.evaluate(o=>{try{openRoom(o.rid)}catch(e){}},{rid:'group:'+g.json.group.id}).catch(()=>{});
  await wait(700);
  await p.evaluate(o=>{
   try{
    if(window.state){state.rooms=state.rooms||{};state.rooms[o.rid]=Object.assign({},state.rooms[o.rid],{name:'گروه اندازه',type:'group'});state.users=state.users||[];state.users.push({username:o.me.username,displayName:'آلیس'},{username:o.other.username,displayName:'بابک'});}
    const box=document.getElementById('messages');if(box)box.innerHTML='';state.lastDay=null;
    const mk=(from,name,content,i)=>({id:'measure-'+i,room:o.rid,from:from,user:{username:from,displayName:name},content:content,time:Date.now()-60000*(8-i),kind:'text'});
    renderMessagesBatch([mk(o.other.username,'بابک','پیام آزمایشی اندازه گیری',1),mk(o.me.username,'آلیس','پاسخ آزمایشی',2)]);updateMessagesEmpty();
   }catch(e){}
  },{rid:'group:'+g.json.group.id,me:A.json.me,other:B.json.me}).catch(()=>{});
  await wait(300);
  const m=await p.evaluate(()=>{
   const q=s=>document.querySelector(s),cs=s=>q(s)?getComputedStyle(q(s)):null,rect=s=>q(s)?q(s).getBoundingClientRect():null;
   const num=v=>v==null?null:Math.round(parseFloat(v)*100)/100;
   const msgEl=q('#messages .msg:not(:has(.media))');
   const maxMsg=msgEl?getComputedStyle(msgEl).maxWidth:null;
   const bubble=cs('#messages .msg:not(:has(.media)) .bubble');
   const composerBtn=q('.composer .tools button')||q('#composer-mic');
   const testModal=document.createElement('div');testModal.className='modal';testModal.style.display='none';document.body.appendChild(testModal);
   const modalRadius=getComputedStyle(testModal).borderTopLeftRadius;testModal.remove();
   return {
    rail:rect('#nav-sidebar')?num(rect('#nav-sidebar').width):0,
    list:rect('#chat-list-column')?num(rect('#chat-list-column').width):0,
    row:rect('.ci-surface')?num(rect('.ci-surface').height):null,
    avatar:rect('.chat-item .av.md')?num(rect('.chat-item .av.md').width):null,
    header:rect('.conv-head')?num(rect('.conv-head').height):null,
    msgMax:num(maxMsg),
    bubblePadY:bubble?num(bubble.paddingTop):null,
    bubblePadX:bubble?num(bubble.paddingLeft):null,
    bubbleRadius:bubble?num(bubble.borderTopLeftRadius):null,
    composer:rect('.composer')?num(rect('.composer').height):null,
    composerBtn:composerBtn?num(composerBtn.getBoundingClientRect().height):null,
    overflow:Math.max(0,num(document.documentElement.scrollWidth-window.innerWidth)),
    viewport:window.innerWidth
   };
  });
  const check=(element,metric,key,expected,tol,note)=>{if(m[key]==null)return;const pass=Math.abs(m[key]-expected)<=tol;records.push(rec('shell',view,element,metric,expected,m[key],pass,note||'',tol))};
  if(w>=900){check('#nav-sidebar','width','rail',SPEC.rail,2);check('#chat-list-column','width','list',SPEC.list,28,'clamped by viewport');}
  if(w>=768){check('.ci-surface','height','row',SPEC.row,3);check('.chat-item .av.md','width','avatar',SPEC.avatar,2);}
  check('.conv-head','height','header',SPEC.header,3);
  if(m.maxMsg!=null){
    const capOk=w<768?(w<=360?m.maxMsg.includes('90%'):m.maxMsg.includes('86%')):(m.maxMsg.includes('430px')&&m.maxMsg.includes('82%'));
    records.push(rec('shell',view,'#messages .msg','maxWidth',w<768?(w<=360?'90%':'86%'):'min(430px, 82%)',m.maxMsg,capOk,'computed max-width'));
  }
  check('#messages .bubble','paddingBlock','bubblePadY',SPEC.bubblePadY,2);
  check('#messages .bubble','paddingInline','bubblePadX',SPEC.bubblePadX,2);
  check('#messages .bubble','radius','bubbleRadius',SPEC.bubbleRadius,2);
  check('.composer','height','composer',w<768?48:SPEC.composer,3);
  check('.composer button','touchHeight','composerBtn',w<768?SPEC.touch:SPEC.composerBtn,3);
  records.push(rec('shell',view,'#app','horizontalOverflow',0,m.overflow,m.overflow===0));

  // Info panel measurements.
  await p.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username).catch(()=>{});await wait(600);
  const pm=await p.evaluate(()=>{
   const q=s=>document.querySelector(s),cs=s=>q(s)?getComputedStyle(q(s)):null,num=v=>v==null?null:Math.round(parseFloat(v)*100)/100;
   const panel=q('.vx-info-panel');
   return {
    panel:q('.vx-info-panel')?num(q('.vx-info-panel').getBoundingClientRect().width):null,
    topbar:cs('.vx-info-topbar')?num(cs('.vx-info-topbar').height):null,
    row:cs('.vx-info-row')?num(cs('.vx-info-row').height):null,
    mediaGap:q('.vx-media-grid')?num(cs('.vx-media-grid').gap):null,
    blurCount:panel?[...panel.querySelectorAll('*')].filter(x=>{const f=getComputedStyle(x).backdropFilter||'';return f&&f!=='none'}).length:0
   };
  });
  const panelExpected=w<768?w:SPEC.panel;
  if(pm.panel!=null)records.push(rec('profile',view,'.vx-info-panel','width',panelExpected,pm.panel,Math.abs(pm.panel-panelExpected)<=2));
  if(pm.topbar!=null)records.push(rec('profile',view,'.vx-info-topbar','height',SPEC.infoTopbar,pm.topbar,Math.abs(pm.topbar-SPEC.infoTopbar)<=2));
  if(pm.row!=null)records.push(rec('profile',view,'.vx-info-row','height',SPEC.infoRow,pm.row,Math.abs(pm.row-SPEC.infoRow)<=2));
  records.push(rec('profile',view,'.vx-info-panel','backdropLayers',4,pm.blurCount,pm.blurCount<=4));
  await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(200);

  // Settings row.
  await p.evaluate(()=>{const b=document.querySelector('[data-nav="settings"]');if(b)b.click()});await wait(450);
  const sr=await p.evaluate(()=>{
    const e=document.querySelector('.settings-row');if(!e)return null;
    return Math.round(parseFloat(getComputedStyle(e).minHeight)*100)/100;
  });
  if(sr!=null)records.push(rec('settings',view,'.settings-row','minHeight',SPEC.settingsRow,sr,Math.abs(sr-SPEC.settingsRow)<=3,'',3));
  await ctx.close();
 }
 const summary={generatedAt:new Date().toISOString(),viewports:VIEWPORTS.map(v=>v[0]),spec:SPEC,total:records.length,passed:records.filter(r=>r.pass).length,failed:records.filter(r=>!r.pass).length,consoleErrors,records};
 fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify(summary,null,2),'utf8');
 const by={};for(const r of records){by[r.viewport]??={pass:0,fail:0};by[r.viewport][r.pass?'pass':'fail']++}
 console.log('JSON',OUT);console.table(by);
 console.log('TOTAL',summary.total,'PASS',summary.passed,'FAIL',summary.failed,'CONSOLE_ERRORS',consoleErrors.length);
 if(summary.failed||consoleErrors.length){console.log(records.filter(r=>!r.pass).slice(0,40));process.exitCode=1}
 await browser.close();child.kill();
})().catch(e=>{console.error(e);process.exit(1)});
