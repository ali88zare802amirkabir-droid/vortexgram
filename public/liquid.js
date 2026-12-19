/* public/liquid.js — VortexGram liquid layer (Metaball-inspired, original code)
   Adds gooey metaball blobs behind profile/info avatars, spring scroll pull
   feedback and a sliding indicator for the own-profile tabs. Everything here
   is decorative: with reduced motion (or VXDesign animations off) it disables
   itself and the static CSS design remains. No external dependencies/CDNs. */
(function () {
  'use strict';

  var root = document.documentElement;
  if (!root) return;

  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var GOO_ID = 'vx-goo-filter';
  var enhancedScrollers = typeof WeakSet === 'function' ? new WeakSet() : null;
  var enhancedTabs = typeof WeakSet === 'function' ? new WeakSet() : null;
  var scrollerState = [];
  var enhanceTimer = 0;

  function motionAllowed() {
    if (mqReduce && mqReduce.matches) return false;
    // design.js mirrors the Animations switch onto <html data-animations>.
    if (root.getAttribute('data-animations') === 'off') return false;
    try {
      if (window.VXDesign && VXDesign.animations === false) return false;
    } catch (e) {}
    return true;
  }

  function injectGooFilter() {
    if (document.getElementById(GOO_ID)) return;
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('id', GOO_ID);
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    var defs = document.createElementNS(ns, 'defs');
    var filter = document.createElementNS(ns, 'filter');
    filter.setAttribute('id', 'vx-goo');
    filter.setAttribute('x', '-50%');
    filter.setAttribute('y', '-50%');
    filter.setAttribute('width', '200%');
    filter.setAttribute('height', '200%');
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    var blur = document.createElementNS(ns, 'feGaussianBlur');
    blur.setAttribute('in', 'SourceGraphic');
    blur.setAttribute('stdDeviation', '7');
    blur.setAttribute('result', 'blur');
    var matrix = document.createElementNS(ns, 'feColorMatrix');
    matrix.setAttribute('in', 'blur');
    matrix.setAttribute('mode', 'matrix');
    matrix.setAttribute('values', '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9');
    matrix.setAttribute('result', 'goo');
    filter.appendChild(blur);
    filter.appendChild(matrix);
    defs.appendChild(filter);
    svg.appendChild(defs);
    (document.body || root).appendChild(svg);
  }

  function applyMotionState() {
    var on = motionAllowed();
    root.classList.toggle('vx-liq-on', on);
    root.classList.toggle('vx-liq-off', !on);
    if (on) injectGooFilter();
    if (!on) {
      scrollerState.forEach(function (st) {
        if (st.raf) cancelAnimationFrame(st.raf);
        st.raf = 0;
        st.value = 0; st.target = 0;
        if (st.el) st.el.style.setProperty('--vx-liq-pull', '0');
      });
      heroControllers.forEach(function (c) {
        c.value = c.target;
        c.velocity = 0;
        c.render();
      });
    }
    // Views are re-rendered often; drop bookkeeping for detached scrollers so
    // the list never grows across profile/info visits.
    for (var i = scrollerState.length - 1; i >= 0; i--) {
      if (!scrollerState[i].el || !scrollerState[i].el.isConnected) scrollerState.splice(i, 1);
    }
  }

  /* ── gooey metaball blob layer behind avatars ───────────────────────── */
  function addBlobs(wrap) {
    if (!wrap || wrap.querySelector('.vx-metaball')) return;
    var layer = document.createElement('span');
    layer.className = 'vx-metaball';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = '<i></i><i></i><i></i>';
    wrap.insertBefore(layer, wrap.firstChild);
  }

  /* ── spring scroll pull on the profile / info scroller ──────────────── */
  function attachScroller(el) {
    if (!el || (enhancedScrollers && enhancedScrollers.has(el))) return;
    if (enhancedScrollers) enhancedScrollers.add(el);
    var st = { el: el, target: 0, value: 0, raf: 0, pullBoost: 0, boostUntil: 0, touchY: null };
    scrollerState.push(st);

    function scrollTarget() {
      var top = el.scrollTop || 0;
      var p = Math.max(0, Math.min(1, top / 120));
      return Math.max(p, st.pullBoost);
    }

    function tick(now) {
      st.raf = 0;
      if (!motionAllowed()) { st.value = 0; st.target = 0; el.style.setProperty('--vx-liq-pull', '0'); return; }
      if (now > st.boostUntil && st.pullBoost > 0) {
        st.pullBoost *= 0.82;
        if (st.pullBoost < 0.01) st.pullBoost = 0;
      }
      st.target = scrollTarget();
      var d = st.target - st.value;
      st.value += d * 0.2;
      if (Math.abs(d) < 0.004) {
        st.value = st.target;
        if (st.pullBoost === 0) {
          el.style.setProperty('--vx-liq-pull', st.value.toFixed(3));
          return;
        }
      }
      el.style.setProperty('--vx-liq-pull', st.value.toFixed(3));
      st.raf = requestAnimationFrame(tick);
    }

    function kick() {
      if (!st.raf && motionAllowed()) st.raf = requestAnimationFrame(tick);
    }

    el.addEventListener('scroll', kick, { passive: true });

    // Desktop: pulling up at the top of the scroller stretches the hero blob.
    el.addEventListener('wheel', function (e) {
      if (!motionAllowed()) return;
      if (el.scrollTop <= 0 && e.deltaY < 0) {
        st.pullBoost = Math.min(0.55, st.pullBoost + Math.min(0.12, Math.abs(e.deltaY) / 600));
        st.boostUntil = performance.now() + 160;
        kick();
      }
    }, { passive: true });

    // Touch: same elastic stretch while dragging past the top edge (never
    // prevents native scrolling; purely decorative).
    el.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length === 1) st.touchY = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      if (!motionAllowed() || st.touchY == null || !e.touches || !e.touches.length) return;
      if (el.scrollTop > 0) { st.touchY = null; return; }
      var dy = e.touches[0].clientY - st.touchY;
      if (dy > 0) {
        st.pullBoost = Math.min(0.6, dy / 130);
        st.boostUntil = performance.now() + 200;
        kick();
      }
    }, { passive: true });
    function endTouch() {
      if (st.touchY == null) return;
      st.touchY = null;
      st.boostUntil = performance.now() + 80;
      kick();
    }
    el.addEventListener('touchend', endTouch, { passive: true });
    el.addEventListener('touchcancel', endTouch, { passive: true });
    el.addEventListener('pointerup', endTouch, { passive: true });
  }

  /* ── own-profile elastic hero: compact header → full-bleed square ─────
     Mirrors the approved prototype: at rest the page shows an 86px round
     avatar; scrolling/pulling UP springs the photo into a full-width square
     with the name overlaid at its bottom edge, while scrolling DOWN closes it
     and fades the name into the top bar. Purely visual: the page still scrolls
     natively and every control stays clickable. */
  var heroControllers = [];

  function clampUnit(n) { return n < 0 ? 0 : (n > 1 ? 1 : n); }

  function HeroController(scroller, hero, page) {
    this.scroller = scroller;
    this.hero = hero;
    this.page = page;
    this.value = 0;
    this.velocity = 0;
    this.target = 0;
    this.raf = 0;
    this.lastTs = 0;
    this.lastTop = scroller.scrollTop || 0;
    this.upAcc = 0;
    this.downAcc = 0;
    this.pullAcc = 0;
    this.pullTs = 0;
    this.pullDir = 0;
    this.touchY = null;
    this.touchAcc = 0;
    this.width = 0;
    this.restH = 178;
    this.avatar = 86;
    this.avatarCy = 63;
    this.dirThreshold = 8;
    this.pullThreshold = 12;
    this._bind();
    this.measure();
    this.render();
  }

  HeroController.prototype._bind = function () {
    var self = this;
    this.scroller.addEventListener('scroll', function () { self.onScroll(); }, { passive: true });
    this.scroller.addEventListener('wheel', function (e) { self.onWheel(e); }, { passive: true });
    this.scroller.addEventListener('touchstart', function (e) { self._touchStart(e); }, { passive: true });
    this.scroller.addEventListener('touchmove', function (e) { self._touchMove(e); }, { passive: true });
    this.scroller.addEventListener('touchend', function () { self._touchEnd(); }, { passive: true });
    this.scroller.addEventListener('touchcancel', function () { self._touchEnd(); }, { passive: true });
    this.scroller.addEventListener('keydown', function (e) { self.onKey(e); });
    this.scroller.addEventListener('pointerdown', function (e) { self._dragStart(e); }, { passive: true });
    if (typeof ResizeObserver === 'function') {
      this.ro = new ResizeObserver(function () {
        self.measure();
        self.render();
      });
      this.ro.observe(this.hero);
    }
  };

  HeroController.prototype.onWheel = function (e) {
    var dy = e.deltaY;
    if (!dy) return;
    if (e.deltaMode === 1) dy *= 16;
    else if (e.deltaMode === 2) dy *= 100;
    /* Above the top of the page native scroll cannot move; treat an upward
       wheel/trackpad gesture as the pull that fires the elastic expansion
       (and a downward one as closing), so the feature works right after open. */
    if (this.scroller.scrollTop > 0) { this.pullAcc = 0; return; }
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    var dir = dy > 0 ? 1 : -1;
    if (now - this.pullTs > 260 || (this.pullDir && dir !== this.pullDir)) this.pullAcc = 0;
    this.pullTs = now;
    this.pullDir = dir;
    if (dir < 0) {
      if (this.target < 0.5) {
        this.pullAcc += -dy;
        if (this.pullAcc >= this.pullThreshold) { this.target = 1; this.kick(); }
      }
    } else {
      this.pullAcc = 0;
      if (this.target > 0.5) { this.target = 0; this.kick(); }
    }
  };

  HeroController.prototype._touchStart = function (e) {
    if (!e.touches || e.touches.length !== 1) { this.touchY = null; return; }
    this.touchY = e.touches[0].clientY;
    this.touchAcc = 0;
  };

  HeroController.prototype._touchMove = function (e) {
    if (this.touchY == null || !e.touches || e.touches.length !== 1) return;
    var y = e.touches[0].clientY;
    var dy = y - this.touchY;
    this.touchY = y;
    if (this.scroller.scrollTop > 0) { this.touchAcc = 0; return; }
    /* Finger moving down at the top = pulling the page up (scroll-up intent). */
    if (dy > 0) {
      if (this.target < 0.5) {
        this.touchAcc += dy;
        if (this.touchAcc >= this.pullThreshold) { this.target = 1; this.kick(); }
      }
    } else {
      this.touchAcc = 0;
    }
  };

  HeroController.prototype._touchEnd = function () {
    this.touchY = null;
    this.touchAcc = 0;
  };

  HeroController.prototype.onKey = function (e) {
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (this.scroller.scrollTop > 0) return;
    if (this.target < 0.5 && (e.key === 'ArrowUp' || e.key === 'PageUp')) { this.target = 1; this.kick(); }
    else if (this.target > 0.5 && (e.key === 'ArrowDown' || e.key === 'PageDown')) { this.target = 0; this.kick(); }
  };

  HeroController.prototype._dragStart = function (e) {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    var self = this;
    var startY = e.clientY;
    var startTop = this.scroller.scrollTop;
    var dragging = false;
    var maxPull = 0;

    function move(ev) {
      var dy = ev.clientY - startY;
      if (!dragging && Math.abs(dy) > 4) {
        dragging = true;
        self.scroller.classList.add('is-dragging');
      }
      if (dragging) {
        var next = startTop - dy;
        if (next <= 0) {
          self.scroller.scrollTop = 0;
          var pull = -next;
          if (pull > maxPull) maxPull = pull;
          if (self.target < 0.5 && maxPull >= self.pullThreshold) { self.target = 1; self.kick(); }
        } else {
          self.scroller.scrollTop = next;
        }
        ev.preventDefault();
      }
    }
    function end() {
      dragging = false;
      self.scroller.classList.remove('is-dragging');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    }
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  HeroController.prototype.measure = function () {
    var w = this.hero ? this.hero.offsetWidth : 0;
    this.width = w || 0;
  };

  HeroController.prototype.onScroll = function () {
    var top = this.scroller.scrollTop;
    var delta = top - this.lastTop;
    this.lastTop = top;

    /* Opposite of a normal scroll-reveal: scrolling DOWN (top increases)
       keeps it closed / collapses it, while scrolling UP (top decreases)
       fires the whole elastic pop open in one go. A directional accumulator
       filters tiny momentum jitter; once fired the target stays latched. */
    if (delta > 0) { this.downAcc += delta; this.upAcc = 0; }
    else if (delta < 0) { this.upAcc -= delta; this.downAcc = 0; }
    if (this.upAcc >= this.dirThreshold && this.target < 0.5) this.target = 1;
    else if (this.downAcc >= this.dirThreshold && this.target > 0.5) this.target = 0;
    if (delta !== 0) { this.pullAcc = 0; this.touchAcc = 0; }

    this.kick();
  };

  HeroController.prototype.kick = function () {
    if (!motionAllowed()) {
      this.value = this.target;
      this.velocity = 0;
      this.render();
      return;
    }
    if (this.raf) return;
    this.lastTs = 0;
    var self = this;
    this.raf = requestAnimationFrame(function step(ts) { self.tick(ts); });
  };

  HeroController.prototype.tick = function (ts) {
    this.raf = 0;
    if (!this.hero.isConnected) return;
    if (!motionAllowed()) {
      this.value = this.target;
      this.velocity = 0;
      this.render();
      return;
    }
    var dt;
    if (!this.lastTs) {
      this.lastTs = ts;
      dt = 1 / 60;
    } else {
      dt = Math.min(0.034, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
    }

    /* Under-damped spring (stiffness 190, damping 18 → ζ≈0.65, ~6% overshoot)
       gives the springy, liquid feel without long wobble. */
    var steps = Math.max(1, Math.ceil(dt / 0.008));
    var h = dt / steps;
    for (var i = 0; i < steps; i++) {
      var accel = (this.target - this.value) * 190 - this.velocity * 18;
      this.velocity += accel * h;
      this.value += this.velocity * h;
    }
    var settled = Math.abs(this.target - this.value) < 0.0012 && Math.abs(this.velocity) < 0.002;
    if (settled) {
      this.value = this.target;
      this.velocity = 0;
    }
    this.render();
    if (!settled) {
      var self = this;
      this.raf = requestAnimationFrame(function step(t) { self.tick(t); });
    }
  };

  HeroController.prototype.render = function () {
    var hero = this.hero;
    if (!hero) return;
    var width = this.width || hero.offsetWidth || 444;
    var restH = this.restH;
    var p = this.value;
    var cp = clampUnit(p);
    /* The photo may overshoot/undershoot by ~5% and gets clipped by the
       square hero, so the expansion pops elastically while the frame stays
       square. */
    var pb = Math.max(-0.05, Math.min(1.05, p));

    var heroH = restH + (width - restH) * cp;
    var photoSize = this.avatar + (width - this.avatar) * pb;
    var photoCy = this.avatarCy + (width / 2 - this.avatarCy) * cp;
    var radius = Math.max(0, 1 - cp) * 50;
    var metaOp = clampUnit(1 - p * 3.2);
    var overOp = clampUnit((p - 0.28) * 2.4);
    var scrimOp = clampUnit((p - 0.12) * 1.5);
    var heroScale = 1 + Math.max(0, p - 1) * 0.16 + Math.min(0, p) * 0.12;

    var s = hero.style;
    s.setProperty('--prof-p', p.toFixed(4));
    s.setProperty('--prof-cp', cp.toFixed(4));
    s.setProperty('--prof-hero-h', heroH.toFixed(2) + 'px');
    s.setProperty('--prof-photo-size', photoSize.toFixed(2) + 'px');
    s.setProperty('--prof-photo-cy', photoCy.toFixed(2) + 'px');
    s.setProperty('--prof-photo-radius', radius.toFixed(3) + '%');
    s.setProperty('--prof-meta-op', metaOp.toFixed(3));
    s.setProperty('--prof-over-op', overOp.toFixed(3));
    s.setProperty('--prof-scrim-op', scrimOp.toFixed(3));
    s.setProperty('--prof-scale', heroScale.toFixed(4));

    /* The top-bar title wakes up as the compact header scrolls away. */
    var top = this.scroller ? this.scroller.scrollTop : 0;
    var barOp = clampUnit((top - restH * 0.35) / (restH * 0.65));
    this.page.style.setProperty('--prof-bar-op', barOp.toFixed(3));
  };

  HeroController.prototype.destroy = function () {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.ro && typeof this.ro.disconnect === 'function') this.ro.disconnect();
  };

  function syncHeroes() {
    for (var i = heroControllers.length - 1; i >= 0; i--) {
      if (!heroControllers[i].hero.isConnected) {
        heroControllers[i].destroy();
        heroControllers.splice(i, 1);
      }
    }
    document.querySelectorAll('.prof-page .prof-hero').forEach(function (hero) {
      if (hero.__vxHeroCtl) return;
      var scroller = hero.closest ? hero.closest('.prof-scroll') : null;
      var page = hero.closest ? hero.closest('.prof-page') : null;
      if (!scroller || !page) return;
      var ctl = new HeroController(scroller, hero, page);
      hero.__vxHeroCtl = ctl;
      heroControllers.push(ctl);
    });
  }


  function positionTabPill(tabs, ind, animate) {
    var active = tabs.querySelector('.prof-tab.active');
    if (!active) return;
    var tr = tabs.getBoundingClientRect();
    var ar = active.getBoundingClientRect();
    if (!ar.width) return;
    var left = ar.left - tr.left - (tabs.clientLeft || 0);
    if (!animate) ind.style.transition = 'none';
    ind.style.width = ar.width + 'px';
    ind.style.transform = 'translateX(' + left + 'px)';
    if (!animate) {
      void ind.offsetWidth;
      ind.style.transition = '';
    }
  }

  function enhanceProfileTabs(tabs) {
    if (!tabs || (enhancedTabs && enhancedTabs.has(tabs))) return;
    if (enhancedTabs) enhancedTabs.add(tabs);
    var ind = tabs.querySelector('.vx-liq-tab-ind');
    if (!ind) {
      ind = document.createElement('span');
      ind.className = 'vx-liq-tab-ind';
      ind.setAttribute('aria-hidden', 'true');
      tabs.insertBefore(ind, tabs.firstChild);
    }
    tabs.classList.add('vx-liq-ready');
    requestAnimationFrame(function () { positionTabPill(tabs, ind, false); });
    tabs.addEventListener('click', function () {
      requestAnimationFrame(function () { positionTabPill(tabs, ind, true); });
    });
  }

  function repositionTabs() {
    document.querySelectorAll('.prof-tabs.vx-liq-ready').forEach(function (tabs) {
      var ind = tabs.querySelector('.vx-liq-tab-ind');
      if (ind) positionTabPill(tabs, ind, false);
    });
  }

  function enhance() {
    applyMotionState();
    syncHeroes();
    if (!motionAllowed()) return;
    try {
      document.querySelectorAll('.prof-av-wrap, .vx-hero-av-wrap').forEach(addBlobs);
      document.querySelectorAll('.prof-scroll, .vx-info-scroll').forEach(attachScroller);
      document.querySelectorAll('.prof-tabs').forEach(enhanceProfileTabs);
    } catch (e) {}
  }

  function scheduleEnhance() {
    if (enhanceTimer) return;
    enhanceTimer = setTimeout(function () {
      enhanceTimer = 0;
      enhance();
    }, 90);
  }

  var TARGETS = '.prof-av-wrap, .vx-hero-av-wrap, .prof-scroll, .vx-info-scroll, .prof-tabs';
  function isRelevant(node) {
    if (!node || node.nodeType !== 1) return false;
    if (typeof node.matches === 'function' && node.matches(TARGETS)) return true;
    return typeof node.querySelector === 'function' && !!node.querySelector(TARGETS);
  }

  function start() {
    enhance();
    // Re-enhance only when a view adds a target subtree (profile, info panel);
    // chat message churn and other DOM noise must not re-run the scan.
    if (typeof MutationObserver === 'function' && document.body) {
      var mo = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          if (!added || !added.length) continue;
          for (var j = 0; j < added.length; j++) {
            if (isRelevant(added[j])) { scheduleEnhance(); return; }
          }
        }
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    window.addEventListener('resize', repositionTabs, { passive: true });
    // Tab pills size to their label; re-measure once web fonts settle.
    try {
      if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
        document.fonts.ready.then(repositionTabs, function () {});
      }
    } catch (e) {}
    if (mqReduce) {
      var onMotionChange = function () {
        applyMotionState();
        // Turning reduce-motion back off should restore the live layer on an
        // already-open profile/info view without waiting for a re-render.
        if (motionAllowed()) enhance();
      };
      if (typeof mqReduce.addEventListener === 'function') mqReduce.addEventListener('change', onMotionChange);
      else if (typeof mqReduce.addListener === 'function') mqReduce.addListener(onMotionChange);
    }
    // design.js emits `vx-design` when the Animations switch changes.
    window.addEventListener('vx-design', function (e) {
      var key = e && e.detail && e.detail.key;
      if (key !== 'animations') return;
      if (motionAllowed()) enhance();
      else applyMotionState();
    });
    window.VXLiquid = { refresh: enhance, enabled: motionAllowed };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
