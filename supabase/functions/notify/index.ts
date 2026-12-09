// Delta Finance y Sigma Fit — función de avisos push:
// gastos compartidos (Delta), comunidad (Sigma) y avisos programados del pomodoro (Phi).
// Funciona con la sesión de quien llama (sin clave de administrador): las reglas RLS y la
// función push_targets() de la base de datos deciden qué puede ver.
// Secretos necesarios: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:tu-correo).
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const money = (n: number) => "$" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const fail = (msg: string, status: number) => { console.error(`[notify] ${status} ${msg}`); return json({ error: msg }, status); };
  try {
    // ---- Avisos programados (pomodoro de Phi): los llama la tarea de cada minuto ----
    const peek = await req.clone().json().catch(() => ({}));
    if (peek && peek.type === "cron") {
      const key = req.headers.get("apikey") || "";
      const db0 = createClient(Deno.env.get("SUPABASE_URL")!, key, { auth: { persistSession: false } });
      const { data: due, error: de } = await db0.rpc("due_pushes", { secret: peek.secret });
      if (de) return fail(`Avisos programados: ${de.message}`, 401);
      if (!due?.length) return json({ sent: 0 });
      webpush.setVapidDetails((Deno.env.get("VAPID_SUBJECT") || "mailto:avisos@example.com").trim(), (Deno.env.get("VAPID_PUBLIC_KEY") || "").trim(), (Deno.env.get("VAPID_PRIVATE_KEY") || "").trim());
      let sent = 0;
      for (const d of due) {
        try { await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth_key } }, JSON.stringify({ title: d.title, body: d.body, tag: d.tag, url: "./" }), { TTL: 600, urgency: "high" }); sent++; }
        catch (_) { /* teléfono no disponible */ }
      }
      return json({ sent });
    }

    const auth = req.headers.get("Authorization") || "";
    const apikey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
    if (!auth) return fail("Falta la sesión (Authorization)", 401);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, apikey, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: ud, error: ue } = await db.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
    const user = ud?.user;
    if (!user) return fail(`Sesión no válida: ${ue?.message || "sin usuario"}`, 401);

    const payload = await req.json();
    webpush.setVapidDetails((Deno.env.get("VAPID_SUBJECT") || "mailto:avisos@example.com").trim(), (Deno.env.get("VAPID_PUBLIC_KEY") || "").trim(), (Deno.env.get("VAPID_PRIVATE_KEY") || "").trim());

    // ---- Sigma Fit: avisos de la comunidad (seguir, me gusta, comentario, copia) ----
    if (payload.type === "social") {
      const { target, kind, ref, text } = payload;
      const { data: subs, error: se } = await db.rpc("social_targets", { target, kind, ref: ref || null });
      if (se) return fail(`No pude leer los teléfonos: ${se.message}`, 500);
      if (!subs?.length) return json({ sent: 0 });
      const { data: who } = await db.from("profiles").select("username").eq("user_id", user.id).maybeSingle();
      const { data: post } = ref ? await db.from("posts").select("title, routine").eq("id", ref).maybeSingle() : { data: null };
      const rec = post?.routine?.kind === "receta", noun = rec ? "receta" : "rutina";
      const at = who?.username ? `@${who.username}` : "Alguien", t = post?.title ? `«${post.title}»` : `tu ${noun}`;
      const body = kind === "follow" ? `${at} empezó a seguirte`
        : kind === "like" ? `A ${at} le gustó tu ${noun} ${t}`
        : kind === "comment" ? `${at} comentó ${t}${text ? `: ${String(text).slice(0, 80)}` : ""}`
        : rec ? `${at} guardó tu receta ${t}` : `${at} copió tu rutina ${t}`;
      let sent = 0;
      for (const s of subs) {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth_key } }, JSON.stringify({ title: "Sigma Fit", body, tag: `${kind}-${ref || user.id}`, url: kind === "follow" ? `./?perfil=${user.id}` : `./?comunidad=1` }), { TTL: 86400 }); sent++; }
        catch (err) { const x = err as { statusCode?: number }; if (x.statusCode === 404 || x.statusCode === 410) await db.rpc("drop_push", { sid: s.sub_id }); }
      }
      return json({ sent });
    }

    // ---- Delta Finance: gastos compartidos ----
    const { expense_id, action } = payload;
    const { data: e, error: ee } = await db.from("group_expenses").select("id, group_id, kind, description, amount, paid_by, split").eq("id", expense_id).maybeSingle();
    if (!e) return fail(`Gasto no encontrado: ${ee?.message || "no eres parte del grupo o no existe"}`, 404);
    const { data: g } = await db.from("groups").select("name").eq("id", e.group_id).maybeSingle();
    const { data: me } = await db.from("group_members").select("name").eq("group_id", e.group_id).eq("user_id", user.id).maybeSingle();
    const { data: subs, error: se } = await db.rpc("push_targets", { eid: e.id });
    if (se) return fail(`No pude leer los teléfonos: ${se.message}`, 500);
    console.log(`[notify] ${g?.name}: ${subs?.length || 0} teléfono(s) para avisar`);
    if (!subs?.length) return json({ sent: 0, reason: "nadie más del grupo tiene los avisos activados" });

    const who = me?.name || "Alguien", desc = e.description || "un gasto";
    let sent = 0;
    const errors: string[] = [];
    for (const s of subs) {
      const share = e.split ? Number(e.split[s.member_id] || 0) : 0;
      let body: string;
      if (action === "borrado") body = `${who} borró "${desc}" (${money(e.amount)})`;
      else if (e.kind === "pago") body = share ? `${who} te pagó ${money(e.amount)}` : `${who} registró un pago de ${money(e.amount)}`;
      else body = `${who} ${action === "editado" ? "editó" : "agregó"} "${desc}" por ${money(e.amount)}${share ? ` · tu parte: ${money(share)}` : ""}`;
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth_key } }, JSON.stringify({ title: g?.name || "Delta Finance", body, tag: `${e.id}-${action}`, url: `./?grupo=${e.group_id}` }), { TTL: 86400, urgency: "high" });
        sent++;
      } catch (err) {
        const x = err as { statusCode?: number; body?: string; message?: string };
        errors.push(`${x.statusCode || ""} ${x.body || x.message || err}`.trim());
        console.error(`[notify] envío falló: ${x.statusCode} ${x.body || x.message}`);
        if (x.statusCode === 404 || x.statusCode === 410) await db.rpc("drop_push", { sid: s.sub_id });
      }
    }
    return json({ sent, errors });
  } catch (err) {
    return fail(String(err), 500);
  }
});
