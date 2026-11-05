const fs = require('fs');
const path = require('path');
try {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) {
    console.log('OK/FAIL: .env not found');
    process.exit(0);
  }
  const env = fs.readFileSync(envPath, 'utf8');
  const get = (k) => {
    const m = env.match(new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=(.*)$', 'm'));
    if (!m) return '';
    return m[1].trim().replace(/^["']|["']$/g, '');
  };
  const KEY = get('LIVEKIT_API_KEY');
  const SECRET = get('LIVEKIT_API_SECRET');
  const WS = get('LIVEKIT_WS_URL') || get('LIVEKIT_URL') || get('LIVEKIT_WSS_URL');
  console.log('KEY:' + (KEY ? 'SET' : 'NOT_SET'));
  console.log('SECRET:' + (SECRET ? 'SET' : 'NOT_SET'));
  console.log('WS:' + (WS ? 'SET' : 'NOT_SET'));
  if (!KEY || !SECRET || !WS) {
    console.log('RESULT: FAIL (missing vars)');
    process.exit(0);
  }
  try {
    const { RoomServiceClient } = require('livekit-server-sdk');
    const httpUrl = WS.replace('wss://', 'https://').replace('ws://', 'http://');
    const svc = new RoomServiceClient(httpUrl, KEY, SECRET);
    svc.listRooms().then(r => {
      console.log('RESULT: OK, rooms:' + (r.rooms ? r.rooms.length : 0));
    }).catch(e => {
      console.log('RESULT: FAIL', e && e.message ? e.message : e);
    });
  } catch (e) {
    console.log('RESULT: FAIL', e && e.message ? e.message : e);
  }
} catch (e) {
  console.log('RESULT: FAIL', e && e.message ? e.message : e);
}
