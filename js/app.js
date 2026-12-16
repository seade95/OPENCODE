document.addEventListener('DOMContentLoaded', function() {
  // Version mismatch → force full page refresh to clear browser cache
  try {
    var ver = typeof APP_VERSION !== 'undefined' ? APP_VERSION : '';
    var cacheKey = 'app_cache_version';
    var storedVer = localStorage.getItem(cacheKey);
    if (ver && storedVer !== ver) {
      localStorage.setItem(cacheKey, ver);
      window.location.reload(true);
      return;
    }
  } catch(e) {}

  // If goHome flag is set, clear it and ALL auth state — show landing page only
  try {
    if (localStorage.getItem('_eduverse_go_home') === '1') {
      localStorage.removeItem('_eduverse_go_home');
      localStorage.removeItem('eduverse_session');
      localStorage.removeItem('eduverseUser');
      localStorage.removeItem('activeTenant');
      localStorage.removeItem('activeTenantKey');
      sessionStorage.removeItem('lastActivity');
      if (typeof currentAdmin !== 'undefined') currentAdmin = null;
      if (typeof currentStudent !== 'undefined') currentStudent = null;
      if (typeof currentTeacher !== 'undefined') currentTeacher = null;
      if (typeof currentParent !== 'undefined') currentParent = null;
      if (typeof window.eduverseUser !== 'undefined') window.eduverseUser = null;
      // Load data before rendering — renderLandingPageSections reads
      // data.schoolName directly (would throw on null data).
      data = loadData();
      // Show landing page, skip everything else
      var lp = document.getElementById('landing-page');
      if (lp) { lp.classList.remove('hidden'); lp.style.display = 'block'; }
      if (typeof initDarkMode === 'function') initDarkMode();
      if (typeof updateLandingStats === 'function') updateLandingStats();
      if (typeof renderLandingPageSections === 'function') { try { renderLandingPageSections(); } catch(e) {} }
      // Do NOT call syncSession, resolveSchoolFromUrl, or auto-route
      return;
    }
  } catch(e) {}

  data = loadData();

  // Route /superadmin path to the standalone super admin page
  var path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/superadmin') {
    window.location.replace('superadmin.html');
    return;
  }

  // Try subdomain-based tenant resolution first (e.g., myschool.yourdomain.com)
  var _detectedUnknownSchool = false;
  if (typeof resolveSchoolFromSubdomain === 'function') {
    var subdomainSchoolId = resolveSchoolFromSubdomain();
    if (subdomainSchoolId) {
      var current = localStorage.getItem('activeTenant');
      if (subdomainSchoolId !== current && typeof switchTenant === 'function') {
        switchTenant(subdomainSchoolId);
        return;
      }
    } else {
      // Check if we're on a subdomain (not www, not apex) but no tenant matched
      var hostParts = window.location.hostname.toLowerCase().split('.');
      if (hostParts.length >= 3 && ['localhost','127.0.0.1'].indexOf(window.location.hostname) === -1 && !/^\d+\.\d+\.\d+\.\d+$/.test(window.location.hostname)) {
        var sub = hostParts[0];
        // Skip reserved slugs (e.g. www, api, admin) and platform name (e.g. eduverse)
        var skip = sub && (['www'].indexOf(sub) !== -1
          || (typeof RESERVED_SLUGS !== 'undefined' && RESERVED_SLUGS.indexOf(sub) !== -1));
        if (!skip) {
          try {
            var _cfg = JSON.parse(localStorage.getItem('eduverse_platform_config') || '{}');
            if (_cfg.platformName && sub === _cfg.platformName.toLowerCase()) skip = true;
          } catch(e) {}
        }
        // Skip if hostname is a known platform hosting domain (not a school subdomain setup)
        if (!skip && window.location.hostname.indexOf('netlify.app') !== -1) skip = true;
        if (!skip && window.location.hostname.indexOf('vercel.app') !== -1) skip = true;
        if (!skip && window.location.hostname.indexOf('github.io') !== -1) skip = true;
        if (!skip && window.location.hostname.indexOf('pages.dev') !== -1) skip = true;
        if (sub && !skip) {
          _detectedUnknownSchool = sub;
        }
      }
    }
  }

  // Resolve school from URL hash/param — overrides existing activeTenant
  if (typeof resolveSchoolFromUrl === 'function') {
    var urlSchoolId = resolveSchoolFromUrl();
    if (urlSchoolId) {
      var current = localStorage.getItem('activeTenant');
      if (urlSchoolId !== current && typeof switchTenant === 'function') {
        switchTenant(urlSchoolId);
        // switchTenant reloads the page — code below won't execute
      }
    }
  }

  // Ensure critical UI elements exist
  if (!document.getElementById('toastContainer')) {
    var tc = document.createElement('div');
    tc.id = 'toastContainer';
    tc.style.cssText = 'position:fixed;top:20px;right:20px;z-index:10000;display:flex;flex-direction:column;gap:8px;';
    document.body.appendChild(tc);
  }

  if (typeof initDarkMode === 'function') initDarkMode();
  if (typeof updateLandingStats === 'function') updateLandingStats();
  if (typeof renderLandingPageSections === 'function') { try { renderLandingPageSections(); } catch(e) {} }

  var overlay = document.getElementById('modalOverlay');
  if (overlay) {
    overlay.addEventListener('click', function(e) {
      if (e.target === this && typeof closeModal === 'function') closeModal();
    });
  }

  if (typeof applyTranslations === 'function') applyTranslations();
  if (typeof initSessionMonitor === 'function') initSessionMonitor();

  // Update navbar with current tenant info
  (function() {
    try {
      var activeTenant = localStorage.getItem('activeTenant');
      if (activeTenant && typeof getTenants === 'function') {
        var tenants = getTenants();
        var tenant = tenants.find(function(t) { return t.id === activeTenant; });
        if (tenant) {
          // Migrate old branding in tenant name
          if (tenant.name && (tenant.name.includes('Demo International School') || tenant.name.includes('OMOLOLA'))) {
            tenant.name = tenant.name.replace(/Demo International School/g, 'EduVerse').replace(/OMOLOLA\s*INTERNATIONAL\s*SCHOOLS?/gi, 'EduVerse Institute of Technology & Management').replace(/OMOLOLA/gi, 'EduVerse');
            try { localStorage.setItem('eduverse_tenants', JSON.stringify(tenants)); } catch(e) {}
          }
          var el = document.getElementById('navSchoolName');
          if (el) el.textContent = tenant.name;
          var ind = document.getElementById('navSchoolIndicator');
          if (ind) { ind.textContent = tenant.name.substring(0, 12); ind.title = tenant.name; }
          document.body.classList.add('tenant-loaded');
        }
      }
    } catch(e) {}
  })();

  // Close EduVerse user dropdown when clicking outside
  document.addEventListener('click', function(ev) {
    var dd = document.getElementById('evUserDropdown');
    if (dd && dd.classList.contains('show') && !ev.target.closest('.ev-user-menu')) {
      dd.classList.remove('show');
    }
  });

  // Show "Unknown School" banner if accessed via unknown subdomain
  if (_detectedUnknownSchool) {
    // Inject keyframe animation once
    if (!document.getElementById('_ueAnimStyle')) {
      var styleEl = document.createElement('style');
      styleEl.id = '_ueAnimStyle';
      styleEl.textContent = '@keyframes slideDown{from{transform:translateY(-100%)}to{transform:translateY(0)}}';
      document.head.appendChild(styleEl);
    }
    var ueContainer = document.createElement('div');
    ueContainer.id = 'unknownSchoolBanner';
    ueContainer.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:linear-gradient(135deg,#667eea,#764ba2);color:#fff;padding:16px 24px;text-align:center;font-family:Inter,system-ui,sans-serif;box-shadow:0 4px 15px rgba(0,0,0,0.2);animation:slideDown 0.3s ease;';
    ueContainer.innerHTML = '<button onclick="dismissUnknownSchoolBanner()" style="position:absolute;top:8px;right:12px;background:none;border:none;color:#fff;font-size:22px;cursor:pointer;opacity:0.8;line-height:1;" title="Dismiss">&times;</button>'
      + '<div style="max-width:600px;margin:0 auto;">'
      + '<h3 style="margin:0 0 4px;font-size:18px;"><i class="fas fa-map-signs"></i> School Not Found</h3>'
      + '<p style="margin:0;font-size:14px;opacity:0.9;">The subdomain <strong style="background:rgba(255,255,255,0.2);padding:2px 8px;border-radius:4px;font-family:monospace;">' + esc(_detectedUnknownSchool) + '</strong> does not match any registered school on EduVerse.</p>'
      + '<p style="margin:8px 0 0;font-size:13px;opacity:0.8;">If you own this school, please contact your super administrator or visit the <a href="' + window.location.origin + '/" style="color:#fbbf24;font-weight:600;text-decoration:underline;">main portal</a>.</p>'
      + '</div>';
    document.body.prepend(ueContainer);
    // Push main content down so banner is visible
    var mainEl = document.querySelector('main, .main-content, #app, .landing-page');
    if (mainEl) mainEl.style.marginTop = '100px';
  }

  // Auto-fill demo credentials on all login forms when demo mode is active
  try {
    if (typeof prefillDemoCredentials === 'function') prefillDemoCredentials();
  } catch(e) {}

  // Route school/portal links (e.g. ?school=slug&portal=teacher or dashboard)
  try {
    if (localStorage.getItem('_eduverse_go_home') !== '1' && !(typeof getSession === 'function' && getSession())) {
      var qp = new URLSearchParams(window.location.search);
      var qSchool = qp.get('school');
      var qPortal = qp.get('portal');
      var qRole = qp.get('role') || qp.get('login');
      var isAdminPage = !!document.getElementById('adminPage');
      if (qSchool && (qPortal === 'dashboard' || qPortal === 'admin') && !isAdminPage) {
        var targetSlug = qSchool;
        try {
          var tList = typeof getTenants === 'function' ? getTenants() : [];
          var tMatch = tList.find(function(t) { return t.slug === qSchool || t.id === qSchool; });
          if (tMatch) {
            localStorage.setItem('activeTenant', tMatch.id);
            localStorage.setItem('activeTenantKey', getTenantDataKey(tMatch.id));
            targetSlug = tMatch.slug || tMatch.id;
          }
        } catch(e) {}
        var demoSuffix = localStorage.getItem('demoMode') === 'true' ? '&demo=1' : '';
        window.location.replace('admin.html?school=' + encodeURIComponent(targetSlug) + demoSuffix);
        return;
      }
      if (qSchool && qPortal) {
        try {
          var tList2 = typeof getTenants === 'function' ? getTenants() : [];
          var tMatch2 = tList2.find(function(t) { return t.slug === qSchool || t.id === qSchool; });
          if (tMatch2) {
            localStorage.setItem('activeTenant', tMatch2.id);
            localStorage.setItem('activeTenantKey', getTenantDataKey(tMatch2.id));
          }
        } catch(e) {}
        qRole = qPortal;
      }
      qRole = qRole || qPortal;
      // Admin authentication lives on login.html only; never render a second login UI here.
      if (qRole === 'admin' && !isAdminPage) {
        window.location.replace('login.html' + (qSchool ? '?school=' + encodeURIComponent(qSchool) : ''));
        return;
      }
      if (qRole) {
        var portalFns = { teacher: 'showTeacherLogin', student: 'showStudentLogin', parent: 'showParentLogin', admission: 'showAdmissionPortal', admin: 'showAdminLogin' };
        var portalFn = portalFns[qRole];
        if (portalFn && typeof window[portalFn] === 'function') window[portalFn]();
        else if (typeof showStudentLogin === 'function') showStudentLogin();
      }
    }
  } catch(e) {}

  // Initialize landing page gallery
  try {
    if (typeof data !== 'undefined' && data && data.gallery && data.gallery.length) {
      var section = document.getElementById('gallerySection');
      if (section) section.style.display = '';
    }
    if (typeof renderGalleryView === 'function') renderGalleryView('landingGalleryView');
  } catch(e) {}

  // Restore session — auto-navigates to the correct portal if logged in
  if (typeof syncSession === 'function') { try { syncSession(); } catch(e) {} }

  // Cross-tab session sync — only reload if same school
  window.addEventListener('storage', function(e) {
    if (e.key === 'eduverse_session') {
      if (!e.newValue) {
        clearSession();
        goHome();
      } else {
        // Check if the new session is for the same school
        try {
          var newSession = JSON.parse(e.newValue);
          var currentTenant = localStorage.getItem('activeTenant') || '';
          var newSchoolId = newSession.schoolId || '';
          if (newSchoolId && currentTenant && newSchoolId === currentTenant) {
            window.location.reload();
          }
          // Different school or no schoolId — ignore
        } catch(err) {
          // Parse error — reload to be safe
          window.location.reload();
        }
      }
    }
  });

  // Listen for hash changes (user navigates to a different school URL)
  // Also re-check subdomain in case hostname changed (edge case for dev)
  window.addEventListener('hashchange', function() {
    if (typeof resolveSchoolFromUrl === 'function') {
      var urlSchoolId = resolveSchoolFromUrl();
      if (urlSchoolId) {
        var current = localStorage.getItem('activeTenant');
        if (urlSchoolId !== current && typeof switchTenant === 'function') {
          switchTenant(urlSchoolId);
        }
      } else {
        var current = localStorage.getItem('activeTenant');
        if (current) {
          localStorage.removeItem('activeTenant');
          localStorage.removeItem('activeTenantKey');
          window.location.reload();
        }
      }
    }
  });

  // PWA install prompt
  var _deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function(e) {
    e.preventDefault();
    _deferredPrompt = e;
    window._pwaInstallPrompt = e;
    // Show install button if one exists
    var installBtn = document.getElementById('pwaInstallBtn');
    if (installBtn) { installBtn.style.display = 'flex'; }
  });
  window.addEventListener('appinstalled', function() {
    _deferredPrompt = null;
    window._pwaInstallPrompt = null;
    var installBtn = document.getElementById('pwaInstallBtn');
    if (installBtn) { installBtn.style.display = 'none'; }
    if (typeof toast === 'function') toast('EduVerse installed!', 'success');
  });
  window.installPWA = function() {
    if (!_deferredPrompt) return;
    _deferredPrompt.prompt();
    _deferredPrompt.userChoice.then(function(choice) {
      if (choice.outcome === 'accepted' && typeof toast === 'function') toast('Installing EduVerse...', 'info');
      _deferredPrompt = null;
    });
  };

  // Scroll buttons (top/bottom) — throttled with requestAnimationFrame
  var topBtn = document.getElementById('scrollTopBtn');
  var bottomBtn = document.getElementById('scrollBottomBtn');
  if (topBtn && bottomBtn) {
    var _scrollRafId = null;
    function toggleScrollBtns() {
      _scrollRafId = null;
      var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      var docHeight = document.documentElement.scrollHeight - window.innerHeight;
      topBtn.classList.toggle('visible', scrollTop > 300);
      bottomBtn.classList.toggle('visible', docHeight - scrollTop > 300);
      var nav = document.getElementById('navbar');
      if (nav) nav.classList.toggle('scrolled', scrollTop > 50);
    }
    window.addEventListener('scroll', function() {
      if (!_scrollRafId) _scrollRafId = requestAnimationFrame(toggleScrollBtns);
    }, { passive: true });
    toggleScrollBtns();
  }
});

function dismissUnknownSchoolBanner() {
  var banner = document.getElementById('unknownSchoolBanner');
  if (banner) {
    banner.style.transition = 'transform 0.3s ease, opacity 0.3s ease';
    banner.style.transform = 'translateY(-100%)';
    banner.style.opacity = '0';
    setTimeout(function() { banner.remove(); }, 300);
  }
  var mainEl = document.querySelector('main, .main-content, #app, .landing-page');
  if (mainEl) mainEl.style.marginTop = '';
}
