/* public/tg/group-info.js — Telegram-fidelity group / channel info panel
   Complete Telegram UI: hero, quick actions, info sections, tabs,
   members list, media grid, edit, mute, share, delete/leave, scrim close.
   Reuses VXGroupSettings data layer + VXShared UI primitives. */
(function () {
  'use strict';

  function V() { return window.VXGroupSettings; }
  function S() { return V() && V()._S ? V()._S : {}; }
  function svc() { return V()._svc; }
  function escT(s) { return V() && V()._escT ? V()._escT(s) : String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function escA(s) { return V() && V()._escA ? V()._escA(s) : escT(s); }
  function I(n) { return V() && V()._I ? V()._I(n) : '<i data-lucide="' + (n || '') + '" class="icon"></i>'; }
  function faNum(v) { return V() && V()._faNum ? V()._faNum(v) : String(v == null ? '' : v); }
  function topbarHTML(o) { return V() && V()._topbarHTML ? V()._topbarHTML(o) : ''; }
  function rowHTML(o) { return V() && V()._rowHTML ? V()._rowHTML(o) : ''; }
  function sectionHTML(o) { return V() && V()._sectionHTML ? V()._sectionHTML(o) : ''; }
  function emptyHTML(i, t) { return V() && V()._emptyHTML ? V()._emptyHTML(i, t) : '<div class="tg-empty"><span>' + (t || '') + '</span></div>'; }
  function skeletonRows(n) { return V() && V()._skeletonRows ? V()._skeletonRows(n) : ''; }

  const VXS = window.VXShared || {};
  const confirmDialog = VXS.confirmDialog;
  const actionSheet = VXS.actionSheet;
  const promptDialog = VXS.promptDialog;
  const copyText = VXS.copyText;
  const reloadIcons = VXS.reloadIcons;
  const toastMsg = VXS.toastMsg || ((m) => { if (typeof toast === 'function') toast(m); else console.log(m); });

  const mobile = () => window.innerWidth < 768;

  /* ── current panel state ── */
  let curPanel = null, curScrim = null, isClosing = false;
  function doClose() {
    if (isClosing) return;
    isClosing = true;
    if (curPanel) {
      curPanel.classList.remove('is-open');
      curPanel.style.transform = document.documentElement.getAttribute('dir') === 'rtl' ? 'translateX(-100%)' : 'translateX(100%)';
    }
    if (curScrim) curScrim.classList.remove('is-open');
    document.body.classList.remove('tg-open');
    document.removeEventListener('keydown', onEsc);
    setTimeout(() => { isClosing = false; curPanel = null; curScrim = null; }, 300);
  }
  function onEsc(e) { if (e.key === 'Escape') { e.preventDefault(); doClose(); } }

  /* ── main entry ── */
  async function openGroupInfo(rid) {
    if (!rid) return;

    const gidFromRid = String(rid).replace(/^group:/, '');
    let g = null;
    if (window.state && window.state.groups) {
      g = window.state.groups.find((x) => 'group:' + x.id === rid || x.id === gidFromRid);
    }

    S().gid = g ? g.id : gidFromRid;
    S().rid = rid;
    S().isChannel = g ? (g.type || 'group') === 'channel' : false;
    S().members = null; S().admins = null; S().info = null; S().settings = null;
    S().isStaff = false; S().isOwner = false;

    /* panel + scrim */
    let panel = document.querySelector('.tg-panel-new');
    if (!panel) {
      panel = document.createElement('aside');
      panel.className = 'tg-panel-new';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-label', 'اطلاعات گروه');
      document.body.appendChild(panel);
    }
    const oldScrim = document.querySelector('.tg-scrim-new');
    if (oldScrim) oldScrim.remove();
    const scrim = document.createElement('div');
    scrim.className = 'tg-scrim-new';
    document.body.appendChild(scrim);

    curPanel = panel; curScrim = scrim;
    document.addEventListener('keydown', onEsc);

    panel.classList.add('is-open');
    panel.style.transform = 'none';
    scrim.classList.add('is-open');
    document.body.classList.add('tg-open');

    panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty"><span>در حال بارگذاری…</span></div></div>';

    try {
      const d = await svc().getInfo();
      S().info = d.info;
      S().settings = d.settings || {};
      S().isStaff = !!d.isStaff;
      S().isOwner = d.info.myRole === 'owner';
      S().isChannel = (d.info.type || 'group') === 'channel';

      const info = S().info;
      const isCh = S().isChannel;
      const subtitle = isCh
        ? faNum(info.memberCount || 0) + ' مشترک'
        : faNum(info.memberCount || 0) + ' عضو';
      const linkDisplay = (link) => {
        if (!link) return 'ندارد';
        try { return link.replace(/^https?:\/\/[^/]+\//, ''); } catch (e) { return link; }
      };

      /* badges */
      let badgesHtml = '';
      if (info.verified) badgesHtml += '<span class="tg-badge">' + I('check-circle') + ' تایید شده</span>';
      if (info.restricted) badgesHtml += '<span class="tg-badge tg-badge-danger">' + I('alert-triangle') + ' محدود</span>';
      if (info.scam) badgesHtml += '<span class="tg-badge tg-badge-danger">' + I('shield-alert') + 'clam</span>';
      if (info.fake) badgesHtml += '<span class="tg-badge tg-badge-danger">' + I('user-x') + ' جعلی</span>';

      /* topbar */
      let h = topbarHTML({
        close: true,
        title: isCh ? 'اطلاعات کانال' : 'اطلاعات گروه',
        actions: S().isStaff
          ? [{ act: 'edit', icon: 'edit-3', label: 'ویرایش' }]
          : [{ act: 'more', icon: 'more-vertical', label: 'بیشتر' }],
      });

      h += '<div class="tg-scroll">';

      /* hero */
      h += '<div class="tg-hero">';
      h += '<div class="tg-hero-av" data-act="hero-av" role="button" tabindex="0" aria-label="تصویر پروفایل">';
      h += info.avatar ? '<img src="' + escA(info.avatar) + '" alt="">' : escT((info.name || '?').slice(0, 1));
      if (S().isStaff) h += '<span class="tg-av-edit">' + I('edit-3') + '</span>';
      h += '</div>';
      h += '<h1 class="tg-hero-name">' + escT(info.name) + '</h1>';
      if (badgesHtml) h += '<div class="tg-hero-badges">' + badgesHtml + '</div>';
      h += '<div class="tg-hero-sub">' + escT(subtitle) + '</div>';
      h += '</div>';

      /* quick actions */
      h += '<div class="tg-quick">';
      if (isCh) h += '<button type="button" class="tg-quick-btn" data-act="share" aria-label="اشتراک‌گذاری">' + I('share') + '<span>اشتراک‌گذاری</span></button>';
      else h += '<button type="button" class="tg-quick-btn" data-act="add-members" aria-label="افزودن عضو">' + I('user-plus') + '<span>افزودن عضو</span></button>';
      h += '<button type="button" class="tg-quick-btn" data-act="search" aria-label="جستجو">' + I('search') + '<span>جستجو</span></button>';
      h += '<button type="button" class="tg-quick-btn" data-act="mute" aria-label="بی‌صدا">' + I('volume-x') + '<span>بی‌صدا</span></button>';
      h += '<button type="button" class="tg-quick-btn" data-act="more" aria-label="بیشتر">' + I('more-horizontal') + '<span>بیشتر</span></button>';
      h += '</div>';

      /* info section */
      let infoBody = '';
      infoBody += rowHTML({ icon: 'link', title: 'لینک', value: linkDisplay(info.inviteLink), act: 'copy-link' });
      infoBody += rowHTML({ icon: 'hash', title: 'آیدی', value: info.username ? '@' + info.username : 'ندارد', ltr: !!info.username, act: info.username ? 'copy-username' : null, static: !info.username });
      if (info.description) {
        infoBody += rowHTML({ icon: 'info', title: 'توضیحات', sub: info.description, act: 'toggle-desc', go: true });
      } else if (S().isStaff) {
        infoBody += rowHTML({ icon: 'info', title: 'توضیحات', sub: 'افزودن توضیح', act: 'edit-desc' });
      }
      h += sectionHTML({ body: infoBody });

      /* notifications */
      h += sectionHTML({
        body: rowHTML({ icon: 'bell', title: 'اعلان‌ها', sub: 'فعال', toggle: 'muted', on: true }),
        foot: 'اعلان‌های این گفتگو روشن است.',
      });

      /* tabs */
      const tabs = isCh
        ? ['media', 'files', 'links', 'music', 'voice', 'gif']
        : ['members', 'media', 'files', 'links', 'music', 'voice', 'gif'];
      const tabLabels = { members: 'اعضا', media: 'رسانه', files: 'فایل‌ها', links: 'لینک‌ها', music: 'موسیقی', voice: 'صدا', gif: 'GIF' };
      h += '<div class="tg-tabs" role="tablist">';
      tabs.forEach((t, i) => {
        h += '<button type="button" class="tg-tab' + (i === 0 ? ' active' : '') + '" data-tab="' + t + '" role="tab" aria-selected="' + (i === 0 ? 'true' : 'false') + '">' + tabLabels[t] + '</button>';
      });
      h += '</div>';
      h += '<div id="tg-tab-body">' + skeletonRows(4) + '</div>';

      /* danger zone */
      let dangerBody = '';
      if (S().isOwner) {
        dangerBody += rowHTML({ icon: 'trash-2', title: isCh ? 'حذف کانال' : 'حذف گروه', act: 'delete', danger: true });
      } else {
        dangerBody += rowHTML({ icon: 'log-out', title: isCh ? 'ترک کانال' : 'ترک گروه', act: 'leave', danger: true });
      }
      h += sectionHTML({ body: dangerBody });

      h += '</div>';
      panel.innerHTML = h;
      reloadIcons(panel);

      /* ── wiring ── */
      if (!panel.dataset.wired) {
        panel.addEventListener('click', async (e) => {
          const btn = e.target.closest('[data-act]');
          if (!btn) return;
          const act = btn.getAttribute('data-act');
          e.preventDefault(); e.stopPropagation();

          if (act === 'close') { doClose(); return; }
          if (act === 'edit') { await openEditPage(); return; }
          if (act === 'edit-desc') { await openEditPage(); return; }
          if (act === 'hero-av') { if (info && info.avatar && window.openViewer) { window.openViewer(info.avatar, 'image'); return; } if (S().isStaff) { await pickAvatar(); } return; }
          if (act === 'more') { await handleMore(); return; }
          if (act === 'share') { await handleShare(); return; }
          if (act === 'search') { toastMsg('جستجو'); return; }
          if (act === 'add-members') { await handleAddMembers(); return; }
          if (act === 'mute') { await handleMute(); return; }
          if (act === 'toggle-desc') { await handleToggleDesc(btn); return; }
          if (act === 'copy-link') { copyText(info.inviteLink || ''); return; }
          if (act === 'copy-username') { copyText('@' + (info.username || '')); return; }
          if (act === 'delete') { await handleDelete(); return; }
          if (act === 'leave') { await handleLeave(); return; }
          if (act === 'member') {
            const uname = btn.dataset.username;
            if (uname && typeof openProfile === 'function') { doClose(); openProfile(uname); return; }
          }
          if (act === 'media') {
            const src = btn.dataset.src;
            if (src && window.openViewer) window.openViewer(src, 'image');
            return;
          }
        });
        panel.dataset.wired = '1';
      }
      scrim.addEventListener('click', doClose);
      panel.querySelectorAll('[data-act="close"]').forEach((btn) => { btn.onclick = doClose; });

      /* ── tabs ── */
      const tabBody = panel.querySelector('#tg-tab-body');
      async function loadTab(kind) {
        tabBody.innerHTML = skeletonRows(5);
        try {
          if (kind === 'members') {
            const d = await svc().listMembers();
            S().members = d.members || [];
            let html = '';
            if (S().isStaff) html += rowHTML({ icon: 'user-plus', title: 'افزودن عضو', primary: true, act: 'add-members' });
            const sorted = (S().members || []).slice().sort((a, b) => {
              const rank = (m) => (m.role === 'owner' ? 0 : m.role === 'admin' ? 1 : 2);
              return rank(a) - rank(b) || String(a.displayName || a.username || '').localeCompare(String(b.displayName || b.username || ''), 'fa');
            });
            sorted.forEach((m) => {
              const isMe = (window.state && window.state.me && m.username === window.state.me.username);
              html += '<div class="tg-cell" data-act="member" data-username="' + escA(m.username) + '" role="button" tabindex="0">';
              html += '<div class="tg-cell-avatar">' + (m.avatar ? '<img src="' + escA(m.avatar) + '" alt="">' : escT((m.displayName || m.username || '?').slice(0, 2))) + '</div>';
              html += '<div class="tg-cell-info">';
              html += '<div class="tg-cell-name">' + escT(m.displayName || m.username) + (isMe ? ' (شما)' : '') + '</div>';
              html += '<div class="tg-cell-status">' + (m.role === 'owner' ? 'مالک' : m.role === 'admin' ? 'ادمین' : 'عضو') + (m.online ? ' · آنلاین' : '') + '</div>';
              html += '</div>';
              if (m.role === 'owner' || m.role === 'admin') html += '<span class="tg-cell-role">' + (m.role === 'owner' ? 'مالک' : 'ادمین') + '</span>';
              html += '</div>';
            });
            if (!sorted.length) html = emptyHTML('users', 'عضوی وجود ندارد');
            tabBody.innerHTML = html;
          } else {
            const d = await svc().listMedia(kind);
            const items = d.items || [];
            if (!items.length) {
              const label = { media: 'رسانه‌ای ارسال نشده است', files: 'فایلی ارسال نشده است', links: 'لینکی ارسال نشده است', music: 'موسیقی ارسال نشده است', voice: 'پیام صوتی ارسال نشده است', gif: 'GIF ارسال نشده است' }[kind] || 'موردی نیست';
              tabBody.innerHTML = emptyHTML(kind === 'links' ? 'link' : kind === 'music' ? 'music' : kind === 'voice' ? 'mic' : 'image', label);
            } else {
              let gridHtml = '<div class="tg-media-grid">';
              items.forEach((item) => {
                const isImg = item.kind === 'image' || item.kind === 'sticker' || (item.kind === 'gif' && /\.(gif|webp|png|jpe?g)$/i.test(item.src || ''));
                gridHtml += '<button type="button" class="tg-media-cell" data-act="media" data-src="' + escA(item.src || item.url || '') + '">';
                if (isImg) {
                  gridHtml += '<img src="' + escA(item.src || item.url) + '" loading="lazy" alt="">';
                } else {
                  gridHtml += '<span class="tg-media-ph">' + I(item.kind === 'video' ? 'film' : 'file') + '</span>';
                }
                gridHtml += '<span class="tg-media-kind">' + I(item.kind === 'video' ? 'film' : item.kind === 'audio' ? 'music' : item.kind === 'voice' ? 'mic' : item.kind === 'gif' ? 'image' : 'file') + '</span>';
                gridHtml += '</button>';
              });
              gridHtml += '</div>';
              tabBody.innerHTML = gridHtml;
            }
          }
        } catch (e) {
          tabBody.innerHTML = emptyHTML('alert-triangle', (e && e.message) || 'خطا در بارگذاری');
        }
      }

      panel.querySelectorAll('.tg-tab').forEach((t) => {
        t.onclick = () => {
          panel.querySelectorAll('.tg-tab').forEach((x) => { x.classList.remove('active'); x.setAttribute('aria-selected', 'false'); });
          t.classList.add('active');
          t.setAttribute('aria-selected', 'true');
          loadTab(t.dataset.tab);
        };
      });

      await loadTab(tabs[0]);
      reloadIcons(panel);

    } catch (e) {
      console.error('openGroupInfo error:', e.message, e.stack);
      panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty"><span>خطا: ' + (e && e.message ? e.message : 'نامشخص') + '</span><button type="button" class="tg-btn is-primary" data-act="retry">تلاش دوباره</button></div></div>';
      panel.querySelector('[data-act="retry"]').onclick = () => { doClose(); openGroupInfo(rid); };
    }
  }

  /* ───────────────────────── Edit Page (Telegram Web K style) ───────────────────────── */

  const PERM_DEFS = [
    ['sendMessages', 'ارسال پیام', 'message-square', 'blue'],
    ['sendPhotos', 'عکس', 'image', 'green'],
    ['sendVideos', 'ویدیو', 'film', 'purple'],
    ['sendStickers', 'استیکر و GIF', 'sticker', 'orange'],
    ['sendMusic', 'موسیقی', 'music', 'pink'],
    ['sendFiles', 'فایل', 'file', 'blue'],
    ['sendVoice', 'پیام صوتی', 'mic', 'green'],
    ['sendVideoMessages', 'پیام ویدیویی', 'video', 'purple'],
    ['sendPolls', 'نظرسنجی', 'bar-chart-2', 'orange'],
    ['embedLinks', 'پیش‌نمایش لینک', 'link', 'blue'],
    ['addMembers', 'افزودن عضو', 'user-plus', 'green'],
    ['pinMessages', 'پین کردن پیام', 'pin', 'red'],
    ['changeInfo', 'تغییر اطلاعات گروه', 'edit-3', 'purple'],
  ];

  function permOn(s, k) { return !(s && s.permissions && s.permissions[k] === false); }

  async function openEditPage() {
    if (!S().isStaff) { toastMsg('فقط مدیران می‌توانند اطلاعات را ویرایش کنند.'); return; }
    const info = S().info;
    const settings = S().settings || {};
    const isCh = S().isChannel;

    /* Create a full-screen edit page inside panel */
    let panel = document.querySelector('.tg-panel-new');
    let editScrollTop = 0;

    /* Save current state for editing */
    const draft = {
      name: info.name || '',
      description: info.description || '',
      username: info.username || '',
      visibility: info.visibility || 'private',
      historyVisible: settings.historyVisible !== false,
      protectedContent: settings.protectedContent === true,
      joinByRequest: settings.joinByRequest === true,
      signMessages: settings.signMessages === true,
      showAdminNames: settings.showAdminNames === true,
      silentSendDefault: settings.silentSendDefault === true,
      slowMode: settings.slowMode || 0,
    };

    let dirty = false;
    let usernameCheckTimer = null;
    let usernameStatus = 'checking'; // 'checking', 'available', 'taken', 'invalid'

    function paintSave() {
      const btn = document.querySelector('#edit-save-btn');
      if (btn) btn.disabled = !dirty || usernameStatus === 'checking' || usernameStatus === 'taken';
    }

    function setDirty() { dirty = true; paintSave(); }

    /* Build the complete edit HTML */
    function buildEditHTML() {
      const isPublic = draft.visibility === 'public';
      let h = '';

      /* Topbar */
      h += '<header class="tg-topbar">';
      h += '<button type="button" class="tg-iconbtn" data-act="edit-close" aria-label="بستن">' + I('x') + '</button>';
      h += '<div class="tg-topbar-title">ویرایش ' + (isCh ? 'کانال' : 'گروه') + '</div>';
      h += '<button type="button" id="edit-save-btn" class="tg-iconbtn is-accent" data-act="edit-save" aria-label="ذخیره" disabled>' + I('check') + '</button>';
      h += '</header>';

      h += '<div class="tg-scroll" id="edit-scroll">';

      /* Avatar section */
      h += '<div class="tg-edit-section">';
      h += '<div class="tg-edit-avatar-wrap">';
      h += '<div class="tg-edit-avatar" data-act="edit-pick-avatar" role="button" tabindex="0" aria-label="تغییر تصویر">';
      h += info.avatar ? '<img src="' + escA(info.avatar) + '" alt="">' : escT((info.name || '?').slice(0, 1));
      h += '<span class="tg-edit-avatar-camera">' + I('camera') + '</span>';
      h += '</div>';
      h += '</div>';
      h += '</div>';

      /* Name field */
      h += '<div class="tg-edit-field">';
      h += '<div class="tg-edit-field-label">نام</div>';
      h += '<input type="text" class="tg-edit-input" id="edit-name" value="' + escA(draft.name) + '" placeholder="نام ' + (isCh ? 'کانال' : 'گروه') + '" maxlength="128" aria-label="نام">';
      h += '<div class="tg-edit-field-meta"><span>حداکثر ۱۲۸ کاراکتر</span><span id="edit-name-count">' + faNum(draft.name.length) + '/۱۲۸</span></div>';
      h += '</div>';

      /* Description field */
      h += '<div class="tg-edit-field">';
      h += '<div class="tg-edit-field-label">توضیحات</div>';
      h += '<textarea class="tg-edit-textarea" id="edit-description" placeholder="توضیح کوتاه درباره این ' + (isCh ? 'کانال' : 'گروه') + '" aria-label="توضیحات">' + escT(draft.description) + '</textarea>';
      h += '<div class="tg-edit-field-meta"><span>حداکثر ۲۵۵ کاراکتر</span><span id="edit-desc-count">' + faNum(draft.description.length) + '/۲۵۵</span></div>';
      h += '</div>';

      /* Username field (only for public or if can be made public) */
      if (isPublic || settings.username !== undefined) {
        h += '<div class="tg-edit-field">';
        h += '<div class="tg-edit-field-label">آیدی</div>';
        h += '<input type="text" class="tg-edit-input" id="edit-username" value="' + escA(draft.username) + '" placeholder="آیدی ' + (isCh ? 'کانال' : 'گروه') + '" maxlength="32" aria-label="آیدی">';
        h += '<div class="tg-edit-field-meta"><span id="edit-username-status">' + (usernameStatus === 'checking' ? 'بررسی می‌شود…' : usernameStatus === 'available' ? 'مجاز' : usernameStatus === 'taken' ? 'اشغاست' : 'نامعتبر') + '</span><span id="edit-username-dot"></span></div>';
        h += '</div>';
      }

      /* Visibility */
      h += '<section class="tg-edit-section">';
      h += '<div class="tg-edit-section-head">نوع ' + (isCh ? 'کانال' : 'گروه') + '</div>';
      h += '<div class="tg-edit-row" data-act="edit-visibility" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">عمومی</div>';
      h += '<div class="tg-edit-row-sub">' + (isPublic ? 'هر کسی می‌تواند پیدا شود' : 'فقط با لینک دعوت') + '</div>';
      h += '<div class="tg-edit-row-trailing">' + (isPublic ? 'عمومی' : 'خصوصی') + '</div>';
      h += '<span class="tg-edit-chevron">' + I('chevron-right') + '</span>';
      h += '</div>';
      h += '</section>';

      /* Behavior section */
      h += '<section class="tg-edit-section">';
      h += '<div class="tg-edit-section-head">تنظیمات</div>';

      /* History visible (groups only) */
      if (!isCh) {
        h += '<div class="tg-edit-row-toggle" data-act="edit-history-visible" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">سابقه چت برای اعضای جدید</div>';
        h += '<div class="tg-edit-row-sub">' + (draft.historyVisible ? 'قابل مشاهده' : 'پنهان') + '</div>';
        h += '<div class="tg-edit-toggle ' + (draft.historyVisible ? 'on' : '') + '"></div>';
        h += '</div>';
      }

      /* Protected content */
      h += '<div class="tg-edit-row-toggle" data-act="edit-protected-content" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">محتوای محافظت‌شده</div>';
      h += '<div class="tg-edit-row-sub">ممنوعیت کپی، فوروارد و ذخیره</div>';
      h += '<div class="tg-edit-toggle ' + (draft.protectedContent ? 'on' : '') + '"></div>';
      h += '</div>';

      /* Join approval */
      h += '<div class="tg-edit-row-toggle" data-act="edit-join-request" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">تأیید عضویت</div>';
      h += '<div class="tg-edit-row-sub">ورود با تأیید مدیر</div>';
      h += '<div class="tg-edit-toggle ' + (draft.joinByRequest ? 'on' : '') + '"></div>';
      h += '</div>';

      /* Slow mode (groups only) */
      if (!isCh) {
        h += '<div class="tg-edit-row" data-act="edit-slow-mode" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">حالت آهسته</div>';
        h += '<div class="tg-edit-row-trailing">' + slowLabel(draft.slowMode) + '</div>';
        h += '<span class="tg-edit-chevron">' + I('chevron-right') + '</span>';
        h += '</div>';
      }

      h += '</section>';

      /* Channel-specific settings */
      if (isCh) {
        h += '<section class="tg-edit-section">';
        h += '<div class="tg-edit-section-head">تنظیمات کانال</div>';

        h += '<div class="tg-edit-row-toggle" data-act="edit-sign-messages" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">امضای پیام‌ها</div>';
        h += '<div class="tg-edit-row-sub">نام ادمین در پیام‌ها نمایش داده شود</div>';
        h += '<div class="tg-edit-toggle ' + (draft.signMessages ? 'on' : '') + '"></div>';
        h += '</div>';

        h += '<div class="tg-edit-row-toggle" data-act="edit-show-admin-names" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">نمایش نام ادمین‌ها</div>';
        h += '<div class="tg-edit-row-sub">نام‌های ادمین‌ها در لیست اعضا نمایش داده شود</div>';
        h += '<div class="tg-edit-toggle ' + (draft.showAdminNames ? 'on' : '') + '"></div>';
        h += '</div>';

        h += '<div class="tg-edit-row" data-act="edit-discussion" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">گروه گفتگو</div>';
        h += '<div class="tg-edit-row-trailing">' + discussionLabel() + '</div>';
        h += '<span class="tg-edit-chevron">' + I('chevron-right') + '</span>';
        h += '</div>';

        h += '<div class="tg-edit-row-toggle" data-act="edit-silent-send" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">ارسال بی‌صدا به‌صورت پیش‌فرض</div>';
        h += '<div class="tg-edit-row-sub">پیام‌ها بدون صدای اعلان ارسال شوند</div>';
        h += '<div class="tg-edit-toggle ' + (draft.silentSendDefault ? 'on' : '') + '"></div>';
        h += '</div>';

        h += '</section>';
      }

      /* Permissions */
      h += '<section class="tg-edit-section">';
      h += '<div class="tg-edit-section-head">مجوزها</div>';
      h += '<div class="tg-edit-row" data-act="edit-permissions" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">مجوزهای اعضا</div>';
      h += '<div class="tg-edit-row-trailing">' + permSummary(settings) + '</div>';
      h += '<span class="tg-edit-chevron">' + I('chevron-right') + '</span>';
      h += '</div>';
      h += '</section>';

      /* Admins */
      h += '<section class="tg-edit-section">';
      h += '<div class="tg-edit-section-head">مدیریت</div>';
      h += '<div class="tg-edit-row" data-act="edit-admins" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">ادمین‌ها</div>';
      h += '<div class="tg-edit-row-trailing">' + faNum(info.staffCount || 0) + '</div>';
      h += '<span class="tg-edit-chevron">' + I('chevron-right') + '</span>';
      h += '</div>';
      h += '</section>';

      /* Danger zone */
      h += '<section class="tg-edit-section">';
      h += '<div class="tg-edit-section-head">منطقه خطرناک</div>';
      h += '<div class="tg-edit-row tg-edit-row-danger" data-act="edit-delete" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">' + (isCh ? 'حذف کانال' : 'حذف گروه') + '</div>';
      h += '<div class="tg-edit-row-trailing">' + I('trash-2') + '</div>';
      h += '</div>';
      h += '<div class="tg-edit-row tg-edit-row-danger" data-act="edit-leave" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">' + (isCh ? 'ترک کانال' : 'ترک گروه') + '</div>';
      h += '<div class="tg-edit-row-trailing">' + I('log-out') + '</div>';
      h += '</div>';
      h += '</section>';

      h += '</div>'; // edit-scroll
      return h;
    }

    function permSummary(s) {
      const on = PERM_DEFS.filter(([k]) => permOn(s, k)).length;
      return faNum(on) + '/' + faNum(PERM_DEFS.length);
    }
    function slowLabel(v) {
      if (!v) return 'خاموش';
      if (v < 60) return faNum(v) + ' ثانیه';
      if (v < 3600) return faNum(Math.round(v / 60)) + ' دقیقه';
      return faNum(Math.round(v / 3600)) + ' ساعت';
    }
    function discussionLabel() {
      if (!settings.discussionGroupId) return 'متصل نیست';
      const g = (window.state && window.state.groups || []).find((x) => x.id === settings.discussionGroupId);
      return g ? g.name : 'متصل';
    }

    panel.innerHTML = buildEditHTML();
    reloadIcons(panel);

    const nameInput = document.getElementById('edit-name');
    const descInput = document.getElementById('edit-description');
    const usernameInput = document.getElementById('edit-username');
    const saveBtn = document.getElementById('edit-save-btn');
    const scrollEl = document.getElementById('edit-scroll');

    function updateCounts() {
      const nameCount = document.getElementById('edit-name-count');
      if (nameCount) nameCount.textContent = faNum(nameInput ? nameInput.value.length : 0) + '/۱۲۸';
      const descCount = document.getElementById('edit-desc-count');
      if (descCount) descCount.textContent = faNum(descInput ? descInput.value.length : 0) + '/۲۵۵';
    }

    if (nameInput) {
      nameInput.addEventListener('input', () => { draft.name = nameInput.value; setDirty(); updateCounts(); });
    }
    if (descInput) {
      descInput.addEventListener('input', () => { draft.description = descInput.value; setDirty(); updateCounts(); });
    }
    if (usernameInput) {
      usernameInput.addEventListener('input', () => {
        draft.username = usernameInput.value.trim();
        setDirty();
        updateCounts();
        checkUsername();
      });
    }

    async function checkUsername() {
      if (!usernameInput) return;
      const u = draft.username;
      if (!u || u.length < 5 || /[^a-z0-9_]/.test(u)) {
        usernameStatus = 'invalid';
        updateUsernameUI();
        paintSave();
        return;
      }
      usernameStatus = 'checking';
      updateUsernameUI();
      paintSave();
      if (usernameCheckTimer) clearTimeout(usernameCheckTimer);
      usernameCheckTimer = setTimeout(async () => {
        try {
          const r = await fetch('/api/groups/username-available?u=' + encodeURIComponent(u), { headers: { 'Authorization': 'Bearer ' + (window.state && window.state.token || '') } });
          const d = await r.json();
          usernameStatus = d.available ? 'available' : 'taken';
        } catch (e) { usernameStatus = 'invalid'; }
        updateUsernameUI();
        paintSave();
      }, 800);
    }

    function updateUsernameUI() {
      const statusEl = document.getElementById('edit-username-status');
      const dotEl = document.getElementById('edit-username-dot');
      if (!statusEl) return;
      if (usernameStatus === 'checking') { statusEl.textContent = 'بررسی می‌شود…'; dotEl.className = 'tg-edit-username-dot checking'; }
      else if (usernameStatus === 'available') { statusEl.textContent = 'مجاز'; dotEl.className = 'tg-edit-username-dot available'; }
      else if (usernameStatus === 'taken') { statusEl.textContent = 'اشغال شده'; dotEl.className = 'tg-edit-username-dot taken'; }
      else { statusEl.textContent = 'نامعتبر'; dotEl.className = 'tg-edit-username-dot invalid'; }
    }

    /* Delegated click handler */
    panel.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      e.preventDefault(); e.stopPropagation();

      if (act === 'edit-close') { doClose(); openGroupInfo(S().rid); return; }
      if (act === 'edit-save') { await saveEdit(); return; }
      if (act === 'edit-pick-avatar') { await pickAvatar(); return; }

      /* Toggles */
      if (act === 'edit-history-visible') { draft.historyVisible = !draft.historyVisible; setDirty(); renderToggle(btn, draft.historyVisible); return; }
      if (act === 'edit-protected-content') { draft.protectedContent = !draft.protectedContent; setDirty(); renderToggle(btn, draft.protectedContent); return; }
      if (act === 'edit-join-request') { draft.joinByRequest = !draft.joinByRequest; setDirty(); renderToggle(btn, draft.joinByRequest); return; }
      if (act === 'edit-sign-messages') { draft.signMessages = !draft.signMessages; setDirty(); renderToggle(btn, draft.signMessages); return; }
      if (act === 'edit-show-admin-names') { draft.showAdminNames = !draft.showAdminNames; setDirty(); renderToggle(btn, draft.showAdminNames); return; }
      if (act === 'edit-silent-send') { draft.silentSendDefault = !draft.silentSendDefault; setDirty(); renderToggle(btn, draft.silentSendDefault); return; }

      /* Navigations */
      if (act === 'edit-visibility') { await openVisibilitySheet(); return; }
      if (act === 'edit-slow-mode') { await openSlowSheet(); return; }
      if (act === 'edit-permissions') { await openPermissionsSheet(); return; }
      if (act === 'edit-admins') { await openAdminsPage(); return; }
      if (act === 'edit-delete') { await handleDelete(); return; }
      if (act === 'edit-leave') { await handleLeave(); return; }
      if (act === 'edit-discussion') { toastMsg('گروه گفتگو'); return; }
    });

    function renderToggle(btn, on) {
      const toggle = btn.querySelector('.tg-edit-toggle');
      if (toggle) toggle.classList.toggle('on', on);
    }

    function updateCounts() {
      const nameCount = document.getElementById('edit-name-count');
      if (nameCount && nameInput) nameCount.textContent = faNum(nameInput.value.length) + '/۱۲۸';
      const descCount = document.getElementById('edit-desc-count');
      if (descCount && descInput) descCount.textContent = faNum(descInput.value.length) + '/۲۵۵';
    }

    async function saveEdit() {
      const groupBody = {};
      if (draft.name !== info.name) groupBody.name = draft.name.trim() || info.name;
      if (draft.description !== (info.description || '')) groupBody.description = draft.description.trim();
      if (usernameInput && draft.username !== info.username) groupBody.username = draft.username || null;
      groupBody.visibility = draft.visibility;

      const settingsPatch = {};
      if (!isCh) settingsPatch.historyVisible = draft.historyVisible;
      settingsPatch.protectedContent = draft.protectedContent;
      settingsPatch.joinByRequest = draft.joinByRequest;
      if (isCh) {
        settingsPatch.signMessages = draft.signMessages;
        settingsPatch.showAdminNames = draft.showAdminNames;
        settingsPatch.silentSendDefault = draft.silentSendDefault;
      }
      if (!isCh) settingsPatch.slowMode = draft.slowMode;

      if (!Object.keys(groupBody).length && !Object.keys(settingsPatch).length) {
        doClose(); openGroupInfo(S().rid); return;
      }

      try {
        if (Object.keys(groupBody).length) {
          const d = await svc().updateInfo(groupBody);
          if (d.group) {
            info.name = d.group.name;
            info.description = d.group.description || '';
            info.username = d.group.username;
            info.visibility = d.group.visibility;
          }
        }
        if (Object.keys(settingsPatch).length) {
          const d = await svc().updateSettings(settingsPatch);
          if (d.settings) S().settings = d.settings;
          else { Object.assign(S().settings || {}, settingsPatch); }
        }
        dirty = false;
        paintSave();
        syncGroupToState();
        toastMsg('ذخیره شد');
        doClose();
        openGroupInfo(S().rid);
      } catch (e) { toastMsg(e.message || 'خطا در ذخیره'); }
    }

    
    function _propagateGroupAvatar(gid, avatar) {
      try {
        const st = window.state;
        if (st && st.groups) { const g = st.groups.find(function(x){ return x && String(x.id)===String(gid); }); if (g) g.avatar = avatar || null; }
        if (typeof window.buildChatList === 'function') window.buildChatList();
        else if (typeof window.scheduleChatListRefresh === 'function') window.scheduleChatListRefresh(20);
        const rid = 'group:' + gid;
        if (st && st.room === rid) {
          const cav = document.getElementById('conv-av');
          const g2 = st.groups && st.groups.find(function(x){ return x && String(x.id)===String(gid); });
          if (cav && g2 && typeof window.avatarEl === 'function') {
            const av = window.avatarEl(g2.avatar ? { avatar: g2.avatar, displayName: g2.name } : { displayName: g2.name }, 'sm');
            av.id = 'conv-av';
            cav.replaceWith(av);
            const n = document.getElementById('conv-name');
            if (n) n.onclick = av.onclick = function(){ if (st.room) window.openRoomInfo && window.openRoomInfo(st.room); };
          } else if (cav) {
            const img = cav.querySelector('img');
            if (avatar) { if (img) img.src = avatar; else cav.innerHTML = '<img src="'+String(avatar).replace(/"/g,'&quot;')+'" alt="">'; }
            else if (img) img.remove();
          }
        }
      } catch(e){}
    }

    async function pickAvatar() {
      const v = await actionSheet({
        title: 'تصویر ' + (isCh ? 'کانال' : 'گروه'),
        items: [{ label: 'انتخاب عکس', icon: 'image', value: 'pick' }, { label: 'حذف عکس', icon: 'trash-2', value: 'clear', danger: true }],
      });
      if (!v) return;
      if (v === 'clear') {
        try { await svc().updateInfo({ avatar: '' }); info.avatar = null; panel.innerHTML = buildEditHTML(); reloadIcons(panel); _propagateGroupAvatar(S().gid || info.id, null); toastMsg('حذف شد'); } catch (e) { toastMsg(e.message); }
        return;
      }
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
      document.body.appendChild(inp);
      inp.onchange = async () => {
        const f = inp.files && inp.files[0];
        inp.remove();
        if (!f) return;
        try {
          const r = await svc().uploadAvatar(f);
          if (r && r.ok) { info.avatar = r.avatar; panel.innerHTML = buildEditHTML(); reloadIcons(panel); _propagateGroupAvatar(S().gid || info.id, r.avatar); toastMsg('تصویر به‌روز شد'); }
          else toastMsg((r && r.error) || 'بارگذاری نشد');
        } catch (e) { toastMsg(e.message); }
      };
      inp.click();
    }

    async function openVisibilitySheet() {
      const items = [
        { label: 'عمومی', value: 'public', icon: 'globe', checked: draft.visibility === 'public' },
        { label: 'خصوصی', value: 'private', icon: 'lock', checked: draft.visibility === 'private' },
      ];
      const v = await actionSheet({ title: 'نوع ' + (isCh ? 'کانال' : 'گروه'), items });
      if (v == null) return;
      draft.visibility = v;
      setDirty();
      panel.innerHTML = buildEditHTML();
      reloadIcons(panel);
    }

    async function openSlowSheet() {
      const opts = [[0, 'خاموش'], [10, '۱۰ ثانیه'], [30, '۳۰ ثانیه'], [60, '۱ دقیقه'], [300, '۵ دقیقه'], [900, '۱۵ دقیقه'], [3600, '۱ ساعت']];
      const v = await actionSheet({
        title: 'حالت آهسته',
        items: opts.map(([val, lab]) => ({ label: lab, value: val, checked: draft.slowMode === val })),
      });
      if (v == null) return;
      draft.slowMode = v;
      setDirty();
      panel.innerHTML = buildEditHTML();
      reloadIcons(panel);
    }

    async function openPermissionsSheet() {
      const items = PERM_DEFS.map(([key, label, icon, color]) => ({
        label: label, value: key, icon: icon, checked: permOn(settings, key),
      }));
      const v = await actionSheet({ title: 'مجوزهای اعضا', items });
      if (v == null) return;
      // Toggle the permission
      const newPerms = { ...settings.permissions };
      newPerms[v] = !permOn(settings, v);
      try {
        await svc().updateSettings({ permissions: newPerms });
        settings.permissions = newPerms;
        toastMsg('ذخیره شد');
      } catch (e) { toastMsg(e.message); }
    }

    async function openAdminsPage() {
      toastMsg('مدیریت ادمین‌ها');
    }

    /* Initialize */
    updateCounts();
    if (usernameInput) checkUsername();
  }

  /* ───────────────────────── action handlers ───────────────────────── */

  async function handleMore() {
    const items = [];
    items.push({ label: 'اشتراک‌گذاری لینک', icon: 'share', value: 'share' });
    if (S().isStaff) {
      items.push({ label: 'ویرایش نام', icon: 'edit-3', value: 'edit' });
      items.push({ label: 'ویرایش توضیحات', icon: 'edit-3', value: 'edit-desc' });
      items.push({ label: 'تغییر آواتار', icon: 'image', value: 'edit-avatar' });
    }
    if (S().isOwner) items.push({ label: S().isChannel ? 'حذف کانال' : 'حذف گروه', icon: 'trash-2', value: 'delete', danger: true });
    else items.push({ label: S().isChannel ? 'ترک کانال' : 'ترک گروه', icon: 'log-out', value: 'leave', danger: true });
    const v = await actionSheet({ title: 'بیشتر', items });
    if (!v) return;
    if (v === 'share') { await handleShare(); }
    else if (v === 'edit') { await openEditPage(); }
    else if (v === 'edit-desc') { await openEditPage(); }
    else if (v === 'edit-avatar') { await pickAvatar(); }
    else if (v === 'delete') { await handleDelete(); }
    else if (v === 'leave') { await handleLeave(); }
  }

  async function handleShare() {
    const link = S().info && S().info.inviteLink;
    if (!link) { toastMsg('لینکی موجود نیست'); return; }
    try { if (navigator.share) { await navigator.share({ title: S().info.name, url: link }); return; } } catch (e) {}
    copyText(link);
  }

  async function handleAddMembers() { toastMsg('افزودن عضو'); }

  async function handleMute() {
    const items = [
      { label: 'برای ۱ ساعت', value: 3600e3 },
      { label: 'برای ۸ ساعت', value: 8 * 3600e3 },
      { label: 'برای ۲ روز', value: 2 * 86400e3 },
      { label: 'همیشه', value: 0 },
    ];
    const v = await actionSheet({ title: 'بی‌صدا کردن', items });
    if (v == null) return;
    try { localStorage.setItem('vx_mute_until_' + S().rid, String(Date.now() + v)); } catch (e) {}
    toastMsg('بی‌صدا شد');
    doClose();
    openGroupInfo(S().rid);
  }

  async function handleDelete() {
    const isCh = S().isChannel;
    const ok = await confirmDialog({ title: isCh ? 'حذف کانال؟' : 'حذف گروه؟', text: 'این عمل قابل بازگشت نیست.', ok: 'حذف', cancel: 'انصراف', danger: true });
    if (!ok) return;
    try {
      await svc().destroy();
      toastMsg('حذف شد');
      doClose();
      if (typeof switchNav === 'function') switchNav('chats');
    } catch (e) { toastMsg(e.message); }
  }

  async function handleLeave() {
    const isCh = S().isChannel;
    const ok = await confirmDialog({ title: isCh ? 'ترک کانال؟' : 'ترک گروه؟', text: 'دیگر پیامی از این ' + (isCh ? 'کانال' : 'گروه') + ' دریافت نخواهید کرد.', ok: 'ترک', cancel: 'انصراف', danger: true });
    if (!ok) return;
    try {
      await svc().leave();
      toastMsg(isCh ? 'کانال را ترک کردید' : 'گروه را ترک کردید');
      doClose();
      if (typeof switchNav === 'function') switchNav('chats');
    } catch (e) { toastMsg(e.message); }
  }

  async function handleToggleDesc(btn) {
    const sub = btn.querySelector('.tg-row-sub');
    if (!sub) return;
    const open = sub.style.whiteSpace === 'normal';
    sub.style.whiteSpace = open ? 'nowrap' : 'normal';
    sub.style.overflow = open ? 'hidden' : 'visible';
    btn.classList.toggle('is-open', !open);
  }

  /* ── export ── */
  window.VXGroupInfoNew = { open: async function (rid) { try { await openGroupInfo(rid); } catch (e) { console.error('VXGroupInfoNew.open error:', e.message); } } };

  /* ── wire into existing openInfo ── */
  if (window.VXGroupSettings && window.VXGroupSettings.openInfo) {
    const origOpen = window.VXGroupSettings.openInfo;
    window.VXGroupSettings.openInfo = function (rid) {
      if (rid && rid.startsWith('group:')) { openGroupInfo(rid); return; }
      return origOpen(rid);
    };
  }
})();
