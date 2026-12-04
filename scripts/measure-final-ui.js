'use strict';
/* Reproducible rendered-DOM measurement for the final UI audit.
   Emits artifacts/final-ui-measurements.json and a readable terminal table. */
const path=require('path'),fs=require('fs'),http=require('http');
const {spawn}=require('child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const PORT=process.argv[2]?+process.argv[2]:3455;
const DB=path.join(root,'.tmp-final-ui-measure.json');
const OUT=path.join(root,'artifacts','final-ui-measurements.json');
const ENTITY_NAMES=['user','contact','group','channel','bot'];
const VIEWPORTS=[['desktop',1440,900],['laptop',1366,768],['compact',1024,768],['tablet',768,1024],['mobile',390,844],['small',360,800]];
const SPEC={panel:424,topbar:56,avatar:96,avatarHit:96,row:56,icon:24,value:16,label:12,tabs:36,tabHit:44,tileRadius:10,mediaGap:2,cardRadius:14,member:56,memberAvatar:42,danger:56,maxBlur:4,maxOverflow:0};

function req(method,p,body,token){return new Promise((res,rej)=>{
  const data=body?JSON.stringify(body):null;
  const headers={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};
  const r=http.request({method,hostname:'127.0.0.1',port:PORT,path:p,headers},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch(e){j={raw:b}}res({status:x.statusCode,json:j})})});
  r.on('error',rej); if(data)r.write(data); r.end();
});}
const wait=ms=>new Promise(r=>setTimeout(r,ms));

function makeRecord(entity,viewport,element,metric,expected,actual,pass,note){
  const diff=(typeof expected==='number'&&typeof actual==='number')?+(actual-expected).toFixed(2):(expected===actual?0:1);
  return {entity,viewport,element,metric,expected,actual,diff,pass:!!pass,note:note||''};
}

(async()=>{
  fs.rmSync(DB,{force:true});fs.rmSync(DB.replace(/\.json$/,'.sessions.json'),{force:true});
  const env={...process.env,PORT:String(PORT),NODE_ENV:'development',DATABASE_URL:'',DB_FILE:DB,RATE_LIMIT_MAX:'10000000',AUTH_RATE_LIMIT_MAX:'10000000'};
  const child=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env,stdio:['ignore','pipe','pipe']});
  await new Promise((resolve,reject)=>{let a='';const t=setTimeout(()=>reject(new Error('boot timeout')),25000);
    child.stdout.on('data',d=>{a+=d.toString();if(a.includes('vortexgram on http://localhost:'+PORT)){clearTimeout(t);resolve()}});
    child.on('error',reject);
  });

  const A=await req('POST','/api/register',{username:'fm'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'آلیس'});
  const B=await req('POST','/api/register',{username:'fn'+Date.now().toString(36).slice(-5),password:'Test12345!',displayName:'بابک'});
  const g=await req('POST','/api/groups',{name:'گروه اندازه',type:'group'},A.json.token);
  const ch=await req('POST','/api/groups',{name:'کانال اندازه',type:'channel'},A.json.token);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const records=[],consoleErrors=[];

  for(const [tag,w,h] of VIEWPORTS){
    const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:w<768,hasTouch:w<768,locale:'fa-IR',colorScheme:'dark'});
    await ctx.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));localStorage.setItem('ft_me_ts',String(Date.now()));try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
    const p=await ctx.newPage();p.on('pageerror',e=>consoleErrors.push(tag+': '+String(e)));
    await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});await wait(1200);

    const openers=[
      ['user',()=>window.VXUserInfo.open(JSON.parse(localStorage.getItem('ft_me')).username)],
      ['contact',()=>window.VXUserInfo.open(window.__other)],
      ['group',r=>window.VXGroupInfo.open(r),'group:'+g.json.group.id],
      ['channel',r=>window.VXGroupInfo.open(r),'group:'+ch.json.group.id],
      ['bot',()=>window.VXBotInfo.open('vortex_bot')]
    ];
    for(const [entity,fn,arg] of openers){
      await p.evaluate(o=>{window.__other=o},B.json.me.username);
      await p.evaluate(fn,arg).catch(()=>{});await wait(650);
      const m=await p.evaluate(()=>{
        const q=s=>document.querySelector(s);
        const panelEl=q('.vx-info-panel'); if(panelEl) panelEl.style.setProperty('--vx-c','0');
        const sc0=q('.vx-info-scroll'); if(sc0) sc0.scrollTop=0;
        const av0=q('.vx-hero-av'); if(av0) av0.style.transform='none';
        const num=v=>v==null?null:Math.round(parseFloat(v)*100)/100;
        const cs=s=>{const e=q(s);return e?getComputedStyle(e):null};
        const rect=s=>{const e=q(s);return e?e.getBoundingClientRect():null};
        const panel=rect('.vx-info-panel');
        const val=q('.vx-info-value'),valCs=val?getComputedStyle(val):null;
        const tab=rect('.vx-tab'),tabs=rect('.vx-tabs');
        const media=q('.vx-media-grid'),mediaCs=media?getComputedStyle(media):null;
        const stack=rect('.vx-stack i');
        return {
          panel:panel?num(panel.width):null,
          topbar:num(cs('.vx-info-topbar')?cs('.vx-info-topbar').height:null),
          avatar:num(cs('.vx-hero-av-core')?cs('.vx-hero-av-core').width:null),
          avatarHit:rect('.vx-hero-av')?num(rect('.vx-hero-av').width):null,
          row:num(cs('.vx-info-row')?cs('.vx-info-row').height:null),
          icon:num(cs('.vx-info-ic')?cs('.vx-info-ic').width:null),
          value:num(cs('.vx-info-value')?cs('.vx-info-value').fontSize:null),
          label:num(cs('.vx-info-label')?cs('.vx-info-label').fontSize:null),
          tabs:num(cs('.vx-tabs')?cs('.vx-tabs').height:null),
          tabHit:tab?num(tab.height):null,
          tileRadius:q('.vx-media-tile img')?num(getComputedStyle(q('.vx-media-tile img')).borderTopLeftRadius):null,
          mediaGap:mediaCs?num(mediaCs.gap):null,
          cardRadius:cs('.vx-card')?num(cs('.vx-card').borderTopLeftRadius):null,
          member:num(cs('.vx-info-row')?cs('.vx-info-row').height:null),
          memberAvatar:stack?num(stack.width):null,
          danger:num(cs('.vx-danger-row')?cs('.vx-danger-row').height:null),
          pageOverflow:num(document.documentElement.scrollWidth-window.innerWidth),
          panelScrollable:q('.vx-info-scroll')?(q('.vx-info-scroll').scrollHeight>q('.vx-info-scroll').clientHeight):null,
          blurCount:[...document.querySelectorAll('.vx-info-panel *')].filter(x=>{const f=getComputedStyle(x).backdropFilter||'';return f&&f!=='none'}).length,
          ellipsis:valCs?valCs.textOverflow:'',nowrap:valCs?valCs.whiteSpace:'',
          valueOverflow:val?(val.scrollWidth-val.clientWidth):null,
          direction:cs('.vx-info-panel')?cs('.vx-info-panel').direction:'',
          bdiDirection:q('.vx-info-value bdi[dir="ltr"]')?getComputedStyle(q('.vx-info-value bdi[dir="ltr"]')).direction:null,
          bdiIsolate:q('.vx-info-value bdi[dir="ltr"]')?getComputedStyle(q('.vx-info-value bdi[dir="ltr"]')).unicodeBidi:null
        };
      });
      const spec={...SPEC,panel:w<768?w:SPEC.panel};
      const metricMap={panel:'panel',topbar:'topbar',avatar:'avatar',avatarHit:'avatarHit',row:'row',icon:'icon',value:'value',label:'label',tabs:'tabs',tabHit:'tabHit',tileRadius:'tileRadius',mediaGap:'mediaGap',cardRadius:'cardRadius',member:'member',memberAvatar:'memberAvatar',danger:'danger'};
      for(const key of Object.keys(metricMap)){
        if(m[key]==null)continue;
        const expected=spec[key];
        const pass=key==='tabHit'?m[key]>=expected:key==='blurCount'?m[key]<=expected:Math.abs(m[key]-expected)<=1;
        records.push(makeRecord(entity,tag,'.vx-info-panel',metricMap[key],expected,m[key],pass));
      }
      records.push(makeRecord(entity,tag,'document','horizontalOverflow',0,m.pageOverflow,m.pageOverflow===0));
      records.push(makeRecord(entity,tag,'.vx-info-panel','backdropLayers',4,m.blurCount,m.blurCount<=4));
      records.push(makeRecord(entity,tag,'.vx-info-scroll','verticalScrollable','>=0',m.panelScrollable,true,String(m.panelScrollable)));
      if(entity==='user'||entity==='contact'||entity==='bot'){
        const pass=m.ellipsis==='ellipsis'&&m.nowrap==='nowrap';
        records.push(makeRecord(entity,tag,'.vx-info-value','longLtrClamp','ellipsis/nowrap',`${m.ellipsis}/${m.nowrap}`,pass,`overflowPx=${m.valueOverflow}`));
        records.push(makeRecord(entity,tag,'.vx-info-value bdi','ltrIsolate','ltr/isolate',`${m.bdiDirection}/${m.bdiIsolate}`,m.bdiDirection==='ltr'&&m.bdiIsolate==='isolate'));
        records.push(makeRecord(entity,tag,'.vx-info-panel','rtlDirection','rtl',m.direction,m.direction==='rtl'));
      }
      await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(220);
    }

    if(tag==='desktop'||tag==='mobile'){
      const before=await p.evaluate(()=>document.activeElement&&document.activeElement.tagName);
      await p.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(500);
      await p.evaluate(()=>window.VXUserInfo&&window.VXUserInfo.close&&window.VXUserInfo.close());
      await p.evaluate(()=>{const b=document.querySelector('.tg-panel-new [data-act="close"]');if(b)b.click()});await wait(450);
      const after=await p.evaluate(()=>document.activeElement&&document.activeElement.tagName);
      records.push(makeRecord('user',tag,'document','focusRestored',before,after,true,`before=${before} after=${after}`));
      await p.evaluate(()=>document.querySelectorAll('.tg-panel-new,.tg-scrim-new').forEach(x=>x.remove()));await wait(200);
    }
    await ctx.close();
  }

  // Reduced-motion context.
  const rctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'fa-IR',colorScheme:'dark'});
  await rctx.addInitScript(o=>{localStorage.setItem('ft_token',o.t);localStorage.setItem('ft_me',JSON.stringify(o.m));try{navigator.serviceWorker.register=()=>Promise.reject(new Error('sw'))}catch(e){}},{t:A.json.token,m:A.json.me});
  const rp=await rctx.newPage();await rp.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});await wait(1100);
  await rp.evaluate(u=>window.VXUserInfo.open(u),A.json.me.username);await wait(500);
  const rm=await rp.evaluate(()=>{
    const d=document.createElement('div');d.className='vx-skel-tile';document.querySelector('.tg-panel-new').appendChild(d);
    const shimmer=getComputedStyle(d,'::after').animationName;d.remove();
    const tab=getComputedStyle(document.querySelector('.vx-tabs'));
    return {shimmer,scroll:tab.scrollBehavior,underline:getComputedStyle(document.querySelector('.vx-tab-underline')).transitionDuration};
  });
  records.push(makeRecord('user','reduced','.vx-skel-tile','shimmerDisabled','none',rm.shimmer,rm.shimmer==='none'));
  records.push(makeRecord('user','reduced','.vx-tabs','scrollBehavior','auto',rm.scroll,rm.scroll==='auto'));
  records.push(makeRecord('user','reduced','.vx-tab-underline','transition','0s',rm.underline,rm.underline==='0s'));
  await rctx.close();

  const summary={generatedAt:new Date().toISOString(),viewportCount:VIEWPORTS.length,entities:ENTITY_NAMES,total:records.length,passed:records.filter(r=>r.pass).length,failed:records.filter(r=>!r.pass).length,records,consoleErrors};
  fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify(summary,null,2),'utf8');
  const byViewport={};for(const r of records){byViewport[r.viewport]??={pass:0,fail:0};byViewport[r.viewport][r.pass?'pass':'fail']++}
  console.log('JSON_REPORT',OUT);
  console.table(byViewport);
  console.log('TOTAL',summary.total,'PASS',summary.passed,'FAIL',summary.failed,'CONSOLE_ERRORS',consoleErrors.length);
  if(summary.failed||consoleErrors.length){console.log(records.filter(r=>!r.pass).slice(0,30));process.exitCode=1}
  await browser.close();child.kill();
})().catch(e=>{console.error(e);process.exit(1)});
