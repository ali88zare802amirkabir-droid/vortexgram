(function () {
  'use strict';

  var root = document.documentElement;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function getVX() { return window.VXDesign || null; }

  function syncThemeUI() {
    var D = getVX();
    var pref = D ? D.pref : (root.getAttribute('data-theme-pref') || 'system');
    document.querySelectorAll('[data-theme-opt]').forEach(function (b) {
      var active = b.getAttribute('data-theme-opt') === pref;
      if (b.classList.contains('topt')) b.setAttribute('aria-checked', active ? 'true' : 'false');
      if (b.classList.contains('m-seg-btn')) b.classList.toggle('is-active', active);
    });
  }

  function pulseThemeIcon() {
    var btn = document.getElementById('theme-toggle');
    if (!btn) return;
    btn.classList.remove('is-switching');
    // force reflow to restart animation
    void btn.offsetWidth;
    btn.classList.add('is-switching');
    setTimeout(function(){ btn.classList.remove('is-switching'); }, 320);
  }

  function setPref(pref) {
    var D = getVX();
    if (D && typeof D.setPref === 'function') D.setPref(pref);
    else {
      try { localStorage.setItem('vx_theme_pref', pref); } catch(e){}
      var resolved = pref === 'system' ? ((window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light') : pref;
      root.setAttribute('data-theme', resolved === 'light' ? 'day' : 'night');
      root.setAttribute('data-theme-pref', pref);
      root.style.colorScheme = resolved;
    }
    pulseThemeIcon();
    syncThemeUI();
  }

  // Theme popover
  var toggle = document.getElementById('theme-toggle');
  var pop = document.getElementById('theme-pop');
  function openPop() { if (!pop) return; pop.hidden = false; requestAnimationFrame(function(){ pop.classList.add('show'); }); if (toggle) toggle.setAttribute('aria-expanded','true'); }
  function closePop() { if (!pop) return; pop.classList.remove('show'); if (toggle) toggle.setAttribute('aria-expanded','false'); setTimeout(function(){ if(!pop.classList.contains('show')) pop.hidden = true; }, 120); }
  function isPopOpen(){ return pop && !pop.hidden && pop.classList.contains('show'); }
  if (toggle && pop) {
    toggle.addEventListener('click', function(e){
      e.stopPropagation();
      if (isPopOpen()) closePop(); else openPop();
    });
    pop.querySelectorAll('[data-theme-opt]').forEach(function(opt){
      opt.addEventListener('click', function(){ setPref(opt.getAttribute('data-theme-opt')); closePop(); toggle && toggle.focus(); });
    });
    document.addEventListener('click', function(e){ if (isPopOpen() && !e.target.closest('#theme-switch')) closePop(); });
    document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && isPopOpen()) { closePop(); toggle && toggle.focus(); } });
  }

  // Mobile menu
  var navBtn = document.getElementById('nav-toggle');
  var mobileMenu = document.getElementById('mobile-menu');
  function openMenu(){ if(!mobileMenu) return; mobileMenu.hidden=false; requestAnimationFrame(function(){ mobileMenu.classList.add('open'); }); root.classList.add('menu-open'); if(navBtn) navBtn.setAttribute('aria-expanded','true'); }
  function closeMenu(){ if(!mobileMenu) return; mobileMenu.classList.remove('open'); root.classList.remove('menu-open'); if(navBtn) navBtn.setAttribute('aria-expanded','false'); setTimeout(function(){ if(!mobileMenu.classList.contains('open')) mobileMenu.hidden=true; },180); }
  function isMenuOpen(){ return mobileMenu && mobileMenu.classList.contains('open'); }
  if (navBtn && mobileMenu) {
    navBtn.addEventListener('click', function(){ if(isMenuOpen()) closeMenu(); else openMenu(); });
    mobileMenu.querySelectorAll('a').forEach(function(a){ a.addEventListener('click', function(){ closeMenu(); }); });
    document.addEventListener('keydown', function(e){ if(e.key==='Escape' && isMenuOpen()) closeMenu(); });
    mobileMenu.querySelectorAll('.m-seg-btn').forEach(function(opt){ opt.addEventListener('click', function(){ setPref(opt.getAttribute('data-theme-opt')); }); });
  }

  // Sync on theme events / system changes
  try { window.addEventListener('vx-design', function(){ syncThemeUI(); pulseThemeIcon(); }); } catch(e){}
  try {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq && mq.addEventListener) mq.addEventListener('change', function(){ syncThemeUI(); });
  } catch(e){}
  try { window.addEventListener('storage', function(e){ if(e && (e.key==='vx_theme_pref'||e.key==='vx_theme')) syncThemeUI(); }); } catch(e){}
  syncThemeUI();

  // Neural background (reuse auth-neural.js)
  try {
    var neuralCanvas = document.getElementById('lp-neural');
    if (neuralCanvas && window.URIDOXAuthNeural && typeof window.URIDOXAuthNeural.create === 'function') {
      var neural = window.URIDOXAuthNeural.create(neuralCanvas);
      if (neural && neural.start) neural.start();
    }
  } catch(e){}

  // Hero device tilt (desktop only)
  var canTilt = !reduced && window.matchMedia && window.matchMedia('(pointer: fine)').matches && window.matchMedia('(hover: hover)').matches;
  var device = document.getElementById('hero-device');
  if (canTilt && device) {
    var heroVis = device.parentElement;
    var tiltRaf = null, rx = 0, ry = 0;
    heroVis.addEventListener('pointermove', function(e){
      var r = heroVis.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5;
      var py = (e.clientY - r.top) / r.height - 0.5;
      rx = (py * -8).toFixed(2); ry = (px * 10).toFixed(2);
      if (!tiltRaf) tiltRaf = requestAnimationFrame(function(){ tiltRaf = null; device.style.transform = 'perspective(900px) rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)'; });
    });
    heroVis.addEventListener('pointerleave', function(){ device.style.transition = 'transform .45s cubic-bezier(.22,1,.36,1)'; device.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg)'; });
  }

  // AI demo (static, no API)
  var result = document.getElementById('ai-result');
  function showResult(text) {
    if (!result) return;
    result.classList.add('is-active');
    result.innerHTML = '<span class="fade-in">' + text + '</span>';
  }
  var sumBtn = document.getElementById('ai-summarize');
  var trBtn = document.getElementById('ai-translate');
  if (sumBtn) sumBtn.addEventListener('click', function(){
    showResult('خلاصه: جلسه فردا ساعت ۱۰:۰۰ است. وظایف: ۱) ارسال گزارش ۲) بازبینی طراحی ۳) هماهنگی انتشار.');
  });
  if (trBtn) trBtn.addEventListener('click', function(){
    showResult('Translation: The meeting is tomorrow at 10:00. Tasks: 1) Send the report 2) Review the design 3) Coordinate the release.');
  });

  // Theme preview section buttons (circular reveal demo)
  var tpDark = document.getElementById('tp-dark');
  var tpLight = document.getElementById('tp-light');
  if (tpDark) tpDark.addEventListener('click', function(e){ var D=getVX(); if(D) D.setPref('dark'); pulseThemeIcon(); });
  if (tpLight) tpLight.addEventListener('click', function(e){ var D=getVX(); if(D) D.setPref('light'); pulseThemeIcon(); });

  // Simple reveal on scroll
  if (!reduced && 'IntersectionObserver' in window) {
    var targets = Array.prototype.slice.call(document.querySelectorAll('.section, .cta-box, .feature-card, .faq-item'));
    targets.forEach(function(el){ el.style.opacity='0'; el.style.transform='translateY(14px)'; el.style.transition='opacity .5s ease, transform .5s ease'; });
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){ if(en.isIntersecting){ en.target.style.opacity='1'; en.target.style.transform='none'; io.unobserve(en.target); } });
    }, { threshold: 0.08 });
    targets.forEach(function(el){ io.observe(el); });
  }
})();
