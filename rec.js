// rec.js: the feedback build's recorder. It does nothing unless the build names a collector (window.DC_REC = {url}).
// It keeps WHICH screen is up, WHERE a tap fell (as a share of the app's box), the tapped control's own label, swipes,
// and what the app itself names (a like, a post's kind and title, the tester card's answers). Never what is typed into
// a field, never a picture, never a name or contact: a tester is a random id made on this phone. The tester is told
// on the first screen and turns it off in the app (the app's recOff()); off also drops what was waiting to be sent.
(function () {
  'use strict';
  const C = window.DC_REC;
  if (!C || typeof C.url !== 'string' || !C.url) return;
  const KEY = 'dig-rec', MAXQ = 4000, BATCH = 300, MOVE = 24;
  const rid = () => { const a = new Uint8Array(8); window.crypto.getRandomValues(a); return Array.from(a, x => ('0' + x.toString(16)).slice(-2)).join(''); };
  let st = {};
  try { st = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { st = {}; }
  if (typeof st.id !== 'string' || !/^[0-9a-f]{16}$/.test(st.id)) st.id = rid();
  let q = Array.isArray(st.q) ? st.q.slice(-MAXQ) : [];
  const sid = rid().slice(0, 8), t0 = Date.now();
  let n = 0, screen = '', busy = false, down = null;
  const ua = navigator.userAgent || '';
  const os = /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : 'other';
  const how = location.protocol === 'file:' ? 'apk' : (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true ? 'pwa' : 'web';
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({id: st.id, q: q})); } catch (e) {} };
  const app = () => window.DC_APP;
  const off = () => { try { const a = app(); return a && a.recOff ? !!a.recOff() : localStorage.getItem('dig-rec-off') === '1'; } catch (e) { return true; } };
  const cut = (x, m) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, m);

  function add(e) {
    if (off()) { if (q.length) { q = []; keep(); } return; }
    e.sid = sid; e.n = n++; e.ms = Date.now() - t0;
    q.push(e); if (q.length > MAXQ) q = q.slice(-MAXQ);
    keep();
  }
  // The screen's name comes from the app; a change is one "view".
  function view() {
    let s = '';
    try { const a = app(); s = a && a.recScreen ? String(a.recScreen()) : ''; } catch (e) { s = ''; }
    if (s && s !== screen) { screen = s; add({t: 'view', s: s}); }
    return screen;
  }
  // Where on the app's own box, in thousandths: the same numbers on every phone.
  function at(e) {
    const r = document.getElementById('root').getBoundingClientRect();
    const f = (v, a, b) => Math.max(0, Math.min(1000, Math.round((v - a) / (b || 1) * 1000)));
    return {x: f(e.clientX, r.left, r.width), y: f(e.clientY, r.top, r.height), w: r.width, h: r.height};
  }
  // What was tapped: the control's own label. A field gives its label or its placeholder, never its value.
  function label(el) {
    const c = el && el.closest ? el.closest('button,a,[role="button"],input,textarea,select,label') : null;
    if (!c) return {l: '', dead: cut(el && el.className && el.className.baseVal == null ? el.className : (el && el.tagName) || '', 40)};
    const tag = c.tagName.toLowerCase(), field = tag === 'input' || tag === 'textarea' || tag === 'select';
    let l = c.getAttribute('aria-label') || '';
    if (!l && field) l = c.getAttribute('placeholder') || tag;
    if (!l && !field) l = c.textContent || '';
    return {l: cut(l, 60), dead: ''};
  }
  window.addEventListener('pointerdown', e => {
    if (e.isPrimary === false) return;
    const p = at(e); down = {x: p.x, y: p.y, cx: e.clientX, cy: e.clientY, w: p.w, h: p.h, s: view(), el: e.target};
  }, true);
  window.addEventListener('pointerup', e => {
    const d = down; down = null; if (!d || e.isPrimary === false) return;
    const mx = e.clientX - d.cx, my = e.clientY - d.cy;
    if (Math.abs(mx) > MOVE || Math.abs(my) > MOVE) add({t: 'swipe', s: d.s, x: d.x, y: d.y, dx: Math.round(mx / (d.w || 1) * 1000), dy: Math.round(my / (d.h || 1) * 1000)});
    else { const b = label(d.el), ev = {t: 'tap', s: d.s, x: d.x, y: d.y, l: b.l}; if (!b.l) ev.dead = b.dead; add(ev); }
    setTimeout(view, 90);
  }, true);
  window.addEventListener('pointercancel', () => { down = null; }, true);
  window.addEventListener('error', e => add({t: 'err', s: screen, l: cut(e.message, 120)}));

  // What the app names: only plain values, cut short.
  C.ev = function (e) {
    if (!e || typeof e.t !== 'string') return;
    const o = {t: cut(e.t, 16), s: view()};
    Object.keys(e).slice(0, 12).forEach(k => { const v = e[k]; if (k === 't' || k === 's' || k === 'sid' || k === 'n' || k === 'ms') return; if (typeof v === 'number' && isFinite(v)) o[k] = v; else if (typeof v === 'string') o[k] = cut(v, 140); });
    add(o);
  };

  function body(evs) { return JSON.stringify({v: 1, id: st.id, build: cut(C.build, 16), vw: window.innerWidth, vh: window.innerHeight, os: os, how: how, ev: evs}); }
  function sent(evs) { const m = new Set(evs); q = q.filter(e => !m.has(e)); keep(); }
  // Out in batches. A plain-text body needs no pre-flight; the collector tells a repeat by (id, sid, n).
  function flush(last) {
    if (!q.length || off()) return;
    const evs = q.slice(0, BATCH), b = body(evs);
    if (last && navigator.sendBeacon) { try { if (navigator.sendBeacon(C.url, new Blob([b], {type: 'text/plain'}))) sent(evs); } catch (e) {} return; }
    if (busy) return; busy = true;
    fetch(C.url, {method: 'POST', body: b, headers: {'Content-Type': 'text/plain'}, credentials: 'omit'})
      .then(r => { busy = false; if (r.ok) sent(evs); }, () => { busy = false; });
  }
  C.flush = flush;
  setInterval(view, 700);
  setInterval(flush, 8000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { add({t: 'hide', s: screen}); flush(true); } });
  window.addEventListener('pagehide', () => flush(true));
  window.addEventListener('load', () => { view(); setTimeout(flush, 1500); });
})();
