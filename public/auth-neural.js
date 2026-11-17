/**
 * URIDOX Auth Neural Network Background
 * Lightweight canvas: nodes + connections, mouse parallax, 60fps cap, pause when hidden.
 */
(function () {
  'use strict';

  function createAuthNeural(canvas) {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    let w = 0, h = 0, dpr = 1;
    let nodes = [];
    let raf = 0;
    let last = 0;
    let running = false;
    let mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: false };
    const reduce = () => {
      try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
    };

    function rand(a, b) { return a + Math.random() * (b - a); }

    function targetCount() {
      const area = w * h;
      const mobile = w < 768;
      let base = Math.round(Math.max(50, Math.min(70, area / 22000)));
      if (w < 1200) base = Math.round(base * 0.85);
      if (mobile) base = Math.round(base * 0.5);
      return Math.max(22, Math.min(70, base));
    }

    function seed() {
      const count = targetCount();
      nodes = new Array(count).fill(0).map(() => {
        const gold = Math.random() < 0.24;
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          vx: rand(-0.12, 0.12),
          vy: rand(-0.12, 0.12),
          r: gold ? rand(0.9, 1.8) : rand(1.1, 2.2),
          phase: rand(0, Math.PI * 2),
          gold
        };
      });
      // add a few extra small gold nodes for premium sparkle
      const extra = Math.max(4, Math.min(8, Math.round(count * 0.1)));
      for (let i = 0; i < extra; i++) {
        nodes.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: rand(-0.08, 0.08),
          vy: rand(-0.08, 0.08),
          r: rand(0.7, 1.3),
          phase: rand(0, Math.PI * 2),
          gold: true
        });
      }
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, Math.floor(rect.width));
      h = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    }

    function step(dt, t) {
      const mx = (mouse.x - 0.5) * 18;
      const my = (mouse.y - 0.5) * 18;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx * dt * 0.06;
        n.y += n.vy * dt * 0.06;
        const drift = Math.sin(t * 0.00025 + n.phase) * 0.08;
        n.x += drift * dt * 0.01;
        if (n.x < -20) n.x = w + 20; else if (n.x > w + 20) n.x = -20;
        if (n.y < -20) n.y = h + 20; else if (n.y > h + 20) n.y = -20;
      }
      // smooth mouse
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      nodes._mx = mx; nodes._my = my;
    }

    function isLightTheme() {
      try {
        var dt = document.documentElement.getAttribute('data-theme');
        return dt === 'day' || dt === 'light' || dt === 'ios';
      } catch(e) { return false; }
    }

    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      const light = isLightTheme();
      const maxDist = w < 768 ? 95 : 130;
      const mx = (mouse.x - 0.5) * (w < 768 ? 8 : 14);
      const my = (mouse.y - 0.5) * (w < 768 ? 8 : 14);

      // connections
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const ax = a.x + mx * 0.25;
        const ay = a.y + my * 0.25;
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const bx = b.x + mx * 0.25;
          const by = b.y + my * 0.25;
          const dx = ax - bx, dy = ay - by;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > maxDist) continue;
          const alpha = (1 - d / maxDist) * (light ? 0.22 : 0.28);
          const gold = a.gold || b.gold;
          ctx.strokeStyle = gold
            ? (light ? 'rgba(168,131,47,' + Math.min(0.22, alpha * 0.9).toFixed(4) + ')' : 'rgba(201,169,97,' + Math.min(0.24, alpha * 0.85).toFixed(4) + ')')
            : (light ? 'rgba(61,111,232,' + Math.min(0.22, alpha * 0.85).toFixed(4) + ')' : 'rgba(79,124,255,' + Math.min(0.28, alpha).toFixed(4) + ')');
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
      }

      // nodes
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const nx = n.x + mx * 0.35;
        const ny = n.y + my * 0.35;
        const pulse = 0.72 + 0.28 * Math.sin(t * 0.0012 + n.phase);
        const a = (n.gold ? (light ? 0.55 : 0.70) : (light ? 0.60 : 0.80)) * pulse;
        ctx.beginPath();
        ctx.fillStyle = n.gold
          ? (light ? 'rgba(168,131,47,' + a.toFixed(4) + ')' : 'rgba(201,169,97,' + a.toFixed(4) + ')')
          : (light ? 'rgba(61,111,232,' + a.toFixed(4) + ')' : 'rgba(79,124,255,' + a.toFixed(4) + ')');
        ctx.arc(nx, ny, n.r, 0, Math.PI * 2);
        ctx.fill();
        // soft glow
        if (n.r > 1.2) {
          ctx.beginPath();
          ctx.fillStyle = n.gold
            ? (light ? 'rgba(168,131,47,' + (a * 0.18).toFixed(4) + ')' : 'rgba(201,169,97,' + (a * 0.22).toFixed(4) + ')')
            : (light ? 'rgba(61,111,232,' + (a * 0.16).toFixed(4) + ')' : 'rgba(79,124,255,' + (a * 0.20).toFixed(4) + ')');
          ctx.arc(nx, ny, n.r * 3.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function frame(now) {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = now; return; }
      const dt = Math.min(48, last ? (now - last) : 16.7);
      if (now - last < 1000 / 60 - 1) return; // cap ~60fps
      last = now;
      if (!reduce()) step(dt, now);
      draw(now);
    }

    function onMove(e) {
      const rect = canvas.getBoundingClientRect();
      const cx = e.touches && e.touches[0] ? e.touches[0].clientX : e.clientX;
      const cy = e.touches && e.touches[0] ? e.touches[0].clientY : e.clientY;
      if (typeof cx !== 'number') return;
      mouse.tx = Math.max(0, Math.min(1, (cx - rect.left) / Math.max(1, rect.width)));
      mouse.ty = Math.max(0, Math.min(1, (cy - rect.top) / Math.max(1, rect.height)));
      mouse.active = true;
    }
    function onLeave() { mouse.tx = 0.5; mouse.ty = 0.5; mouse.active = false; }

    function start() {
      if (running) return;
      running = true;
      last = 0;
      resize();
      if (reduce()) { draw(0); return; }
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
    function destroy() {
      stop();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      const host = canvas.parentElement || document;
      host.removeEventListener('mousemove', onMove);
      host.removeEventListener('mouseleave', onLeave);
      host.removeEventListener('touchmove', onMove);
    }
    function onResize() { if (running) resize(); else resize(); if (reduce()) draw(0); }
    function onVis() { if (!running) return; if (!document.hidden) { last = 0; } }

    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    const host = canvas.parentElement || document;
    host.addEventListener('mousemove', onMove, { passive: true });
    host.addEventListener('mouseleave', onLeave, { passive: true });
    host.addEventListener('touchmove', onMove, { passive: true });

    var _themeDrawQueued = false;
    function onThemeChange() {
      // palette is read per draw; schedule a single rAF redraw (coalesce bursts of vx-design events)
      if (_themeDrawQueued) return;
      _themeDrawQueued = true;
      var doDraw = function () {
        _themeDrawQueued = false;
        // if running and not reduced-motion, the animation loop will draw next frame anyway
        if (running && !reduce()) return;
        try { draw(performance.now ? performance.now() : 0); } catch (e) {}
      };
      try { requestAnimationFrame(doDraw); } catch (e) { _themeDrawQueued = false; try { draw(performance.now ? performance.now() : 0); } catch (e2) {} }
    }
    try { window.addEventListener('vx-design', onThemeChange); } catch(e){}

    // initial size
    resize();
    if (reduce()) draw(0);

    const api = { start, stop, destroy, resize, canvas };
    const origDestroy = destroy;
    api.destroy = function(){ try { window.removeEventListener('vx-design', onThemeChange); } catch(e){} origDestroy(); };
    return api;
  }

  window.URIDOXAuthNeural = { create: createAuthNeural };
})();
