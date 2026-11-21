/* =========================================================================
   ویرایشگر عکس V2 — برش، چرخش، تاریخچه و قلم/سانسور.
   مرحله ۱ از ۲: فیلتر و تنظیم در مرحله ۲ اضافه میشود.
   لایهها: base (اصل)، ink (قلم)، mask (سانسور)، blurF (تار)، bc (ترکیب).
   تمام اختلافها از توKENهای design-system و مقیاس z-index میآیند.
   ========================================================================= */
const PE_TOOLS = [
  { id: 'pen', label: 'مداد',    icon: 'pencil',     w: 1.0, alpha: 1, composite: 'source-over' },
  { id: 'marker', label: 'ماژیک',   icon: 'pen-tool',   w: 1.7, alpha: .95, composite: 'source-over' },
  { id: 'brush', label: 'قلممو',  icon: 'paintbrush', w: 2.6, alpha: 1, composite: 'source-over' },
  { id: 'neon', label: 'نئون',    icon: 'sparkles',   w: 1.5, alpha: 1, composite: 'lighter' },
  { id: 'hilite', label: 'هایلایت', icon: 'highlighter', w: 3.2, alpha: .45, composite: 'source-over' },
  { id: 'censor', label: 'سانسور',  icon: 'eye-off',    w: 3.0, alpha: 1, composite: 'mask' },
  { id: 'eraser', label: 'پاککن',  icon: 'eraser',     w: 3.0, alpha: 1, composite: 'erase' },
];
const PE_COLORS = ['#ffffff', '#000000', '#e53935', '#1e88e5', '#43a047', '#fdd835', '#fb8c00', '#8e24aa', '#00bcd4', '#ff6f91'];
const PE_RATIOS = [
  { k: 'free', label: 'آزاد',      r: 0 },
  { k: '1',    label: '۱:۱',       r: 1 },
  { k: '43',   label: '۴:۳',       r: 4 / 3 },
  { k: '45',   label: '۴:۵',       r: 4 / 5 },
  { k: '16',   label: '۱۶:۹',      r: 16 / 9 },
  { k: '9',    label: '۹:۱۶',      r: 9 / 16 },
  { k: 'orig', label: 'نسبت اصلی', r: -1 },
];
function peC(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
function peClone(c) { const n = peC(c.width, c.height); n.getContext('2d').drawImage(c, 0, 0); return n; }
function peHasPaint(ctx, w, h) {
  try { const d = ctx.getImageData(0, 0, w, h).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) return true; } catch (e) {}
  return false;
}
function peHasAlpha(ctx, w, h) {
  try { const d = ctx.getImageData(0, 0, w, h).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; } catch (e) {}
  return false;
}
function peFa(n) { return String(n).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]); }
function peVibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

function openPhotoEditor(file, onDone, opts = {}) {
  const url = URL.createObjectURL(file);
  let destroyed = false;
  (async function init() {
    // EXIF-aware decode; fallback to <img> on browsers without createImageBitmap options
    let src;
    try {
      if (window.createImageBitmap) src = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {}
    if (!src) {
      const im = new Image(); im.src = url;
      try { await im.decode(); } catch (e) {}
      src = im;
    }
    if (destroyed) { try { src.close && src.close(); } catch (e) {} return; }
    const natW = src.width || src.naturalWidth || 1, natH = src.height || src.naturalHeight || 1;
    const origRatio = natW / natH;
    const MAX = 1280;
    const scl = Math.min(1, MAX / Math.max(natW, natH));
    let W = Math.max(1, Math.round(natW * scl)), H = Math.max(1, Math.round(natH * scl));

    let base = peC(W, H), bctx = base.getContext('2d', { willReadFrequently: true });
    bctx.drawImage(src, 0, 0, W, H);
    const hasAlphaSrc = peHasAlpha(bctx, W, H);
    const original = peClone(base);                    // for hold-to-compare
    let ink = peC(W, H), ictx = ink.getContext('2d', { willReadFrequently: true });
    let mask = peC(W, H), mctx = mask.getContext('2d', { willReadFrequently: true });
    let blurF = peC(W, H);
    function rebuildBlur() {
      const fx = blurF.getContext('2d');
      fx.clearRect(0, 0, W, H); fx.filter = 'blur(' + Math.max(5, Math.min(W, H) * .022).toFixed(1) + 'px) saturate(1.15)';
      fx.drawImage(base, 0, 0); fx.filter = 'none';
    }
    rebuildBlur();
    let mb = peC(W, H), mbx = mb.getContext('2d');
    let bc = peC(W, H), bcx = bc.getContext('2d', { willReadFrequently: true });

    let angle = 0;                  // pending fine rotation (degrees)
    let crop = { x1: 0, y1: 0, x2: 1, y2: 1 };
    let ratioValue = 0;             // 0 = free, -1 = original
    let mode = opts.startInCrop ? 'crop' : 'draw';
    let tool = 'pen', color = '#e53935';
    let size = Math.max(8, Math.round(Math.min(W, H) * .03));
    let comparing = false, gridOn = false, baseChanged = false;
    const hist = [], future = [];
    const perf = { last: 0, max: 0, frames: 0 };
    window.__pePerf = perf;

    const m = document.createElement('div');
    m.className = 'modal-ov pe-ov';
    m.innerHTML = '<div class="pe-modal" role="dialog" aria-modal="true" aria-label="ویرایش عکس">'
      + '<div class="pe-top">'
      +   '<button type="button" class="pe-ib" id="pe-cancel" title="لغو" aria-label="لغو">' + ic('x') + '</button>'
      +   '<span class="pe-top-ttl">' + ic('image') + ' ویرایش عکس</span>'
      +   '<span class="pe-hist">'
      +     '<button type="button" class="pe-ib" id="pe-undo" title="واگرد (Ctrl+Z)" aria-label="واگرد" disabled>' + ic('undo-2') + '</button>'
      +     '<button type="button" class="pe-ib" id="pe-redo" title="تکرار (Shift+Ctrl+Z)" aria-label="تکرار" disabled>' + ic('redo-2') + '</button>'
      +     '<button type="button" class="pe-ib" id="pe-reset" title="بازنشانی" aria-label="بازنشانی">' + ic('rotate-ccw') + '</button>'
      +   '</span>'
      +   '<button type="button" class="pe-ib pe-send" id="pe-ok" title="اعمال" aria-label="اعمال">' + ic('check') + '</button>'
      + '</div>'
      + '<div class="pe-stage" id="pe-stage">'
      +   '<div class="pe-wrap" id="pe-wrap">'
      +     '<canvas id="pe-canvas"></canvas>'
      +     '<div class="pe-crop" id="pe-crop">'
      +       '<div class="pe-grid" id="pe-grid"></div>'
      +       '<i class="pe-h" data-h="nw"></i><i class="pe-h" data-h="n"></i><i class="pe-h" data-h="ne"></i>'
      +       '<i class="pe-h" data-h="e"></i><i class="pe-h" data-h="se"></i><i class="pe-h" data-h="s"></i>'
      +       '<i class="pe-h" data-h="sw"></i><i class="pe-h" data-h="w"></i>'
      +     '</div>'
      +     '<button type="button" class="pe-compare-btn" id="pe-compare-btn" title="نگه دارید تا اصل را ببینید" aria-label="نگه دارید تا اصل را ببینید">' + ic('eye') + '</button>'
      +     '<span class="pe-compare-label" id="pe-compare-label" hidden>اصل</span>'
      +   '</div>'
      + '</div>'
      + '<div class="pe-dock">'
      +   '<div class="pe-dims" id="pe-dims" dir="ltr"></div>'
      +   '<div class="pe-bar">'
      +     '<button type="button" class="pe-group" id="pe-g-crop" data-g="crop">' + ic('crop') + '<span>برش و چرخش</span></button>'
      +     '<button type="button" class="pe-group" id="pe-g-draw" data-g="draw">' + ic('paintbrush') + '<span>قلم و سانسور</span></button>'
      +   '</div>'
      +   '<div class="pe-panel" id="pe-panel-crop" hidden>'
      +     '<div class="pe-ratios" id="pe-ratios"></div>'
      +     '<div class="pe-rotate-row">'
      +       '<button type="button" class="pe-ib" id="pe-rot-ccw" title="چرخش ۹۰° چپ (R)" aria-label="چرخش چپ">' + ic('rotate-ccw') + '</button>'
      +       '<button type="button" class="pe-ib" id="pe-rot-cw" title="چرخش ۹۰° راست" aria-label="چرخش راست">' + ic('rotate-cw') + '</button>'
      +       '<button type="button" class="pe-ib" id="pe-flip" title="برگردان افقی (H)" aria-label="برگردان افقی">' + ic('flip-horizontal') + '</button>'
      +       '<span class="pe-ruler-lbl">' + ic('sliders-horizontal') + ' زاویه</span>'
      +       '<input type="range" id="pe-angle" class="pe-range" min="-45" max="45" step="0.1" value="0" aria-label="چرخش ظریف">'
      +       '<span class="pe-val" id="pe-angle-val" dir="ltr">۰°</span>'
      +     '</div>'
      +   '</div>'
      +   '<div class="pe-panel" id="pe-panel" hidden>'
      +     '<div class="pe-tools" id="pe-tools"></div>'
      +     '<div class="pe-colors" id="pe-colors"></div>'
      +     '<div class="pe-slider-row">'
      +       '<span class="pe-lbl">' + ic('sliders-horizontal') + ' اندازه</span>'
      +       '<input type="range" id="pe-size" class="pe-range" min="6" max="140" value="' + size + '" aria-label="ضخامت قلم">'
      +       '<span class="pe-val" id="pe-size-val" dir="ltr"></span>'
      +     '</div>'
      +   '</div>'
      + '</div>'
      + '</div>';
    document.body.appendChild(m);
    applyIcons(m);
    vxOverlayOpen();
    const parentModal = [...document.querySelectorAll('.modal-ov')].find(el => el !== m && !el.classList.contains('pe-ov') && el.classList.contains('open'));
    const parentInner = parentModal && parentModal.querySelector('.modal');
    if (parentModal) { parentModal.inert = true; parentModal.setAttribute('aria-hidden', 'true'); }
    if (parentInner) { parentInner.inert = true; parentInner.setAttribute('aria-hidden', 'true'); }
    m.dataset.nested = parentModal ? '1' : '0';

    const stage = m.querySelector('#pe-stage');
    const wrap = m.querySelector('#pe-wrap');
    const cv = m.querySelector('#pe-canvas');
    const ctx = cv.getContext('2d');
    const cropEl = m.querySelector('#pe-crop');
    const gridEl = m.querySelector('#pe-grid');
    const dimsEl = m.querySelector('#pe-dims');
    const compareBtn = m.querySelector('#pe-compare-btn'), compareLabel = m.querySelector('#pe-compare-label');
    const angleIn = m.querySelector('#pe-angle'), angleVal = m.querySelector('#pe-angle-val');
    const undoBtn = m.querySelector('#pe-undo'), redoBtn = m.querySelector('#pe-redo');

    /* ---------- نمایش ---------- */
    function rsize() {
      const a = Math.abs(angle) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      return { w: Math.max(1, Math.ceil(W * c + H * s)), h: Math.max(1, Math.ceil(W * s + H * c)) };
    }
    function composite() {
      bcx.clearRect(0, 0, W, H);
      bcx.drawImage(base, 0, 0);
      bcx.drawImage(ink, 0, 0);
      mbx.clearRect(0, 0, W, H);
      mbx.drawImage(blurF, 0, 0);
      mbx.globalCompositeOperation = 'destination-in';
      mbx.drawImage(mask, 0, 0);
      mbx.globalCompositeOperation = 'source-over';
      bcx.drawImage(mb, 0, 0);
    }
    function dimOutside(w, h) {
      const x = crop.x1 * w, y = crop.y1 * h;
      const cw = Math.max(0, (crop.x2 - crop.x1) * w), ch = Math.max(0, (crop.y2 - crop.y1) * h);
      ctx.save(); ctx.fillStyle = 'rgba(4,8,16,.62)';
      ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(x, y, cw, ch); ctx.fill('evenodd');
      ctx.restore();
    }
    let raf = 0;
    function render() {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const t0 = performance.now();
        composite();
        const { w, h } = rsize();
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        ctx.clearRect(0, 0, w, h);
        ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(angle * Math.PI / 180);
        const drawSrc = comparing ? original : bc;
        const sw = drawSrc.width, sh = drawSrc.height;
        ctx.drawImage(drawSrc, -sw / 2, -sh / 2);
        ctx.restore();
        if (mode === 'crop' && !comparing) dimOutside(w, h);
        cropEl.style.left = (crop.x1 * 100) + '%'; cropEl.style.top = (crop.y1 * 100) + '%';
        cropEl.style.width = ((crop.x2 - crop.x1) * 100) + '%'; cropEl.style.height = ((crop.y2 - crop.y1) * 100) + '%';
        gridEl.classList.toggle('on', gridOn || Math.abs(angle) > .05);
        const cw = Math.max(1, Math.round((crop.x2 - crop.x1) * w)), ch = Math.max(1, Math.round((crop.y2 - crop.y1) * h));
        dimsEl.textContent = peFa(cw) + ' × ' + peFa(ch);
        const stW = stage.clientWidth - 48, stH = stage.clientHeight - 48;
        const k = Math.min(stW / w, stH / h, 1);
        cv.style.width = Math.max(1, Math.round(w * k)) + 'px';
        cv.style.height = Math.max(1, Math.round(h * k)) + 'px';
        const dt = performance.now() - t0;
        perf.last = +dt.toFixed(2); perf.frames++; if (dt > perf.max) perf.max = +dt.toFixed(2);
      });
    }
    function renderNow() { composite(); const { w, h } = rsize(); if (cv.width !== w) { cv.width = w; cv.height = h; } ctx.clearRect(0, 0, w, h); ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(angle * Math.PI / 180); const s = comparing ? original : bc; ctx.drawImage(s, -s.width / 2, -s.height / 2); ctx.restore(); if (mode === 'crop' && !comparing) dimOutside(w, h); }

    /* ---------- تاریخچه ---------- */
    function snapshot() {
      return { W, H, base: peClone(base), ink: peClone(ink), mask: peClone(mask), crop: { ...crop }, angle, ratioValue, baseChanged };
    }
    function pushHistory() {
      hist.push(snapshot()); if (hist.length > 10) hist.shift();
      future.length = 0; syncHistory();
    }
    function applySnapshot(s) {
      W = s.W; H = s.H; base = s.base; ink = s.ink; mask = s.mask;
      bctx = base.getContext('2d', { willReadFrequently: true });
      ictx = ink.getContext('2d', { willReadFrequently: true });
      mctx = mask.getContext('2d', { willReadFrequently: true });
      crop = { ...s.crop }; angle = s.angle; ratioValue = s.ratioValue; baseChanged = !!s.baseChanged;
      angleIn.value = String(angle); angleVal.textContent = peFa(Math.round(angle * 10) / 10) + '°';
      rebuildBlur(); render(); syncRatioButtons(); syncHistory();
    }
    function undo() { const s = hist.pop(); if (!s) return; future.push(snapshot()); applySnapshot(s); }
    function redo() { const s = future.pop(); if (!s) return; hist.push(snapshot()); applySnapshot(s); }
    function syncHistory() { undoBtn.disabled = hist.length === 0; redoBtn.disabled = future.length === 0; }
    syncHistory();

    /* ---------- تبدیلها ---------- */
    function inscribedCrop() {
      const t = ((Math.abs(angle) % 180) + 180) % 180;
      const a = Math.min(t, 180 - t) * Math.PI / 180;
      if (a < .001) return { x1: 0, y1: 0, x2: 1, y2: 1 };
      const c = Math.cos(a), s = Math.sin(a), { w, h } = rsize();
      const W2 = W / 2, H2 = H / 2;
      const det = c * c - s * s;
      let hw, hh;
      if (Math.abs(det) < 0.08) { hw = Math.min(W2, H2) * 0.72; hh = hw; }
      else {
        hw = (W2 * c - H2 * s) / det;
        hh = (H2 * c - W2 * s) / det;
        // keep inside the original image bounds
        hw = Math.max(1, Math.min(hw, W2)); hh = Math.max(1, Math.min(hh, H2));
      }
      return { x1: (w / 2 - hw) / w, y1: (h / 2 - hh) / h, x2: (w / 2 + hw) / w, y2: (h / 2 + hh) / h };
    }
    function rotateLayer(cnv, w, h, aDeg) {
      const out = peC(w, h), x = out.getContext('2d');
      x.translate(w / 2, h / 2); x.rotate(aDeg * Math.PI / 180); x.drawImage(cnv, -cnv.width / 2, -cnv.height / 2);
      x.setTransform(1, 0, 0, 1, 0, 0); // never leak the bake transform into drawing
      return out;
    }
    function bakeAngle() {
      if (Math.abs(angle) < .001) return;
      const a = angle, { w, h } = rsize();
      const nc = inscribedCrop();
      base = rotateLayer(base, w, h, a); ink = rotateLayer(ink, w, h, a); mask = rotateLayer(mask, w, h, a);
      bctx = base.getContext('2d', { willReadFrequently: true });
      ictx = ink.getContext('2d', { willReadFrequently: true });
      mctx = mask.getContext('2d', { willReadFrequently: true });
      bctx.setTransform(1,0,0,1,0,0); ictx.setTransform(1,0,0,1,0,0); mctx.setTransform(1,0,0,1,0,0);
      W = w; H = h; angle = 0; crop = nc; baseChanged = true;
      bc = peC(W, H); bcx = bc.getContext('2d', { willReadFrequently: true });
      mb = peC(W, H); mbx = mb.getContext('2d');
      angleIn.value = '0'; angleVal.textContent = '۰°';
      rebuildBlur(); renderNow();
    }
    function bakeCrop() {
      const sx = Math.round(crop.x1 * W), sy = Math.round(crop.y1 * H);
      const sw = Math.max(1, Math.round((crop.x2 - crop.x1) * W)), sh = Math.max(1, Math.round((crop.y2 - crop.y1) * H));
      if (sx === 0 && sy === 0 && sw === W && sh === H) return false;
      const nb = peC(sw, sh), ni = peC(sw, sh), nm = peC(sw, sh);
      nb.getContext('2d').drawImage(base, sx, sy, sw, sh, 0, 0, sw, sh);
      ni.getContext('2d').drawImage(ink, sx, sy, sw, sh, 0, 0, sw, sh);
      nm.getContext('2d').drawImage(mask, sx, sy, sw, sh, 0, 0, sw, sh);
      base = nb; ink = ni; mask = nm; W = sw; H = sh;
      bctx = base.getContext('2d', { willReadFrequently: true });
      ictx = ink.getContext('2d', { willReadFrequently: true });
      mctx = mask.getContext('2d', { willReadFrequently: true });
      bctx.setTransform(1,0,0,1,0,0); ictx.setTransform(1,0,0,1,0,0); mctx.setTransform(1,0,0,1,0,0);
      bc = peC(W, H); bcx = bc.getContext('2d', { willReadFrequently: true });
      mb = peC(W, H); mbx = mb.getContext('2d');
      crop = { x1: 0, y1: 0, x2: 1, y2: 1 }; baseChanged = true;
      rebuildBlur(); return true;
    }
    function rotate90(dir) { pushHistory(); bakeAngle(); angle = dir * 90; crop = inscribedCrop(); bakeAngle(); }
    function flipHorizontal() {
      pushHistory(); bakeAngle();
      const nb = peC(W, H), ni = peC(W, H), nm = peC(W, H);
      for (const [srcC, dst] of [[base, nb], [ink, ni], [mask, nm]]) {
        const x = dst.getContext('2d');
        x.setTransform(1, 0, 0, 1, 0, 0); x.translate(W, 0); x.scale(-1, 1); x.drawImage(srcC, 0, 0);
        x.setTransform(1, 0, 0, 1, 0, 0); // ROOT CAUSE: transform leaked into ictx/mctx
      }
      base = nb; ink = ni; mask = nm;
      bctx = base.getContext('2d', { willReadFrequently: true });
      ictx = ink.getContext('2d', { willReadFrequently: true });
      mctx = mask.getContext('2d', { willReadFrequently: true });
      bc = peC(W, H); bcx = bc.getContext('2d', { willReadFrequently: true });
      mb = peC(W, H); mbx = mb.getContext('2d');
      const x1 = crop.x1; crop.x1 = 1 - crop.x2; crop.x2 = 1 - x1; baseChanged = true;
      rebuildBlur(); renderNow();
    }

    /* ---------- نسبتها ---------- */
    const ratiosEl = m.querySelector('#pe-ratios');
    function syncRatioButtons() {
      ratiosEl.querySelectorAll('.pe-ratio').forEach(b => b.classList.toggle('active', b.dataset.k === activeRatioKey));
    }
    let activeRatioKey = 'free';
    PE_RATIOS.forEach((r) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pe-ratio';
      b.dataset.k = r.k; b.textContent = r.label;
      b.onclick = () => {
        pushHistory();
        activeRatioKey = r.k;
        ratioValue = r.r === -1 ? origRatio : r.r;
        if (b.dataset.k !== 'free') {
          const cur = { ...crop }, cx = (cur.x1 + cur.x2) / 2, cy = (cur.y1 + cur.y2) / 2;
          const { w, h } = rsize();
          const rw = (cur.x2 - cur.x1) * w, rh = (cur.y2 - cur.y1) * h;
          let nw = cur.x2 - cur.x1, nh = cur.y2 - cur.y1;
          if (rw / rh > ratioValue) nw = (rh * ratioValue) / w; else nh = (rw / ratioValue) / h;
          nw = Math.min(nw, 1); nh = Math.min(nh, 1);
          const x1 = Math.max(0, Math.min(1 - nw, cx - nw / 2)), y1 = Math.max(0, Math.min(1 - nh, cy - nh / 2));
          crop = { x1, y1, x2: x1 + nw, y2: y1 + nh };
          peVibrate(9);
        }
        syncRatioButtons(); render();
      };
      ratiosEl.appendChild(b);
    });
    syncRatioButtons();
    angleIn.addEventListener('input', () => {
      angle = Number(angleIn.value) || 0;
      angleVal.textContent = peFa(Math.round(angle * 10) / 10) + '°';
      if (activeRatioKey === 'free' && Math.abs(angle) > .05) crop = inscribedCrop();
      render();
    });
    angleIn.addEventListener('change', () => { bakeAngle(); });

    /* ---------- ابزار نقاشی ---------- */
    const toolsEl = m.querySelector('#pe-tools');
    PE_TOOLS.forEach((t) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pe-tool' + (t.id === tool ? ' active' : '');
      b.innerHTML = '<i data-lucide="' + t.icon + '" class="icon"></i><span>' + t.label + '</span>'; b.title = t.label;
      b.onclick = () => { tool = t.id; toolsEl.querySelectorAll('.pe-tool').forEach(x => x.classList.toggle('active', x === b)); };
      toolsEl.appendChild(b);
    });
    const colorsEl = m.querySelector('#pe-colors');
    PE_COLORS.forEach((c, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pe-color' + (i === 2 ? ' active' : '');
      b.style.background = c; b.title = c;
      b.onclick = () => { color = c; colorsEl.querySelectorAll('.pe-color').forEach(x => x.classList.toggle('active', x === b)); };
      colorsEl.appendChild(b);
    });
    const sizeIn = m.querySelector('#pe-size'), sizeVal = m.querySelector('#pe-size-val');
    const setSize = () => { size = Math.max(6, Math.min(140, Number(sizeIn.value) || 6)); sizeVal.textContent = peFa(size) + 'px'; };
    sizeIn.addEventListener('input', setSize); setSize();

    function stroke(x0, y0, x1, y1) {
      const t = PE_TOOLS.find(x => x.id === tool) || PE_TOOLS[0];
      if (t.composite === 'erase') {
        for (const c of [ictx, mctx]) {
          c.globalCompositeOperation = 'destination-out'; c.strokeStyle = '#000'; c.lineCap = 'round'; c.lineJoin = 'round';
          c.lineWidth = size * t.w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.globalCompositeOperation = 'source-over';
        }
        return;
      }
      if (t.composite === 'mask') {
        mctx.globalCompositeOperation = 'source-over'; mctx.strokeStyle = '#fff'; mctx.lineCap = 'round'; mctx.lineJoin = 'round';
        mctx.lineWidth = size * t.w; mctx.beginPath(); mctx.moveTo(x0, y0); mctx.lineTo(x1, y1); mctx.stroke();
        mctx.globalAlpha = .35; mctx.lineWidth = size * t.w * 1.5; mctx.beginPath(); mctx.moveTo(x0, y0); mctx.lineTo(x1, y1); mctx.stroke(); mctx.globalAlpha = 1;
        return;
      }
      ictx.globalCompositeOperation = t.composite; ictx.globalAlpha = t.alpha;
      ictx.strokeStyle = color; ictx.lineCap = 'round'; ictx.lineJoin = 'round'; ictx.lineWidth = size * t.w;
      ictx.beginPath(); ictx.moveTo(x0, y0); ictx.lineTo(x1, y1); ictx.stroke();
      if (t.id === 'neon') { ictx.shadowColor = color; ictx.shadowBlur = size * 2; ictx.stroke(); ictx.shadowBlur = 0; }
      ictx.globalAlpha = 1; ictx.globalCompositeOperation = 'source-over';
    }
    function toLocal(e) {
      const r = cv.getBoundingClientRect();
      const p = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
      const { w, h } = rsize();
      return { x: Math.max(0, Math.min(w, (p.clientX - r.left) * (w / r.width))), y: Math.max(0, Math.min(h, (p.clientY - r.top) * (h / r.height))) };
    }
    let drawing = false, lx = 0, ly = 0;
    cv.addEventListener('pointerdown', (e) => {
      if (mode !== 'draw' || !e.isPrimary) return;
      e.preventDefault(); pushHistory(); drawing = true;
      const p = toLocal(e); lx = p.x; ly = p.y; stroke(lx, ly, lx + .01, ly); render();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drawing) return; e.preventDefault();
      const p = toLocal(e); stroke(lx, ly, p.x, p.y); lx = p.x; ly = p.y; render();
    });
    const endDraw = () => { if (drawing) { drawing = false; renderNow(); } };
    cv.addEventListener('pointerup', endDraw); cv.addEventListener('pointercancel', endDraw); cv.addEventListener('pointerleave', endDraw);

    /* ---------- برش: گوشهها و لبهها ---------- */
    let drag = null;
    function normRect(a, b) {
      let x1 = Math.min(a.x, b.x), y1 = Math.min(a.y, b.y), x2 = Math.max(a.x, b.x), y2 = Math.max(a.y, b.y);
      const { w, h } = rsize(), MIN = .06;
      if ((x2 - x1) / w < MIN) { x1 = Math.max(0, x1 - w * MIN / 2); x2 = Math.min(w, x1 + w * MIN); }
      if ((y2 - y1) / h < MIN) { y1 = Math.max(0, y1 - h * MIN / 2); y2 = Math.min(h, y1 + h * MIN); }
      return { x1: x1 / w, y1: y1 / h, x2: x2 / w, y2: y2 / h };
    }
    function applyRect(r) { crop = r; gridOn = true; render(); }
    function pickHandle(rx, ry) {
      const r = crop, T = .055;
      if (Math.abs(rx - r.x1) < T && Math.abs(ry - r.y1) < T) return 'nw';
      if (Math.abs(rx - r.x2) < T && Math.abs(ry - r.y1) < T) return 'ne';
      if (Math.abs(rx - r.x1) < T && Math.abs(ry - r.y2) < T) return 'sw';
      if (Math.abs(rx - r.x2) < T && Math.abs(ry - r.y2) < T) return 'se';
      if (Math.abs(rx - r.x1) < T && ry > r.y1 && ry < r.y2) return 'w';
      if (Math.abs(rx - r.x2) < T && ry > r.y1 && ry < r.y2) return 'e';
      if (Math.abs(ry - r.y1) < T && rx > r.x1 && rx < r.x2) return 'n';
      if (Math.abs(ry - r.y2) < T && rx > r.x1 && rx < r.x2) return 's';
      if (rx > r.x1 && rx < r.x2 && ry > r.y1 && ry < r.y2) return 'move';
      return null;
    }
    cropEl.addEventListener('pointerdown', (e) => {
      if (mode !== 'crop' || !e.isPrimary) return;
      const h = e.target.dataset && e.target.dataset.h;
      if (!h) return;
      e.preventDefault(); e.stopPropagation(); pushHistory();
      drag = { type: h, r: { ...crop } }; gridOn = true;
      try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
    });
    cv.addEventListener('pointerdown', (e) => {
      if (mode !== 'crop' || !e.isPrimary || comparing) return;
      e.preventDefault(); pushHistory();
      const p = toLocal(e), { w, h } = rsize();
      const rx = p.x / w, ry = p.y / h, r = { ...crop };
      const handle = pickHandle(rx, ry);
      gridOn = true;
      if (handle === 'move') drag = { type: 'move', r, ox: rx - r.x1, oy: ry - r.y1 };
      else if (handle) drag = { type: handle, r };
      else { drag = { type: 'new', from: p }; applyRect(normRect(p, p)); }
    });
    function cropMove(e) {
      if (!drag || mode !== 'crop') return;
      e.preventDefault();
      const p = toLocal(e), { w, h } = rsize(), r = drag.r;
      if (drag.type === 'new') { applyRect(normRect(drag.from, p)); return; }
      const rx = p.x / w, ry = p.y / h;
      if (drag.type === 'move') {
        const cw = r.x2 - r.x1, ch = r.y2 - r.y1;
        const nx = Math.max(0, Math.min(1 - cw, rx - drag.ox)), ny = Math.max(0, Math.min(1 - ch, ry - drag.oy));
        applyRect({ x1: nx, y1: ny, x2: nx + cw, y2: ny + ch }); return;
      }
      const nr = { x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 };
      const MIN = .06;
      if (drag.type.includes('n')) nr.y1 = Math.min(ry, r.y2 - MIN);
      if (drag.type.includes('s')) nr.y2 = Math.max(ry, r.y1 + MIN);
      if (drag.type.includes('w')) nr.x1 = Math.min(rx, r.x2 - MIN);
      if (drag.type.includes('e')) nr.x2 = Math.max(rx, r.x1 + MIN);
      applyRect(nx_clamp(nr));
    }
    function cropUp() { if (drag) { drag = null; gridOn = Math.abs(angle) > .05; renderNow(); } }
    function nx_clamp(r) {
      return { x1: Math.max(0, Math.min(1, r.x1)), y1: Math.max(0, Math.min(1, r.y1)), x2: Math.max(0, Math.min(1, r.x2)), y2: Math.max(0, Math.min(1, r.y2)) };
    }
    window.addEventListener('pointermove', cropMove);
    window.addEventListener('pointerup', cropUp);
    try {
      const ro = new ResizeObserver(() => render()); ro.observe(stage);
      // cleanup is defined below; store so cleanup can disconnect it
      m._ro = ro;
    } catch (e) {}

    /* ---------- مقایسه با اصل (نگه داشتن / Space) ---------- */
    let holdTimer = 0, holdStart = null, spaceDown = false;
    function setCompare(on) { comparing = on; compareLabel.hidden = !on; render(); }
    compareBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setCompare(true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => compareBtn.addEventListener(t, (e) => { e.stopPropagation(); setCompare(false); }));
    cv.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) return;
      holdStart = { x: e.clientX, y: e.clientY };
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => { if (holdStart) setCompare(true); }, 380);
    });
    window.addEventListener('pointermove', (e) => {
      if (holdStart && (Math.abs(e.clientX - holdStart.x) > 10 || Math.abs(e.clientY - holdStart.y) > 10)) { clearTimeout(holdTimer); holdStart = null; }
    });
    window.addEventListener('pointerup', () => { clearTimeout(holdTimer); holdStart = null; if (comparing && !spaceDown) setCompare(false); });

    /* ---------- حالتها و دک ---------- */
    const groupBtns = [...m.querySelectorAll('.pe-group')];
    const panelCrop = m.querySelector('#pe-panel-crop'), panelDraw = m.querySelector('#pe-panel');
    function setMode(nm) {
      if (nm === 'draw' && mode === 'crop') {
        bakeAngle();
        const partial = crop.x1 > .001 || crop.y1 > .001 || crop.x2 < .999 || crop.y2 < .999;
        if (partial) { pushHistory(); bakeCrop(); }
      }
      mode = nm;
      groupBtns.forEach(b => b.classList.toggle('active', b.dataset.g === nm));
      cropEl.classList.toggle('on', nm === 'crop');
      panelCrop.hidden = nm !== 'crop'; panelDraw.hidden = nm !== 'draw';
      render();
    }
    groupBtns.forEach(b => b.onclick = () => setMode(b.dataset.g));

    /* ---------- خروجی ---------- */
    function commit() {
      if (comparing) setCompare(false);
      bakeAngle();
      composite();
      const hasEdits = peHasPaint(ictx, W, H) || peHasPaint(mctx, W, H);
      const hasCrop = crop.x1 > .001 || crop.y1 > .001 || crop.x2 < .999 || crop.y2 < .999;
      if (!hasEdits && !hasCrop && !baseChanged) { cleanup(); if (onDone) onDone(file, file.name || 'image.jpg'); return; }
      const sx = Math.round(crop.x1 * W), sy = Math.round(crop.y1 * H);
      const sw = Math.max(1, Math.round((crop.x2 - crop.x1) * W)), sh = Math.max(1, Math.round((crop.y2 - crop.y1) * H));
      const out = peC(sw, sh), ox = out.getContext('2d');
      ox.imageSmoothingQuality = 'high';
      ox.drawImage(bc, sx, sy, sw, sh, 0, 0, sw, sh);
      const usePng = hasAlphaSrc;
      out.toBlob((blob) => {
        cleanup();
        if (!blob) { toast('خطا در ساخت تصویر'); return; }
        const nm = (file.name || 'image').replace(/\.[^.]+$/, '') + (usePng ? '.png' : '.jpg');
        if (onDone) onDone(blob, nm);
      }, usePng ? 'image/png' : 'image/jpeg', .92);
    }
    function cleanup() {
      if (destroyed) return; destroyed = true;
      window.removeEventListener('pointermove', cropMove); window.removeEventListener('pointerup', cropUp);
      window.removeEventListener('pointermove', onHoldMove); window.removeEventListener('pointerup', onHoldUp);
      try { if (m._ro) m._ro.disconnect(); } catch (e) {}
      document.removeEventListener('keydown', onKey); document.removeEventListener('keydown', trapFocus, true);
      if (parentModal) { parentModal.inert = false; parentModal.removeAttribute('aria-hidden'); }
      if (parentInner) { parentInner.inert = false; parentInner.removeAttribute('aria-hidden'); }
      m.remove(); try { src.close && src.close(); } catch (e) {}
      URL.revokeObjectURL(url);
      try { vxOverlayClose(); } catch (e) {}
    }
    function onHoldMove(e) { if (holdStart && (Math.abs(e.clientX - holdStart.x) > 10 || Math.abs(e.clientY - holdStart.y) > 10)) { clearTimeout(holdTimer); holdStart = null; } }
    function onHoldUp() { clearTimeout(holdTimer); holdStart = null; if (comparing && !spaceDown) setCompare(false); }
    window.addEventListener('pointermove', onHoldMove);
    window.addEventListener('pointerup', onHoldUp);
    const trapFocus = (e) => {
      if (e.key !== 'Tab') return;
      const fs = [...m.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null);
      if (!fs.length) return;
      const first = fs[0], last = fs[fs.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cleanup(); if (opts.onCancel) opts.onCancel(); return; }
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.key !== 'Enter') return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (e.key === ' ' && !e.repeat) { e.preventDefault(); spaceDown = true; setCompare(true); return; }
      if (e.key.toLowerCase() === 'r') { e.preventDefault(); rotate90(1); return; }
      if (e.key.toLowerCase() === 'h') { e.preventDefault(); flipHorizontal(); return; }
      if (e.key === 'Enter') { e.preventDefault(); commit(); }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('keydown', trapFocus, true);
    window.addEventListener('keyup', (e) => { if (e.key === ' ') { spaceDown = false; if (comparing) setCompare(false); } });

    undoBtn.onclick = undo; redoBtn.onclick = redo;
    m.querySelector('#pe-reset').onclick = () => {
      pushHistory(); bakeAngle();
      ictx.clearRect(0, 0, W, H); mctx.clearRect(0, 0, W, H);
      crop = { x1: 0, y1: 0, x2: 1, y2: 1 };
      base = peClone(original); baseChanged = false; bctx = base.getContext('2d', { willReadFrequently: true });
      rebuildBlur(); renderNow();
    };
    m.querySelector('#pe-ok').onclick = commit;
    m.querySelector('#pe-cancel').onclick = () => { cleanup(); if (opts.onCancel) opts.onCancel(); };
    m.querySelector('#pe-rot-cw').onclick = () => rotate90(1);
    m.querySelector('#pe-rot-ccw').onclick = () => rotate90(-1);
    m.querySelector('#pe-flip').onclick = flipHorizontal;
    m._vxClose = function () { cleanup(); if (opts.onCancel) opts.onCancel(); };
    m.onclick = (e) => { if (e.target === m) { cleanup(); if (opts.onCancel) opts.onCancel(); } };

    setMode(mode);
    renderNow();
    setTimeout(() => { try { m.querySelector('#pe-ok').focus(); } catch (e) {} }, 30);
  })();
  return { close: () => { destroyed = true; } };
}
