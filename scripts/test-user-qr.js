'use strict';
/* Feature 7 — real profile QR generated locally, independently decoded in the test. */
const path=require('path'), fs=require('fs'), vm=require('vm'), http=require('http');
const {spawn}=require('child_process'), {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), PORT=3416, BASE='http://127.0.0.1:'+PORT;
const DB=path.join(root,'.tmp-qr-db.json'), OUT=path.join(root,'artifacts','screenshots','user');
let pass=0,fail=0;
const rec=(n,ok,d)=>{ if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}));}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}));} };
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}

// ---- independent QR decoder (does not use qr.js logic) ----
const CAP=[[26,19,7,1],[44,34,10,1],[70,55,15,1],[100,80,20,1],[134,108,26,1],[172,136,18,2],[196,156,20,2],[242,194,24,2],[292,232,30,2],[346,274,18,4]];
const ALIGN=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
function bchFormat(data){let d=data<<10;const bl=v=>{let n=0;while(v){n++;v>>>=1}return n};while(bl(d)>=11)d^=0x537<<(bl(d)-11);return ((data<<10)|d)^0x5412}
function decodeQR(html){
  const vb=html.match(/viewBox="0 0 (\d+) (\d+)"/); if(!vb) throw new Error('no viewBox');
  const dim=+vb[1], unit=4, quiet=4, size=dim/unit-quiet*2, ver=(size-17)/4;
  if(!Number.isInteger(ver)||ver<1||ver>10) throw new Error('bad version '+ver);
  const grid=Array.from({length:size},()=>new Array(size).fill(0));
  const re=/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"(?: rx="[^"]*")? fill="([^"]+)"/g; let mt;
  while((mt=re.exec(html))){const x=+mt[1],y=+mt[2],w=+mt[3],fill=mt[5];if(w===dim)continue;const rr=y/unit-quiet,cc=x/unit-quiet;if(rr>=0&&rr<size&&cc>=0&&cc<size&&fill!=='#ffffff')grid[rr][cc]=1;}
  // format info -> mask
  let fmt=0;
  for(let i=0;i<15;i++){let r,c;if(i<6){r=8;c=i}else if(i<8){r=8;c=i+1}else if(i===8){r=7;c=8}else{r=14-i;c=8}fmt|=grid[r][c]<<i;}
  let mask=-1;for(let k=0;k<8;k++){if(bchFormat((1<<3)|k)===fmt){mask=k;break}}
  if(mask<0) throw new Error('bad format info '+fmt.toString(16));
  // function modules
  const fn=Array.from({length:size},()=>new Array(size).fill(false));
  [[0,0],[size-7,0],[0,size-7]].forEach(([br,bc])=>{for(let dr=-1;dr<=7;dr++)for(let dc=-1;dc<=7;dc++){const rr=br+dr,cc=bc+dc;if(rr>=0&&rr<size&&cc>=0&&cc<size)fn[rr][cc]=true;}});
  for(let i=0;i<size;i++){fn[6][i]=true;fn[i][6]=true;}
  for(let i=0;i<=8;i++){fn[8][i]=true;fn[i][8]=true;fn[8][size-1-i]=true;fn[size-1-i][8]=true;}
  const ac=ALIGN[ver-1];
  for(const ar of ac)for(const cc0 of ac){if((ar===6&&cc0===6)||(ar===6&&cc0===size-7)||(ar===size-7&&cc0===6))continue;for(let dr=-2;dr<=2;dr++)for(let dc=-2;dc<=2;dc++){const rr=ar+dr,cc=cc0+dc;if(rr>=0&&rr<size&&cc>=0&&cc<size)fn[rr][cc]=true;}}
  fn[size-8][8]=true;
  if(ver>=7)for(let vr=0;vr<6;vr++)for(let vc=0;vc<3;vc++){fn[size-11+vc][vr]=true;fn[vr][size-11+vc]=true;}
  // mask unapply
  function mfn(k,r,c){switch(k){case 0:return (r+c)%2===0;case 1:return r%2===0;case 2:return c%3===0;case 3:return (r+c)%3===0;case 4:return (Math.floor(r/2)+Math.floor(c/3))%2===0;case 5:return (r*c)%2+(r*c)%3===0;case 6:return ((r*c)%2+(r*c)%3)%2===0;default:return ((r+c)%2+(r*c)%3)%2===0}}
  const bits=[];let up=true;
  for(let col=size-1;col>0;col-=2){if(col===6)col=5;for(let step=0;step<size;step++){const r=up?size-1-step:step;for(let d=0;d<2;d++){const c=col-d;if(fn[r][c])continue;bits.push(grid[r][c]^(mfn(mask,r,c)?1:0));}}up=!up;}
  const bytes=[];for(let i=0;i+7<bits.length;i+=8){let b=0;for(let k=0;k<8;k++)b=(b<<1)|bits[i+k];bytes.push(b);}
  const [total,dataCap,eccLen,blocks]=CAP[ver-1];
  const short=Math.floor(dataCap/blocks),long=dataCap%blocks,lens=[];for(let b=0;b<blocks;b++)lens.push(short+(b>=blocks-long?1:0));
  const db=[];let off=0;for(const len of lens){db.push(bytes.slice(off,off+len));off+=len;}
  const data=[].concat(...db);
  let bi=0;const take=n=>{let v=0;for(let k=0;k<n;k++){v=(v<<1)|((data[bi>>3]>>(7-(bi&7)))&1);bi++}return v};
  const mode=take(4),len=take(8);if(mode!==4)throw new Error('mode '+mode+' mask '+mask+' fmt '+fmt.toString(16)+' size '+size+' bytes '+bytes.slice(0,6).join(','));
  let out='';for(let i=0;i<len;i++)out+=String.fromCharCode(take(8));
  return out;
}

(async()=>{
  // local encoder/decoder sanity check
  const sandbox={window:{},Uint8Array,Math,Array,String,Number,Error,console};vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root,'public','qr.js'),'utf8'),sandbox);
  const sample='http://127.0.0.1:3416/user/test_user';
  const generated=sandbox.window.VXQR.svg(sample,{unit:4,quiet:4});
  rec('qr-local-decodes',decodeQR(generated.html)===sample,{version:generated.version});

  fs.rmSync(DB,{force:true}); fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true}); fs.mkdirSync(OUT,{recursive:true});
  const child=await start();
  const A=await req('POST','/api/register',{username:'qr'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس QR'});
  const B=await req('POST','/api/register',{username:'qrb'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'راد'});
  const at=A.json.token, bn=B.json.me.username;
  const browser=await chromium.launch({channel:'chrome',headless:true}); const errors=[];
  for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark'});
    await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:at,m:A.json.me});
    const p=await c.newPage(); p.on('pageerror',e=>errors.push(tag+': '+e.message));
    await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'}); await wait(1100);
    rec('vxqr-loaded-'+tag,await p.evaluate(()=>!!(window.VXQR&&window.VXQR.svg)),{});
    await p.evaluate(u=>window.VXUserInfo.open(u),bn); await wait(700);
    await p.evaluate(()=>{document.querySelectorAll('.tg-sheet-scrim').forEach(x=>x.remove());var b=document.querySelector('.tg-panel-new [data-act="more"]');if(b)b.click()}); await wait(400);
    await p.evaluate(()=>{var m=document.querySelector('.vx-info-topbar [data-act="more"]');if(m)m.click()}); await wait(250);
    const hasQr=await p.evaluate(()=>[...document.querySelectorAll('.vx-more-item')].some(x=>x.textContent.includes('QR')));
    rec('qr-more-item-'+tag,hasQr,{});
    await p.evaluate(()=>{var b=[...document.querySelectorAll('.vx-more-item')].find(x=>x.textContent.includes('QR'));if(b)b.click()}); await wait(500);
    const svg=await p.evaluate(()=>{var s=document.querySelector('.gm-sheet .vx-qr-box svg');return s?s.outerHTML:''});
    rec('qr-svg-rendered-'+tag,!!svg,{len:svg.length});
    if(svg){ let decoded='';try{decoded=decodeQR(svg)}catch(e){decoded='ERR:'+e.message}
      rec('qr-decodes-to-profile-'+tag,decoded===BASE+'/user/'+bn,{decoded}); }
    await p.screenshot({path:path.join(OUT,'profile-qr-'+tag+'.png')});
    await c.close();
  }
  rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
  await browser.close(); child.kill();
  console.log('SUMMARY '+pass+' / '+(pass+fail)); if(fail) process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
