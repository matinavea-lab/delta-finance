// Novedades de cada actualización. Para agregar una: poner la nueva arriba de la lista, con fecha (id) más reciente.
(() => {
  const APP = 'Novedades de Phinance';
  const SEEN = 'delta-news-seen';
  const NEWS = [
    { id: '2026-12-21d', title: 'Cobros más claros y varias cuentas', items: [
      ['Enviar cobros, aparte', 'Al dividir una boleta, bajo el detalle aparece un bloque "Enviar cobros" bien marcado, para no confundirlo con el resumen.'],
      ['Resumen para el grupo de amigos', 'Además del mensaje a cada persona, puedes mandar a tu grupo de WhatsApp un solo mensaje con lo de todos.'],
      ['Varias cuentas para transferirte', 'En Perfil → Cuentas y cobros guarda todas tus cuentas y cópialas con un toque. Al enviar cobros eliges a cuál te transfieren.'],
    ] },
    { id: '2026-12-21c', title: 'Inicio más claro, reporte mensual y perfil nuevo', items: [
      ['Montos ocultos', 'El primer recuadro de Inicio parte con los montos ocultos. Toca el ojo para verlos: se vuelven a ocultar solos al minuto.'],
      ['Gráfico por día, semana o mes', 'El gráfico de gasto cambia entre día, semana y mes en el mismo recuadro, con tu límite marcado.'],
      ['Gastos por categoría', 'Cada categoría muestra lo gastado, su límite y el % usado; si te pasas, verás 100 % y cuánto te pasaste. Más abajo, aparte, tus gastos por banco y tarjeta.'],
      ['Menos ruido', 'Los límites diario, semanal y mensual quedan en una franja más discreta y se quitó "Últimos movimientos": todo está en Movimientos.'],
      ['Gastos fijos con medio de pago', 'Al crear un gasto fijo eliges si sale de tu cuenta corriente, débito o tarjeta de crédito, y cada mes se registra con ese medio.'],
      ['Reporte mensual', 'Cuando cierra tu mes aparece un reporte del mes anterior: en qué se te fue la plata, cuánto ahorraste y si tu sistema de gastos va sano. También está en Perfil → Reporte mensual.'],
      ['Tu perfil, más ordenado', 'Al tocar tu inicial arriba se abre una cinta a la derecha con todas las secciones. Toca una para abrir solo esa; con "‹ Perfil" vuelves a la lista.'],
    ] },
    { id: '2026-12-21b', title: 'Resumen por WhatsApp y borrar grupos', items: [
      ['Enviar resumen', 'Dentro de un grupo, junto a "Cómo quedar a mano", toca Enviar resumen: se arma una imagen con quién le paga a quién, lista para WhatsApp.'],
      ['Para quienes no tienen la app', 'Así todos saben cuánto deben, aunque no estén en el grupo de Phinance.'],
      ['Mantén presionado un grupo', 'Si tú lo creaste, puedes eliminarlo para todos. Si no, puedes salir de él sin borrar nada a los demás.'],
    ] },
    { id: '2026-12-21', title: 'Grupos: boletas, foto y total', items: [
      ['Boleta en el grupo', 'Dentro de un grupo, toca Boleta o + → Escanear boleta. Aparecen todos los del grupo: desmarca a quien no estuvo y asigna los ítems.'],
      ['Alguien más en la mesa', 'Si estaba alguien que no es del grupo, agrégalo ahí mismo: se suma al grupo como persona aún no invitada.'],
      ['Un solo gasto', 'La boleta queda como un gasto del grupo con la parte exacta de cada uno, propina incluida, y las cuentas se ajustan solas.'],
      ['Total del grupo', 'Bajo tu saldo ves cuánto han gastado en total y cuántos gastos llevan.'],
      ['Foto del grupo', 'En Editar puedes ponerle una foto al grupo. Cualquiera del grupo puede cambiarla.'],
    ] },
    { id: '2026-12-13', title: 'Tarjetas, bancos y cuotas', items: [
      ['Tus medios de pago', 'En Perfil → Medios de pago agrega tus tarjetas de crédito y débito, efectivo o transferencia, con su banco.'],
      ['Con qué pagaste', 'Al registrar un gasto eliges el medio de pago. Los gastos antiguos puedes asignarlos cuando quieras editándolos.'],
      ['Compras en cuotas', 'Con tarjeta de crédito indica las cuotas (y el valor cuota si tiene interés). Cada mes cuenta solo la cuota de ese mes.'],
      ['Día de facturación y cupo', 'Si los indicas en la tarjeta, las cuotas caen en el estado de cuenta correcto y ves tu cupo disponible aproximado.'],
      ['Por banco y tarjeta', 'En Inicio ves cuánto gastaste con cada tarjeta y banco, y cuánto debes en cuotas. Toca una tarjeta para ver su detalle.'],
      ['Al pegar la notificación', 'Phinance reconoce la tarjeta por los últimos 4 dígitos o el banco, y las cuotas si el texto las menciona.'],
    ] },
    { id: '2026-12-11b', title: 'Ajustes ahora es Perfil', items: [
      ['Tu perfil arriba a la derecha', 'Donde estaba la ruedita ahora aparece tu inicial. Ahí está todo lo que antes era Ajustes.'],
      ['Más ordenado', 'Secciones claras: Cuenta, Preferencias, Tema, Privacidad y seguridad, Datos y respaldo, y Acerca de Phinance.'],
    ] },
    { id: '2026-12-10', title: 'Ícono nuevo para Phinance', items: [
      ['Nuevo diseño', 'El clasto entre líneas de foliación ahora lleva arriba un símbolo de lo que hace la app.'],
      ['Ícono en tu pantalla de inicio', 'Para verlo, borra el ícono antiguo (tus datos no se borran) y vuelve a agregarlo desde Safari: Compartir → Agregar a Inicio.'],
    ] },
    { id: '2026-12-09c', title: 'Delta Finance ahora se llama Phinance', items: [
      ['Nuevo nombre, misma app', 'Tus datos, tu cuenta y tu link siguen iguales. Solo cambian el nombre y el ícono, ahora con el clasto φ.'],
      ['Ícono en tu pantalla de inicio', 'Para ver el nombre y el ícono nuevos, borra el ícono antiguo (no se borran tus datos) y vuelve a agregarlo desde Safari: Compartir → Agregar a Inicio.'],
      ['Atajo de Apple Pay', 'Si usas el atajo que copia "Delta: $…", sigue funcionando igual.'],
    ] },
    { id: '2026-12-09b', title: 'Las boletas ahora se leen con IA', action: { label: 'Escanear una boleta', run: 'bill' }, items: [
      ['Lectura mucho más precisa', 'Al escanear, una IA lee la boleta como una persona: separa cada ítem con su precio, la propina, el total y el nombre del local.'],
      ['Cantidades bien divididas', 'Si dice "2 x Schop", quedan dos ítems para asignar a personas distintas.'],
      ['Necesita tu cuenta', 'Funciona con la sesión iniciada. Sin cuenta o sin internet se usa el lector del teléfono, que también mejoró.'],
      ['Siempre editable', 'Revisa nombres y precios antes de cobrar; si algo no cuadra con el total impreso, te avisa.'],
    ] },
    { id: '2026-12-09', title: 'Divide la cuenta de una salida en segundos', action: { label: 'Probar ahora', run: 'bill' }, items: [
      ['Botón Boleta', 'Está sobre el + en Inicio y Movimientos.'],
      ['Escanea la boleta', 'Saca una foto y se llenan los ítems, precios, total y propina. Todo queda editable.'],
      ['Asigna y cobra por WhatsApp', 'Toca quién consumió cada ítem; la propina se reparte sola. Cada uno recibe su cuenta aunque no tenga Phinance.'],
      ['Te deben', 'En Inicio ves los cobros pendientes y marcas cuando te pagan. Pon tus datos de transferencia en Ajustes → Cobros.'],
    ] },
  ];
  // ---------- Novedades: ventana al abrir la app después de una actualización ----------
  const CSS = `
.news-dlg { border: 0; padding: 0; background: transparent; max-width: min(420px, calc(100vw - 32px)); width: 100%; color: var(--text, #eee); }
.news-dlg::backdrop { background: rgba(0,0,0,.55); backdrop-filter: blur(2px); }
.news-card { position: relative; background: var(--surface-hi, var(--surface, #1c1c1c)); border: 1px solid var(--line, rgba(255,255,255,.08)); border-radius: 24px; padding: 22px 20px 18px; box-shadow: 0 24px 60px rgba(0,0,0,.45); font-family: inherit; }
.news-x { position: absolute; top: 12px; right: 12px; width: 34px; height: 34px; border-radius: 50%; border: 0; background: var(--surface-2, rgba(127,127,127,.18)); color: var(--text, #eee); font: 400 20px/1 system-ui, sans-serif; }
.news-tag { font-size: 13px; color: var(--accent, var(--muted, #999)); font-weight: 600; margin: 0 40px 6px 0; }
.news-card h2 { font-size: 21px; line-height: 1.25; margin: 0 40px 14px 0; font-weight: 700; }
.news-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.news-list li { display: grid; grid-template-columns: 10px 1fr; gap: 10px; font-size: 15px; line-height: 1.4; }
.news-list li::before { content: ''; width: 8px; height: 8px; border-radius: 50%; margin-top: 7px; background: var(--accent, currentColor); }
.news-list b { display: block; font-weight: 600; }
.news-list span { color: var(--muted, #aaa); font-size: 14px; }
.news-more { margin: 14px 0 0; font-size: 13px; color: var(--muted, #aaa); }
.news-x:focus:not(:focus-visible) { outline: none; }
.news-acts { display: flex; gap: 8px; margin-top: 18px; }
.news-acts button { flex: 1; border: 0; border-radius: 99px; padding: 12px 16px; font: inherit; font-weight: 600; background: var(--surface-2, rgba(127,127,127,.18)); color: var(--text, #eee); }
.news-acts .pri { background: var(--active, var(--accent, #fff)); color: var(--on-active, var(--on-accent, #000)); }`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getSeen = () => { try { return localStorage.getItem(SEEN) || ''; } catch (e) { return ''; } };
  const setSeen = (id) => { try { localStorage.setItem(SEEN, id); } catch (e) {} };
  const fmt = (id) => { const [y, m, d] = id.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' }); };
  function open(list, actions, all) {
    if (!document.getElementById('news-css')) { const st = document.createElement('style'); st.id = 'news-css'; st.textContent = CSS; document.head.appendChild(st); }
    let dlg = document.getElementById('news-dlg');
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'news-dlg'; dlg.className = 'news-dlg'; document.body.appendChild(dlg); }
    const n = list[0], act = !all && n.action && actions[n.action.run] ? n.action : null;
    const body = (e) => `<ul class="news-list">${e.items.map(([t, d]) => `<li><div><b>${esc(t)}</b><span>${esc(d)}</span></div></li>`).join('')}</ul>`;
    dlg.innerHTML = `<div class="news-card" role="document">
      <button class="news-x" type="button" aria-label="Cerrar">×</button>
      <p class="news-tag">${all ? 'Novedades' : `Nuevo · ${fmt(n.id)}`}</p>
      <h2>${esc(all ? APP : n.title)}</h2>
      ${all ? list.map((e) => `<p class="news-tag" style="margin-top:14px">${fmt(e.id)} · ${esc(e.title)}</p>${body(e)}`).join('') : body(n)}
      ${!all && list.length > 1 ? `<p class="news-more">Y ${list.length - 1} ${list.length === 2 ? 'novedad anterior' : 'novedades anteriores'} que no habías visto.</p>` : ''}
      <div class="news-acts">${act ? `<button type="button" class="pri" data-go>${esc(act.label)}</button><button type="button" data-ok>Entendido</button>` : '<button type="button" class="pri" data-ok>Entendido</button>'}</div>
    </div>`;
    const close = () => { setSeen(NEWS[0].id); dlg.close(); };
    dlg.querySelector('.news-x').addEventListener('click', close);
    dlg.querySelector('[data-ok]').addEventListener('click', close);
    const g = dlg.querySelector('[data-go]'); if (g) g.addEventListener('click', () => { close(); setTimeout(() => actions[act.run](), 60); });
    dlg.addEventListener('cancel', () => setSeen(NEWS[0].id));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    if (!dlg.open) dlg.showModal();
  }
  // isNew: quien recién instala no necesita novedades (ya ve la bienvenida)
  window.showNews = ({ isNew = false, actions = {}, all = false } = {}) => {
    if (!NEWS.length) return;
    if (all) { open(NEWS, actions, true); return; }
    if (isNew) { setSeen(NEWS[0].id); return; }
    const seen = getSeen();
    const fresh = NEWS.filter((e) => e.id > seen);
    if (!fresh.length) return;
    const tryOpen = (n = 0) => {
      if (document.querySelector('dialog[open]:not(#news-dlg)')) { if (n < 20) setTimeout(() => tryOpen(n + 1), 1500); return; }
      open(fresh.slice(0, 3), actions, false);
    };
    setTimeout(tryOpen, 900);
  };
})();
