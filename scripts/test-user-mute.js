'use strict';
/* Feature 2 — real mute presets from the user panel. 1440x900 + 390x844. */
const path=require('path'), fs=require('fs'), http=require('http');
const {spawn}=require('child_process'), {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), PORT=3411, BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-mute-db.json'), OUT=path.join(root,'artifacts','screenshots','user');
let pass=0,fail=0;
const rec=(n,ok,d)=>{ if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}));}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}));} };
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
(async()=>{
  fs.rmSync(DB,{force:true}); fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true}); fs.mkdirSync(OUT,{recursive:true});
  const child=await start();
  const A=await req('POST','/api/register',{username:'mu'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس بیصدا'});
  const B=await req('POST','/api/register',{username:'nb'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'نبی'});
  const at=A.json.token, an=A.json.me.username, bn=B.json.me.username;
  const rid='dm:'+[an,bn].sort().join('|');
  const browser=await chromium.launch({channel:'chrome',headless:true}); const errors=[];
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
    await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:at,m:A.json.me});
    const p=await c.newPage(); p.on('pageerror',e=>errors.push(tag+': '+e.message));
    await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await wait(1100);
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(700);
    await p.evaluate(()=>{var b=document.querySelector('.tg-panel-new [data-act="mute"]');if(b)b.click()}); await wait(450);
    const sheet=await p.evaluate(()=>{
      var s=document.querySelector('.gm-sheet'); if(!s) return null;
      var card=s.querySelector('.gm-sheet-card'); var r=card?card.getBoundingClientRect():{x:0,y:0,width:0,height:0};
      return {centered:s.classList.contains('gm-sheet-centered'),cx:r.x+r.width/2,cy:r.y+r.height/2,vw:innerWidth,vh:innerHeight,top:r.top,bottom:r.bottom};
    });
    rec('mute-sheet-centered-'+tag,!!(sheet&&sheet.centered&&Math.abs(sheet.cx-sheet.vw/2)<2&&sheet.top>-1&&sheet.bottom<=sheet.vh+1),sheet);
    const opts=await p.evaluate(()=>[...document.querySelectorAll('.gm-sheet input[name="vx-mute-until"]')].map(x=>x.value));
    rec('mute-options-'+tag,['1h','4h','8h','1d','3d','forever'].every(x=>opts.includes(x)),{opts});
    await p.screenshot({path:path.join(OUT,'mute-sheet-'+tag+'.png')});
    await p.evaluate(()=>{var r=document.querySelector('.gm-sheet input[name="vx-mute-until"][value="1h"]');if(r)r.checked=true;var b=document.querySelector('.gm-sheet [data-act="apply"]');if(b)b.click()}); await wait(700);
    const st1=await p.evaluate(r=>{var st0=(typeof state!=='undefined'&&state)||window.state||{};var s=(st0.chatState&&st0.chatState[r])||{};return {muted:s.muted,until:s.mutedUntil}},rid);
    rec('mute-1h-applied-'+tag,st1.muted===true&&typeof st1.until==='number'&&st1.until>Date.now(),st1);
    // persistence: reload and read the server-delivered chat state again
    await p.reload({waitUntil:'domcontentloaded'}); await wait(1200);
    const st2=await p.evaluate(r=>{var st0=(typeof state!=='undefined'&&state)||window.state||{};var s=(st0.chatState&&st0.chatState[r])||{};return {muted:s.muted,until:s.mutedUntil}},rid);
    rec('mute-persisted-'+tag,st2.muted===true&&st2.until===st1.until,st2);
    // custom duration
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(600);
    await p.evaluate(()=>{var b=document.querySelector('.tg-panel-new [data-act="mute"]');if(b)b.click()}); await wait(400);
    var future=new Date(Date.now()+3*86400000);
    var iso=future.getFullYear()+'-'+String(future.getMonth()+1).padStart(2,'0')+'-'+String(future.getDate()).padStart(2,'0')+'T'+String(future.getHours()).padStart(2,'0')+':'+String(future.getMinutes()).padStart(2,'0');
    await p.fill('.gm-sheet #mu-until',iso);
    await p.evaluate(()=>{var b=document.querySelector('.gm-sheet [data-mute="custom"]');if(b)b.click()}); await wait(700);
    const st3=await p.evaluate(r=>{var st0=(typeof state!=='undefined'&&state)||window.state||{};return (st0.chatState&&st0.chatState[r])||{}},rid);
    rec('mute-custom-'+tag,st3.muted===true&&typeof st3.mutedUntil==='number'&&Math.abs(st3.mutedUntil-future.getTime())<120000,{until:st3.mutedUntil});
    // unmute
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(600);
    await p.evaluate(()=>{var b=document.querySelector('.tg-panel-new [data-act="mute"]');if(b)b.click()}); await wait(400);
    await p.evaluate(()=>{var b=document.querySelector('.gm-sheet [data-mute="off"]');if(b)b.click()}); await wait(700);
    const st4=await p.evaluate(r=>{var st0=(typeof state!=='undefined'&&state)||window.state||{};return (st0.chatState&&st0.chatState[r])||{}},rid);
    rec('mute-off-'+tag,st4.muted===false&&st4.mutedUntil===null,st4);
    // The panel must still close cleanly after muting (the reported bug).
    await p.evaluate(()=>{var b=document.querySelector('.tg-panel-new [data-act="close"]');if(b)b.click()}); await wait(520);
    const closed=await p.evaluate(()=>({open:!!document.querySelector('.tg-panel-new.is-open'),scrim:!!document.querySelector('.tg-scrim-new.is-open')}));
    rec('panel-closes-after-mute-'+tag,!closed.open&&!closed.scrim,closed);
    await c.close();
  }

  // ---- group & channel mute share the same Telegram sheet (VXInfoMute) ----
  const grp = await req('POST', '/api/groups', { name: 'گروه بی‌صدا' }, at);
  const chan = await req('POST', '/api/groups', { name: 'کانال بی‌صدا', type: 'channel' }, at);
  const entities = [['group', grp.json && grp.json.group && grp.json.group.id], ['channel', chan.json && chan.json.group && chan.json.group.id]];
  const gctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR', colorScheme: 'dark' });
  await gctx.addInitScript(o => { localStorage.setItem('ft_token', o.t); localStorage.setItem('ft_me', JSON.stringify(o.m)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', 'night'); localStorage.setItem('vx_theme', 'night'); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {} }, { t: at, m: A.json.me });
  const gp = await gctx.newPage(); gp.on('pageerror', e => errors.push('entity: ' + e.message));
  await gp.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await wait(1200);
  for (const [kind, gid] of entities) {
    if (!gid) { rec('entity-create-' + kind, false, { group: grp.json, channel: chan.json }); continue; }
    const rid2 = 'group:' + gid;
    await gp.evaluate(r => window.VXGroupInfo.open(r), rid2); await wait(750);
    const opened = await gp.evaluate(() => ({ panel: !!document.querySelector('.tg-panel-new.is-open'), label: (document.querySelector('.tg-panel-new [data-act="mute"] .vx-action-label') || {}).textContent }));
    rec(kind + '-panel-open', !!opened.panel, opened);
    await gp.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="mute"]'); if (b) b.click(); }); await wait(450);
    const sheet2 = await gp.evaluate(() => {
      const s = document.querySelector('.gm-sheet'); if (!s) return null;
      const card = s.querySelector('.gm-sheet-card'); const r = card ? card.getBoundingClientRect() : { x: 0, y: 0, width: 0, height: 0 };
      return { centered: s.classList.contains('gm-sheet-centered'), cx: r.x + r.width / 2, vw: innerWidth, opts: [...s.querySelectorAll('input[name="vx-mute-until"]')].map(x => x.value) };
    });
    rec(kind + '-mute-sheet', !!(sheet2 && sheet2.centered && Math.abs(sheet2.cx - sheet2.vw / 2) < 2 && ['1h', '4h', '8h', '1d', '3d', 'forever'].every(x => sheet2.opts.includes(x))), sheet2);
    await gp.evaluate(() => { const r = document.querySelector('.gm-sheet input[value="forever"]'); if (r) r.checked = true; const b = document.querySelector('.gm-sheet [data-act="apply"]'); if (b) b.click(); }); await wait(750);
    const s1 = await gp.evaluate(r => { const st0 = (typeof state !== 'undefined' && state) || window.state || {}; return (st0.chatState && st0.chatState[r]) || {}; }, rid2);
    rec(kind + '-muted', s1.muted === true && s1.mutedUntil === 'forever', s1);
    const stay = await gp.evaluate(() => ({ open: !!document.querySelector('.tg-panel-new.is-open'), label: (document.querySelector('.tg-panel-new [data-act="mute"] .vx-action-label') || {}).textContent }));
    rec(kind + '-panel-stays-open-after-mute', !!(stay.open && /اعلان روشن/.test(stay.label || '')), stay);
    await gp.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="mute"]'); if (b) b.click(); }); await wait(450);
    await gp.evaluate(() => { const b = document.querySelector('.gm-sheet [data-mute="off"]'); if (b) b.click(); }); await wait(750);
    const s2 = await gp.evaluate(r => { const st0 = (typeof state !== 'undefined' && state) || window.state || {}; return (st0.chatState && st0.chatState[r]) || {}; }, rid2);
    rec(kind + '-unmuted', s2.muted === false && s2.mutedUntil === null, s2);
    await gp.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="close"]'); if (b) b.click(); }); await wait(520);
    const closed2 = await gp.evaluate(() => ({ open: !!document.querySelector('.tg-panel-new.is-open'), scrim: !!document.querySelector('.tg-scrim-new.is-open') }));
    rec(kind + '-closes-after-mute', !closed2.open && !closed2.scrim, closed2);
  }
  await gctx.close();
  rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
  await browser.close(); child.kill();
  console.log('SUMMARY '+pass+' / '+(pass+fail)); if(fail) process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
