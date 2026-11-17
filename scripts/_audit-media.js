const { chromium } = require('playwright');
const http = require('http');
const BASE = 'http://localhost:3000';
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE+p); const d=body?JSON.stringify(body):null; const h={'Content-Type':'application/json',Origin:BASE,...(token?{Authorization:'Bearer '+token}:{})}; if(d)h['Content-Length']=Buffer.byteLength(d); const r=http.request({method,hostname:u.hostname,port:u.port,path:u.pathname,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end();}); }
// minimal 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==','base64');
(async()=>{
  const run='am'+Date.now().toString(36).slice(-4);
  const reg=await req('POST','/api/register',{username:run,password:'Test12345!',displayName:run});
  const tok=reg.json.token, me=reg.json.me||{username:run,displayName:run};
  const b=await chromium.launch({channel:'chrome',headless:true});
  for(const theme of ['light','dark']){
    const c=await b.newContext({viewport:{width:1200,height:800},locale:'fa-IR',colorScheme:theme==='dark'?'dark':'light'});
    await c.addInitScript(({token,me,theme})=>{localStorage.setItem('ft_token',token);localStorage.setItem('ft_me',JSON.stringify(me));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref',theme);localStorage.setItem('vx_theme',theme==='dark'?'night':'day');localStorage.setItem('vx_theme_auto','off');},{token:tok,me,theme});
    const p=await c.newPage();
    await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await p.waitForTimeout(1300);
    await p.evaluate(t=>{try{VXDesign.setPref(t)}catch(e){}},theme);
    // open gallery preview via direct call with a video-like file
    const diag=await p.evaluate(async(b64)=>{
      const bin=atob(b64);const arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);
      const f=new File([arr],'clip.mp4',{type:'video/mp4'});
      if(typeof openAttachPreviewModal!=='function') return {error:'no openAttachPreviewModal'};
      openAttachPreviewModal([f],'gallery');
      await new Promise(r=>setTimeout(r,300));
      const modal=document.querySelector('.attach-preview-modal');
      const cell=document.querySelector('.attach-send-item video');
      const ta=document.querySelector('#attach-caption');
      const cs=modal?getComputedStyle(modal):null;
      const ts=ta?getComputedStyle(ta):null;
      return {
        modalBg: cs?cs.backgroundColor:null,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        theme: document.documentElement.getAttribute('data-theme'),
        hasVideo: !!cell,
        videoPoster: cell?cell.poster:null,
        videoReadyState: cell?cell.readyState:null,
        textareaBg: ts?ts.backgroundColor:null,
        textareaColor: ts?ts.color:null,
      };
    },PNG.toString('base64'));
    console.log('THEME',theme,JSON.stringify(diag));
    await p.screenshot({path:`screenshots/audit-preview-${theme}.png`});
    await c.close();
  }
  await b.close();
  // Range test via HTTP against a real uploaded file
  // upload first using browser fetch
  const cb=await b2();
  async function b2(){return null;}
})().catch(e=>{console.error(e);process.exit(1)});
