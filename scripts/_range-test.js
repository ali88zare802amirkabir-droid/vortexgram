const http = require('http');
const BASE = 'http://localhost:3000';
// upload a tiny mp4-ish? Actually use an existing file path by trying to find one.
// Simpler: test against a file we know exists via admin? Just pick the first .mp4 from uploads dir list.
const fs = require('fs');
const dir = 'D:/Projects/Vortex/messenger/public/uploads';
const files = fs.readdirSync(dir).filter(f => /\.mp4$/.test(f));
console.log('mp4 files:', files.length);
const file = files[0];
if (!file) { console.log('no mp4'); process.exit(1); }
console.log('testing:', file);

// Need a token: register a user
function req(method, p, body, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null;
    const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) };
    if (d) h['Content-Length'] = Buffer.byteLength(d);
    const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b='';x.on('data',c=>b+=c);x.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}resolve({status:x.statusCode,json:j})})});
    r.on('error',reject); if(d) r.write(d); r.end();
  });
}
(async () => {
  const run = 'rt' + Date.now().toString(36).slice(-4);
  const reg = await req('POST','/api/register',{username:run,password:'Test12345!',displayName:run});
  const tok = reg.json.token;
  // Test range on the existing file
  function rangeReq(headers) {
    return new Promise((resolve, reject) => {
      const r = http.request({ method:'GET', hostname:'localhost', port:3000, path:'/uploads/'+file, headers: Object.assign({'Origin':'http://localhost:3000'}, headers, tok?{Authorization:'Bearer '+tok}:{}) }, res => {
        let chunks=0; res.on('data',c=>chunks+=c.length); res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,bytes:chunks}));
      });
      r.on('error',reject); r.end();
    });
  }
  const full = await rangeReq({});
  console.log('FULL', full.status, full.headers['accept-ranges'], full.headers['content-type'], full.bytes);
  const r206 = await rangeReq({Range:'bytes=0-1023'});
  console.log('RANGE', r206.status, JSON.stringify(r206.headers['content-range']), r206.bytes, r206.headers['content-type']);
  const r206b = await rangeReq({Range:'bytes=1024-2047'});
  console.log('RANGE2', r206b.status, JSON.stringify(r206b.headers['content-range']), r206b.bytes);
  // unauth
  const unauth = await new Promise((resolve,reject)=>{const r=http.request({method:'GET',hostname:'localhost',port:3000,path:'/uploads/'+file},res=>{let b='';res.on('data',c=>b+=c);res.on('end',()=>resolve({status:res.statusCode}))});r.on('error',reject);r.end()});
  console.log('UNAUTH', unauth.status);
})().catch(e=>{console.error(e);process.exit(1)});
