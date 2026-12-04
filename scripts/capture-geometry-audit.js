'use strict';
/* Real VortexGram before/after screenshots for the full-app Telegram geometry audit. */
const path=require('path'),fs=require('fs'),http=require('http');
const {spawn}=require('child_process'),{chromium}=require('playwright'),WebSocket=require('ws');
const root=path.resolve(__dirname,'..');
const PHASE=process.argv[2]||'before';
const PORT=process.argv[3]?+process.argv[3]:3471;
const DB=path.join(root,'.tmp-geometry-'+PORT+'.json');
const OUT=path.join(root,'artifacts','telegram-geometry-comparison');
const AREAS=['application-shell','sidebar','conversation-list','chat-header','messages','composer','profile','group','channel','bot','settings','dialogs','mobile'];
const VIEWPORTS=[['desktop',1440,900],['laptop',1366,768],['tablet',768,1024],['mobile',390,844]];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{
  const data=body?JSON.stringify(body):null;
  const headers={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};
  const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch(e){j={raw:b}}res({status:x.statusCode,json:j})})});
  r.on('error',rej);if(data)r.write(data);r.end();
});}
function sendMsg(token,roomId,content,clientId){return new Promise((resolve,reject)=>{
  const ws=new WebSocket('ws://127.0.0.1:'+PORT,{headers:{Origin:'http://127.0.0.1:'+PORT}});
  const t=setTimeout(()=>{try{ws.close()}catch(e){};resolve(false)},6000);
  ws.on('open',()=>{ws.send(JSON.stringify({type:'auth',token}));setTimeout(()=>ws.send(JSON.stringify({type:'message',roomId,kind:'text',content,clientId})),120)});
  ws.on('message',raw=>{let d;try{d=JSON.parse(raw.toString())}catch(e){return}if(d.type==='message-ack'||d.type==='new-message'){clearTimeout(t);try{ws.close()}catch(e){};resolve(true)}});
  ws.on('error',()=>{clearTimeout(t);resolve(false)});
});}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};
  const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});
  return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);
    c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)});
}
(async()=>{
  fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
  for(const a of AREAS)fs.mkdirSync(path.join(OUT,a),{recursive:true});
  const child=await start();
  const A=await req('POST','/api/register',{username:'ga'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس'});
  const B=await req('POST','/api/register',{username:'gb'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بابک'});
  const g=await req('POST','/api/groups',{name:'گروه هندسه',type:'group'},A.json.token);
  const ch=await req('POST','/api/groups',{name:'کانال هندسه',type:'channel'},A.json.token);
  await req('POST','/api/groups/'+g.json.group.id+'/members',{username:B.json.me.username},A.json.token);
  const rid='group:'+g.json.group.id;
  const seed=Date.now().toString(36);
  await sendMsg(B.json.token,rid,'سلام، وضعیت پروژه چطور پیش میرود؟','geo-a1-'+seed);
  await sendMsg(A.json.token,rid,'عالی است، امروز چند بخش مهم تکمیل شد.','geo-a2-'+seed);
  await sendMsg(B.json.token,rid,'لطفاً فایل طراحی را هم بررسی کنید.','geo-a3-'+seed);
  await sendMsg(A.json.token,rid,'حتماً، همین الان نگاهی میاندازم.','geo-a4-'+seed);
  await wait(400);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  for(const [tag,w,h] of VIEWPORTS){
    const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:w<768,hasTouch:w<768,locale:'fa-IR',colorScheme:'dark'});
    await ctx.addInitScript(o=>{
      localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));
      localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');
      try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}
    },{t:A.json.token,m:A.json.me});
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(tag+': '+String(e)));
    if(PHASE==='before'){
      await p.route('**/index.html',async route=>{
        const resp=await route.fetch();let body=await resp.text();
        body=body.replace(/<link rel="stylesheet" href="tg\/tg-geometry\.css\?v=1"\s*\/>\s*/,'');
        await route.fulfill({response:resp,body});
      });
    }
    await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});await wait(1300);
    await p.waitForFunction(()=>document.querySelectorAll('#cl-items .chat-item').length>=3,null,{timeout:15000}).catch(()=>{});
    await p.evaluate(o=>{window.__me=o.me;window.__other=o.other}, {me:A.json.me,other:B.json.me});
    await p.evaluate(o=>{try{openRoom(o.rid)}catch(e){}},{rid}).catch(()=>{});
    await wait(900);
    await p.evaluate(o=>{
      try{
        if(window.state){state.rooms=state.rooms||{};state.rooms[o.rid]=Object.assign({},state.rooms[o.rid],{name:'گروه هندسه',type:'group'});state.users=state.users||[];state.users.push({username:o.me.username,displayName:'آلیس'},{username:o.other.username,displayName:'بابک'});try{renderRoomHeader()}catch(e){}}
        const banner=document.getElementById('autotr-banner');if(banner)banner.classList.add('hidden');
        const box=document.getElementById('messages');if(box)box.innerHTML='';
        state.lastDay=null;
        const mk=(from,name,content,i)=>({id:'geo-seed-'+i,room:o.rid,from:from,user:{username:from,displayName:name},content:content,time:Date.now()-60000*(8-i),kind:'text'});
        renderMessagesBatch([
          mk(o.other.username,'بابک','سلام، وضعیت پروژه چطور پیش میرود؟',1),
          mk(o.me.username,'آلیس','عالی است، امروز چند بخش مهم تکمیل شد.',2),
          mk(o.other.username,'بابک','لطفاً فایل طراحی را هم بررسی کنید.',3),
          mk(o.me.username,'آلیس','حتماً، همین الان نگاهی میاندازم.',4)
        ]);
        updateMessagesEmpty();
      }catch(e){}
    },{rid,me:A.json.me,other:B.json.me}).catch(()=>{});
    await wait(400);
    const shot=async(area,sel)=>{
      const file=path.join(OUT,area,`${area}-${tag}-${PHASE}${sel?'-element':''}.png`);
      try{
        if(sel){const el=await p.$(sel);if(el)await el.screenshot({path:file,animations:'disabled'});}
        else await p.screenshot({path:file,animations:'disabled'});
        console.log('SHOT',area,tag,PHASE,sel||'page');
      }catch(e){console.log('MISS',area,tag,sel||'page',String(e).slice(0,80));}
    };
    await shot('application-shell');
    await shot('sidebar','#nav-sidebar');
    if(w>=768)await shot('conversation-list','#chat-list-column');
    await shot('chat-header','.conv-head');
    await shot('messages','#messages');
    await shot('composer','.composer');
    await p.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(600);
    await shot('profile');
    await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(200);
    await p.evaluate(r=>window.VXGroupInfo.open(r),'group:'+g.json.group.id);await wait(600);
    await shot('group');
    await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(200);
    await p.evaluate(r=>window.VXGroupInfo.open(r),'group:'+ch.json.group.id);await wait(600);
    await shot('channel');
    await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(200);
    await p.evaluate(()=>window.VXBotInfo.open('vortex_bot'));await wait(600);
    await shot('bot');
    await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(200);
    await p.evaluate(()=>{const b=document.querySelector('[data-nav="settings"]');if(b)b.click()});await wait(500);
    await shot('settings');
    await p.evaluate(()=>{const b=document.querySelector('.conv-head .head-actions button:last-child');if(b)b.click()});await wait(400);
    await shot('dialogs');
    if(tag==='mobile')await shot('mobile');
    await ctx.close();
  }
  await browser.close();child.kill();
  const meta={phase:PHASE,generatedAt:new Date().toISOString(),viewports:VIEWPORTS.map(v=>v[0]),areas:AREAS,errors};
  fs.writeFileSync(path.join(OUT,`capture-${PHASE}.json`),JSON.stringify(meta,null,2),'utf8');
  console.log('DONE',PHASE,'errors',errors.length);
})().catch(e=>{console.error(e);process.exit(1)});
