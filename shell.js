// shell.js: fits the 390 px wide artboard to the phone and gives Back to the app (Android's key in the wrapper,
// the browser's Back on the web). On the web (http or https, never the wrapper's file://) it also keeps the app
// clear of an iPhone's notch and home bar and registers the offline worker.
(function () {
  'use strict';
  const W0 = 390, HMIN = 750;
  window.addEventListener('error', e => console.error('dc page: ' + e.message + ' @' + e.lineno));
  const WEBAPP = /^https?:$/.test(location.protocol);
  let lastW = 0, fullH = 0, probe = null;
  // The screen edges the phone keeps for itself (notch, home bar): read from a hidden box padded with env().
  function insets() {
    if (!WEBAPP || !document.body) return {t: 0, b: 0};
    if (!probe) {
      probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
        'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
      document.body.appendChild(probe);
    }
    const cs = getComputedStyle(probe);
    return {t: parseFloat(cs.paddingTop) || 0, b: parseFloat(cs.paddingBottom) || 0};
  }
  function fit() {
    const root = document.getElementById('root');
    const ins = insets();
    const W = window.innerWidth, H = window.innerHeight - ins.t - ins.b;
    if (!W || H <= 0) return;
    // Fill the width: text and 44 px targets draw at their designed size. The app's height is what the screen
    // gives at that scale; the photos take up the difference (the deck, the Issue and the viewfinder flex, a photo
    // crops top and bottom inside its 3:4 frame). Below HMIN the photo would lose too much, so a shorter screen
    // scales the whole app down instead and leaves even side margins in the app's ground colour.
    // The scale comes from the full height, so the keyboard (which shrinks the view) only shortens the app.
    if (W !== lastW) { lastW = W; fullH = 0; }
    fullH = Math.max(fullH, H);
    const s = Math.min(W / W0, fullH / HMIN);
    document.documentElement.style.setProperty('--dc-h', (H / s) + 'px');
    root.style.transform = 'translate(' + ((W - W0 * s) / 2) + 'px,' + ins.t + 'px) scale(' + s + ')';
  }
  window.addEventListener('resize', fit);
  document.addEventListener('DOMContentLoaded', fit);
  window.DC_FIT = fit;

  // Back: the first minute, then close the sheet, then the top overlay (or the posting flow), then go to Home; false = let Android leave.
  window.__dcBack = function () {
    const a = window.DC_APP; if (!a || !a.s) return false;
    const s = a.s;
    // The first minute: Back closes the first-like sheet, steps the avatar pick back to the cover, and leaves from the cover.
    if (s.first) { a.set({first: null}); return true; }
    if (s.wel) { if (s.wel === 'av') { a.set({wel: 'cover'}); return true; } return false; }
    if (s.zoom && typeof a.zoomUp === 'function' && a.zoomUp()) { a.zoomClose(); return true; } // a picture open full screen
    if (s.card && typeof a.cardClose === 'function') { a.cardClose(); return true; } // the share card
    if (s.fitSheet) { a.set({fitSheet: null}); return true; }
    if (s.wfSheet) { a.set({wfSheet: null}); return true; }
    if (s.ofb) { a.set({ofb: null}); return true; }
    if (s.ofSheet) { a.set({ofSheet: null}); return true; }
    if (s.clSheet) { a.set({clSheet: null}); return true; }
    if (s.crSheet) { a.set({crSheet: null, crName: ''}); return true; }
    if (s.tqSheet) { a.set({tqSheet: ''}); return true; }
    if (s.ansSheet) { a.set({ansSheet: null}); return true; }
    if (s.ofAns) { a.set({ofAns: null}); return true; }
    if (s.emSheet) { a.set({emSheet: null}); return true; }
    if (s.lkSheet) { a.set({lkSheet: null}); return true; }
    if (s.askSheet) { a.set({askSheet: null}); return true; }
    if (s.dgSheet) { a.set({dgSheet: false}); return true; }
    if (s.sheet) { a.set({sheet: null}); return true; }
    if (s.tour === 5) { a.set({tour: 0}); return true; } // the map at the end of the walk-through
    const st = s.stack || [];
    if (st.length) {
      if (st[st.length - 1].t === 'post' && typeof a.closePost === 'function') a.closePost(); else a.back();
      return true;
    }
    if (s.tab && s.tab !== 'home' && typeof a.go === 'function') { a.go('home'); return true; }
    return false;
  };

  if (WEBAPP) {
    // The browser's Back (and Android's Back in the installed web app): one spare history entry stands for
    // "inside the app". Back pops it; if the app had something to close, the entry is put back.
    const arm = () => history.pushState({dig: 1}, '');
    const armed = () => !!(history.state && history.state.dig);
    window.addEventListener('load', arm);
    // A browser skips history entries made with no touch, and a Back at Home uses the spare one up: arm again on a touch.
    window.addEventListener('pointerdown', () => { if (!armed()) arm(); }, true);
    window.addEventListener('popstate', () => { if (window.__dcBack()) arm(); });

    // Offline: the worker keeps every file. A newer build that arrives in the first seconds reloads the page once;
    // later than that it waits for the next open, so nobody loses what they were doing.
    if ('serviceWorker' in navigator) {
      const t0 = Date.now(), had = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (had && Date.now() - t0 < 10000 && !window.__dcReloaded) { window.__dcReloaded = true; location.reload(); }
      });
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(e => console.error('dc page: worker ' + e.message));
      });
    }
  }
})();
