/* ---------- Call UI Pro wiring (loaded after app.js) ---------- */
(function() {
  'use strict';
  function cui() { return window.CallUIPro || {}; }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch(e) {} }

  // Wait for app.js functions to be available
  function wire() {
    if (typeof endCall !== 'function') { setTimeout(wire, 100); return; }

    // Enhance initCallUI
    if (typeof initCallUI === 'function') {
      const orig = initCallUI;
      initCallUI = function() {
        orig();
        if (cui().enhanceCallUI) cui().enhanceCallUI();
      };
    }

    // Wrap connectLiveKit to wire LiveKit events
    if (typeof connectLiveKit === 'function') {
      const orig = connectLiveKit;
      connectLiveKit = async function(room, token, serverUrl) {
        if (cui().enhanceCallUI) cui().enhanceCallUI();
        const result = await orig(room, token, serverUrl);
        try {
          const lc = (typeof CALL !== 'undefined') ? CALL.lc : null;
          if (lc) {
            const RE = (window.LivekitClient || window.LiveKit || {}).RoomEvent || {};
            const on = function(ev, fn) { try { lc.on(ev, fn); } catch(e) {} };
            on(RE.TrackMuted || 'trackMuted', function(pub, participant) {
              try { if (participant && lc.remoteParticipants && lc.remoteParticipants.has(participant.identity)) { if (cui().showMuteBadge) cui().showMuteBadge(true); } } catch(e) {}
            });
            on(RE.TrackUnmuted || 'trackUnmuted', function(pub, participant) {
              try { if (participant && lc.remoteParticipants && lc.remoteParticipants.has(participant.identity)) { if (cui().showMuteBadge) cui().showMuteBadge(false); } } catch(e) {}
            });
            on(RE.Reconnecting || 'reconnecting', function() {
              if (cui().showReconnecting) cui().showReconnecting(true);
              const o = document.getElementById('call-active'); if (o) o.classList.add('call-state-reconnecting');
            });
            on(RE.Reconnected || 'reconnected', function() {
              if (cui().showReconnecting) cui().showReconnecting(false);
              const o = document.getElementById('call-active'); if (o) o.classList.remove('call-state-reconnecting');
            });
            on(RE.ConnectionQualityChanged || 'connectionQualityChanged', function(quality) {
              try {
                const q = (typeof quality === 'number') ? quality : (quality === 'excellent' ? 0 : quality === 'good' ? 1 : quality === 'poor' ? 2 : 3);
                if (cui().updateCallQuality) cui().updateCallQuality(q, null);
              } catch(e) {}
            });
            on(RE.ActiveSpeakersChanged || 'activeSpeakersChanged', function(speakers) {
              try {
                if (speakers && speakers.length > 0) {
                  if (typeof setSpeaking === 'function') setSpeaking(speakers[0].identity || speakers[0], true);
                } else {
                  if (typeof setSpeaking === 'function') setSpeaking(null, false);
                }
              } catch(e) {}
            });
            if (cui().startSpeakingAnimation) cui().startSpeakingAnimation();
            if (cui().startCallQualityLoop) cui().startCallQualityLoop();
            if (lc.canPlaybackAudio === false) {
              if (cui().showAudioUnlock) cui().showAudioUnlock();
            } else {
              if (cui().hideAudioUnlock) cui().hideAudioUnlock();
            }
          }
        } catch (e) {}
        return result;
      };
    }

    // Wrap endCall
    if (typeof endCall === 'function') {
      const orig = endCall;
      endCall = function() {
        if (cui().stopSpeakingAnimation) cui().stopSpeakingAnimation();
        if (cui().stopCallQualityLoop) cui().stopCallQualityLoop();
        if (cui().hideAudioUnlock) cui().hideAudioUnlock();
        if (cui().showReconnecting) cui().showReconnecting(false);
        vibrate([50, 50, 50]);
        return orig.apply(this, arguments);
      };
    }

    // Wrap acceptCall
    if (typeof acceptCall === 'function') {
      const orig = acceptCall;
      acceptCall = function() {
        vibrate(100);
        if (cui().enhanceCallUI) cui().enhanceCallUI();
        if (cui().startSpeakingAnimation) cui().startSpeakingAnimation();
        if (cui().startCallQualityLoop) cui().startCallQualityLoop();
        return orig.apply(this, arguments);
      };
    }

    // Wrap showCallingUI
    if (typeof showCallingUI === 'function') {
      const orig = showCallingUI;
      showCallingUI = function(peer) {
        vibrate([200, 100, 200]);
        const result = orig.apply(this, arguments);
        const overlay = document.getElementById('call-outgoing');
        if (overlay) overlay.classList.add('call-state-ringing');
        if (cui().enhanceCallUI) cui().enhanceCallUI();
        return result;
      };
    }

    // Wrap showIncomingCall
    if (typeof showIncomingCall === 'function') {
      const orig = showIncomingCall;
      showIncomingCall = function(room, from, fromName) {
        vibrate([200, 100, 200, 100, 200]);
        const result = orig.apply(this, arguments);
        const overlay = document.getElementById('call-incoming');
        if (overlay) overlay.classList.add('call-state-ringing');
        if (cui().enhanceCallUI) cui().enhanceCallUI();
        return result;
      };
    }

    // Wrap callSetActive
    if (typeof callSetActive === 'function') {
      const orig = callSetActive;
      callSetActive = function(v) {
        orig(v);
        const overlay = document.getElementById('call-active');
        if (overlay && v) {
          overlay.classList.remove('call-state-ringing', 'call-state-reconnecting');
          overlay.classList.add('call-state-connected');
          if (cui().startSpeakingAnimation) cui().startSpeakingAnimation();
          if (cui().startCallQualityLoop) cui().startCallQualityLoop();
          if (cui().hideAudioUnlock) cui().hideAudioUnlock();
          if (window.CALL && CALL.lc && !CALL.lc.canPlaybackAudio && cui().showAudioUnlock) cui().showAudioUnlock();
        }
      };
    }

    // Enhance initCallUI
    if (typeof initCallUI === 'function') {
      const orig = initCallUI;
      initCallUI = function() {
        orig();
        if (cui().enhanceCallUI) cui().enhanceCallUI();
      };
    }

    // Auto-enhance on DOM ready
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function() { try { if (cui().enhanceCallUI) cui().enhanceCallUI(); } catch(e) {} });
    } else {
      try { if (cui().enhanceCallUI) cui().enhanceCallUI(); } catch(e) {}
    }
  }

  // Run wiring when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    // Delay slightly to ensure app.js functions are defined
    setTimeout(wire, 0);
  }
})();
