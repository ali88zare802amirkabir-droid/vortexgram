/* ===================== VORTEX - design runtime (theme system v2 + look layer) =====================
 * Single source of truth for theme preference, resolved theme, and the rest of the look layer.
 * Loaded in <head> (after the inline bootstrap in index.html) so attributes stay consistent.
 *
 * Preference model (new):
 *   pref ∈ { "system", "light", "dark", "schedule" }  (stored: vx_theme_pref)
 *   resolved mode ∈ { "light", "dark" }
 *   data-theme on <html>  = concrete CSS theme: light family -> day|light|ios, dark family -> night|dark|amoled|cyber|midnight|midnight-rose|matrix|...
 *   data-theme-pref on <html> = pref
 *   color-scheme on <html> = resolved mode
 *
 * Back-compat: vx_theme (concrete variant), vx_theme_auto (off|system|schedule) are kept in sync.
 *   setTheme(concrete)  -> explicit pref (light/dark based on variant), preserves variant
 *   setThemeAuto(mode)  -> maps off/system/schedule to pref semantics
 */
'use strict';

(function () {
  var LS_PREF = 'vx_theme_pref';
  var LS_THEME = 'vx_theme';
  var LS_THEME_AUTO = 'vx_theme_auto';
  var LS_GLASS = 'vx_glass';
  var LS_POWER = 'vx_power';
  var LS_ACCENT = 'vx_accent';
  var LS_ACCENT_CUSTOM = 'vx_accent_custom';
  var LS_AURORA = 'vx_aurora';
  var LS_RADIUS = 'vx_bubble_radius';
  var LS_RADIUS_PX = 'vx_bubble_radius_px';
  var LS_REDUCE = 'vx_reduce_glass';
  var LS_DENSITY = 'vx_density';
  var LS_TEXT = 'vx_text_scale';
  var LS_TEXT_PX = 'vx_text_scale_px';
  var LS_FONT = 'vx_font';
  var LS_UI_RADIUS = 'vx_ui_radius';
  var LS_BUBBLE_STYLE = 'vx_bubble_style';
  var LS_WALLPAPER = 'vx_wallpaper';
  var LS_WALL_BLUR = 'vx_wall_blur';
  var LS_WALL_BRIGHT = 'vx_wall_bright';
  var LS_WALL_MOTION = 'vx_wall_motion';
  var LS_ANIM = 'vx_animations';
  var LS_NIGHT_START = 'vx_theme_night_start';
  var LS_NIGHT_END = 'vx_theme_night_end';
  var LS_AUTO = 'vx_auto';
  var LS_MIGRATED = 'vx_theme_migrated_v2';

  var THEMES = ['night', 'dark', 'day', 'cyber', 'midnight', 'amoled', 'midnight-rose', 'matrix'];
  var DARK_THEMES = { night:1, dark:1, amoled:1, cyber:1, midnight:1, 'midnight-rose':1, matrix:1, synthwave:1, sunset:1, forest:1 };
  var LIGHT_THEMES = { day:1, light:1, ios:1 };
  var ACCENTS = ['blue', 'cyan', 'green', 'pink', 'orange', 'red', 'ios', 'indigo', 'teal', 'amber', 'rose', 'violet', 'sky', 'lime', 'custom'];
  var RADII = ['sharp', 'compact', 'round', 'pill'];
  var DENSITIES = ['compact', 'comfortable', 'spacious'];
  var TEXT_SCALES = ['small', 'normal', 'large', 'xlarge'];
  var FONTS = ['default', 'mono', 'round', 'vazir'];
  var UI_RADII = ['sharp', 'compact', 'round'];
  var BUBBLE_STYLES = ['classic', 'accent', 'glass'];
  var WALLPAPERS = ['none', 'grad-ocean', 'grad-sunset', 'grad-aurora', 'grad-forest', 'pattern-dots', 'pattern-grid', 'pattern-bubbles'];

  var root = document.documentElement;
  var body = null;

  function read(key, fallback) {
    try { var v = localStorage.getItem(key); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { if (value == null || value === '') localStorage.removeItem(key); else localStorage.setItem(key, String(value)); } catch (e) {}
  }
  function matchMedia(q) { try { return window.matchMedia ? window.matchMedia(q) : { matches: false, addEventListener: function(){}, removeEventListener: function(){}, addListener: function(){}, removeListener: function(){} }; } catch (e) { return { matches: false }; } }
  function migrateTheme(v) {
    if (v === 'light') return 'day';
    if (v === 'ios') return 'ios';
    return v;
  }
  function migrateAccent(v) { return v; }
  function isDarkVariant(t) { return !!DARK_THEMES[t]; }
  function isLightVariant(t) { return !!LIGHT_THEMES[t]; }
  function parseHex(hex) {
    if (!hex) return null;
    var h = String(hex).trim().replace(/^#/, '');
    if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return { r: parseInt(h.slice(0,2),16), g: parseInt(h.slice(2,4),16), b: parseInt(h.slice(4,6),16) };
  }
  function lum(rgb) {
    function c(v){ v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055,2.4); }
    return 0.2126*c(rgb.r) + 0.7152*c(rgb.g) + 0.0722*c(rgb.b);
  }
  function mix(a,b,t){ return { r: Math.round(a.r+(b.r-a.r)*t), g: Math.round(a.g+(b.g-a.g)*t), b: Math.round(a.b+(b.b-a.b)*t) }; }
  function hex(rgb){ function h(n){var s=n.toString(16); return s.length<2?'0'+s:s;} return '#'+h(rgb.r)+h(rgb.g)+h(rgb.b); }

  var darkMQ = matchMedia('(prefers-color-scheme: dark)');
  var firstPaint = true;
  var mqListenerBound = false;
  var storageListenerBound = false;
  var scheduleTimer = null;
  var _activeVT = null;
  var _themeNoTransGen = 0;
  var _lastPointer = null; // {x,y,t} for circular reveal origin

  function _prefersReducedMotion() {
    try { return state.reducedMotion || !!matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  function _canViewTransition(opts) {
    // Circular reveal is dormant by default (cheap repaint on every theme change).
    // Explicit user actions that opt in (skin apply) re-enable the existing reveal.
    if (opts && opts.reveal && document.startViewTransition && !_prefersReducedMotion()) return true;
    return false;
  }
  function _forceReflow() { try { void document.documentElement.offsetHeight; } catch (e) {} }
  function _afterTwoRaf(fn) {
    try { requestAnimationFrame(function(){ requestAnimationFrame(fn); }); }
    catch (e) { setTimeout(fn, 34); }
  }
  function _vtOrigin(opts) {
    opts = opts || {};
    if (opts.origin && typeof opts.origin.x === 'number' && typeof opts.origin.y === 'number') return { x: opts.origin.x, y: opts.origin.y };
    if (opts.origin === 'center' || opts.source === 'system' || opts.source === 'storage' || opts.source === 'schedule') {
      return { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 2), fade: !!opts.fade };
    }
    if (_lastPointer && (Date.now() - _lastPointer.t) < 1500) return { x: _lastPointer.x, y: _lastPointer.y };
    // no known user trigger (keyboard/auto without pointer): center cross-fade feel via center reveal is fine, or fade
    return { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 2) };
  }
  function _vtRadius(x, y) {
    var w = window.innerWidth || 0, h = window.innerHeight || 0;
    var dx = Math.max(x, w - x);
    var dy = Math.max(y, h - y);
    return Math.ceil(Math.sqrt(dx * dx + dy * dy)) + 2;
  }
  function _vtGlowColor(toMode) {
    // dark -> light: blue glow; light -> dark: gold glow
    return toMode === 'light' ? 'rgba(79,124,255,0.55)' : 'rgba(201,169,97,0.55)';
  }
  function _showVTGlow(x, y, r, toMode, duration) {
    try {
      if (!document.body) return null;
      var el = document.createElement('div');
      el.className = 'vx-theme-glow';
      el.setAttribute('aria-hidden', 'true');
      var size = Math.max(80, Math.min(220, r * 0.12));
      var color = _vtGlowColor(toMode);
      el.style.cssText = 'position:fixed;left:' + (x - size/2) + 'px;top:' + (y - size/2) + 'px;width:' + size + 'px;height:' + size + 'px;border-radius:50%;pointer-events:none;z-index:var(--z-fx);box-shadow:0 0 0 2px ' + color + ',0 0 48px 12px ' + color + ';opacity:.85;transform:scale(0.02);will-change:transform,opacity;';
      document.body.appendChild(el);
      var anim = el.animate([
        { transform: 'scale(0.02)', opacity: 0.85 },
        { transform: 'scale(' + (r / (size/2)) + ')', opacity: 0 }
      ], { duration: duration, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
      var remove = function(){ try { if (el && el.parentNode) el.parentNode.removeChild(el); } catch(e){} };
      if (anim && anim.finished) anim.finished.then(remove, remove); else setTimeout(remove, duration + 60);
      return el;
    } catch(e) { return null; }
  }
  try {
    document.addEventListener('pointerdown', function(e){ _lastPointer = { x: e.clientX, y: e.clientY, t: Date.now() }; }, { passive: true, capture: true });
  } catch(e) {}

  var state = {
    pref: 'system',
    theme: 'night', // concrete variant for current/last resolved family
    glass: true,
    power: 'auto',
    accent: 'blue',
    accentCustom: '',
    aurora: true,
    bubbleRadius: 'round',
    bubbleRadiusPx: null,
    reduceGlass: false,
    density: 'comfortable',
    textScale: 'normal',
    textScalePx: null,
    font: 'default',
    uiRadius: 'round',
    bubbleStyle: 'classic',
    wallpaper: 'none',
    wallBlur: 0,
    wallBright: 1,
    wallMotion: true,
    animations: true,
    nightStart: 20,
    nightEnd: 7,
    lowEnd: false,
    reasons: [],
    reducedMotion: false,
  };

  function resolvedMode() {
    if (state.pref === 'light') return 'light';
    if (state.pref === 'dark') return 'dark';
    if (state.pref === 'schedule') {
      var h = (new Date()).getHours();
      var ns = state.nightStart, ne = state.nightEnd;
      var dark = ns > ne ? (h >= ns || h < ne) : (h >= ns && h < ne);
      return dark ? 'dark' : 'light';
    }
    // system
    return darkMQ.matches ? 'dark' : 'light';
  }

  function concreteTheme() {
    var mode = resolvedMode();
    if (mode === 'light') {
      if (isLightVariant(state.theme)) return state.theme;
      // if user had ios/light before, try to keep; else day
      var t = read(LS_THEME, 'day');
      if (isLightVariant(t)) return t;
      return 'day';
    }
    // dark
    if (isDarkVariant(state.theme)) return state.theme;
    var dt = read(LS_THEME, 'night');
    if (isDarkVariant(dt)) return dt;
    return 'night';
  }

  function effectivePower() {
    if (state.power === 'full') return 'full';
    if (state.power === 'saver') return 'saver';
    // auto
    return state.lowEnd ? 'saver' : 'full';
  }

  function detectLowEnd() {
    state.reasons = [];
    try { state.reducedMotion = !!matchMedia('(prefers-reduced-motion: reduce)').matches; if (state.reducedMotion) state.reasons.push('prefers-reduced-motion'); } catch(e){}
    try { if (matchMedia('(prefers-reduced-transparency: reduce)').matches) state.reasons.push('prefers-reduced-transparency'); } catch(e){}
    try { if (navigator.deviceMemory && navigator.deviceMemory <= 4) state.reasons.push('deviceMemory=' + navigator.deviceMemory); } catch(e){}
    try { if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) state.reasons.push('low-cpu'); } catch(e){}
    try { var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection; if (c && c.saveData) state.reasons.push('save-data'); } catch(e){}
    if (state.reasons.length >= 2) state.lowEnd = true;
  }

  function applyAccentVars() {
    var name = state.accent || 'blue';
    var rgb = null;
    if (name === 'custom') rgb = parseHex(state.accentCustom);
    var presets = {
      blue:{r:91,g:134,b:255}, cyan:{r:34,g:211,b:238}, green:{r:52,g:199,b:89}, pink:{r:236,g:72,b:153},
      orange:{r:249,g:115,b:22}, red:{r:239,g:68,b:68}, ios:{r:10,g:132,b:255}, indigo:{r:99,g:102,b:241},
      teal:{r:20,g:184,b:166}, amber:{r:245,g:158,b:11}, rose:{r:244,g:63,b:94}, violet:{r:139,g:92,b:246},
      sky:{r:14,g:165,b:233}, lime:{r:132,g:204,b:22}
    };
    if (!rgb) rgb = presets[name] || presets.blue;
    var light = mix(rgb, {r:255,g:255,b:255}, 0.18);
    var deep = mix(rgb, {r:0,g:0,b:0}, 0.22);
    var on = lum(rgb) > 0.45 ? '#0B1226' : '#FFFFFF';
    root.style.setProperty('--vx-accent', hex(rgb));
    root.style.setProperty('--vx-accent-light', hex(light));
    root.style.setProperty('--vx-accent-deep', hex(deep));
    root.style.setProperty('--primary', hex(rgb));
    root.style.setProperty('--primary-light', hex(light));
    root.style.setProperty('--primary-deep', hex(deep));
    root.style.setProperty('--on-primary', on);
    root.style.setProperty('--primary-rgb', rgb.r + ',' + rgb.g + ',' + rgb.b);
  }

  function applyMeta(mode) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', mode === 'light' ? '#F4F6FC' : '#060A14');
  }

  function applyAuroraVars() {
    /* keep aurora aware of theme/accent; CSS/other layers may also style it */
    root.setAttribute('data-aurora', state.aurora ? 'on' : 'off');
  }

  function ensureAurora() {
    if (!document.body) return;
    if (document.getElementById('vx-aurora')) return;
    var layer = document.createElement('div');
    layer.id = 'vx-aurora';
    layer.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 3; i++) layer.appendChild(document.createElement('i'));
    document.body.insertBefore(layer, document.body.firstChild);
  }
  function legacyWallpaper() {
    try { return !!(localStorage.getItem('vx_bgimg') || localStorage.getItem('vx_bg')); } catch (e) { return false; }
  }
  function wallpaperName() {
    if (state.wallpaper && state.wallpaper !== 'none') return state.wallpaper;
    return legacyWallpaper() ? 'custom' : 'none';
  }
  function syncWallpaper() {
    var name = wallpaperName();
    root.setAttribute('data-wallpaper', name);
    return name !== 'none';
  }

  function applyCore(opts) {
    opts = opts || {};
    var mode = resolvedMode();
    var theme = concreteTheme();
    state.theme = theme;

    root.setAttribute('data-theme', theme);
    root.setAttribute('data-theme-pref', state.pref);
    root.style.colorScheme = mode === 'light' ? 'light' : 'dark';
    root.setAttribute('data-accent', state.accent === 'custom' ? 'custom' : state.accent);
    root.setAttribute('data-motion', state.reducedMotion ? 'reduced' : 'full');
    root.setAttribute('data-glass', state.glass ? 'on' : 'off');
    root.setAttribute('data-power', state.power);
    var ep = effectivePower();
    root.classList.toggle('vx-saver', ep === 'saver');
    root.classList.toggle('reduce-glass', !!state.reduceGlass);
    root.setAttribute('data-reduce-glass', state.reduceGlass ? 'on' : 'off');
    root.setAttribute('data-bubble-radius', state.bubbleRadius);
    root.setAttribute('data-density', state.density);
    root.setAttribute('data-text-scale', state.textScale);
    root.setAttribute('data-font', state.font);
    root.setAttribute('data-ui-radius', state.uiRadius);
    root.setAttribute('data-bubble-style', state.bubbleStyle);
    root.setAttribute('data-animations', state.animations ? 'on' : 'off');
    root.setAttribute('data-wall-motion', state.wallMotion ? 'on' : 'off');
    root.setAttribute('data-wallpaper', wallpaperName());
    try {
      root.style.setProperty('--wall-blur', state.wallBlur + 'px');
      root.style.setProperty('--wall-bright', String(state.wallBright));
      if (state.bubbleRadiusPx != null) {
        var rpx = Math.max(0, Math.min(30, Number(state.bubbleRadiusPx) || 0));
        root.style.setProperty('--vx-r-bubble', rpx + 'px');
        root.style.setProperty('--vx-r-bubble-tail', Math.max(0, Math.min(14, Math.round(rpx * 0.4))) + 'px');
        root.style.setProperty('--vx-r-bubble-px', rpx + 'px');
      } else {
        root.style.removeProperty('--vx-r-bubble');
        root.style.removeProperty('--vx-r-bubble-tail');
        root.style.removeProperty('--vx-r-bubble-px');
      }
      if (state.textScalePx != null) {
        var tpx = Math.max(11, Math.min(30, Number(state.textScalePx) || 15));
        root.style.setProperty('--vx-text-scale', String(Math.round((tpx / 15) * 1000) / 1000));
        root.style.setProperty('--vx-text-scale-px', tpx + 'px');
      } else {
        root.style.removeProperty('--vx-text-scale');
        root.style.removeProperty('--vx-text-scale-px');
      }
    } catch(e) {}

    applyAccentVars();
    applyMeta(mode);
    applyAuroraVars();

    root.setAttribute('data-effective-power', ep);

    // keep legacy keys in sync for existing code paths
    write(LS_PREF, state.pref);
    write(LS_THEME, theme);
    write(LS_THEME_AUTO, state.pref === 'system' ? 'system' : (state.pref === 'schedule' ? 'schedule' : 'off'));

    if (firstPaint) {
      firstPaint = false;
      try { _afterTwoRaf(function(){ root.classList.remove('vx-no-theme-transition'); }); }
      catch(e){ setTimeout(function(){ root.classList.remove('vx-no-theme-transition'); }, 0); }
    }
  }

  function apply(opts) {
    opts = opts || {};

    // First paint: set up and apply without any visual transition
    if (firstPaint || opts.noTransition) {
      if (firstPaint) root.classList.add('vx-no-theme-transition');
      applyCore(opts);
      return;
    }

    // Atomic theme/appearance switch:
    // - prefers-reduced-motion or no View Transitions API: instant single-frame (no animation)
    // - View Transitions supported: circular reveal from origin (user/button) or cross-fade (system/auto)
    var useVT = _canViewTransition(opts);

    if (useVT) {
      try {
        if (_activeVT && typeof _activeVT.skipTransition === 'function') {
          try { _activeVT.skipTransition(); } catch (e) {}
        }
      } catch (e) {}

      var toMode = (function(){
        // predict resolved mode after apply
        if (state.pref === 'light') return 'light';
        if (state.pref === 'dark') return 'dark';
        if (state.pref === 'schedule') {
          var h = (new Date()).getHours(), ns = state.nightStart, ne = state.nightEnd;
          return (ns > ne ? (h >= ns || h < ne) : (h >= ns && h < ne)) ? 'dark' : 'light';
        }
        return darkMQ.matches ? 'dark' : 'light';
      })();

      var isSystemSource = (opts.source === 'system' || opts.source === 'storage' || opts.source === 'schedule');
      var useReveal = !isSystemSource; // circular reveal for user-triggered changes
      var origin = _vtOrigin(opts);
      var R = _vtRadius(origin.x, origin.y);
      var duration = useReveal ? 650 : 280;

      root.classList.add('vx-theme-no-trans');
      root.setAttribute('data-vt-mode', useReveal ? 'reveal' : 'fade');
      try {
        root.style.setProperty('--vt-x', origin.x + 'px');
        root.style.setProperty('--vt-y', origin.y + 'px');
        root.style.setProperty('--vt-r', R + 'px');
      } catch(e) {}

      if (useReveal) _showVTGlow(origin.x, origin.y, R, toMode, duration);

      try {
        var vt = document.startViewTransition(function () {
          applyCore(opts);
        });
        _activeVT = vt;
        var genVT = ++_themeNoTransGen;
        var cleanup = function(){
          try { if (genVT === _themeNoTransGen) {
            root.classList.remove('vx-theme-no-trans');
            root.removeAttribute('data-vt-mode');
            root.style.removeProperty('--vt-x');
            root.style.removeProperty('--vt-y');
            root.style.removeProperty('--vt-r');
          } } catch(e){}
          if (_activeVT === vt) _activeVT = null;
        };
        var noop = function(){};
        try { if (vt.ready) vt.ready.then(function(){
          try {
            if (useReveal) {
              try { root.animate([{ zIndex: 1 }], { duration: duration, pseudoElement: '::view-transition-old(root)' }); } catch(e){}
              try { root.animate([
                { clipPath: 'circle(0px at ' + origin.x + 'px ' + origin.y + 'px)' },
                { clipPath: 'circle(' + R + 'px at ' + origin.x + 'px ' + origin.y + 'px)' }
              ], { duration: duration, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)', fill: 'both' }); } catch(e){}
            } else {
              // cross-fade (system/auto/storage/schedule)
              try { root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duration, easing: 'ease', pseudoElement: '::view-transition-old(root)', fill: 'both' }); } catch(e){}
              try { root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration, easing: 'ease', pseudoElement: '::view-transition-new(root)', fill: 'both' }); } catch(e){}
            }
          } catch(e){}
        }, noop).catch(noop); } catch(e){}
        try { if (vt.updateCallbackDone) vt.updateCallbackDone.catch(noop); } catch(e){}
        try { if (vt.finished) vt.finished.then(cleanup, cleanup); else { cleanup(); } } catch(e){ cleanup(); }
      } catch (e) {
        // fallback to instant
        try { root.classList.remove('vx-theme-no-trans'); root.removeAttribute('data-vt-mode'); } catch(e2){}
        _activeVT = null;
        root.classList.add('vx-theme-no-trans');
        var genE = ++_themeNoTransGen;
        try { applyCore(opts); } finally {
          _forceReflow();
          _afterTwoRaf(function(){ try { if (genE === _themeNoTransGen) root.classList.remove('vx-theme-no-trans'); } catch(e3){} });
        }
      }
      return;
    }

    // Instant fallback (no VT support or reduced motion): suppress all transitions, apply, reflow, restore
    root.classList.add('vx-theme-no-trans');
    var gen = ++_themeNoTransGen;
    try {
      applyCore(opts);
    } finally {
      _forceReflow();
      _afterTwoRaf(function(){ try { if (gen === _themeNoTransGen) root.classList.remove('vx-theme-no-trans'); } catch(e){} });
    }
  }

  function persist() {
    write(LS_PREF, state.pref);
    write(LS_THEME, state.theme);
    write(LS_THEME_AUTO, state.pref === 'system' ? 'system' : (state.pref === 'schedule' ? 'schedule' : 'off'));
    write(LS_GLASS, state.glass ? '1' : '0');
    write(LS_POWER, state.power);
    write(LS_ACCENT, state.accent);
    write(LS_ACCENT_CUSTOM, state.accentCustom);
    write(LS_AURORA, state.aurora ? '1' : '0');
    write(LS_RADIUS, state.bubbleRadius);
    write(LS_RADIUS_PX, state.bubbleRadiusPx != null ? String(state.bubbleRadiusPx) : '');
    write(LS_REDUCE, state.reduceGlass ? '1' : '0');
    write(LS_DENSITY, state.density);
    write(LS_TEXT, state.textScale);
    write(LS_TEXT_PX, state.textScalePx != null ? String(state.textScalePx) : '');
    write(LS_FONT, state.font);
    write(LS_UI_RADIUS, state.uiRadius);
    write(LS_BUBBLE_STYLE, state.bubbleStyle);
    write(LS_WALLPAPER, state.wallpaper);
    write(LS_WALL_BLUR, String(state.wallBlur));
    write(LS_WALL_BRIGHT, String(state.wallBright));
    write(LS_WALL_MOTION, state.wallMotion ? '1' : '0');
    write(LS_ANIM, state.animations ? '1' : '0');
  }

  function migrateOnce() {
    var existingPref = read(LS_PREF, null);
    var oldTheme = read(LS_THEME, null);
    var oldAuto = read(LS_THEME_AUTO, 'off');
    if (existingPref === 'system' || existingPref === 'light' || existingPref === 'dark' || existingPref === 'schedule') {
      state.pref = existingPref;
      // ensure concrete variant sensible
      if (oldTheme) {
        var mt = migrateTheme(oldTheme);
        if (isDarkVariant(mt) || isLightVariant(mt)) state.theme = mt;
      }
      return;
    }
    // migrate from old model once
    if (oldAuto === 'system') state.pref = 'system';
    else if (oldAuto === 'schedule') state.pref = 'schedule';
    else if (oldTheme && isLightVariant(migrateTheme(oldTheme))) state.pref = 'light';
    else if (oldTheme && isDarkVariant(oldTheme)) state.pref = 'dark';
    else if (oldTheme) state.pref = 'dark';
    else state.pref = 'system';
    if (oldTheme) {
      var mt2 = migrateTheme(oldTheme);
      if (isDarkVariant(mt2) || isLightVariant(mt2)) state.theme = mt2;
    }
    write(LS_PREF, state.pref);
    write(LS_MIGRATED, '1');
  }

  function setPref(pref, opts) {
    opts = opts || {};
    if (pref !== 'system' && pref !== 'light' && pref !== 'dark' && pref !== 'schedule') return state.pref;
    // if explicit light/dark chosen, align concrete variant to that family when needed
    if (pref === 'light' && !isLightVariant(state.theme)) {
      var lt = read(LS_THEME, 'day'); state.theme = isLightVariant(lt) ? lt : 'day';
    }
    if (pref === 'dark' && !isDarkVariant(state.theme)) {
      var dt = read(LS_THEME, 'night'); state.theme = isDarkVariant(dt) ? dt : 'night';
    }
    state.pref = pref;
    persist();
    bindSystemListener();
    apply(opts);
    api._emit('pref', state.pref);
    api._emit('theme', concreteTheme());
    api._emit('themeAuto', state.pref === 'system' ? 'system' : (state.pref === 'schedule' ? 'schedule' : 'off'));
    return state.pref;
  }

  function onSystemChange() {
    if (state.pref === 'system') {
      apply({ source: 'system' });
      api._emit('theme', concreteTheme());
    }
  }

  function bindSystemListener() {
    // always listen but only react when pref is system (cheap + avoids rebind bugs)
    if (!mqListenerBound) {
      try {
        if (darkMQ.addEventListener) darkMQ.addEventListener('change', onSystemChange);
        else if (darkMQ.addListener) darkMQ.addListener(onSystemChange);
        mqListenerBound = true;
      } catch(e){}
    }
    if (scheduleTimer) { try { clearInterval(scheduleTimer); } catch(e){} scheduleTimer = null; }
    if (state.pref === 'schedule') {
      scheduleTimer = setInterval(function(){ if (state.pref === 'schedule') { apply({ source: 'schedule' }); api._emit('theme', concreteTheme()); } }, 60000);
    }
  }

  function onStorage(e) {
    if (!e || !e.key) return;
    if (e.key === LS_PREF || e.key === LS_THEME || e.key === LS_THEME_AUTO || e.key === LS_ACCENT || e.key === LS_ACCENT_CUSTOM) {
      // re-read pref/theme from storage and apply (cross-tab sync)
      var p = read(LS_PREF, null);
      if (p === 'system' || p === 'light' || p === 'dark' || p === 'schedule') state.pref = p;
      else migrateOnce();
      var t = read(LS_THEME, state.theme);
      if (t) { var mt = migrateTheme(t); if (isDarkVariant(mt) || isLightVariant(mt)) state.theme = mt; }
      if (e.key === LS_ACCENT) { var a = read(LS_ACCENT, state.accent); if (a) state.accent = a; }
      if (e.key === LS_ACCENT_CUSTOM) { state.accentCustom = read(LS_ACCENT_CUSTOM, ''); }
      bindSystemListener();
      apply({ source: 'storage' });
      api._emit('pref', state.pref);
      api._emit('theme', concreteTheme());
    }
  }
  function bindStorageListener() {
    if (storageListenerBound) return;
    try { window.addEventListener('storage', onStorage); storageListenerBound = true; } catch(e){}
  }

  var api = {
    get theme() { return concreteTheme(); },
    get pref() { return state.pref; },
    get resolvedMode() { return resolvedMode(); },
    get themeAuto() { return state.pref === 'system' ? 'system' : (state.pref === 'schedule' ? 'schedule' : 'off'); },
    get glass() { return state.glass; },
    get power() { return state.power; },
    get effectivePower() { return effectivePower(); },
    get accent() { return state.accent; },
    get accentCustom() { return state.accentCustom; },
    get aurora() { return state.aurora; },
    get bubbleRadius() { return state.bubbleRadius; },
    get reduceGlass() { return state.reduceGlass; },
    get density() { return state.density; },
    get textScale() { return state.textScale; },
    get font() { return state.font; },
    get uiRadius() { return state.uiRadius; },
    get bubbleStyle() { return state.bubbleStyle; },
    get wallpaper() { return state.wallpaper; },
    get wallBlur() { return state.wallBlur; },
    get wallBright() { return state.wallBright; },
    get wallMotion() { return state.wallMotion; },
    get animations() { return state.animations; },
    themes: THEMES.slice(),
    accents: ACCENTS.slice(),
    radii: RADII.slice(),

    setPref: setPref,
    getPref: function(){ return state.pref; },

    setGlass: function(on){ state.glass = !!on; write(LS_GLASS, state.glass?'1':'0'); apply(); api._emit('glass', state.glass); return state.glass; },
    toggleGlass: function(){ return api.setGlass(!state.glass); },
    setPower: function(mode){ state.power = (mode==='full'||mode==='saver') ? mode : 'auto'; write(LS_POWER,state.power); write(LS_AUTO,state.power==='auto'?'1':'0'); apply(); api._emit('power',state.power); return state.power; },

    setTheme: function(name, opts){
      name = migrateTheme(name);
      if (!(isDarkVariant(name) || isLightVariant(name))) return state.theme;
      state.theme = name;
      // explicit concrete selection => explicit pref (not system/schedule) unless schedule? keep schedule only if explicitly schedule
      if (isLightVariant(name)) state.pref = 'light'; else state.pref = 'dark';
      persist(); bindSystemListener(); apply(opts);
      api._emit('pref', state.pref); api._emit('theme', concreteTheme()); api._emit('themeAuto', api.themeAuto);
      return name;
    },

    setThemeAuto: function(mode){
      // back-compat: off => keep current resolved family as explicit pref; system/schedule => those prefs
      if (mode === 'system') return setPref('system');
      if (mode === 'schedule') return setPref('schedule');
      // off: lock to current resolved mode as explicit preference
      var m = resolvedMode();
      return setPref(m === 'light' ? 'light' : 'dark');
    },
    setNightWindow: function(start,end){ var s=Number(start),e=Number(end); if(Number.isFinite(s)) state.nightStart=Math.max(0,Math.min(23,s|0)); if(Number.isFinite(e)) state.nightEnd=Math.max(0,Math.min(23,e|0)); write(LS_NIGHT_START,String(state.nightStart)); write(LS_NIGHT_END,String(state.nightEnd)); if(state.pref==='schedule') apply(); api._emit('night',{start:state.nightStart,end:state.nightEnd}); },

    setAccent: function(name, hex){
      if (name === 'custom') {
        var rgb = parseHex(hex); if (!rgb) return state.accent;
        state.accent = 'custom'; state.accentCustom = '#' + String(hex).trim().replace(/^#/, '');
        write(LS_ACCENT_CUSTOM, state.accentCustom); write(LS_ACCENT, 'custom');
      } else {
        name = migrateAccent(name);
        if (ACCENTS.indexOf(name) < 0) return state.accent;
        state.accent = name; write(LS_ACCENT, state.accent);
      }
      apply(); api._emit('accent', state.accent); return state.accent;
    },
    setAurora: function(on){ state.aurora=!!on; write(LS_AURORA,state.aurora?'1':'0'); apply(); api._emit('aurora',state.aurora); return state.aurora; },
    toggleAurora: function(){ return api.setAurora(!state.aurora); },
    setBubbleRadius: function(name){ if(RADII.indexOf(name)<0) return state.bubbleRadius; state.bubbleRadius=name; state.bubbleRadiusPx=null; write(LS_RADIUS,name); write(LS_RADIUS_PX,''); apply(); api._emit('bubbleRadius',name); return name; },
    setBubbleRadiusPx: function(px){ var n=Number(px); if(!Number.isFinite(n)) return state.bubbleRadiusPx; state.bubbleRadiusPx=Math.max(0,Math.min(30,Math.round(n))); write(LS_RADIUS_PX,String(state.bubbleRadiusPx)); apply(); api._emit('bubbleRadiusPx',state.bubbleRadiusPx); return state.bubbleRadiusPx; },
    setReduceGlass: function(on){ state.reduceGlass=!!on; write(LS_REDUCE,state.reduceGlass?'1':'0'); apply(); api._emit('reduceGlass',state.reduceGlass); return state.reduceGlass; },
    toggleReduceGlass: function(){ return api.setReduceGlass(!state.reduceGlass); },
    setDensity: function(name){ if(DENSITIES.indexOf(name)<0) return state.density; state.density=name; write(LS_DENSITY,name); apply(); api._emit('density',name); return name; },
    setTextScale: function(name){ if(TEXT_SCALES.indexOf(name)<0) return state.textScale; state.textScale=name; state.textScalePx=null; write(LS_TEXT,name); write(LS_TEXT_PX,''); apply(); api._emit('textScale',name); return name; },
    setTextScalePx: function(px){ var n=Number(px); if(!Number.isFinite(n)) return state.textScalePx; state.textScalePx=Math.max(11,Math.min(30,Math.round(n))); write(LS_TEXT_PX,String(state.textScalePx)); apply(); api._emit('textScalePx',state.textScalePx); return state.textScalePx; },
    setFont: function(name){ if(FONTS.indexOf(name)<0) return state.font; state.font=name; write(LS_FONT,name); apply(); api._emit('font',name); return name; },
    setUiRadius: function(name){ if(UI_RADII.indexOf(name)<0) return state.uiRadius; state.uiRadius=name; write(LS_UI_RADIUS,name); apply(); api._emit('uiRadius',name); return name; },
    setBubbleStyle: function(name){ if(BUBBLE_STYLES.indexOf(name)<0) return state.bubbleStyle; state.bubbleStyle=name; write(LS_BUBBLE_STYLE,name); apply(); api._emit('bubbleStyle',name); return name; },
    setWallpaper: function(name){ if(WALLPAPERS.indexOf(name)<0) return state.wallpaper; state.wallpaper=name; write(LS_WALLPAPER,name); apply(); api._emit('wallpaper',name); return name; },
    setWallBlur: function(px){ var n=Number(px); if(!Number.isFinite(n)) return state.wallBlur; state.wallBlur=Math.max(0,Math.min(40,Math.round(n))); write(LS_WALL_BLUR,String(state.wallBlur)); apply(); api._emit('wallBlur',state.wallBlur); return state.wallBlur; },
    setWallBright: function(v){ var n=Number(v); if(!Number.isFinite(n)) return state.wallBright; state.wallBright=Math.max(0.2,Math.min(1.5,Math.round(n*100)/100)); write(LS_WALL_BRIGHT,String(state.wallBright)); apply(); api._emit('wallBright',state.wallBright); return state.wallBright; },
    setWallMotion: function(on){ state.wallMotion=!!on; write(LS_WALL_MOTION,state.wallMotion?'1':'0'); apply(); api._emit('wallMotion',state.wallMotion); return state.wallMotion; },
    setAnimations: function(on){ state.animations=!!on; write(LS_ANIM,state.animations?'1':'0'); apply(); api._emit('animations',state.animations); return state.animations; },
    syncWallpaper: syncWallpaper,

    _autoDowngradeIfSlow: function(){ if(state.power!=='auto') return; if(effectivePower()==='saver') return; state.lowEnd=true; state.reasons.push('frame-time'); apply(); api._emit('power',state.power); },
    reevaluate: function(){ detectLowEnd(); apply(); api._emit('power',state.power); return effectivePower(); },
    _emit: function(name,value){ try { window.dispatchEvent(new CustomEvent('vx-design', { detail: { key: name, value: value } })); } catch(e){} },

    snapshot: function(){
      return {
        glass: state.glass, power: state.power, theme: concreteTheme(), accent: state.accent,
        accentCustom: state.accentCustom, aurora: state.aurora, bubbleRadius: state.bubbleRadius,
        reduceGlass: state.reduceGlass, themeAuto: api.themeAuto, pref: state.pref,
        density: state.density, textScale: state.textScale, font: state.font, uiRadius: state.uiRadius,
        bubbleStyle: state.bubbleStyle, wallpaper: state.wallpaper, wallBlur: state.wallBlur,
        wallBright: state.wallBright, wallMotion: state.wallMotion, animations: state.animations,
        bubbleRadiusPx: state.bubbleRadiusPx, textScalePx: state.textScalePx,
      };
    },
    applySnapshot: function(s){
      if(!s || typeof s!=='object') return;
      if(typeof s.glass==='boolean') state.glass=s.glass;
      if(s.power) state.power=(s.power==='full'||s.power==='saver')?s.power:'auto';
      // preference: prefer explicit pref, else infer from themeAuto/theme
      if(s.pref==='system'||s.pref==='light'||s.pref==='dark'||s.pref==='schedule') state.pref=s.pref;
      else if(s.themeAuto==='system'||s.themeAuto==='schedule') state.pref=s.themeAuto;
      if(typeof s.theme==='string'){ var mt=migrateTheme(s.theme); if(isDarkVariant(mt)||isLightVariant(mt)) state.theme=mt; }
      if(state.pref!=='system'&&state.pref!=='schedule'){
        if(s.themeAuto==='off' || !s.themeAuto){ /* keep pref inferred or from theme */ }
        if(isLightVariant(state.theme)) state.pref = state.pref || 'light';
        if(isDarkVariant(state.theme) && state.pref!=='light') state.pref = state.pref || 'dark';
      }
      if(typeof s.accent==='string'){
        if(s.accent==='custom' && parseHex(s.accentCustom)){ state.accent='custom'; state.accentCustom=s.accentCustom; }
        else if(ACCENTS.indexOf(migrateAccent(s.accent))>=0) state.accent=migrateAccent(s.accent);
      }
      if(typeof s.aurora==='boolean') state.aurora=s.aurora;
      if(typeof s.bubbleRadius==='string' && RADII.indexOf(s.bubbleRadius)>=0) state.bubbleRadius=s.bubbleRadius;
      if(Number.isFinite(Number(s.bubbleRadiusPx))) state.bubbleRadiusPx=Math.max(0,Math.min(30,Math.round(Number(s.bubbleRadiusPx))));
      if(Number.isFinite(Number(s.textScalePx))) state.textScalePx=Math.max(11,Math.min(30,Math.round(Number(s.textScalePx))));
      if(typeof s.reduceGlass==='boolean') state.reduceGlass=s.reduceGlass;
      if(typeof s.density==='string' && DENSITIES.indexOf(s.density)>=0) state.density=s.density;
      if(typeof s.textScale==='string' && TEXT_SCALES.indexOf(s.textScale)>=0) state.textScale=s.textScale;
      if(typeof s.font==='string' && FONTS.indexOf(s.font)>=0) state.font=s.font;
      if(typeof s.uiRadius==='string' && UI_RADII.indexOf(s.uiRadius)>=0) state.uiRadius=s.uiRadius;
      if(typeof s.bubbleStyle==='string' && BUBBLE_STYLES.indexOf(s.bubbleStyle)>=0) state.bubbleStyle=s.bubbleStyle;
      if(typeof s.wallpaper==='string' && WALLPAPERS.indexOf(s.wallpaper)>=0) state.wallpaper=s.wallpaper;
      if(Number.isFinite(Number(s.wallBlur))) state.wallBlur=Math.max(0,Math.min(40,Math.round(Number(s.wallBlur))));
      if(Number.isFinite(Number(s.wallBright))) state.wallBright=Math.max(0.2,Math.min(1.5,Math.round(Number(s.wallBright)*100)/100));
      if(typeof s.wallMotion==='boolean') state.wallMotion=s.wallMotion;
      if(typeof s.animations==='boolean') state.animations=s.animations;
      persist(); bindSystemListener(); apply();
    },
    reset: function(){
      state.glass=true; state.power='auto'; state.pref='system'; state.theme='night'; state.accent='blue';
      state.accentCustom=''; state.aurora=true; state.bubbleRadius='round';
      state.reduceGlass=false;
      state.density='comfortable'; state.textScale='normal'; state.font='default';
      state.uiRadius='round'; state.bubbleStyle='classic'; state.wallpaper='none';
      state.wallBlur=0; state.wallBright=1; state.wallMotion=true; state.animations=true;
      state.bubbleRadiusPx=null; state.textScalePx=null;
      persist(); bindSystemListener(); api.reevaluate();
    }
  };

  /* ---------- load persisted state ---------- */
  detectLowEnd();
  state.glass = read(LS_GLASS, '1') === '1';
  state.power = (function(){ var v=read(LS_POWER,'auto'); return (v==='full'||v==='saver')?v:'auto'; })();
  // migrate/load pref & theme
  migrateOnce();
  var th0 = migrateTheme(read(LS_THEME, state.theme || 'night'));
  if (isDarkVariant(th0) || isLightVariant(th0)) state.theme = th0;
  var ac0 = migrateAccent(read(LS_ACCENT, 'blue'));
  state.accent = (ac0 === 'custom' || ACCENTS.indexOf(ac0) >= 0) ? ac0 : 'blue';
  state.accentCustom = read(LS_ACCENT_CUSTOM, '');
  if (state.accent === 'custom' && !parseHex(state.accentCustom)) state.accent = 'blue';
  state.aurora = read(LS_AURORA, '1') === '1';
  var r0 = read(LS_RADIUS, 'round');
  state.bubbleRadius = RADII.indexOf(r0) >= 0 ? r0 : 'round';
  var rPx0 = read(LS_RADIUS_PX, ''); if (rPx0) state.bubbleRadiusPx = Math.max(0, Math.min(30, Math.round(Number(rPx0))));
  state.reduceGlass = read(LS_REDUCE, '0') === '1';
  state.nightStart = parseInt(read(LS_NIGHT_START, '20'), 10) || 20;
  state.nightEnd = parseInt(read(LS_NIGHT_END, '7'), 10) || 7;
  var d0 = read(LS_DENSITY, 'comfortable'); state.density = DENSITIES.indexOf(d0)>=0?d0:'comfortable';
  var ts0 = read(LS_TEXT, 'normal'); state.textScale = TEXT_SCALES.indexOf(ts0)>=0?ts0:'normal';
  var tsPx0 = read(LS_TEXT_PX, ''); if (tsPx0) state.textScalePx = Math.max(11, Math.min(30, Math.round(Number(tsPx0)||0)));
  var fnt0 = read(LS_FONT, 'default'); state.font = FONTS.indexOf(fnt0)>=0?fnt0:'default';
  var ur0 = read(LS_UI_RADIUS, 'round'); state.uiRadius = UI_RADII.indexOf(ur0)>=0?ur0:'round';
  var bs0 = read(LS_BUBBLE_STYLE, 'classic'); state.bubbleStyle = BUBBLE_STYLES.indexOf(bs0)>=0?bs0:'classic';
  var wp0 = read(LS_WALLPAPER, 'none'); state.wallpaper = WALLPAPERS.indexOf(wp0)>=0?wp0:'none';
  var wb0 = parseFloat(read(LS_WALL_BLUR, '0')); state.wallBright = Number.isFinite(parseFloat(read(LS_WALL_BRIGHT,'1'))) ? Math.max(0.2, Math.min(1.5, parseFloat(read(LS_WALL_BRIGHT,'1')))) : 1;
  state.wallBlur = Number.isFinite(wb0) ? Math.max(0, Math.min(40, Math.round(wb0))) : 0;
  state.wallMotion = read(LS_WALL_MOTION, '1') === '1';
  state.animations = read(LS_ANIM, '1') === '1';

  // ensure pref/variant coherence
  if (state.pref === 'light' && !isLightVariant(state.theme)) state.theme = 'day';
  if (state.pref === 'dark' && !isDarkVariant(state.theme)) state.theme = 'night';

  apply({ noTransition: true });
  persist();

  function boot2(){ ensureAurora(); syncWallpaper(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot2, { once: true }); else boot2();

  function onMedia(q, fn){ try { matchMedia(q).addEventListener('change', fn); } catch(e){} }
  onMedia('(prefers-reduced-motion: reduce)', function(){ api.reevaluate(); });
  onMedia('(prefers-reduced-transparency: reduce)', function(){ api.reevaluate(); });
  onMedia('(prefers-contrast: more)', function(){ api.reevaluate(); });

  bindSystemListener();
  bindStorageListener();

  function probe(){ setTimeout(function(){ /* frame probe */ 
    try {
      var start = performance.now(), frames = 0;
      function step(){ frames++; if(frames < 20) requestAnimationFrame(step); else { var dur = performance.now()-start; if(dur/frames > 28) api._autoDowngradeIfSlow(); } }
      requestAnimationFrame(step);
    } catch(e){}
  }, 1200); }
  if (document.readyState === 'complete') probe(); else window.addEventListener('load', probe);

  window.VXDesign = api;
})();

