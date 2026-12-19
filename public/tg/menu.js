/* ═══════════════════════════════════════════════════════════════════════════
   VXMenu — one implementation for every menu and action sheet (Phase 2).

   VXMenu.open({
     id, anchor, point: {x, y}, ariaLabel, headerHTML, className,
     items: [{ id, label, icon, danger, primary, checked, disabled,
               cancel, separatorBefore, onSelect }],
     onClose
   });

   Every menu opens next to the thing it belongs to — its trigger button, its
   row, the message that was pressed — at every width: a popover anchored to
   `anchor` (or to a pointer point), flipped and clamped inside the viewport,
   scaled in from the anchor corner, capped by `--vx-menu-max` so it stays a
   menu even on a phone.

   A menu with nothing to point at asks for the sheet explicitly
   (`sheet: true`), and only below 700px: the forward picker, the translate
   picker and the attachment gallery. The sheet keeps its grabber,
   drag-to-dismiss and scrim.

   Focus is trapped, Escape closes, outside click/pointerdown closes, arrows
   move between items, Home/End jump, Enter/Space activate. Only one menu can
   be open; opening a second one closes the first.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var BREAKPOINT = 700;
  var root = null;
  var scrim = null;
  var opts = null;
  var anchorEl = null;
  var lastFocus = null;
  var keyHandler = null;
  var outsideHandler = null;
  var resizeHandler = null;
  var scrollHandler = null;
  var lastPlace = null;

  /* Width never decides the surface on its own: forcing a sheet below 700px
     detached every context menu from the button or row that owned it, so the
     phone got a full-width panel where the desktop got a menu pointing at the
     thing you pressed. The sheet is now opt-in and phone-only. */
  function isSheet() {
    if (window.innerWidth >= BREAKPOINT) return false;
    return !!(opts && opts.sheet);
  }
  function gapPx() {
    var v = getComputedStyle(document.documentElement).getPropertyValue('--vx-menu-gap');
    var n = parseFloat(v);
    return isFinite(n) ? n : 6;
  }
  function icon(name) {
    if (!name) return '';
    return '<i data-lucide="' + String(name).replace(/[^A-Za-z0-9-]/g, '') + '" class="icon" aria-hidden="true"></i>';
  }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function focusables() {
    if (!root) return [];
    var list = root.querySelectorAll('.vx-menu-item:not([aria-disabled="true"]):not(:disabled), .vx-menu-reac, .vx-menu-body button');
    return Array.prototype.filter.call(list, function (n) { return n.offsetParent !== null; });
  }
  /* Real input modality: a pointer-opened menu must not paint a focus ring on
     its first row, while a keyboard-opened menu should land on it. Only a key
     press in the last 250 ms counts, and any pointer-down clears it, so a
     click after Escape (or a programmatic click) stays a pointer open. */
  var kbAt = 0;
  document.addEventListener('keydown', function () { kbAt = Date.now(); }, true);
  function pointerClear() { kbAt = 0; }
  document.addEventListener('pointerdown', pointerClear, true);
  document.addEventListener('mousedown', pointerClear, true);
  document.addEventListener('touchstart', pointerClear, true);

  function focusFirst() {
    var list = focusables();
    var kb = kbAt && (Date.now() - kbAt) < 250;
    if (kb && list.length) {
      try { list[0].focus({ preventScroll: true }); } catch (e) { list[0].focus(); }
      return;
    }
    /* Pointer-opened menus keep the ring off the first row; arrow keys and
       Tab still enter the list through the trap below. */
    try { root.focus({ preventScroll: true }); } catch (e) { root.focus(); }
  }

  /* ── geometry ───────────────────────────────────────────────────────── */
  /* A scrolled popover must not end halfway through a row: pull the box up
     to the last whole row boundary so the cut always lands between rows. */
  function snapRows() {
    if (!root) return;
    var C = root.clientHeight;
    var kids = root.querySelectorAll('.vx-menu-head, .vx-menu-reac, .vx-menu-group, .vx-menu-sep');
    if (!kids.length) return;
    var last = kids[kids.length - 1];
    if (last.offsetTop + last.offsetHeight <= C + 8) return; /* nothing hidden */
    var cut = -1;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (!k.offsetHeight) continue;
      if (k.offsetTop < C && k.offsetTop + k.offsetHeight > C + 2) { cut = k.offsetTop; break; }
    }
    if (cut < 160) return;
    root.style.maxBlockSize = Math.floor(cut) + 'px';
  }

  function place() {
    if (!root || !opts || isSheet()) {
      if (root) { root.style.left = ''; root.style.top = ''; root.style.maxBlockSize = ''; root.style.transformOrigin = ''; }
      return;
    }
    var M = 8;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    root.style.maxBlockSize = '';
    /* `--vx-menu-max` is a real cap now, not decoration: without it a long
       menu on a phone grows to the roomier side of its anchor and stops
       reading as a menu. Read the resolved CSS value before any inline
       max is written. */
    var cap = parseFloat(getComputedStyle(root).maxBlockSize);
    if (!isFinite(cap) || cap <= 0) cap = 0;
    var w = root.offsetWidth;
    var h = root.offsetHeight;
    var rtl = String(document.documentElement.dir || '').toLowerCase() === 'rtl';

    /* A second page of the same menu (the «بیشتر» list) opens in place: same
       corner as the page it replaces, clamped and capped like any popover, so
       the menu does not jump to the other side of the anchor mid-tap. */
    if (opts.keepPos && lastPlace) {
      var kSpace = Math.max(160, Math.min(vh - lastPlace.top - M, cap || (vh - M * 2)));
      if (h > kSpace) {
        root.style.maxBlockSize = Math.floor(kSpace) + 'px';
        snapRows();
        h = root.offsetHeight;
      }
      var kLeft = Math.max(M, Math.min(lastPlace.left, vw - w - M));
      var kTop = Math.max(M, Math.min(lastPlace.top, vh - h - M));
      root.style.left = Math.round(kLeft) + 'px';
      root.style.top = Math.round(kTop) + 'px';
      root.style.transformOrigin = (rtl ? 'right ' : 'left ') + 'top';
      return;
    }

    var r;
    if (opts.rect) {
      r = opts.rect;
    } else if (opts.point) {
      r = { left: opts.point.x, right: opts.point.x, top: opts.point.y, bottom: opts.point.y };
    } else if (opts.anchor && opts.anchor.getBoundingClientRect) {
      r = opts.anchor.getBoundingClientRect();
    } else {
      r = { left: vw / 2, right: vw / 2, top: 64, bottom: 64 };
    }
    var gap = gapPx();

    /* Side placement (folder flyout): open toward the inline end and flip
       when there is no room. */
    if (opts.placement === 'side') {
      var sl = rtl ? (r.left - w - gap) : (r.right + gap);
      if (sl < M || sl + w > vw - M) sl = rtl ? (r.right + gap) : (r.left - w - gap);
      sl = Math.max(M, Math.min(sl, vw - w - M));
      var slim = cap ? Math.min(vh - M * 2, cap) : vh - M * 2;
      if (h > slim) { root.style.maxBlockSize = Math.floor(slim) + 'px'; snapRows(); h = root.offsetHeight; }
      var st = Math.max(M, Math.min(r.top - 6, vh - h - M));
      root.style.left = Math.round(sl) + 'px';
      root.style.top = Math.round(st) + 'px';
      root.style.transformOrigin = (rtl ? 'right ' : 'left ') + 'top';
      return;
    }

    /* Horizontal: align the anchor's inline-start edge with the menu's,
       mirrored in RTL, then clamp both edges inside the viewport. */
    var left = rtl ? (r.right - w) : r.left;
    if (w > vw - M * 2) left = M;
    left = Math.max(M, Math.min(left, vw - w - M));

    /* Vertical: below by default, above when only that side fits; if neither
       side can hold the whole menu, cap the height to the roomier side so the
       box always ends inside the viewport. */
    var below = r.bottom + gap;
    var above = r.top - gap;
    var spaceBelow = Math.max(0, vh - M - below);
    var spaceAbove = Math.max(0, above - M);
    if (cap) { spaceBelow = Math.min(spaceBelow, cap); spaceAbove = Math.min(spaceAbove, cap); }
    var top, space, originY;
    var full = cap ? Math.min(vh - M * 2, cap) : vh - M * 2;
    if (h <= spaceBelow) { top = below; space = spaceBelow; originY = 'top'; }
    else if (h <= spaceAbove) { space = spaceAbove; originY = 'bottom'; }
    else if (h <= full) {
      /* Neither side alone can hold it, but the viewport can: use the whole
         height and stay on the roomier side of the anchor. */
      space = full;
      originY = spaceBelow >= spaceAbove ? 'top' : 'bottom';
      if (originY === 'top') top = Math.max(M, Math.min(below, vh - M - h));
    }
    else if (spaceBelow >= spaceAbove && spaceBelow >= 160) { top = below; space = spaceBelow; originY = 'top'; }
    else if (spaceAbove >= 160) { space = spaceAbove; originY = 'bottom'; }
    else { top = M; space = full; originY = 'top'; }
    /* A shortfall of a few pixels is padding rounding, not a real overflow:
       do not shrink the menu (and snap its rows) for it. */
    if (space < h && h - space <= 10) space = h;
    root.style.maxBlockSize = Math.floor(space) + 'px';
    /* Snap to a row boundary *before* the box is positioned. Snapping makes
       the menu shorter, and a bottom-anchored menu must keep its bottom edge
       on the gap above its row — measuring first and snapping afterwards left
       it floating a row away from the thing that opened it. */
    snapRows();
    h = root.offsetHeight;
    if (originY === 'bottom') top = above - h;
    if (top == null) top = M;
    top = Math.max(M, Math.min(top, vh - M - h));
    root.style.left = Math.round(left) + 'px';
    root.style.top = Math.round(top) + 'px';
    root.style.transformOrigin = (rtl ? 'right ' : 'left ') + originY;
  }

  /* ── lifecycle ──────────────────────────────────────────────────────── */
  function detach() {
    if (keyHandler) { document.removeEventListener('keydown', keyHandler, true); keyHandler = null; }
    if (outsideHandler) { document.removeEventListener('pointerdown', outsideHandler, true); outsideHandler = null; }
    if (resizeHandler) { window.removeEventListener('resize', resizeHandler); resizeHandler = null; }
    if (scrollHandler) { document.removeEventListener('scroll', scrollHandler, true); scrollHandler = null; }
    root = null; scrim = null; opts = null; anchorEl = null;
  }

  function close(reason) {
    if (!root) return;
    var o = opts;
    var menu = root;
    var sc = scrim;
    var focusBack = lastFocus;
    var sheet = menu.classList.contains('vx-menu-sheet');
    /* Remember where this menu sat so a follow-up page (`keepPos`) opens in
       place instead of jumping to the anchor's other side. */
    if (!sheet && menu.style.left && menu.style.top) {
      lastPlace = { left: parseFloat(menu.style.left), top: parseFloat(menu.style.top) };
    }
    detach();
    menu.classList.remove('is-in');
    menu.classList.add('is-out');
    if (sc) sc.classList.add('is-out');
    var done = function () {
      if (menu.parentNode) menu.parentNode.removeChild(menu);
      if (sc && sc.parentNode) sc.parentNode.removeChild(sc);
    };
    if (sheet) setTimeout(done, 220); else setTimeout(done, 130);
    if (focusBack && typeof focusBack.focus === 'function') {
      try { focusBack.focus({ preventScroll: true }); } catch (e) { try { focusBack.focus(); } catch (e2) {} }
    }
    lastFocus = null;
    if (o && typeof o.onClose === 'function') { try { o.onClose(reason || 'close'); } catch (e) {} }
  }

  function open(o) {
    o = o || {};
    /* Toggle: the same trigger pressed again closes its menu. */
    if (root && opts && ((o.anchor && opts.anchor === o.anchor) || (o.id && o.id === opts.id))) {
      close('toggle');
      return;
    }
    if (root) {
      var old = opts;
      var oldRoot = root;
      var oldScrim = scrim;
      detach();
      if (oldRoot && oldRoot.parentNode) oldRoot.parentNode.removeChild(oldRoot);
      if (oldScrim && oldScrim.parentNode) oldScrim.parentNode.removeChild(oldScrim);
      if (old && old.onClose) { try { old.onClose('replaced'); } catch (e) {} }
    }

    opts = o;
    anchorEl = o.anchor || null;
    lastFocus = anchorEl || document.activeElement;

    var sheet = isSheet();
    root = el('div', 'vx-menu ' + (sheet ? 'vx-menu-sheet' : 'vx-menu-pop') + (o.className ? ' ' + o.className : ''));
    root.dataset.vxMenu = o.id || 'menu';
    /* Exposed for the gate: a popover must never paint over its own anchor. */
    try {
      root.__vxAnchor = anchorEl || null;
      root.__vxAnchorMode = o.point ? 'point' : (o.rect ? 'rect' : (anchorEl ? 'anchor' : 'none'));
      root.__vxAnchorPoint = o.point || null;
    } catch (e) {}
    root.setAttribute('role', sheet ? 'dialog' : 'menu');
    if (sheet) root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', o.ariaLabel || '');
    root.setAttribute('tabindex', '-1');
    root.style.visibility = 'hidden';

    if (o.headerHTML) {
      var head = el('div', 'vx-menu-head', o.headerHTML);
      head.setAttribute('role', 'presentation');
      root.appendChild(head);
    }
    if (o.prefixNode && o.prefixNode.nodeType === 1) {
      o.prefixNode.setAttribute('role', 'presentation');
      root.appendChild(o.prefixNode);
    }
    if (o.bodyNode && o.bodyNode.nodeType === 1) {
      root.appendChild(o.bodyNode);
    }

    var cancelItems = [];
    (o.items || []).forEach(function (it) {
      if (!it) return;
      /* Desktop popovers never carry a cancel row: the popover is dismissed by
         the pointer. Only the mobile sheet gets a separate cancel card. */
      if (it.cancel) { if (sheet) cancelItems.push(it); return; }
      if (it.separatorBefore && root.querySelector('.vx-menu-item')) root.appendChild(el('div', 'vx-menu-sep', ''));
      var group = el('div', 'vx-menu-group', '');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vx-menu-item'
        + (it.danger ? ' is-danger' : '')
        + (it.primary ? ' is-primary' : '')
        + (it.cancel ? ' vx-menu-cancel' : '');
      btn.setAttribute('role', 'menuitem');
      if (it.id) btn.dataset.vxItem = it.id;
      if (it.checked != null) btn.setAttribute('aria-checked', it.checked ? 'true' : 'false');
      if (it.disabled) btn.setAttribute('aria-disabled', 'true');
      btn.innerHTML = (it.cancel ? '' : '<span class="vx-menu-ic">' + icon(it.icon) + '</span>')
        + '<span class="vx-menu-lb">' + (it.label == null ? '' : String(it.label)) + '</span>'
        + ((it.children || it.caret) ? '<span class="vx-menu-caret" aria-hidden="true">' + icon('chevron-left') + '</span>' : '');
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (it.disabled) return;
        if (it.children && it.children.length) {
          var open = group.classList.toggle('is-expanded');
          btn.setAttribute('aria-expanded', open ? 'true' : 'false');
          return;
        }
        if (typeof it.onChildren === 'function' && typeof it.onSelect !== 'function') { it.onChildren(btn); return; }
        var fn = it.onSelect;
        close('select');
        if (typeof fn === 'function') setTimeout(fn, 0);
      });
      group.appendChild(btn);
      if (it.children && it.children.length) {
        var sub = el('div', 'vx-menu-sub', '');
        it.children.forEach(function (ch) {
          if (!ch) return;
          var cb = document.createElement('button');
          cb.type = 'button';
          cb.className = 'vx-menu-item vx-menu-subitem' + (ch.danger ? ' is-danger' : '');
          cb.setAttribute('role', 'menuitemcheckbox');
          if (ch.checked != null) cb.setAttribute('aria-checked', ch.checked ? 'true' : 'false');
          cb.innerHTML = '<span class="vx-menu-ic">' + icon(ch.icon || (ch.checked ? 'check' : 'plus')) + '</span>'
            + '<span class="vx-menu-lb">' + (ch.label == null ? '' : String(ch.label)) + '</span>';
          cb.addEventListener('click', function (e) {
            e.preventDefault(); e.stopPropagation();
            var fn = ch.run;
            close('select');
            if (typeof fn === 'function') setTimeout(function () { fn(cb); }, 0);
          });
          sub.appendChild(cb);
        });
        group.appendChild(sub);
      }
      root.appendChild(group);
    });

    if (sheet && cancelItems.length) {
      var card = el('div', 'vx-menu-cancel-card', '');
      card.setAttribute('role', 'presentation');
      cancelItems.forEach(function (it) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'vx-menu-item vx-menu-cancel';
        b.setAttribute('role', 'menuitem');
        b.textContent = it.label == null ? '' : String(it.label);
        b.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          var fn = it.onSelect;
          close(it.cancel ? 'cancel' : 'select');
          if (typeof fn === 'function') setTimeout(fn, 0);
        });
        card.appendChild(b);
      });
      root.appendChild(card);
    }

    if (sheet) {
      scrim = el('div', 'vx-menu-scrim');
      scrim.setAttribute('aria-hidden', 'true');
      scrim.addEventListener('click', function () { close('scrim'); });
      document.body.appendChild(scrim);
    }
    document.body.appendChild(root);
    if (window.lucide && window.lucide.createIcons) { try { window.lucide.createIcons(root); } catch (e) {} }

    place();
    root.style.visibility = '';
    requestAnimationFrame(function () {
      if (!root) return;
      root.classList.add('is-in');
      focusFirst();
      /* Icons/labels can reflow after the first paint; re-place with the
         settled size so the menu still ends inside the viewport. */
      place();
    });

    if (sheet) enableSheetDrag();

    /* Outside press closes; the trigger is excluded so its own handler can
       toggle cleanly. */
    outsideHandler = function (e) {
      if (!root) return;
      if (root.contains(e.target) || (scrim && scrim.contains(e.target))) return;
      if (anchorEl && anchorEl.contains && anchorEl.contains(e.target)) return;
      close('outside');
    };
    document.addEventListener('pointerdown', outsideHandler, true);

    keyHandler = function (e) {
      if (!root) return;
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        e.stopPropagation();
        close('escape');
        return;
      }
      if (e.key !== 'Tab' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
      var list = focusables();
      if (!list.length) return;
      var idx = list.indexOf(document.activeElement);
      if (e.key === 'Tab') {
        e.preventDefault();
        var dir = e.shiftKey ? -1 : 1;
        list[(idx + dir + list.length) % list.length].focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        list[(idx + 1 + list.length) % list.length].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        list[(idx - 1 + list.length) % list.length].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        list[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        list[list.length - 1].focus();
      }
    };
    document.addEventListener('keydown', keyHandler, true);

    resizeHandler = function () {
      /* A breakpoint change swaps popover for sheet; close instead of
         rendering the wrong surface. */
      if (!root) return;
      if (isSheet() !== root.classList.contains('vx-menu-sheet')) { close('resize'); return; }
      place();
    };
    window.addEventListener('resize', resizeHandler);

    if (!sheet) {
      scrollHandler = function (e) {
        if (!root || !root.contains(e.target)) close('scroll');
      };
      document.addEventListener('scroll', scrollHandler, true);
    }
  }

  /* Drag the sheet down to dismiss. */
  function enableSheetDrag() {
    if (!root) return;
    var startY = 0;
    var dy = 0;
    var dragging = false;
    var onStart = function (e) {
      if (!root || !root.classList.contains('vx-menu-sheet')) return;
      var t = e.touches ? e.touches[0] : e;
      startY = t.clientY; dy = 0; dragging = true;
      root.style.transition = 'none';
    };
    var onMove = function (e) {
      if (!dragging || !root) return;
      var t = e.touches ? e.touches[0] : e;
      dy = Math.max(0, t.clientY - startY);
      if (dy > 0) root.style.transform = 'translateY(' + dy + 'px)';
    };
    var onEnd = function () {
      if (!dragging || !root) return;
      dragging = false;
      root.style.transition = '';
      root.style.transform = '';
      if (dy > 90) close('drag');
      dy = 0;
    };
    root.addEventListener('touchstart', onStart, { passive: true });
    root.addEventListener('touchmove', onMove, { passive: true });
    root.addEventListener('touchend', onEnd, { passive: true });
    root.addEventListener('touchcancel', onEnd, { passive: true });
  }

  window.VXMenu = {
    open: open,
    close: close,
    isOpen: function (id) { return !!root && (!id || (opts && opts.id === id)); },
    current: function () { return root ? (opts && opts.id) : null; },
    _place: place
  };
})();
