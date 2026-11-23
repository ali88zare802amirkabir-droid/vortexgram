'use strict';
/** Local uploads -> R2. DRY RUN by default; idempotent (HeadObject skip); never deletes source. */
const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const UP = path.join(root, 'public', 'uploads');
if (!fs.existsSync(UP)) { console.error('uploads dir not found'); process.exit(1); }
const files = fs.readdirSync(UP).filter(f => fs.statSync(path.join(UP, f)).isFile()).sort();
let bytes = 0; for (const f of files) bytes += fs.statSync(path.join(UP, f)).size;
console.log('[r2-migrate] files:', files.length, 'bytes:', bytes);
if (!apply) { console.log('[r2-migrate] DRY RUN — no uploads. Re-run with --apply and R2_* env set.'); console.log('[r2-migrate] source files are never deleted.'); process.exit(0); }
const env = ['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET'].filter(k => !String(process.env[k] || '').trim());
if (env.length) { console.error('[r2-migrate] missing R2 env: ' + env.join(', ')); process.exit(1); }
const { S3Client, PutObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
const s3 = new S3Client({ region: 'auto', endpoint: (process.env.R2_ENDPOINT || '').trim() || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, forcePathStyle: process.env.R2_FORCE_PATH_STYLE === '1' ? true : undefined, credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY } });
(async () => {
  const out = { uploaded: 0, skipped: 0, errors: [] };
  for (const f of files) {
    const key = 'uploads/' + f;
    try {
      await s3.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key }));
      out.skipped++; continue;
    } catch (e) {}
    try {
      await s3.send(new PutObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key, Body: fs.createReadStream(path.join(UP, f)), ContentType: 'application/octet-stream' }));
      out.uploaded++;
    } catch (e) { out.errors.push(f + ': ' + e.message); }
  }
  console.log('[r2-migrate] report:', JSON.stringify(out));
  console.log('[r2-migrate] source untouched:', files.every(f => fs.existsSync(path.join(UP, f))));
  if (out.errors.length) process.exit(1);
})();
