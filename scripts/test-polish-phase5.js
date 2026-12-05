'use strict';
/* Phase 5 — gallery gestures + branded QR with real save/share. */
const path=require('path'),fs=require('fs'),vm=require('vm'),http=require('http');const {spawn}=require('child_process');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),PORT=3428,BASE='http://127.0.0.1:'+PORT,DB=path.join(root,'.tmp-polish5-db.json');
let pass=0,fail=0;const rec=(n,ok,d)=>{if(ok){pass++;console.log('[PASS]',n,JSON.stringify(d||{}))}else{fail++;console.log('[FAIL]',n,JSON.stringify(d||{}))}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function req(method,p,body,token){return new Promise((res,rej)=>{const d=body?JSON.stringify(body):null;const h={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers:h},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}res({status:x.statusCode,json:j})})});r.on('error',rej);if(d)r.write(d);r.end()})}
function start(){const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};const c=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});return new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);c.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve(c)}});c.on('error',reject)})}
const CAP=[[26,19,7,1],[44,34,10,1],[70,55,15,1],[100,80,20,1],[134,108,26,1],[172,136,18,2],[196,156,20,2],[242,194,24,2],[292,232,30,2],[346,274,18,4]];
const ALIGN=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
function bch(d){let x=d<<10;const bl=v=>{let n=0;while(v){n++;v>>>=1}return n};while(bl(x)>=11)x^=0x537<<(bl(x)-11);return ((d<<10)|x)^0x5412}
function decode(html){
 const vb=html.match(/viewBox="0 0 (\d+) (\d+)"/);const dim=+vb[1],unit=4,quiet=4,size=dim/unit-quiet*2,ver=(size-17)/4;
 const g=Array.from({length:size},()=>new Array(size).fill(0));
 const re=/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"(?: rx="[^"]*")? fill="([^"]+)"/g;let m;
 while((m=re.exec(html))){const x=+m[1],y=+m[2],w=+m[3],f=m[5];if(w===dim)continue;const r=y/unit-quiet,c=x/unit-quiet;if(r>=0&&r<size&&c>=0&&c<size&&f!=='#ffffff')g[r][c]=1;}
 let fmt=0;for(let i=0;i<15;i++){let r,c;if(i<6){r=8;c=i}else if(i<8){r=8;c=i+1}else if(i===8){r=7;c=8}else{r=14-i;c=8}fmt|=g[r][c]<<i;}
 let mask=-1;for(let k=0;k<8;k++)if(bch((1<<3)|k)===fmt)mask=k;if(mask<0)throw new Error('fmt');
 const fn=Array.from({length:size},()=>new Array(size).fill(false));
 [[0,0],[size-7,0],[0,size-7]].forEach(([br,bc])=>{for(let dr=-1;dr<=7;dr++)for(let dc=-1;dc<=7;dc++){const r=br+dr,c=bc+dc;if(r>=0&&r<size&&c>=0&&c<size)fn[r][c]=true;}});
 for(let i=0;i<size;i++){fn[6][i]=fn[i][6]=true;}
 for(let i=0;i<=8;i++){fn[8][i]=fn[i][8]=fn[8][size-1-i]=fn[size-1-i][8]=true;}
 const ac=ALIGN[ver-1];for(const ar of ac)for(const cc of ac){if((ar===6&&cc===6)||(ar===6&&cc===size-7)||(ar===size-7&&cc===6))continue;for(let dr=-2;dr<=2;dr++)for(let dc=-2;dc<=2;dc++){const r=ar+dr,c=cc+dc;if(r>=0&&r<size&&c>=0&&c<size)fn[r][c]=true;}}
 const mf=(k,r,c)=>{switch(k){case 0:return (r+c)%2===0;case 1:return r%2===0;case 2:return c%3===0;case 3:return (r+c)%3===0;case 4:return (Math.floor(r/2)+Math.floor(c/3))%2===0;case 5:return (r*c)%2+(r*c)%3===0;case 6:return ((r*c)%2+(r*c)%3)%2===0;default:return ((r+c)%2+(r*c)%3)%2===0}};
 const bits=[];let up=true;
 for(let col=size-1;col>0;col-=2){if(col===6)col=5;for(let s=0;s<size;s++){const r=up?size-1-s:s;for(let d=0;d<2;d++){const c=col-d;if(fn[r][c])continue;bits.push(g[r][c]^(mf(mask,r,c)?1:0));}}up=!up;}
 const bytes=[];for(let i=0;i+7<bits.length;i+=8){let b=0;for(let k=0;k<8;k++)b=(b<<1)|bits[i+k];bytes.push(b);}
 const [total,dc,el,blocks]=CAP[ver-1];const short=Math.floor(dc/blocks),long=dc%blocks;let off=0;const db=[];
 for(let b=0;b<blocks;b++){db.push(bytes.slice(off,off+short+(b>=blocks-long?1:0)));off+=short+(b>=blocks-long?1:0);}
 const data=[].concat(...db);let bi=0;const take=n=>{let v=0;for(let k=0;k<n;k++){v=(v<<1)|((data[bi>>3]>>(7-(bi&7)))&1);bi++}return v};
 const mode=take(4),len=take(8);let out='';for(let i=0;i<len;i++)out+=String.fromCharCode(take(8));return out;
}
(async()=>{
fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});const child=await start();
const A=await req('POST','/api/register',{username:'p5'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس گالری'});
const at=A.json.token;
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==','base64');
for(let i=1;i<=2;i++){await fetch(BASE+'/api/profile/avatar',{method:'POST',headers:{Authorization:'Bearer '+at},body:(()=>{const f=new FormData();f.append('file',new Blob([PNG],{type:'image/png'}),'av-p5-'+i+'.png');return f;})()});}
const browser=await chromium.launch({channel:'chrome',headless:true});const errors=[];
for(const [tag,w,h] of [['desktop',1440,900],['mobile',390,844]]){
 const c=await browser.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,locale:'fa-IR',colorScheme:'dark',acceptDownloads:true});
 await c.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));localStorage.setItem('vx_theme_pref','night');localStorage.setItem('vx_theme','night');try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:at,m:A.json.me});
 const p=await c.newPage();p.on('pageerror',e=>errors.push(tag+': '+e.message));await p.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);
 await p.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(700);
 await p.evaluate(()=>{var b=document.querySelector('.vx-hero-av');if(b)b.click()});await wait(600);
 const g0=await p.evaluate(()=>{var v=document.querySelector('.vx-avatar-viewer');return v?{count:v.querySelector('.vx-av-count').textContent,img:!!v.querySelector('img')}:null});
 rec('gallery-open-'+tag,!!g0&&g0.img,g0||{});
 // double tap zoom
 await p.evaluate(()=>{var v=document.querySelector('.vx-avatar-viewer');if(v){v._vxClose&&v._vxClose();}});await wait(300);
 await p.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(600);
 await p.evaluate(()=>{var b=document.querySelector('.vx-hero-av');if(b)b.click()});await wait(500);
 await p.evaluate(()=>{var v=document.querySelector('.vx-avatar-viewer');if(v){v.dispatchEvent(new MouseEvent('click',{bubbles:true}));v.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});await wait(200);
 const z=await p.evaluate(()=>{var i=document.querySelector('.vx-avatar-viewer img');return i?i.style.transform:''});
 rec('double-tap-zoom-'+tag,/scale\(2/.test(z),{z});
 await p.evaluate(()=>{var v=document.querySelector('.vx-avatar-viewer');if(v&&v._vxClose)v._vxClose()});
 // QR
 await p.evaluate(()=>{document.querySelectorAll('.tg-sheet-scrim').forEach(x=>x.remove());var b=document.querySelector('.tg-panel-new [data-act="more"]');if(b)b.click()});await wait(350);
 const qi=await p.evaluate(()=>[...document.querySelectorAll('.vx-more-item')].findIndex(x=>x.textContent.includes('QR')));
 await p.evaluate(()=>{var m=document.querySelector('.vx-info-topbar [data-act="more"]');if(m)m.click()});await wait(250);await p.evaluate(()=>{var b=[...document.querySelectorAll('.vx-more-item')].find(x=>x.textContent.includes('QR'));if(b)b.click()});await wait(500);
 const svg=await p.evaluate(()=>{var s=document.querySelector('.gm-sheet .vx-qr-box svg');return s?s.outerHTML:''});
 const grad=await p.evaluate(()=>{var s=document.querySelector('.gm-sheet .vx-qr-box svg');return s?s.innerHTML.includes('linearGradient'):false});
 rec('qr-gradient-'+tag,grad,{});
 let dec='';try{dec=decode(svg)}catch(e){dec='ERR:'+e.message}
 rec('qr-decodes-'+tag,dec===BASE+'/user/'+A.json.me.username,{dec:dec.slice(0,50)});
 const btns=await p.evaluate(()=>[...document.querySelectorAll('.gm-sheet [data-act]')].map(x=>x.dataset.act));
 rec('qr-actions-'+tag,['save-qr','share-qr','copy-qr'].every(x=>btns.includes(x)),{btns});
 if(tag==='desktop'){
   const dl=await Promise.all([p.waitForEvent('download',{timeout:4000}).catch(()=>null),p.evaluate(()=>{var b=document.querySelector('.gm-sheet [data-act="save-qr"]');if(b)b.click()})]);
   rec('qr-save-download',!!dl[0],{file:dl[0]?dl[0].suggestedFilename():null});
 }
 await c.close();
}
rec('no-page-errors',errors.length===0,{errors:errors.slice(0,5)});
await browser.close();child.kill();console.log('SUMMARY '+pass+' / '+(pass+fail));if(fail)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});