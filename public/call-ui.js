/* ---------- Call UI Pro: Telegram-like enhancements ---------- */
/* Only transform & opacity animations; respects prefers-reduced-motion */

(function() {
  'use strict';

  let _callSpeakRAF = null;
  let _callQualityTimer = null;
  let _callVibrated = false;

  function _vibrate(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  }

  function enhanceCallUI() {
    // Add speaking ring to active avatar
    const activeWrap = document.querySelector('#call-active .call-avatar-wrap');
    if (activeWrap && !document.getElementById('call-active-ring')) {
      const ring = document.createElement('div');
      ring.id = 'call-active-ring';
      ring.className = 'call-speaking-ring';
      ring.setAttribute('aria-hidden', 'true');
      activeWrap.insertBefore(ring, activeWrap.firstChild);
    }
    // Add mute badge to active avatar
    const activeAvatar = document.getElementById('call-active-avatar');
    if (activeAvatar && activeAvatar.parentElement && !document.getElementById('call-active-mute')) {
      const badge = document.createElement('div');
      badge.id = 'call-active-mute';
      badge.className = 'call-mute-badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.innerHTML = '<i data-lucide="mic-off" class="icon"></i>';
      activeAvatar.parentElement.appendChild(badge);
    }
    // Add quality row to active info
    const activeInfo = document.querySelector('#call-active .call-info');
    if (activeInfo && !document.getElementById('call-active-quality')) {
      const row = document.createElement('div');
      row.id = 'call-active-quality';
      row.className = 'call-quality-row';
      row.setAttribute('aria-hidden', 'true');
      row.innerHTML = '<div class="call-quality-bars" id="call-active-bars"><span></span><span></span><span></span><span></span></div><span class="call-ping" id="call-active-ping"></span>';
      activeInfo.appendChild(row);
      const weak = document.createElement('div');
      weak.id = 'call-active-weak';
      weak.className = 'call-weak-badge';
      weak.textContent = 'اتصال ضعیف';
      activeInfo.appendChild(weak);
      const recon = document.createElement('div');
      recon.id = 'call-active-reconnecting';
      recon.className = 'call-reconnecting';
      recon.innerHTML = '<span class="spinner"></span> در حال اتصال مجدد…';
      activeInfo.appendChild(recon);
    }
    // Add speaking ring to incoming avatar
    const incWrap = document.querySelector('#call-incoming .call-avatar-wrap');
    if (incWrap && !document.getElementById('call-incoming-ring')) {
      const ring = document.createElement('div');
      ring.id = 'call-incoming-ring';
      ring.className = 'call-speaking-ring';
      ring.setAttribute('aria-hidden', 'true');
      incWrap.insertBefore(ring, incWrap.firstChild);
    }
    // Minibar quality indicator
    const mbInfo = document.querySelector('#call-minibar .call-minibar-info');
    if (mbInfo && !document.getElementById('call-minibar-quality')) {
      const meta = document.createElement('div');
      meta.id = 'call-minibar-meta';
      meta.className = 'call-minibar-meta';
      meta.innerHTML = '<div class="call-minibar-quality" id="call-minibar-quality"><span></span><span></span><span></span><span></span></div>';
      mbInfo.appendChild(meta);
    }
    if (typeof applyIcons === 'function') { try { applyIcons(document.body); } catch(e) {} }
  }

  function startSpeakingAnimation() {
    if (_callSpeakRAF) return;
    const ring = document.getElementById('call-active-ring');
    const avatar = document.getElementById('call-active-avatar');
    if (!ring || !avatar) return;
    let level = 0;
    const tick = function() {
      if (!window.CALL || !CALL.active) { _callSpeakRAF = null; return; }
      try {
        const lc = CALL.lc;
        let audioLevel = 0;
        let isSpeaking = false;
        if (lc && lc.remoteParticipants) {
          for (const [, p] of lc.remoteParticipants) {
            if (p.isSpeaking) { isSpeaking = true; audioLevel = Math.max(audioLevel, p.audioLevel || 0); }
          }
        }
        if (lc && lc.localParticipant && lc.localParticipant.isSpeaking) {
          isSpeaking = true;
          audioLevel = Math.max(audioLevel, lc.localParticipant.audioLevel || 0);
        }
        const target = isSpeaking ? Math.min(1, audioLevel * 3 + 0.15) : 0;
        level += (target - level) * 0.15;
        const scale = 1 + level * 0.12;
        ring.style.transform = 'scale(' + scale.toFixed(3) + ')';
        ring.style.opacity = (0.3 + level * 0.5).toFixed(3);
        if (isSpeaking) ring.classList.add('active'); else ring.classList.remove('active');
        avatar.style.transform = 'scale(' + (1 + level * 0.03).toFixed(3) + ')';
      } catch (e) {}
      _callSpeakRAF = requestAnimationFrame(tick);
    };
    _callSpeakRAF = requestAnimationFrame(tick);
  }

  function stopSpeakingAnimation() {
    if (_callSpeakRAF) { cancelAnimationFrame(_callSpeakRAF); _callSpeakRAF = null; }
    const ring = document.getElementById('call-active-ring');
    if (ring) { ring.style.transform = ''; ring.style.opacity = ''; ring.classList.remove('active'); }
    const avatar = document.getElementById('call-active-avatar');
    if (avatar) avatar.style.transform = '';
  }

  function updateCallQuality(quality, pingMs) {
    const bars = document.getElementById('call-active-bars');
    const pingEl = document.getElementById('call-active-ping');
    const weak = document.getElementById('call-active-weak');
    const mbQ = document.getElementById('call-minibar-quality');
    let cls = 'q-lost';
    if (quality === 0 || quality === 'excellent') cls = 'q-excellent';
    else if (quality === 1 || quality === 'good') cls = 'q-good';
    else if (quality === 2 || quality === 'poor') cls = 'q-poor';
    else cls = 'q-lost';
    if (bars) bars.className = 'call-quality-bars ' + cls;
    if (mbQ) mbQ.className = 'call-minibar-quality ' + cls;
    if (pingEl) pingEl.textContent = (pingMs != null) ? (pingMs + ' ms') : '';
    if (weak) {
      const isWeak = (quality === 2 || quality === 'poor' || quality === 3 || quality === 'lost') || (pingMs != null && pingMs > 300);
      weak.classList.toggle('visible', isWeak);
    }
  }

  function showMuteBadge(show) {
    const badge = document.getElementById('call-active-mute');
    if (badge) badge.classList.toggle('visible', !!show);
  }

  function showReconnecting(show) {
    const el = document.getElementById('call-active-reconnecting');
    if (el) el.classList.toggle('visible', !!show);
    const overlay = document.getElementById('call-active');
    if (overlay) overlay.classList.toggle('call-state-reconnecting', !!show);
  }

  function showAudioUnlock() {
    const old = document.getElementById('call-audio-unlock-btn');
    if (old) old.remove();
    const btn = document.createElement('button');
    btn.id = 'call-audio-unlock-btn';
    btn.className = 'call-audio-unlock';
    btn.textContent = 'برای شنیدن صدا ضربه بزنید';
    btn.onclick = function(e) {
      e.stopPropagation();
      try { if (window.CALL && CALL.lc && typeof CALL.lc.startAudio === 'function') CALL.lc.startAudio().then(function() { btn.remove(); }).catch(function() { btn.remove(); }); else btn.remove(); } catch (_) { try { btn.remove(); } catch(__){} }
    };
    const host = document.querySelector('#call-active .call-info') || document.getElementById('call-active') || document.body;
    host.appendChild(btn);
  }

  function hideAudioUnlock() {
    const btn = document.getElementById('call-audio-unlock-btn');
    if (btn) btn.remove();
  }

  function _measurePing() {
    try {
      const lc = window.CALL && CALL.lc;
      if (!lc || !lc.engine || !lc.engine.pcManager) return;
      const mgr = lc.engine.pcManager;
      const transports = [mgr.subscriber, mgr.publisher].filter(Boolean);
      if (transports.length === 0) return;
      const t = transports[0];
      if (typeof t.getStats !== 'function') return;
      t.getStats().then(function(stats) {
        if (!stats) return;
        let rtt = null;
        stats.forEach(function(report) {
          if (report.type === 'candidate-pair' && report.state === 'succeeded' && typeof report.currentRoundTripTime === 'number') {
            rtt = Math.round(report.currentRoundTripTime * 1000);
          }
        });
        if (rtt != null) {
          let q = 0;
          try {
            if (lc.remoteParticipants && lc.remoteParticipants.size > 0) {
              const rp = Array.from(lc.remoteParticipants.values())[0];
              q = (rp && typeof rp.connectionQuality === 'number') ? rp.connectionQuality : 0;
            }
          } catch (e) {}
          updateCallQuality(q, rtt);
        }
      }).catch(function() {});
    } catch (e) {}
  }

  function startCallQualityLoop() {
    if (_callQualityTimer) return;
    _callQualityTimer = setInterval(function() {
      if (!window.CALL || !CALL.active) { stopCallQualityLoop(); return; }
      _measurePing();
    }, 2000);
    _measurePing();
  }

  function stopCallQualityLoop() {
    if (_callQualityTimer) { clearInterval(_callQualityTimer); _callQualityTimer = null; }
  }

  function _vibrate(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  }

  // Auto-enhance on DOM ready
  function _init() {
    try { enhanceCallUI(); } catch (e) {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _init);
  } else {
    _init();
  }

  // Expose globally for app.js integration
  window.CallUIPro = {
    enhanceCallUI: enhanceCallUI,
    startSpeakingAnimation: startSpeakingAnimation,
    stopSpeakingAnimation: stopSpeakingAnimation,
    updateCallQuality: updateCallQuality,
    showMuteBadge: showMuteBadge,
    showReconnecting: showReconnecting,
    showAudioUnlock: showAudioUnlock,
    hideAudioUnlock: hideAudioUnlock,
    startCallQualityLoop: startCallQualityLoop,
    stopCallQualityLoop: stopCallQualityLoop,
    vibrate: _vibrate
  };
})();
