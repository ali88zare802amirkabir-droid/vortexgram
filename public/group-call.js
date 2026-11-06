/* ---------- Group Voice Call (Telegram-like) ---------- */
(function() {
  'use strict';

  // State
  const GC = {
    active: false,
    groupId: null,
    groupName: '',
    isAdmin: false,
    lc: null, // LiveKit Room
    participants: new Map(), // identity -> { name, speaking, muted, quality, audioLevel }
    timerInterval: null,
    startTime: null,
    rafId: null,
    volumeLevels: {}, // username -> volume (0-1)
    wsHandler: null,
  };

  // ===== Helpers =====
  function $(id) { return document.getElementById(id); }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch(e) {} }
  function toast(msg) { if (typeof window.toast === 'function') window.toast(msg); }

  function isGroupRoom() {
    return state && state.room && state.room.startsWith('group:');
  }

  function currentGroupId() {
    if (!isGroupRoom()) return null;
    return state.room.slice(6);
  }

  // ===== Group call button visibility =====
  function updateGroupCallButton() {
    const btn = document.getElementById('conv-group-call');
    if (!btn) return;
    const isGroup = state && state.room && state.room.startsWith('group:');
    btn.style.display = isGroup ? 'flex' : 'none';
  }

  // ===== Banner =====
  function showGroupCallBanner(groupId, count, participants) {
    const banner = document.getElementById('group-call-banner');
    if (!banner) return;
    banner.classList.remove('hidden');
    const sub = document.getElementById('gcb-sub');
    if (sub) sub.textContent = (count || 0) + ' نفر';
    // Render avatars
    const avContainer = document.getElementById('gcb-avatars');
    if (avContainer && participants) {
      avContainer.innerHTML = '';
      participants.slice(0, 3).forEach(function(p) {
        const av = document.createElement('div');
        av.className = 'gcb-av';
        av.textContent = (p || '?').slice(0, 1).toUpperCase();
        avContainer.appendChild(av);
      });
    }
    // Join button
    const joinBtn = document.getElementById('gcb-join');
    if (joinBtn) {
      joinBtn.onclick = function(e) {
        e.stopPropagation();
        joinGroupCall(groupId);
      };
    }
    banner.onclick = function(e) {
      if (e.target === banner || e.target.classList.contains('gcb-inner') || e.target.classList.contains('gcb-info')) {
        joinGroupCall(groupId);
      }
    };
  }

  function hideGroupCallBanner() {
    const banner = document.getElementById('group-call-banner');
    if (banner) banner.classList.add('hidden');
  }

  // ===== Start group call =====
  async function startGroupCall() {
    const groupId = currentGroupId();
    if (!groupId) { toast('ابتدا یک گروه را باز کنید'); return; }
    if (GC.active) { toast('شما در یک تماس هستید'); return; }
    if (window.CALL && CALL.active) { toast('شما در یک تماس هستید'); return; }

    try {
      const r = await api('/api/calls/group/token', { method: 'POST', body: JSON.stringify({ groupId }) });
      if (!r.ok) {
        const d = await r.json().catch(function() { return {}; });
        if (r.status === 403) toast(d.error || 'شما عضو این گروه نیستید');
        else if (r.status === 409) toast(d.error || 'ظرفیت تماس گروهی پر است');
        else if (r.status === 503) toast('سرور تماس در دسترس نیست');
        else toast(d.error || 'خطا در شروع تماس گروهی');
        return;
      }
      const d = await r.json();
      GC.active = true;
      GC.groupId = groupId;
      GC.isAdmin = !!d.isAdmin;
      GC.participants = new Map();
      GC.participants.set(d.room ? 'self' : 'self', { name: state.me.displayName || state.me.username, speaking: false, muted: false, quality: 0 });
      
      // Get group name
      const g = (state.groups || []).find(function(x) { return x.id === groupId; });
      GC.groupName = g ? g.name : 'گروه';

      await connectGroupCall(d.room, d.token, d.wsUrl || d.livekitUrl);
    } catch (e) {
      toast('خطا در شروع تماس گروهی: ' + (e && e.message));
      endGroupCall(false);
    }
  }

  // ===== Join group call =====
  async function joinGroupCall(groupId) {
    if (!groupId) groupId = currentGroupId();
    if (!groupId) { toast('ابتدا یک گروه را باز کنید'); return; }
    if (GC.active) { toast('شما در یک تماس هستید'); return; }
    if (window.CALL && CALL.active) { toast('شما در یک تماس هستید'); return; }

    try {
      const r = await api('/api/calls/group/token', { method: 'POST', body: JSON.stringify({ groupId }) });
      if (!r.ok) {
        const d = await r.json().catch(function() { return {}; });
        toast(d.error || 'خطا در پیوستن به تماس');
        return;
      }
      const d = await r.json();
      GC.active = true;
      GC.groupId = groupId;
      GC.isAdmin = !!d.isAdmin;
      GC.participants = new Map();

      const g = (state.groups || []).find(function(x) { return x.id === groupId; });
      GC.groupName = g ? g.name : 'گروه';

      // Notify server via WS
      if (state.ws && state.ws.readyState === 1) {
        state.ws.send(JSON.stringify({ type: 'group-call:join', groupId }));
      }

      await connectGroupCall(d.room, d.token, d.wsUrl || d.livekitUrl);
    } catch (e) {
      toast('خطا در پیوستن: ' + (e && e.message));
      endGroupCall(false);
    }
  }

  // ===== Connect to LiveKit =====
  async function connectGroupCall(room, token, wsUrl) {
    const LK = window.LivekitClient || window.LiveKit;
    if (!LK || typeof LK.Room !== 'function') {
      toast('کتابخانه LiveKit بارگذاری نشده است');
      endGroupCall(false);
      return;
    }
    if (!wsUrl) { toast('آدرس سرور تماس تنظیم نشده است'); endGroupCall(false); return; }

    try {
      GC.lc = new LK.Room({ adaptiveStream: true, dynacast: true });
      const RE = LK.RoomEvent || {};

      // Track published
      GC.lc.on(RE.LocalTrackPublished || 'localTrackPublished', function(pub) {
        // Update local participant state
      });

      // Track subscribed (remote audio)
      GC.lc.on(RE.TrackSubscribed || 'trackSubscribed', function(track, pub, participant) {
        try {
          if (track && (track.kind === 'audio' || (LK.Track && LK.Track.Kind && track.kind === LK.Track.Kind.Audio))) {
            const el = track.attach();
            el.autoplay = true;
            el.playsInline = true;
            el.setAttribute('data-gc-audio', participant.identity);
            el.volume = GC.volumeLevels[participant.identity] != null ? GC.volumeLevels[participant.identity] : 1;
            document.body.appendChild(el);
            if (GC.lc && typeof GC.lc.startAudio === 'function') GC.lc.startAudio().catch(function() {});
          }
        } catch (e) {}
      });

      // Track unsubscribed
      GC.lc.on(RE.TrackUnsubscribed || 'trackUnsubscribed', function(track) {
        try { if (track) track.detach().forEach(function(el) { el.remove(); }); } catch(e) {}
      });

      // Participant connected
      GC.lc.on(RE.ParticipantConnected || 'participantConnected', function(p) {
        GC.participants.set(p.identity, { name: p.name || p.identity, speaking: false, muted: false, quality: 0, audioLevel: 0 });
        renderParticipants();
        if (state.ws && state.ws.readyState === 1) {
          state.ws.send(JSON.stringify({ type: 'group-call:join', groupId: GC.groupId }));
        }
      });

      // Participant disconnected
      GC.lc.on(RE.ParticipantDisconnected || 'participantDisconnected', function(p) {
        GC.participants.delete(p.identity);
        renderParticipants();
      });

      // Active speakers
      GC.lc.on(RE.ActiveSpeakersChanged || 'activeSpeakersChanged', function(speakers) {
        // Reset all speaking
        for (const [id, info] of GC.participants) { info.speaking = false; }
        if (speakers) {
          speakers.forEach(function(sp) {
            const info = GC.participants.get(sp.identity);
            if (info) { info.speaking = true; info.audioLevel = sp.audioLevel || 0; }
          });
        }
        // Local
        if (GC.lc.localParticipant && GC.lc.localParticipant.isSpeaking) {
          const localInfo = GC.participants.get('self');
          if (localInfo) { localInfo.speaking = true; localInfo.audioLevel = GC.lc.localParticipant.audioLevel || 0; }
        }
        renderParticipants();
      });

      // Track muted/unmuted
      GC.lc.on(RE.TrackMuted || 'trackMuted', function(pub, participant) {
        const info = GC.participants.get(participant.identity);
        if (info && pub && pub.kind === 'audio') { info.muted = true; renderParticipants(); }
      });
      GC.lc.on(RE.TrackUnmuted || 'trackUnmuted', function(pub, participant) {
        const info = GC.participants.get(participant.identity);
        if (info && pub && pub.kind === 'audio') { info.muted = false; renderParticipants(); }
      });

      // Connection quality
      GC.lc.on(RE.ConnectionQualityChanged || 'connectionQualityChanged', function(quality, participant) {
        const info = GC.participants.get(participant.identity);
        if (info) {
          info.quality = (typeof quality === 'number') ? quality : (quality === 'excellent' ? 0 : quality === 'good' ? 1 : quality === 'poor' ? 2 : 3);
          renderParticipants();
        }
      });

      // Reconnecting
      GC.lc.on(RE.Reconnecting || 'reconnecting', function() {
        // Show reconnecting state
      });
      GC.lc.on(RE.Reconnected || 'reconnected', function() {
        // Hide reconnecting state
      });

      // Disconnected
      GC.lc.on(RE.Disconnected || 'disconnected', function() {
        if (GC.active) endGroupCall(false);
      });

      await GC.lc.connect(wsUrl, token, { websocketTimeout: 15000, peerConnectionTimeout: 30000 });

      // Enable microphone
      try { await GC.lc.localParticipant.setMicrophoneEnabled(true); } catch (e) { toast('دسترسی به میکروفون ممکن نشد'); }

      // Add self to participants
      const selfName = state.me.displayName || state.me.username;
      GC.participants.set(state.me.username, { name: selfName, speaking: false, muted: false, quality: 0, audioLevel: 0 });

      // Start timer
      GC.startTime = Date.now();
      if (GC.timerInterval) clearInterval(GC.timerInterval);
      GC.timerInterval = setInterval(updateGroupTimer, 1000);

      // Show overlay
      showGroupCallOverlay();
      startGroupSpeakingAnimation();

      // Vibration
      vibrate(100);

    } catch (e) {
      toast('اتصال به تماس گروهی برقرار نشد');
      endGroupCall(false);
    }
  }

  function updateGroupTimer() {
    if (!GC.startTime) return;
    const ms = Date.now() - GC.startTime;
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    const str = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    const timer = document.getElementById('gc-timer');
    if (timer) timer.textContent = str;
  }

  // ===== Render participants =====
  function renderParticipants() {
    const container = document.getElementById('gc-participants');
    if (!container) return;

    // Sort: speaking first, then by name
    const sorted = Array.from(GC.participants.entries()).sort(function(a, b) {
      if (a[1].speaking && !b[1].speaking) return -1;
      if (!a[1].speaking && b[1].speaking) return 1;
      return (a[1].name || '').localeCompare(b[1].name || '');
    });

    // Reuse existing DOM if possible, rebuild for simplicity
    container.innerHTML = '';
    sorted.forEach(function([id, info]) {
      const div = document.createElement('div');
      div.className = 'gc-participant' + (info.speaking ? ' speaking' : '') + (info.muted ? ' muted' : '');
      div.setAttribute('data-id', id);

      const av = document.createElement('div');
      av.className = 'gc-av';
      av.textContent = (info.name || id).slice(0, 1).toUpperCase();
      if (info.speaking) av.style.boxShadow = '0 0 0 3px color-mix(in srgb, var(--tg-success) 40%, transparent)';

      const mute = document.createElement('div');
      mute.className = 'gc-mute';
      mute.innerHTML = '<i data-lucide="mic-off" class="icon"></i>';
      av.appendChild(mute);

      const name = document.createElement('div');
      name.className = 'gc-name';
      name.textContent = info.name || id;

      // Admin context menu
      if (GC.isAdmin && id !== state.me.username) {
        div.style.cursor = 'pointer';
        div.onclick = function(e) {
          e.stopPropagation();
          showParticipantMenu(id, e);
        };
      }

      div.appendChild(av);
      div.appendChild(name);
      container.appendChild(div);
    });

    if (typeof applyIcons === 'function') { try { applyIcons(container); } catch(e) {} }

    // Update banner count
    updateBannerCount();
  }

  function updateBannerCount() {
    const sub = document.getElementById('gcb-sub');
    if (sub) sub.textContent = GC.participants.size + ' نفر';
  }

  // ===== Speaking animation =====
  function startGroupSpeakingAnimation() {
    if (GC.rafId) return;
    const tick = function() {
      if (!GC.active) { GC.rafId = null; return; }
      try {
        // Update audio levels from LiveKit
        if (GC.lc && GC.lc.remoteParticipants) {
          for (const [id, p] of GC.lc.remoteParticipants) {
            const info = GC.participants.get(id);
            if (info) {
              info.speaking = p.isSpeaking;
              info.audioLevel = p.audioLevel || 0;
              info.muted = p.isMicrophoneEnabled === false;
            }
          }
        }
        if (GC.lc && GC.lc.localParticipant) {
          const localInfo = GC.participants.get(state.me.username);
          if (localInfo) {
            localInfo.speaking = GC.lc.localParticipant.isSpeaking;
            localInfo.audioLevel = GC.lc.localParticipant.audioLevel || 0;
            localInfo.muted = !GC.lc.localParticipant.isMicrophoneEnabled;
          }
        }
        renderParticipants();
      } catch (e) {}
      GC.rafId = requestAnimationFrame(tick);
    };
    GC.rafId = requestAnimationFrame(tick);
  }

  function stopGroupSpeakingAnimation() {
    if (GC.rafId) { cancelAnimationFrame(GC.rafId); GC.rafId = null; }
  }

  // ===== Show overlay =====
  function showGroupCallOverlay() {
    const overlay = document.getElementById('group-call-overlay');
    if (overlay) {
      overlay.classList.remove('hidden');
      overlay.classList.add('call-state-connected');
    }
    const gcSub = document.getElementById('gc-sub');
    if (gcSub) gcSub.textContent = GC.groupName || 'چت صوتی گروهی';
    renderParticipants();
  }

  function hideGroupCallOverlay() {
    const overlay = document.getElementById('group-call-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.classList.remove('call-state-connected', 'call-state-ringing', 'call-state-reconnecting');
    }
  }

  // ===== End group call =====
  function endGroupCall(notify) {
    if (!GC.active) return;
    const groupId = GC.groupId;
    stopGroupSpeakingAnimation();
    if (GC.timerInterval) { clearInterval(GC.timerInterval); GC.timerInterval = null; }

    // Leave via WS
    if (notify && state.ws && state.ws.readyState === 1) {
      state.ws.send(JSON.stringify({ type: 'group-call:leave', groupId }));
    }

    // Disconnect LiveKit
    if (GC.lc) {
      try { GC.lc.disconnect(); } catch(e) {}
      GC.lc = null;
    }

    // Remove audio elements
    document.querySelectorAll('[data-gc-audio]').forEach(function(el) { el.remove(); });

    GC.active = false;
    GC.groupId = null;
    GC.groupName = '';
    GC.isAdmin = false;
    GC.participants.clear();
    GC.startTime = null;

    hideGroupCallOverlay();
    hideGroupCallBanner();

    // Restore conv-call button if in DM
    if (typeof updateGroupCallButton === 'function') updateGroupCallButton();
  }

  // ===== Admin: participant context menu =====
  function showParticipantMenu(identity, event) {
    // Remove existing
    const existing = document.querySelector('.gc-ctx-menu');
    if (existing) existing.remove();

    const menu = document.createElement('div');
    menu.className = 'gc-ctx-menu';
    menu.style.left = (event.clientX || 100) + 'px';
    menu.style.top = (event.clientY || 100) + 'px';

    const muteBtn = document.createElement('button');
    muteBtn.textContent = 'میوت';
    muteBtn.onclick = function() {
      menu.remove();
      muteParticipant(identity, true);
    };
    menu.appendChild(muteBtn);

    const unmuteBtn = document.createElement('button');
    unmuteBtn.textContent = 'آنمیوت';
    unmuteBtn.onclick = function() {
      menu.remove();
      muteParticipant(identity, false);
    };
    menu.appendChild(unmuteBtn);

    const kickBtn = document.createElement('button');
    kickBtn.textContent = 'حذف از تماس';
    kickBtn.className = 'danger';
    kickBtn.onclick = function() {
      menu.remove();
      if (confirm('آیا می‌خواهید ' + identity + ' را از تماس حذف کنید؟')) {
        kickParticipant(identity);
      }
    };
    menu.appendChild(kickBtn);

    // Volume slider
    const volDiv = document.createElement('div');
    volDiv.className = 'gc-volume-popup';
    volDiv.style.left = (event.clientX || 100) + 'px';
    volDiv.style.top = ((event.clientY || 100) + 40) + 'px';
    volDiv.innerHTML = '<label>حجم صدا</label><input type="range" min="0" max="1" step="0.05" value="' + (GC.volumeLevels[identity] != null ? GC.volumeLevels[identity] : 1) + '">';
    const slider = volDiv.querySelector('input');
    slider.oninput = function() {
      const vol = parseFloat(slider.value);
      GC.volumeLevels[identity] = vol;
      document.querySelectorAll('[data-gc-audio="' + identity + '"]').forEach(function(el) { el.volume = vol; });
    };
    document.body.appendChild(volDiv);
    // Close volume popup on click outside
    setTimeout(function() {
      document.addEventListener('click', function closeVol(e) {
        if (!volDiv.contains(e.target)) { volDiv.remove(); document.removeEventListener('click', closeVol); }
      });
    }, 10);

    document.body.appendChild(menu);
    // Close menu on click outside
    setTimeout(function() {
      document.addEventListener('click', function closeMenu(e) {
        if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', closeMenu); }
      });
    }, 10);
  }

  async function muteParticipant(targetUsername, muted) {
    const groupId = GC.groupId;
    try {
      const r = await api('/api/calls/group/mute', { method: 'POST', body: JSON.stringify({ groupId, targetUsername, muted }) });
      if (!r.ok) {
        const d = await r.json().catch(function() { return {}; });
        toast(d.error || 'خطا در میوت کردن');
      }
    } catch (e) {
      toast('خطا در میوت کردن');
    }
  }

  async function kickParticipant(targetUsername) {
    const groupId = GC.groupId;
    try {
      const r = await api('/api/calls/group/kick', { method: 'POST', body: JSON.stringify({ groupId, targetUsername }) });
      if (!r.ok) {
        const d = await r.json().catch(function() { return {}; });
        toast(d.error || 'خطا در حذف شرکت‌کننده');
      } else {
        // Remove from local participants
        GC.participants.delete(targetUsername);
        renderParticipants();
      }
    } catch (e) {
      toast('خطا در حذف شرکت‌کننده');
    }
  }

  async function endGroupCallForAll() {
    if (!confirm('آیا می‌خواهید تماس را برای همه پایان دهید؟')) return;
    const groupId = GC.groupId;
    try {
      const r = await api('/api/calls/group/end', { method: 'POST', body: JSON.stringify({ groupId }) });
      if (!r.ok) {
        const d = await r.json().catch(function() { return {}; });
        toast(d.error || 'خطا در پایان تماس');
      }
    } catch (e) {
      toast('خطا در پایان تماس');
    }
    endGroupCall(false);
  }

  // ===== WebSocket event handlers =====
  function handleGroupCallWS(d) {
    if (!d || !d.type) return;
    switch (d.type) {
      case 'group-call:started':
        if (d.groupId && d.groupId !== GC.groupId) {
          showGroupCallBanner(d.groupId, 1, [d.startedByName || d.startedBy]);
        }
        break;
      case 'group-call:participants':
        if (d.groupId === GC.groupId) {
          // Update participant count
          const sub = document.getElementById('gcb-sub');
          if (sub) sub.textContent = (d.count || 0) + ' نفر';
        } else {
          showGroupCallBanner(d.groupId, d.count, d.participants);
        }
        break;
      case 'group-call:ended':
        if (d.groupId === GC.groupId) {
          if (GC.active) {
            toast('تماس گروهی پایان یافت');
            endGroupCall(false);
          }
        } else {
          hideGroupCallBanner();
        }
        break;
      case 'group-call:joined':
        // Already handled by LiveKit participant connected
        break;
    }
  }

  // ===== Wire up group call button =====
  function wireGroupCallButton() {
    const btn = document.getElementById('conv-group-call');
    if (!btn) return;
    btn.onclick = function(e) {
      e.stopPropagation();
      if (!state || !state.room || !state.room.startsWith('group:')) {
        toast('ابتدا یک گروه را باز کنید');
        return;
      }
      if (GC.active) {
        // Already in call, show overlay
        const overlay = document.getElementById('group-call-overlay');
        if (overlay) overlay.classList.remove('hidden');
        return;
      }
      if (window.CALL && CALL.active) {
        toast('شما در یک تماس دیگر هستید');
        return;
      }
      startGroupCall();
    };
  }

  // ===== Wire up admin bar =====
  function wireAdminBar() {
    const endAllBtn = document.getElementById('gc-end-all');
    if (endAllBtn) {
      endAllBtn.onclick = function(e) {
        e.stopPropagation();
        endGroupCallForAll();
      };
    }
    const leaveBtn = document.getElementById('gc-leave');
    if (leaveBtn) {
      leaveBtn.onclick = function(e) {
        e.stopPropagation();
        endGroupCall(true);
      };
    }
    const micBtn = document.getElementById('gc-toggle-mic');
    if (micBtn) {
      micBtn.onclick = function(e) {
        e.stopPropagation();
        if (GC.lc && GC.lc.localParticipant) {
          const currentlyMuted = !GC.lc.localParticipant.isMicrophoneEnabled;
          GC.lc.localParticipant.setMicrophoneEnabled(currentlyMuted).catch(function() {});
          micBtn.classList.toggle('muted', !currentlyMuted);
        }
      };
    }
    const speakerBtn = document.getElementById('gc-toggle-speaker');
    if (speakerBtn) {
      speakerBtn.onclick = function(e) {
        e.stopPropagation();
        // Toggle all remote audio
        document.querySelectorAll('[data-gc-audio]').forEach(function(el) {
          el.muted = !el.muted;
        });
        speakerBtn.classList.toggle('muted');
      };
    }
    const joinBtn = document.getElementById('gcb-join');
    if (joinBtn) {
      joinBtn.onclick = function(e) {
        e.stopPropagation();
        const banner = document.getElementById('group-call-banner');
        const groupId = banner ? banner.getAttribute('data-group-id') : null;
        if (groupId) joinGroupCall(groupId);
      };
    }
  }

  // ===== Hook into app's room rendering =====
  // Override renderConvHeader or similar to show/hide group call button
  const origRenderConv = window.renderConvHeader;
  if (typeof origRenderConv === 'function') {
    window.renderConvHeader = function() {
      origRenderConv();
      updateGroupCallButton();
      // Check for active group call
      if (isGroupRoom()) {
        const groupId = currentGroupId();
        // Could fetch active call status here
      }
    };
  }

  // Hook into WebSocket handler
  const origHandleWS = window.handleWS;
  if (typeof origHandleWS === 'function') {
    window.handleWS = function(d) {
      origHandleWS(d);
      if (d && d.type && d.type.startsWith('group-call:')) {
        handleGroupCallWS(d);
      }
    };
  }

  // Hook into initCalls or DOM ready
  function initGroupCall() {
    wireGroupCallButton();
    wireAdminBar();
    // Check if admin bar should be shown
    if (GC.isAdmin) {
      const adminBar = document.getElementById('gc-admin-bar');
      if (adminBar) adminBar.style.display = 'block';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(initGroupCall, 100); });
  } else {
    setTimeout(initGroupCall, 100);
  }

  // Expose for tests
  window.VXGroupCall = {
    startGroupCall: startGroupCall,
    joinGroupCall: joinGroupCall,
    endGroupCall: endGroupCall,
    GC: GC
  };
})();
