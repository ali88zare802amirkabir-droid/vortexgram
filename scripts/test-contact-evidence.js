const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const SHOT_DIR = path.join('screenshots','phase1-attach');
function ensureDir(p){fs.mkdirSync(p,{recursive:true});}
function req(method,urlPath,body,token){return new Promise((resolve,reject)=>{const u=new URL(BASE+urlPath);const data=body?JSON.stringify(body):null;const opts={method,hostname:u.hostname,port:u.port||3000,path:u.pathname+u.search,headers:{'Content-Type':'application/json','Origin':BASE,...(token?{Authorization:'Bearer '+token}:{})}};if(data)opts.headers['Content-Length']=Buffer.byteLength(data);const r=http.request(opts,(res)=>{let buf='';res.on('data',c=>buf+=c);res.on('end',()=>{let json=null;try{json=JSON.parse(buf);}catch{json=buf;}resolve({status:res.statusCode,json,raw:buf});});});r.on('error',reject);if(data)r.write(data);r.end();});}
async function reg(u,p,d){const r=await req('POST','/api/register',{username:u,password:p,displayName:d}); if(r.status>=400) throw new Error('reg fail '+r.status+' '+JSON.stringify(r.json)); return r.json;}
async function wait(ms){return new Promise(r=>setTimeout(r,ms));}
(async()=>{
  ensureDir(SHOT_DIR);
  const run='ct'+Date.now().toString(36).slice(-5);
  const A=await reg(run+'a','Test12345!','Alice Contact');
  const B=await reg(run+'b','Test12345!','Bob Contact');
  const aTok=A.token||A.accessToken; const bTok=B.token||B.accessToken;
  const aMe=A.me||A.user||{username:run+'a',displayName:'Alice Contact'}; const bMe=B.me||B.user||{username:run+'b',displayName:'Bob Contact'};
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const out=[];
  const cases=[
    {name:'desktop-1440-light',vp:{width:1440,height:900},theme:'light'},
    {name:'mobile-390-dark',vp:{width:390,height:844,isMobile:true,hasTouch:true},theme:'dark'},
  ];
  for(const c of cases){
    const ctxA=await browser.newContext({viewport:c.vp,isMobile:!!c.vp.isMobile,hasTouch:!!c.vp.hasTouch,locale:'fa-IR',colorScheme:c.theme==='dark'?'dark':'light'});
    const ctxB=await browser.newContext({viewport:c.vp,isMobile:!!c.vp.isMobile,hasTouch:!!c.vp.hasTouch,locale:'fa-IR',colorScheme:c.theme==='dark'?'dark':'light'});
    try{
      await ctxA.addInitScript(({token,me,theme,other})=>{try{
        localStorage.setItem('ft_token',token);
        localStorage.setItem('ft_me',JSON.stringify(me));
        localStorage.setItem('ft_me_ts',String(Date.now()));
        localStorage.setItem('vx_theme_pref',theme);
        localStorage.setItem('vx_theme',theme==='dark'?'night':'day');
        localStorage.setItem('vx_theme_auto','off');
        localStorage.setItem('vx_contacts_'+me.username, JSON.stringify({[other.username]: {username:other.username, displayName:other.displayName||other.username, name:other.displayName||other.username}}));
      }catch(e){}},{token:aTok,me:aMe,theme:c.theme,other:bMe});
      await ctxB.addInitScript(({token,me,theme})=>{try{localStorage.setItem('ft_token',token);localStorage.setItem('ft_me',JSON.stringify(me));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref',theme);localStorage.setItem('vx_theme',theme==='dark'?'night':'day');localStorage.setItem('vx_theme_auto','off');}catch(e){}},{token:bTok,me:bMe,theme:c.theme});
      const pA=await ctxA.newPage(); const pB=await ctxB.newPage();
      pA.setDefaultTimeout(25000); pB.setDefaultTimeout(25000);
      await pA.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});
      await pB.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});
      await pA.waitForTimeout(1800); await pB.waitForTimeout(1800);
      await pA.evaluate(t=>{try{window.VXDesign&&window.VXDesign.setPref(t);}catch(e){}},c.theme).catch(()=>{});
      await pB.evaluate(t=>{try{window.VXDesign&&window.VXDesign.setPref(t);}catch(e){}},c.theme).catch(()=>{});
      const room='dm:'+[aMe.username,bMe.username].sort().join('|');
      await pA.evaluate(async r=>{try{if(typeof openRoom==='function') openRoom(r);}catch(e){}},room);
      await pB.evaluate(async r=>{try{if(typeof openRoom==='function') openRoom(r);}catch(e){}},room);
      await pA.waitForTimeout(1800); await pB.waitForTimeout(1800);
      // open attach and click contact
      await pA.evaluate(()=>{const pop=document.getElementById('attach-pop'); if(pop&&pop.classList.contains('open')){try{closeAttachPop({immediate:true});}catch(e){}}}).catch(()=>{});
      await pA.click('#composer-attach');
      await pA.waitForTimeout(350);
      await pA.locator('#attach-pop [data-type="contact"]').click();
      await pA.waitForTimeout(900);
      const picker=await pA.evaluate(()=>!!document.querySelector('.contact-pick-modal'));
      const shotPick=path.join(SHOT_DIR,`${c.name}-contact-picker-evidence.png`);
      await pA.screenshot({path:shotPick,animations:'disabled'}).catch(()=>{});
      let picked=false, hasCard=false, text='';
      if(picker){
        picked=await pA.evaluate(()=>{const b=document.querySelector('.contact-pick-item'); if(b){b.click(); return true;} return false;});
        await pA.waitForTimeout(4500);
        const shotSent=path.join(SHOT_DIR,`${c.name}-contact-sent-evidence.png`);
        await pA.screenshot({path:shotSent,animations:'disabled'}).catch(()=>{});
        const resB=await pB.evaluate(()=>{const msgs=[...document.querySelectorAll('.msg')]; const m=[...msgs].reverse().find(el=>el.querySelector('.contact-card')); return {hasCard:!!m,text:m?m.innerText.slice(0,160): (msgs[msgs.length-1]?msgs[msgs.length-1].innerText.slice(0,120):'')};});
        hasCard=resB.hasCard; text=resB.text;
        const shotRecv=path.join(SHOT_DIR,`${c.name}-contact-received-evidence.png`);
        await pB.screenshot({path:shotRecv,animations:'disabled'}).catch(()=>{});
      }
      out.push({case:c.name,picker,picked,hasCard,text,shotPick});
      console.log(JSON.stringify(out[out.length-1]));
    } finally { await ctxA.close(); await ctxB.close(); }
  }
  fs.writeFileSync('docs/contact-evidence.json', JSON.stringify({run,aMe:aMe.username,bMe:bMe.username,out},null,2));
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
