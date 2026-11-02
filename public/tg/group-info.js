/* public/tg/group-info.js — Telegram-fidelity group info screen
   Uses tg-* primitives from telegram-tokens.css. Reuses data layer from group-settings.js. */
(function () {
  'use strict';

  function V() { return window.VXGroupSettings; }
  function S() { return V()._S; }
  function svc() { return V()._svc; }
  function escT(s) { return V()._escT(s); }
  function escA(s) { return V()._escA(s); }
  function I(n) { return V()._I(n); }
  function faNum(v) { return V()._faNum(v); }
  function faGroup(n) { return V()._faGroup(n); }
  function topbarHTML(o) { return V()._topbarHTML(o); }
  function rowHTML(o) { return V()._rowHTML(o); }
  function sectionHTML(o) { return V()._sectionHTML(o); }
  function emptyHTML(i, t) { return V()._emptyHTML(i, t); }
  function skeletonRows(n) { return V()._skeletonRows(n); }
  function makePage() { return V()._makePage(); }
  const BACK_IC = () => 'chevron-right';
  const FWD_IC = () => 'chevron-left';

  function mobile() { return window.innerWidth < 768; }

  async function openGroupInfo(rid) {
    console.log('openGroupInfo called with', rid);
    const g = (state.groups || []).find((x) => 'group:' + x.id === rid);
    if (!g) { if (typeof toast === 'function') toast('گروه یافت نشد'); return; }

    S().gid = g.id;
    S().rid = rid;
    S().isChannel = (g.type || 'group') === 'channel';
    S().members = null; S().admins = null; S().inviteLinks = null; S().banned = null;
    S().log = null; S().joinRequests = null; S().info = null; S().settings = null;
    S().isStaff = false; S().isOwner = false;

    // Ensure panel container exists
    let panel = document.querySelector('.tg-panel-new');
    if (!panel) {
      panel = document.createElement('aside');
      panel.className = 'tg-panel-new';
      panel.setAttribute('role', 'dialog');
      panel.style.cssText = 'position:fixed;inset-block:0;inset-inline-end:0;width:424px;max-width:100%;z-index:1501;display:flex;flex-direction:column;background:var(--tg-surface);border-inline-start:1px solid var(--tg-divider);transform:none;font-family:var(--font);';
      document.body.appendChild(panel);
    }
    panel.classList.add('is-open');
    panel.style.transform = 'none';
    document.body.classList.add('tg-open');

    // Show loading
    panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty"><span>در حال بارگذاری…</span></div></div>';
    console.log('openGroupInfo: panel created, loading...');

    try {
      const d = await svc().getInfo();
      S().info = d.info;
      S().settings = d.settings || {};
      if (!S().settings.permissions) S().settings.permissions = {};
      if (!S().settings.reactions) S().settings.reactions = { mode: 'all', set: [] };
      S().isStaff = !!d.isStaff;
      S().isOwner = d.info.myRole === 'owner';
      S().isChannel = (d.info.type || 'group') === 'channel';

      const info = S().info;
      const isCh = S().isChannel;
      const flags = (typeof chatFlags === 'function' ? chatFlags(S().rid) : {}) || {};
      const muted = !!flags.muted;
      const subtitle = isCh
        ? faGroup(info.memberCount) + ' مشترک'
        : faGroup(info.memberCount) + ' عضو، ' + faNum(info.onlineCount) + ' آنلاین';

      const linkDisplay = (link) => {
        if (!link) return 'ندارد';
        try { return link.replace(/^https?:\/\/[^/]+\//, ''); } catch (e) { return link; }
      };

      let h = topbarHTML({
        close: true,
        title: isCh ? 'اطلاعات کانال' : 'اطلاعات گروه',
        actions: S().isStaff ? [{ act: 'edit', icon: 'edit-3', label: 'ویرایش' }] : [{ act: 'more', icon: 'more-vertical', label: 'بیشتر' }],
      });

      h += '<div class="tg-scroll">';

      // Hero
      h += '<div class="tg-hero">';
      h += '<div class="tg-hero-av" data-act="hero-av" role="button" tabindex="0" aria-label="تصویر پروفایل">';
      h += info.avatar ? '<img src="' + escA(info.avatar) + '" alt="">' : escT((info.name || '?').slice(0, 1));
      if (S().isStaff) h += '<span class="tg-av-edit">' + I('edit-3') + '</span>';
      h += '</div>';
      h += '<h1 class="tg-hero-name">' + escT(info.name) + '</h1>';
      h += '<div class="tg-hero-sub">' + escT(subtitle) + '</div>';
      h += '</div>';

      // Quick actions
      h += '<div class="tg-quick">';
      if (isCh) h += '<button class="tg-quick-btn" data-act="share">' + I('share') + '<span>اشتراک‌گذاری</span></button>';
      else h += '<button class="tg-quick-btn" data-act="add-members">' + I('user-plus') + '<span>افزودن عضو</span></button>';
      h += '<button class="tg-quick-btn" data-act="search">' + I('search') + '<span>جستجو</span></button>';
      h += '<button class="tg-quick-btn" data-act="mute">' + I(muted ? 'volume-2' : 'volume-x') + '<span>' + (muted ? 'صدا دار' : 'بی‌صدا') + '</span></button>';
      h += '<button class="tg-quick-btn" data-act="more">' + I('more-horizontal') + '<span>بیشتر</span></button>';
      h += '</div>';

      // Info section
      let infoBody = '';
      infoBody += rowHTML({ icon: 'link', title: 'لینک', value: linkDisplay(info.inviteLink), act: 'copy-link' });
      infoBody += rowHTML({ icon: 'hash', title: 'آیدی', value: info.username ? '@' + info.username : 'ندارد', ltr: !!info.username, act: info.username ? 'copy-username' : null, static: !info.username });
      if (info.description) {
        infoBody += rowHTML({ icon: 'info', title: 'توضیحات', sub: info.description, act: 'toggle-desc', go: true });
      } else if (S().isStaff) {
        infoBody += rowHTML({ icon: 'info', title: 'توضیحات', sub: 'افزودن توضیح', act: 'edit' });
      }
      h += sectionHTML({ body: infoBody });

      // Notifications
      h += sectionHTML({
        body: rowHTML({ icon: 'bell', title: 'اعلان‌ها', sub: muted ? 'خاموش' : 'فعال', toggle: 'muted', on: !muted }),
        foot: muted ? 'اعلان‌های این گفتگو خاموش است.' : 'اعلان‌های این گفتگو روشن است.',
      });

      // Tabs
      const tabs = isCh
        ? ['media', 'files', 'links', 'music', 'voice', 'gif']
        : ['members', 'media', 'files', 'links', 'music', 'voice', 'gif'];
      const tabLabels = { members: 'اعضا', media: 'رسانه', files: 'فایل‌ها', links: 'لینک‌ها', music: 'موسیقی', voice: 'صدا', gif: 'GIF' };
      h += '<div class="tg-tabs" role="tablist">';
      tabs.forEach((t, i) => {
        h += '<button class="tg-tab' + (i === 0 ? ' active' : '') + '" data-tab="' + t + '" role="tab" aria-selected="' + (i === 0 ? 'true' : 'false') + '">' + tabLabels[t] + '</button>';
      });
      h += '</div>';
      h += '<div id="tg-tab-body">' + skeletonRows(4) + '</div>';

      // Danger zone
      let dangerBody = '';
      if (S().isOwner) {
        dangerBody += rowHTML({ icon: 'trash-2', title: isCh ? 'حذف کانال' : 'حذف گروه', act: 'delete', danger: true });
      } else {
        dangerBody += rowHTML({ icon: 'log-out', title: isCh ? 'ترک کانال' : 'ترک گروه', act: 'leave', danger: true });
      }
      h += sectionHTML({ body: dangerBody });

      h += '</div>'; // tg-scroll

      panel.innerHTML = h;

      // Wire events
      panel.querySelectorAll('[data-act="close"]').forEach((btn) => {
        btn.onclick = () => { panel.classList.remove('is-open'); panel.style.transform = document.documentElement.getAttribute('dir') === 'rtl' ? 'translateX(-100%)' : 'translateX(100%)'; document.body.classList.remove('tg-open'); };
      });

      // Load first tab
      const tabBody = panel.querySelector('#tg-tab-body');
      let activeTab = tabs[0];
      async function loadTab(kind) {
        tabBody.innerHTML = skeletonRows(5);
        try {
          if (kind === 'members') {
            const d = await svc().listMembers();
            S().members = d.members || [];
            let membersHtml = rowHTML({ icon: 'user-plus', title: 'افزودن عضو', primary: true, act: 'add-members' });
            S().members.forEach((m) => {
              membersHtml += '<div class="tg-cell"><div class="tg-cell-avatar">' + (m.avatar ? '<img src="' + escA(m.avatar) + '" alt="">' : escT((m.displayName || m.username || '?').slice(0, 2))) + '</div><div class="tg-cell-info"><div class="tg-cell-name">' + escT(m.displayName || m.username) + '</div><div class="tg-cell-status">' + (m.role === 'owner' ? 'مالک' : m.role === 'admin' ? 'ادمین' : 'عضو') + '</div></div></div>';
            });
            tabBody.innerHTML = membersHtml;
          } else {
            const d = await svc().listMedia(kind);
            const items = d.items || [];
            if (items.length === 0) {
              tabBody.innerHTML = emptyHTML('inbox', 'موردی یافت نشد');
            } else {
              let gridHtml = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:2px;padding:2px;">';
              if (window.innerWidth >= 768) gridHtml = '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:2px;padding:2px;">';
              items.forEach((item) => {
                gridHtml += '<div style="aspect-ratio:1;overflow:hidden;background:var(--tg-surface-2);"><img src="' + escA(item.url || item.src) + '" style="width:100%;height:100%;object-fit:cover;" loading="lazy"></div>';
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
      if (typeof lucide !== 'undefined') { try { lucide.createIcons(); } catch (e) { console.error('lucide error:', e.message); } }

    } catch (e) {
      console.error('openGroupInfo error:', e.message, e.stack);
      panel.innerHTML = '<div class="tg-scroll"><div class="tg-empty"><span>خطا: ' + (e && e.message ? e.message : 'نامشخص') + '</span><button class="tg-btn is-primary" data-act="retry">تلاش دوباره</button></div></div>';
    }
  }

  // Export
  window.VXGroupInfoNew = { open: async function(rid) { console.log('VXGroupInfoNew.open called with', rid); try { await openGroupInfo(rid); console.log('VXGroupInfoNew.open completed'); } catch (e) { console.error('VXGroupInfoNew.open error:', e.message, e.stack); } } };

  // Wire into existing openRoomInfo / openInfo
  if (window.VXGroupSettings && window.VXGroupSettings.openInfo) {
    const origOpen = window.VXGroupSettings.openInfo;
    window.VXGroupSettings.openInfo = function (rid) {
      if (rid && rid.startsWith('group:')) {
        openGroupInfo(rid);
        return;
      }
      return origOpen(rid);
    };
  }
})();
