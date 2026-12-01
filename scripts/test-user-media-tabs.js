'use strict';
/* Feature 5 — real tab counters, contacts tab and common groups. 1440x900 + 390x844. */
const path=require('path'), fs=require('fs'), http=require('http');
const {spawn}=require('child_process'), {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), PORT=3414, BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-tabs-db.json'), OUT=path.join(root,'artifacts','screenshots','user');
let pass=0,fail=0;
const rec=(n,ok,d)=>{ if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}));}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}));} };
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
  fs.rmSync(DB,{force:true}); fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true}); fs.mkdirSync(OUT,{recursive:true});
  const child=await start();
  const A=await req('POST','/api/register',{username:'tb'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس تبها'});
  const B=await req('POST','/api/register',{username:'tg'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'گیتا'});
  const at=A.json.token, an=A.json.me.username, bn=B.json.me.username;
  const grp=await req('POST','/api/groups',{name:'گروه مشترک واقعی',type:'group'},at);
  const gid=grp.json.group.id;
  const add=await req('POST','/api/groups/'+gid+'/members',{username:bn},at);
  rec('group-member-added',add.status===200||add.status===409,{status:add.status});
  await req('PATCH','/api/user/'+bn+'/contact',null,at);
  const rid='dm:'+[an,bn].sort().join('|');

  const browser=await chromium.launch({channel:'chrome',headless:true}); const errors=[];
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
    await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:at,m:A.json.me});
    const p=await c.newPage(); p.on('pageerror',e=>errors.push(tag+': '+e.message));
    await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await wait(1100);
    // real messages in the DM (one link + one voice) via the app's own websocket
    await p.evaluate(r=>{var st=(typeof state!=='undefined'&&state)||{};if(st.ws&&st.ws.readyState===1){
      st.ws.send(JSON.stringify({type:'message',roomId:r,kind:'text',content:'https://example.org/test',link:'https://example.org/test'}));
      st.ws.send(JSON.stringify({type:'message',roomId:r,kind:'voice',src:'/uploads/voice-test.ogg'}));
    }},rid); await wait(1000);
    const counts=await req('GET','/api/user/'+bn+'/media/counts',null,at);
    rec('counts-real-'+tag,counts.json.links>=1&&counts.json.voice>=1&&counts.json.groups>=1,{links:counts.json.links,voice:counts.json.voice,groups:counts.json.groups});
    // own panel: contacts tab has a real counter
    await p.evaluate(u=>window.VXUserInfo.open(u),an); await wait(700);
    const selfTab=await p.evaluate(()=>{var t=document.querySelector('.vx-tab[data-tab="contacts"]');return t?t.textContent.trim():''});
    rec('contacts-counter-'+tag,/\d/.test(selfTab),{selfTab});
    // contact panel: counters + real common groups tab
    await p.evaluate(()=>{document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove())});
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(750);
    const pageCounts=await p.evaluate(u=>fetch('/api/user/'+encodeURIComponent(u)+'/media/counts',{headers:{Authorization:'Bearer '+localStorage.getItem('ft_token')}}).then(r=>r.json()).catch(e=>({err:String(e)})),bn);
    rec('page-counts-'+tag,!!(pageCounts&&pageCounts.groups>=1),{pageCounts});
    const mediaTab=await p.evaluate(()=>{var t=document.querySelector('.vx-tab[data-tab="media"]');return t?t.textContent.trim():''});
    const grpTab=await p.evaluate(()=>{var t=document.querySelector('.vx-tab[data-tab="groups"]');return t?t.textContent.trim():''});
    const linksTab=await p.evaluate(()=>{var t=document.querySelector('.vx-tab[data-tab="links"]');return t?t.textContent.trim():''});
    const voiceTab=await p.evaluate(()=>{var t=document.querySelector('.vx-tab[data-tab="voice"]');return t?t.textContent.trim():''});
    rec('tab-counters-rendered-'+tag,/\d/.test(linksTab)&&/\d/.test(voiceTab)&&/\d/.test(grpTab),{linksTab,voiceTab,grpTab});
    await p.evaluate(()=>{var t=document.querySelector('.vx-tab[data-tab="groups"]');if(t)t.click()}); await wait(650);
    const names=await p.evaluate(()=>[...document.querySelectorAll('#vx-tab-body .vx-list-title')].map(x=>x.textContent.trim()));
    rec('common-groups-real-'+tag,names.some(n=>n.includes('گروه مشترک واقعی')),{names});
    await p.screenshot({path:path.join(OUT,'media-tabs-'+tag+'.png')});
    await c.close();
  }
  rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
  await browser.close(); child.kill();
  console.log('SUMMARY '+pass+' / '+(pass+fail)); if(fail) process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
