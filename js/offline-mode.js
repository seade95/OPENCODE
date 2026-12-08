// ===== EduVerse Offline Mode Manager =====
// Provides: offline banner, auto-sync on reconnect, manual sync,
// login queue for offline use, and seamless offline/online transitions.
// Works across all pages via service worker cached assets + localStorage data.

(function() {
  'use strict';

  var _isOnline = navigator.onLine;
  var _isSyncing = false;
  var _banner = null;
  var _bannerShown = false;

  // ===== Banner UI =====
  function createBanner() {
    if (_banner) return _banner;
    var el = document.createElement('div');
    el.id = 'eduverse-offline-banner';
    el.style.cssText =
      'position:fixed;top:0;left:0;right:0;z-index:100000;' +
      'padding:8px 16px;font-size:13px;font-family:Inter,system-ui,sans-serif;' +
      'display:flex;align-items:center;justify-content:space-between;' +
      'color:#fff;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,0.15);' +
      'transition:transform 0.3s ease;transform:translateY(-100%);';
    el.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;">' +
      '<i class="fas fa-plug" style="font-size:12px;"></i>' +
      '<span id="eduverse-offline-text">You are offline — working locally</span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;">' +
      '<span id="eduverse-sync-status" style="font-size:11px;opacity:0.9;"></span>' +
      '<button id="eduverse-sync-btn" style="background:rgba(255,255,255,0.2);border:none;color:#fff;padding:4px 10px;border-radius:4px;font-size:12px;cursor:pointer;font-weight:600;">Sync Now</button>' +
      '<button id="eduverse-banner-close" style="background:transparent;border:none;color:#fff;opacity:0.7;font-size:14px;cursor:pointer;padding:0 4px;">&times;</button>' +
      '</div>';
    document.body.appendChild(el);

    document.getElementById('eduverse-sync-btn').addEventListener('click', function() {
      triggerManualSync();
    });
    document.getElementById('eduverse-banner-close').addEventListener('click', function() {
      hideBanner();
    });

    return el;
  }

  function showBanner(text, syncing) {
    if (!_banner) _banner = createBanner();
    var textEl = document.getElementById('eduverse-offline-text');
    var statusEl = document.getElementById('eduverse-sync-status');
    var btn = document.getElementById('eduverse-sync-btn');
    if (textEl) textEl.textContent = text;
    if (statusEl) statusEl.textContent = syncing ? 'Syncing…' : '';
    if (btn) btn.style.display = syncing ? 'none' : 'inline-block';
    _banner.style.transform = 'translateY(0)';
    _bannerShown = true;
    if (!_isOnline) _banner.style.background = 'linear-gradient(135deg,#f59e0b,#d97706)';
    else _banner.style.background = 'linear-gradient(135deg,#1a3a5c,#0f2440)';
  }

  function hideBanner() {
    if (_banner) {
      _banner.style.transform = 'translateY(-100%)';
      _bannerShown = false;
    }
  }

  // ===== Offline State =====
  function setOnline() {
    _isOnline = true;
    if (_bannerShown) {
      document.getElementById('eduverse-offline-text').textContent = 'Back online — syncing data…';
      document.getElementById('eduverse-sync-status').textContent = 'Syncing…';
      document.getElementById('eduverse-sync-btn').style.display = 'none';
      _banner.style.background = 'linear-gradient(135deg,#1a3a5c,#0f2440)';
    }
    triggerAutoSync();
  }

  function setOffline() {
    _isOnline = false;
    showBanner('You are offline — working locally', false);
  }

  // ===== Auto Sync =====
  function triggerAutoSync() {
    if (_isSyncing) return;
    _isSyncing = true;

    // 1. Sync offline write queue via firestore-adapter
    if (typeof syncOfflineQueue === 'function') {
      syncOfflineQueue();
    }

    // 2. Trigger backup sync via offline-sync
    if (typeof triggerSync === 'function') {
      triggerSync();
    }

    // 3. Broadcast sync event to other tabs
    if (typeof window.triggerCrossTabSync === 'function') {
      window.triggerCrossTabSync();
    }

    // 4. Save backup snapshot
    if (typeof saveBackupSnapshot === 'function') {
      saveBackupSnapshot();
    }

    // 5. Reload data after a short delay to let syncs complete
    setTimeout(function() {
      _isSyncing = false;
      if (_bannerShown) {
        document.getElementById('eduverse-sync-status').textContent = 'Synced';
        document.getElementById('eduverse-sync-btn').style.display = 'inline-block';
        setTimeout(hideBanner, 1500);
      }
      // Reload current data view
      if (typeof loadData === 'function') {
        try { loadData(); } catch(e) {}
      }
      if (typeof renderCurrentView === 'function') {
        try { renderCurrentView(); } catch(e) {}
      }
    }, 1500);
  }

  function triggerManualSync() {
    if (_isSyncing) return;
    _isSyncing = true;
    var statusEl = document.getElementById('eduverse-sync-status');
    var btn = document.getElementById('eduverse-sync-btn');
    if (statusEl) statusEl.textContent = 'Syncing…';
    if (btn) btn.style.display = 'none';

    if (typeof syncOfflineQueue === 'function') syncOfflineQueue();
    if (typeof triggerSync === 'function') triggerSync();
    if (typeof saveBackupSnapshot === 'function') saveBackupSnapshot();
    if (typeof window.triggerCrossTabSync === 'function') window.triggerCrossTabSync();

    setTimeout(function() {
      _isSyncing = false;
      if (statusEl) statusEl.textContent = 'Synced';
      if (btn) btn.style.display = 'inline-block';
      setTimeout(hideBanner, 1500);
    }, 1500);
  }

  // ===== Offline Login Queue =====
  // When offline and user submits login, queue it for when they come back online
  var _offlineLoginQueue = [];
  function queueOfflineLogin(email, password, role, schoolId) {
    try {
      var raw = localStorage.getItem('eduverse_offline_logins') || '[]';
      var arr = JSON.parse(raw);
      arr.push({ email: email, password: password, role: role || 'admin', schoolId: schoolId || '', ts: Date.now() });
      localStorage.setItem('eduverse_offline_logins', JSON.stringify(arr));
    } catch(e) {}
  }

  function processOfflineLogins() {
    try {
      var raw = localStorage.getItem('eduverse_offline_logins');
      if (!raw) return;
      var arr = JSON.parse(raw);
      if (!arr || arr.length === 0) return;
      var remaining = [];
      arr.forEach(function(item) {
        if (EduVerseAuth && typeof EduVerseAuth.login === 'function') {
          EduVerseAuth.login(item.email, item.password, item.role);
        }
        if (item.schoolId) {
          try { localStorage.setItem('activeTenant', item.schoolId); localStorage.setItem('activeTenantKey', 'schoolData_' + item.schoolId); } catch(e) {}
        }
      });
      localStorage.removeItem('eduverse_offline_logins');
    } catch(e) {}
  }

  // ===== Initialization =====
  function init() {
    // Set initial state
    if (!_isOnline) setOffline();

    // Listen for online/offline events
    window.addEventListener('online', function() {
      _isOnline = true;
      setOnline();
    });
    window.addEventListener('offline', function() {
      _isOnline = false;
      setOffline();
    });

    // Process any queued offline logins when we come back online
    window.addEventListener('online', function() {
      setTimeout(processOfflineLogins, 1000);
    });

    // Show banner immediately if offline
    if (!_isOnline) {
      setTimeout(showBanner, 500);
    }
  }

  // Expose public API
  window.EduVerseOffline = {
    isOnline: function() { return _isOnline; },
    isSyncing: function() { return _isSyncing; },
    showBanner: showBanner,
    hideBanner: hideBanner,
    triggerSync: triggerManualSync,
    queueOfflineLogin: queueOfflineLogin,
    processOfflineLogins: processOfflineLogins
  };

  // Auto-init
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();