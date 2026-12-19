var CACHE = 'vortex-v474';
var SHELL = ["/", "/app", "/manifest.json", "/landing.css?v=11", "/landing-theme.js?v=2", "/landing.js?v=9", "/privacy.html", "/terms.html", "/fonts/Vazirmatn-var.woff2", "/theme-boot.js?v=4", "/font-face.css?v=3", "/style.css?v=230", "/telegram-tokens.css?v=11", "/design-system.css?v=23", "/tokens.css?v=12", "/shell.css?v=34", "/group-settings.css?v=21", "/components.css?v=10", "/user-profile.css?v=5", "/vortex.css?v=15", "/tg/telegram-native.css?v=25", "/tg/tg-geometry.css?v=22", "/tg/glass.css?v=18", "/tg/telegram-parity.css?v=33", "/tg/tokens.css?v=8", "/tg/unify.css?v=5", "/tg/screenshell.css?v=35", "/tg/phase4.css?v=4", "/icons.js?v=101", "/design.js?v=10", "/effects.js?v=80", "/sanitize.js?v=3", "/vendor/livekit-client.umd.js?v=7", "/auth-neural.js?v=6", "/app.js?v=316", "/group-settings.js?v=13", "/tg/group-info.js?v=51", "/components/ConfirmModal.js?v=3", "/components/PermissionMatrix.js?v=3", "/components/AdminRightsPanel.js?v=3", "/components/InviteLinkManager.js?v=3", "/components/MemberList.js?v=3", "/components/AdminLog.js?v=3", "/components/AvatarUploader.js?v=5", "/components/BotManager.js?v=3", "/components/GroupManagementPanel.js?v=10", "/tg/bot-info.js?v=18", "/qr.js?v=6", "/tg/folder-flyout.js?v=4", "/tg/user-info.js?v=80", "/tg/form-kit.js?v=2", "/user-profile.js?v=7", "/photo-editor.js?v=11", "/video-actions.js?v=4", "/map-picker.js?v=8", "/emoji-effect.js?v=9", "/pwa.js?v=10", "/tg/menu.css?v=7", "/tg/phase5.css?v=22", "/tg/liquid.css?v=2", "/liquid.js?v=2", "/tg/menu.js?v=7"];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// حریم خصوصی:
//  - پاسخ‌های /api/ و فایل‌های /uploads/ هرگز در کشِ مشترکِ بین‌کاربری ذخیره نمی‌شوند
//    (در غیر این صورت داده‌ی خصوصی یک کاربر برای کاربر بعدیِ همین مرورگر در دسترس بود).
//    عکس‌های /uploads/ به لطف هدر `immutable` سرور در کشِ HTTP مرورگر می‌مانند و دوباره دانلود نمی‌شوند.
//  - assetهای نسخه‌دار (?v=) همیشه یکتا هستند → cache-first: بعد از اولین دانلود، مستقیم از کش.
//  - بقیه (شِل، گالری) → stale-while-revalidate: آنی از کش + تازه‌سازی در پس‌زمینه.

function isPrivate(url) {
  return url.pathname.indexOf('/api/') === 0 || url.pathname.indexOf('/uploads/') === 0;
}

function cachePut(req, r) {
  if (r && r.ok) { var cl = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cl); }); }
}
function cacheMatch(req) { return caches.match(req); }

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method !== 'GET') return;

  if (isPrivate(url)) {
    // Never fabricate a 503 for API/media — pass the real network result through.
    // A synthetic offline body made callers show misleading errors.
    e.respondWith(fetch(e.request));
    return;
  }

  if (e.request.mode === 'navigate') {
    // شبکه اول؛ در موفقیت، HTML تازه هم در کش می‌نشیند تا fallback آینده هیچ‌وقت کهنه نباشد.
    e.respondWith(fetch(e.request).then(function (r) {
      cachePut(e.request, r);
      return r;
    }).catch(function () {
      if (url.pathname === '/' || url.pathname === '/index.html') return caches.match('/');
      // /app?room=... یک کلید کش متفاوت است ⇒ بدون ?v و search هم امتحان می‌کنیم
      return caches.match(e.request).then(function (m) {
        return m || caches.match(e.request, { ignoreSearch: true }).then(function (m2) {
          return m2 || caches.match('/app') || new Response('offline', { status: 503, statusText: 'Offline' });
        });
      });
    }));
    return;
  }

  var isVersioned = url.search.indexOf('?v=') >= 0;

  if (isVersioned) {
    // نسخه‌دار = غیرقابل تغییر → بعد از کش‌شدن هرگز دوباره دانلود نمی‌شود (پرت‌ترینِ اینترنت)
    e.respondWith(cacheMatch(e.request).then(function (m) {
      if (m) return m;
      return fetch(e.request).then(function (r) { cachePut(e.request, r); return r; }).catch(function () {
        return new Response('offline', { status: 503, statusText: 'Offline' });
      });
    }));
    return;
  }

  // بقیه: stale-while-revalidate — پاسخ آنی از کش، تازه‌سازی بی‌صدا در پس‌زمینه
  e.respondWith(cacheMatch(e.request).then(function (m) {
    if (m) {
      fetch(e.request).then(function (r) { cachePut(e.request, r); }).catch(function () {});
      return m;
    }
    return fetch(e.request).then(function (r) { cachePut(e.request, r); return r; }).catch(function () {
      if (url.pathname.indexOf('/img/') === 0) return new Response('', { status: 503, statusText: 'Offline' });
      return new Response('offline', { status: 503, statusText: 'Offline' });
    });
  }));
});
