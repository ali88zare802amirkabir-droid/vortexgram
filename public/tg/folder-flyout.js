/* Telegram-style "Add to folder" side flyout.
   Opens beside the more-menu item, lists every user folder with a check mark,
   and ends with a "Create folder" row that creates the folder and puts the
   chat straight into it. Shared by the DM and group/channel info panels. */
(function () {
  'use strict';

  function me() {
    try { return (window.state && window.state.me) || JSON.parse(localStorage.getItem('ft_me') || '{}') || {}; } catch (e) { return {}; }
  }
  function storageKey() { return 'vxFolders:' + ((me() && me().username) || 'anon'); }
  function readFolders() {
    try { var raw = localStorage.getItem(storageKey()); var a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a.filter(function (f) { return f && f.id && f.name; }) : []; } catch (e) { return []; }
  }
  function writeFolders(list) {
    try { localStorage.setItem(storageKey(), JSON.stringify(list)); } catch (e) {}
    if (window.state) window.state.userFolders = list;
    if (typeof window.buildChatList === 'function') { try { window.buildChatList(); } catch (e) {} }
  }
  function toast(msg) {
    var f = (window.VXShared && window.VXShared.toastMsg) || window.toastMsg || window.toast;
    try { if (typeof f === 'function') f(msg); } catch (e) {}
  }
  function escT(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function icon(n) { return '<svg class="icon vx-ic" aria-hidden="true"><use href="#vxi-' + n + '"></use></svg>'; }
  function faNum(n) { var s = String(n); var d = '۰۱۲۳۴۵۶۷۸۹'; return s.replace(/[0-9]/g, function (x) { return d[+x]; }); }

  function closeAll(except) {
    document.querySelectorAll('.vx-more-menu').forEach(function (m) { if (m !== except) m.remove(); });
  }

  var openEl = null;

  function open(anchorEl, rid) {
    if (openEl) { try { openEl.remove(); } catch (e) {} openEl = null; }
    var folders = readFolders();
    var menu = document.createElement('div');
    menu.className = 'vx-more-menu vx-folder-flyout';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'افزودن به پوشه');

    function rows(list) {
      return list.map(function (f) {
        var on = Array.isArray(f.chats) && f.chats.indexOf(rid) >= 0;
        return '<button type="button" role="menuitemcheckbox" aria-checked="' + (on ? 'true' : 'false') + '" class="vx-more-item vx-folder-row' + (on ? ' is-checked' : '') + '" data-fid="' + escT(f.id) + '">'
          + '<span class="vx-folder-check" aria-hidden="true">' + (on ? icon('check') : '') + '</span>'
          + '<span class="vx-folder-name">' + escT(f.name) + '</span></button>';
      }).join('');
    }

    menu.innerHTML = '<div class="vx-folder-list">'
      + (folders.length ? rows(folders) : '<div class="vx-folder-empty">هنوز پوشه‌ای نساخته‌اید</div>')
      + '</div>'
      + '<div class="vx-more-sep" role="separator"></div>'
      + '<button type="button" role="menuitem" class="vx-more-item vx-folder-create" data-create="1">'
      + '<span class="vx-folder-check" aria-hidden="true">' + icon('plus') + '</span><span>ایجاد پوشه</span></button>'
      + '<div class="vx-folder-new" hidden><input type="text" maxlength="40" placeholder="نام پوشه" aria-label="نام پوشه">'
      + '<button type="button" class="vx-folder-save" data-save="1">ایجاد</button></div>';

    document.body.appendChild(menu);
    openEl = menu;
    requestAnimationFrame(function () { menu.classList.add('is-open'); });

    /* Position beside the parent row: flyout opens toward the inline end
       (left in this RTL UI), flipping to the other side when it would clip. */
    var r = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : { left: 8, right: 8, top: 56, bottom: 56 };
    menu.style.visibility = 'hidden';
    var w = menu.offsetWidth || 200;
    var h = menu.offsetHeight || 240;
    var gap = 6;
    var left = r.left - w - gap;
    if (left < 8) left = Math.min(window.innerWidth - w - 8, r.right + gap);
    var top = Math.max(8, Math.min(r.top - 6, window.innerHeight - h - 8));
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';
    menu.style.visibility = '';

    function close() {
      if (!menu || !menu.parentNode) return;
      menu.classList.remove('is-open');
      var el = menu; menu = null;
      setTimeout(function () { el.remove(); }, 140);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', key);
      if (openEl === el) openEl = null;
    }
    function outside(e) { if (menu && !menu.contains(e.target) && !(anchorEl && anchorEl.contains(e.target))) close(); }
    function key(e) { if (e.key === 'Escape') close(); }
    setTimeout(function () { document.addEventListener('pointerdown', outside, true); }, 0);
    document.addEventListener('keydown', key);

    function rerender() {
      var list = readFolders();
      menu.querySelector('.vx-folder-list').innerHTML = list.length ? rows(list) : '<div class="vx-folder-empty">هنوز پوشه‌ای نساخته‌اید</div>';
    }

    function toggleFolder(id) {
      var list = readFolders();
      var f = list.filter(function (x) { return x.id === id; })[0];
      if (!f) return;
      if (!Array.isArray(f.chats)) f.chats = [];
      var i = f.chats.indexOf(rid);
      if (i >= 0) f.chats.splice(i, 1); else f.chats.push(rid);
      writeFolders(list);
      toast(i >= 0 ? 'از پوشه حذف شد' : 'به پوشه اضافه شد');
      closeAll(menu);
      close();
    }

    menu.addEventListener('click', function (e) {
      var row = e.target.closest('[data-fid]');
      if (row) { e.preventDefault(); e.stopPropagation(); toggleFolder(row.dataset.fid); return; }
      if (e.target.closest('[data-create]')) {
        e.preventDefault(); e.stopPropagation();
        var box = menu.querySelector('.vx-folder-new');
        var inp = menu.querySelector('.vx-folder-new input');
        box.hidden = false;
        menu.querySelector('.vx-folder-create').hidden = true;
        if (inp) setTimeout(function () { try { inp.focus(); } catch (err) {} }, 20);
        return;
      }
      if (e.target.closest('[data-save]')) {
        e.preventDefault(); e.stopPropagation();
        createFromInput();
      }
    });

    menu.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var inp = menu.querySelector('.vx-folder-new input');
        if (inp && document.activeElement === inp) { e.preventDefault(); createFromInput(); }
      }
    });

    function createFromInput() {
      var inp = menu.querySelector('.vx-folder-new input');
      var name = String((inp && inp.value) || '').trim();
      if (!name) { if (inp) inp.focus(); return; }
      var list = readFolders();
      if (list.some(function (f) { return f.name === name; })) { toast('پوشه‌ای با این نام هست'); return; }
      var id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      list.push({ id: id, name: name, chats: [rid] });
      writeFolders(list);
      toast('پوشه ساخته شد و چت اضافه شد');
      closeAll(menu);
      close();
    }
  }

  window.VXFolderFlyout = { open: open, read: readFolders, write: writeFolders };
})();
