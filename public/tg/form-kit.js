/* ═══════════════════════════════════════════════════════════════════════════
   VortexGram form kit enhancer (Phase 4)

   One language for every edit surface: filled fields, label above, helper
   text below, a counter inside the field, autosizing textareas with no native
   resize. CSS does the painting (tg/phase4.css); this helper only marks the
   markup and keeps counters/height in sync for panels that are created after
   the initial render.

   It is deliberately forgiving: legacy `.gm-input`, `.gm-textarea` and `.inp`
   controls are upgraded in place, so a component that has not been migrated
   still renders with the kit instead of a bare text box.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var ROOT_SEL = '[data-vx-form], .gm-panel, .gm-sheet-card, .vx-inline-edit, .vx-form-page, .pe-page, .settings-sub, .settings-main';
  var CONTROL_SEL = 'input, textarea, select';
  var SKIP_TYPE = /^(checkbox|radio|file|hidden|range|color|submit|button|reset|image|search)$/i;

  function isControl(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return false;
    if (tag === 'INPUT' && SKIP_TYPE.test(el.type || 'text')) return false;
    return true;
  }

  function autosize(ta) {
    if (!ta || ta.tagName !== 'TEXTAREA') return;
    ta.style.resize = 'none';
    ta.style.overflowY = 'hidden';
    var min = 72;
    ta.style.height = 'auto';
    var h = Math.max(min, ta.scrollHeight || 0);
    ta.style.height = h + 'px';
  }

  function wrapControl(el) {
    var parent = el.parentElement;
    if (parent && parent.classList && parent.classList.contains('vx-fi-wrap')) return parent;
    var wrap = document.createElement('div');
    wrap.className = 'vx-fi-wrap' + (el.tagName === 'TEXTAREA' ? ' is-area' : '');
    parent.insertBefore(wrap, el);
    wrap.appendChild(el);
    return wrap;
  }

  function counterFor(el, wrap) {
    var max = Number(el.getAttribute('maxlength') || 0);
    if (!max) return null;
    var c = wrap.querySelector('.vx-form-counter');
    if (!c) {
      c = document.createElement('span');
      c.className = 'vx-form-counter';
      c.setAttribute('aria-hidden', 'true');
      wrap.appendChild(c);
    }
    var update = function () {
      var n = String(el.value == null ? '' : el.value).length;
      c.textContent = n + '/' + max;
    };
    if (!el.__vxCounter) {
      el.__vxCounter = true;
      el.addEventListener('input', update);
      el.addEventListener('change', update);
    }
    update();
    return c;
  }

  function enhanceControl(el) {
    if (!isControl(el)) return;
    if (el.tagName === 'INPUT') {
      el.classList.add('vx-fi');
    } else if (el.tagName === 'TEXTAREA') {
      el.classList.add('vx-fta');
    } else {
      el.classList.add('vx-fi');
    }
    var field = el.closest('.gm-field, .vx-form-field');
    if (field) {
      field.classList.add('vx-form-field');
      var lab = field.querySelector('.gm-field-label');
      if (lab) lab.classList.add('vx-form-label');
    }
    var wrap = wrapControl(el);
    counterFor(el, wrap);
    if (el.tagName === 'TEXTAREA') {
      autosize(el);
      if (!el.__vxAutosize) {
        el.__vxAutosize = true;
        el.addEventListener('input', function () { autosize(el); });
        el.addEventListener('focus', function () { autosize(el); });
      }
    }
  }

  function enhance(root) {
    if (!root || root.nodeType !== 1) return 0;
    var roots = [];
    if (root.matches && root.matches(ROOT_SEL)) roots.push(root);
    if (root.querySelectorAll) roots = roots.concat(Array.prototype.slice.call(root.querySelectorAll(ROOT_SEL)));
    if (!roots.length) return 0;
    var seen = typeof Set !== 'undefined' ? new Set() : null;
    var n = 0;
    roots.forEach(function (r) {
      if (seen) { if (seen.has(r)) return; seen.add(r); }
      r.setAttribute('data-vx-form', '');
      var controls = r.querySelectorAll(CONTROL_SEL);
      for (var i = 0; i < controls.length; i++) {
        if (isControl(controls[i])) { enhanceControl(controls[i]); n++; }
      }
    });
    return n;
  }

  function enhanceAll() { enhance(document.body); }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enhanceAll);
  } else {
    enhanceAll();
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    (window.requestAnimationFrame || window.setTimeout)(function () {
      scheduled = false;
      enhanceAll();
    }, 16);
  }

  if (window.MutationObserver && document.body) {
    var mo = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === 'childList') {
          for (var j = 0; j < r.addedNodes.length; j++) {
            var node = r.addedNodes[j];
            if (node.nodeType === 1) { schedule(); return; }
          }
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  window.VXFormKit = {
    enhance: enhance,
    enhanceAll: enhanceAll,
    autosize: autosize
  };
})();
