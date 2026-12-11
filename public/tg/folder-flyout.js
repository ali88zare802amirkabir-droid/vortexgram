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

  var openEl = null;

  function open(anchorEl, rid) {
    if (!window.VXMenu) return;
    var rect = anchorEl && anchorEl.getBoundingClientRect
      ? anchorEl.getBoundingClientRect()
      : { left: 8, right: 8, top: 56, bottom: 56 };

    var body = document.createElement('div');
    body.className = 'vx-menu-body vx-folder-body';

    function rows(list) {
      return list.map(function (f) {
        var on = Array.isArray(f.chats) && f.chats.indexOf(rid) >= 0;
        return '<button type="button" role="menuitemcheckbox" aria-checked="' + (on ? 'true' : 'false') + '" class="vx-menu-item vx-folder-row' + (on ? ' is-checked' : '') + '" data-fid="' + escT(f.id) + '">'
          + '<span class="vx-menu-ic vx-folder-check" aria-hidden="true">' + (on ? icon('check') : '') + '</span>'
          + '<span class="vx-menu-lb vx-folder-name">' + escT(f.name) + '</span></button>';
      }).join('');
    }

    function paint() {
      var list = readFolders();
      body.innerHTML = '<div class="vx-folder-list">'
        + (list.length ? rows(list) : '<div class="vx-folder-empty">هنوز پوشه‌ای نساخته‌اید</div>')
        + '</div>'
        + '<div class="vx-menu-sep" role="separator"></div>'
        + '<button type="button" role="menuitem" class="vx-menu-item vx-folder-create" data-create="1">'
        + '<span class="vx-menu-ic" aria-hidden="true">' + icon('plus') + '</span><span class="vx-menu-lb">ایجاد پوشه</span></button>'
        + '<div class="vx-folder-new" hidden><input type="text" maxlength="40" placeholder="نام پوشه" aria-label="نام پوشه">'
        + '<button type="button" class="vx-folder-save" data-save="1">ایجاد</button></div>';
    }

    function rerender() {
      var list = readFolders();
      var listEl = body.querySelector('.vx-folder-list');
      if (listEl) listEl.innerHTML = list.length ? rows(list) : '<div class="vx-folder-empty">هنوز پوشه‌ای نساخته‌اید</div>';
    }

    function close() { try { VXMenu.close('folder'); } catch (e) {} }

    function toggleFolder(id) {
      var list = readFolders();
      var f = list.filter(function (x) { return x.id === id; })[0];
      if (!f) return;
      if (!Array.isArray(f.chats)) f.chats = [];
      var i = f.chats.indexOf(rid);
      if (i >= 0) f.chats.splice(i, 1); else f.chats.push(rid);
      writeFolders(list);
      toast(i >= 0 ? 'از پوشه حذف شد' : 'به پوشه اضافه شد');
      close();
    }

    function createFromInput() {
      var inp = body.querySelector('.vx-folder-new input');
      var name = String((inp && inp.value) || '').trim();
      if (!name) { if (inp) inp.focus(); return; }
      var list = readFolders();
      if (list.some(function (f) { return f.name === name; })) { toast('پوشه‌ای با این نام هست'); return; }
      var id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      list.push({ id: id, name: name, chats: [rid] });
      writeFolders(list);
      toast('پوشه ساخته شد و چت اضافه شد');
      close();
    }

    body.addEventListener('click', function (e) {
      var row = e.target.closest('[data-fid]');
      if (row) { e.preventDefault(); e.stopPropagation(); toggleFolder(row.dataset.fid); return; }
      if (e.target.closest('[data-create]')) {
        e.preventDefault(); e.stopPropagation();
        var box = body.querySelector('.vx-folder-new');
        var inp = body.querySelector('.vx-folder-new input');
        box.hidden = false;
        var createBtn = body.querySelector('.vx-folder-create');
        if (createBtn) createBtn.hidden = true;
        if (inp) setTimeout(function () { try { inp.focus(); } catch (err) {} }, 20);
        return;
      }
      if (e.target.closest('[data-save]')) {
        e.preventDefault(); e.stopPropagation();
        createFromInput();
      }
    });

    body.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var inp = body.querySelector('.vx-folder-new input');
        if (inp && document.activeElement === inp) { e.preventDefault(); createFromInput(); }
      }
    });

    paint();
    VXMenu.open({
      id: 'folder-flyout',
      rect: rect,
      placement: 'side',
      ariaLabel: 'افزودن به پوشه',
      className: 'vx-menu-flyout',
      bodyNode: body,
      onClose: function () { rerender(); }
    });
  }

  window.VXFolderFlyout = { open: open, read: readFolders, write: writeFolders };
})();
