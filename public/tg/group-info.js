/* public/tg/group-info.js â€” Telegram-fidelity group / channel info panel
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

  /* â”€â”€ current panel state â”€â”€ */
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

  /* â”€â”€ main entry â”€â”€ */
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
      panel.setAttribute('aria-label', 'Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ú¯Ø±ÙˆÙ‡');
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

    panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty"><span>Ø¯Ø± Ø­Ø§Ù„ Ø¨Ø§Ø±Ú¯Ø°Ø§Ø±ÛŒâ€¦</span></div></div>';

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
        ? faNum(info.memberCount || 0) + ' Ù…Ø´ØªØ±Ú©'
        : faNum(info.memberCount || 0) + ' Ø¹Ø¶Ùˆ';
      const linkDisplay = (link) => {
        if (!link) return 'Ù†Ø¯Ø§Ø±Ø¯';
        try { return link.replace(/^https?:\/\/[^/]+\//, ''); } catch (e) { return link; }
      };

      /* badges */
      let badgesHtml = '';
      if (info.verified) badgesHtml += '<span class="tg-badge">' + I('check-circle') + ' ØªØ§ÛŒÛŒØ¯ Ø´Ø¯Ù‡</span>';
      if (info.restricted) badgesHtml += '<span class="tg-badge tg-badge-danger">' + I('alert-triangle') + ' Ù…Ø­Ø¯ÙˆØ¯</span>';
      if (info.scam) badgesHtml += '<span class="tg-badge tg-badge-danger">' + I('shield-alert') + 'clam</span>';
      if (info.fake) badgesHtml += '<span class="tg-badge tg-badge-danger">' + I('user-x') + ' Ø¬Ø¹Ù„ÛŒ</span>';

      /* topbar */
      let h = topbarHTML({
        close: true,
        title: isCh ? 'Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ú©Ø§Ù†Ø§Ù„' : 'Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ú¯Ø±ÙˆÙ‡',
        actions: S().isStaff
          ? [{ act: 'edit', icon: 'edit-3', label: 'ÙˆÛŒØ±Ø§ÛŒØ´' }]
          : [{ act: 'more', icon: 'more-vertical', label: 'Ø¨ÛŒØ´ØªØ±' }],
      });

      h += '<div class="tg-scroll">';

      /* hero */
      h += '<div class="tg-hero">';
      h += '<div class="tg-hero-av" data-act="hero-av" role="button" tabindex="0" aria-label="ØªØµÙˆÛŒØ± Ù¾Ø±ÙˆÙØ§ÛŒÙ„">';
      h += info.avatar ? '<img src="' + escA(info.avatar) + '" alt="">' : escT((info.name || '?').slice(0, 1));
      if (S().isStaff) h += '<span class="tg-av-edit">' + I('edit-3') + '</span>';
      h += '</div>';
      h += '<h1 class="tg-hero-name">' + escT(info.name) + '</h1>';
      if (badgesHtml) h += '<div class="tg-hero-badges">' + badgesHtml + '</div>';
      h += '<div class="tg-hero-sub">' + escT(subtitle) + '</div>';
      h += '</div>';

      /* quick actions */
      h += '<div class="tg-quick">';
      if (isCh) h += '<button type="button" class="tg-quick-btn" data-act="share" aria-label="Ø§Ø´ØªØ±Ø§Ú©â€ŒÚ¯Ø°Ø§Ø±ÛŒ">' + I('share') + '<span>Ø§Ø´ØªØ±Ø§Ú©â€ŒÚ¯Ø°Ø§Ø±ÛŒ</span></button>';
      else h += '<button type="button" class="tg-quick-btn" data-act="add-members" aria-label="Ø§ÙØ²ÙˆØ¯Ù† Ø¹Ø¶Ùˆ">' + I('user-plus') + '<span>Ø§ÙØ²ÙˆØ¯Ù† Ø¹Ø¶Ùˆ</span></button>';
      h += '<button type="button" class="tg-quick-btn" data-act="search" aria-label="Ø¬Ø³ØªØ¬Ùˆ">' + I('search') + '<span>Ø¬Ø³ØªØ¬Ùˆ</span></button>';
      h += '<button type="button" class="tg-quick-btn" data-act="mute" aria-label="Ø¨ÛŒâ€ŒØµØ¯Ø§">' + I('volume-x') + '<span>Ø¨ÛŒâ€ŒØµØ¯Ø§</span></button>';
      h += '<button type="button" class="tg-quick-btn" data-act="more" aria-label="Ø¨ÛŒØ´ØªØ±">' + I('more-horizontal') + '<span>Ø¨ÛŒØ´ØªØ±</span></button>';
      h += '</div>';

      /* info section */
      let infoBody = '';
      infoBody += rowHTML({ icon: 'link', title: 'Ù„ÛŒÙ†Ú©', value: linkDisplay(info.inviteLink), act: 'copy-link' });
      infoBody += rowHTML({ icon: 'hash', title: 'Ø¢ÛŒØ¯ÛŒ', value: info.username ? '@' + info.username : 'Ù†Ø¯Ø§Ø±Ø¯', ltr: !!info.username, act: info.username ? 'copy-username' : null, static: !info.username });
      if (info.description) {
        infoBody += rowHTML({ icon: 'info', title: 'ØªÙˆØ¶ÛŒØ­Ø§Øª', sub: info.description, act: 'toggle-desc', go: true });
      } else if (S().isStaff) {
        infoBody += rowHTML({ icon: 'info', title: 'ØªÙˆØ¶ÛŒØ­Ø§Øª', sub: 'Ø§ÙØ²ÙˆØ¯Ù† ØªÙˆØ¶ÛŒØ­', act: 'edit-desc' });
      }
      h += sectionHTML({ body: infoBody });

      /* notifications */
      h += sectionHTML({
        body: rowHTML({ icon: 'bell', title: 'Ø§Ø¹Ù„Ø§Ù†â€ŒÙ‡Ø§', sub: 'ÙØ¹Ø§Ù„', toggle: 'muted', on: true }),
        foot: 'Ø§Ø¹Ù„Ø§Ù†â€ŒÙ‡Ø§ÛŒ Ø§ÛŒÙ† Ú¯ÙØªÚ¯Ùˆ Ø±ÙˆØ´Ù† Ø§Ø³Øª.',
      });

      /* tabs */
      const tabs = isCh
        ? ['media', 'files', 'links', 'music', 'voice', 'gif']
        : ['members', 'media', 'files', 'links', 'music', 'voice', 'gif'];
      const tabLabels = { members: 'Ø§Ø¹Ø¶Ø§', media: 'Ø±Ø³Ø§Ù†Ù‡', files: 'ÙØ§ÛŒÙ„â€ŒÙ‡Ø§', links: 'Ù„ÛŒÙ†Ú©â€ŒÙ‡Ø§', music: 'Ù…ÙˆØ³ÛŒÙ‚ÛŒ', voice: 'ØµØ¯Ø§', gif: 'GIF' };
      h += '<div class="tg-tabs" role="tablist">';
      tabs.forEach((t, i) => {
        h += '<button type="button" class="tg-tab' + (i === 0 ? ' active' : '') + '" data-tab="' + t + '" role="tab" aria-selected="' + (i === 0 ? 'true' : 'false') + '">' + tabLabels[t] + '</button>';
      });
      h += '</div>';
      h += '<div id="tg-tab-body">' + skeletonRows(4) + '</div>';

      /* danger zone */
      let dangerBody = '';
      if (S().isOwner) {
        dangerBody += rowHTML({ icon: 'trash-2', title: isCh ? 'Ø­Ø°Ù Ú©Ø§Ù†Ø§Ù„' : 'Ø­Ø°Ù Ú¯Ø±ÙˆÙ‡', act: 'delete', danger: true });
      } else {
        dangerBody += rowHTML({ icon: 'log-out', title: isCh ? 'ØªØ±Ú© Ú©Ø§Ù†Ø§Ù„' : 'ØªØ±Ú© Ú¯Ø±ÙˆÙ‡', act: 'leave', danger: true });
      }
      h += sectionHTML({ body: dangerBody });

      h += '</div>';
      panel.innerHTML = h;
      reloadIcons(panel);

      /* â”€â”€ wiring â”€â”€ */
      if (!panel.dataset.wired) {
        panel.addEventListener('click', async (e) => {
          const btn = e.target.closest('[data-act]');
          if (!btn) return;
          const act = btn.getAttribute('data-act');
          e.preventDefault(); e.stopPropagation();

          if (act === 'close') { doClose(); return; }
          if (act === 'edit') { await openEditPage(); return; }
          if (act === 'edit-desc') { await openEditPage(); return; }
          if (act === 'hero-av') { if (info && info.avatar && window.openViewer) { window.openViewer(info.avatar, 'image', info.avatar, { profile: true }); return; } if (S().isStaff) { await pickAvatar(); } return; }
          if (act === 'more') { await handleMore(); return; }
          if (act === 'share') { await handleShare(); return; }
          if (act === 'search') { toastMsg('Ø¬Ø³ØªØ¬Ùˆ'); return; }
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

      /* â”€â”€ tabs â”€â”€ */
      const tabBody = panel.querySelector('#tg-tab-body');
      async function loadTab(kind) {
        tabBody.innerHTML = skeletonRows(5);
        try {
          if (kind === 'members') {
            const d = await svc().listMembers();
            S().members = d.members || [];
            let html = '';
            if (S().isStaff) html += rowHTML({ icon: 'user-plus', title: 'Ø§ÙØ²ÙˆØ¯Ù† Ø¹Ø¶Ùˆ', primary: true, act: 'add-members' });
            const sorted = (S().members || []).slice().sort((a, b) => {
              const rank = (m) => (m.role === 'owner' ? 0 : m.role === 'admin' ? 1 : 2);
              return rank(a) - rank(b) || String(a.displayName || a.username || '').localeCompare(String(b.displayName || b.username || ''), 'fa');
            });
            sorted.forEach((m) => {
              const isMe = (window.state && window.state.me && m.username === window.state.me.username);
              html += '<div class="tg-cell" data-act="member" data-username="' + escA(m.username) + '" role="button" tabindex="0">';
              html += '<div class="tg-cell-avatar">' + (m.avatar ? '<img src="' + escA(m.avatar) + '" alt="">' : escT((m.displayName || m.username || '?').slice(0, 2))) + '</div>';
              html += '<div class="tg-cell-info">';
              html += '<div class="tg-cell-name">' + escT(m.displayName || m.username) + (isMe ? ' (Ø´Ù…Ø§)' : '') + '</div>';
              html += '<div class="tg-cell-status">' + (m.role === 'owner' ? 'Ù…Ø§Ù„Ú©' : m.role === 'admin' ? 'Ø§Ø¯Ù…ÛŒÙ†' : 'Ø¹Ø¶Ùˆ') + (m.online ? ' Â· Ø¢Ù†Ù„Ø§ÛŒÙ†' : '') + '</div>';
              html += '</div>';
              if (m.role === 'owner' || m.role === 'admin') html += '<span class="tg-cell-role">' + (m.role === 'owner' ? 'Ù…Ø§Ù„Ú©' : 'Ø§Ø¯Ù…ÛŒÙ†') + '</span>';
              html += '</div>';
            });
            if (!sorted.length) html = emptyHTML('users', 'Ø¹Ø¶ÙˆÛŒ ÙˆØ¬ÙˆØ¯ Ù†Ø¯Ø§Ø±Ø¯');
            tabBody.innerHTML = html;
          } else {
            const d = await svc().listMedia(kind);
            const items = d.items || [];
            if (!items.length) {
              const label = { media: 'Ø±Ø³Ø§Ù†Ù‡â€ŒØ§ÛŒ Ø§Ø±Ø³Ø§Ù„ Ù†Ø´Ø¯Ù‡ Ø§Ø³Øª', files: 'ÙØ§ÛŒÙ„ÛŒ Ø§Ø±Ø³Ø§Ù„ Ù†Ø´Ø¯Ù‡ Ø§Ø³Øª', links: 'Ù„ÛŒÙ†Ú©ÛŒ Ø§Ø±Ø³Ø§Ù„ Ù†Ø´Ø¯Ù‡ Ø§Ø³Øª', music: 'Ù…ÙˆØ³ÛŒÙ‚ÛŒ Ø§Ø±Ø³Ø§Ù„ Ù†Ø´Ø¯Ù‡ Ø§Ø³Øª', voice: 'Ù¾ÛŒØ§Ù… ØµÙˆØªÛŒ Ø§Ø±Ø³Ø§Ù„ Ù†Ø´Ø¯Ù‡ Ø§Ø³Øª', gif: 'GIF Ø§Ø±Ø³Ø§Ù„ Ù†Ø´Ø¯Ù‡ Ø§Ø³Øª' }[kind] || 'Ù…ÙˆØ±Ø¯ÛŒ Ù†ÛŒØ³Øª';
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
          tabBody.innerHTML = emptyHTML('alert-triangle', (e && e.message) || 'Ø®Ø·Ø§ Ø¯Ø± Ø¨Ø§Ø±Ú¯Ø°Ø§Ø±ÛŒ');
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
      panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty"><span>Ø®Ø·Ø§: ' + (e && e.message ? e.message : 'Ù†Ø§Ù…Ø´Ø®Øµ') + '</span><button type="button" class="tg-btn is-primary" data-act="retry">ØªÙ„Ø§Ø´ Ø¯ÙˆØ¨Ø§Ø±Ù‡</button></div></div>';
      panel.querySelector('[data-act="retry"]').onclick = () => { doClose(); openGroupInfo(rid); };
    }
  }

  /* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Edit Page (Telegram Web K style) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

  const PERM_DEFS = [
    ['sendMessages', 'Ø§Ø±Ø³Ø§Ù„ Ù¾ÛŒØ§Ù…', 'message-square', 'blue'],
    ['sendPhotos', 'Ø¹Ú©Ø³', 'image', 'green'],
    ['sendVideos', 'ÙˆÛŒØ¯ÛŒÙˆ', 'film', 'purple'],
    ['sendStickers', 'Ø§Ø³ØªÛŒÚ©Ø± Ùˆ GIF', 'sticker', 'orange'],
    ['sendMusic', 'Ù…ÙˆØ³ÛŒÙ‚ÛŒ', 'music', 'pink'],
    ['sendFiles', 'ÙØ§ÛŒÙ„', 'file', 'blue'],
    ['sendVoice', 'Ù¾ÛŒØ§Ù… ØµÙˆØªÛŒ', 'mic', 'green'],
    ['sendVideoMessages', 'Ù¾ÛŒØ§Ù… ÙˆÛŒØ¯ÛŒÙˆÛŒÛŒ', 'video', 'purple'],
    ['sendPolls', 'Ù†Ø¸Ø±Ø³Ù†Ø¬ÛŒ', 'bar-chart-2', 'orange'],
    ['embedLinks', 'Ù¾ÛŒØ´â€ŒÙ†Ù…Ø§ÛŒØ´ Ù„ÛŒÙ†Ú©', 'link', 'blue'],
    ['addMembers', 'Ø§ÙØ²ÙˆØ¯Ù† Ø¹Ø¶Ùˆ', 'user-plus', 'green'],
    ['pinMessages', 'Ù¾ÛŒÙ† Ú©Ø±Ø¯Ù† Ù¾ÛŒØ§Ù…', 'pin', 'red'],
    ['changeInfo', 'ØªØºÛŒÛŒØ± Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ú¯Ø±ÙˆÙ‡', 'edit-3', 'purple'],
  ];

  function permOn(s, k) { return !(s && s.permissions && s.permissions[k] === false); }

  async function openEditPage() {
    if (!S().isStaff) { toastMsg('ÙÙ‚Ø· Ù…Ø¯ÛŒØ±Ø§Ù† Ù…ÛŒâ€ŒØªÙˆØ§Ù†Ù†Ø¯ Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ø±Ø§ ÙˆÛŒØ±Ø§ÛŒØ´ Ú©Ù†Ù†Ø¯.'); return; }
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
      h += '<button type="button" class="tg-iconbtn" data-act="edit-close" aria-label="Ø¨Ø³ØªÙ†">' + I('x') + '</button>';
      h += '<div class="tg-topbar-title">ÙˆÛŒØ±Ø§ÛŒØ´ ' + (isCh ? 'Ú©Ø§Ù†Ø§Ù„' : 'Ú¯Ø±ÙˆÙ‡') + '</div>';
      h += '<button type="button" id="edit-save-btn" class="tg-iconbtn is-accent" data-act="edit-save" aria-label="Ø°Ø®ÛŒØ±Ù‡" disabled>' + I('check') + '</button>';
      h += '</header>';

      h += '<div class="tg-scroll" id="edit-scroll">';

      /* Avatar section */
      h += '<div class="tg-edit-section">';
      h += '<div class="tg-edit-avatar-wrap">';
      h += '<div class="tg-edit-avatar" data-act="edit-pick-avatar" role="button" tabindex="0" aria-label="ØªØºÛŒÛŒØ± ØªØµÙˆÛŒØ±">';
      h += info.avatar ? '<img src="' + escA(info.avatar) + '" alt="">' : escT((info.name || '?').slice(0, 1));
      h += '<span class="tg-edit-avatar-camera">' + I('camera') + '</span>';
      h += '</div>';
      h += '</div>';
      h += '</div>';

      /* Name field */
      h += '<div class="tg-edit-field">';
      h += '<div class="tg-edit-field-label">Ù†Ø§Ù…</div>';
      h += '<input type="text" class="tg-edit-input" id="edit-name" value="' + escA(draft.name) + '" placeholder="Ù†Ø§Ù… ' + (isCh ? 'Ú©Ø§Ù†Ø§Ù„' : 'Ú¯Ø±ÙˆÙ‡') + '" maxlength="128" aria-label="Ù†Ø§Ù…">';
      h += '<div class="tg-edit-field-meta"><span>Ø­Ø¯Ø§Ú©Ø«Ø± Û±Û²Û¸ Ú©Ø§Ø±Ø§Ú©ØªØ±</span><span id="edit-name-count">' + faNum(draft.name.length) + '/Û±Û²Û¸</span></div>';
      h += '</div>';

      /* Description field */
      h += '<div class="tg-edit-field">';
      h += '<div class="tg-edit-field-label">ØªÙˆØ¶ÛŒØ­Ø§Øª</div>';
      h += '<textarea class="tg-edit-textarea" id="edit-description" placeholder="ØªÙˆØ¶ÛŒØ­ Ú©ÙˆØªØ§Ù‡ Ø¯Ø±Ø¨Ø§Ø±Ù‡ Ø§ÛŒÙ† ' + (isCh ? 'Ú©Ø§Ù†Ø§Ù„' : 'Ú¯Ø±ÙˆÙ‡') + '" aria-label="ØªÙˆØ¶ÛŒØ­Ø§Øª">' + escT(draft.description) + '</textarea>';
      h += '<div class="tg-edit-field-meta"><span>Ø­Ø¯Ø§Ú©Ø«Ø± Û²ÛµÛµ Ú©Ø§Ø±Ø§Ú©ØªØ±</span><span id="edit-desc-count">' + faNum(draft.description.length) + '/Û²ÛµÛµ</span></div>';
      h += '</div>';

      /* Username field (only for public or if can be made public) */
      if (isPublic || settings.username !== undefined) {
        h += '<div class="tg-edit-field">';
        h += '<div class="tg-edit-field-label">Ø¢ÛŒØ¯ÛŒ</div>';
        h += '<input type="text" class="tg-edit-input" id="edit-username" value="' + escA(draft.username) + '" placeholder="Ø¢ÛŒØ¯ÛŒ ' + (isCh ? 'Ú©Ø§Ù†Ø§Ù„' : 'Ú¯Ø±ÙˆÙ‡') + '" maxlength="32" aria-label="Ø¢ÛŒØ¯ÛŒ">';
        h += '<div class="tg-edit-field-meta"><span id="edit-username-status">' + (usernameStatus === 'checking' ? 'Ø¨Ø±Ø±Ø³ÛŒ Ù…ÛŒâ€ŒØ´ÙˆØ¯â€¦' : usernameStatus === 'available' ? 'Ù…Ø¬Ø§Ø²' : usernameStatus === 'taken' ? 'Ø§Ø´ØºØ§Ø³Øª' : 'Ù†Ø§Ù…Ø¹ØªØ¨Ø±') + '</span><span id="edit-username-dot"></span></div>';
        h += '</div>';
      }

      /* Visibility */
      h += '<section class="tg-edit-section">';
      h += '<div class="tg-edit-section-head">Ù†ÙˆØ¹ ' + (isCh ? 'Ú©Ø§Ù†Ø§Ù„' : 'Ú¯Ø±ÙˆÙ‡') + '</div>';
      h += '<div class="tg-edit-row" data-act="edit-visibility" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">Ø¹Ù…ÙˆÙ…ÛŒ</div>';
      h += '<div class="tg-edit-row-sub">' + (isPublic ? 'Ù‡Ø± Ú©Ø³ÛŒ Ù…ÛŒâ€ŒØªÙˆØ§Ù†Ø¯ Ù¾ÛŒØ¯Ø§ Ø´ÙˆØ¯' : 'ÙÙ‚Ø· Ø¨Ø§ Ù„ÛŒÙ†Ú© Ø¯Ø¹ÙˆØª') + '</div>';
      h += '<div class="tg-edit-row-trailing">' + (isPublic ? 'Ø¹Ù…ÙˆÙ…ÛŒ' : 'Ø®ØµÙˆØµÛŒ') + '</div>';
      h += '<span class="tg-edit-chevron">' + I('chevron-right') + '</span>';
      h += '</div>';
      h += '</section>';

      /* Behavior section */
      h += '<section class="tg-edit-section">';
      h += '<div class="tg-edit-section-head">ØªÙ†Ø¸ÛŒÙ…Ø§Øª</div>';

      /* History visible (groups only) */
      if (!isCh) {
        h += '<div class="tg-edit-row-toggle" data-act="edit-history-visible" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">Ø³Ø§Ø¨Ù‚Ù‡ Ú†Øª Ø¨Ø±Ø§ÛŒ Ø§Ø¹Ø¶Ø§ÛŒ Ø¬Ø¯ÛŒØ¯</div>';
        h += '<div class="tg-edit-row-sub">' + (draft.historyVisible ? 'Ù‚Ø§Ø¨Ù„ Ù…Ø´Ø§Ù‡Ø¯Ù‡' : 'Ù¾Ù†Ù‡Ø§Ù†') + '</div>';
        h += '<div class="tg-edit-toggle ' + (draft.historyVisible ? 'on' : '') + '"></div>';
        h += '</div>';
      }

      /* Protected content */
      h += '<div class="tg-edit-row-toggle" data-act="edit-protected-content" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">Ù…Ø­ØªÙˆØ§ÛŒ Ù…Ø­Ø§ÙØ¸Øªâ€ŒØ´Ø¯Ù‡</div>';
      h += '<div class="tg-edit-row-sub">Ù…Ù…Ù†ÙˆØ¹ÛŒØª Ú©Ù¾ÛŒØŒ ÙÙˆØ±ÙˆØ§Ø±Ø¯ Ùˆ Ø°Ø®ÛŒØ±Ù‡</div>';
      h += '<div class="tg-edit-toggle ' + (draft.protectedContent ? 'on' : '') + '"></div>';
      h += '</div>';

      /* Join approval */
      h += '<div class="tg-edit-row-toggle" data-act="edit-join-request" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">ØªØ£ÛŒÛŒØ¯ Ø¹Ø¶ÙˆÛŒØª</div>';
      h += '<div class="tg-edit-row-sub">ÙˆØ±ÙˆØ¯ Ø¨Ø§ ØªØ£ÛŒÛŒØ¯ Ù…Ø¯ÛŒØ±</div>';
      h += '<div class="tg-edit-toggle ' + (draft.joinByRequest ? 'on' : '') + '"></div>';
      h += '</div>';

      /* Slow mode (groups only) */
      if (!isCh) {
        h += '<div class="tg-edit-row" data-act="edit-slow-mode" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">Ø­Ø§Ù„Øª Ø¢Ù‡Ø³ØªÙ‡</div>';
        h += '<div class="tg-edit-row-trailing">' + slowLabel(draft.slowMode) + '</div>';
        h += '<span class="tg-edit-chevron">' + I('chevron-right') + '</span>';
        h += '</div>';
      }

      h += '</section>';

      /* Channel-specific settings */
      if (isCh) {
        h += '<section class="tg-edit-section">';
        h += '<div class="tg-edit-section-head">ØªÙ†Ø¸ÛŒÙ…Ø§Øª Ú©Ø§Ù†Ø§Ù„</div>';

        h += '<div class="tg-edit-row-toggle" data-act="edit-sign-messages" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">Ø§Ù…Ø¶Ø§ÛŒ Ù¾ÛŒØ§Ù…â€ŒÙ‡Ø§</div>';
        h += '<div class="tg-edit-row-sub">Ù†Ø§Ù… Ø§Ø¯Ù…ÛŒÙ† Ø¯Ø± Ù¾ÛŒØ§Ù…â€ŒÙ‡Ø§ Ù†Ù…Ø§ÛŒØ´ Ø¯Ø§Ø¯Ù‡ Ø´ÙˆØ¯</div>';
        h += '<div class="tg-edit-toggle ' + (draft.signMessages ? 'on' : '') + '"></div>';
        h += '</div>';

        h += '<div class="tg-edit-row-toggle" data-act="edit-show-admin-names" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">Ù†Ù…Ø§ÛŒØ´ Ù†Ø§Ù… Ø§Ø¯Ù…ÛŒÙ†â€ŒÙ‡Ø§</div>';
        h += '<div class="tg-edit-row-sub">Ù†Ø§Ù…â€ŒÙ‡Ø§ÛŒ Ø§Ø¯Ù…ÛŒÙ†â€ŒÙ‡Ø§ Ø¯Ø± Ù„ÛŒØ³Øª Ø§Ø¹Ø¶Ø§ Ù†Ù…Ø§ÛŒØ´ Ø¯Ø§Ø¯Ù‡ Ø´ÙˆØ¯</div>';
        h += '<div class="tg-edit-toggle ' + (draft.showAdminNames ? 'on' : '') + '"></div>';
        h += '</div>';

        h += '<div class="tg-edit-row" data-act="edit-discussion" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">Ú¯Ø±ÙˆÙ‡ Ú¯ÙØªÚ¯Ùˆ</div>';
        h += '<div class="tg-edit-row-trailing">' + discussionLabel() + '</div>';
        h += '<span class="tg-edit-chevron">' + I('chevron-right') + '</span>';
        h += '</div>';

        h += '<div class="tg-edit-row-toggle" data-act="edit-silent-send" role="button" tabindex="0">';
        h += '<div class="tg-edit-row-title">Ø§Ø±Ø³Ø§Ù„ Ø¨ÛŒâ€ŒØµØ¯Ø§ Ø¨Ù‡â€ŒØµÙˆØ±Øª Ù¾ÛŒØ´â€ŒÙØ±Ø¶</div>';
        h += '<div class="tg-edit-row-sub">Ù¾ÛŒØ§Ù…â€ŒÙ‡Ø§ Ø¨Ø¯ÙˆÙ† ØµØ¯Ø§ÛŒ Ø§Ø¹Ù„Ø§Ù† Ø§Ø±Ø³Ø§Ù„ Ø´ÙˆÙ†Ø¯</div>';
        h += '<div class="tg-edit-toggle ' + (draft.silentSendDefault ? 'on' : '') + '"></div>';
        h += '</div>';

        h += '</section>';
      }

      /* Permissions */
      h += '<section class="tg-edit-section">';
      h += '<div class="tg-edit-section-head">Ù…Ø¬ÙˆØ²Ù‡Ø§</div>';
      h += '<div class="tg-edit-row" data-act="edit-permissions" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">Ù…Ø¬ÙˆØ²Ù‡Ø§ÛŒ Ø§Ø¹Ø¶Ø§</div>';
      h += '<div class="tg-edit-row-trailing">' + permSummary(settings) + '</div>';
      h += '<span class="tg-edit-chevron">' + I('chevron-right') + '</span>';
      h += '</div>';
      h += '</section>';

      /* Admins */
      h += '<section class="tg-edit-section">';
      h += '<div class="tg-edit-section-head">Ù…Ø¯ÛŒØ±ÛŒØª</div>';
      h += '<div class="tg-edit-row" data-act="edit-admins" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">Ø§Ø¯Ù…ÛŒÙ†â€ŒÙ‡Ø§</div>';
      h += '<div class="tg-edit-row-trailing">' + faNum(info.staffCount || 0) + '</div>';
      h += '<span class="tg-edit-chevron">' + I('chevron-right') + '</span>';
      h += '</div>';
      h += '</section>';

      /* Danger zone */
      h += '<section class="tg-edit-section">';
      h += '<div class="tg-edit-section-head">Ù…Ù†Ø·Ù‚Ù‡ Ø®Ø·Ø±Ù†Ø§Ú©</div>';
      h += '<div class="tg-edit-row tg-edit-row-danger" data-act="edit-delete" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">' + (isCh ? 'Ø­Ø°Ù Ú©Ø§Ù†Ø§Ù„' : 'Ø­Ø°Ù Ú¯Ø±ÙˆÙ‡') + '</div>';
      h += '<div class="tg-edit-row-trailing">' + I('trash-2') + '</div>';
      h += '</div>';
      h += '<div class="tg-edit-row tg-edit-row-danger" data-act="edit-leave" role="button" tabindex="0">';
      h += '<div class="tg-edit-row-title">' + (isCh ? 'ØªØ±Ú© Ú©Ø§Ù†Ø§Ù„' : 'ØªØ±Ú© Ú¯Ø±ÙˆÙ‡') + '</div>';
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
      if (!v) return 'Ø®Ø§Ù…ÙˆØ´';
      if (v < 60) return faNum(v) + ' Ø«Ø§Ù†ÛŒÙ‡';
      if (v < 3600) return faNum(Math.round(v / 60)) + ' Ø¯Ù‚ÛŒÙ‚Ù‡';
      return faNum(Math.round(v / 3600)) + ' Ø³Ø§Ø¹Øª';
    }
    function discussionLabel() {
      if (!settings.discussionGroupId) return 'Ù…ØªØµÙ„ Ù†ÛŒØ³Øª';
      const g = (window.state && window.state.groups || []).find((x) => x.id === settings.discussionGroupId);
      return g ? g.name : 'Ù…ØªØµÙ„';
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
      if (nameCount) nameCount.textContent = faNum(nameInput ? nameInput.value.length : 0) + '/Û±Û²Û¸';
      const descCount = document.getElementById('edit-desc-count');
      if (descCount) descCount.textContent = faNum(descInput ? descInput.value.length : 0) + '/Û²ÛµÛµ';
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
      if (usernameStatus === 'checking') { statusEl.textContent = 'Ø¨Ø±Ø±Ø³ÛŒ Ù…ÛŒâ€ŒØ´ÙˆØ¯â€¦'; dotEl.className = 'tg-edit-username-dot checking'; }
      else if (usernameStatus === 'available') { statusEl.textContent = 'Ù…Ø¬Ø§Ø²'; dotEl.className = 'tg-edit-username-dot available'; }
      else if (usernameStatus === 'taken') { statusEl.textContent = 'Ø§Ø´ØºØ§Ù„ Ø´Ø¯Ù‡'; dotEl.className = 'tg-edit-username-dot taken'; }
      else { statusEl.textContent = 'Ù†Ø§Ù…Ø¹ØªØ¨Ø±'; dotEl.className = 'tg-edit-username-dot invalid'; }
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
      if (act === 'edit-discussion') { toastMsg('Ú¯Ø±ÙˆÙ‡ Ú¯ÙØªÚ¯Ùˆ'); return; }
    });

    function renderToggle(btn, on) {
      const toggle = btn.querySelector('.tg-edit-toggle');
      if (toggle) toggle.classList.toggle('on', on);
    }

    function updateCounts() {
      const nameCount = document.getElementById('edit-name-count');
      if (nameCount && nameInput) nameCount.textContent = faNum(nameInput.value.length) + '/Û±Û²Û¸';
      const descCount = document.getElementById('edit-desc-count');
      if (descCount && descInput) descCount.textContent = faNum(descInput.value.length) + '/Û²ÛµÛµ';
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
        toastMsg('Ø°Ø®ÛŒØ±Ù‡ Ø´Ø¯');
        doClose();
        openGroupInfo(S().rid);
      } catch (e) { toastMsg(e.message || 'Ø®Ø·Ø§ Ø¯Ø± Ø°Ø®ÛŒØ±Ù‡'); }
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
        title: 'ØªØµÙˆÛŒØ± ' + (isCh ? 'Ú©Ø§Ù†Ø§Ù„' : 'Ú¯Ø±ÙˆÙ‡'),
        items: [{ label: 'Ø§Ù†ØªØ®Ø§Ø¨ Ø¹Ú©Ø³', icon: 'image', value: 'pick' }, { label: 'Ø­Ø°Ù Ø¹Ú©Ø³', icon: 'trash-2', value: 'clear', danger: true }],
      });
      if (!v) return;
      if (v === 'clear') {
        try { await svc().updateInfo({ avatar: '' }); info.avatar = null; panel.innerHTML = buildEditHTML(); reloadIcons(panel); _propagateGroupAvatar(S().gid || info.id, null); toastMsg('Ø­Ø°Ù Ø´Ø¯'); } catch (e) { toastMsg(e.message); }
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
          if (r && r.ok) { info.avatar = r.avatar; panel.innerHTML = buildEditHTML(); reloadIcons(panel); _propagateGroupAvatar(S().gid || info.id, r.avatar); toastMsg('ØªØµÙˆÛŒØ± Ø¨Ù‡â€ŒØ±ÙˆØ² Ø´Ø¯'); }
          else toastMsg((r && r.error) || 'Ø¨Ø§Ø±Ú¯Ø°Ø§Ø±ÛŒ Ù†Ø´Ø¯');
        } catch (e) { toastMsg(e.message); }
      };
      inp.click();
    }

    async function openVisibilitySheet() {
      const items = [
        { label: 'Ø¹Ù…ÙˆÙ…ÛŒ', value: 'public', icon: 'globe', checked: draft.visibility === 'public' },
        { label: 'Ø®ØµÙˆØµÛŒ', value: 'private', icon: 'lock', checked: draft.visibility === 'private' },
      ];
      const v = await actionSheet({ title: 'Ù†ÙˆØ¹ ' + (isCh ? 'Ú©Ø§Ù†Ø§Ù„' : 'Ú¯Ø±ÙˆÙ‡'), items });
      if (v == null) return;
      draft.visibility = v;
      setDirty();
      panel.innerHTML = buildEditHTML();
      reloadIcons(panel);
    }

    async function openSlowSheet() {
      const opts = [[0, 'Ø®Ø§Ù…ÙˆØ´'], [10, 'Û±Û° Ø«Ø§Ù†ÛŒÙ‡'], [30, 'Û³Û° Ø«Ø§Ù†ÛŒÙ‡'], [60, 'Û± Ø¯Ù‚ÛŒÙ‚Ù‡'], [300, 'Ûµ Ø¯Ù‚ÛŒÙ‚Ù‡'], [900, 'Û±Ûµ Ø¯Ù‚ÛŒÙ‚Ù‡'], [3600, 'Û± Ø³Ø§Ø¹Øª']];
      const v = await actionSheet({
        title: 'Ø­Ø§Ù„Øª Ø¢Ù‡Ø³ØªÙ‡',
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
      const v = await actionSheet({ title: 'Ù…Ø¬ÙˆØ²Ù‡Ø§ÛŒ Ø§Ø¹Ø¶Ø§', items });
      if (v == null) return;
      // Toggle the permission
      const newPerms = { ...settings.permissions };
      newPerms[v] = !permOn(settings, v);
      try {
        await svc().updateSettings({ permissions: newPerms });
        settings.permissions = newPerms;
        toastMsg('Ø°Ø®ÛŒØ±Ù‡ Ø´Ø¯');
      } catch (e) { toastMsg(e.message); }
    }

    async function openAdminsPage() {
      toastMsg('Ù…Ø¯ÛŒØ±ÛŒØª Ø§Ø¯Ù…ÛŒÙ†â€ŒÙ‡Ø§');
    }

    /* Initialize */
    updateCounts();
    if (usernameInput) checkUsername();
  }

  /* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ action handlers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

  async function handleMore() {
    const items = [];
    items.push({ label: 'Ø§Ø´ØªØ±Ø§Ú©â€ŒÚ¯Ø°Ø§Ø±ÛŒ Ù„ÛŒÙ†Ú©', icon: 'share', value: 'share' });
    if (S().isStaff) {
      items.push({ label: 'ÙˆÛŒØ±Ø§ÛŒØ´ Ù†Ø§Ù…', icon: 'edit-3', value: 'edit' });
      items.push({ label: 'ÙˆÛŒØ±Ø§ÛŒØ´ ØªÙˆØ¶ÛŒØ­Ø§Øª', icon: 'edit-3', value: 'edit-desc' });
      items.push({ label: 'ØªØºÛŒÛŒØ± Ø¢ÙˆØ§ØªØ§Ø±', icon: 'image', value: 'edit-avatar' });
    }
    if (S().isOwner) items.push({ label: S().isChannel ? 'Ø­Ø°Ù Ú©Ø§Ù†Ø§Ù„' : 'Ø­Ø°Ù Ú¯Ø±ÙˆÙ‡', icon: 'trash-2', value: 'delete', danger: true });
    else items.push({ label: S().isChannel ? 'ØªØ±Ú© Ú©Ø§Ù†Ø§Ù„' : 'ØªØ±Ú© Ú¯Ø±ÙˆÙ‡', icon: 'log-out', value: 'leave', danger: true });
    const v = await actionSheet({ title: 'Ø¨ÛŒØ´ØªØ±', items });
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
    if (!link) { toastMsg('Ù„ÛŒÙ†Ú©ÛŒ Ù…ÙˆØ¬ÙˆØ¯ Ù†ÛŒØ³Øª'); return; }
    try { if (navigator.share) { await navigator.share({ title: S().info.name, url: link }); return; } } catch (e) {}
    copyText(link);
  }

  async function handleAddMembers() { toastMsg('Ø§ÙØ²ÙˆØ¯Ù† Ø¹Ø¶Ùˆ'); }

  async function handleMute() {
    const items = [
      { label: 'Ø¨Ø±Ø§ÛŒ Û± Ø³Ø§Ø¹Øª', value: 3600e3 },
      { label: 'Ø¨Ø±Ø§ÛŒ Û¸ Ø³Ø§Ø¹Øª', value: 8 * 3600e3 },
      { label: 'Ø¨Ø±Ø§ÛŒ Û² Ø±ÙˆØ²', value: 2 * 86400e3 },
      { label: 'Ù‡Ù…ÛŒØ´Ù‡', value: 0 },
    ];
    const v = await actionSheet({ title: 'Ø¨ÛŒâ€ŒØµØ¯Ø§ Ú©Ø±Ø¯Ù†', items });
    if (v == null) return;
    try { localStorage.setItem('vx_mute_until_' + S().rid, String(Date.now() + v)); } catch (e) {}
    toastMsg('Ø¨ÛŒâ€ŒØµØ¯Ø§ Ø´Ø¯');
    doClose();
    openGroupInfo(S().rid);
  }

  async function handleDelete() {
    const isCh = S().isChannel;
    const ok = await confirmDialog({ title: isCh ? 'Ø­Ø°Ù Ú©Ø§Ù†Ø§Ù„ØŸ' : 'Ø­Ø°Ù Ú¯Ø±ÙˆÙ‡ØŸ', text: 'Ø§ÛŒÙ† Ø¹Ù…Ù„ Ù‚Ø§Ø¨Ù„ Ø¨Ø§Ø²Ú¯Ø´Øª Ù†ÛŒØ³Øª.', ok: 'Ø­Ø°Ù', cancel: 'Ø§Ù†ØµØ±Ø§Ù', danger: true });
    if (!ok) return;
    try {
      await svc().destroy();
      toastMsg('Ø­Ø°Ù Ø´Ø¯');
      doClose();
      if (typeof switchNav === 'function') switchNav('chats');
    } catch (e) { toastMsg(e.message); }
  }

  async function handleLeave() {
    const isCh = S().isChannel;
    const ok = await confirmDialog({ title: isCh ? 'ØªØ±Ú© Ú©Ø§Ù†Ø§Ù„ØŸ' : 'ØªØ±Ú© Ú¯Ø±ÙˆÙ‡ØŸ', text: 'Ø¯ÛŒÚ¯Ø± Ù¾ÛŒØ§Ù…ÛŒ Ø§Ø² Ø§ÛŒÙ† ' + (isCh ? 'Ú©Ø§Ù†Ø§Ù„' : 'Ú¯Ø±ÙˆÙ‡') + ' Ø¯Ø±ÛŒØ§ÙØª Ù†Ø®ÙˆØ§Ù‡ÛŒØ¯ Ú©Ø±Ø¯.', ok: 'ØªØ±Ú©', cancel: 'Ø§Ù†ØµØ±Ø§Ù', danger: true });
    if (!ok) return;
    try {
      await svc().leave();
      toastMsg(isCh ? 'Ú©Ø§Ù†Ø§Ù„ Ø±Ø§ ØªØ±Ú© Ú©Ø±Ø¯ÛŒØ¯' : 'Ú¯Ø±ÙˆÙ‡ Ø±Ø§ ØªØ±Ú© Ú©Ø±Ø¯ÛŒØ¯');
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

  /* â”€â”€ export â”€â”€ */
  window.VXGroupInfoNew = { open: async function (rid) { try { await openGroupInfo(rid); } catch (e) { console.error('VXGroupInfoNew.open error:', e.message); } } };

  /* â”€â”€ wire into existing openInfo â”€â”€ */
  if (window.VXGroupSettings && window.VXGroupSettings.openInfo) {
    const origOpen = window.VXGroupSettings.openInfo;
    window.VXGroupSettings.openInfo = function (rid) {
      if (rid && rid.startsWith('group:')) { openGroupInfo(rid); return; }
      return origOpen(rid);
    };
  }
})();

