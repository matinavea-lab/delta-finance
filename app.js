// Phinance — control de gastos simple (PWA). Datos guardados en localStorage.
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
  // Emoji según el nombre de la categoría (se reconoce al crearla; se puede cambiar)
  const EMOJI_RULES = [
    [/super|mercado|almac|feria|abarrote|despensa/, '🛒'], [/comida|almuerzo|restoran|restaurant|delivery|aliment|cena|food/, '🍴'],
    [/caf[eé]|cafeter/, '☕'], [/salida|carrete|bar\b|trago|cerveza|copete|fiesta/, '🍻'], [/transp|micro|metro|uber|taxi|pasaje|movil/, '🚌'],
    [/bencina|combust|nafta|gasolin|petr[oó]leo/, '⛽'], [/auto|coche|veh[ií]c|estacion|peaje|tag|mec[aá]nic/, '🚗'], [/hogar|casa|depa|arriendo|alquiler|dividendo|hipotec/, '🏠'],
    [/luz|electric|agua|gas\b|gas |cuenta|servicio b[aá]sic|internet|tel[eé]fono|celular|plan/, '💡'], [/salud|m[eé]dic|doctor|farmac|remedio|cl[ií]nica|dental|dentista|isapre|fonasa/, '💊'],
    [/gym|gimnasio|deporte|f[uú]tbol|entren|fit/, '🏋️'], [/ocio|entreten|panorama|cine|juego|hobby/, '🎉'], [/suscrip|netflix|spotify|streaming|apps?\b/, '📺'],
    [/compra|tienda|shopping/, '🛍️'], [/ropa|vestuario|zapat|moda/, '👕'], [/educa|colegio|universidad|u\b|curso|libro|estudi|matr[ií]cula|arancel/, '🎓'],
    [/viaje|vacacion|hotel|vuelo|avi[oó]n|turismo/, '✈️'], [/mascota|perro|gato|veterin/, '🐶'], [/regalo|cumple/, '🎁'], [/ni[nñ]o|hijo|beb[eé]|guarder/, '🧸'],
    [/belleza|peluquer|barber|est[eé]tica|cosm[eé]t/, '💇'], [/ahorro|inversi[oó]n/, '🐷'], [/deuda|cr[eé]dito|pr[eé]stamo|tarjeta|banco|comisi/, '💳'],
    [/donaci|iglesia|ayuda/, '🤝'], [/trabajo|oficina|negocio/, '💼'], [/tecnolog|computa|electr[oó]nic/, '💻'], [/seguro/, '🛡️'], [/impuesto|contribuci|sii/, '🧾'],
    [/pareja|cita/, '❤️'], [/familia/, '👪'], [/otro|vario|misc/, '📦'],
  ];
  function guessEmoji(name) {
    const n = String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const r = EMOJI_RULES.find(([re]) => re.test(n));
    return r ? r[1] : '🏷️';
  }
  const dotOf = (c) => `<span class="dot emo" style="background:${c.color}">${c.emoji || guessEmoji(c.name)}</span>`;
  const icOf = (c) => `<div class="ic emo" style="background:${c.color}">${c.emoji || guessEmoji(c.name)}</div>`;
  const CAT_DEFAULTS = [
    ['super', 'Supermercado', '#6EA1C0'], ['food', 'Comida', '#E6B98A'], ['transp', 'Transporte', '#8FB996'],
    ['home', 'Hogar', '#B79CD9'], ['health', 'Salud', '#E7A49C'], ['fun', 'Ocio', '#D9C36E'],
    ['subs', 'Suscripciones', '#7FC6C6'], ['shop', 'Compras', '#D99CB8'], ['other', 'Otros', '#93AAB9'],
  ].map(([id, name, color]) => ({ id, name, color, emoji: guessEmoji(name) }));
  const INCOME_CAT = { id: 'inc', name: 'Ingreso', color: '#6F7D8E', emoji: '💰' };
  const BIZ_CAT = { id: 'biz', name: 'Negocio', color: '#BFA97A', emoji: '💼' };

  // Versión del formato de datos. Las actualizaciones solo AGREGAN campos: nunca se borra ni reinicia lo guardado.
  const DATA_VERSION = 3;
  const defaults = () => ({
    v: DATA_VERSION, tx: [], cats: CAT_DEFAULTS.map((c) => ({ ...c })), rules: {}, fixed: [], settles: [],
    settings: { name: '', salary: 0, payday: 1, limits: { day: 0, week: 0, month: 0 }, partner: '', share: 50, theme: 'auto', onboarded: false },
    alerts: {}, fixedDone: {}, deleted: {},
    groups: [], groupFixedDone: {},
    budgets: {}, budgetHist: {},
    biz: null, bizs: [], bizTx: [], seenShared: {}, bills: [], payInfo: {}, payAccts: [], pms: [],
    meta: { updatedAt: 0, lastSync: 0 },
  });
  function migrate(p) {
    const d = defaults();
    const out = { ...d, ...p, settings: { ...d.settings, ...p.settings, limits: { ...d.settings.limits, ...(p.settings || {}).limits } }, meta: { ...d.meta, ...p.meta } };
    if ((p.v || 1) < 2) {
      // v1 → v2: marca de edición por movimiento (para sincronizar sin perder nada)
      out.tx = (out.tx || []).map((t) => ({ ...t, u: t.u || t.created || Date.now() }));
      out.fixed = (out.fixed || []).map((f) => ({ ...f, u: f.u || Date.now() }));
    }
    // v2 → v3: varios negocios (el que existía pasa a ser el primero) y emoji por categoría
    out.bizs = Array.isArray(out.bizs) ? out.bizs : [];
    if (out.biz && !out.bizs.length) out.bizs = [{ ...out.biz, id: out.biz.id || 'biz-principal', u: out.biz.u || Date.now() }];
    out.biz = null;
    if (out.bizs.length) out.bizTx = (out.bizTx || []).map((t) => (t.bizId ? t : { ...t, bizId: out.bizs[0].id }));
    out.cats = (out.cats || []).map((c) => (c.emoji ? c : { ...c, emoji: guessEmoji(c.name) }));
    // los datos de transferencia pasan a ser una lista de cuentas
    out.payAccts = Array.isArray(out.payAccts) ? out.payAccts : [];
    if (!out.payAccts.length && out.payInfo && (out.payInfo.num || out.payInfo.bank || out.payInfo.rut)) out.payAccts = [{ id: 'acct-1', ...out.payInfo, u: Date.now() }];
    out.v = DATA_VERSION;
    return out;
  }
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (!raw) return defaults();
    try {
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') throw new Error('formato');
      if ((p.v || 1) < DATA_VERSION) { try { localStorage.setItem(`${KEY}-respaldo-v${p.v || 1}`, raw); } catch (e) {} }
      return migrate(p);
    } catch (e) {
      // nunca perder datos: si algo no se puede leer, se guarda una copia aparte antes de seguir
      try { localStorage.setItem(`${KEY}-ilegible-${Date.now()}`, raw); } catch (e2) {}
      return defaults();
    }
  }
  let state = load();
  try { if (localStorage.getItem(KEY) && JSON.parse(localStorage.getItem(KEY)).v !== DATA_VERSION) localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  let onSaved = () => {};
  const save = (opts = {}) => {
    if (!opts.silent) state.meta.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    if (!opts.silent) onSaved();
  };
  const touch = (o) => { o.u = Date.now(); return o; };
  const markDeleted = (id) => { state.deleted[id] = Date.now(); };
  const snapshot = () => JSON.stringify(state);
  const S = () => state.settings;
  const catOf = (id) => id === 'inc' ? INCOME_CAT : id === 'biz' ? BIZ_CAT : (state.cats.find((c) => c.id === id) || state.cats.find((c) => c.id === 'other') || CAT_DEFAULTS[8]);
  const partnerName = () => S().partner.trim() || 'tu pareja';

  // ---------- Periodos (de día de pago a día de pago) ----------
  // Feriados de Chile que pueden caer a fin de mes (para el "último día hábil")
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mo - 1, da);
  }
  const holidayCache = {};
  function holidays(y) {
    if (holidayCache[y]) return holidayCache[y];
    const set = new Set(), add = (d) => set.add(dayKey(d)), on = (m, d) => new Date(y, m - 1, d);
    // trasladables al lunes (San Pedro y San Pablo, Encuentro de dos mundos)
    const moveMonday = (d) => { const w = d.getDay(); if (w === 2 || w === 3 || w === 4) return addDays(d, 1 - w); if (w === 5) return addDays(d, 3); return d; };
    [[1, 1], [5, 1], [5, 21], [6, 20], [7, 16], [8, 15], [9, 18], [9, 19], [11, 1], [12, 8], [12, 25], [12, 31]].forEach(([m, d]) => add(on(m, d))); // 31-dic: feriado bancario
    add(moveMonday(on(6, 29))); add(moveMonday(on(10, 12)));
    const ev = on(10, 31), w = ev.getDay(); add(w === 2 ? addDays(ev, -4) : w === 3 ? addDays(ev, 2) : ev);
    const gf = addDays(easter(y), -2); add(gf); add(addDays(gf, 1));
    return (holidayCache[y] = set);
  }
  function lastBusinessDay(y, m) {
    let d = new Date(y, m, daysIn(y, m));
    while (d.getDay() === 0 || d.getDay() === 6 || holidays(d.getFullYear()).has(dayKey(d))) d = addDays(d, -1);
    return d;
  }
  function payDate(y, m) { return S().payday === -1 ? lastBusinessDay(y, m) : new Date(y, m, Math.min(S().payday || 1, daysIn(y, m))); }
  function cycle(offset = 0) {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    let y = t.getFullYear(), m = t.getMonth();
    if (t < payDate(y, m)) m -= 1;
    m += offset;
    const start = payDate(new Date(y, m, 1).getFullYear(), new Date(y, m, 1).getMonth());
    const nx = new Date(y, m + 1, 1);
    const end = addDays(payDate(nx.getFullYear(), nx.getMonth()), -1);
    return { start: dayKey(start), end: dayKey(end), startD: start, endD: end, off: offset };
  }
  function cycleTitle(c) {
    if ((S().payday || 1) === 1) return c.startD.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
    const o = { day: 'numeric', month: 'short' };
    return `${c.startD.toLocaleDateString('es-CL', o)} – ${c.endD.toLocaleDateString('es-CL', o)}`;
  }
  const inRange = (t, a, b) => t.date >= a && t.date <= b;

  // lo que me corresponde de un movimiento
  const mine = (t) => t.shared ? Math.round(t.amount * (t.split ?? S().share) / 100) : t.amount;
  // Todos los movimientos personales: los propios + tu parte de los grupos + el negocio (si eliges "todo junto")
  const allTx = () => state.tx.flatMap(expandInst).concat(groupTx(), bizPersonalTx());

  // ---------- Medios de pago y cuotas ----------
  const PM_KINDS = { credito: 'Crédito', debito: 'Débito', efectivo: 'Efectivo', transfer: 'Transferencia' };
  const pmById = (id) => state.pms.find((p) => p.id === id);
  const pmLabel = (p) => p ? `${p.name || PM_KINDS[p.kind]}${p.last4 ? ' ••' + p.last4 : ''}` : '';
  const isCredit = (p) => p && p.kind === 'credito';
  // fecha en que se cobra la cuota k (1..n): con día de facturación, en cada estado de cuenta; si no, el mismo día de los meses siguientes
  function cuotaDate(t, k) {
    const [y, m, d] = t.date.split('-').map(Number), p = pmById(t.pm), bd = p && p.billDay;
    if (bd) { const first = d <= bd ? m - 1 : m; const mm = first + k - 1; return dayKey(new Date(y, mm, Math.min(bd, daysIn(y + Math.floor(mm / 12), ((mm % 12) + 12) % 12)))); }
    const mm = m - 1 + k; return dayKey(new Date(y, mm, Math.min(d, daysIn(y + Math.floor(mm / 12), ((mm % 12) + 12) % 12))));
  }
  const instEach = (t) => t.instAmt || Math.round(t.amount / t.inst);
  // una compra en cuotas cuenta en cada mes solo la cuota que se paga ese mes
  function expandInst(t) {
    if (!(t.type === 'gasto' && t.inst >= 2)) return [t];
    const n = t.inst, each = instEach(t), out = [];
    for (let k = 1; k <= n; k++) {
      const amt = t.instAmt ? each : k < n ? each : t.amount - each * (n - 1);
      out.push({ ...t, id: `${t.id}#${k}`, parent: t.id, amount: amt, total: t.amount, date: cuotaDate(t, k), instK: k });
    }
    return out;
  }
  const pendingInst = (pmId) => { const today = dayKey(); return state.tx.filter((t) => t.inst >= 2 && t.type === 'gasto' && (!pmId || t.pm === pmId)).flatMap(expandInst).filter((c) => c.date > today); };
  const spentBetween = (a, b) => allTx().filter((t) => t.type === 'gasto' && inRange(t, a, b)).reduce((s, t) => s + mine(t), 0);
  const incomeBetween = (a, b) => allTx().filter((t) => t.type === 'ingreso' && inRange(t, a, b)).reduce((s, t) => s + t.amount, 0);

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
    ctx = ctx.replace(/(?:con\s+)?tarjeta\s+de\s+(?:cr[eé]dito|d[eé]bito)\s*(?:terminad[ao]\s*(?:en)?\s*\d{4})?|terminad[ao]\s*(?:en)?\s*\d{4}/gi, ' ');
    const pats = [
      /comercio\s*:?\s*([^\n]+)/i,
      /\ben\s+(?!el\b|la\b|tu\b|su\b|\d)([^\n]+)/i,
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
      const o = { amount: f.amount, merchant, type, date: findDate(whole), cat: guessCat(merchant, type) };
      if (type === 'gasto') { const pm = findPm(whole); if (pm) o.pm = pm.id; const cu = whole.match(/(\d{1,2})\s*cuotas/i); if (cu && +cu[1] >= 2 && isCredit(pm)) o.inst = +cu[1]; }
      out.push(o);
    });
    return out;
  }
  // reconoce la tarjeta en el texto del banco: "terminada en 1234", "****1234" o el nombre del banco
  function findPm(text) {
    const m = text.match(/(?:terminad[ao]\s*(?:en)?|terminaci[oó]n|final(?:izada)?\s*en|[*x•]{2,}\s*)\s*(\d{4})/i);
    if (m) { const p = state.pms.find((x) => x.last4 === m[1]); if (p) return p; }
    const n = norm(text);
    const byBank = state.pms.filter((p) => p.bank && n.includes(norm(p.bank)));
    if (byBank.length === 1) return byBank[0];
    const kind = /cr[eé]dito/i.test(text) ? 'credito' : /d[eé]bito|redcompra|cuenta (?:rut|vista|corriente)/i.test(text) ? 'debito' : '';
    if (byBank.length > 1 && kind) { const k = byBank.filter((p) => p.kind === kind); if (k.length === 1) return k[0]; }
    return null;
  }
  const isDup = (p) => state.tx.some((t) => t.amount === p.amount && t.date === p.date && ruleKey(t.merchant) === ruleKey(p.merchant));

  // ---------- Movimientos ----------
  function addTx(p, source = 'manual') {
    const t = { id: uid(), date: p.date || dayKey(), amount: Math.round(p.amount), type: p.type || 'gasto', merchant: p.merchant || '', note: p.note || '', cat: p.cat || guessCat(p.merchant, p.type), source, created: Date.now(), u: Date.now() };
    if (p.shared) Object.assign(t, { shared: true, paidBy: p.paidBy || 'yo', split: p.split ?? S().share });
    if (p.pm) t.pm = p.pm;
    if (p.inst >= 2) { t.inst = p.inst; if (p.instAmt) t.instAmt = p.instAmt; }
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
      if (f.group) { ensureGroupFixed(f, k, dayKey(d)); return; }
      addTx({ amount: f.amount, merchant: f.name, cat: f.cat, date: dayKey(d), shared: f.shared, paidBy: 'yo', split: f.split, pm: f.pm && pmById(f.pm) ? f.pm : null }, 'fijo');
      state.fixedDone[k] = true; added++;
    });
    if (added) save();
  }

  // ---------- Medios de pago: ajustes, resumen y detalle ----------
  const PM_ICON = { credito: '💳', debito: '🏦', efectivo: '💵', transfer: '↔️' };
  let pmEditing = null, pmKind = 'credito', pmFromTx = false;
  const billOpts = [['0', 'No sé / sin día']].concat([...Array(31)].map((_, i) => [String(i + 1), `Día ${i + 1}`]));
  function openPm(p, fromTx) {
    pmEditing = p || null; pmFromTx = fromTx === 'fx' ? 'fx' : !!fromTx; pmKind = p ? p.kind : 'credito';
    $('#pm-h').textContent = p ? 'Editar medio de pago' : 'Nuevo medio de pago';
    $('#pm-bank').value = p ? p.bank || '' : ''; $('#pm-name').value = p ? p.name || '' : ''; $('#pm-last4').value = p ? p.last4 || '' : '';
    fillSelect($('#pm-bill'), billOpts, p ? p.billDay || 0 : 0);
    setMoneyField($('#pm-limit'), p ? p.limit || 0 : 0);
    $('#pm-del').classList.toggle('hidden', !p);
    renderPmKind();
    $('#pm-sheet').showModal();
  }
  function renderPmKind() {
    $$('#pm-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === pmKind));
    $('#pm-credit').classList.toggle('hidden', pmKind !== 'credito');
    $('#pm-bank-wrap').classList.toggle('hidden', pmKind === 'efectivo');
    $('#pm-last4-wrap').classList.toggle('hidden', pmKind === 'efectivo' || pmKind === 'transfer');
  }
  $('#pm-kind').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { pmKind = b.dataset.k; renderPmKind(); } });
  $('#add-pm').addEventListener('click', () => openPm());
  $('#pm-list').addEventListener('click', (e) => { const r = e.target.closest('[data-pmid]'); if (r) openPm(pmById(r.dataset.pmid)); });
  $('#pm-form').addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'save') return;
    const last4 = $('#pm-last4').value.replace(/\D/g, '').slice(-4);
    const d = { kind: pmKind, bank: pmKind === 'efectivo' ? '' : $('#pm-bank').value.trim(), name: $('#pm-name').value.trim(), last4: pmKind === 'credito' || pmKind === 'debito' ? last4 : '',
      billDay: pmKind === 'credito' ? +$('#pm-bill').value || 0 : 0, limit: pmKind === 'credito' ? pesos($('#pm-limit').value) || 0 : 0 };
    if (!d.name && !d.bank) d.name = PM_KINDS[d.kind];
    if (pmEditing) touch(Object.assign(pmEditing, d)); else { const p = touch({ id: uid(), ...d }); state.pms.push(p); if (pmFromTx === 'fx') fxPm = p.id; else if (pmFromTx) txPm = p.id; }
    save(); renderAll(); if ($('#tx-sheet').open) renderTxPm(); if ($('#fixed-sheet').open) renderFxPm();
    toast(pmEditing ? 'Medio de pago actualizado' : `${pmLabel(pmEditing || state.pms[state.pms.length - 1])} agregado`);
  });
  $('#pm-del').addEventListener('click', () => {
    if (!pmEditing) return;
    const snap = snapshot();
    state.pms = state.pms.filter((p) => p !== pmEditing); markDeleted(pmEditing.id);
    if (S().lastPm === pmEditing.id) S().lastPm = '';
    save(); $('#pm-sheet').close(); renderAll(); toast('Medio de pago borrado; sus gastos quedan sin medio de pago', snap);
  });
  // resumen por banco y tarjeta en Inicio
  function pmStats(p, c) {
    const spent = allTx().filter((t) => t.type === 'gasto' && t.pm === p.id && inRange(t, c.start, c.end)).reduce((s, t) => s + t.amount, 0);
    const pend = isCredit(p) ? pendingInst(p.id) : [], debt = pend.reduce((s, t) => s + t.amount, 0);
    const end = pend.length ? pend.reduce((a, t) => (t.date > a ? t.date : a), '') : '';
    // uso aproximado del cupo: cuotas por pagar + compras sin cuotas desde la última facturación
    let used = null;
    if (isCredit(p) && p.limit) {
      const t = new Date(); let since;
      if (p.billDay) { const bd = new Date(t.getFullYear(), t.getMonth(), Math.min(p.billDay, daysIn(t.getFullYear(), t.getMonth()))); since = dayKey(bd <= t ? addDays(bd, 1) : addDays(new Date(t.getFullYear(), t.getMonth() - 1, Math.min(p.billDay, daysIn(t.getFullYear(), t.getMonth() - 1))), 1)); }
      else since = c.start;
      const open = state.tx.filter((x) => x.type === 'gasto' && x.pm === p.id && !(x.inst >= 2) && x.date >= since).reduce((s, x) => s + x.amount, 0);
      used = debt + open + allTx().filter((x) => x.instK && x.pm === p.id && x.date >= since && x.date <= dayKey()).reduce((s, x) => s + x.amount, 0);
    }
    return { spent, debt, end, n: new Set(pend.map((x) => x.parent)).size, used };
  }
  function renderPmHome() {
    const box = $('#sp-bank'); if (!box) return;
    if (!state.pms.length) { box.innerHTML = '<div class="empty">Agrega tus tarjetas y cuentas para ver cuánto gastas con cada una.<br><button type="button" class="link" id="pm-goedit">Agregar medios de pago</button></div>'; return; }
    const c = cycle(per), byBank = {};
    state.pms.forEach((p) => { const k = p.bank || PM_KINDS[p.kind]; (byBank[k] = byBank[k] || []).push(p); });
    const none = allTx().filter((t) => t.type === 'gasto' && !t.virtual && !t.pm && inRange(t, c.start, c.end)).reduce((s2, t) => s2 + t.amount, 0);
    box.innerHTML = `<div class="sp-sub"><span>${state.pms.length} ${state.pms.length === 1 ? 'medio de pago' : 'medios de pago'}</span><button type="button" class="link" id="pm-goedit">Editar</button></div>${Object.entries(byBank).map(([bank, ps]) => {
      const st = ps.map((p) => [p, pmStats(p, c)]), tot = st.reduce((s2, [, x]) => s2 + x.spent, 0);
      return `<div class="pm-bank"><div class="pm-bh"><b>${esc(bank)}</b><span>${money(tot)}</span></div>${st.map(([p, x]) => `<button class="pm-row" data-pmv="${p.id}"><span class="pm-n">${PM_ICON[p.kind]} ${esc(pmLabel(p))}</span><span class="pm-v">${money(x.spent)}</span>${x.debt ? `<small>${x.n} ${x.n === 1 ? 'compra' : 'compras'} en cuotas · debes ${money(x.debt)} hasta ${new Date(x.end + 'T12:00').toLocaleDateString('es-CL', { month: 'short', year: 'numeric' })}</small>` : ''}${x.used != null ? `<small class="${x.used > p.limit ? 'over' : ''}">Cupo disponible aprox. ${money(Math.max(0, p.limit - x.used))} de ${money(p.limit)}</small>` : ''}</button>`).join('')}</div>`;
    }).join('')}${none ? `<p class="small muted pm-none">${money(none)} este periodo sin medio de pago. Puedes asignarlo editando cada gasto.</p>` : ''}`;
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-pmv]'); if (b) openPmView(b.dataset.pmv); });
  document.addEventListener('click', (e) => { if (e.target.closest('#pm-goedit')) openPf('medios'); });
  function openPmView(id) {
    const p = pmById(id); if (!p) return;
    const c = cycle(per), x = pmStats(p, c);
    const list = allTx().filter((t) => t.type === 'gasto' && t.pm === p.id && inRange(t, c.start, c.end)).sort(sortTx);
    const pend = isCredit(p) ? pendingInst(p.id) : [];
    const byParent = {}; pend.forEach((t) => (byParent[t.parent] = byParent[t.parent] || []).push(t));
    $('#pmv-h').textContent = pmLabel(p);
    $('#pmv-body').innerHTML = `<p class="small muted">${esc([p.bank, PM_KINDS[p.kind], isCredit(p) && p.billDay ? `factura el día ${p.billDay}` : ''].filter(Boolean).join(' · '))}</p>
      <div class="pmv-stats"><div><small>Este periodo</small><b>${money(x.spent)}</b></div>${isCredit(p) ? `<div><small>Cuotas por pagar</small><b>${money(x.debt)}</b></div>` : ''}${x.used != null ? `<div><small>Cupo disponible aprox.</small><b>${money(Math.max(0, p.limit - x.used))}</b></div>` : ''}</div>
      ${Object.keys(byParent).length ? `<div class="sec"><h3>Compras en cuotas</h3></div><div class="card list">${Object.values(byParent).map((cs) => { const t0 = cs[0], left = cs.length; return `<div class="tx" data-id="${t0.parent}">${icOf(catOf(t0.cat))}<div class="t"><b>${esc(t0.merchant || catOf(t0.cat).name)}</b><span>Quedan ${left} de ${t0.inst} cuotas · termina ${new Date(cs[cs.length - 1].date + 'T12:00').toLocaleDateString('es-CL', { month: 'short', year: 'numeric' })}</span></div><div class="a">${money(cs.reduce((s, t) => s + t.amount, 0))}<small>${money(t0.amount)} al mes</small></div></div>`; }).join('')}</div>` : ''}
      <div class="sec"><h3>Movimientos del periodo</h3></div><div class="card list">${list.length ? list.map(txRow).join('') : '<div class="empty">Sin gastos con este medio en el periodo.</div>'}</div>
      <div class="sheet-actions"><button class="btn" id="pmv-edit">Editar tarjeta</button></div>`;
    $('#pmv-edit').onclick = () => { $('#pmv-sheet').close(); openPm(p); };
    $('#pmv-sheet').showModal();
  }
  $('#pmv-body').addEventListener('click', (e) => { const r = e.target.closest('.tx[data-id]'); if (!r) return; const t = state.tx.find((x) => x.id === r.dataset.id.split('#')[0]); if (t) { $('#pmv-sheet').close(); openTx(t); } });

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
    // presupuestos por categoría (mes actual)
    const c = cycle(0), bud = state.budgets || {}, by = spendByCat(c);
    Object.keys(bud).forEach((id) => {
      if (!bud[id]) return;
      const v = by[id] || 0, pct = v / bud[id], name = catOf(id).name;
      [1, 0.8].some((th) => {
        if (pct < th) return false;
        const key = `cat:${id}:${c.start}:${th}`;
        if (!state.alerts[key]) {
          state.alerts[key] = true;
          if (th === 1) state.alerts[`cat:${id}:${c.start}:0.8`] = true;
          const m = th === 1 ? `Superaste el presupuesto de ${name}: ${money(v)} de ${money(bud[id])}.` : `Llevas el ${Math.round(pct * 100)} % del presupuesto de ${name}: quedan ${money(bud[id] - v)}.`;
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
    try { if ('Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then((r) => r.showNotification('Phinance', { body, icon: 'icons/icon-192.png' })); } catch (e) {}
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
  const TITLES = { home: 'Inicio', list: 'Movimientos', shared: 'Compartidos', biz: 'Negocio', settings: 'Perfil' };
  let tab = 'home';
  function showTab(t) {
    if (t !== 'settings' && window.PfPanel) PfPanel.left();
    tab = t;
    $$('.tab').forEach((s) => s.classList.toggle('active', s.id === 'tab-' + t));
    $$('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    $('#title').textContent = TITLES[t];
    $('#fab').classList.toggle('hidden', t === 'settings' || (t === 'biz' && !B()) || (t === 'shared' && !openGroupId));
    $('#fab-bill').classList.toggle('hidden', !(t === 'home' || t === 'list' || (t === 'shared' && openGroupId)));
    $('#btn-settings').classList.toggle('on', t === 'settings');
    window.scrollTo(0, 0);
    render();
    if (t === 'shared') refreshGroups();
  }
  // la burbuja del perfil abre la cinta con los títulos; cada uno abre su ventana
  const pfAv = () => { const h = $('#pf-hero'); return h ? h.innerHTML : ''; };
  PfPanel.init({
    btn: $('#btn-settings'), root: $('#tab-settings'),
    header: () => `<div class="pfp-me">${pfAv()}</div>`,
    currentTab: () => tab,
    showPage: (title) => { if (tab !== 'settings') showTab('settings'); $('#title').textContent = title; $('#btn-settings').classList.add('on'); },
    leave: (prev) => showTab(prev && prev !== 'settings' ? prev : 'home'),
  });
  const openPf = (id, focus) => PfPanel.show(id, focus);
  $$('.tabbar button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $$('[data-go]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.go === 'settings') { openPf(b.dataset.focus === 'limits' ? 'limites' : 'cuenta'); return; } showTab(b.dataset.go); }));

  // ---------- Inicio ----------
  let per = 0, heroShownUntil = 0, heroTimer = null, chartMode = 'dia', spPane = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden && heroShownUntil) { heroShownUntil = 0; clearTimeout(heroTimer); renderHome(); } });
  $('#per-prev').addEventListener('click', () => { per--; renderHome(); });
  $('#per-next').addEventListener('click', () => { if (per < 0) { per++; renderHome(); } });

  function txRow(t) {
    const c = catOf(t.cat);
    const sub = [t.type === 'ingreso' ? 'Ingreso' : c.name];
    if (t.shared) sub.push(t.paidBy === 'pareja' ? `pagó ${partnerName()}` : 'en conjunto');
    if (t.virtual === 'group') sub.push(t.paidByMe ? 'pagaste tú' : `pagó ${t.payer}`);
    if (t.instK) sub.push(`cuota ${t.instK}/${t.inst} de ${money(t.total)}`);
    if (t.pm && pmById(t.pm)) sub.push(pmLabel(pmById(t.pm)));
    if (t.source && t.source !== 'manual' && !t.instK) sub.push(t.source);
    const sign = t.type === 'ingreso' ? '+' : '';
    return `<div class="tx" data-id="${t.id}">
      ${icOf(c)}
      <div class="t"><b>${esc(t.merchant || c.name)}</b><span>${esc(sub.join(' · '))}</span></div>
      <div class="a ${t.type === 'ingreso' ? 'in' : ''}">${sign}${money(t.amount)}${t.shared && t.type === 'gasto' ? `<small>tu parte ${money(mine(t))}</small>` : ''}${t.virtual === 'group' && t.total !== t.amount ? `<small>tu parte de ${money(t.total)}</small>` : ''}</div>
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
    // los montos parten ocultos; el ojo los muestra por 1 minuto
    const shown = heroShownUntil > Date.now();
    const M = (v) => (shown ? money(v) : '$ •••••');
    const eye = `<button type="button" class="hero-eye" id="hero-eye" aria-label="${shown ? 'Ocultar montos' : 'Mostrar montos por 1 minuto'}" aria-pressed="${shown}">${shown
      ? '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>'}</button>`;
    let h;
    if (base > 0) {
      const left = base - spent, pct = Math.min(100, spent / base * 100);
      const cls = pct >= 100 ? 'over' : pct >= 80 ? 'warn' : '';
      const sub = !shown ? 'Toca el ojo para ver tus montos' : cur ? (left > 0 ? `Quedan ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}: puedes gastar unos ${money(left / daysLeft)} al día` : 'Gastaste más de lo que entró este mes') : (left >= 0 ? `Ahorraste ${money(left)}` : `Gastaste ${money(-left)} más de lo que entró`);
      h = `<div class="lbl">${cur ? 'Disponible' : 'Balance del periodo'}</div>${eye}
        <div class="big ${shown && left < 0 ? 'neg' : ''} ${shown ? '' : 'masked'}">${M(left)}</div>
        <div class="sub">${sub}</div>
        <div class="bar ${cls}"><i style="width:${pct}%"></i></div>
        <div class="hero-row"><span>Gastado ${M(spent)}</span><span>Ingresos ${M(base)}</span></div>`;
    } else {
      h = `<div class="lbl">Gastado ${cur ? 'este mes' : 'en el periodo'}</div>${eye}
        <div class="big ${shown ? '' : 'masked'}">${M(spent)}</div>
        <div class="sub">${!shown ? 'Toca el ojo para ver tus montos' : extra ? `Ingresos ${money(extra)}` : '<button class="link" style="padding:0" data-go2="settings">Agrega tu sueldo</button> para ver cuánto te queda'}</div>`;
    }
    $('#hero').innerHTML = h;
    $$('[data-go2]', $('#hero')).forEach((b) => b.addEventListener('click', () => openPf('ingresos')));
    $('#hero-eye').addEventListener('click', () => {
      clearTimeout(heroTimer);
      if (heroShownUntil > Date.now()) heroShownUntil = 0;
      else { heroShownUntil = Date.now() + 60000; heroTimer = setTimeout(() => { heroShownUntil = 0; renderHome(); }, 60000); }
      renderHome();
    });

    // límites (solo periodo actual)
    const ls = limitStatus();
    $('#limits').classList.toggle('hidden', !cur);
    $('#limits').innerHTML = ls.map((l) => {
      if (!l.lim) return `<button type="button" class="lim none" data-golim><span class="k">${l.name}</span><span class="v">${short(l.used)}</span><span class="of">sin límite</span></button>`;
      const p = l.used / l.lim, cls = p >= 1 ? 'over' : p >= 0.8 ? 'warn' : '';
      return `<button type="button" class="lim ${cls}" data-golim><span class="k">${l.name}</span><span class="v">${short(l.used)}</span><span class="of">${p >= 1 ? `+${short(l.used - l.lim)}` : `de ${short(l.lim)}`}</span><span class="bar ${cls}"><i style="width:${Math.min(100, p * 100)}%"></i></span></button>`;
    }).join('');

    renderChart(c, cur, spent);

    // presupuestos por categoría y análisis
    if (cur) snapshotBudgets();
    renderBudgets(c, spent);
    renderAnalysisCard(c);
    renderPmHome();
    requestAnimationFrame(spFit);
  }
  $('#limits').addEventListener('click', (e) => { if (e.target.closest('[data-golim]')) openPf('limites'); });

  // gráfico de gasto: por día, semana o mes, en el mismo recuadro
  function renderChart(c, cur, spent) {
    const today = dayKey();
    let bars = [], lim = 0, avgTxt = '', axis = null;
    if (chartMode === 'dia') {
      const days = []; for (let d = new Date(c.startD); d <= c.endD; d = addDays(d, 1)) days.push(dayKey(d));
      const elapsed = cur ? days.filter((k) => k <= today).length : days.length;
      bars = days.map((k) => ({ v: spentBetween(k, k), on: k === today, tip: `${fmtDay(k, { day: 'numeric', month: 'short' })}: ` }));
      lim = S().limits.day; avgTxt = `promedio ${money(spent / Math.max(1, elapsed))} al día`;
      axis = [fmtDay(days[0], { day: 'numeric', month: 'short' }), fmtDay(days[days.length - 1], { day: 'numeric', month: 'short' })];
    } else if (chartMode === 'semana') {
      const end = cur ? new Date() : new Date(c.endD); end.setHours(0, 0, 0, 0);
      const mon = addDays(end, -((end.getDay() + 6) % 7));
      for (let i = 7; i >= 0; i--) {
        const a = addDays(mon, -7 * i), z = addDays(a, 6), ka = dayKey(a), kz = dayKey(z);
        bars.push({ v: spentBetween(ka, kz), on: i === 0 && cur, lbl: a.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }).replace('.', ''), tip: `Semana del ${a.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}: ` });
      }
      lim = S().limits.week;
      const done = bars.slice(0, cur ? -1 : bars.length).filter((b) => b.v > 0);
      avgTxt = done.length ? `promedio ${money(done.reduce((x, b) => x + b.v, 0) / done.length)} a la semana` : '';
    } else {
      for (let i = 5; i >= 0; i--) {
        const cc = cycle(per - i);
        bars.push({ v: spentBetween(cc.start, cc.end), on: i === 0 && cur, lbl: cc.startD.toLocaleDateString('es-CL', { month: 'short' }).replace('.', ''), tip: `${cycleTitle(cc)}: ` });
      }
      lim = S().limits.month;
      const done = bars.slice(0, -1).filter((b) => b.v > 0);
      avgTxt = done.length ? `promedio ${money(done.reduce((x, b) => x + b.v, 0) / done.length)} al mes` : '';
    }
    const max = Math.max(1, lim || 0, ...bars.map((b) => b.v));
    const few = chartMode !== 'dia';
    $('#daily').innerHTML = `<div class="ch-head"><div class="seg sm" id="ch-seg"><button type="button" data-m="dia" class="${chartMode === 'dia' ? 'on' : ''}">Día</button><button type="button" data-m="semana" class="${chartMode === 'semana' ? 'on' : ''}">Semana</button><button type="button" data-m="mes" class="${chartMode === 'mes' ? 'on' : ''}">Mes</button></div><span class="small muted">${avgTxt}</span></div>
      <div class="days ${few ? 'few' : ''}">${lim ? `<b class="lim-line" style="bottom:${lim / max * 100}%"><span>límite ${short(lim)}</span></b>` : ''}${bars.map((b) => `<i class="${b.on ? 'today' : ''} ${lim && b.v > lim ? 'over' : ''}" style="height:${Math.max(2, b.v / max * 100)}%" title="${b.tip}${money(b.v)}">${few && b.v ? `<em>${bars.length > 6 ? (b.v >= 1e6 ? (b.v / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + 'M' : Math.round(b.v / 1e3) + 'k') : short(b.v)}</em>` : ''}</i>`).join('')}</div>
      ${few ? `<div class="days-lbl">${bars.map((b) => `<span>${esc(b.lbl)}</span>`).join('')}</div>` : `<div class="days-axis"><span>${axis[0]}</span><span>${axis[1]}</span></div>`}`;
    $('#ch-seg').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { chartMode = b.dataset.m; renderChart(c, cur, spent); } });
  }

  const spFit = () => {};

  // ---------- Movimientos ----------
  let lper = 0;
  $('#lper-prev').addEventListener('click', () => { lper--; renderList(); });
  $('#lper-next').addEventListener('click', () => { if (lper < 0) { lper++; renderList(); } });
  $('#search').addEventListener('input', () => renderList());
  function renderList() {
    const c = cycle(lper), q = norm($('#search').value);
    $('#lper-title').textContent = cycleTitle(c);
    $('#lper-next').disabled = lper >= 0;
    let list = allTx().filter((t) => inRange(t, c.start, c.end));
    if (q) list = allTx().filter((t) => norm(t.merchant + ' ' + t.note + ' ' + catOf(t.cat).name + ' ' + (t.pm && pmById(t.pm) ? pmLabel(pmById(t.pm)) + ' ' + (pmById(t.pm).bank || '') : '')).includes(q));
    list.sort(sortTx);
    if (!list.length) { $('#tx-list').innerHTML = `<div class="empty">${q ? 'Sin resultados.' : 'Sin movimientos en este periodo.'}</div>`; return; }
    const groups = {};
    list.forEach((t) => (groups[t.date] = groups[t.date] || []).push(t));
    $('#tx-list').innerHTML = Object.entries(groups).map(([d, ts]) => {
      const tot = ts.filter((t) => t.type === 'gasto').reduce((s, t) => s + mine(t), 0);
      return `<div class="day-h"><span>${fmtDay(d)}</span><span>${tot ? money(tot) : ''}</span></div><div class="card list" style="margin-top:4px">${ts.map(txRow).join('')}</div>`;
    }).join('');
  }
  document.addEventListener('click', (e) => {
    const r = e.target.closest('.tx[data-id]'); if (!r || r.closest('dialog')) return;
    const id = r.dataset.id;
    if (id.startsWith('g:')) { const [, gid, eid] = id.split(':'); openGroupExpense(gid, eid); return; }
    if (id.startsWith('b:')) { openBizTx(id.slice(2)); return; }
    if (id.startsWith('bt:')) { openBizTx(id.slice(3)); return; }
    const t = state.tx.find((x) => x.id === id.split('#')[0]);
    if (t && t.bizRef) { openBizTx(t.bizRef); return; }
    if (t) openTx(t);
  });

  // ---------- Pareja (versión anterior, solo en este teléfono) ----------
  const hasLegacy = () => state.tx.some((t) => t.shared) || state.settles.length > 0;
  function sharedNet() {
    let net = 0; // positivo: tu pareja te debe
    state.tx.filter((t) => t.shared && t.type === 'gasto').forEach((t) => {
      const myPct = (t.split ?? S().share) / 100;
      net += t.paidBy === 'pareja' ? -t.amount * myPct : t.amount * (1 - myPct);
    });
    state.settles.forEach((s) => { net += s.payer === 'pareja' ? -s.amount : s.amount; });
    return Math.round(net);
  }
  function renderLegacy() {
    $('#legacy-box').classList.toggle('hidden', !hasLegacy());
    $$('.partner-sec').forEach((el) => el.classList.toggle('hidden', !hasLegacy()));
    if (!hasLegacy()) return;
    const net = sharedNet(), p = partnerName();
    const P = p.charAt(0).toUpperCase() + p.slice(1);
    $('#balance').innerHTML = `<div class="small muted">${net === 0 ? 'Están a mano' : net > 0 ? `${esc(P)} te debe` : `Le debes a ${esc(p)}`}</div>
      <div class="big">${money(Math.abs(net))}</div>
      <div class="row-btns">${net !== 0 ? `<button class="btn primary" id="settle">Marcar como saldado</button>` : ''}${S().partner ? '' : '<button class="btn" id="set-partner">Poner nombre</button>'}</div>`;
    $('#settle')?.addEventListener('click', () => {
      const snap = snapshot();
      state.settles.push({ id: uid(), date: dayKey(), amount: Math.abs(net), payer: net > 0 ? 'pareja' : 'yo' });
      save(); renderLegacy(); toast('Cuentas saldadas', snap);
    });
    $('#set-partner')?.addEventListener('click', () => { openPf('cobros'); setTimeout(() => $('#s-partner').focus(), 80); });
    const c = cycle(0);
    const list = state.tx.filter((t) => t.shared && inRange(t, c.start, c.end)).sort(sortTx);
    const tot = list.reduce((s, t) => s + t.amount, 0);
    $('#shared-total').textContent = list.length ? `${money(tot)} este mes` : '';
    $('#shared-list').innerHTML = list.length ? list.map(txRow).join('') : '<div class="empty">Sin gastos en conjunto este mes.</div>';
  }

  // ---------- Hoja de movimiento ----------
  let editing = null, txType = 'gasto', txCat = null, guessedCat = null;
  const fillSelect = (sel, opts, val) => { sel.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join(''); sel.value = String(val); };
  function renderTxCats() {
    const box = $('#tx-cats');
    if (txType === 'ingreso') { box.innerHTML = `<button type="button" class="on">${dotOf(INCOME_CAT)}Ingreso</button>`; return; }
    box.innerHTML = state.cats.map((c) => `<button type="button" data-c="${c.id}" class="${c.id === txCat ? 'on' : ''}">${dotOf(c)}${esc(c.name)}</button>`).join('');
  }
  $('#tx-cats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; txCat = b.dataset.c; renderTxCats(); });
  $('#tx-type').addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    txType = b.dataset.v;
    $$('#tx-type button').forEach((x) => x.classList.toggle('on', x === b));
    if (txType === 'gasto' && (!txCat || txCat === 'inc')) txCat = guessCat($('#tx-merchant').value);
    renderTxGroup();
    renderTxCats();
    renderTxPm();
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
  // compartir un gasto nuevo en un grupo
  let txGPaid = null;
  function renderTxGroup() {
    const usable = state.groups.filter((g) => g.me);
    const show = txType === 'gasto' && usable.length > 0 && (!editing || (!editing.shared && !editing.bizRef));
    $('#tx-group-wrap').classList.toggle('hidden', !show);
    $('#tx-group-lbl').textContent = editing ? '¿Es un gasto compartido? Pásalo a un grupo' : '¿Es un gasto compartido?';
    const g = show && state.groups.find((x) => x.id === $('#tx-group').value);
    $('#tx-group-box').classList.toggle('hidden', !g);
    if (!g) return;
    if (!g.members.some((m) => m.id === txGPaid)) txGPaid = g.me;
    if (txSplit.st.g !== g) txSplit.reset(g, null);
    $('#tx-gpaid').innerHTML = g.members.map((m) => `<button type="button" data-m="${m.id}" class="${m.id === txGPaid ? 'on' : ''}">${esc(memberLabel(g, m))}</button>`).join('');
    txSplit.render(pesos($('#tx-amount').value));
  }
  $('#tx-group').addEventListener('change', () => { txGPaid = null; txSplit.st.g = null; renderTxGroup(); });
  $('#tx-gpaid').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { txGPaid = b.dataset.m; renderTxGroup(); } });
  $('#tx-amount').addEventListener('input', () => { if (!$('#tx-group-box').classList.contains('hidden')) txSplit.render(pesos($('#tx-amount').value)); });

  let txSource = 'manual', txPm = '';
  function renderTxPm() {
    const box = $('#tx-pm-wrap');
    box.classList.toggle('hidden', txType !== 'gasto');
    $('#tx-pms').innerHTML = `<button type="button" data-pm="" class="${!txPm ? 'on' : ''}">Sin especificar</button>` + state.pms.map((p) => `<button type="button" data-pm="${p.id}" class="${txPm === p.id ? 'on' : ''}">${esc(pmLabel(p))}${p.bank ? `<small>${esc(p.bank)}</small>` : ''}</button>`).join('') + `<button type="button" data-pm="+" class="add">+ Agregar</button>`;
    const credit = isCredit(pmById(txPm)) && txType === 'gasto';
    $('#tx-inst-wrap').classList.toggle('hidden', !credit);
    renderInstHint();
  }
  function renderInstHint() {
    const n = +$('#tx-inst').value, amount = pesos($('#tx-amount').value), ia = pesos($('#tx-instamt').value);
    $('#tx-instamt-wrap').classList.toggle('hidden', !(n >= 2) || $('#tx-inst-wrap').classList.contains('hidden'));
    const hint = $('#tx-inst-hint');
    if (!(n >= 2) || !amount || $('#tx-inst-wrap').classList.contains('hidden')) { hint.textContent = ''; return; }
    const t = { date: $('#tx-date').value || dayKey(), pm: txPm, amount, inst: n, instAmt: ia };
    const f = cuotaDate(t, 1), l = cuotaDate(t, n), each = ia || Math.round(amount / n);
    const o = { day: 'numeric', month: 'short' };
    hint.textContent = `${n} cuotas de ${money(each)}${ia && ia * n > amount ? ` (total ${money(ia * n)}, ${money(ia * n - amount)} de interés)` : ''} · primera el ${new Date(f + 'T12:00').toLocaleDateString('es-CL', o)}, última el ${new Date(l + 'T12:00').toLocaleDateString('es-CL', { month: 'short', year: 'numeric' })}. Cada mes cuenta solo la cuota.`;
  }
  $('#tx-pms').addEventListener('click', (e) => { const b = e.target.closest('[data-pm]'); if (!b) return; if (b.dataset.pm === '+') { openPm(null, true); return; } txPm = b.dataset.pm; renderTxPm(); });
  ['#tx-inst', '#tx-instamt', '#tx-amount', '#tx-date'].forEach((sel) => $(sel).addEventListener('input', renderInstHint));
  $('#tx-inst').addEventListener('change', renderInstHint);
  $('#tx-inst').innerHTML = '<option value="1">Sin cuotas</option>' + [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 18, 24, 36, 48].map((n) => `<option value="${n}">${n} cuotas</option>`).join('');
  function openTx(t, pre, preGroup) {
    editing = t || null;
    txSource = (pre && pre.source) || 'manual';
    if (pre) t = null;
    const src = t || pre;
    txType = src ? src.type || 'gasto' : 'gasto';
    txCat = src ? src.cat || null : null; guessedCat = null;
    $('#tx-h').textContent = t ? 'Editar movimiento' : 'Nuevo movimiento';
    $$('#tx-type button').forEach((b) => b.classList.toggle('on', b.dataset.v === txType));
    $('#tx-amount').value = src ? src.amount.toLocaleString('es-CL') : '';
    $('#tx-merchant').value = src ? src.merchant || '' : '';
    $('#tx-note').value = src ? src.note || '' : '';
    $('#tx-date').value = src ? src.date || dayKey() : dayKey();
    txPm = src ? (src.pm !== undefined ? src.pm || '' : (t ? '' : S().lastPm || '')) : (S().lastPm || '');
    if (txPm && !pmById(txPm)) txPm = '';
    $('#tx-inst').value = src && src.inst >= 2 ? String(src.inst) : '1';
    setMoneyField($('#tx-instamt'), src && src.instAmt ? src.instAmt : 0);
    renderTxPm();
    fillSelect($('#tx-group'), [['', 'No, es solo mío']].concat(state.groups.filter((g) => g.me).map((g) => [g.id, esc(g.name)])), preGroup && groupById(preGroup) ? preGroup : '');
    txGPaid = null; txSplit.st.g = null;
    renderTxGroup();
    $('#tx-del').classList.toggle('hidden', !t);
    if (!txCat && txType === 'gasto') { txCat = guessCat(''); guessedCat = txCat; }
    renderTxCats();
    $('#tx-sheet').showModal();
    if (!t && !pre) setTimeout(() => $('#tx-amount').focus(), 60);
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
    };
    // aprender la categoría del comercio
    if (data.type === 'gasto' && data.merchant) { const k = ruleKey(data.merchant); if (k) state.rules[k] = data.cat; }
    const gid = txType === 'gasto' && !$('#tx-group-wrap').classList.contains('hidden') ? $('#tx-group').value : '';
    if (gid) {
      const g = state.groups.find((x) => x.id === gid);
      const sp = txSplit.compute(amount);
      if (sp.msg) { e.preventDefault(); toast(sp.msg); return; }
      // si era un gasto personal, pasa al grupo: en tus movimientos queda solo tu parte
      const old = editing;
      if (old) { state.tx = state.tx.filter((x) => x !== old); markDeleted(old.id); }
      save(); renderAll();
      addGroupExpense(g, { description: data.merchant || catOf(data.cat).name, amount, paid_by: txGPaid || g.me, split: sp.split, cat: data.cat, date: data.date })
        .then(() => toast(`Gasto agregado a ${g.name}`))
        .catch((err) => { if (old) { state.tx.push(old); delete state.deleted[old.id]; save(); renderAll(); } toast(err.message); });
      return;
    }
    // medio de pago y cuotas (solo gastos; cuotas solo con tarjeta de crédito)
    const pmo = txType === 'gasto' ? pmById(txPm) : null, n = isCredit(pmo) ? +$('#tx-inst').value : 1;
    data.pm = pmo ? pmo.id : '';
    data.inst = n >= 2 ? n : 0; data.instAmt = n >= 2 ? pesos($('#tx-instamt').value) || 0 : 0;
    if (pmo) S().lastPm = pmo.id;
    if (editing) { touch(Object.assign(editing, data)); ['pm', 'inst', 'instAmt'].forEach((k) => { if (!editing[k]) delete editing[k]; }); } else addTx(data, txSource);
    save();
    const alert = data.type === 'gasto' ? checkAlerts() : '';
    renderAll();
    toast(alert || (editing ? 'Movimiento actualizado' : `${data.type === 'ingreso' ? 'Ingreso' : 'Gasto'} de ${money(amount)} registrado`), alert ? null : snap);
  });
  $('#tx-del').addEventListener('click', () => {
    if (!editing) return;
    const snap = snapshot();
    state.tx = state.tx.filter((t) => t !== editing);
    markDeleted(editing.id);
    save(); $('#tx-sheet').close(); renderAll(); toast('Movimiento borrado', snap);
  });

  // ---------- Pegar ----------
  let parsed = [];
  function renderParsed() {
    parsed = parseText($('#paste-text').value);
    const fresh = parsed.filter((p) => !isDup(p));
    $('#parsed').innerHTML = parsed.length ? parsed.map((p) => {
      const c = catOf(p.cat), dup = isDup(p);
      return `<div class="tx" style="${dup ? 'opacity:.45' : ''}">${icOf(c)}
        <div class="t"><b>${esc(p.merchant)}</b><span>${esc(c.name)} · ${fmtDay(p.date, { day: 'numeric', month: 'short' })}${p.pm && pmById(p.pm) ? ' · ' + esc(pmLabel(pmById(p.pm))) : ''}${p.inst ? ` · ${p.inst} cuotas` : ''}${dup ? ' · ya registrado' : ''}</span></div>
        <div class="a ${p.type === 'ingreso' ? 'in' : ''}">${p.type === 'ingreso' ? '+' : ''}${money(p.amount)}</div></div>`;
    }).join('') : ($('#paste-text').value.trim() ? '<div class="empty">No encontré un monto. Revisa que el texto tenga el valor, por ejemplo $12.990.</div>' : '');
    $('#paste-add').disabled = !fresh.length;
    $('#paste-share').classList.toggle('hidden', !(fresh.length === 1 && fresh[0].type !== 'ingreso' && state.groups.some((g) => g.me)));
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
  $('#paste-share').addEventListener('click', () => {
    const fresh = parsed.filter((p) => !isDup(p));
    if (fresh.length !== 1) return;
    $('#paste-sheet').close();
    const usable = state.groups.filter((g) => g.me);
    openTx(null, { ...fresh[0], source: 'notificación' }, usable.length === 1 ? usable[0].id : '');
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
    // si tienes grupos, se abre para revisarlo y elegir si es compartido antes de guardarlo
    if (items.length === 1 && items[0].type !== 'ingreso' && state.groups.some((g) => g.me)) {
      setTimeout(() => openTx(null, { ...items[0], source: 'atajo' }), 250);
      return;
    }
    const snap = snapshot();
    items.forEach((p) => addTx(p, 'atajo'));
    save();
    const alert = checkAlerts();
    setTimeout(() => toast(alert || `${items[0].merchant}: ${money(items[0].amount)} registrado`, alert ? null : snap), 300);
  }

  // ---------- Ajustes ----------
  const dayOpts = Array.from({ length: 31 }, (_, i) => [i + 1, i + 1 === 31 ? '31 (último día)' : String(i + 1)]).concat([[-1, 'Último día hábil']]);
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
    if (!('Notification' in window)) { toast('En iPhone, instala Phinance en la pantalla de inicio para recibir avisos'); return; }
    if (pushOn()) { await disablePush(); renderSettings(); toast('Avisos de grupos desactivados en este teléfono'); return; }
    const r = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (r !== 'granted') { renderSettings(); toast('Avisos no permitidos; igual verás lo nuevo dentro de Phinance'); return; }
    const ok = await enablePush(false);
    renderSettings();
    toast(ok ? 'Avisos activados: te llegarán los gastos que agreguen en tus grupos' : user ? 'Avisos de límites activados' : 'Avisos de límites activados. Inicia sesión para recibir los de tus grupos');
  });
  $('#s-theme').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; S().theme = b.dataset.t; save(); applyTheme(); renderSettings(); });


  // Apoya el proyecto: opinión pública y aporte voluntario (el link de aporte vive en matinavea-lab.github.io/apoyo.json)
  let supportCfg = null;
  function applySupport(root = document) {
    const put = (j) => $$('[data-donate]', root).forEach((a) => { if (j && j.donateUrl) { a.href = j.donateUrl; a.classList.remove('hidden'); if (j.label) a.textContent = j.label; } });
    if (supportCfg) { put(supportCfg); return; }
    fetch('https://matinavea-lab.github.io/apoyo.json', { cache: 'no-cache' }).then((r) => r.json()).then((j) => { supportCfg = j; put(j); }).catch(() => {});
  }
  // botón de perfil (inicial) y cabecera de la página de perfil
  function renderMe() {
    const nm = (S().name || (user && user.name) || '').trim();
    const ini = nm ? nm.split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('') : '';
    const b = $('#me-ini'); if (b) b.innerHTML = ini ? esc(ini) : '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/></svg>';
    const h = $('#pf-hero'); if (!h) return;
    h.innerHTML = `<span class="pf-av">${ini ? esc(ini) : '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/></svg>'}</span><div><b>${esc(nm || 'Tu perfil')}</b><span>${user ? esc(user.email) + ' · cuenta de matinavea-lab' : 'Sin cuenta · tus datos están solo en este teléfono'}</span></div>`;
  }
  function renderSettings() {
    renderMe();
    renderAccts();
    renderReportPage();
    renderAccount();
    applySupport();
    renderLegacy();
    setMoneyField($('#s-salary'), S().salary);
    setMoneyField($('#s-lday'), S().limits.day);
    setMoneyField($('#s-lweek'), S().limits.week);
    setMoneyField($('#s-lmonth'), S().limits.month);
    fillSelect($('#s-payday'), dayOpts, S().payday);
    { const nx = cycle(1).startD; $('#s-payhint').textContent = `${S().payday === -1 ? 'Lunes a viernes, sin contar feriados. ' : ''}Próximo pago: ${nx.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })}. El mes de Phinance va de un día de pago al siguiente.`; }
    $('#s-partner').value = S().partner;
    fillSelect($('#s-share'), [25, 30, 40, 50, 60, 70, 75].map((v) => [v, v + ' %']), S().share);
    const perm = 'Notification' in window ? Notification.permission : 'na';
    $('#s-notify').textContent = pushOn() ? 'Desactivar' : perm === 'granted' && (!user || !pushSupported()) ? 'Activados' : 'Activar avisos';
    $('#s-notify').disabled = perm === 'granted' && !pushOn() && (!user || !pushSupported());
    $$('#s-theme button').forEach((b) => b.classList.toggle('on', b.dataset.t === S().theme));
    // categorías
    $('#cat-list').innerHTML = state.cats.map((c) => `<div class="cat-edit" data-id="${c.id}">
      <input type="color" value="${c.color}" aria-label="Color"><input class="emo-in" value="${esc(c.emoji || guessEmoji(c.name))}" aria-label="Emoji" maxlength="8"><input type="text" value="${esc(c.name)}" aria-label="Nombre">
      <button aria-label="Borrar categoría">×</button></div>`).join('');
    // gastos fijos
    $('#fixed-list').innerHTML = state.fixed.length ? state.fixed.map((f) => {
      const c = catOf(f.cat);
      return `<div class="tx" data-fx="${f.id}">${icOf(c)}<div class="t"><b>${esc(f.name)}</b><span>Día ${f.day} · ${esc(c.name)}${f.pm && pmById(f.pm) ? ' · ' + esc(pmLabel(pmById(f.pm))) : ''}${f.group && groupById(f.group) ? ' · ' + esc(groupById(f.group).name) : f.shared ? ' · en conjunto' : ''}</span></div><div class="a">${money(f.amount)}</div></div>`;
    }).join('') : '<div class="empty" style="padding:12px">Arriendo, cuentas o suscripciones: se registran solos cada mes.</div>';
    // medios de pago
    $('#pm-list').innerHTML = state.pms.length ? state.pms.map((p) => `<div class="tx" data-pmid="${p.id}"><div class="ic emo pm-ic ${p.kind}">${PM_ICON[p.kind]}</div><div class="t"><b>${esc(pmLabel(p))}</b><span>${esc([p.bank, PM_KINDS[p.kind], isCredit(p) && p.billDay ? `factura el ${p.billDay}` : '', isCredit(p) && p.limit ? `cupo ${money(p.limit)}` : ''].filter(Boolean).join(' · '))}</span></div></div>`).join('')
      : '<div class="empty" style="padding:12px">Agrega tus tarjetas y cuentas para saber con qué pagaste cada gasto, llevar las cuotas y ver cuánto gastas por banco.</div>';
  }
  $('#cat-list').addEventListener('change', (e) => {
    const row = e.target.closest('.cat-edit'); if (!row) return;
    const c = state.cats.find((x) => x.id === row.dataset.id); if (!c) return;
    if (e.target.type === 'color') c.color = e.target.value;
    else if (e.target.classList.contains('emo-in')) c.emoji = [...e.target.value.trim()].slice(0, 2).join('') || guessEmoji(c.name);
    else {
      const prevAuto = !c.emoji || c.emoji === guessEmoji(c.name) || c.emoji === '🏷️';
      c.name = e.target.value.trim() || c.name;
      if (prevAuto) { c.emoji = guessEmoji(c.name); renderSettings(); }
    }
    save(); renderHome();
  });
  $('#cat-list').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.closest('.cat-edit').dataset.id;
    if (state.cats.length <= 1) return;
    const snap = snapshot();
    const fallback = state.cats.find((c) => c.id === 'other' && c.id !== id) || state.cats.find((c) => c.id !== id);
    state.tx.forEach((t) => { if (t.cat === id) touch(t).cat = fallback.id; });
    state.fixed.forEach((f) => { if (f.cat === id) f.cat = fallback.id; });
    Object.keys(state.rules).forEach((k) => { if (state.rules[k] === id) delete state.rules[k]; });
    state.cats = state.cats.filter((c) => c.id !== id);
    save(); renderSettings(); toast(`Categoría borrada; sus gastos pasaron a ${fallback.name}`, snap);
  });
  $('#add-cat').addEventListener('click', () => {
    const colors = ['#6EA1C0', '#E6B98A', '#8FB996', '#B79CD9', '#E7A49C', '#D9C36E', '#7FC6C6', '#D99CB8'];
    state.cats.push({ id: uid(), name: 'Nueva categoría', color: colors[state.cats.length % colors.length], emoji: '🏷️' });
    save(); renderSettings();
    const inputs = $$('#cat-list input[type=text]'); const last = inputs[inputs.length - 1]; last.focus(); last.select();
  });

  // gastos fijos
  let fxEditing = null, fxCat = null, fxPm = '';
  // con qué se paga el gasto fijo (cuenta corriente, tarjeta, etc.)
  function renderFxPm() {
    $('#fx-pms').innerHTML = `<button type="button" data-pm="" class="${!fxPm ? 'on' : ''}">Sin especificar</button>` + state.pms.map((p) => `<button type="button" data-pm="${p.id}" class="${fxPm === p.id ? 'on' : ''}">${esc(pmLabel(p))}${p.bank ? `<small>${esc(p.bank)}</small>` : ''}</button>`).join('') + `<button type="button" data-pm="+" class="add">+ Agregar</button>`;
  }
  $('#fx-pms').addEventListener('click', (e) => { const b = e.target.closest('[data-pm]'); if (!b) return; if (b.dataset.pm === '+') { openPm(null, 'fx'); return; } fxPm = b.dataset.pm; renderFxPm(); });
  function renderFxCats() { $('#fx-cats').innerHTML = state.cats.map((c) => `<button type="button" data-c="${c.id}" class="${c.id === fxCat ? 'on' : ''}">${dotOf(c)}${esc(c.name)}</button>`).join(''); }
  $('#fx-cats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { fxCat = b.dataset.c; renderFxCats(); } });
  moneyInput($('#fx-amount'));
  function openFixed(f) {
    fxEditing = f || null; fxCat = f ? f.cat : (state.cats.find((c) => c.id === 'home') || state.cats[0]).id;
    $('#fx-h').textContent = f ? 'Editar gasto fijo' : 'Nuevo gasto fijo';
    $('#fx-name').value = f ? f.name : '';
    $('#fx-amount').value = f ? f.amount.toLocaleString('es-CL') : '';
    fillSelect($('#fx-day'), dayOpts, f ? f.day : new Date().getDate());
    const gs = state.groups.filter((g) => g.me);
    $('#fx-group-wrap').classList.toggle('hidden', !gs.length);
    fillSelect($('#fx-group'), [['', 'No, es solo mío']].concat(gs.map((g) => [g.id, esc(g.name)])), (f && f.group) || '');
    $('#fx-del').classList.toggle('hidden', !f);
    fxPm = (f && f.pm && pmById(f.pm)) ? f.pm : '';
    renderFxCats(); renderFxPm();
    $('#fixed-sheet').showModal();
  }
  $('#add-fixed').addEventListener('click', () => openFixed());
  $('#fixed-list').addEventListener('click', (e) => { const r = e.target.closest('[data-fx]'); if (r) openFixed(state.fixed.find((f) => f.id === r.dataset.fx)); });
  $('#fixed-form').addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'save') return;
    const name = $('#fx-name').value.trim(), amount = pesos($('#fx-amount').value);
    if (!name || !amount) { e.preventDefault(); (name ? $('#fx-amount') : $('#fx-name')).focus(); return; }
    const data = { name, amount, day: +$('#fx-day').value, cat: fxCat, group: $('#fx-group').value || null, pm: fxPm || null };
    if (fxEditing) touch(Object.assign(fxEditing, data)); else state.fixed.push({ id: uid(), created: dayKey(), u: Date.now(), ...data });
    save(); ensureFixed(); renderAll(); toast(fxEditing ? 'Gasto fijo actualizado' : 'Gasto fijo agregado; se registrará cada mes');
  });
  $('#fx-del').addEventListener('click', () => {
    const snap = snapshot();
    state.fixed = state.fixed.filter((f) => f !== fxEditing);
    markDeleted(fxEditing.id);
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
    catch (err) { toast('Ese archivo no es un respaldo de Phinance'); }
    e.target.value = '';
  });

  // =====================================================================
  // ---------- Servidor: cuentas, respaldo en la nube y grupos ----------
  // =====================================================================
  const CFG = window.DELTA_CONFIG || {};
  let api = null, user = null;
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  // id estable a partir de un texto (para que un gasto fijo no se duplique entre teléfonos)
  function hashUuid(str) {
    let h1 = 0x811c9dc5, h2 = 0x1b873593, out = '';
    for (let r = 0; r < 4; r++) {
      for (let i = 0; i < str.length; i++) { h1 = Math.imul(h1 ^ str.charCodeAt(i), 16777619); h2 = Math.imul(h2 ^ (str.charCodeAt(i) + r), 2246822507); }
      out += ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
    }
    return `${out.slice(0, 8)}-${out.slice(8, 12)}-4${out.slice(13, 16)}-a${out.slice(17, 20)}-${out.slice(20, 32)}`;
  }
  function errText(e) {
    const m = String((e && e.message) || e || '');
    if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos';
    if (/already registered|already been registered/i.test(m)) return 'Ese correo ya tiene cuenta: inicia sesión';
    if (/Password should be at least/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres';
    if (/Email not confirmed/i.test(m)) return 'Confirma tu correo (revisa tu bandeja) y vuelve a intentar';
    if (/valid email|invalid email|Unable to validate email/i.test(m)) return 'Revisa el correo, parece que no es válido';
    if (/rate limit|too many/i.test(m)) return 'Demasiados intentos; espera un momento';
    if (/Failed to fetch|NetworkError|network|Load failed/i.test(m)) return 'Sin conexión; inténtalo de nuevo';
    return m || 'Algo salió mal';
  }
  function makeApi() {
    if (window.DELTA_MOCK) return window.DELTA_MOCK;
    if (!(CFG.supabaseUrl && CFG.supabaseKey && window.supabase)) return null;
    const c = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'delta-finance-auth' } });
    const chk = ({ data, error }) => { if (error) throw new Error(errText(error)); return data; };
    const toUser = (u) => u && { id: u.id, email: u.email, name: (u.user_metadata && u.user_metadata.name) || '' };
    const byDate = (a, b) => String(a.created_at).localeCompare(String(b.created_at));
    return {
      async session() { const { data } = await c.auth.getSession(); return toUser(data.session && data.session.user); },
      async signUp(email, password, name) { const d = chk(await c.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: 'https://matinavea-lab.github.io/confirmado/' } })); return { user: d.session ? toUser(d.user) : null, needsConfirm: !d.session }; },
      async signIn(email, password) { return toUser(chk(await c.auth.signInWithPassword({ email, password })).user); },
      async signOut() { await c.auth.signOut(); },
      async resetPassword(email) { chk(await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
      async updatePassword(password) { chk(await c.auth.updateUser({ password })); },
      async getBackup() { return chk(await c.from('backups').select('data, updated_at').maybeSingle()); },
      async putBackup(data) { chk(await c.from('backups').upsert({ user_id: user.id, data, updated_at: new Date().toISOString() })); },
      async listGroups() {
        const cols = 'id,name,kind,invite_code,created_by,created_at,group_members(id,name,user_id,created_at),group_expenses(*)';
        let r = await c.from('groups').select('photo,' + cols).order('created_at');
        if (r.error && /photo/.test(r.error.message || '')) { photoCol = false; r = await c.from('groups').select(cols).order('created_at'); } else if (!r.error) photoCol = true;
        const gs = chk(r);
        return gs.map((g) => ({ id: g.id, name: g.name, kind: g.kind, photo: g.photo || '', invite_code: g.invite_code, created_by: g.created_by, members: (g.group_members || []).sort(byDate), expenses: g.group_expenses || [] }));
      },
      async createGroup(g, names, myName) {
        const row = chk(await c.from('groups').insert({ name: g.name, kind: g.kind }).select('id').single());
        chk(await c.from('group_members').insert([{ group_id: row.id, name: myName, user_id: user.id }].concat(names.map((n) => ({ group_id: row.id, name: n })))));
        return row.id;
      },
      async updateGroup(id, patch) { chk(await c.from('groups').update(patch).eq('id', id)); },
      async addMembers(gid, names) { if (!names.length) return []; return chk(await c.from('group_members').insert(names.map((n) => ({ group_id: gid, name: n }))).select('id,name')) || []; },
      async renameMember(id, name) { chk(await c.from('group_members').update({ name }).eq('id', id)); },
      async deleteMember(id) { chk(await c.from('group_members').delete().eq('id', id)); },
      async getInvite(code) { return chk(await c.rpc('get_invite', { code })); },
      async joinGroup(code, member, newName) { return chk(await c.rpc('join_group', { code, member: member || null, new_name: newName || null })); },
      async leaveGroup(gid) { chk(await c.rpc('leave_group', { gid })); },
      async deleteGroup(gid) { chk(await c.from('groups').delete().eq('id', gid)); },
      async deleteAccount() { chk(await c.rpc('delete_account')); await c.auth.signOut(); },
      async saveExpense(e) { chk(await c.from('group_expenses').upsert({ ...e, updated_at: new Date().toISOString() })); },
      async readReceipt(image) {
        const { data, error } = await c.functions.invoke(CFG.notifyFunction || 'notify', { body: { type: 'receipt', image, mediaType: 'image/jpeg' } });
        if (error) { let m = error.message; try { const b = await error.context.json(); if (b && b.error) m = b.error; } catch (e) {} throw new Error(m); }
        return data;
      },
      async notify(expense_id, action) { const { data, error } = await c.functions.invoke(CFG.notifyFunction || 'notify', { body: { expense_id, action } });
        if (error) { let m = error.message; try { const j = await error.context.json(); m = j.error || m; } catch (e) {} throw new Error(m); }
        return data; },
      async savePush(sub) { chk(await c.from('push_subscriptions').upsert({ user_id: user.id, app: 'delta', ...sub }, { onConflict: 'endpoint' })); },
      async deletePush(endpoint) { await c.from('push_subscriptions').delete().eq('endpoint', endpoint); },
      onAuth(cb) { c.auth.onAuthStateChange((ev, s) => cb(toUser(s && s.user), ev)); },
    };
  }

  // ---------- Respaldo personal y sincronización entre teléfonos ----------
  let syncTimer = null, syncing = false, pendingRender = false;
  onSaved = () => { if (user && api) { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(), 2500); } };
  function personalData() { const { groups, ...rest } = state; return rest; }
  function mergeById(a, b, del) {
    const m = new Map();
    (a || []).concat(b || []).forEach((x) => {
      if (!x || !x.id || del[x.id]) return;
      const cur = m.get(x.id);
      if (!cur || (x.u || 0) > (cur.u || 0)) m.set(x.id, x);
    });
    return [...m.values()];
  }
  // Une lo del teléfono con lo de la nube sin perder movimientos de ninguno de los dos lados
  function mergeState(local, remote) {
    // un teléfono que nunca se ha sincronizado no debe pisar los ajustes guardados en la nube
    const newer = !local.meta.lastSync || (remote.meta.updatedAt || 0) > (local.meta.updatedAt || 0) ? remote : local;
    const older = newer === local ? remote : local;
    const del = { ...remote.deleted, ...local.deleted };
    const out = migrate({ ...older, ...newer });
    out.deleted = del;
    ['tx', 'fixed', 'settles', 'bizTx', 'bizs', 'bills', 'pms', 'payAccts'].forEach((k) => { out[k] = mergeById(local[k], remote[k], del); });
    ['alerts', 'fixedDone', 'groupFixedDone', 'rules', 'budgetHist'].forEach((k) => { out[k] = { ...(older[k] || {}), ...(newer[k] || {}) }; });
    out.groups = local.groups;
    out.meta = { ...local.meta, updatedAt: Math.max(local.meta.updatedAt || 0, remote.meta.updatedAt || 0), owner: local.meta.owner };
    return out;
  }
  function setSyncIcon(on) { $('#btn-sync').classList.toggle('hidden', !on); }
  const busyUI = () => !!document.querySelector('dialog[open]') || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
  function softRender() { if (busyUI()) pendingRender = true; else { pendingRender = false; renderAll(); } }
  document.addEventListener('close', () => { if (pendingRender) setTimeout(softRender, 50); }, true);
  // ---------- Cifrado del respaldo (en el teléfono, antes de subirlo) ----------
  // Una llave aleatoria cifra el respaldo; esa llave viaja envuelta con otra derivada de tu contraseña.
  // En el servidor solo queda texto ilegible: nadie, ni el administrador, puede leer tus datos personales.
  const b64 = (buf) => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const vaultKey = () => `${KEY}-llave-${user.id}`;
  let vault = null, needsUnlock = false;
  async function kekFrom(password, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function loadVault() {
    let raw = null; try { raw = localStorage.getItem(vaultKey()); } catch (e) {}
    if (!raw) return null;
    const v = JSON.parse(raw);
    v.dek = await crypto.subtle.importKey('raw', unb64(v.dekRaw), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return v;
  }
  async function storeVault(v) {
    localStorage.setItem(vaultKey(), JSON.stringify({ dekRaw: v.dekRaw, wrapped: v.wrapped, wiv: v.wiv, salt: v.salt }));
    vault = await loadVault(); needsUnlock = false;
  }
  async function wrapDek(password, dekRaw) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), wiv = crypto.getRandomValues(new Uint8Array(12));
    const wrapped = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: wiv }, await kekFrom(password, salt), dekRaw);
    await storeVault({ dekRaw: b64(dekRaw), wrapped: b64(wrapped), wiv: b64(wiv), salt: b64(salt) });
  }
  async function unlockVault(password, remoteData) {
    if (remoteData && remoteData.enc) {
      let dekRaw;
      try { dekRaw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(remoteData.wiv) }, await kekFrom(password, unb64(remoteData.salt)), unb64(remoteData.wrapped)); }
      catch (e) { throw new Error('Esa contraseña no abre tu respaldo. ¿La cambiaste hace poco?'); }
      await storeVault({ dekRaw: b64(dekRaw), wrapped: remoteData.wrapped, wiv: remoteData.wiv, salt: remoteData.salt });
    } else {
      await wrapDek(password, crypto.getRandomValues(new Uint8Array(32)));
    }
  }
  async function sealBackup(obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault.dek, new TextEncoder().encode(JSON.stringify(obj)));
    return { enc: 1, v: 1, salt: vault.salt, wiv: vault.wiv, wrapped: vault.wrapped, iv: b64(iv), ct: b64(ct) };
  }
  async function openBackup(data) {
    if (!data || !data.enc) return data;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(data.iv) }, vault.dek, unb64(data.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  function forgetVault() { try { if (user) localStorage.removeItem(vaultKey()); } catch (e) {} vault = null; }

  async function syncNow(opts = {}) {
    if (!api || !user) return;
    if (syncing) { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(), 1500); return; }
    syncing = true; setSyncIcon(true);
    try {
      const before = JSON.stringify(personalData());
      // si el teléfono tenía datos de otra cuenta, se guardan aparte y no se mezclan
      if (state.meta.owner && state.meta.owner !== user.id) {
        try { localStorage.setItem(`${KEY}-otra-cuenta-${Date.now()}`, JSON.stringify(state)); } catch (e) {}
        const keepTheme = S().theme;
        state = defaults(); S().theme = keepTheme; S().onboarded = true;
      }
      state.meta.owner = user.id;
      if (!vault) vault = await loadVault();
      if (!vault) { needsUnlock = true; renderAccount(); return; }
      const remote = await api.getBackup();
      if (remote && remote.data) {
        let data;
        try { data = await openBackup(remote.data); }
        catch (e) { forgetVault(); needsUnlock = true; renderAccount(); return; }
        // si cambiaste la contraseña en otro teléfono, se adopta la llave envuelta más nueva
        if (remote.data.enc && remote.data.wrapped !== vault.wrapped) await storeVault({ dekRaw: JSON.parse(localStorage.getItem(vaultKey())).dekRaw, wrapped: remote.data.wrapped, wiv: remote.data.wiv, salt: remote.data.salt });
        state = mergeState(state, migrate(data));
      }
      state.meta.lastSync = Date.now();
      save({ silent: true });
      await api.putBackup(await sealBackup(personalData()));
      if (JSON.stringify(personalData()) !== before) softRender(); else renderAccount();
    } catch (e) {
      if (opts.loud) toast(errText(e));
    } finally { syncing = false; setSyncIcon(false); }
  }

  // ---------- Grupos ----------
  const KINDS = [['pareja', 'Pareja', '#D99CB8'], ['viaje', 'Viaje', '#6EA1C0'], ['casa', 'Casa / roomies', '#8FB996'], ['familia', 'Familia', '#E6B98A'], ['amigos', 'Amigos', '#B79CD9'], ['otro', 'Otro', '#93AAB9']];
  const kindOf = (k) => KINDS.find((x) => x[0] === k) || KINDS[5];
  let openGroupId = null, groupsLoaded = false;
  const groupById = (id) => state.groups.find((g) => g.id === id);
  let photoCol = null;
  const gAvatar = (g, cls = '') => { const k = kindOf(g.kind); return g.photo ? `<div class="gk has-photo ${cls}"><img src="${esc(g.photo)}" alt=""></div>` : `<div class="gk ${cls}" style="background:${k[2]}">${esc(g.name.charAt(0).toUpperCase())}</div>`; };
  const memberById = (g, id) => g.members.find((m) => m.id === id);
  const memberLabel = (g, m) => (m.id === g.me ? `${m.name} (tú)` : m.name);
  const liveExpenses = (g) => g.expenses.filter((e) => !e.deleted);
  function evenSplit(amount, ids) {
    const n = ids.length, base = Math.floor(amount / n), out = {};
    let rem = amount - base * n;
    ids.forEach((id) => { out[id] = base + (rem > 0 ? 1 : 0); rem--; });
    return out;
  }
  function groupBalances(g) {
    const bal = {};
    g.members.forEach((m) => { bal[m.id] = 0; });
    liveExpenses(g).forEach((e) => {
      bal[e.paid_by] = (bal[e.paid_by] || 0) + Number(e.amount);
      Object.entries(e.split || {}).forEach(([mid, v]) => { bal[mid] = (bal[mid] || 0) - Number(v); });
    });
    return bal; // positivo: al resto le debe a esa persona
  }
  function settlePlan(bal) {
    const cred = [], debt = [];
    Object.entries(bal).forEach(([id, v]) => { if (v > 0) cred.push([id, v]); else if (v < 0) debt.push([id, -v]); });
    cred.sort((a, b) => b[1] - a[1]); debt.sort((a, b) => b[1] - a[1]);
    const plan = [];
    let i = 0, j = 0;
    while (i < debt.length && j < cred.length) {
      const amt = Math.min(debt[i][1], cred[j][1]);
      if (amt > 0) plan.push({ from: debt[i][0], to: cred[j][0], amount: amt });
      debt[i][1] -= amt; cred[j][1] -= amt;
      if (debt[i][1] <= 0) i++;
      if (cred[j][1] <= 0) j++;
    }
    return plan;
  }
  // tu parte de cada gasto de grupo aparece en tus movimientos personales
  function groupTx() {
    const out = [];
    state.groups.forEach((g) => {
      if (!g.me) return;
      liveExpenses(g).forEach((e) => {
        if (e.kind !== 'gasto') return;
        const share = Number((e.split || {})[g.me] || 0);
        if (!share) return;
        const payer = memberById(g, e.paid_by);
        out.push({ id: `g:${g.id}:${e.id}`, date: e.date, amount: share, total: Number(e.amount), type: 'gasto', merchant: e.description || 'Gasto del grupo', note: '', cat: e.cat || guessCat(e.description), source: g.name, virtual: 'group', paidByMe: e.paid_by === g.me, payer: payer ? payer.name : '', created: Date.parse(e.updated_at) || 0 });
      });
    });
    return out;
  }
  async function refreshGroups() {
    if (!api || !user) return;
    try {
      const list = await api.listGroups();
      const before = JSON.stringify(state.groups);
      state.groups = list.map((g) => ({ ...g, me: (g.members.find((m) => m.user_id === user.id) || {}).id || null }));
      groupsLoaded = true;
      save({ silent: true });
      if (JSON.stringify(state.groups) !== before) { runGroupFixed(); softRender(); } else renderGroups();
    } catch (e) { renderGroups(); }
  }
  function myBalanceText(v) {
    if (Math.abs(v) < 1) return ['a mano', ''];
    return v > 0 ? ['te deben', 'pos'] : ['debes', 'neg'];
  }
  function renderGroups() {
    renderLegacy();
    const acc = $('#groups-account'), list = $('#groups-list');
    $('#groups-actions').classList.toggle('hidden', !(api && user));
    if (!api) {
      acc.innerHTML = `<div class="card intro"><h3>Gastos compartidos</h3><p class="muted small">Pronto podrás crear grupos con tu pareja, familia o amigos. Falta conectar el servidor.</p></div>`;
      list.innerHTML = ''; showGroupView(false); return;
    }
    if (!user) {
      acc.innerHTML = `<div class="card intro"><h3>Comparte gastos</h3><p class="muted small">Crea grupos para tu pareja, la casa, la familia o un viaje. Cada uno ve los gastos desde su teléfono y Phinance calcula quién le debe a quién.</p><div class="row-btns"><button class="btn primary" data-auth="signup">Crear cuenta</button><button class="btn" data-auth="login">Iniciar sesión</button></div></div>`;
      list.innerHTML = ''; showGroupView(false); return;
    }
    acc.innerHTML = '';
    if (openGroupId && groupById(openGroupId) && tab === 'shared') markSeen(openGroupId);
    renderSharedDot();
    if (openGroupId && groupById(openGroupId)) { showGroupView(true); renderGroupDetail(); return; }
    showGroupView(false);
    list.innerHTML = state.groups.length ? state.groups.map((g) => {
      const k = kindOf(g.kind);
      const bal = g.me ? groupBalances(g)[g.me] || 0 : 0;
      const [lbl, cls] = myBalanceText(bal);
      return `<div class="card gcard" data-g="${g.id}">${gAvatar(g)}
        <div class="gt"><b>${esc(g.name)}${unseenIn(g) ? ` <em class="new-badge">${unseenIn(g)} nuevo${unseenIn(g) > 1 ? 's' : ''}</em>` : ''}</b><span>${esc(k[1])} · ${g.members.length} ${g.members.length === 1 ? 'persona' : 'personas'}</span></div>
        <div class="ga ${cls}"><small>${lbl}</small>${Math.abs(bal) >= 1 ? money(Math.abs(bal)) : ''}</div></div>`;
    }).join('') : `<div class="card intro"><p class="muted small" style="margin:0">${groupsLoaded ? 'Aún no tienes grupos. Crea uno o únete con el código que te envíen.' : 'Cargando tus grupos…'}</p></div>`;
  }
  function showGroupView(on) {
    $('#group-view').classList.toggle('hidden', !on);
    $('#groups-view').classList.toggle('hidden', on);
    if (tab === 'shared') { $('#fab').classList.toggle('hidden', !on); $('#fab-bill').classList.toggle('hidden', !on); }
  }
  // mantener presionado un grupo: quien lo creó lo elimina para todos; los demás salen de él
  let lpTimer = null, lpFired = false, lpXY = null;
  const lpCancel = () => { clearTimeout(lpTimer); lpTimer = null; const c = $('.gcard.pressing'); if (c) c.classList.remove('pressing'); };
  $('#groups-list').addEventListener('pointerdown', (e) => {
    const c = e.target.closest('[data-g]'); if (!c) return;
    lpFired = false; lpXY = [e.clientX, e.clientY]; c.classList.add('pressing');
    lpTimer = setTimeout(() => { lpFired = true; lpCancel(); if (navigator.vibrate) navigator.vibrate(15); groupLongPress(c.dataset.g); }, 550);
  });
  $('#groups-list').addEventListener('pointermove', (e) => { if (lpTimer && lpXY && Math.hypot(e.clientX - lpXY[0], e.clientY - lpXY[1]) > 10) lpCancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => $('#groups-list').addEventListener(ev, lpCancel));
  $('#groups-list').addEventListener('contextmenu', (e) => { if (e.target.closest('[data-g]')) e.preventDefault(); });
  async function groupLongPress(gid) {
    const g = groupById(gid); if (!g) return;
    const mine = user && g.created_by === user.id, n = liveExpenses(g).length;
    try {
      if (mine) {
        if (!confirm(`¿Eliminar "${g.name}" para todos?\n\nSe borran el grupo y sus ${n} ${n === 1 ? 'gasto' : 'gastos'} para todas las personas. No se puede deshacer.`)) return;
        await api.deleteGroup(g.id); toast(`"${g.name}" eliminado`);
      } else {
        if (!confirm(`¿Salir de "${g.name}"?\n\nSolo quien creó el grupo puede eliminarlo. Tus gastos quedan en el grupo para los demás, pero dejarás de verlo.`)) return;
        await api.leaveGroup(g.id); toast('Saliste del grupo');
      }
      if (openGroupId === g.id) openGroupId = null;
      state.groups = state.groups.filter((x) => x.id !== g.id); save({ silent: true }); renderGroups();
      await refreshGroups();
    } catch (err) { toast(errText(err)); }
  }
  $('#groups-list').addEventListener('click', (e) => { if (lpFired) { lpFired = false; e.stopPropagation(); return; } const c = e.target.closest('[data-g]'); if (c) { openGroupId = c.dataset.g; renderGroups(); window.scrollTo(0, 0); refreshGroups(); } });
  $('#group-back').addEventListener('click', () => { openGroupId = null; renderGroups(); });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-auth]'); if (b) openAuth(b.dataset.auth); });

  function renderGroupDetail() {
    const g = groupById(openGroupId); if (!g) return;
    const k = kindOf(g.kind), bal = groupBalances(g);
    const mine = g.me ? bal[g.me] || 0 : 0;
    const [lbl, cls] = myBalanceText(mine);
    const exAll = liveExpenses(g).filter((e) => e.kind === 'gasto'), spent = exAll.reduce((s, e) => s + Number(e.amount), 0);
    $('#group-head').innerHTML = `<div class="gh-top">${gAvatar(g)}<div><h2>${esc(g.name)}</h2><span class="small muted">${esc(k[1])}</span></div></div>
      <div class="gh-bal ${cls}"><span class="small muted">${Math.abs(mine) < 1 ? 'Estás a mano' : lbl === 'te deben' ? 'Te deben' : 'Debes'}</span><b>${Math.abs(mine) >= 1 ? money(Math.abs(mine)) : ''}</b></div>
      ${exAll.length ? `<p class="gh-total">Gastado en total <b>${money(spent)}</b> · ${exAll.length} ${exAll.length === 1 ? 'gasto' : 'gastos'}</p>` : ''}
      <div class="gh-members">${g.members.map((m) => { const v = bal[m.id] || 0; return `<span class="mchip ${m.user_id ? '' : 'pending'}">${esc(memberLabel(g, m))} <i class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${Math.abs(v) >= 1 ? (v > 0 ? '+' : '−') + short(Math.abs(v)).replace('$', '$') : '±0'}</i></span>`; }).join('')}</div>
      ${g.members.some((m) => !m.user_id) ? '<p class="small muted" style="margin:8px 2px 0">Las personas en gris aún no se unen. Invítalas con el botón de abajo.</p>' : ''}
      <div class="row-btns"><button class="btn primary" id="g-invite">Invitar</button><button class="btn" id="g-edit">Editar</button></div>`;
    $('#g-invite').addEventListener('click', () => shareInvite(g));
    $('#g-edit').addEventListener('click', () => openGroupSheet(g));
    const plan = settlePlan(bal);
    $('#group-settle').innerHTML = plan.length ? plan.map((p) => `<div class="settle-row"><span><b>${esc(memberLabel(g, memberById(g, p.from) || { name: '?' }))}</b> le paga a <b>${esc(memberLabel(g, memberById(g, p.to) || { name: '?' }))}</b></span><span class="amt">${money(p.amount)}</span><button class="link" data-pay="${p.from}|${p.to}|${p.amount}">Registrar</button></div>`).join('') : '<div class="empty" style="padding:10px">Están todos a mano.</div>';
    const ex = liveExpenses(g).slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.updated_at).localeCompare(String(a.updated_at)));
    const total = ex.filter((e) => e.kind === 'gasto').reduce((s, e) => s + Number(e.amount), 0);
    $('#group-total').textContent = '';
    if (!ex.length) { $('#group-list').innerHTML = '<div class="card"><div class="empty">Toca + para agregar el primer gasto del grupo.</div></div>'; return; }
    const byDay = {};
    ex.forEach((e) => (byDay[e.date] = byDay[e.date] || []).push(e));
    $('#group-list').innerHTML = Object.entries(byDay).map(([d, es]) => `<div class="day-h"><span>${fmtDay(d)}</span></div><div class="card list" style="margin-top:4px">${es.map((e) => groupRow(g, e)).join('')}</div>`).join('');
  }
  function groupRow(g, e) {
    const payer = memberById(g, e.paid_by) || { name: '?' };
    if (e.kind === 'pago') {
      const to = memberById(g, Object.keys(e.split || {})[0]) || { name: '?' };
      return `<div class="tx" data-id="g:${g.id}:${e.id}"><div class="ic" style="background:var(--surface-3);color:var(--text)">⇄</div><div class="t"><b>${esc(payer.name)} le pagó a ${esc(to.name)}</b><span>Pago</span></div><div class="a">${money(Number(e.amount))}</div></div>`;
    }
    const c = catOf(e.cat || guessCat(e.description));
    const n = Object.keys(e.split || {}).length;
    const share = g.me ? Number((e.split || {})[g.me] || 0) : 0;
    return `<div class="tx" data-id="g:${g.id}:${e.id}">${icOf(c)}
      <div class="t"><b>${esc(e.description || 'Gasto')}</b><span>Pagó ${esc(e.paid_by === g.me ? 'tú' : payer.name)} · entre ${n}</span></div>
      <div class="a">${money(Number(e.amount))}${share ? `<small>tu parte ${money(share)}</small>` : ''}</div></div>`;
  }
  $('#group-settle').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pay]'); if (!b) return;
    const [from, to, amount] = b.dataset.pay.split('|');
    openGroupExpense(openGroupId, null, { kind: 'pago', paid_by: from, to, amount: +amount });
  });
  // ---------- resumen del grupo como imagen, para mandarlo por WhatsApp ----------
    function drawGroupSummary(g, ctx, W) {
    // solo quién le paga a quién, en grande para que se lea bien en WhatsApp
    const C = { bg: '#202833', card: '#29323F', line: 'rgba(234,224,200,.10)', text: '#EAE0C8', muted: '#A8A391', faint: '#6F7178' };
    const F = (w, px) => `${w} ${px}px 'IBM Plex Sans', system-ui, sans-serif`;
    const P = 56, IW = W - P * 2, R = 36;
    const nm = (id) => (memberById(g, id) || { name: '?' }).name;
    const text = (t, x, yy, font, color, align = 'left') => { if (!ctx.dry) { ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(t, x, yy); } };
    const fit = (t, font, maxW) => { ctx.font = font; if (ctx.measureText(t).width <= maxW) return t; let s2 = t; while (s2.length > 1 && ctx.measureText(s2 + '…').width > maxW) s2 = s2.slice(0, -1); return s2 + '…'; };
    if (!ctx.dry) { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, ctx.canvas.height); }
    const plan = settlePlan(groupBalances(g));
    let y = 104;
    text(fit(g.name, F(600, 58), IW), P, y, F(600, 58), C.text);
    y += 54; text(`Cómo quedar a mano · ${new Date().toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })}`, P, y, F(400, 32), C.muted);
    y += 40;
    const rowH = 104, h = Math.max(1, plan.length) * rowH + 16;
    if (!ctx.dry) { ctx.fillStyle = C.card; ctx.beginPath(); ctx.roundRect(P, y, IW, h, R); ctx.fill(); }
    if (!plan.length) text('Todos están a mano', P + 44, y + 66, F(500, 40), C.muted);
    plan.forEach((pl, i) => {
      const yy = y + 8 + i * rowH + 66;
      const amt = money(pl.amount); ctx.font = F(600, 44); const aw = ctx.measureText(amt).width;
      const from = nm(pl.from), to = nm(pl.to), maxW = IW - 120 - aw;
      // nombres en negrita, "le paga a" normal
      ctx.font = F(600, 40); const wf = ctx.measureText(from).width; ctx.font = F(400, 40); const wm = ctx.measureText(' le paga a ').width; ctx.font = F(600, 40); const wt = ctx.measureText(to).width;
      if (wf + wm + wt <= maxW) {
        text(from, P + 44, yy, F(600, 40), C.text); text(' le paga a ', P + 44 + wf, yy, F(400, 40), C.muted); text(to, P + 44 + wf + wm, yy, F(600, 40), C.text);
      } else text(fit(`${from} → ${to}`, F(600, 40), maxW), P + 44, yy, F(600, 40), C.text);
      text(amt, P + IW - 44, yy, F(600, 44), C.text, 'right');
      if (i < plan.length - 1 && !ctx.dry) { ctx.fillStyle = C.line; ctx.fillRect(P + 44, y + 8 + (i + 1) * rowH, IW - 88, 2); }
    });
    y += h + 64;
    text('Hecho con Phinance', W / 2, y, F(500, 26), C.faint, 'center');
    return y + 44;
  }
  async function groupSummaryBlob(g) {
    try { await Promise.all([document.fonts.load("600 34px 'IBM Plex Sans'"), document.fonts.load("500 30px 'IBM Plex Sans'"), document.fonts.load("400 28px 'IBM Plex Sans'")]); } catch (e) {}
    const W = 1080, MAX = 8000;
    const probe = document.createElement('canvas').getContext('2d'); probe.dry = true; probe.maxH = MAX;
    const H = Math.min(MAX, Math.ceil(drawGroupSummary(g, probe, W)));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'); ctx.maxH = MAX; drawGroupSummary(g, ctx, W);
    return new Promise((ok) => cv.toBlob(ok, 'image/png'));
  }
  $('#g-share').addEventListener('click', async () => {
    const g = groupById(openGroupId); if (!g) return;
    const btn = $('#g-share'); btn.disabled = true;
    try {
      const blob = await groupSummaryBlob(g);
      const name = `Resumen ${g.name}`.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 50) || 'Resumen';
      const file = new File([blob], `${name}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
      const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('Imagen descargada: adjúntala en WhatsApp');
    } catch (err) { if (!(err && err.name === 'AbortError')) toast('No se pudo crear la imagen'); }
    finally { btn.disabled = false; }
  });

  async function shareInvite(g) {
    const link = `${location.origin}${location.pathname}?unirse=${g.invite_code}`;
    const text = `Te invito a "${g.name}" en Phinance para compartir gastos.\n\n1. Abre este link: ${link}\n2. Crea tu cuenta o inicia sesión.\n3. Elige tu nombre en la lista.\n\nCódigo: ${g.invite_code}`;
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Invitación copiada: pégala en WhatsApp o donde quieras'); } catch (e) { toast(`Código del grupo: ${g.invite_code}`); }
  }

  // nuevo grupo / editar
  let grpEditing = null, grpKind = 'pareja';
  function memberInputRow(name = '', id = '', me = false) {
    return `<div class="member-row" data-id="${id}"><input value="${esc(name)}" placeholder="${me ? 'Tu nombre' : 'Nombre'}" autocomplete="off" ${me ? 'data-me="1"' : ''}>${me ? '<span class="small muted">tú</span>' : '<button type="button" aria-label="Quitar">×</button>'}</div>`;
  }
  function openGroupSheet(g) {
    if (!user) { openAuth('signup'); return; }
    grpEditing = g || null; grpKind = g ? g.kind : 'pareja';
    $('#grp-h').textContent = g ? 'Editar grupo' : 'Nuevo grupo';
    $('#grp-save').textContent = g ? 'Guardar' : 'Crear grupo';
    $('#grp-name').value = g ? g.name : '';
    $('#grp-kind').innerHTML = KINDS.map(([k, n]) => `<button type="button" data-k="${k}" class="${k === grpKind ? 'on' : ''}">${n}</button>`).join('');
    $('#grp-members').innerHTML = g
      ? g.members.map((m) => memberInputRow(m.name, m.id, m.id === g.me)).join('')
      : memberInputRow(S().name || user.name || '', '', true) + memberInputRow();
    $('#grp-leave').classList.toggle('hidden', !g);
    grpPhoto = g ? g.photo || '' : ''; grpPhotoChanged = false; renderGrpPhoto();
    $('#group-sheet').showModal();
    if (!g) setTimeout(() => $('#grp-name').focus(), 60);
  }
  $('#new-group').addEventListener('click', () => openGroupSheet());
  // foto del grupo: se recorta cuadrada y se achica en el teléfono antes de guardarla
  let grpPhoto = '', grpPhotoChanged = false;
  function renderGrpPhoto() {
    const box = $('#grp-photo'); if (!box) return;
    const name = $('#grp-name').value.trim() || (grpEditing && grpEditing.name) || '?';
    box.innerHTML = `${gAvatar({ name, kind: grpKind, photo: grpPhoto }, 'big')}<div class="grp-photo-btns"><button type="button" class="btn" id="grp-photo-pick">${grpPhoto ? 'Cambiar foto' : 'Poner foto'}</button>${grpPhoto ? '<button type="button" class="link" id="grp-photo-del">Quitar</button>' : ''}</div>`;
    $('#grp-photo-pick').addEventListener('click', () => $('#grp-photo-file').click());
    const d = $('#grp-photo-del'); if (d) d.addEventListener('click', () => { grpPhoto = ''; grpPhotoChanged = true; renderGrpPhoto(); });
  }
  function squarePhoto(file, size = 320) {
    return new Promise((ok, fail) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const s = Math.min(im.naturalWidth, im.naturalHeight), cv = document.createElement('canvas'); cv.width = cv.height = size;
        cv.getContext('2d').drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, size, size);
        URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', 0.8));
      };
      im.onerror = () => { URL.revokeObjectURL(url); fail(new Error('No se pudo abrir la imagen')); };
      im.src = url;
    });
  }
  $('#grp-photo-file').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    try { grpPhoto = await squarePhoto(f); grpPhotoChanged = true; renderGrpPhoto(); } catch (err) { toast(err.message); }
  });
  async function saveGrpPhoto(gid) {
    if (!grpPhotoChanged) return;
    if (photoCol === false) { toast('La foto se podrá guardar cuando se actualice el servidor'); return; }
    await api.updateGroup(gid, { photo: grpPhoto || null });
  }
  $('#grp-kind').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; grpKind = b.dataset.k; $$('#grp-kind button').forEach((x) => x.classList.toggle('on', x === b)); if (!grpPhoto) renderGrpPhoto(); });
  $('#grp-name').addEventListener('input', () => { if (!grpPhoto) renderGrpPhoto(); });
  $('#grp-add-member').addEventListener('click', () => { $('#grp-members').insertAdjacentHTML('beforeend', memberInputRow()); const ins = $$('#grp-members input'); ins[ins.length - 1].focus(); });
  $('#grp-members').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const row = b.closest('.member-row'), id = row.dataset.id;
    if (id && grpEditing && liveExpenses(grpEditing).some((x) => x.paid_by === id || (x.split || {})[id] != null)) { toast('No se puede quitar: tiene gastos en el grupo'); return; }
    if (id && grpEditing && (memberById(grpEditing, id) || {}).user_id) { toast('Esa persona ya se unió; puede salir ella desde su teléfono'); return; }
    row.classList.add('removed'); row.style.display = 'none';
  });
  $('#group-form').addEventListener('submit', async (e) => {
    if (e.submitter && e.submitter.value !== 'save') return;
    e.preventDefault();
    const name = $('#grp-name').value.trim();
    if (!name) { $('#grp-name').focus(); return; }
    const rows = $$('#grp-members .member-row').map((r) => ({ id: r.dataset.id, name: r.querySelector('input').value.trim(), me: !!r.querySelector('[data-me]'), removed: r.classList.contains('removed') }));
    const meRow = rows.find((r) => r.me);
    if (!meRow || !meRow.name) { toast('Escribe tu nombre'); return; }
    $('#grp-save').disabled = true;
    try {
      if (!grpEditing) {
        const others = rows.filter((r) => !r.me && !r.removed && r.name).map((r) => r.name);
        if (!S().name) { S().name = meRow.name; save(); }
        const id = await api.createGroup({ name, kind: grpKind }, others, meRow.name);
        try { await saveGrpPhoto(id); } catch (err) { toast(errText(err)); }
        $('#group-sheet').close();
        openGroupId = id;
        await refreshGroups();
        toast('Grupo creado. Invita a los demás con "Invitar"');
      } else {
        const g = grpEditing;
        if (name !== g.name || grpKind !== g.kind) await api.updateGroup(g.id, { name, kind: grpKind });
        await saveGrpPhoto(g.id);
        for (const r of rows) {
          if (!r.id) continue;
          const m = memberById(g, r.id);
          if (r.removed) await api.deleteMember(r.id);
          else if (m && r.name && r.name !== m.name) await api.renameMember(r.id, r.name);
        }
        await api.addMembers(g.id, rows.filter((r) => !r.id && !r.removed && r.name).map((r) => r.name));
        $('#group-sheet').close();
        await refreshGroups();
        toast('Grupo actualizado');
      }
    } catch (err) { toast(errText(err)); }
    finally { $('#grp-save').disabled = false; }
  });
  $('#grp-leave').addEventListener('click', async () => {
    const g = grpEditing; if (!g) return;
    if (!confirm(`¿Salir de "${g.name}"? Tus gastos quedan en el grupo, pero dejarás de verlo.`)) return;
    try { await api.leaveGroup(g.id); $('#group-sheet').close(); openGroupId = null; await refreshGroups(); toast('Saliste del grupo'); } catch (err) { toast(errText(err)); }
  });

  // unirse con código o link
  let joinInvite = null, joinMember = null, pendingJoin = null;
  function codeFrom(v) { const m = String(v || '').match(/unirse=([a-z0-9]+)/i); return (m ? m[1] : String(v || '')).trim().toLowerCase(); }
  function openJoin(code) {
    if (!api) { toast('Los grupos aún no están disponibles'); return; }
    if (!user) { pendingJoin = code || ''; openAuth('signup', 'Para unirte al grupo, crea tu cuenta o inicia sesión.'); return; }
    joinInvite = null; joinMember = null;
    $('#join-step1').classList.remove('hidden'); $('#join-step2').classList.add('hidden');
    $('#join-msg').textContent = '';
    $('#join-code').value = code || '';
    $('#join-sheet').showModal();
    if (code) findInvite(); else setTimeout(() => $('#join-code').focus(), 60);
  }
  async function findInvite() {
    const code = codeFrom($('#join-code').value);
    if (!code) return;
    $('#join-msg').textContent = '';
    try {
      const inv = await api.getInvite(code);
      if (!inv) { $('#join-msg').textContent = 'No encontré un grupo con ese código.'; return; }
      if (inv.already) { $('#join-sheet').close(); openGroupId = inv.id; showTab('shared'); await refreshGroups(); toast(`Ya eres parte de ${inv.name}`); return; }
      joinInvite = { ...inv, code };
      $('#join-gname').textContent = inv.name;
      const free = inv.members.filter((m) => !m.claimed);
      $('#join-members').innerHTML = free.map((m) => `<button type="button" data-m="${m.id}">${esc(m.name)}</button>`).join('') + '<button type="button" data-m="new">No estoy en la lista</button>';
      $('#join-step1').classList.add('hidden'); $('#join-step2').classList.remove('hidden');
      $('#join-new').value = S().name || user.name || '';
      $('#join-new-wrap').classList.add('hidden');
      $('#join-go').disabled = true;
    } catch (err) { $('#join-msg').textContent = errText(err); }
  }
  $('#join-group').addEventListener('click', () => openJoin());
  $('#join-find').addEventListener('click', findInvite);
  $('#join-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findInvite(); } });
  $('#join-members').addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    joinMember = b.dataset.m;
    $$('#join-members button').forEach((x) => x.classList.toggle('on', x === b));
    $('#join-new-wrap').classList.toggle('hidden', joinMember !== 'new');
    $('#join-go').disabled = false;
  });
  $('#join-go').addEventListener('click', async () => {
    if (!joinInvite || !joinMember) return;
    const newName = joinMember === 'new' ? $('#join-new').value.trim() : null;
    if (joinMember === 'new' && !newName) { $('#join-new').focus(); return; }
    $('#join-go').disabled = true;
    try {
      const gid = await api.joinGroup(joinInvite.code, joinMember === 'new' ? null : joinMember, newName);
      $('#join-sheet').close();
      openGroupId = gid; showTab('shared');
      await refreshGroups();
      toast(`Te uniste a ${joinInvite.name}`);
    } catch (err) { $('#join-msg').textContent = errText(err); $('#join-go').disabled = false; }
  });
  function handleJoinParam() {
    const q = new URLSearchParams(location.search);
    const code = q.get('unirse');
    if (!code) return;
    history.replaceState(null, '', location.pathname);
    showTab('shared');
    openJoin(codeFrom(code));
  }

  // ---------- División de un gasto: partes iguales, porcentaje o montos ----------
  function SplitEditor(box) {
    const st = { g: null, mode: 'igual', sel: [], pct: {}, amt: {}, total: 0 };
    const ids = () => st.g.members.map((m) => m.id);
    function reset(g, existing) {
      st.g = g; st.pct = {}; st.amt = {};
      const ex = existing && Object.keys(existing).length ? existing : null;
      if (ex) {
        const vals = Object.values(ex).map(Number);
        st.sel = Object.keys(ex);
        if (Math.max(...vals) - Math.min(...vals) <= 1) st.mode = 'igual';
        else { st.mode = 'monto'; Object.entries(ex).forEach(([k, v]) => { st.amt[k] = Number(v); }); }
      } else { st.mode = 'igual'; st.sel = ids(); }
    }
    function seed(mode) {
      const sel = st.sel.length ? st.sel : ids();
      if (mode === 'pct' && !Object.keys(st.pct).length) {
        const base = Math.floor(100 / sel.length); let rem = 100 - base * sel.length;
        sel.forEach((id) => { st.pct[id] = base + (rem-- > 0 ? 1 : 0); });
      }
      if (mode === 'monto' && !Object.values(st.amt).some(Boolean) && st.total) Object.assign(st.amt, evenSplit(st.total, sel));
    }
    function foot() {
      const f = box.querySelector('.split-foot'); if (!f) return;
      if (st.mode === 'pct') {
        const sum = Object.values(st.pct).reduce((a, v) => a + (+v || 0), 0);
        const d = Math.round((100 - sum) * 100) / 100;
        f.className = `split-foot ${d === 0 ? 'ok' : 'bad'}`;
        f.textContent = d === 0 ? 'Suma 100 % ✓' : d > 0 ? `Faltan ${d} %` : `Sobran ${-d} %`;
        $$('.split-row', box).forEach((r) => { const p = +st.pct[r.dataset.m] || 0; r.querySelector('small').textContent = st.total && p ? money(st.total * p / 100) : ''; });
      } else if (st.mode === 'monto') {
        const sum = Object.values(st.amt).reduce((a, v) => a + (+v || 0), 0), d = st.total - sum;
        f.className = `split-foot ${d === 0 && st.total ? 'ok' : 'bad'}`;
        f.textContent = !st.total ? 'Escribe primero el monto total' : d === 0 ? `Suma ${money(st.total)} ✓` : d > 0 ? `Faltan ${money(d)} por asignar` : `Te pasaste por ${money(-d)}`;
        $$('.split-row', box).forEach((r) => { const v = +st.amt[r.dataset.m] || 0; r.querySelector('small').textContent = st.total && v ? `${Math.round(v / st.total * 100)} %` : ''; });
      } else {
        f.className = 'split-foot';
        f.textContent = st.total && st.sel.length ? `${money(st.total / st.sel.length)} por persona` : '';
      }
    }
    function render(total) {
      st.total = total || 0;
      const g = st.g; if (!g) return;
      seed(st.mode);
      let h = `<div class="seg seg-sm">${[['igual', 'Iguales'], ['pct', 'Porcentaje'], ['monto', 'Montos']].map(([k, l]) => `<button type="button" data-mode="${k}" class="${st.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
      if (st.mode === 'igual') h += `<div class="chips" style="margin-top:10px">${g.members.map((m) => `<button type="button" data-sel="${m.id}" class="${st.sel.includes(m.id) ? 'on' : ''}">${esc(memberLabel(g, m))}</button>`).join('')}</div>`;
      else h += g.members.map((m) => {
        const v = st.mode === 'pct' ? (st.pct[m.id] ?? '') : (st.amt[m.id] ? Number(st.amt[m.id]).toLocaleString('es-CL') : '');
        return `<div class="split-row" data-m="${m.id}"><span>${esc(memberLabel(g, m))}</span><div class="split-in">${st.mode === 'monto' ? '<i>$</i>' : ''}<input inputmode="${st.mode === 'pct' ? 'decimal' : 'numeric'}" value="${v}" placeholder="0">${st.mode === 'pct' ? '<i>%</i>' : ''}</div><small></small></div>`;
      }).join('');
      h += '<p class="split-foot"></p>';
      box.innerHTML = h;
      foot();
    }
    box.addEventListener('click', (e) => {
      const m = e.target.closest('[data-mode]');
      if (m) { st.mode = m.dataset.mode; render(st.total); return; }
      const b = e.target.closest('[data-sel]'); if (!b) return;
      const id = b.dataset.sel;
      st.sel = st.sel.includes(id) ? (st.sel.length > 1 ? st.sel.filter((x) => x !== id) : st.sel) : st.sel.concat(id);
      render(st.total);
    });
    box.addEventListener('input', (e) => {
      const r = e.target.closest('.split-row'); if (!r) return;
      if (st.mode === 'pct') { const v = parseFloat(String(e.target.value).replace(',', '.')); st.pct[r.dataset.m] = isFinite(v) ? Math.max(0, Math.min(100, v)) : 0; }
      else { const n = pesos(e.target.value); e.target.value = n ? n.toLocaleString('es-CL') : ''; st.amt[r.dataset.m] = n; }
      foot();
    });
    function compute(total) {
      if (st.mode === 'igual') return st.sel.length ? { split: evenSplit(total, st.sel) } : { msg: 'Elige entre quiénes se divide' };
      if (st.mode === 'pct') {
        const ent = Object.entries(st.pct).filter(([, p]) => +p > 0);
        const sum = ent.reduce((a, [, p]) => a + +p, 0);
        if (Math.abs(sum - 100) > 0.01) return { msg: `Los porcentajes deben sumar 100 % (ahora ${Math.round(sum * 100) / 100} %)` };
        const out = {}; let used = 0;
        ent.forEach(([id, p]) => { out[id] = Math.floor(total * p / 100); used += out[id]; });
        let rem = total - used;
        ent.sort((a, z) => z[1] - a[1]).forEach(([id]) => { if (rem > 0) { out[id]++; rem--; } });
        return { split: out };
      }
      const ent = Object.entries(st.amt).filter(([, v]) => +v > 0);
      const sum = ent.reduce((a, [, v]) => a + +v, 0);
      if (sum !== total) return { msg: sum < total ? `Faltan ${money(total - sum)} por asignar` : `Los montos suman ${money(sum - total)} más que el total` };
      return { split: Object.fromEntries(ent.map(([id, v]) => [id, +v])) };
    }
    return { st, reset, render, compute };
  }
  const gxSplit = SplitEditor($('#gx-splitbox'));
  $('#gx-form').addEventListener('input', () => { $('#gx-msg').textContent = ''; });
  const txSplit = SplitEditor($('#tx-splitbox'));

  // gasto del grupo o pago entre integrantes
  let gx = null; // { g, e, kind, paid, split[], cat }
  function renderGx() {
    const { g, kind } = gx;
    const pago = kind === 'pago';
    $('#gx-h').textContent = pago ? 'Registrar pago' : (gx.e ? 'Editar gasto' : 'Gasto del grupo');
    $('#gx-desc-wrap').classList.toggle('hidden', pago);
    $('#gx-cat-wrap').classList.toggle('hidden', pago);
    $('#gx-paid-lbl').textContent = pago ? 'Quién pagó' : 'Pagó';
    $('#gx-to-wrap').classList.toggle('hidden', !pago);
    $('#gx-splitbox-wrap').classList.toggle('hidden', pago);
    $('#gx-paid').innerHTML = g.members.map((m) => `<button type="button" data-m="${m.id}" class="${m.id === gx.paid ? 'on' : ''}">${esc(memberLabel(g, m))}</button>`).join('');
    $('#gx-split').innerHTML = g.members.map((m) => `<button type="button" data-m="${m.id}" class="${gx.split.includes(m.id) ? 'on' : ''}" ${pago && m.id === gx.paid ? 'disabled' : ''}>${esc(memberLabel(g, m))}</button>`).join('');
    if (!pago && !gx.splitRendered) { gxSplit.render(pesos($('#gx-amount').value)); gx.splitRendered = true; }
    $('#gx-cats').innerHTML = state.cats.map((c) => `<button type="button" data-c="${c.id}" class="${c.id === gx.cat ? 'on' : ''}">${dotOf(c)}${esc(c.name)}</button>`).join('');
  }
  function openGroupExpense(gid, eid, preset = {}) {
    const g = groupById(gid); if (!g) return;
    const e = eid ? g.expenses.find((x) => x.id === eid) : null;
    const kind = e ? e.kind : preset.kind || 'gasto';
    gx = {
      g, e, kind,
      paid: e ? e.paid_by : preset.paid_by || g.me || g.members[0].id,
      split: e ? Object.keys(e.split || {}) : kind === 'pago' ? [preset.to].filter(Boolean) : g.members.map((m) => m.id),
      cat: e ? e.cat || guessCat(e.description) : guessCat(''),
    };
    $('#gx-amount').value = e ? Number(e.amount).toLocaleString('es-CL') : preset.amount ? preset.amount.toLocaleString('es-CL') : '';
    $('#gx-desc').value = e ? e.description : '';
    $('#gx-date').value = e ? e.date : dayKey();
    $('#gx-msg').textContent = '';
    $('#gx-del').classList.toggle('hidden', !e);
    $('#gx-scan').classList.toggle('hidden', !!e || (preset.kind || 'gasto') !== 'gasto');
    if (kind === 'gasto') gxSplit.reset(g, e ? e.split : null);
    renderGx();
    $('#gx-sheet').showModal();
    if (!e && !preset.amount) setTimeout(() => $('#gx-amount').focus(), 60);
  }
  moneyInput($('#gx-amount'));
  $('#gx-scan').addEventListener('click', () => { const gid = gx && gx.g && gx.g.id; $('#gx-sheet').close(); if (gid) openBill(gid); });
  $('#gx-amount').addEventListener('input', () => { if (gx && gx.kind === 'gasto') gxSplit.render(pesos($('#gx-amount').value)); });
  $('#gx-desc').addEventListener('input', () => { if (gx && !gx.e) { gx.cat = guessCat($('#gx-desc').value); renderGx(); } });
  $('#gx-paid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    gx.paid = b.dataset.m;
    if (gx.kind === 'pago') gx.split = gx.split.filter((id) => id !== gx.paid);
    renderGx();
  });
  $('#gx-split').addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]'); if (!b || b.disabled) return;
    const id = b.dataset.m;
    if (gx.kind === 'pago') gx.split = [id];
    else gx.split = gx.split.includes(id) ? (gx.split.length > 1 ? gx.split.filter((x) => x !== id) : gx.split) : gx.split.concat(id);
    renderGx();
  });
  $('#gx-cats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { gx.cat = b.dataset.c; renderGx(); } });
  $('#gx-form').addEventListener('submit', async (e) => {
    if (e.submitter && e.submitter.value !== 'save') return;
    e.preventDefault();
    const amount = pesos($('#gx-amount').value);
    if (!amount) { $('#gx-amount').focus(); return; }
    let split;
    if (gx.kind === 'pago') {
      if (!gx.split.length) { $('#gx-msg').textContent = 'Elige a quién le pagó'; return; }
      split = { [gx.split[0]]: amount };
    } else {
      const r = gxSplit.compute(amount);
      if (r.msg) { $('#gx-msg').textContent = r.msg; return; }
      split = r.split;
    }
    const desc = $('#gx-desc').value.trim();
    const row = {
      id: gx.e ? gx.e.id : uuid(), group_id: gx.g.id, kind: gx.kind,
      description: gx.kind === 'pago' ? 'Pago' : (desc || catOf(gx.cat).name),
      amount, paid_by: gx.paid,
      split,
      cat: gx.kind === 'pago' ? null : gx.cat, date: $('#gx-date').value || dayKey(), deleted: false,
    };
    if (gx.kind === 'gasto' && desc) { const k = ruleKey(desc); if (k) { state.rules[k] = gx.cat; save(); } }
    $('#gx-save').disabled = true;
    try {
      await api.saveExpense(row);
      pushNotify(row.id, gx.e ? 'editado' : gx.kind === 'pago' ? 'pago' : 'nuevo');
      $('#gx-sheet').close();
      await refreshGroups();
      toast(gx.kind === 'pago' ? 'Pago registrado' : gx.e ? 'Gasto actualizado' : `Gasto de ${money(amount)} agregado`);
      if (gx.kind === 'gasto') { const a = checkAlerts(); if (a) setTimeout(() => toast(a), 3300); }
    } catch (err) { $('#gx-msg').textContent = errText(err); }
    finally { $('#gx-save').disabled = false; }
  });
  $('#gx-del').addEventListener('click', async () => {
    if (!gx || !gx.e) return;
    try { await api.saveExpense({ ...gx.e, deleted: true }); pushNotify(gx.e.id, 'borrado'); $('#gx-sheet').close(); await refreshGroups(); toast('Borrado del grupo'); } catch (err) { $('#gx-msg').textContent = errText(err); }
  });
  // ---------- Avisos de gastos compartidos ----------
  // avisa a los demás del grupo (en silencio; si falla, queda en la consola)
  function pushNotify(id, action) {
    if (!(api && api.notify && user)) return;
    api.notify(id, action).catch((e) => console.warn('Aviso no enviado:', e.message));
  }
  const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const urlB64 = (b) => { const p = '='.repeat((4 - (b.length % 4)) % 4); const r = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
  async function enablePush(quiet) {
    if (!api || !user || !CFG.vapidPublicKey || !pushSupported()) return false;
    if (Notification.permission !== 'granted') { if (quiet) return false; if ((await Notification.requestPermission()) !== 'granted') return false; }
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(CFG.vapidPublicKey) });
      const j = sub.toJSON();
      await api.savePush({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
      localStorage.setItem('deltaf-push', user.id);
      return true;
    } catch (e) { if (!quiet) toast('No se pudieron activar los avisos de grupos'); return false; }
  }
  async function disablePush() {
    try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) { if (api) await api.deletePush(sub.endpoint); await sub.unsubscribe(); } } catch (e) {}
    localStorage.removeItem('deltaf-push');
  }
  const pushOn = () => !!(user && localStorage.getItem('deltaf-push') === user.id && 'Notification' in window && Notification.permission === 'granted');
  // gastos que agregaron otros y aún no viste
  function unseenIn(g) {
    if (!user) return 0;
    if (state.seenShared[g.id] == null) { state.seenShared[g.id] = Date.now(); return 0; }
    return g.expenses.filter((e) => !e.deleted && e.created_by && e.created_by !== user.id && (Date.parse(e.updated_at) || 0) > state.seenShared[g.id]).length;
  }
  function markSeen(gid) { state.seenShared[gid] = Date.now(); save({ silent: true }); }
  function renderSharedDot() { const n = state.groups.reduce((a, g) => a + (g.id === openGroupId && tab === 'shared' ? 0 : unseenIn(g)), 0); $('[data-tab="shared"]').classList.toggle('has-new', n > 0); }
  async function addGroupExpense(g, f) {
    if (!api || !user) throw new Error('Inicia sesión para compartir gastos');
    const id = uuid();
    await api.saveExpense({ id, group_id: g.id, kind: 'gasto', deleted: false, ...f });
    pushNotify(id, 'nuevo');
    await refreshGroups();
  }
  // gastos fijos compartidos (arriendo con roomies, por ejemplo): uno por mes, sin duplicarse entre teléfonos
  async function ensureGroupFixed(f, k, date) {
    if (!api || !user || state.groupFixedDone[k]) return;
    const g = groupById(f.group);
    if (!g || !g.me) return;
    state.groupFixedDone[k] = true; save();
    try {
      await api.saveExpense({ id: hashUuid(k), group_id: g.id, kind: 'gasto', description: f.name, amount: f.amount, paid_by: g.me, split: evenSplit(f.amount, g.members.map((m) => m.id)), cat: f.cat, date, deleted: false });
    } catch (e) { delete state.groupFixedDone[k]; save(); }
  }
  function runGroupFixed() { if (user) ensureFixed(); }

  // "¿Quisiste decir …@gmail.com?" para errores comunes al escribir el correo
  const MAIL_DOMAINS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com', 'live.com', 'me.com', 'msn.com', 'hotmail.es', 'yahoo.es', 'outlook.es', 'gmail.cl', 'udec.cl', 'ucn.cl', 'uchile.cl', 'uc.cl', 'usach.cl', 'unab.cl', 'protonmail.com', 'proton.me'];
  function lev(a, b) {
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i].concat(Array(b.length).fill(0)));
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  }
  function emailTypo(email) {
    const e = String(email || '').trim().toLowerCase(), at = e.lastIndexOf('@');
    if (at < 1) return '';
    const dom = e.slice(at + 1);
    if (!dom || MAIL_DOMAINS.includes(dom)) return '';
    let best = '', bd = 3;
    MAIL_DOMAINS.forEach((d) => { const x = lev(dom, d); if (x < bd) { bd = x; best = d; } });
    return best && bd <= 2 ? `${e.slice(0, at)}@${best}` : '';
  }
  // ---------- Cuenta ----------
  let authMode = 'signup';
  function openAuth(mode = 'signup', msg = '') {
    if (!api) { toast('Las cuentas aún no están disponibles'); return; }
    authMode = mode;
    $('#auth-msg').textContent = msg; $('#auth-msg').style.color = msg ? 'var(--muted)' : 'var(--danger)';
    $('#auth-name').value = S().name || '';
    renderAuthMode();
    $('#auth-sheet').showModal();
  }
  function renderAuthMode() {
    $$('#auth-mode button').forEach((b) => b.classList.toggle('on', b.dataset.m === authMode));
    $('#auth-h').textContent = authMode === 'signup' ? 'Crear cuenta' : 'Iniciar sesión';
    $('#auth-go').textContent = authMode === 'signup' ? 'Crear cuenta' : 'Entrar';
    $('#auth-name-wrap').classList.toggle('hidden', authMode !== 'signup');
    $('#auth-pass').setAttribute('autocomplete', authMode === 'signup' ? 'new-password' : 'current-password');
    $('#auth-forgot').classList.toggle('hidden', authMode !== 'login');
  }
  $('#auth-mode').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { authMode = b.dataset.m; $('#auth-msg').textContent = ''; renderAuthMode(); } });
  async function afterLogin(u, password) {
    user = u;
    try {
      const remote = await api.getBackup();
      await unlockVault(password, remote && remote.data);
    } catch (err) { toast(errText(err)); needsUnlock = true; }
    if (!S().name && u.name) S().name = u.name;
    save({ silent: true });
    renderAll();
    await syncNow({ loud: true });
    await refreshGroups();
    obAfterAuth();
    if (pendingJoin !== null) { const c = pendingJoin; pendingJoin = null; openJoin(c); }
  }
  $('#auth-form').addEventListener('submit', async (e) => {
    if (e.submitter && e.submitter.value !== 'save') return;
    e.preventDefault();
    let email = $('#auth-email').value.trim(); const pass = $('#auth-pass').value, name = $('#auth-name').value.trim();
    const msg = $('#auth-msg'); msg.style.color = 'var(--danger)';
    if (!email || !pass) { msg.textContent = 'Escribe tu correo y contraseña'; return; }
    if (authMode === 'signup' && !name) { msg.textContent = 'Escribe tu nombre'; $('#auth-name').focus(); return; }
    $('#auth-go').disabled = true;
    try {
      if (authMode === 'signup') {
        const sug = emailTypo(email);
        if (sug && confirm(`¿Quisiste escribir ${sug}?\n\nAceptar: usar ${sug}\nCancelar: dejar ${email}`)) { email = sug; $('#auth-email').value = sug; }
        const r = await api.signUp(email, pass, name);
        S().name = name; save();
        if (r.needsConfirm) { msg.style.color = 'var(--muted)'; msg.textContent = `Te enviamos un correo a ${email} para confirmar tu cuenta. Confírmalo y vuelve aquí para entrar. Si el correo está mal escrito, crea la cuenta de nuevo con el correcto.`; authMode = 'login'; renderAuthMode(); return; }
        $('#auth-sheet').close(); $('#auth-pass').value = ''; $('#auth-pass').type = 'password';
        toast(`¡Listo, ${name}! Tu cuenta quedó creada`);
        await afterLogin(r.user, pass);
      } else {
        const u = await api.signIn(email, pass);
        $('#auth-sheet').close(); $('#auth-pass').value = ''; $('#auth-pass').type = 'password';
        toast('Sesión iniciada');
        await afterLogin(u, pass);
      }
    } catch (err) { msg.textContent = errText(err); }
    finally { $('#auth-go').disabled = false; }
  });
  $('#auth-forgot').addEventListener('click', async () => {
    const email = $('#auth-email').value.trim(), msg = $('#auth-msg');
    if (!email) { msg.style.color = 'var(--danger)'; msg.textContent = 'Escribe tu correo arriba'; return; }
    try { await api.resetPassword(email); msg.style.color = 'var(--muted)'; msg.textContent = 'Te enviamos un correo para crear una contraseña nueva.'; } catch (err) { msg.style.color = 'var(--danger)'; msg.textContent = errText(err); }
  });
  function ago(ms) {
    if (!ms) return 'nunca';
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return 'recién';
    if (s < 3600) return `hace ${Math.round(s / 60)} min`;
    if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
    return new Date(ms).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
  }
  function renderAccount() {
    renderMe();
    const box = $('#account-card');
    if (!api) { box.innerHTML = `<div class="set-row"><label for="acc-name">Tu nombre</label><input id="acc-name" value="${esc(S().name)}" placeholder="Opcional" style="text-align:right"></div><p class="small muted" style="margin:8px 2px 0">Las cuentas y el respaldo en la nube llegan pronto. Mientras, tus datos quedan en este teléfono; puedes exportar un respaldo abajo.</p>`; }
    else if (!user) { box.innerHTML = `<p class="small muted" style="margin:2px 2px 10px">Crea una cuenta para respaldar tus datos, usarlos en otro teléfono y compartir gastos en grupos.</p><div class="row-btns" style="margin-top:0"><button class="btn primary" data-auth="signup">Crear cuenta</button><button class="btn" data-auth="login">Iniciar sesión</button></div>`; }
    else {
      box.innerHTML = `<div class="set-row"><label for="acc-name">Tu nombre</label><input id="acc-name" value="${esc(S().name)}" style="text-align:right"></div>
        <div class="set-row"><label>Correo</label><span class="muted small">${esc(user.email)}</span></div>
        ${needsUnlock ? `<div class="unlock"><p class="small">Confirma tu contraseña para proteger y seguir respaldando tus datos.</p><div class="add-inline" style="margin-top:6px"><input id="acc-pass" type="password" autocomplete="current-password" placeholder="Tu contraseña"><button class="btn primary" id="acc-unlock">Confirmar</button></div></div>` : `<div class="set-row"><label>Respaldo en la nube <span class="lock">cifrado</span></label><span class="muted small">${syncing ? 'sincronizando…' : ago(state.meta.lastSync)}</span></div>`}
        <div class="row-btns"><button class="btn" id="acc-sync">Sincronizar ahora</button><button class="btn danger" id="acc-out">Cerrar sesión</button></div>`;
      const ub = $('#acc-unlock');
      if (ub) ub.addEventListener('click', async () => {
        const pw = $('#acc-pass').value; if (!pw) { $('#acc-pass').focus(); return; }
        ub.disabled = true;
        try {
          await api.signIn(user.email, pw);
          const remote = await api.getBackup();
          await unlockVault(pw, remote && remote.data);
          await syncNow({ loud: true }); toast('Respaldo protegido');
        } catch (err) { toast(errText(err)); ub.disabled = false; }
      });
      $('#acc-sync').addEventListener('click', async () => { await syncNow({ loud: true }); await refreshGroups(); toast('Todo al día'); });
      $('#acc-out').addEventListener('click', async () => {
        if (!confirm('¿Cerrar sesión? Tus datos se quedan en este teléfono y en tu cuenta.')) return;
        await syncNow();
        await disablePush();
        forgetVault();
        try { await api.signOut(); } catch (e) {}
        user = null; state.groups = []; openGroupId = null; groupsLoaded = false; save({ silent: true });
        renderAll(); toast('Sesión cerrada');
      });
    }
    const nm = $('#acc-name');
    if (nm) nm.addEventListener('change', () => { S().name = nm.value.trim(); save(); renderMe(); });
    $('#del-account-row').classList.toggle('hidden', !(api && user));
  }

  // =====================================================================
  // ---------- Negocio ----------
  // =====================================================================
  const BIZ_TYPES = [
    { id: 'barberia', name: 'Barbería / peluquería', items: [['Corte de pelo', 8000], ['Barba', 5000], ['Corte + barba', 12000], ['Lavado y peinado', 4000]], costs: ['Arriendo del local', 'Productos', 'Herramientas', 'Luz y agua', 'Publicidad'] },
    { id: 'ropa', name: 'Venta de ropa', items: [['Polera', 12000], ['Pantalón', 22000], ['Polerón', 25000], ['Accesorio', 6000]], costs: ['Mercadería', 'Envíos', 'Bolsas y empaque', 'Publicidad', 'Comisiones de pago'] },
    { id: 'pasteleria', name: 'Pastelería / comida', items: [['Torta', 25000], ['Kuchen', 12000], ['Cupcakes (6)', 9000], ['Galletas (docena)', 4000]], costs: ['Ingredientes', 'Gas y luz', 'Envases', 'Delivery', 'Publicidad'] },
    { id: 'belleza', name: 'Belleza / uñas', items: [['Manicure', 12000], ['Pedicure', 15000], ['Uñas acrílicas', 20000]], costs: ['Insumos', 'Arriendo', 'Herramientas', 'Publicidad'] },
    { id: 'servicios', name: 'Servicios / clases', items: [['Hora de servicio', 20000], ['Clase particular', 15000], ['Proyecto', 150000]], costs: ['Software', 'Transporte', 'Materiales', 'Publicidad'] },
    { id: 'artesania', name: 'Artesanía / manualidades', items: [['Pieza pequeña', 8000], ['Pieza grande', 25000]], costs: ['Materiales', 'Ferias', 'Envíos', 'Publicidad'] },
    { id: 'otro', name: 'Otro', items: [], costs: ['Insumos', 'Arriendo', 'Publicidad', 'Transporte', 'Otros'] },
  ];
  const METHODS = ['Efectivo', 'Débito', 'Crédito', 'Transferencia'];
  const bizType = (id) => BIZ_TYPES.find((t) => t.id === id) || BIZ_TYPES[BIZ_TYPES.length - 1];
  // Varios negocios: la lista es como la de grupos; openBizId es el que estás viendo
  let openBizId = null;
  const bizById = (id) => state.bizs.find((b) => b.id === id);
  const B = () => bizById(openBizId) || null;
  const liveBiz = () => (B() ? state.bizTx.filter((t) => t.bizId === B().id) : []);
  // con "todo junto", ventas y costos aparecen en tus movimientos personales
  function bizPersonalTx() {
    const junto = new Set(state.bizs.filter((b) => b.mode === 'junto').map((b) => b.id));
    if (!junto.size) return [];
    return state.bizTx.filter((t) => junto.has(t.bizId) && t.type !== 'retiro').map((t) => ({
      id: `b:${t.id}`, date: t.date, amount: t.amount, type: t.type === 'venta' ? 'ingreso' : 'gasto',
      merchant: t.type === 'venta' ? bizSaleName(t) : t.cat || 'Costo del negocio', note: t.note || '',
      cat: t.type === 'venta' ? 'inc' : 'biz', source: (bizById(t.bizId) || {}).name || 'Negocio', virtual: 'biz', created: t.created || 0,
    }));
  }
  const bizItem = (id, b = B()) => b && (b.items || []).find((i) => i.id === id);
  function bizSaleName(t) { const it = bizItem(t.itemId, bizById(t.bizId)); const n = it ? it.name : t.desc || 'Venta'; return t.qty > 1 ? `${n} ×${t.qty}` : n; }

  // asistente
  let wiz = null;
  function openWizard(isNew) {
    const b = isNew ? null : B();
    wiz = b
      ? { step: 0, edit: true, name: b.name, type: b.type, items: b.items.map((i) => ({ ...i })), costs: b.costCats.slice(), allCosts: [...new Set(b.costCats.concat(bizType(b.type).costs))], goal: b.goal || 0, mode: b.mode, touchedItems: true }
      : { step: 0, edit: false, name: '', type: null, items: [], costs: [], allCosts: [], goal: 0, mode: 'separado', touchedItems: false };
    $('#wiz-name').value = wiz.name;
    $('#wiz-goal').value = wiz.goal ? wiz.goal.toLocaleString('es-CL') : '';
    $('#biz-wizard').classList.remove('hidden');
    renderWizard();
  }
  function renderWizard() {
    $$('.wiz-step').forEach((s) => s.classList.toggle('on', +s.dataset.step === wiz.step));
    $('#wiz-dots').innerHTML = [0, 1, 2, 3, 4].map((i) => `<i class="${i <= wiz.step ? 'on' : ''}"></i>`).join('');
    $('#wiz-back').style.visibility = wiz.step ? 'visible' : 'hidden';
    $('#wiz-next').textContent = wiz.step === 4 ? (wiz.edit ? 'Guardar' : 'Crear negocio') : 'Siguiente';
    $('#wiz-types').innerHTML = BIZ_TYPES.map((t) => `<button type="button" data-t="${t.id}" class="${t.id === wiz.type ? 'on' : ''}">${esc(t.name)}</button>`).join('');
    if (wiz.step === 2) $('#wiz-items').innerHTML = wiz.items.map((it, i) => `<div class="item-row" data-i="${i}"><input class="nm" value="${esc(it.name)}" placeholder="Producto o servicio" autocomplete="off"><input class="pr" value="${it.price ? it.price.toLocaleString('es-CL') : ''}" placeholder="$ precio" inputmode="numeric"><button type="button" aria-label="Quitar">×</button></div>`).join('') || '<p class="small muted">Agrega lo que vendes; también puedes registrar ventas sin producto.</p>';
    if (wiz.step === 3) $('#wiz-costs').innerHTML = wiz.allCosts.map((c) => `<button type="button" data-c="${esc(c)}" class="${wiz.costs.includes(c) ? 'on' : ''}">${esc(c)}</button>`).join('');
    $$('#wiz-mode button').forEach((b) => b.classList.toggle('on', b.dataset.m === wiz.mode));
  }
  function readWizItems() {
    if (wiz.step !== 2) return;
    wiz.items = $$('#wiz-items .item-row').map((r) => {
      const prev = wiz.items[+r.dataset.i] || {};
      return { id: prev.id || uid(), name: r.querySelector('.nm').value.trim(), price: pesos(r.querySelector('.pr').value) };
    });
  }
  $('#biz-start').addEventListener('click', () => openWizard(true));
  $('#biz-new').addEventListener('click', () => openWizard(true));
  $('#biz-edit').addEventListener('click', () => openWizard(false));
  $('#wiz-close').addEventListener('click', () => { $('#biz-wizard').classList.add('hidden'); wiz = null; });
  $('#wiz-types').addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    wiz.type = b.dataset.t;
    const t = bizType(wiz.type);
    if (!wiz.touchedItems) wiz.items = t.items.map(([name, price]) => ({ id: uid(), name, price }));
    if (!wiz.edit) { wiz.costs = t.costs.slice(); wiz.allCosts = t.costs.slice(); }
    else wiz.allCosts = [...new Set(wiz.allCosts.concat(t.costs))];
    renderWizard();
  });
  $('#wiz-items').addEventListener('input', (e) => { wiz.touchedItems = true; if (e.target.classList.contains('pr')) { const n = pesos(e.target.value); e.target.value = n ? n.toLocaleString('es-CL') : ''; } });
  $('#wiz-items').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; readWizItems(); wiz.items.splice(+b.closest('.item-row').dataset.i, 1); wiz.touchedItems = true; renderWizard(); });
  $('#wiz-add-item').addEventListener('click', () => { readWizItems(); wiz.items.push({ id: uid(), name: '', price: 0 }); wiz.touchedItems = true; renderWizard(); const n = $$('#wiz-items .nm'); n[n.length - 1].focus(); });
  $('#wiz-costs').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c; wiz.costs = wiz.costs.includes(c) ? wiz.costs.filter((x) => x !== c) : wiz.costs.concat(c); renderWizard(); });
  $('#wiz-cost-add').addEventListener('click', () => { const v = $('#wiz-cost-new').value.trim(); if (!v) return; if (!wiz.allCosts.includes(v)) wiz.allCosts.push(v); if (!wiz.costs.includes(v)) wiz.costs.push(v); $('#wiz-cost-new').value = ''; renderWizard(); });
  $('#wiz-mode').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { wiz.mode = b.dataset.m; renderWizard(); } });
  moneyInput($('#wiz-goal'));
  $('#wiz-back').addEventListener('click', () => { readWizItems(); if (wiz.step > 0) { wiz.step--; renderWizard(); } });
  $('#wiz-next').addEventListener('click', () => {
    readWizItems();
    if (wiz.step === 0) { wiz.name = $('#wiz-name').value.trim(); if (!wiz.name) { $('#wiz-name').focus(); return; } }
    if (wiz.step === 1 && !wiz.type) { toast('Elige a qué se dedica (o "Otro")'); return; }
    if (wiz.step < 4) { wiz.step++; renderWizard(); return; }
    wiz.goal = pesos($('#wiz-goal').value);
    const snap = snapshot();
    const items = wiz.items.filter((i) => i.name);
    const costCats = wiz.costs.length ? wiz.costs : ['Otros'];
    const fields = { name: wiz.name, type: wiz.type, items, costCats, goal: wiz.goal, mode: wiz.mode };
    if (wiz.edit && B()) touch(Object.assign(B(), fields));
    else { const nb = touch({ id: uid(), created: dayKey(), ...fields }); state.bizs.push(nb); openBizId = nb.id; bper = 0; }
    save();
    $('#biz-wizard').classList.add('hidden');
    const edited = wiz.edit; wiz = null;
    renderAll(); showTab('biz');
    toast(edited ? 'Negocio actualizado' : `¡${B().name} está listo! Toca un producto para registrar una venta`, edited ? snap : null);
  });

  // panel
  let bper = 0;
  $('#bper-prev').addEventListener('click', () => { bper--; renderBiz(); });
  $('#bper-next').addEventListener('click', () => { if (bper < 0) { bper++; renderBiz(); } });
  function bizMonth(off) { const t = new Date(); const s = new Date(t.getFullYear(), t.getMonth() + off, 1); const e = new Date(s.getFullYear(), s.getMonth() + 1, 0); return { start: dayKey(s), end: dayKey(e), startD: s }; }
  function bizBalance() { return liveBiz().reduce((s, t) => s + (t.type === 'venta' ? t.amount : -t.amount), 0); }
  function renderBizList() {
    const has = state.bizs.length > 0;
    $('#biz-empty').classList.toggle('hidden', has);
    $('#biz-home').classList.toggle('hidden', !has);
    if (!has) return;
    const m = bizMonth(0);
    $('#biz-cards').innerHTML = state.bizs.map((b) => {
      const tx = state.bizTx.filter((t) => t.bizId === b.id && t.date >= m.start && t.date <= m.end);
      const V = tx.filter((t) => t.type === 'venta').reduce((a, t) => a + t.amount, 0), C = tx.filter((t) => t.type === 'costo').reduce((a, t) => a + t.amount, 0);
      return `<div class="card group-card biz-card" data-b="${b.id}"><div class="biz-ic sm"><svg viewBox="0 0 24 24"><path d="M3 9l1.5-5h15L21 9M3 9h18M3 9v1.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 13v7h14v-7M10 20v-4h4v4"/></svg></div>
        <div class="t"><b>${esc(b.name)}</b><span>${esc(bizType(b.type).name)} · este mes ${money(V - C)} de ganancia</span></div>
        <button class="more" data-bmenu="${b.id}" aria-label="Opciones de ${esc(b.name)}">⋯</button></div>`;
    }).join('');
  }
  function bizMenu(id) {
    const b = bizById(id); if (!b) return;
    $('#bm-h').textContent = b.name;
    $('#biz-menu').dataset.id = id;
    $('#biz-menu').showModal();
  }
  // mantener presionado (o el botón ⋯) abre editar / borrar
  let pressT = null, pressed = false;
  $('#biz-cards').addEventListener('pointerdown', (e) => { const c = e.target.closest('[data-b]'); if (!c || e.target.closest('[data-bmenu]')) return; pressed = false; pressT = setTimeout(() => { pressed = true; if (navigator.vibrate) navigator.vibrate(30); bizMenu(c.dataset.b); }, 500); });
  ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach((ev) => $('#biz-cards').addEventListener(ev, (e) => { if (ev === 'pointermove' && Math.abs(e.movementY) < 4) return; clearTimeout(pressT); }));
  $('#biz-cards').addEventListener('contextmenu', (e) => { if (e.target.closest('[data-b]')) e.preventDefault(); });
  $('#biz-cards').addEventListener('click', (e) => {
    const mb = e.target.closest('[data-bmenu]'); if (mb) { bizMenu(mb.dataset.bmenu); return; }
    const c = e.target.closest('[data-b]'); if (!c || pressed) { pressed = false; return; }
    openBizId = c.dataset.b; bper = 0; renderBiz(); window.scrollTo(0, 0);
  });
  $('#biz-back').addEventListener('click', () => { openBizId = null; renderBiz(); });
  $('#bm-edit').addEventListener('click', () => { openBizId = $('#biz-menu').dataset.id; $('#biz-menu').close(); renderBiz(); openWizard(false); });
  $('#bm-del').addEventListener('click', () => {
    const id = $('#biz-menu').dataset.id, b = bizById(id); if (!b) return;
    const n = state.bizTx.filter((t) => t.bizId === id).length;
    if (!confirm(`¿Borrar "${b.name}"${n ? ` y sus ${n} movimientos` : ''}? Los retiros que ya pasaste a tus finanzas personales se mantienen.`)) return;
    const snap = snapshot();
    state.bizTx.filter((t) => t.bizId === id).forEach((t) => markDeleted(t.id));
    state.bizTx = state.bizTx.filter((t) => t.bizId !== id);
    state.bizs = state.bizs.filter((x) => x.id !== id); markDeleted(id);
    if (openBizId === id) openBizId = null;
    save(); $('#biz-menu').close(); renderAll(); toast('Negocio borrado', snap);
  });
  function renderBiz() {
    const b = B();
    $('#biz-view').classList.toggle('hidden', !b);
    if (tab === 'biz') $('#fab').classList.toggle('hidden', !b);
    if (!b) { renderBizList(); return; }
    $('#biz-empty').classList.add('hidden'); $('#biz-home').classList.add('hidden');
    $('#biz-name').textContent = b.name;
    $('#biz-type').textContent = `${bizType(b.type).name} · ${b.mode === 'junto' ? 'finanzas junto a las tuyas' : 'finanzas separadas'}`;
    const m = bizMonth(bper);
    $('#bper-title').textContent = m.startD.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
    $('#bper-next').disabled = bper >= 0;
    const tx = liveBiz().filter((t) => t.date >= m.start && t.date <= m.end);
    const sales = tx.filter((t) => t.type === 'venta'), costs = tx.filter((t) => t.type === 'costo');
    const V = sales.reduce((s, t) => s + t.amount, 0), C = costs.reduce((s, t) => s + t.amount, 0), G = V - C;
    let h = `<div class="lbl">Ganancia del mes</div><div class="big ${G < 0 ? 'neg' : ''}">${money(G)}</div><div class="sub">Ventas ${money(V)} · Costos ${money(C)}</div>`;
    if (b.goal) { const p = Math.min(100, V / b.goal * 100); h += `<div class="bar ${p >= 100 ? '' : ''}"><i style="width:${p}%"></i></div><div class="hero-row"><span>Meta de ventas ${money(b.goal)}</span><span>${Math.round(V / b.goal * 100)} %</span></div>`; }
    $('#biz-hero').innerHTML = h;
    $('#biz-quick').innerHTML = b.items.map((i) => `<button type="button" data-q="${i.id}">${esc(i.name)}${i.price ? ` <small>${money(i.price)}</small>` : ''}</button>`).join('') || '<span class="small muted">Agrega productos en "Editar" para vender con un toque.</span>';
    $('#biz-withdraw').classList.toggle('hidden', b.mode === 'junto');
    // estadísticas
    const n = sales.length, avg = n ? V / n : 0;
    const top = {};
    sales.forEach((t) => { const k = bizItem(t.itemId) ? bizItem(t.itemId).name : t.desc || 'Otros'; top[k] = (top[k] || 0) + t.amount; });
    const topRows = Object.entries(top).sort((a, c) => c[1] - a[1]).slice(0, 4);
    const byMethod = {};
    sales.forEach((t) => { byMethod[t.method || 'Efectivo'] = (byMethod[t.method || 'Efectivo'] || 0) + t.amount; });
    const caja = bizBalance();
    $('#biz-stats').innerHTML = `<div class="stat-grid"><div><span>Ventas</span><b>${n}</b></div><div><span>Ticket promedio</span><b>${money(avg)}</b></div>${b.mode === 'separado' ? `<div><span>Disponible del negocio</span><b class="${caja < 0 ? 'neg' : ''}">${money(caja)}</b></div>` : ''}</div>
      ${topRows.length ? `<h3 style="margin:14px 0 4px">Lo más vendido</h3>${topRows.map(([k, v]) => `<div class="cat-row"><span class="dot" style="background:var(--ok)"></span><div class="nm">${esc(k)}<div class="bar"><i style="width:${v / topRows[0][1] * 100}%"></i></div></div><div class="amt">${money(v)}</div></div>`).join('')}` : ''}
      ${Object.keys(byMethod).length ? `<p class="small muted" style="margin:10px 2px 0">${Object.entries(byMethod).map(([k, v]) => `${k} ${money(v)}`).join(' · ')}</p>` : ''}`;
    // lista
    const list = tx.slice().sort((a, c) => c.date.localeCompare(a.date) || (c.created || 0) - (a.created || 0));
    if (!list.length) { $('#biz-list').innerHTML = '<div class="card"><div class="empty">Sin movimientos este mes. Toca un producto o el + para registrar una venta.</div></div>'; return; }
    const byDay = {};
    list.forEach((t) => (byDay[t.date] = byDay[t.date] || []).push(t));
    $('#biz-list').innerHTML = Object.entries(byDay).map(([d, ts]) => {
      const day = ts.reduce((s, t) => s + (t.type === 'venta' ? t.amount : t.type === 'costo' ? -t.amount : 0), 0);
      return `<div class="day-h"><span>${fmtDay(d)}</span><span>${day ? (day > 0 ? '+' : '') + money(day) : ''}</span></div><div class="card list" style="margin-top:4px">${ts.map(bizRow).join('')}</div>`;
    }).join('');
  }
  function bizRow(t) {
    if (t.type === 'venta') return `<div class="tx" data-id="bt:${t.id}"><div class="ic" style="background:var(--ok);color:var(--on-active)">+</div><div class="t"><b>${esc(bizSaleName(t))}</b><span>Venta · ${esc(t.method || 'Efectivo')}${t.note ? ' · ' + esc(t.note) : ''}</span></div><div class="a in">+${money(t.amount)}</div></div>`;
    if (t.type === 'costo') return `<div class="tx" data-id="bt:${t.id}"><div class="ic" style="background:${BIZ_CAT.color}">−</div><div class="t"><b>${esc(t.cat || 'Costo')}</b><span>Costo${t.note ? ' · ' + esc(t.note) : ''}</span></div><div class="a">−${money(t.amount)}</div></div>`;
    return `<div class="tx" data-id="bt:${t.id}"><div class="ic" style="background:var(--surface-3);color:var(--text)">↗</div><div class="t"><b>Retiro para ti</b><span>Pasó a tus finanzas personales</span></div><div class="a">${money(t.amount)}</div></div>`;
  }
  // venta rápida con un toque
  $('#biz-quick').addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    const it = bizItem(b.dataset.q); if (!it) return;
    if (!it.price) { openSale(null, it.id); return; }
    const snap = snapshot();
    state.bizTx.push({ id: uid(), bizId: B().id, type: 'venta', itemId: it.id, desc: it.name, qty: 1, price: it.price, amount: it.price, method: B().lastMethod || 'Efectivo', date: dayKey(), note: '', created: Date.now(), u: Date.now() });
    save(); renderBiz(); renderHome();
    b.classList.add('pulse'); setTimeout(() => b.classList.remove('pulse'), 400);
    toast(`Venta: ${it.name} ${money(it.price)}`, snap);
  });
  // hoja de venta
  let saleEditing = null, saleItem = null, saleMethod = 'Efectivo';
  function renderSaleSheet() {
    const items = B().items;
    $('#sale-items').innerHTML = items.map((i) => `<button type="button" data-i="${i.id}" class="${i.id === saleItem ? 'on' : ''}">${esc(i.name)}</button>`).join('') + `<button type="button" data-i="" class="${!saleItem ? 'on' : ''}">Otro</button>`;
    $('#sale-other-wrap').classList.toggle('hidden', !!saleItem);
    $('#sale-method').innerHTML = METHODS.map((m) => `<button type="button" data-m="${m}" class="${m === saleMethod ? 'on' : ''}">${m}</button>`).join('');
    const tot = pesos($('#sale-price').value) * Math.max(1, pesos($('#sale-qty').value) || 1);
    $('#sale-total').textContent = tot ? `Total ${money(tot)}` : '';
  }
  function openSale(t, itemId) {
    saleEditing = t || null;
    saleItem = t ? t.itemId || null : itemId || (B().items[0] || {}).id || null;
    saleMethod = t ? t.method : B().lastMethod || 'Efectivo';
    const it = bizItem(saleItem);
    $('#sale-h').textContent = t ? 'Editar venta' : 'Nueva venta';
    $('#sale-desc').value = t ? t.desc || '' : '';
    $('#sale-qty').value = t ? t.qty : 1;
    $('#sale-price').value = t ? t.price.toLocaleString('es-CL') : it && it.price ? it.price.toLocaleString('es-CL') : '';
    $('#sale-date').value = t ? t.date : dayKey();
    $('#sale-note').value = t ? t.note || '' : '';
    $('#sale-del').classList.toggle('hidden', !t);
    renderSaleSheet();
    $('#sale-sheet').showModal();
  }
  $('#sale-items').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    saleItem = b.dataset.i || null;
    const it = bizItem(saleItem);
    if (it && it.price) $('#sale-price').value = it.price.toLocaleString('es-CL');
    renderSaleSheet();
  });
  $('#sale-method').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { saleMethod = b.dataset.m; renderSaleSheet(); } });
  moneyInput($('#sale-price')); moneyInput($('#sale-qty'));
  $('#sale-price').addEventListener('input', renderSaleSheet); $('#sale-qty').addEventListener('input', renderSaleSheet);
  $('#biz-add-sale').addEventListener('click', () => openSale());
  $('#sale-form').addEventListener('submit', (e) => {
    if (e.submitter && e.submitter.value !== 'save') return;
    const price = pesos($('#sale-price').value), qty = Math.max(1, pesos($('#sale-qty').value) || 1);
    if (!price) { e.preventDefault(); $('#sale-price').focus(); return; }
    const it = bizItem(saleItem);
    const desc = it ? it.name : $('#sale-desc').value.trim() || 'Venta';
    const snap = snapshot();
    const data = { type: 'venta', itemId: saleItem, desc, qty, price, amount: price * qty, method: saleMethod, date: $('#sale-date').value || dayKey(), note: $('#sale-note').value.trim() };
    if (saleEditing) touch(Object.assign(saleEditing, data)); else state.bizTx.push({ id: uid(), bizId: B().id, created: Date.now(), u: Date.now(), ...data });
    B().lastMethod = saleMethod;
    save(); renderBiz(); renderHome(); renderList();
    toast(saleEditing ? 'Venta actualizada' : `Venta de ${money(price * qty)} registrada`, snap);
  });
  $('#sale-del').addEventListener('click', () => deleteBizTx(saleEditing, '#sale-sheet'));
  function deleteBizTx(t, sheet) {
    if (!t) return;
    const snap = snapshot();
    state.bizTx = state.bizTx.filter((x) => x !== t); markDeleted(t.id);
    if (t.type === 'retiro') { const p = state.tx.find((x) => x.bizRef === t.id); if (p) { state.tx = state.tx.filter((x) => x !== p); markDeleted(p.id); } }
    save(); $(sheet).close(); renderAll(); toast('Borrado', snap);
  }
  // hoja de costo
  let costEditing = null, costCat = null;
  function renderCostCats() { $('#cost-cats').innerHTML = B().costCats.map((c) => `<button type="button" data-c="${esc(c)}" class="${c === costCat ? 'on' : ''}">${esc(c)}</button>`).join(''); }
  function openCost(t) {
    costEditing = t || null; costCat = t ? t.cat : B().costCats[0];
    $('#cost-h').textContent = t ? 'Editar costo' : 'Nuevo costo';
    $('#cost-amount').value = t ? t.amount.toLocaleString('es-CL') : '';
    $('#cost-date').value = t ? t.date : dayKey();
    $('#cost-note').value = t ? t.note || '' : '';
    $('#cost-del').classList.toggle('hidden', !t);
    renderCostCats();
    $('#cost-sheet').showModal();
    if (!t) setTimeout(() => $('#cost-amount').focus(), 60);
  }
  $('#cost-cats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { costCat = b.dataset.c; renderCostCats(); } });
  moneyInput($('#cost-amount'));
  $('#biz-add-cost').addEventListener('click', () => openCost());
  $('#cost-form').addEventListener('submit', (e) => {
    if (e.submitter && e.submitter.value !== 'save') return;
    const amount = pesos($('#cost-amount').value);
    if (!amount) { e.preventDefault(); $('#cost-amount').focus(); return; }
    const snap = snapshot();
    const data = { type: 'costo', amount, cat: costCat, date: $('#cost-date').value || dayKey(), note: $('#cost-note').value.trim() };
    if (costEditing) touch(Object.assign(costEditing, data)); else state.bizTx.push({ id: uid(), bizId: B().id, created: Date.now(), u: Date.now(), ...data });
    save(); renderBiz(); renderHome(); renderList();
    toast(costEditing ? 'Costo actualizado' : `Costo de ${money(amount)} registrado`, snap);
  });
  $('#cost-del').addEventListener('click', () => deleteBizTx(costEditing, '#cost-sheet'));
  // retiro: del negocio a lo personal
  let wdEditing = null;
  function openWithdraw(t) {
    wdEditing = t || null;
    $('#wd-amount').value = t ? t.amount.toLocaleString('es-CL') : '';
    $('#wd-date').value = t ? t.date : dayKey();
    $('#wd-info').textContent = `Disponible del negocio: ${money(bizBalance() + (t ? t.amount : 0))}`;
    $('#wd-del').classList.toggle('hidden', !t);
    $('#wd-sheet').showModal();
    if (!t) setTimeout(() => $('#wd-amount').focus(), 60);
  }
  moneyInput($('#wd-amount'));
  $('#biz-withdraw').addEventListener('click', () => openWithdraw());
  $('#wd-form').addEventListener('submit', (e) => {
    if (e.submitter && e.submitter.value !== 'save') return;
    const amount = pesos($('#wd-amount').value);
    if (!amount) { e.preventDefault(); $('#wd-amount').focus(); return; }
    const snap = snapshot(), date = $('#wd-date').value || dayKey();
    if (wdEditing) {
      touch(Object.assign(wdEditing, { amount, date }));
      const p = state.tx.find((x) => x.bizRef === wdEditing.id);
      if (p) touch(Object.assign(p, { amount, date }));
    } else {
      const id = uid();
      state.bizTx.push({ id, bizId: B().id, type: 'retiro', amount, date, created: Date.now(), u: Date.now() });
      const p = addTx({ amount, type: 'ingreso', merchant: `Retiro de ${B().name}`, cat: 'inc', date }, 'negocio');
      p.bizRef = id;
    }
    save(); renderAll();
    toast(`Retiraste ${money(amount)}: ya está en tus ingresos`, snap);
  });
  $('#wd-del').addEventListener('click', () => deleteBizTx(wdEditing, '#wd-sheet'));
  function openBizTx(id) {
    const t = state.bizTx.find((x) => x.id === id); if (!t) return;
    if (t.bizId && t.bizId !== openBizId) { openBizId = t.bizId; renderBiz(); }
    if (t.type === 'venta') openSale(t); else if (t.type === 'costo') openCost(t); else openWithdraw(t);
  }
  $('#fab').addEventListener('click', (e) => {
    if (tab === 'biz' && B()) { e.stopImmediatePropagation(); openSale(); }
    else if (tab === 'shared' && openGroupId) { e.stopImmediatePropagation(); openGroupExpense(openGroupId); }
  }, true);

  // =====================================================================
  // ---------- Dividir boleta: escanear, asignar ítems y cobrar por WhatsApp ----------
  // =====================================================================
  const DRAFT_KEY = 'delta-bill-draft';
  const ME = 'yo';
  let bill = null;
  const newBill = () => ({ id: uid(), place: '', date: dayKey(), people: [{ id: ME, name: 'Yo' }], items: [], tip: { mode: 'pct', pct: 10, amount: 0 }, printedTotal: 0, mode: 'total' });
  // cada grupo guarda su propio borrador de boleta
  const draftKey = (gid) => (gid ? `${DRAFT_KEY}:${gid}` : DRAFT_KEY);
  function loadDraft(gid) { try { const d = JSON.parse(localStorage.getItem(draftKey(gid)) || 'null'); if (d && d.items) return d; } catch (e) {} return null; }
  const saveDraft = () => { try { localStorage.setItem(draftKey(bill && bill.group), JSON.stringify(bill)); } catch (e) {} };
  const dropDraft = () => { try { localStorage.removeItem(draftKey(bill && bill.group)); } catch (e) {} };
  // boleta dentro de un grupo: parten todos los del grupo marcados
  function newGroupBill(g) {
    const b = newBill();
    const others = g.members.filter((m) => m.id !== g.me);
    b.group = g.id; b.payer = ME;
    b.gm = others.map((m) => ({ id: m.id, name: m.name }));
    b.people = [{ id: ME, name: 'Yo' }].concat(b.gm.map((m) => ({ id: m.id, name: m.name, mid: m.id })));
    return b;
  }
  // si cambió la gente del grupo desde el borrador, se pone al día
  function syncGroupBill(b, g) {
    const others = g.members.filter((m) => m.id !== g.me);
    const known = new Set((b.gm || []).map((m) => m.id));
    b.gm = others.map((m) => ({ id: m.id, name: m.name }));
    others.forEach((m) => { if (!known.has(m.id)) b.people.push({ id: m.id, name: m.name, mid: m.id }); });
    const ids = new Set(others.map((m) => m.id));
    b.people = b.people.filter((p) => p.id === ME || p.extra || ids.has(p.id));
    b.people.forEach((p) => { const m = p.mid && others.find((x) => x.id === p.mid); if (m) p.name = m.name; });
    if (!b.people.some((p) => p.id === b.payer)) b.payer = ME;
    return b;
  }

  // reparto: cada ítem se divide en partes iguales entre quienes lo consumieron; lo no asignado queda para ti
  function billCalc(b) {
    const sub = b.items.reduce((s, it) => s + (it.price || 0), 0);
    const tip = b.tip.mode === 'pct' ? Math.round((sub * (b.tip.pct || 0)) / 100) : Math.round(b.tip.amount || 0);
    const per = {};
    b.people.forEach((p) => { per[p.id] = { sub: 0, items: [] }; });
    b.items.forEach((it) => {
      const who = (it.who || []).filter((id) => per[id]);
      const ids = who.length ? who : [ME];
      const part = (it.price || 0) / ids.length;
      ids.forEach((id) => { per[id].sub += part; per[id].items.push({ name: it.name || 'Ítem', amount: part, shared: ids.length }); });
    });
    const rows = b.people.map((p) => {
      const s = per[p.id].sub, t = sub ? (tip * s) / sub : 0;
      return { id: p.id, name: p.name, sub: Math.round(s), tip: Math.round(t), total: Math.round(s + t), items: per[p.id].items };
    });
    const unassigned = b.items.filter((it) => !(it.who || []).length).reduce((s, it) => s + (it.price || 0), 0);
    return { sub, tip, total: sub + tip, rows, unassigned };
  }

  const accts = () => (state.payAccts || []).filter((a) => !a.deleted);
  const acctById = (id) => accts().find((a) => a.id === id) || accts()[0] || null;
  const acctLines = (p) => [p.name, p.rut && `RUT ${p.rut}`, [p.bank, p.type].filter(Boolean).join(' · '), p.num && `N° ${p.num}`, p.mail].filter(Boolean);
  const acctLabel = (p) => (([p.bank, p.type].filter(Boolean).join(' · ')) || p.name || 'Cuenta') + (p.num ? ' ••' + String(p.num).slice(-4) : '');
  function payInfoText(id) {
    const p = acctById(id); if (!p) return '';
    const l = acctLines(p);
    return l.length ? `\n\nDatos para transferir:\n${l.join('\n')}` : '';
  }
  function chargeMsg(b, r) {
    const tipLbl = b.tip.mode === 'pct' ? `Propina (${b.tip.pct}%)` : 'Propina';
    const lines = r.items.map((i) => `• ${i.name}${i.shared > 1 ? ` (compartido entre ${i.shared})` : ''}: ${money(i.amount)}`);
    const place = b.place ? ` de ${b.place}` : '';
    return `Hola ${r.name}! 🧾 Tu parte de la cuenta${place} (${fmtShort(b.date)}):\n${lines.join('\n')}\nSubtotal: ${money(r.sub)}${r.tip ? `\n${tipLbl}: ${money(r.tip)}` : ''}\n*Total: ${money(r.total)}*${payInfoText(b.acct)}\n\n¡Gracias!`;
  }
  // un solo mensaje con lo de todos, para mandarlo al grupo de amigos
  function groupChargeMsg(b, c) {
    const place = b.place ? ` de ${b.place}` : '';
    const others = c.rows.filter((r) => r.id !== ME && r.total);
    const tipLbl = b.tip.mode === 'pct' ? `propina ${b.tip.pct}%` : 'propina';
    const blocks = others.map((r) => `*${r.name}: ${money(r.total)}*\n${r.items.map((i) => `• ${i.name}${i.shared > 1 ? ` (entre ${i.shared})` : ''}: ${money(i.amount)}`).join('\n')}${r.tip ? `\n• ${tipLbl}: ${money(r.tip)}` : ''}`);
    return `🧾 Cuenta${place} (${fmtShort(b.date)})\nTotal: ${money(c.total)}${c.tip ? ` (con ${tipLbl})` : ''}\n\n${blocks.join('\n\n')}${payInfoText(b.acct)}\n\n¡Gracias!`;
  }
  const fmtShort = (k) => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }); };
  const waLink = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

  function openBill(gid) {
    const g = typeof gid === 'string' ? groupById(gid) : null;
    if (g && !g.me) { toast('Únete al grupo para dividir boletas en él'); return; }
    const d = loadDraft(g && g.id);
    bill = g ? syncGroupBill(d && d.group === g.id ? d : newGroupBill(g), g) : d || newBill();
    renderBill();
    $('#bill-sheet').showModal();
  }
  $('#fab-bill').addEventListener('click', () => openBill(tab === 'shared' && openGroupId ? openGroupId : null));

  function renderBill() {
    const b = bill, c = billCalc(b);
    const chipsFor = (it) => b.people.map((p) => `<button type="button" class="${(it.who || []).includes(p.id) ? 'on' : ''}" data-who="${p.id}">${esc(p.name)}</button>`).join('');
    const G = b.group ? groupById(b.group) : null;
    const present = new Set(b.people.map((p) => p.id));
    const peopleHtml = G
      ? `<div class="field"><span>¿Quiénes estaban? <small class="muted">Toca para quitar o volver a sumar</small></span>
        <div class="chips bill-people grp" id="bl-people"><button type="button" class="on me" data-pid="${ME}">Yo</button>${b.gm.map((m) => `<button type="button" data-gm="${m.id}" class="${present.has(m.id) ? 'on' : ''}">${esc(m.name)}</button>`).join('')}${b.people.filter((p) => p.extra).map((p) => `<button type="button" class="on extra" data-pid="${p.id}">${esc(p.name)} <i aria-label="Quitar">×</i></button>`).join('')}</div>
        <div class="bill-add"><input id="bl-pname" placeholder="Alguien más en la mesa" autocomplete="off" enterkeyhint="done"><button type="button" class="btn" id="bl-padd">Agregar</button></div>
        ${b.people.some((p) => p.extra) ? `<p class="small muted" style="margin:6px 4px 0">Quienes agregues aquí se suman a "${esc(G.name)}" como personas aún no invitadas.</p>` : ''}
      </div>
      <div class="field"><span>Pagó</span><div class="chips" id="bl-payer">${b.people.map((p) => `<button type="button" data-pay="${p.id}" class="${p.id === b.payer ? 'on' : ''}">${esc(p.id === ME ? 'Yo' : p.name)}</button>`).join('')}</div></div>`
      : `<div class="field"><span>¿Quiénes estaban?</span>
        <div class="chips bill-people" id="bl-people">${b.people.map((p) => `<button type="button" data-pid="${p.id}">${esc(p.name)}${p.id === ME ? '' : ' <i aria-label="Quitar">×</i>'}</button>`).join('')}</div>
        <div class="bill-add"><input id="bl-pname" placeholder="Agregar persona" autocomplete="off" enterkeyhint="done"><button type="button" class="btn" id="bl-padd">Agregar</button></div>
      </div>`;
    $('#bill-body').innerHTML = `<div class="grab"></div>
      <div class="sheet-head"><h2>${G ? `Boleta · ${esc(G.name)}` : 'Dividir boleta'}</h2><button class="x" type="button" id="bl-x" aria-label="Cerrar">×</button></div>
      <div class="two">
        <label class="field"><span>Lugar</span><input id="bl-place" value="${esc(b.place)}" placeholder="Ej. Pizzería Tiramisú" autocomplete="off"></label>
        <label class="field"><span>Fecha</span><input type="date" id="bl-date" value="${b.date}"></label>
      </div>
      <button type="button" class="bill-scan" id="bl-scan"><svg viewBox="0 0 24 24"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/></svg><span><b>Escanear boleta</b><small id="bl-scan-st">Saca una foto y se llenan los ítems. Después puedes corregirlos.</small></span></button>

      ${peopleHtml}

      <div class="sec"><h3>Ítems de la boleta</h3>${b.items.length ? `<span class="small muted">${b.items.length}</span>` : ''}</div>
      <div class="bill-items" id="bl-items">${b.items.map((it) => `<div class="bill-item" data-iid="${it.id}">
          <div class="bill-row"><input class="bi-name" value="${esc(it.name)}" placeholder="Ítem" autocomplete="off"><input class="bi-price" inputmode="numeric" value="${it.price ? it.price.toLocaleString('es-CL') : ''}" placeholder="$0"><button type="button" class="bi-del" aria-label="Quitar ítem">×</button></div>
          ${b.people.length > 1 ? `<div class="chips bill-who">${chipsFor(it)}${b.people.length > 2 ? `<button type="button" class="all" data-all="1">Todos</button>` : ''}</div>` : ''}
        </div>`).join('') || '<p class="small muted" style="margin:6px 4px">Escanea la boleta o agrega los ítems abajo.</p>'}</div>
      <div class="bill-row bill-new"><input id="bl-iname" placeholder="Nuevo ítem" autocomplete="off" enterkeyhint="next"><input id="bl-iprice" inputmode="numeric" placeholder="$0" enterkeyhint="done"><button type="button" class="bi-add" id="bl-iadd" aria-label="Agregar ítem">+</button></div>

      <div class="field"><span>Propina</span>
        <div class="seg" id="bl-tip">${[['0', 'Sin'], ['10', '10 %'], ['15', '15 %'], ['m', 'Monto']].map(([v, l]) => `<button type="button" data-t="${v}" class="${(v === 'm' ? b.tip.mode === 'amount' : b.tip.mode === 'pct' && String(b.tip.pct) === v) ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${b.tip.mode === 'amount' ? `<input id="bl-tipamt" inputmode="numeric" class="bill-tipamt" value="${b.tip.amount ? b.tip.amount.toLocaleString('es-CL') : ''}" placeholder="$0">` : ''}
      </div>

      <div id="bl-sum"></div>

      ${G ? '' : `<div class="field"><span>En tus movimientos registrar</span>
        <div class="seg" id="bl-mode"><button type="button" data-m="total" class="${b.mode === 'total' ? 'on' : ''}">Todo lo que pagué</button><button type="button" data-m="mine" class="${b.mode === 'mine' ? 'on' : ''}">Solo mi parte</button></div>
        <p class="small muted" style="margin:6px 4px 0" id="bl-mode-h"></p>
      </div>`}
      <div class="sheet-actions"><button type="button" class="btn" id="bl-reset">Empezar de nuevo</button><button type="button" class="btn primary" id="bl-save">${G ? 'Guardar en el grupo' : 'Guardar'}</button></div>`;
    renderBillSum();
    bindBill();
  }

  function renderBillSum() {
    const b = bill, c = billCalc(b), box = $('#bl-sum'); if (!box) return;
    const diff = b.printedTotal && Math.abs(b.printedTotal - c.total) > 1 && Math.abs(b.printedTotal - c.sub) > 1;
    const others = c.rows.filter((r) => r.id !== ME && r.total);
    const as = accts();
    if (b.acct && !as.some((a) => a.id === b.acct)) b.acct = null;
    const acctBox = as.length > 1
      ? `<div class="field"><span>¿A qué cuenta te transfieren?</span><div class="chips" id="bl-acct">${as.map((a) => `<button type="button" data-acct="${a.id}" class="${(b.acct || as[0].id) === a.id ? 'on' : ''}">${esc(acctLabel(a))}</button>`).join('')}</div></div>`
      : as.length ? `<p class="small muted send-acct">Los mensajes incluyen tu cuenta ${esc(acctLabel(as[0]))}. <button type="button" class="link" id="bl-pi">Agregar otra</button></p>`
        : `<button type="button" class="link" id="bl-pi">Agrega tus datos de transferencia para incluirlos en el mensaje</button>`;
    box.innerHTML = `<div class="card bill-sum">
      <div class="bill-tot"><span>Subtotal</span><b>${money(c.sub)}</b></div>
      <div class="bill-tot"><span>Propina</span><b>${money(c.tip)}</b></div>
      <div class="bill-tot big"><span>Total</span><b>${money(c.total)}</b></div>
      ${diff ? `<p class="small warn">La boleta dice ${money(b.printedTotal)}. Revisa si falta o sobra algún ítem.</p>` : ''}
      ${c.unassigned && b.people.length > 1 ? `<p class="small muted">${money(c.unassigned)} sin asignar: queda como tuyo.</p>` : ''}
      <h4 class="bill-sub-h">Lo de cada uno</h4>
      ${c.rows.map((r) => `<div class="bill-person">
        <div><b>${esc(r.name)}</b><span class="small muted">${r.items.length} ${r.items.length === 1 ? 'ítem' : 'ítems'}${r.tip ? ` · propina ${money(r.tip)}` : ''}</span></div>
        <b class="num">${money(r.total)}</b>
      </div>`).join('')}
      ${b.group ? `<p class="small muted">Se guarda como un gasto de ${money(c.total)} en el grupo, con la parte de cada uno. Las cuentas del grupo se ajustan solas.</p>` : ''}
    </div>
    ${!b.group && others.length ? `<section class="send-block">
      <div class="send-h"><span class="send-ic"><svg viewBox="0 0 24 24"><path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/></svg></span><div><h3>Enviar cobros</h3><p>Manda a cada uno lo suyo o el resumen completo al grupo</p></div></div>
      ${acctBox}
      <div class="send-group">
        <div><b>Resumen para el grupo de amigos</b><span class="small muted">Lo de todos en un solo mensaje</span></div>
        <div class="send-btns"><a class="btn wa" href="${waLink(groupChargeMsg(b, c))}" target="_blank" rel="noopener">WhatsApp</a><button type="button" class="btn" id="bl-copy-all">Copiar</button></div>
      </div>
      <p class="send-sub">O a cada persona</p>
      ${others.map((r) => `<div class="send-row"><div><b>${esc(r.name)}</b><span class="num">${money(r.total)}</span></div><div class="send-btns"><a class="btn wa" href="${waLink(chargeMsg(b, r))}" target="_blank" rel="noopener" data-wa="${r.id}">WhatsApp</a><button type="button" class="btn" data-copy="${r.id}">Copiar</button></div></div>`).join('')}
    </section>` : ''}`;
    const mine = (c.rows.find((r) => r.id === ME) || {}).total || 0;
    if (b.group) return;
    const h = $('#bl-mode-h');
    if (h) h.textContent = b.mode === 'total' ? `Gasto de ${money(c.total)}. Cuando alguien te pague, lo marcas y entra como devolución.` : `Gasto de ${money(mine)}, tu parte. Lo que te deben queda como cobro pendiente.`;
    $$('[data-copy]', box).forEach((x) => x.addEventListener('click', async () => {
      const r = c.rows.find((y) => y.id === x.dataset.copy);
      try { await navigator.clipboard.writeText(chargeMsg(b, r)); toast(`Mensaje para ${r.name} copiado`); } catch (e) { toast('No se pudo copiar'); }
    }));
    const ca = $('#bl-copy-all', box); if (ca) ca.addEventListener('click', async () => { try { await navigator.clipboard.writeText(groupChargeMsg(b, c)); toast('Resumen copiado'); } catch (e) { toast('No se pudo copiar'); } });
    const ac = $('#bl-acct', box); if (ac) ac.addEventListener('click', (e) => { const x = e.target.closest('[data-acct]'); if (!x) return; b.acct = x.dataset.acct; saveDraft(); renderBillSum(); });
    const pi = $('#bl-pi', box); if (pi) pi.addEventListener('click', () => openPayInfo(null));
  }

  function bindBill() {
    const body = $('#bill-body'), b = bill;
    const soft = () => { saveDraft(); renderBillSum(); };
    $('#bl-x').addEventListener('click', () => $('#bill-sheet').close());
    $('#bl-place').addEventListener('input', (e) => { b.place = e.target.value; saveDraft(); });
    $('#bl-date').addEventListener('change', (e) => { b.date = e.target.value || dayKey(); soft(); });
    // personas
    const addPerson = () => {
      const n = $('#bl-pname').value.trim(); if (!n) { $('#bl-pname').focus(); return; }
      b.people.push(b.group ? { id: uid(), name: n.slice(0, 30), extra: true } : { id: uid(), name: n.slice(0, 30) }); saveDraft(); renderBill(); setTimeout(() => $('#bl-pname').focus(), 30);
    };
    $('#bl-padd').addEventListener('click', addPerson);
    $('#bl-pname').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addPerson(); } });
    const dropPerson = (id) => { b.people = b.people.filter((y) => y.id !== id); b.items.forEach((it) => { it.who = (it.who || []).filter((w) => w !== id); }); if (b.payer === id) b.payer = ME; };
    $('#bl-people').addEventListener('click', (e) => {
      const gm = e.target.closest('[data-gm]');
      if (gm) { // integrante del grupo: se marca o desmarca, no se borra
        const id = gm.dataset.gm, m = b.gm.find((y) => y.id === id);
        if (b.people.some((p) => p.id === id)) dropPerson(id); else b.people.push({ id, name: m.name, mid: id });
        saveDraft(); renderBill(); return;
      }
      const x = e.target.closest('[data-pid]'); if (!x || x.dataset.pid === ME) return;
      if (b.group) { dropPerson(x.dataset.pid); saveDraft(); renderBill(); return; }
      const p = b.people.find((y) => y.id === x.dataset.pid);
      if (!confirm(`¿Quitar a ${p.name}? Sus ítems quedan sin asignar.`)) return;
      b.people = b.people.filter((y) => y !== p); b.items.forEach((it) => { it.who = (it.who || []).filter((id) => id !== p.id); }); saveDraft(); renderBill();
    });
    // ítems
    $$('.bill-item', body).forEach((row) => {
      const it = b.items.find((y) => y.id === row.dataset.iid);
      $('.bi-name', row).addEventListener('input', (e) => { it.name = e.target.value; soft(); });
      moneyInput($('.bi-price', row));
      $('.bi-price', row).addEventListener('input', (e) => { it.price = pesos(e.target.value); soft(); });
      $('.bi-del', row).addEventListener('click', () => { b.items = b.items.filter((y) => y !== it); saveDraft(); renderBill(); });
      const w = $('.bill-who', row);
      if (w) w.addEventListener('click', (e) => {
        const x = e.target.closest('button'); if (!x) return;
        if (x.dataset.all) it.who = (it.who || []).length === b.people.length ? [] : b.people.map((p) => p.id);
        else { const s = new Set(it.who || []); s.has(x.dataset.who) ? s.delete(x.dataset.who) : s.add(x.dataset.who); it.who = [...s]; }
        $$('[data-who]', w).forEach((y) => y.classList.toggle('on', it.who.includes(y.dataset.who)));
        soft();
      });
    });
    moneyInput($('#bl-iprice'));
    const addItem = () => {
      const name = $('#bl-iname').value.trim(), price = pesos($('#bl-iprice').value);
      if (!price) { $('#bl-iprice').focus(); return; }
      b.items.push({ id: uid(), name: name || 'Ítem', price, who: [] }); saveDraft(); renderBill(); setTimeout(() => $('#bl-iname').focus(), 30);
    };
    $('#bl-iadd').addEventListener('click', addItem);
    $('#bl-iname').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#bl-iprice').focus(); } });
    $('#bl-iprice').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } });
    // propina
    $('#bl-tip').addEventListener('click', (e) => {
      const x = e.target.closest('[data-t]'); if (!x) return;
      if (x.dataset.t === 'm') b.tip.mode = 'amount'; else { b.tip.mode = 'pct'; b.tip.pct = +x.dataset.t; }
      saveDraft(); renderBill();
    });
    const ta = $('#bl-tipamt'); if (ta) { moneyInput(ta); ta.addEventListener('input', () => { b.tip.amount = pesos(ta.value); soft(); }); }
    const pay = $('#bl-payer'); if (pay) pay.addEventListener('click', (e) => { const x = e.target.closest('[data-pay]'); if (!x) return; b.payer = x.dataset.pay; $$('#bl-payer button').forEach((y) => y.classList.toggle('on', y === x)); saveDraft(); });
    if ($('#bl-mode')) $('#bl-mode').addEventListener('click', (e) => { const x = e.target.closest('[data-m]'); if (!x) return; b.mode = x.dataset.m; $$('#bl-mode button').forEach((y) => y.classList.toggle('on', y === x)); soft(); });
    $('#bl-scan').addEventListener('click', () => $('#bill-file').click());
    $('#bl-reset').addEventListener('click', () => { if (b.items.length && !confirm('¿Borrar esta boleta y empezar otra?')) return; dropDraft(); const g = b.group && groupById(b.group); bill = g ? newGroupBill(g) : newBill(); renderBill(); });
    $('#bl-save').addEventListener('click', saveBill);
  }

  function saveBill() {
    const b = bill, c = billCalc(b);
    if (!c.sub) { toast('Agrega al menos un ítem con precio'); return; }
    if (b.group) { saveGroupBill(); return; }
    const mine = (c.rows.find((r) => r.id === ME) || {}).total || 0;
    const place = b.place.trim() || 'Salida a comer';
    let cat = guessCat(place); if (cat === 'other' && state.cats.some((x) => x.id === 'food')) cat = 'food';
    const amount = b.mode === 'total' ? c.total : mine;
    const others = c.rows.filter((r) => r.id !== ME && r.total > 0);
    const snap = snapshot();
    let tx = null;
    if (amount > 0) {
      tx = addTx({ amount, type: 'gasto', merchant: place, cat, date: b.date, note: others.length ? `Boleta dividida entre ${others.length + 1}` + (b.mode === 'total' ? ` · total ${money(c.total)}, tu parte ${money(mine)}` : ` · total ${money(c.total)}`) : '' }, 'boleta');
    }
    if (others.length) {
      state.bills = state.bills || [];
      state.bills.push(touch({ id: b.id, date: b.date, place, mode: b.mode, total: c.total, tip: b.tip, acct: b.acct || null, txId: tx ? tx.id : null,
        charges: others.map((r) => ({ id: r.id, name: r.name, total: r.total, sub: r.sub, tipAmt: r.tip, items: r.items, paid: false })) }));
    }
    save(); dropDraft(); bill = null;
    $('#bill-sheet').close(); renderAll();
    toast(others.length ? `Guardado. Te deben ${money(others.reduce((s, r) => s + r.total, 0))}` : `Gasto de ${money(amount)} registrado`, snap);
  }

  // boleta de un grupo: un solo gasto del grupo, con la parte exacta de cada uno
  async function saveGroupBill() {
    const b = bill, c = billCalc(b), g = groupById(b.group);
    if (!g || !g.me) { toast('No encuentro el grupo. Revisa tu conexión.'); return; }
    const btn = $('#bl-save'); btn.disabled = true;
    try {
      // quienes estaban en la mesa pero no en el grupo se suman como no invitados
      const extras = b.people.filter((p) => p.extra && !p.mid);
      if (extras.length) {
        const made = await api.addMembers(g.id, extras.map((p) => p.name));
        const pool = made.slice();
        extras.forEach((p) => { const i = pool.findIndex((m) => m.name === p.name); if (i >= 0) { p.mid = pool[i].id; pool.splice(i, 1); } });
        saveDraft();
      }
      const midOf = (id) => (id === ME ? g.me : (b.people.find((p) => p.id === id) || {}).mid);
      const split = {};
      c.rows.forEach((r) => { const m = midOf(r.id); if (m && r.total > 0) split[m] = (split[m] || 0) + r.total; });
      const keys = Object.keys(split); if (!keys.length) { toast('Asigna los ítems a alguien'); return; }
      const sum = keys.reduce((s2, k) => s2 + split[k], 0), payer = midOf(b.payer) || g.me;
      if (sum !== c.total) { const k = split[payer] != null ? payer : keys.reduce((a, k2) => (split[k2] > split[a] ? k2 : a), keys[0]); split[k] += c.total - sum; }
      const place = b.place.trim() || 'Salida a comer';
      let cat = guessCat(place); if (cat === 'other' && state.cats.some((x) => x.id === 'food')) cat = 'food';
      const row = { id: uuid(), group_id: g.id, kind: 'gasto', description: place, amount: c.total, paid_by: payer, split, cat, date: b.date || dayKey(), deleted: false };
      await api.saveExpense(row);
      pushNotify(row.id, 'nuevo');
      dropDraft(); bill = null;
      $('#bill-sheet').close();
      await refreshGroups();
      toast(`Boleta de ${money(c.total)} agregada al grupo${extras.length ? ` · ${extras.length === 1 ? '1 persona nueva' : `${extras.length} personas nuevas`}` : ''}`);
    } catch (err) { toast(errText(err)); }
    finally { const x = $('#bl-save'); if (x) x.disabled = false; }
  }

  // ---------- leer la boleta desde una foto (en el mismo teléfono, sin enviar la imagen) ----------
  let ocrP = null;
  function loadOCR() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (ocrP) return ocrP;
    ocrP = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      s.onload = () => ok(window.Tesseract); s.onerror = () => { ocrP = null; fail(new Error('No se pudo cargar el lector de boletas. Revisa tu conexión.')); };
      document.head.appendChild(s);
    });
    return ocrP;
  }
  // achica, pasa a grises y sube el contraste para que el texto térmico se lea mejor
  function prepImage(file) {
    return new Promise((ok, fail) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        // ancho de trabajo ~1600 px: agranda fotos chicas y achica las enormes
        const k = Math.min(2.5, 1600 / Math.min(img.width, img.height * 0.75)), w = Math.round(img.width * k), h = Math.round(img.height * k);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(img, 0, 0, w, h);
        const d = cx.getImageData(0, 0, w, h), p = d.data, gray = new Uint8ClampedArray(w * h), hist = new Array(256).fill(0);
        for (let i = 0, j = 0; i < p.length; i += 4, j++) { const g = (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]) | 0; gray[j] = g; hist[g]++; }
        // umbral adaptativo por bloques (sombras y papel térmico desparejo)
        const bs = Math.max(16, Math.round(w / 40)), integ = new Float64Array((w + 1) * (h + 1));
        for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += gray[y * w + x]; integ[(y + 1) * (w + 1) + x + 1] = integ[y * (w + 1) + x + 1] + row; } }
        for (let y = 0; y < h; y++) {
          const y0 = Math.max(0, y - bs), y1 = Math.min(h - 1, y + bs);
          for (let x = 0; x < w; x++) {
            const x0 = Math.max(0, x - bs), x1 = Math.min(w - 1, x + bs), n = (x1 - x0 + 1) * (y1 - y0 + 1);
            const sum = integ[(y1 + 1) * (w + 1) + x1 + 1] - integ[y0 * (w + 1) + x1 + 1] - integ[(y1 + 1) * (w + 1) + x0] + integ[y0 * (w + 1) + x0];
            const v = gray[y * w + x] < (sum / n) * 0.88 ? 0 : 255, i = (y * w + x) * 4;
            p[i] = p[i + 1] = p[i + 2] = v;
          }
        }
        cx.putImageData(d, 0, 0); URL.revokeObjectURL(url); ok(cv);
      };
      img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('No se pudo abrir la foto')); };
      img.src = url;
    });
  }
  // foto liviana para la IA: JPEG de ~1600 px
  function photoForAI(file) {
    return new Promise((ok, fail) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
        ok(cv.toDataURL('image/jpeg', 0.82).split(',')[1]);
      };
      img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('No se pudo abrir la foto')); };
      img.src = url;
    });
  }
  function fromAI(d) {
    const items = [];
    (d && Array.isArray(d.items) ? d.items : []).forEach((it) => {
      const price = Math.round(Number(it.price) || 0), qty = Math.max(1, Math.round(Number(it.qty) || 1)), name = String(it.name || 'Ítem').trim().slice(0, 60);
      if (price <= 0) return;
      if (qty > 1 && qty < 20 && price % qty === 0) for (let i = 0; i < qty; i++) items.push({ name, price: price / qty });
      else items.push({ name: qty > 1 ? `${name} (x${qty})` : name, price });
    });
    return { items, total: Math.round(Number(d && d.total) || 0), tip: Math.round(Number(d && d.tip) || 0), place: d && d.place ? String(d.place).slice(0, 60) : '' };
  }
  const SKIP = /\b(sub\s*-?\s*total|total|propina|servicio|tip|iva|neto|exento|efectivo|vuelto|cambio|tarjeta|debito|d[eé]bito|credito|cr[eé]dito|redcompra|transbank|rut|boleta|factura|folio|fecha|hora|mesa|garz[oó]n|mesero|caja|cajero|cliente|descuento|dcto|giro|direcci[oó]n|tel[eé]fono|www|gracias|sii|timbre|pago|cuotas|comensales|personas)\b/i;
  function parseReceipt(text) {
    const items = []; let total = 0, tip = 0;
    const priceRe = /\$?\s*(\d{1,3}(?:[.,]\d{3})+|\d{3,7})(?:[.,]\d{1,2})?\s*$/;
    const raw = String(text).split(/\n+/).map((l) => l.replace(/[“”"'`´]/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    // si el precio quedó solo en la línea siguiente, se junta con el nombre
    const lines = [];
    raw.forEach((l) => { const onlyPrice = /^\$?\s*\d{1,3}(?:[.,]\d{3})+$|^\$?\s*\d{3,7}$/.test(l); const prev = lines[lines.length - 1]; if (onlyPrice && prev && !priceRe.test(prev) && /[A-Za-zÁÉÍÓÚÑáéíóúñ]{3}/.test(prev)) lines[lines.length - 1] = prev + ' ' + l; else lines.push(l); });
    lines.forEach((l) => {
      const m = l.match(priceRe); if (!m) return;
      const v = parseInt(m[1].replace(/[.,]/g, ''), 10); if (!v) return;
      const n = norm(l);
      if (/propina|servicio|\btip\b/.test(n)) { tip = v; return; }
      if (/\btotal\b/.test(n) && !/sub\s*-?\s*total/.test(n)) { if (v > total) total = v; return; }
      if (SKIP.test(l)) return;
      let name = l.slice(0, m.index).replace(/[|_*~=]+/g, ' ').replace(/\s\d+\s*[xX*]\s*\$?\s*\d{1,3}(?:[.,]\d{3})*\s*$/, '').trim();
      let qty = 1; const q = name.match(/^(\d{1,2})\s*(?:x|un\.?|und\.?|\*)?\s+(?=\D)/i);
      if (q) { qty = +q[1]; name = name.slice(q[0].length); }
      name = name.replace(/^[xX*]\s*\$?\s*\d{1,3}(?:[.,]\d{3})*\s*/, '');
      name = name.replace(/\s+\d{3,}(?:[.,]\d{3})*\s*$/, '').replace(/^[^A-Za-zÁÉÍÓÚÑáéíóúñ]+/, '').replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9)%½]+$/, '').trim();
      if (name.length < 2 || v < 100 || v > 2000000) return;
      name = name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
      if (qty > 1 && qty < 20) for (let i = 0; i < qty; i++) items.push({ name, price: Math.round(v / qty) });
      else items.push({ name, price: v });
    });
    return { items, total, tip };
  }
  $('#bill-file').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !bill) return;
    const st = () => $('#bl-scan-st'), set = (t) => { const x = st(); if (x) x.textContent = t; };
    const btn = $('#bl-scan'); if (btn) btn.disabled = true;
    try {
      let r = null;
      if (user && api && api.readReceipt) {
        try {
          set('Leyendo la boleta con IA…');
          r = fromAI(await api.readReceipt(await photoForAI(f)));
          if (!r.items.length) r = null;
        } catch (err) { console.warn('Lector con IA no disponible:', err.message); r = null; }
      }
      if (r) {
        bill.items = bill.items.concat(r.items.map((it) => ({ id: uid(), name: it.name, price: it.price, who: [] })));
        if (r.total) bill.printedTotal = r.total;
        if (r.tip) bill.tip = { mode: 'amount', pct: bill.tip.pct, amount: r.tip };
        if (r.place && !bill.place) bill.place = r.place;
        saveDraft(); renderBill();
        set(`Encontré ${r.items.length} ${r.items.length === 1 ? 'ítem' : 'ítems'}${r.total ? ` y un total de ${money(r.total)}` : ''}. Revisa nombres y precios.`);
        return;
      }
      set('Preparando el lector… (la primera vez tarda un poco)');
      const T = await loadOCR();
      const cv = await prepImage(f);
      set('Leyendo la boleta…');
      const wk = await T.createWorker('spa', 1, { logger: (m) => { if (m.status === 'recognizing text') set(`Leyendo la boleta… ${Math.round((m.progress || 0) * 100)} %`); } });
      await wk.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
      const { data } = await wk.recognize(cv); wk.terminate();
      r = parseReceipt(data.text || '');
      if (!r.items.length) { set('No encontré ítems. Prueba con más luz y la boleta estirada, o agrégalos a mano.'); return; }
      bill.items = bill.items.concat(r.items.map((it) => ({ id: uid(), name: it.name, price: it.price, who: [] })));
      if (r.total) bill.printedTotal = r.total;
      if (r.tip) bill.tip = { mode: 'amount', pct: bill.tip.pct, amount: r.tip };
      saveDraft(); renderBill();
      set(`Encontré ${r.items.length} ${r.items.length === 1 ? 'ítem' : 'ítems'}${r.total ? ` y un total de ${money(r.total)}` : ''}. Revisa nombres y precios.`);
    } catch (err) { set(err.message || 'No se pudo leer la boleta'); }
    finally { const x = $('#bl-scan'); if (x) x.disabled = false; }
  });

  // ---------- cobros pendientes en Inicio ----------
  function renderBillsHome() {
    const box = $('#bills-home'); if (!box) return;
    const pend = [];
    (state.bills || []).forEach((b) => b.charges.forEach((ch) => { if (!ch.paid) pend.push({ b, ch }); }));
    if (!pend.length) { box.innerHTML = ''; return; }
    const sum = pend.reduce((s, x) => s + x.ch.total, 0);
    box.innerHTML = `<div class="sec"><h3>Te deben</h3><span class="small muted">${money(sum)}</span></div>
      <div class="card list">${pend.map(({ b, ch }) => `<div class="bill-due">
        <div><b>${esc(ch.name)}</b><span class="small muted">${esc(b.place)} · ${fmtShort(b.date)}</span></div>
        <b class="num">${money(ch.total)}</b>
        <a class="btn wa sm" href="${waLink(chargeMsg({ place: b.place, date: b.date, tip: b.tip, acct: b.acct }, ch.items ? { name: ch.name, sub: ch.sub, tip: ch.tipAmt, total: ch.total, items: ch.items } : ch))}" target="_blank" rel="noopener">Recordar</a>
        <button type="button" class="btn sm" data-paid="${b.id}|${ch.id}">Pagó</button>
      </div>`).join('')}</div>`;
    $$('[data-paid]', box).forEach((x) => x.addEventListener('click', () => {
      const [bid, cid] = x.dataset.paid.split('|');
      const b = state.bills.find((y) => y.id === bid), ch = b && b.charges.find((y) => y.id === cid); if (!ch) return;
      const snap = snapshot();
      ch.paid = true; touch(b);
      if (b.mode === 'total') addTx({ amount: ch.total, type: 'ingreso', merchant: `Devolución de ${ch.name}`, note: b.place, cat: 'inc', date: dayKey() }, 'boleta');
      if (b.charges.every((y) => y.paid)) { state.bills = state.bills.filter((y) => y !== b); markDeleted(b.id); }
      save(); renderAll(); toast(`${ch.name} te pagó ${money(ch.total)}`, snap);
    }));
  }

  // ---------- datos para transferencias: varias cuentas ----------
  let acctEditing = null;
  function openPayInfo(a) {
    acctEditing = a || null;
    const p = a || {};
    $('#pi-h').textContent = a ? 'Editar cuenta' : 'Nueva cuenta para transferencias';
    $('#pi-name').value = p.name || S().name || ''; $('#pi-rut').value = p.rut || (accts()[0] && accts()[0].rut) || ''; $('#pi-bank').value = p.bank || '';
    $('#pi-type').value = p.type || ''; $('#pi-num').value = p.num || ''; $('#pi-mail').value = p.mail || (user && user.email) || '';
    $('#pi-del').classList.toggle('hidden', !a);
    $('#payinfo-sheet').showModal();
  }
  function renderAccts() {
    const box = $('#acct-list'); if (!box) return;
    const as = accts();
    box.innerHTML = as.length ? as.map((a) => `<div class="acct-row"><button type="button" class="acct-main" data-acct-edit="${a.id}"><b>${esc([a.bank, a.type].filter(Boolean).join(' · ') || a.name || 'Cuenta')}</b><span>${esc([a.num && `N° ${a.num}`, a.rut && `RUT ${a.rut}`].filter(Boolean).join(' · '))}</span></button><button type="button" class="btn sm" data-acct-copy="${a.id}">Copiar</button></div>`).join('')
      : '<p class="small muted" style="margin:2px 2px 8px">Agrega tus cuentas para copiarlas rápido y para que vayan en los mensajes de cobro.</p>';
  }
  $('#acct-list').addEventListener('click', async (e) => {
    const c = e.target.closest('[data-acct-copy]');
    if (c) { const a = acctById(c.dataset.acctCopy); try { await navigator.clipboard.writeText(acctLines(a).join('\n')); toast('Datos copiados'); } catch (err) { toast('No se pudo copiar'); } return; }
    const ed = e.target.closest('[data-acct-edit]'); if (ed) openPayInfo(acctById(ed.dataset.acctEdit));
  });
  $('#s-payinfo').addEventListener('click', () => openPayInfo(null));
  $('#payinfo-form').addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'save') return;
    const d = { name: $('#pi-name').value.trim(), rut: $('#pi-rut').value.trim(), bank: $('#pi-bank').value.trim(), type: $('#pi-type').value.trim(), num: $('#pi-num').value.trim(), mail: $('#pi-mail').value.trim() };
    if (!d.num && !d.bank && !d.rut) { e.preventDefault(); toast('Escribe al menos el banco o el número de cuenta'); return; }
    state.payAccts = state.payAccts || [];
    if (acctEditing) touch(Object.assign(acctEditing, d)); else { const a = touch({ id: uid(), ...d }); state.payAccts.push(a); if (bill && $('#bill-sheet').open) bill.acct = a.id; }
    save(); renderAccts(); toast(acctEditing ? 'Cuenta actualizada' : 'Cuenta agregada'); if ($('#bill-sheet').open) renderBillSum();
  });
  $('#pi-del').addEventListener('click', () => {
    if (!acctEditing || !confirm('¿Borrar esta cuenta?')) return;
    state.payAccts = state.payAccts.filter((a) => a !== acctEditing); markDeleted(acctEditing.id);
    save(); renderAccts(); $('#payinfo-sheet').close(); toast('Cuenta borrada'); if ($('#bill-sheet').open) renderBillSum();
  });

  // ---------- Privacidad: borrar cuenta o datos ----------
  $('#del-account').addEventListener('click', async () => {
    if (!confirm('¿Borrar tu cuenta? Se borran tu cuenta y tu respaldo en la nube. Tus gastos en grupos quedan para que las cuentas de los demás cuadren. Los datos de este teléfono se mantienen.')) return;
    if (!confirm('Esto no se puede deshacer. ¿Borrar la cuenta definitivamente?')) return;
    try {
      await api.deleteAccount();
      forgetVault(); user = null; state.groups = []; openGroupId = null; state.meta.owner = null; save({ silent: true });
      renderAll(); toast('Tu cuenta fue borrada');
    } catch (err) { toast(errText(err)); }
  });
  $('#del-local').addEventListener('click', () => {
    if (!confirm('¿Borrar todos los datos de Phinance en este teléfono? Si tienes cuenta, tu respaldo en la nube se mantiene.')) return;
    if (!confirm('¿Seguro? Sin cuenta ni respaldo exportado, no se pueden recuperar.')) return;
    try { Object.keys(localStorage).filter((k) => k.startsWith(KEY) || k === 'delta-finance-auth').forEach((k) => localStorage.removeItem(k)); } catch (e) {}
    location.reload();
  });

  // =====================================================================
  // ---------- Presupuestos por categoría y análisis del mes ----------
  // =====================================================================
  const round5 = (n) => Math.max(5000, Math.ceil(n / 5000) * 5000);
  // el presupuesto del mes actual es el vigente; cada mes guarda una copia para poder comparar después
  function budgetsFor(c) {
    if (c.start === cycle(0).start) return state.budgets || {};
    return (state.budgetHist || {})[c.start] || state.budgets || {};
  }
  function snapshotBudgets() {
    const k = cycle(0).start;
    const cur = JSON.stringify(state.budgets || {});
    if (JSON.stringify((state.budgetHist || {})[k] || {}) !== cur) { state.budgetHist = { ...(state.budgetHist || {}), [k]: JSON.parse(cur) }; save({ silent: true }); }
  }
  function spendByCat(c) {
    const by = {};
    allTx().filter((t) => t.type === 'gasto' && inRange(t, c.start, c.end)).forEach((t) => { by[t.cat] = (by[t.cat] || 0) + mine(t); });
    return by;
  }
  const totalBudget = (b) => Object.values(b).reduce((s, v) => s + (v || 0), 0);
  function cycleProgress(c) {
    const today = parseKey(dayKey());
    const total = Math.round((c.endD - c.startD) / 864e5) + 1;
    if (today > c.endD) return { frac: 1, total, closed: true };
    const done = Math.round((today - c.startD) / 864e5) + 1;
    return { frac: done / total, total, closed: false };
  }

  // proyección al cierre: lo gastado + el resto del mes a tu ritmo habitual (o al ritmo actual si no hay historial)
  function projectCat(c, id, v) {
    const pr = cycleProgress(c);
    if (pr.closed) return v;
    const avg = avgSpend(id, 3, -1);
    if (avg) return v + (1 - pr.frac) * avg;
    return pr.frac >= 0.15 ? v / pr.frac : v;
  }
  function projectTotal(c, by) {
    const ids = new Set(Object.keys(by));
    for (let i = 1; i <= 3; i++) Object.keys(spendByCat(cycle(-i))).forEach((k) => ids.add(k));
    return [...ids].reduce((s, id) => s + projectCat(c, id, by[id] || 0), 0);
  }
  function renderBudgets(c, spent) {
    const box = $('#sp-cat');
    const b = budgetsFor(c), by = spendByCat(c);
    const ids = [...new Set(Object.keys(b).filter((k) => b[k] > 0).concat(Object.keys(by)))];
    const budgeted = ids.filter((id) => b[id] > 0);
    const pr = cycleProgress(c);
    const head = `<div class="sp-sub"><span>${budgeted.length ? `Límites ${money(totalBudget(b))}` : 'Sin límites por categoría'}</span><button type="button" class="link" id="budget-edit">${budgeted.length ? 'Editar' : 'Definir límites'}</button></div>`;
    if (!ids.length) { box.innerHTML = head + '<div class="empty">Sin gastos en este periodo.</div>'; return; }
    const rows = ids.sort((a, z) => {
      const pa = b[a] ? (by[a] || 0) / b[a] : -1, pz = b[z] ? (by[z] || 0) / b[z] : -1;
      return (pz - pa) || ((by[z] || 0) - (by[a] || 0));
    });
    const maxNoBudget = Math.max(1, ...rows.filter((id) => !b[id]).map((id) => by[id] || 0));
    box.innerHTML = head + rows.map((id) => {
      const ct = catOf(id), v = by[id] || 0, bud = b[id] || 0;
      if (!bud) return `<div class="cat2" data-bcat="${id}"><div class="c2-top">${dotOf(ct)}<span class="c2-n">${esc(ct.name)}</span><span class="c2-v">${money(v)}</span></div>
        <div class="bar thin"><i style="width:${v / maxNoBudget * 100}%;background:${ct.color}"></i></div>
        <div class="c2-foot"><span>sin límite</span><span>${spent ? Math.round(v / spent * 100) : 0} % de tu gasto</span></div></div>`;
      const p = v / bud, over = v - bud;
      const cls = p >= 1 ? 'over' : p >= 0.8 ? 'warn' : '';
      return `<div class="cat2 ${cls}" data-bcat="${id}"><div class="c2-top">${dotOf(ct)}<span class="c2-n">${esc(ct.name)}</span><span class="c2-v">${money(v)} <small>de ${money(bud)}</small></span></div>
        <div class="bar thin ${cls}"><i style="width:${Math.min(100, p * 100)}%"></i>${!pr.closed ? `<em style="left:${pr.frac * 100}%"></em>` : ''}</div>
        <div class="c2-foot"><span class="c2-pct">${Math.min(100, Math.round(p * 100))} % usado</span><span class="${over > 0 ? 'neg' : ''}">${over > 0 ? `te pasaste ${money(over)}` : over === 0 ? 'llegaste al límite' : `quedan ${money(-over)}`}</span></div></div>`;
    }).join('') + '<button type="button" class="btn wide sp-more" id="an-open">Ver análisis y sugerencias</button>';
  }
  document.addEventListener('click', (e) => { if (e.target.closest('#budget-edit')) openBudgets(); if (e.target.closest('#an-open')) openAnalysis(); });
  $('#sp-cat').addEventListener('click', (e) => { if (e.target.closest('[data-bcat]')) openAnalysis(); });

  // ---------- Reporte mensual: en qué se fue la plata y qué tan sano va el sistema ----------
  let repOff = -1;
  function reportData(c) {
    const tx = allTx().filter((t) => t.type === 'gasto' && inRange(t, c.start, c.end));
    const spent = tx.reduce((a, t) => a + mine(t), 0);
    const income = S().salary + incomeBetween(c.start, c.end);
    const by = spendByCat(c), b = budgetsFor(c);
    const cats = Object.keys(by).sort((x, z) => by[z] - by[x]);
    const prev = []; for (let i = 1; i <= 3; i++) { const pc = cycle(c.off - i); if (hasData(pc)) prev.push(spentBetween(pc.start, pc.end)); }
    const avgPrev = prev.length ? prev.reduce((a, v) => a + v, 0) / prev.length : 0;
    const fixed = tx.filter((t) => t.source === 'fijo').reduce((a, t) => a + mine(t), 0);
    const small = tx.filter((t) => mine(t) <= 5000);
    const merch = {}; tx.forEach((t) => { const k = (t.merchant || '').trim(); if (k) merch[k] = (merch[k] || 0) + mine(t); });
    const topM = Object.entries(merch).sort((x, z) => z[1] - x[1]).slice(0, 3);
    const days = new Set(tx.map((t) => t.date)).size, total = Math.round((c.endD - c.startD) / 864e5) + 1;
    const overs = Object.keys(b).filter((id) => b[id] && (by[id] || 0) > b[id]);
    const withLim = Object.keys(b).filter((id) => b[id]).length;
    // chequeos simples (reglas generales, no asesoría financiera)
    const checks = [];
    if (income > 0) {
      const rate = (income - spent) / income;
      checks.push({ ok: rate >= 0.1, txt: rate >= 0 ? `Ahorraste ${Math.round(rate * 100)} % de lo que entró${rate >= 0.2 ? ' (muy bien)' : rate >= 0.1 ? '' : '; lo recomendable es al menos 10 %'}.` : `Gastaste ${money(spent - income)} más de lo que entró.` });
      if (fixed) checks.push({ ok: fixed <= income * 0.5, txt: `Los gastos fijos fueron ${Math.round(fixed / income * 100)} % de tus ingresos${fixed > income * 0.5 ? '; sobre 50 % deja poco margen' : ''}.` });
    }
    if (avgPrev) { const d = (spent - avgPrev) / avgPrev; checks.push({ ok: d <= 0.1, txt: `Gastaste ${Math.abs(Math.round(d * 100))} % ${d >= 0 ? 'más' : 'menos'} que tu promedio de los meses anteriores (${money(avgPrev)}).` }); }
    if (withLim) checks.push({ ok: !overs.length, txt: overs.length ? `Te pasaste del límite en ${overs.length} de ${withLim} ${withLim === 1 ? 'categoría' : 'categorías'}.` : `Respetaste los límites de tus ${withLim} ${withLim === 1 ? 'categoría' : 'categorías'}.` });
    const okN = checks.filter((x) => x.ok).length;
    const verdict = !checks.length ? null : okN === checks.length ? ['Saludable', 'ok'] : okN >= checks.length / 2 ? ['Con algunos puntos a cuidar', 'warn'] : ['Necesita ajustes', 'over'];
    return { spent, income, by, b, cats, avgPrev, fixed, small, topM, days, total, overs, checks, verdict, n: tx.length };
  }
  function reportHTML(c) {
    if (!hasData(c)) return '<div class="empty">No hay movimientos en este mes.</div>';
    const r = reportData(c);
    const top = r.cats.slice(0, 5);
    return `${r.verdict ? `<div class="rep-verdict ${r.verdict[1]}"><span class="small">Tu sistema de gastos</span><b>${r.verdict[0]}</b></div>` : ''}
      <div class="rep-kpis"><div><span>Gastaste</span><b>${money(r.spent)}</b></div>${r.income ? `<div><span>Entró</span><b>${money(r.income)}</b></div><div><span>${r.income >= r.spent ? 'Ahorraste' : 'Te faltó'}</span><b class="${r.income >= r.spent ? '' : 'neg'}">${money(Math.abs(r.income - r.spent))}</b></div>` : `<div><span>Movimientos</span><b>${r.n}</b></div>`}</div>
      ${r.checks.length ? `<h4 class="rep-h">Cómo te fue</h4><ul class="rep-checks">${r.checks.map((x) => `<li class="${x.ok ? 'ok' : 'bad'}">${x.txt}</li>`).join('')}</ul>` : ''}
      <h4 class="rep-h">En qué se te fue la plata</h4>
      <div class="rep-cats">${top.map((id) => { const ct = catOf(id), v = r.by[id], p = r.spent ? v / r.spent : 0, lim = r.b[id]; return `<div class="rep-cat"><div class="c2-top">${dotOf(ct)}<span class="c2-n">${esc(ct.name)}</span><span class="c2-v">${money(v)}</span></div><div class="bar thin"><i style="width:${p * 100}%;background:${ct.color}"></i></div><div class="c2-foot"><span>${Math.round(p * 100)} % del gasto</span><span class="${lim && v > lim ? 'neg' : ''}">${lim ? (v > lim ? `te pasaste ${money(v - lim)}` : `dentro del límite de ${money(lim)}`) : ''}</span></div></div>`; }).join('')}</div>
      ${r.cats.length > 5 ? `<p class="small muted">Y ${r.cats.length - 5} categorías más por ${money(r.cats.slice(5).reduce((a, id) => a + r.by[id], 0))}.</p>` : ''}
      <h4 class="rep-h">Datos del mes</h4>
      <ul class="rep-facts">
        ${r.topM.length ? `<li>Donde más gastaste: ${r.topM.map(([m, v]) => `<b>${esc(m)}</b> (${money(v)})`).join(', ')}.</li>` : ''}
        ${r.small.length ? `<li>Gastos chicos (hasta $5.000): ${r.small.length}, que suman <b>${money(r.small.reduce((a, t) => a + mine(t), 0))}</b>.</li>` : ''}
        ${r.fixed ? `<li>Gastos fijos: <b>${money(r.fixed)}</b>.</li>` : ''}
        <li>Gastaste algo ${r.days} de ${r.total} días; ${r.total - r.days} días sin gastos.</li>
      </ul>
      <p class="small muted rep-note">Son reglas generales para orientarte, no asesoría financiera.</p>`;
  }
  function renderReportPage() {
    const box = $('#report-page'); if (!box) return;
    const c = cycle(repOff);
    box.innerHTML = `<div class="period"><button class="ghost-ic" id="rep-prev" aria-label="Mes anterior">‹</button><span>${esc(cycleTitle(c))}</span><button class="ghost-ic" id="rep-next" aria-label="Mes siguiente" ${repOff >= -1 ? 'disabled' : ''}>›</button></div><div class="card rep-card">${reportHTML(c)}</div>`;
    $('#rep-prev').addEventListener('click', () => { repOff--; renderReportPage(); });
    $('#rep-next').addEventListener('click', () => { if (repOff < -1) { repOff++; renderReportPage(); } });
  }
  // el primer día que abres la app en un mes nuevo aparece el reporte del mes que terminó
  function maybeMonthlyReport(tries = 0) {
    const c = cycle(-1), K = 'delta-report-seen';
    let seen = ''; try { seen = localStorage.getItem(K) || ''; } catch (e) {}
    if (seen === c.start) return;
    if (!seen || !hasData(c)) { try { localStorage.setItem(K, c.start); } catch (e) {} return; } // la primera vez solo se marca: el primer reporte llega al cerrar el mes
    // espera a que se cierre otra ventana (novedades, bienvenida) para no taparla
    if (document.querySelector('dialog[open]') || !$('#onboard').classList.contains('hidden')) { if (tries < 40) setTimeout(() => maybeMonthlyReport(tries + 1), 3000); return; }
    try { localStorage.setItem(K, c.start); } catch (e) {}
    $('#report-body').innerHTML = `<div class="grab"></div><div class="sheet-head"><h2>Tu reporte de ${esc(cycleTitle(c))}</h2><button class="x" type="button" aria-label="Cerrar" id="rep-x">×</button></div>${reportHTML(c)}<div class="sheet-actions"><button type="button" class="btn" id="rep-more">Ver otros meses</button><button type="button" class="btn primary" id="rep-ok">Listo</button></div>`;
    $('#rep-x').addEventListener('click', () => $('#report-sheet').close());
    $('#rep-ok').addEventListener('click', () => $('#report-sheet').close());
    $('#rep-more').addEventListener('click', () => { $('#report-sheet').close(); repOff = -1; openPf('reporte'); });
    $('#report-sheet').showModal();
  }

  // tarjeta corta del análisis en Inicio
  function renderAnalysisCard(c) {
    const b = budgetsFor(c), by = spendByCat(c), pr = cycleProgress(c);
    const spent = Object.values(by).reduce((s, v) => s + v, 0);
    const T = totalBudget(b);
    const box = $('#analysis'); if (!box) return;
    if (!spent && !T) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    let txt;
    if (!pr.closed) {
      const proj = pr.frac >= 0.15 || hasData(cycle(-1)) ? projectTotal(c, by) : null;
      const over = proj == null ? [] : Object.keys(b).filter((id) => b[id] && projectCat(c, id, by[id] || 0) > b[id] * 1.05);
      txt = proj == null ? 'Al avanzar el mes verás si vas en línea con tu presupuesto.'
        : T ? `A este ritmo terminarás el mes en <b>${money(proj)}</b> de ${money(T)} presupuestados.${over.length ? ` Ojo con <b>${over.slice(0, 2).map((id) => esc(catOf(id).name)).join('</b> y <b>')}</b>.` : ' Vas bien.'}`
          : `A este ritmo terminarás el mes gastando <b>${money(proj)}</b>.`;
    } else {
      const overs = Object.keys(b).filter((id) => b[id] && (by[id] || 0) > b[id]).sort((x, z) => ((by[z] || 0) - b[z]) - ((by[x] || 0) - b[x]));
      txt = T ? `Gastaste <b>${money(spent)}</b> de ${money(T)} presupuestados.${overs.length ? ` Te pasaste en <b>${esc(catOf(overs[0]).name)}</b> (${money((by[overs[0]] || 0) - b[overs[0]])} de más).` : ' Cumpliste todos tus presupuestos.'}`
        : `Gastaste <b>${money(spent)}</b>. Define presupuestos para comparar mes a mes.`;
    }
    box.innerHTML = `<div class="an-row"><div><h3>${pr.closed ? 'Cómo te fue' : 'Cómo vas este mes'}</h3><p>${txt}</p></div></div><button class="btn wide" id="an-open">Ver análisis y sugerencias</button>`;
    $('#an-open').addEventListener('click', openAnalysis);
  }

  // editor de presupuestos
  function avgSpend(cat, n = 3, endOffset = -1) {
    const vals = [];
    for (let i = 0; i < n; i++) { const c = cycle(endOffset - i); const v = spendByCat(c)[cat] || 0; if (hasData(c)) vals.push(v); }
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
  }
  const hasData = (c) => allTx().some((t) => inRange(t, c.start, c.end));
  function budgetTotalLine() {
    const T = $$('#budget-rows input').reduce((s, el) => s + pesos(el.value), 0);
    const inc = S().salary;
    $('#budget-total').innerHTML = `<span>Total presupuestado</span><b>${money(T)}</b>${inc ? `<span class="small ${T > inc ? 'neg' : 'muted'}">${T > inc ? `${money(T - inc)} más que tu sueldo` : `Sin asignar: ${money(inc - T)} de tu sueldo`}</span>` : ''}`;
  }
  function openBudgets() {
    const b = state.budgets || {};
    $('#budget-rows').innerHTML = state.cats.map((ct) => {
      const avg = avgSpend(ct.id);
      return `<div class="budget-row" data-cat="${ct.id}">${dotOf(ct)}<div class="bn">${esc(ct.name)}${avg ? `<small>promedio ${money(avg)}</small>` : ''}</div><input inputmode="numeric" placeholder="Sin límite" value="${b[ct.id] ? b[ct.id].toLocaleString('es-CL') : ''}"></div>`;
    }).join('');
    $$('#budget-rows input').forEach((el) => { moneyInput(el); el.addEventListener('input', budgetTotalLine); });
    budgetTotalLine();
    $('#budget-sheet').showModal();
  }

  $('#budget-avg').addEventListener('click', () => {
    let n = 0;
    $$('#budget-rows .budget-row').forEach((r) => {
      const inp = r.querySelector('input'); if (pesos(inp.value)) return;
      const avg = avgSpend(r.dataset.cat) || (spendByCat(cycle(0))[r.dataset.cat] || 0);
      if (avg) { inp.value = round5(avg).toLocaleString('es-CL'); n++; }
    });
    budgetTotalLine();
    toast(n ? `Sugerí ${n} ${n === 1 ? 'presupuesto' : 'presupuestos'} según lo que sueles gastar` : 'Aún no hay suficientes gastos para calcular un promedio');
  });
  $('#budget-form').addEventListener('submit', (e) => {
    if (e.submitter && e.submitter.value !== 'save') return;
    const snap = snapshot();
    const nb = {};
    $$('#budget-rows .budget-row').forEach((r) => { const v = pesos(r.querySelector('input').value); if (v) nb[r.dataset.cat] = v; });
    state.budgets = nb;
    snapshotBudgets(); save(); renderHome();
    toast(Object.keys(nb).length ? 'Presupuestos guardados' : 'Presupuestos quitados', snap);
  });

  // análisis completo con sugerencias
  let anSugg = [];
  function suggestions(c, off) {
    // usa hasta 3 meses cerrados que terminan en el mes mirado (o en el anterior, si es el actual)
    const endOff = cycleProgress(c).closed ? off : -1;
    const b = state.budgets || {};
    const months = [];
    for (let i = 0; i < 3; i++) { const cc = cycle(endOff - i); if (hasData(cc)) months.push({ c: cc, by: spendByCat(cc), b: budgetsFor(cc) }); }
    if (!months.length) return [];
    const out = [];
    const cats = new Set(Object.keys(b).concat(...months.map((m) => Object.keys(m.by))));
    cats.forEach((id) => {
      if (id === 'inc') return;
      const vals = months.map((m) => m.by[id] || 0), avg = vals.reduce((s, v) => s + v, 0) / vals.length, name = catOf(id).name;
      const bud = b[id] || 0;
      if (!bud) { if (avg >= 5000) out.push({ id, to: round5(avg), why: `Gastas en promedio ${money(avg)} y no tiene presupuesto.`, kind: 'nuevo' }); return; }
      const overs = months.filter((m) => (m.by[id] || 0) > (m.b[id] || bud)).length;
      if (overs >= Math.min(2, months.length) && round5(avg) > bud) out.push({ id, to: round5(avg), why: `Te pasaste en ${overs} de ${months.length} ${months.length === 1 ? 'mes' : 'meses'} (promedio ${money(avg)}). Súbelo o busca dónde recortar.`, kind: 'subir' });
      else if (months.length >= 2 && vals.every((v) => v < bud * 0.7)) { const to = round5(Math.max(...vals) * 1.1); if (to < bud) out.push({ id, to, why: `Usaste menos del 70 % en ${months.length} meses. Bajarlo libera ${money(bud - to)} al mes.`, kind: 'bajar' }); }
      void name;
    });
    return out.sort((x, z) => ({ subir: 0, nuevo: 1, bajar: 2 }[x.kind] - { subir: 0, nuevo: 1, bajar: 2 }[z.kind]));
  }
  function openAnalysis() {
    const c = cycle(per), b = budgetsFor(c), by = spendByCat(c), pr = cycleProgress(c);
    const spent = Object.values(by).reduce((s, v) => s + v, 0), T = totalBudget(b);
    const proj = !pr.closed && (pr.frac >= 0.15 || hasData(cycle(-1)));
    const projT = proj ? projectTotal(c, by) : 0;
    $('#an-h').textContent = `Análisis · ${cycleTitle(c)}`;
    const ids = [...new Set(Object.keys(b).filter((k) => b[k] > 0).concat(Object.keys(by)))];
    const rows = ids.map((id) => {
      const v = by[id] || 0, est = proj ? projectCat(c, id, v) : v, bud = b[id] || 0;
      return { id, v, est, bud, diff: bud ? est - bud : null };
    }).sort((x, z) => ((z.diff ?? -1e15) - (x.diff ?? -1e15)) || (z.v - x.v));
    // promedio de los 3 meses anteriores para comparar
    const prevAvg = {};
    const prev = [1, 2, 3].map((i) => cycle(per - i)).filter(hasData).map(spendByCat);
    ids.forEach((id) => { if (prev.length) prevAvg[id] = prev.reduce((s, m) => s + (m[id] || 0), 0) / prev.length; });
    const top = Object.entries(by).sort((x, z) => z[1] - x[1]).slice(0, 3);
    anSugg = suggestions(c, per);
    let h = `<div class="an-summary">
      <div><span>${pr.closed ? 'Gastaste' : 'Llevas'}</span><b>${money(spent)}</b></div>
      ${T ? `<div><span>Presupuesto</span><b>${money(T)}</b></div>` : ''}
      ${proj ? `<div><span>Proyección a fin de mes</span><b class="${T && projT > T ? 'neg' : ''}">${money(projT)}</b></div>` : ''}
    </div>`;
    if (top.length) h += `<h3 class="an-h">Dónde gastas más</h3>` + top.map(([id, v]) => `<div class="an-top">${dotOf(catOf(id))}<span>${esc(catOf(id).name)}</span><b>${spent ? Math.round(v / spent * 100) : 0} %</b><span class="muted">${money(v)}</span></div>`).join('');
    if (rows.length) {
      h += `<h3 class="an-h">Por categoría${proj ? ' <span class="small muted">(proyección al cierre)</span>' : ''}</h3>`;
      h += rows.map((r) => {
        const ct = catOf(r.id);
        const vsPrev = prevAvg[r.id] ? Math.round(((proj ? r.est : r.v) - prevAvg[r.id]) / prevAvg[r.id] * 100) : null;
        const status = r.bud ? (r.diff > 0 ? `<span class="neg">${money(r.diff)} sobre</span>` : `<span class="pos">${money(-r.diff)} bajo</span>`) : '<span class="muted">sin presupuesto</span>';
        return `<div class="an-cat"><div class="an-cat-top">${dotOf(ct)}<b>${esc(ct.name)}</b><span class="an-amt">${money(proj ? r.est : r.v)}${r.bud ? ` <small>/ ${money(r.bud)}</small>` : ''}</span></div>
          <div class="an-cat-sub">${status}${vsPrev != null && Math.abs(vsPrev) >= 5 ? ` · ${vsPrev > 0 ? '▲' : '▼'} ${Math.abs(vsPrev)} % vs tu promedio` : ''}</div></div>`;
      }).join('');
    }
    h += `<h3 class="an-h">Sugerencias de presupuesto</h3>`;
    if (!anSugg.length) h += `<p class="small muted">${hasData(cycle(-1)) || pr.closed ? 'Tus presupuestos calzan con lo que gastas. No hay cambios que sugerir.' : 'Las sugerencias aparecen cuando tengas al menos un mes completo de gastos.'}</p>`;
    else {
      h += anSugg.map((s, i) => `<label class="an-sug"><input type="checkbox" data-s="${i}" checked><div><b>${esc(catOf(s.id).name)}: ${(state.budgets || {})[s.id] ? `${money(state.budgets[s.id])} → ` : ''}${money(s.to)}</b><span>${esc(s.why)}</span></div></label>`).join('');
      h += `<button type="button" class="btn primary wide" id="an-apply" style="margin-top:12px">Aplicar las marcadas</button>`;
    }
    $('#an-body').innerHTML = h;
    const ap = $('#an-apply');
    if (ap) ap.addEventListener('click', () => {
      const snap = snapshot();
      const pick = $$('#an-body [data-s]').filter((x) => x.checked).map((x) => anSugg[+x.dataset.s]);
      if (!pick.length) return;
      state.budgets = { ...(state.budgets || {}) };
      pick.forEach((s) => { state.budgets[s.id] = s.to; });
      snapshotBudgets(); save(); $('#analysis-sheet').close(); renderHome();
      toast(`${pick.length} ${pick.length === 1 ? 'presupuesto actualizado' : 'presupuestos actualizados'}`, snap);
    });
    $('#analysis-sheet').showModal();
  }
  // al empezar un mes nuevo, avisa una vez que el análisis del anterior está listo
  function monthEndNudge() {
    const prevC = cycle(-1), k = prevC.start;
    if (!S().onboarded || state.meta.analysisSeen === k || !hasData(prevC)) return;
    state.meta.analysisSeen = k; save({ silent: true });
    setTimeout(() => toast(`Ya está el análisis de ${cycleTitle(prevC)}: en Inicio toca ‹ y luego "Ver análisis"`), 1200);
  }

  // ---------- Ojito para ver la contraseña ----------
  const EYE_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  function addEye(input) {
    if (input.dataset.eye) return;
    input.dataset.eye = '1';
    const wrap = document.createElement('span'); wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pw-eye'; b.innerHTML = EYE_ON; b.setAttribute('aria-label', 'Mostrar contraseña');
    b.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      b.innerHTML = show ? EYE_OFF : EYE_ON;
      b.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
      input.focus();
    });
    wrap.appendChild(b);
  }
  document.querySelectorAll('input[type=password]').forEach(addEye);
  new MutationObserver(() => document.querySelectorAll('input[type=password]:not([data-eye])').forEach(addEye)).observe(document.body, { childList: true, subtree: true });

  // ---------- Tema ----------
  function applyTheme() {
    const t = S().theme;
    try { localStorage.setItem('deltaf-theme', t); } catch (e) {}
    if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
    const light = t === 'light' || (t === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
    $('meta[name=theme-color]').setAttribute('content', light ? '#EAE0C8' : '#202833');
  }

  // ---------- Bienvenida ----------
  // Bienvenida: primero la cuenta (o seguir sin cuenta), después sueldo y límites
  // Bienvenida por pasos (mismo estilo que Sigma Fit): cuenta → nombre → ingresos → límite
  const FOLIATION = `<svg class="ob-fol" viewBox="0 0 400 130" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1"><path d="M0 22 C80 14 140 44 200 36 S320 8 400 20"/><path d="M0 46 C70 38 150 68 210 60 S330 30 400 44"/><path d="M0 70 C90 62 140 94 200 86 S310 56 400 68"/><path d="M0 94 C60 88 160 114 220 104 S340 80 400 92"/><path d="M0 118 C80 112 150 130 210 126 S320 104 400 114"/></g></svg>`;
  let obCur = null, obSkip = false, obInited = false;
  const obList = () => (api && !user && !obSkip ? ['cuenta'] : []).concat(['nombre', 'ingresos', 'limite']);
  function openOnboarding() { $('#onboard').classList.remove('hidden'); obCur = obList()[0]; renderOb(); }
  function obGo(d) { const l = obList(); const i = Math.max(0, l.indexOf(obCur)); obCur = l[Math.min(l.length - 1, Math.max(0, i + d))]; renderOb(); window.scrollTo(0, 0); $('#onboard').scrollTop = 0; }
  function renderOb() {
    const l = obList();
    if (!l.includes(obCur)) obCur = l[0];
    const i = l.indexOf(obCur), last = i === l.length - 1;
    const bar = `<div class="ob-steps">${l.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>`;
    const hero = `<div class="ob-hero">${FOLIATION}<img src="icons/icon-192.png" alt=""></div>`;
    let body = '', next = last ? 'Empezar' : 'Continuar';
    if (obCur === 'cuenta') {
      body = `${hero}<h2>Bienvenido a Phinance</h2><p class="ob-p">Tus gastos, claros y sin esfuerzo. Con una cuenta tus datos quedan respaldados y cifrados, los usas en cualquier teléfono y compartes gastos con tu pareja, la casa o un viaje.</p>
        <div class="ob-opts"><button class="ob-opt" id="ob-signup"><b>Crear cuenta</b><span>Con tu correo; sirve también para Sigma Fit</span></button>
        <button class="ob-opt" id="ob-login"><b>Ya tengo cuenta</b><span>Inicia sesión y recupera tus datos</span></button></div>
        <button class="link" id="ob-skip" style="margin-top:14px">Seguir sin cuenta por ahora</button>`;
      next = null;
    }
    if (obCur === 'nombre') body = `${user ? '' : hero}<h2>${user ? `¡Listo${S().name || user.name ? ', ' + esc(S().name || user.name) : ''}!` : 'Bienvenido a Phinance'}</h2><p class="ob-p">Te haré tres preguntas para armar tu mes. Puedes cambiar todo después en Perfil.</p>
      <label class="field"><span>¿Cómo te llamas?</span><input id="ob-name" autocomplete="given-name" placeholder="Así te verán en los grupos" value="${esc(S().name || (user && user.name) || '')}"></label>`;
    if (obCur === 'ingresos') body = `<h2>Tus ingresos</h2><p class="ob-p">El mes de Phinance va de un día de pago al siguiente, así sabes cuánto te queda hasta el próximo sueldo.</p>
      <label class="field"><span>Sueldo mensual (opcional)</span><input id="ob-salary" inputmode="numeric" placeholder="$0" value="${S().salary ? S().salary.toLocaleString('es-CL') : ''}"></label>
      <label class="field"><span>¿Cuándo te pagan?</span><select id="ob-payday"></select></label>
      <p class="small muted" style="margin:0 2px">Si te pagan el último día hábil del mes, elige esa opción al final de la lista.</p>`;
    if (obCur === 'limite') body = `<h2>¿Cuánto quieres gastar?</h2><p class="ob-p">Te aviso cuando llegues al 80 % y al 100 %. Con el límite del mes calculo uno semanal y uno diario.</p>
      <label class="field"><span>Límite de gasto mensual (opcional)</span><input id="ob-limit" inputmode="numeric" placeholder="Sin límite" value="${S().limits.month ? S().limits.month.toLocaleString('es-CL') : ''}"></label>
      <div class="ob-tip">Consejo: copia la notificación de una compra y toca el botón de portapapeles arriba a la derecha; Phinance reconoce el monto y el comercio.</div>`;
    const back = i > 0 ? '<button class="btn" id="ob-back">Atrás</button>' : '';
    $('#ob-body').innerHTML = `${bar}${body}${next ? `<div class="ob-actions">${back}<button class="btn primary" id="ob-next">${next}</button></div>` : ''}`;
    const sel = $('#ob-payday'); if (sel) fillSelect(sel, dayOpts, S().payday);
    ['#ob-salary', '#ob-limit'].forEach((q) => { const el = $(q); if (el) moneyInput(el); });
    const su = $('#ob-signup'); if (su) su.addEventListener('click', () => openAuth('signup'));
    const li = $('#ob-login'); if (li) li.addEventListener('click', () => openAuth('login'));
    const sk = $('#ob-skip'); if (sk) sk.addEventListener('click', () => { obSkip = true; obCur = 'nombre'; renderOb(); });
    const bk = $('#ob-back'); if (bk) bk.addEventListener('click', () => obGo(-1));
    const nx = $('#ob-next');
    if (nx) nx.addEventListener('click', () => {
      if (obCur === 'nombre') S().name = $('#ob-name').value.trim();
      if (obCur === 'ingresos') { S().salary = pesos($('#ob-salary').value); S().payday = +$('#ob-payday').value; }
      if (obCur === 'limite') {
        const lim = pesos($('#ob-limit').value);
        if (lim) { S().limits.month = lim; S().limits.week = Math.round(lim / 4.3 / 1000) * 1000; S().limits.day = Math.round(lim / 30 / 500) * 500; }
        S().onboarded = true; save();
        $('#onboard').classList.add('hidden'); renderAll();
        toast(lim ? 'Límites listos: puedes ajustarlos en tu Perfil' : `¡Listo${S().name ? ', ' + S().name : ''}! Registra tu primer gasto con el +`);
        return;
      }
      save(); obGo(1);
    });
  }
  // después de entrar: si la cuenta ya tenía datos, no se repite la bienvenida
  function obAfterAuth() {
    if ($('#onboard').classList.contains('hidden')) return;
    if (S().onboarded) { $('#onboard').classList.add('hidden'); renderAll(); toast(`Hola de nuevo${S().name ? ', ' + S().name : ''}: tus datos están aquí`); }
    else { obCur = 'nombre'; renderOb(); }
  }

  // ---------- Render ----------
  function render() {
    if (tab === 'home') renderHome();
    else if (tab === 'list') renderList();
    else if (tab === 'shared') renderGroups();
    else if (tab === 'biz') renderBiz();
    else renderSettings();
  }
  function renderAll() { renderBillsHome(); renderPmHome(); renderHome(); renderList(); renderGroups(); renderBiz(); renderSettings(); requestAnimationFrame(spFit); }

  // Inicio
  api = makeApi();
  applyTheme();
  ensureFixed();
  importFromURL();
  renderAll();
  monthEndNudge();
  setTimeout(() => { if (S().onboarded) maybeMonthlyReport(); }, 2500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S().onboarded) maybeMonthlyReport(); });
  (async () => {
    if (!api) { handleJoinParam(); return; }
    try { user = await api.session(); } catch (e) { user = null; }
    if (!S().onboarded) openOnboarding();
    if (api.onAuth) api.onAuth(async (u, ev) => {
      if (ev === 'PASSWORD_RECOVERY') {
        const p = prompt('Escribe tu nueva contraseña (mínimo 6 caracteres)');
        if (p) {
          try {
            await api.updatePassword(p);
            user = u;
            const v = await loadVault();
            if (v) await wrapDek(p, unb64(v.dekRaw));
            else {
              if (!confirm('Tu respaldo en la nube estaba protegido con la contraseña anterior y no se puede abrir. Se reemplazará por los datos de este teléfono. ¿Continuar?')) return;
              await wrapDek(p, crypto.getRandomValues(new Uint8Array(32)));
              await api.putBackup(await sealBackup(personalData()));
            }
            toast('Contraseña actualizada');
            await syncNow(); await refreshGroups();
          } catch (err) { toast(errText(err)); }
        }
      }
      if (ev === 'SIGNED_OUT' && user) { user = null; renderAll(); }
    });
    renderAll();
    if (user) { await syncNow(); await refreshGroups(); enablePush(true); }
    handleJoinParam();
    const gq = new URLSearchParams(location.search).get('grupo');
    if (gq) { history.replaceState(null, '', location.pathname); if (groupById(gq)) { openGroupId = gq; showTab('shared'); } }
  })();
  setInterval(() => { if (user && !document.hidden && tab === 'shared') refreshGroups(); }, 30000);
  if (!S().onboarded && !api) openOnboarding();
  if (window.showNews) showNews({ isNew: !S().onboarded, actions: { bill: openBill } });
  $('#s-news').addEventListener('click', () => window.showNews && showNews({ all: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    ensureFixed(); render();
    if (user) { syncNow(); refreshGroups(); }
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  // para pruebas
  window.__delta = { parseText, parseMoney, guessCat, get state() { return state; } };
})();
