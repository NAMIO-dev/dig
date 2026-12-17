// dc-lite.js: a small runtime for one design-canvas artboard (App.dc.html), so the mockup runs offline in a WebView.
// It does what the artboard uses and no more: {{dotted.path}} holes in text and attributes, <sc-if value>, <sc-for
// list as> (with $index and scoped names), React-style event attributes (onClick, onChange = input, onKeyDown,
// onPointer*, onTouch*), controlled inputs, and a DCLogic base class whose setState re-renders on the next microtask.
// DOM nodes are kept between renders (patched in place), so a drag keeps its pointer capture and an input its focus.
(function () {
  'use strict';
  const HTML_NS = 'http://www.w3.org/1999/xhtml';
  const EVT = {onclick: 'click', onchange: 'input', oninput: 'input', onkeydown: 'keydown', onkeyup: 'keyup',
    onpointerdown: 'pointerdown', onpointermove: 'pointermove', onpointerup: 'pointerup', onpointercancel: 'pointercancel',
    ontouchstart: 'touchstart', ontouchmove: 'touchmove', ontouchend: 'touchend', ontouchcancel: 'touchcancel',
    onfocus: 'focus', onblur: 'blur', onscroll: 'scroll'};
  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; this.__dc = null; }
    setState(u) {
      this.state = Object.assign({}, this.state, typeof u === 'function' ? u(this.state) : u);
      if (this.__dc) this.__dc.schedule();
    }
  }

  function parts(str) {
    if (!str || str.indexOf('{{') < 0) return null;
    const out = []; let last = 0, m; HOLE.lastIndex = 0;
    while ((m = HOLE.exec(str))) {
      if (m.index > last) out.push(str.slice(last, m.index));
      out.push({p: m[1]}); last = HOLE.lastIndex;
    }
    if (last < str.length) out.push(str.slice(last));
    return out;
  }
  function onePath(str) { const p = parts(str); return p && p.length === 1 && typeof p[0] === 'object' ? p[0].p : null; }

  function get(c, path) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    const segs = path.split('.'), root = segs[0];
    let v, s = c.scope, found = false;
    while (s) { if (Object.prototype.hasOwnProperty.call(s.vars, root)) { v = s.vars[root]; found = true; break; } s = s.up; }
    if (!found) v = c.vals[root];
    for (let i = 1; i < segs.length && v != null; i++) v = v[segs[i]];
    return v;
  }
  const txt = v => (v == null || typeof v === 'boolean' ? '' : String(v));
  function join(ps, c) { let s = ''; for (const p of ps) s += typeof p === 'string' ? p : txt(get(c, p.p)); return s; }

  // ---------- compile the template once ----------
  function compileKids(node) {
    const out = [];
    for (const ch of Array.from((node.content || node).childNodes)) { const d = compile(ch); if (d) out.push(d); }
    return out;
  }
  function compile(node) {
    if (node.nodeType === 3) {
      if (/^\s*$/.test(node.data) && node.data.indexOf('\n') >= 0) return null; // JSX-like: drop layout whitespace
      const p = parts(node.data);
      return p ? {k: 'text', parts: p} : {k: 'static', text: node.data};
    }
    if (node.nodeType !== 1) return null;
    const tag = node.localName;
    if (tag === 'sc-if') return {k: 'if', p: onePath(node.getAttribute('value') || '') || 'false', kids: compileKids(node)};
    if (tag === 'sc-for') return {k: 'for', p: onePath(node.getAttribute('list') || '') || '', as: node.getAttribute('as') || 'item', kids: compileKids(node)};
    const d = {k: 'el', tag, ns: node.namespaceURI, attrs: [], dyn: [], ev: [], kids: compileKids(node)};
    for (const a of Array.from(node.attributes)) {
      const n = a.name;
      if (n === 'hint-placeholder-val') continue;
      if (n.slice(0, 2) === 'on') { const p = onePath(a.value); if (p) { d.ev.push({type: EVT[n] || n.slice(2), p}); continue; } }
      const pp = parts(a.value);
      if (pp) d.dyn.push({n, parts: pp, single: pp.length === 1 && typeof pp[0] === 'object'});
      else d.attrs.push([n, a.value]);
    }
    return d;
  }

  // ---------- live instances, patched in place ----------
  function make(d) {
    switch (d.k) {
      case 'static': return new Static(d);
      case 'text': return new Text_(d);
      case 'el': return new El(d);
      case 'if': return new If(d);
      case 'for': return new For(d);
    }
  }
  class Static {
    constructor(d) { this.n = document.createTextNode(d.text); }
    mount(p, b) { p.insertBefore(this.n, b); }
    update() {}
    remove() { this.n.remove(); }
  }
  class Text_ {
    constructor(d) { this.d = d; this.n = document.createTextNode(''); this.v = null; }
    mount(p, b) { p.insertBefore(this.n, b); }
    update(c) { const t = join(this.d.parts, c); if (t !== this.v) { this.v = t; this.n.data = t; } }
    remove() { this.n.remove(); }
  }
  function setAttr(el, n, v, cache) {
    const isVal = n === 'value' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
    if (isVal) { const s = txt(v); if (el.value !== s) el.value = s; return; }
    if (cache && cache[n] === v) return;
    if (cache) cache[n] = v;
    const aria = n.slice(0, 5) === 'aria-';
    if (v == null || (v === false && !aria)) { el.removeAttribute(n); return; }
    if (v === true && !aria) { el.setAttribute(n, ''); return; }
    el.setAttribute(n, String(v));
  }
  class El {
    constructor(d) {
      this.d = d; this.h = {}; this.av = {};
      const el = this.el = d.ns && d.ns !== HTML_NS ? document.createElementNS(d.ns, d.tag) : document.createElement(d.tag);
      for (const [n, v] of d.attrs) setAttr(el, n, v, null);
      for (const e of d.ev) {
        const type = e.type;
        el.addEventListener(type, ev => {
          const f = this.h[type];
          if (typeof f === 'function') { try { f(ev); } catch (er) { console.error('dc handler ' + type + ': ' + (er && er.stack || er)); } }
        });
      }
      this.kids = d.kids.map(make);
      for (const k of this.kids) k.mount(el, null);
    }
    mount(p, b) { p.insertBefore(this.el, b); }
    update(c) {
      for (const e of this.d.ev) this.h[e.type] = get(c, e.p);
      for (const a of this.d.dyn) setAttr(this.el, a.n, a.single ? get(c, a.parts[0].p) : join(a.parts, c), this.av);
      for (const k of this.kids) k.update(c);
    }
    remove() { this.el.remove(); }
  }
  class If {
    constructor(d) { this.d = d; this.a = document.createComment('if'); this.kids = null; }
    mount(p, b) { p.insertBefore(this.a, b); }
    update(c) {
      const v = get(c, this.d.p), on = !!v && v !== 'false';
      if (on) {
        if (!this.kids) { this.kids = this.d.kids.map(make); for (const k of this.kids) k.mount(this.a.parentNode, this.a); }
        for (const k of this.kids) k.update(c);
      } else if (this.kids) { for (const k of this.kids) k.remove(); this.kids = null; }
    }
    remove() { if (this.kids) for (const k of this.kids) k.remove(); this.kids = null; this.a.remove(); }
  }
  class For {
    constructor(d) { this.d = d; this.a = document.createComment('for'); this.groups = []; }
    mount(p, b) { p.insertBefore(this.a, b); }
    update(c) {
      let list = get(c, this.d.p);
      if (!Array.isArray(list)) list = [];
      while (this.groups.length > list.length) for (const k of this.groups.pop()) k.remove();
      while (this.groups.length < list.length) {
        const g = this.d.kids.map(make);
        for (const k of g) k.mount(this.a.parentNode, this.a);
        this.groups.push(g);
      }
      for (let i = 0; i < list.length; i++) {
        const sc = {vals: c.vals, scope: {vars: {[this.d.as]: list[i], $index: i}, up: c.scope}};
        for (const k of this.groups[i]) k.update(sc);
      }
    }
    remove() { for (const g of this.groups) for (const k of g) k.remove(); this.groups = []; this.a.remove(); }
  }

  // ---------- mount ----------
  function start(Comp, props, tplEl, root) {
    const insts = compileKids(tplEl).map(make);
    for (const k of insts) k.mount(root, null);
    const app = new Comp(props || {});
    let queued = false;
    const render = () => {
      queued = false;
      let vals;
      try { vals = app.renderVals(); } catch (er) { console.error('dc renderVals: ' + (er && er.stack || er)); return; }
      const c = {vals, scope: null};
      try { for (const k of insts) k.update(c); } catch (er) { console.error('dc render: ' + (er && er.stack || er)); }
      if (window.DC_AFTER) window.DC_AFTER();
    };
    app.__dc = {schedule() { if (!queued) { queued = true; Promise.resolve().then(render); } }};
    render();
    if (typeof app.componentDidMount === 'function') app.componentDidMount();
    window.DC_APP = app;
    return app;
  }

  window.DCLogic = DCLogic;
  window.DC = {start};
})();
