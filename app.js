// Delta Finance — control de gastos simple (PWA). Datos guardados en localStorage.
(() => {
  'use strict';
  const KEY = 'delta-finance-v1';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Fechas y dinero ----------
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
  const mondayOf = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const fmtDay = (k, opts = { weekday: 'long', day: 'numeric', month: 'long' }) => parseKey(k).toLocaleDateString('es-CL', opts);
  const money = (n) => (n < 0 ? '−$' : '$') + Math.round(Math.abs(n)).toLocaleString('es-CL');
  const short = (n) => { const a = Math.abs(n); if (a >= 1e6) return '$' + (n / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' M'; if (a >= 1e4) return '$' + Math.round(n / 1e3).toLocaleString('es-CL') + ' mil'; return money(n); };

  // campos de monto: solo pesos enteros, se ignoran puntos y signos
  const pesos = (v) => parseInt(String(v ?? '').replace(/\D/g, ''), 10) || 0;

  // "$12.990", "12.990,50", "CLP 12990", "1,234.56" → número entero de pesos
  function parseMoney(str) {
    if (str == null) return 0;
    let s = String(str).replace(/[^\d.,-]/g, '');
    if (!s) return 0;
    const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
    if (lastComma > lastDot) {                     // coma decimal (12.990,50) o miles con coma (12,990)
      const dec = s.length - lastComma - 1;
      s = dec === 3 ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
    } else if (lastDot > -1) {
      const dec = s.length - lastDot - 1;
      const dots = (s.match(/\./g) || []).length;
      s = (dec === 3 || dots > 1) ? s.replace(/\./g, '').replace(/,/g, '') : s.replace(/,/g, '');
    }
    const n = Math.round(Math.abs(parseFloat(s)));
    return isFinite(n) ? n : 0;
  }

  // ---------- Estado ----------
  const CAT_DEFAULTS = [
    ['super', 'Supermercado', '#6EA1C0'], ['food', 'Comida', '#E6B98A'], ['transp', 'Transporte', '#8FB996'],
    ['home', 'Hogar', '#B79CD9'], ['health', 'Salud', '#E7A49C'], ['fun', 'Ocio', '#D9C36E'],
    ['subs', 'Suscripciones', '#7FC6C6'], ['shop', 'Compras', '#D99CB8'], ['other', 'Otros', '#93AAB9'],
  ].map(([id, name, color]) => ({ id, name, color }));
  const INCOME_CAT = { id: 'inc', name: 'Ingreso', color: '#6F7D8E' };

  const defaults = () => ({
    v: 1, tx: [], cats: CAT_DEFAULTS.map((c) => ({ ...c })), rules: {}, fixed: [], settles: [],
    settings: { salary: 0, payday: 1, limits: { day: 0, week: 0, month: 0 }, partner: '', share: 50, theme: 'auto', onboarded: false },
    alerts: {}, fixedDone: {},
  });
  function load() {
    try { const p = JSON.parse(localStorage.getItem(KEY)); if (p && p.v) { const d = defaults(); return { ...d, ...p, settings: { ...d.settings, ...p.settings, limits: { ...d.settings.limits, ...(p.settings || {}).limits } } }; } } catch (e) {}
    return defaults();
  }
  let state = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
  const snapshot = () => JSON.stringify(state);
  const S = () => state.settings;
  const catOf = (id) => id === 'inc' ? INCOME_CAT : (state.cats.find((c) => c.id === id) || state.cats.find((c) => c.id === 'other') || CAT_DEFAULTS[8]);
  const partnerName = () => S().partner.trim() || 'tu pareja';

  // ---------- Periodos (de día de pago a día de pago) ----------
  function payDate(y, m) { return new Date(y, m, Math.min(S().payday || 1, daysIn(y, m))); }
  function cycle(offset = 0) {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    let y = t.getFullYear(), m = t.getMonth();
    if (t < payDate(y, m)) m -= 1;
    m += offset;
    const start = payDate(new Date(y, m, 1).getFullYear(), new Date(y, m, 1).getMonth());
    const nx = new Date(y, m + 1, 1);
    const end = addDays(payDate(nx.getFullYear(), nx.getMonth()), -1);
    return { start: dayKey(start), end: dayKey(end), startD: start, endD: end };
  }
  function cycleTitle(c) {
    if ((S().payday || 1) === 1) return c.startD.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
    const o = { day: 'numeric', month: 'short' };
    return `${c.startD.toLocaleDateString('es-CL', o)} – ${c.endD.toLocaleDateString('es-CL', o)}`;
  }
  const inRange = (t, a, b) => t.date >= a && t.date <= b;

  // lo que me corresponde de un movimiento
  const mine = (t) => t.shared ? Math.round(t.amount * (t.split ?? S().share) / 100) : t.amount;
  const spentBetween = (a, b) => state.tx.filter((t) => t.type === 'gasto' && inRange(t, a, b)).reduce((s, t) => s + mine(t), 0);
  const incomeBetween = (a, b) => state.tx.filter((t) => t.type === 'ingreso' && inRange(t, a, b)).reduce((s, t) => s + t.amount, 0);

  // ---------- Clasificación automática ----------
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9& ]+/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
  const ruleKey = (m) => norm(m).split(' ').slice(0, 2).join(' ');
  const KEYWORDS = {
    super: 'lider|jumbo|unimarc|santa isabel|tottus|acuenta|mayorista|alvi|supermercado|minimarket|botilleria|ok market|oxxo|big john',
    food: 'restaurant|resto|cafe|cafeteria|starbucks|mcdonald|burger|pizza|sushi|rappi|pedidosya|uber eats|juan maestro|domino|kfc|panaderia|pasteleria|doggis|subway|telepizza|empanada|sangucheria|comida',
    transp: 'uber|cabify|didi|copec|shell|petrobras|aramco|enex|bip|metro|estacionamiento|parking|peaje|autopista|tag|turbus|pullman|latam|sky airline|jetsmart|bencina|taxi|biobus',
    health: 'farmacia|cruz verde|salcobrand|ahumada|dr simi|clinica|isapre|fonasa|dental|optica|laboratorio|medico|hospital|kinesi',
    home: 'sodimac|easy|homecenter|ikea|enel|cge|aguas|essbio|esval|metrogas|lipigas|abastible|gasco|arriendo|gastos comunes|ferreteria|construmart',
    subs: 'netflix|spotify|disney|hbo|max|prime video|apple com|icloud|google|youtube|chatgpt|openai|claude|anthropic|entel|movistar|wom|claro|vtr|mundo|gtd|adobe|microsoft|dropbox|gym|smartfit|energy',
    fun: 'cine|cinemark|cineplanet|bar|pub|cerveceria|ticket|puntoticket|passline|steam|playstation|xbox|nintendo|concierto|museo|libreria',
    shop: 'falabella|ripley|paris|hites|la polar|h m|zara|mercadolibre|mercado libre|aliexpress|amazon|shein|temu|decathlon|adidas|nike|tienda',
  };
  function guessCat(merchant, type = 'gasto') {
    if (type === 'ingreso') return 'inc';
    const k = ruleKey(merchant);
    if (k && state.rules[k] && state.cats.some((c) => c.id === state.rules[k])) return state.rules[k];
    const n = ' ' + norm(merchant) + ' ';
    for (const [cat, words] of Object.entries(KEYWORDS)) {
      if (!state.cats.some((c) => c.id === cat)) continue;
      if (words.split('|').some((w) => n.includes(' ' + w + ' ') || n.includes(' ' + w))) return cat;
    }
    return state.cats.some((c) => c.id === 'other') ? 'other' : state.cats[0]?.id;
  }

  // ---------- Lectura de notificaciones y correos ----------
  const MONEY_RE = /(?:\$|clp|CLP|pesos?)\s?(\d{1,3}(?:[.,]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)(?=\s*(?:pesos|clp)?)/g;
  const INCOME_RE = /abono|recibi|recibiste|dep[oó]sito|transferencia recibida|te transfiri|te ha transferido|sueldo|remuneraci|reembolso|devoluci|reversa/i;
  const STOP = /\s+(?:el|con|por|a las|fecha|hora|tarjeta|cuenta|desde|mediante|usando|terminada)\b|\s+\d{1,2}[/-]\d{1,2}|[,;\n]|\.\s|\.$|$/i;
  function cleanMerchant(m) {
    m = String(m || '').replace(/\s*\*\s*/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:–-]+|[\s:.,–-]+$/g, '').slice(0, 40);
    if (m && m === m.toUpperCase()) m = m.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
    return m;
  }
  function findMerchant(ctx, direct = false) {
    let m;
    const pats = [
      /comercio\s*:?\s*([^\n]+)/i,
      /\ben\s+(?!el\b|la\b|tu\b|su\b)([^\n]+)/i,
      /transferencia\s+(?:a|para)\s+([^\n]+)/i,
      /\bde\s+([A-ZÁÉÍÓÚÑ][^\n]+)/,
      /\ba\s+([A-ZÁÉÍÓÚÑ][^\n]+)/,
    ];
    if (direct) pats.push(/^[\s:–-]*([A-Za-zÁÉÍÓÚÑáéíóúñ][^\n]+)/);
    for (const p of pats) {
      m = ctx.match(p);
      if (m) { const cut = m[1].split(STOP)[0]; const c = cleanMerchant(cut); if (c.length >= 2 && !/^\$|^\d/.test(c)) return c; }
    }
    return '';
  }
  function findDate(ctx) {
    const m = ctx.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
    if (m) { let y = +m[3]; if (y < 100) y += 2000; const d = new Date(y, +m[2] - 1, +m[1]); if (!isNaN(d) && d <= addDays(new Date(), 1)) return dayKey(d); }
    return dayKey();
  }
  function parseText(text) {
    text = String(text || '').replace(/\r/g, '');
    const found = [];
    let m; MONEY_RE.lastIndex = 0;
    while ((m = MONEY_RE.exec(text))) found.push({ idx: m.index, end: m.index + m[0].length, amount: parseMoney(m[1] || m[2]) });
    const out = [];
    found.forEach((f, i) => {
      if (!f.amount) return;
      // contexto: desde el final del monto anterior hasta el inicio del siguiente
      let from = i ? found[i - 1].end : 0, to = i < found.length - 1 ? found[i + 1].idx : text.length;
      // no mezclar párrafos distintos (varias notificaciones pegadas juntas)
      const pb = text.lastIndexOf('\n\n', f.idx), pa = text.indexOf('\n\n', f.end);
      if (pb >= 0) from = Math.max(from, pb); if (pa >= 0) to = Math.min(to, pa);
      // saltar montos que son "saldo disponible" o "cupo"
      const before = text.slice(Math.max(from, f.idx - 30), f.idx);
      if (/saldo|cupo|disponible|l[ií]mite/i.test(before)) return;
      const after = text.slice(f.end, to), whole = text.slice(from, to);
      const type = INCOME_RE.test(whole) ? 'ingreso' : 'gasto';
      const merchant = findMerchant(after, true) || findMerchant(text.slice(from, f.idx)) || (type === 'ingreso' ? 'Ingreso' : 'Gasto');
      out.push({ amount: f.amount, merchant, type, date: findDate(whole), cat: guessCat(merchant, type) });
    });
    return out;
  }
  const isDup = (p) => state.tx.some((t) => t.amount === p.amount && t.date === p.date && ruleKey(t.merchant) === ruleKey(p.merchant));

  // ---------- Movimientos ----------
  function addTx(p, source = 'manual') {
    const t = { id: uid(), date: p.date || dayKey(), amount: Math.round(p.amount), type: p.type || 'gasto', merchant: p.merchant || '', note: p.note || '', cat: p.cat || guessCat(p.merchant, p.type), source, shared: !!p.shared, paidBy: p.paidBy || 'yo', split: p.split ?? S().share, created: Date.now() };
    state.tx.push(t);
    return t;
  }
  const sortTx = (a, b) => (b.date.localeCompare(a.date)) || (b.created - a.created);

  // ---------- Gastos fijos ----------
  function ensureFixed() {
    const t = new Date(); let added = 0;
    state.fixed.forEach((f) => {
      const ym = `${t.getFullYear()}-${pad(t.getMonth() + 1)}`;
      const k = `${f.id}:${ym}`;
      if (state.fixedDone[k]) return;
      const d = new Date(t.getFullYear(), t.getMonth(), Math.min(f.day, daysIn(t.getFullYear(), t.getMonth())));
      if (d > t) return;
      if (f.created && dayKey(d) < f.created.slice(0, 7) + '-01') return;
      addTx({ amount: f.amount, merchant: f.name, cat: f.cat, date: dayKey(d), shared: f.shared, paidBy: 'yo' }, 'fijo');
      state.fixedDone[k] = true; added++;
    });
    if (added) save();
  }

  // ---------- Avisos de límite ----------
  function limitStatus() {
    const today = dayKey(), c = cycle(0), L = S().limits;
    const wk = mondayOf(new Date());
    return [
      { k: 'day', name: 'Hoy', lim: L.day, used: spentBetween(today, today), pk: today },
      { k: 'week', name: 'Semana', lim: L.week, used: spentBetween(dayKey(wk), dayKey(addDays(wk, 6))), pk: dayKey(wk) },
      { k: 'month', name: 'Mes', lim: L.month, used: spentBetween(c.start, c.end), pk: c.start },
    ];
  }
  function checkAlerts() {
    const labels = { day: 'diario', week: 'semanal', month: 'mensual' };
    let msg = '';
    limitStatus().forEach((l) => {
      if (!l.lim) return;
      const pct = l.used / l.lim;
      [1, 0.8].some((th) => {
        if (pct < th) return false;
        const key = `${l.k}:${l.pk}:${th}`;
        if (!state.alerts[key]) {
          state.alerts[key] = true;
          if (th === 0.8) state.alerts[`${l.k}:${l.pk}:1`] = state.alerts[`${l.k}:${l.pk}:1`] || false;
          const m = th === 1 ? `Superaste tu límite ${labels[l.k]}: ${money(l.used)} de ${money(l.lim)}.` : `Llevas el ${Math.round(pct * 100)} % de tu límite ${labels[l.k]}: quedan ${money(l.lim - l.used)}.`;
          if (!msg) msg = m;
          notify(m);
        }
        return true;
      });
    });
    save();
    return msg;
  }
  function notify(body) {
    try { if ('Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then((r) => r.showNotification('Delta', { body, icon: 'icons/icon-192.png' })); } catch (e) {}
  }

  // ---------- Aviso flotante ----------
  let toastTimer, undoSnap = null;
  function toast(msg, snap) {
    $('#toast-msg').textContent = msg;
    undoSnap = snap || null;
    $('#toast-undo').classList.toggle('hidden', !snap);
    $('#toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('show'), snap ? 5000 : 3200);
  }
  $('#toast-undo').addEventListener('click', () => { if (undoSnap) { state = JSON.parse(undoSnap); save(); renderAll(); } $('#toast').classList.remove('show'); });

  // ---------- Pestañas ----------
  const TITLES = { home: 'Inicio', list: 'Movimientos', shared: 'Pareja', settings: 'Ajustes' };
  let tab = 'home';
  function showTab(t) {
    tab = t;
    $$('.tab').forEach((s) => s.classList.toggle('active', s.id === 'tab-' + t));
    $$('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    $('#title').textContent = TITLES[t];
    $('#fab').classList.toggle('hidden', t === 'settings');
    window.scrollTo(0, 0);
    render();
  }
  $$('.tabbar button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $$('[data-go]').forEach((b) => b.addEventListener('click', () => { showTab(b.dataset.go); if (b.dataset.focus === 'limits') setTimeout(() => $('#limits-sec').scrollIntoView({ behavior: 'smooth' }), 50); }));

  // ---------- Inicio ----------
  let per = 0;
  $('#per-prev').addEventListener('click', () => { per--; renderHome(); });
  $('#per-next').addEventListener('click', () => { if (per < 0) { per++; renderHome(); } });

  function txRow(t) {
    const c = catOf(t.cat);
    const sub = [t.type === 'ingreso' ? 'Ingreso' : c.name];
    if (t.shared) sub.push(t.paidBy === 'pareja' ? `pagó ${partnerName()}` : 'en conjunto');
    if (t.source && t.source !== 'manual') sub.push(t.source);
    const sign = t.type === 'ingreso' ? '+' : '';
    return `<div class="tx" data-id="${t.id}">
      <div class="ic" style="background:${c.color}">${esc((t.merchant || c.name).trim().charAt(0).toUpperCase())}</div>
      <div class="t"><b>${esc(t.merchant || c.name)}</b><span>${esc(sub.join(' · '))}</span></div>
      <div class="a ${t.type === 'ingreso' ? 'in' : ''}">${sign}${money(t.amount)}${t.shared && t.type === 'gasto' ? `<small>tu parte ${money(mine(t))}</small>` : ''}</div>
    </div>`;
  }

  function renderHome() {
    const c = cycle(per), cur = per === 0;
    $('#per-title').textContent = cycleTitle(c);
    $('#per-next').disabled = cur;
    const spent = spentBetween(c.start, c.end);
    const extra = incomeBetween(c.start, c.end);
    const base = S().salary + extra;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const daysLeft = Math.max(1, Math.round((c.endD - today) / 864e5) + 1);
    let h;
    if (base > 0) {
      const left = base - spent, pct = Math.min(100, spent / base * 100);
      const cls = pct >= 100 ? 'over' : pct >= 80 ? 'warn' : '';
      const sub = cur ? (left > 0 ? `Quedan ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}: puedes gastar unos ${money(left / daysLeft)} al día` : 'Gastaste más de lo que entró este mes') : (left >= 0 ? `Ahorraste ${money(left)}` : `Gastaste ${money(-left)} más de lo que entró`);
      h = `<div class="lbl">${cur ? 'Disponible' : 'Balance del periodo'}</div>
        <div class="big ${left < 0 ? 'neg' : ''}">${money(left)}</div>
        <div class="sub">${sub}</div>
        <div class="bar ${cls}"><i style="width:${pct}%"></i></div>
        <div class="hero-row"><span>Gastado ${money(spent)}</span><span>Ingresos ${money(base)}</span></div>`;
    } else {
      h = `<div class="lbl">Gastado ${cur ? 'este mes' : 'en el periodo'}</div>
        <div class="big">${money(spent)}</div>
        <div class="sub">${extra ? `Ingresos ${money(extra)}` : '<button class="link" style="padding:0" data-go2="settings">Agrega tu sueldo</button> para ver cuánto te queda'}</div>`;
    }
    $('#hero').innerHTML = h;
    $$('[data-go2]', $('#hero')).forEach((b) => b.addEventListener('click', () => showTab(b.dataset.go2)));

    // límites (solo periodo actual)
    const ls = limitStatus();
    $('#limits').previousElementSibling.classList.toggle('hidden', !cur);
    $('#limits').classList.toggle('hidden', !cur);
    $('#limits').innerHTML = ls.map((l) => {
      if (!l.lim) return `<div class="lim none"><div class="k">${l.name}</div><div class="v">${money(l.used)}</div><div class="of">sin límite</div></div>`;
      const p = l.used / l.lim, cls = p >= 1 ? 'over' : p >= 0.8 ? 'warn' : '';
      return `<div class="lim"><div class="k">${l.name}</div><div class="v">${money(l.used)}</div><div class="of">${p >= 1 ? '+' + money(l.used - l.lim) + ' sobre ' + short(l.lim) : 'de ' + money(l.lim)}</div><div class="bar ${cls}"><i style="width:${Math.min(100, p * 100)}%"></i></div></div>`;
    }).join('');

    // gasto por día
    const days = []; for (let d = new Date(c.startD); d <= c.endD; d = addDays(d, 1)) days.push(dayKey(d));
    const vals = days.map((k) => spentBetween(k, k));
    const max = Math.max(...vals, 1);
    const dl = S().limits.day;
    const elapsed = cur ? days.filter((k) => k <= dayKey()).length : days.length;
    $('#daily').innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline"><h3>Gasto por día</h3><span class="small muted">promedio ${money(spent / Math.max(1, elapsed))}</span></div>
      <div class="days">${vals.map((v, i) => `<i class="${days[i] === dayKey() ? 'today' : ''} ${dl && v > dl ? 'over' : ''}" style="height:${Math.max(2, v / max * 100)}%" title="${days[i]}: ${money(v)}"></i>`).join('')}</div>
      <div class="days-axis"><span>${fmtDay(days[0], { day: 'numeric', month: 'short' })}</span><span>${fmtDay(days[days.length - 1], { day: 'numeric', month: 'short' })}</span></div>`;

    // categorías
    const by = {};
    state.tx.filter((t) => t.type === 'gasto' && inRange(t, c.start, c.end)).forEach((t) => { by[t.cat] = (by[t.cat] || 0) + mine(t); });
    const rows = Object.entries(by).sort((a, b) => b[1] - a[1]);
    $('#cats').innerHTML = rows.length ? rows.map(([id, v]) => {
      const ct = catOf(id);
      return `<div class="cat-row"><span class="dot" style="background:${ct.color}"></span><div class="nm">${esc(ct.name)}<div class="bar"><i style="width:${v / rows[0][1] * 100}%;background:${ct.color}"></i></div></div><div class="amt">${money(v)}<small>${Math.round(v / spent * 100)} %</small></div></div>`;
    }).join('') : '<div class="empty">Sin gastos en este periodo.</div>';

    const recent = state.tx.filter((t) => inRange(t, c.start, c.end)).sort(sortTx).slice(0, 5);
    $('#recent').innerHTML = recent.length ? recent.map(txRow).join('') : '<div class="empty">Toca + para registrar un gasto, o el botón de arriba para pegar una notificación del banco.</div>';
  }

  // ---------- Movimientos ----------
  let lper = 0;
  $('#lper-prev').addEventListener('click', () => { lper--; renderList(); });
  $('#lper-next').addEventListener('click', () => { if (lper < 0) { lper++; renderList(); } });
  $('#search').addEventListener('input', () => renderList());
  function renderList() {
    const c = cycle(lper), q = norm($('#search').value);
    $('#lper-title').textContent = cycleTitle(c);
    $('#lper-next').disabled = lper >= 0;
    let list = state.tx.filter((t) => inRange(t, c.start, c.end));
    if (q) list = state.tx.filter((t) => norm(t.merchant + ' ' + t.note + ' ' + catOf(t.cat).name).includes(q));
    list.sort(sortTx);
    if (!list.length) { $('#tx-list').innerHTML = `<div class="empty">${q ? 'Sin resultados.' : 'Sin movimientos en este periodo.'}</div>`; return; }
    const groups = {};
    list.forEach((t) => (groups[t.date] = groups[t.date] || []).push(t));
    $('#tx-list').innerHTML = Object.entries(groups).map(([d, ts]) => {
      const tot = ts.filter((t) => t.type === 'gasto').reduce((s, t) => s + mine(t), 0);
      return `<div class="day-h"><span>${fmtDay(d)}</span><span>${tot ? money(tot) : ''}</span></div><div class="card list" style="margin-top:4px">${ts.map(txRow).join('')}</div>`;
    }).join('');
  }
  document.addEventListener('click', (e) => { const r = e.target.closest('.tx[data-id]'); if (r && !r.closest('dialog')) openTx(state.tx.find((t) => t.id === r.dataset.id)); });

  // ---------- Pareja ----------
  function sharedNet() {
    let net = 0; // positivo: tu pareja te debe
    state.tx.filter((t) => t.shared && t.type === 'gasto').forEach((t) => {
      const myPct = (t.split ?? S().share) / 100;
      net += t.paidBy === 'pareja' ? -t.amount * myPct : t.amount * (1 - myPct);
    });
    state.settles.forEach((s) => { net += s.payer === 'pareja' ? -s.amount : s.amount; });
    return Math.round(net);
  }
  function renderShared() {
    const net = sharedNet(), p = partnerName();
    const P = p.charAt(0).toUpperCase() + p.slice(1);
    $('#balance').innerHTML = `<div class="small muted">${net === 0 ? 'Están a mano' : net > 0 ? `${esc(P)} te debe` : `Le debes a ${esc(p)}`}</div>
      <div class="big">${money(Math.abs(net))}</div>
      <div class="row-btns">${net !== 0 ? `<button class="btn primary" id="settle">Marcar como saldado</button>` : ''}${S().partner ? '' : '<button class="btn" id="set-partner">Poner nombre</button>'}</div>`;
    $('#settle')?.addEventListener('click', () => {
      const snap = snapshot();
      state.settles.push({ id: uid(), date: dayKey(), amount: Math.abs(net), payer: net > 0 ? 'pareja' : 'yo' });
      save(); renderShared(); toast('Cuentas saldadas', snap);
    });
    $('#set-partner')?.addEventListener('click', () => { showTab('settings'); setTimeout(() => $('#s-partner').focus(), 80); });
    const c = cycle(0);
    const list = state.tx.filter((t) => t.shared && inRange(t, c.start, c.end)).sort(sortTx);
    const tot = list.reduce((s, t) => s + t.amount, 0);
    $('#shared-total').textContent = list.length ? `${money(tot)} este mes` : '';
    $('#shared-list').innerHTML = list.length ? list.map(txRow).join('') : '<div class="empty">Al registrar un gasto, activa “Gasto en conjunto” para dividirlo.</div>';
  }

  // ---------- Hoja de movimiento ----------
  let editing = null, txType = 'gasto', txCat = null, guessedCat = null;
  const fillSelect = (sel, opts, val) => { sel.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join(''); sel.value = String(val); };
  function renderTxCats() {
    const box = $('#tx-cats');
    if (txType === 'ingreso') { box.innerHTML = `<button type="button" class="on"><span class="dot" style="background:${INCOME_CAT.color}"></span>Ingreso</button>`; return; }
    box.innerHTML = state.cats.map((c) => `<button type="button" data-c="${c.id}" class="${c.id === txCat ? 'on' : ''}"><span class="dot" style="background:${c.color}"></span>${esc(c.name)}</button>`).join('');
  }
  $('#tx-cats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; txCat = b.dataset.c; renderTxCats(); });
  $('#tx-type').addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    txType = b.dataset.v;
    $$('#tx-type button').forEach((x) => x.classList.toggle('on', x === b));
    if (txType === 'gasto' && (!txCat || txCat === 'inc')) txCat = guessCat($('#tx-merchant').value);
    $('#tx-shared-wrap').classList.toggle('hidden', txType === 'ingreso');
    renderTxCats();
  });
  $('#tx-merchant').addEventListener('input', () => {
    if (txType !== 'gasto') return;
    const g = guessCat($('#tx-merchant').value);
    if (!editing && (txCat === guessedCat || !txCat)) { txCat = g; guessedCat = g; renderTxCats(); }
  });
  const moneyInput = (el) => el.addEventListener('input', () => {
    const n = pesos(el.value);
    el.value = n ? n.toLocaleString('es-CL') : '';
  });
  moneyInput($('#tx-amount'));
  $('#tx-shared').addEventListener('change', () => $('#tx-shared-box').classList.toggle('hidden', !$('#tx-shared').checked));

  function openTx(t) {
    editing = t || null;
    txType = t ? t.type : 'gasto';
    txCat = t ? t.cat : null; guessedCat = null;
    $('#tx-h').textContent = t ? 'Editar movimiento' : 'Nuevo movimiento';
    $$('#tx-type button').forEach((b) => b.classList.toggle('on', b.dataset.v === txType));
    $('#tx-amount').value = t ? t.amount.toLocaleString('es-CL') : '';
    $('#tx-merchant').value = t ? t.merchant : '';
    $('#tx-note').value = t ? t.note : '';
    $('#tx-date').value = t ? t.date : dayKey();
    $('#tx-shared').checked = !!(t && t.shared);
    $('#tx-shared-box').classList.toggle('hidden', !$('#tx-shared').checked);
    $('#tx-shared-wrap').classList.toggle('hidden', txType === 'ingreso');
    $('#tx-partner-lbl').textContent = S().partner ? `con ${S().partner}` : '';
    fillSelect($('#tx-paid'), [['yo', 'Yo'], ['pareja', esc(S().partner || 'Mi pareja')]], t ? t.paidBy : 'yo');
    fillSelect($('#tx-split'), [0, 25, 30, 40, 50, 60, 70, 75, 100].map((v) => [v, v + ' %']), t ? (t.split ?? S().share) : S().share);
    $('#tx-del').classList.toggle('hidden', !t);
    if (!txCat && txType === 'gasto') { txCat = guessCat(''); guessedCat = txCat; }
    renderTxCats();
    $('#tx-sheet').showModal();
    if (!t) setTimeout(() => $('#tx-amount').focus(), 60);
  }
  $('#fab').addEventListener('click', () => openTx());
  $('#tx-form').addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'save') return;
    const amount = pesos($('#tx-amount').value);
    if (!amount) { e.preventDefault(); $('#tx-amount').focus(); return; }
    const snap = snapshot();
    const data = {
      amount, type: txType, merchant: $('#tx-merchant').value.trim(), note: $('#tx-note').value.trim(),
      date: $('#tx-date').value || dayKey(), cat: txType === 'ingreso' ? 'inc' : (txCat || 'other'),
      shared: txType === 'gasto' && $('#tx-shared').checked, paidBy: $('#tx-paid').value, split: +$('#tx-split').value,
    };
    // aprender la categoría del comercio
    if (data.type === 'gasto' && data.merchant) { const k = ruleKey(data.merchant); if (k) state.rules[k] = data.cat; }
    if (editing) Object.assign(editing, data); else addTx(data, 'manual');
    save();
    const alert = data.type === 'gasto' ? checkAlerts() : '';
    renderAll();
    toast(alert || (editing ? 'Movimiento actualizado' : `${data.type === 'ingreso' ? 'Ingreso' : 'Gasto'} de ${money(amount)} registrado`), alert ? null : snap);
  });
  $('#tx-del').addEventListener('click', () => {
    if (!editing) return;
    const snap = snapshot();
    state.tx = state.tx.filter((t) => t !== editing);
    save(); $('#tx-sheet').close(); renderAll(); toast('Movimiento borrado', snap);
  });

  // ---------- Pegar ----------
  let parsed = [];
  function renderParsed() {
    parsed = parseText($('#paste-text').value);
    const fresh = parsed.filter((p) => !isDup(p));
    $('#parsed').innerHTML = parsed.length ? parsed.map((p) => {
      const c = catOf(p.cat), dup = isDup(p);
      return `<div class="tx" style="${dup ? 'opacity:.45' : ''}"><div class="ic" style="background:${c.color}">${esc(p.merchant.charAt(0).toUpperCase())}</div>
        <div class="t"><b>${esc(p.merchant)}</b><span>${esc(c.name)} · ${fmtDay(p.date, { day: 'numeric', month: 'short' })}${dup ? ' · ya registrado' : ''}</span></div>
        <div class="a ${p.type === 'ingreso' ? 'in' : ''}">${p.type === 'ingreso' ? '+' : ''}${money(p.amount)}</div></div>`;
    }).join('') : ($('#paste-text').value.trim() ? '<div class="empty">No encontré un monto. Revisa que el texto tenga el valor, por ejemplo $12.990.</div>' : '');
    $('#paste-add').disabled = !fresh.length;
    $('#paste-add').textContent = fresh.length > 1 ? `Agregar ${fresh.length}` : 'Agregar';
  }
  $('#paste-text').addEventListener('input', renderParsed);
  async function readClipboard() {
    try { const t = await navigator.clipboard.readText(); if (t) { $('#paste-text').value = t; renderParsed(); return true; } } catch (e) {}
    return false;
  }
  $('#paste-clip').addEventListener('click', async () => { if (!(await readClipboard())) toast('No pude leer el portapapeles; mantén presionado el cuadro y elige Pegar'); });
  $('#btn-paste').addEventListener('click', async () => {
    $('#paste-text').value = ''; renderParsed();
    $('#paste-sheet').showModal();
    await readClipboard();
  });
  $('#paste-add').addEventListener('click', () => {
    const fresh = parsed.filter((p) => !isDup(p));
    if (!fresh.length) return;
    const snap = snapshot();
    fresh.forEach((p) => addTx(p, p.type === 'ingreso' ? 'abono' : 'notificación'));
    save();
    const alert = checkAlerts();
    $('#paste-sheet').close(); renderAll();
    toast(alert || (fresh.length > 1 ? `${fresh.length} movimientos registrados` : `${fresh[0].merchant}: ${money(fresh[0].amount)} registrado`), alert ? null : snap);
  });

  // Registro por enlace (Atajos o correo): ?monto=12990&comercio=Lider o ?texto=...
  function importFromURL() {
    const q = new URLSearchParams(location.search);
    if (!q.has('monto') && !q.has('texto')) return;
    let items = [];
    if (q.has('texto')) items = parseText(q.get('texto'));
    else {
      const merchant = cleanMerchant(q.get('comercio') || q.get('nombre') || '');
      const type = q.get('tipo') === 'ingreso' ? 'ingreso' : 'gasto';
      items = [{ amount: parseMoney(q.get('monto')), merchant: merchant || (type === 'ingreso' ? 'Ingreso' : 'Gasto'), type, date: q.get('fecha') || dayKey(), cat: guessCat(merchant, type) }];
    }
    items = items.filter((p) => p.amount && !isDup(p));
    history.replaceState(null, '', location.pathname);
    if (!items.length) return;
    const snap = snapshot();
    items.forEach((p) => addTx(p, 'atajo'));
    save();
    const alert = checkAlerts();
    setTimeout(() => toast(alert || `${items[0].merchant}: ${money(items[0].amount)} registrado`, alert ? null : snap), 300);
  }

  // ---------- Ajustes ----------
  const dayOpts = Array.from({ length: 31 }, (_, i) => [i + 1, i + 1 === 31 ? '31 (último día)' : String(i + 1)]);
  function setMoneyField(el, val) { el.value = val ? money(val) : ''; }
  function bindMoney(el, get, set) {
    el.addEventListener('focus', () => { const v = get(); el.value = v ? v.toLocaleString('es-CL') : ''; });
    el.addEventListener('input', () => { const n = pesos(el.value); el.value = n ? n.toLocaleString('es-CL') : ''; });
    el.addEventListener('blur', () => { set(pesos(el.value)); save(); setMoneyField(el, get()); renderHome(); });
  }
  bindMoney($('#s-salary'), () => S().salary, (v) => (S().salary = v));
  bindMoney($('#s-lday'), () => S().limits.day, (v) => (S().limits.day = v));
  bindMoney($('#s-lweek'), () => S().limits.week, (v) => (S().limits.week = v));
  bindMoney($('#s-lmonth'), () => S().limits.month, (v) => (S().limits.month = v));
  $('#s-payday').addEventListener('change', (e) => { S().payday = +e.target.value; save(); per = 0; lper = 0; });
  $('#s-partner').addEventListener('change', (e) => { S().partner = e.target.value.trim(); save(); });
  $('#s-share').addEventListener('change', (e) => { S().share = +e.target.value; save(); });
  $('#s-notify').addEventListener('click', async () => {
    if (!('Notification' in window)) { toast('En iPhone, instala Delta en la pantalla de inicio para recibir avisos'); return; }
    const r = await Notification.requestPermission();
    renderSettings();
    toast(r === 'granted' ? 'Avisos activados' : 'Avisos no permitidos; igual verás el aviso dentro de Delta');
  });
  $('#s-theme').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; S().theme = b.dataset.t; save(); applyTheme(); renderSettings(); });

  function renderSettings() {
    setMoneyField($('#s-salary'), S().salary);
    setMoneyField($('#s-lday'), S().limits.day);
    setMoneyField($('#s-lweek'), S().limits.week);
    setMoneyField($('#s-lmonth'), S().limits.month);
    fillSelect($('#s-payday'), dayOpts, S().payday);
    $('#s-partner').value = S().partner;
    fillSelect($('#s-share'), [25, 30, 40, 50, 60, 70, 75].map((v) => [v, v + ' %']), S().share);
    const perm = 'Notification' in window ? Notification.permission : 'na';
    $('#s-notify').textContent = perm === 'granted' ? 'Activados' : 'Activar avisos';
    $('#s-notify').disabled = perm === 'granted';
    $$('#s-theme button').forEach((b) => b.classList.toggle('on', b.dataset.t === S().theme));
    // categorías
    $('#cat-list').innerHTML = state.cats.map((c) => `<div class="cat-edit" data-id="${c.id}">
      <input type="color" value="${c.color}" aria-label="Color"><input type="text" value="${esc(c.name)}" aria-label="Nombre">
      <button aria-label="Borrar categoría">×</button></div>`).join('');
    // gastos fijos
    $('#fixed-list').innerHTML = state.fixed.length ? state.fixed.map((f) => {
      const c = catOf(f.cat);
      return `<div class="tx" data-fx="${f.id}"><div class="ic" style="background:${c.color}">${esc(f.name.charAt(0).toUpperCase())}</div><div class="t"><b>${esc(f.name)}</b><span>Día ${f.day} · ${esc(c.name)}${f.shared ? ' · en conjunto' : ''}</span></div><div class="a">${money(f.amount)}</div></div>`;
    }).join('') : '<div class="empty" style="padding:12px">Arriendo, cuentas o suscripciones: se registran solos cada mes.</div>';
  }
  $('#cat-list').addEventListener('change', (e) => {
    const row = e.target.closest('.cat-edit'); if (!row) return;
    const c = state.cats.find((x) => x.id === row.dataset.id); if (!c) return;
    if (e.target.type === 'color') c.color = e.target.value; else c.name = e.target.value.trim() || c.name;
    save(); renderHome();
  });
  $('#cat-list').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.closest('.cat-edit').dataset.id;
    if (state.cats.length <= 1) return;
    const snap = snapshot();
    const fallback = state.cats.find((c) => c.id === 'other' && c.id !== id) || state.cats.find((c) => c.id !== id);
    state.tx.forEach((t) => { if (t.cat === id) t.cat = fallback.id; });
    state.fixed.forEach((f) => { if (f.cat === id) f.cat = fallback.id; });
    Object.keys(state.rules).forEach((k) => { if (state.rules[k] === id) delete state.rules[k]; });
    state.cats = state.cats.filter((c) => c.id !== id);
    save(); renderSettings(); toast(`Categoría borrada; sus gastos pasaron a ${fallback.name}`, snap);
  });
  $('#add-cat').addEventListener('click', () => {
    const colors = ['#6EA1C0', '#E6B98A', '#8FB996', '#B79CD9', '#E7A49C', '#D9C36E', '#7FC6C6', '#D99CB8'];
    state.cats.push({ id: uid(), name: 'Nueva categoría', color: colors[state.cats.length % colors.length] });
    save(); renderSettings();
    const inputs = $$('#cat-list input[type=text]'); const last = inputs[inputs.length - 1]; last.focus(); last.select();
  });

  // gastos fijos
  let fxEditing = null, fxCat = null;
  function renderFxCats() { $('#fx-cats').innerHTML = state.cats.map((c) => `<button type="button" data-c="${c.id}" class="${c.id === fxCat ? 'on' : ''}"><span class="dot" style="background:${c.color}"></span>${esc(c.name)}</button>`).join(''); }
  $('#fx-cats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { fxCat = b.dataset.c; renderFxCats(); } });
  moneyInput($('#fx-amount'));
  function openFixed(f) {
    fxEditing = f || null; fxCat = f ? f.cat : (state.cats.find((c) => c.id === 'home') || state.cats[0]).id;
    $('#fx-h').textContent = f ? 'Editar gasto fijo' : 'Nuevo gasto fijo';
    $('#fx-name').value = f ? f.name : '';
    $('#fx-amount').value = f ? f.amount.toLocaleString('es-CL') : '';
    fillSelect($('#fx-day'), dayOpts, f ? f.day : new Date().getDate());
    $('#fx-shared').checked = !!(f && f.shared);
    $('#fx-del').classList.toggle('hidden', !f);
    renderFxCats();
    $('#fixed-sheet').showModal();
  }
  $('#add-fixed').addEventListener('click', () => openFixed());
  $('#fixed-list').addEventListener('click', (e) => { const r = e.target.closest('[data-fx]'); if (r) openFixed(state.fixed.find((f) => f.id === r.dataset.fx)); });
  $('#fixed-form').addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'save') return;
    const name = $('#fx-name').value.trim(), amount = pesos($('#fx-amount').value);
    if (!name || !amount) { e.preventDefault(); (name ? $('#fx-amount') : $('#fx-name')).focus(); return; }
    const data = { name, amount, day: +$('#fx-day').value, cat: fxCat, shared: $('#fx-shared').checked };
    if (fxEditing) Object.assign(fxEditing, data); else state.fixed.push({ id: uid(), created: dayKey(), ...data });
    save(); ensureFixed(); renderAll(); toast(fxEditing ? 'Gasto fijo actualizado' : 'Gasto fijo agregado; se registrará cada mes');
  });
  $('#fx-del').addEventListener('click', () => {
    const snap = snapshot();
    state.fixed = state.fixed.filter((f) => f !== fxEditing);
    save(); $('#fixed-sheet').close(); renderAll(); toast('Gasto fijo borrado', snap);
  });

  // respaldo
  $('#exp').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `delta-finance-respaldo-${dayKey()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('#imp').addEventListener('click', () => $('#imp-file').click());
  $('#imp-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const p = JSON.parse(await f.text()); if (!p || !Array.isArray(p.tx)) throw 0; const snap = snapshot(); localStorage.setItem(KEY, JSON.stringify(p)); state = load(); save(); applyTheme(); renderAll(); toast('Respaldo importado', snap); }
    catch (err) { toast('Ese archivo no es un respaldo de Delta'); }
    e.target.value = '';
  });

  // ---------- Tema ----------
  function applyTheme() {
    const t = S().theme;
    try { localStorage.setItem('deltaf-theme', t); } catch (e) {}
    if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
    const light = t === 'light' || (t === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
    $('meta[name=theme-color]').setAttribute('content', light ? '#EAE0C8' : '#202833');
  }

  // ---------- Bienvenida ----------
  function openOnboarding() {
    fillSelect($('#ob-payday'), dayOpts, S().payday);
    moneyInput($('#ob-salary')); moneyInput($('#ob-limit'));
    $('#onboard').classList.remove('hidden');
  }
  $('#ob-go').addEventListener('click', () => {
    S().salary = pesos($('#ob-salary').value);
    S().payday = +$('#ob-payday').value;
    const lim = pesos($('#ob-limit').value);
    if (lim) { S().limits.month = lim; S().limits.week = Math.round(lim / 4.3 / 1000) * 1000; S().limits.day = Math.round(lim / 30 / 500) * 500; }
    S().onboarded = true; save();
    $('#onboard').classList.add('hidden');
    renderAll();
    if (lim) toast('Límites listos: puedes ajustarlos en Ajustes');
  });

  // ---------- Render ----------
  function render() {
    if (tab === 'home') renderHome();
    else if (tab === 'list') renderList();
    else if (tab === 'shared') renderShared();
    else renderSettings();
  }
  function renderAll() { renderHome(); renderList(); renderShared(); renderSettings(); }

  // Inicio
  applyTheme();
  ensureFixed();
  importFromURL();
  renderAll();
  if (!S().onboarded) openOnboarding();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { ensureFixed(); render(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  // para pruebas
  window.__delta = { parseText, parseMoney, guessCat, get state() { return state; } };
})();
