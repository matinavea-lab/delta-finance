// Panel de perfil: la burbuja abre una cinta desde la derecha con los títulos;
// cada título abre su propia ventana. Lo usan Phinance, Deltask, Sigma Fit y Mycelium RP.
// Las ventanas son elementos .pf-page[data-pf][data-title] (opcional data-group) dentro de la pestaña de perfil.
(() => {
  let o = null, el = null, cur = null, prev = null;
  const $ = (q, r = document) => r.querySelector(q);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pages = () => Array.from(o.root.querySelectorAll('.pf-page'));
  const visible = (p) => !p.hasAttribute('data-hidden') && !(o.isHidden && o.isHidden(p.dataset.pf));
  function build() {
    el = document.createElement('div');
    el.className = 'pfp';
    el.innerHTML = '<div class="pfp-scrim"></div><aside class="pfp-panel" role="dialog" aria-modal="true" aria-label="Perfil"><div class="pfp-head"></div><nav class="pfp-list"></nav></aside>';
    document.body.appendChild(el);
    $('.pfp-scrim', el).addEventListener('click', close);
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    $('.pfp-list', el).addEventListener('click', (e) => {
      const b = e.target.closest('[data-pf]'); if (!b) return;
      close();
      // apps cuyo perfil son acciones (no ventanas) pasan sus propios ítems
      const it = o.items && o.items().find((x) => x.id === b.dataset.pf);
      if (it) it.run(); else show(b.dataset.pf);
    });
    // deslizar hacia la derecha cierra la cinta
    let x0 = null;
    const pnl = $('.pfp-panel', el);
    pnl.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    pnl.addEventListener('touchend', (e) => { if (x0 != null && e.changedTouches[0].clientX - x0 > 70) close(); x0 = null; }, { passive: true });
  }
  function fill() {
    $('.pfp-head', el).innerHTML = o.header ? o.header() : '';
    let html = '', grp = null;
    const list = o.items ? o.items().map((x) => ({ id: x.id, title: x.title, group: x.group || '', sub: x.sub || '' }))
      : pages().filter(visible).map((p) => ({ id: p.dataset.pf, title: p.dataset.title, group: p.dataset.group || '', sub: '' }));
    list.forEach((p) => {
      if (p.group !== grp) { if (p.group) html += `<p class="pfp-grp">${esc(p.group)}</p>`; grp = p.group; }
      html += `<button type="button" class="pfp-item${p.id === cur ? ' on' : ''}" data-pf="${esc(p.id)}"><span>${esc(p.title)}${p.sub ? `<small>${esc(p.sub)}</small>` : ''}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`;
    });
    $('.pfp-list', el).innerHTML = html;
  }
  function open() {
    if (!el) build();
    if (o.prepare) o.prepare();
    fill();
    el.classList.add('open'); document.documentElement.classList.add('pfp-lock');
    o.btn.classList.add('on');
    setTimeout(() => { const f = $('.pfp-item', el); if (f) f.focus({ preventScroll: true }); }, 220);
  }
  function close() {
    if (!el) return;
    el.classList.remove('open'); document.documentElement.classList.remove('pfp-lock');
    if (!cur) o.btn.classList.remove('on');
  }
  const isOpen = () => !!(el && el.classList.contains('open'));
  // muestra una sola ventana del perfil
  function show(id, focus) {
    const p = pages().find((x) => x.dataset.pf === id); if (!p) return;
    if (!cur) prev = o.currentTab ? o.currentTab() : null;
    cur = id;
    pages().forEach((x) => x.classList.toggle('pf-on', x === p));
    o.root.dataset.page = id;
    o.showPage(p.dataset.title, id);
    o.btn.classList.add('on');
    let bk = $('.pfp-back', o.backHost || o.root);
    if (!bk) {
      bk = document.createElement('button'); bk.type = 'button'; bk.className = 'pfp-back';
      bk.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Perfil';
      bk.addEventListener('click', () => { leave(); open(); });
      (o.backHost || o.root).prepend(bk);
    }
    window.scrollTo(0, 0);
    if (focus) setTimeout(() => { const f = typeof focus === 'string' ? $(focus) : focus; if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60);
  }
  // sale de la ventana y vuelve a la pestaña donde estaba
  function leave() {
    if (!cur) return;
    cur = null; delete o.root.dataset.page;
    o.btn.classList.remove('on');
    if (o.leave) o.leave(prev);
  }
  window.PfPanel = {
    init(opts) {
      o = opts;
      o.btn.addEventListener('click', () => { if (isOpen()) close(); else open(); });
    },
    open, close, show, leave, isOpen,
    get page() { return cur; },
    // la app volvió a dibujar el perfil: se vuelve a mostrar solo la ventana elegida
    refresh() {
      if (!o || !cur) return;
      const p = pages().find((x) => x.dataset.pf === cur);
      pages().forEach((x) => x.classList.toggle('pf-on', x === p));
      const host = o.backHost || o.root;
      if (!$('.pfp-back', host)) {
        const bk = document.createElement('button'); bk.type = 'button'; bk.className = 'pfp-back';
        bk.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Perfil';
        bk.addEventListener('click', () => { leave(); open(); });
        host.prepend(bk);
      }
    },
    // la app avisa que cambió de pestaña por otro camino (barra inferior, etc.)
    left() { if (cur) { cur = null; delete o.root.dataset.page; o.btn.classList.remove('on'); } },
  };
})();
