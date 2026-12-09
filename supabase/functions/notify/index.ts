// Delta Finance — función "notify": avisa por push a los demás integrantes de un grupo
// cuando alguien agrega, edita o borra un gasto compartido.
// Se despliega en Supabase → Edge Functions con el nombre "notify".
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

// Clave de administrador: la antigua (service_role) o la nueva (sb_secret_…), según tenga el proyecto
function adminKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try { const all = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); const v = Object.values(all)[0]; if (v) return String(v); } catch (_) { /* sin claves nuevas */ }
  return "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const fail = (msg: string, status: number) => { console.error(`[notify] ${status} ${msg}`); return json({ error: msg }, status); };
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, adminKey(), { auth: { persistSession: false } });
    // quién llama (su sesión de Delta Finance)
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return fail("Falta la sesión (Authorization)", 401);
    const { data: ud, error: ue } = await admin.auth.getUser(token);
    const user = ud?.user;
    if (!user) return fail(`Sesión no válida: ${ue?.message || "sin usuario"}`, 401);

    const { expense_id, action } = await req.json();
    const { data: e, error: ee } = await admin.from("group_expenses").select("id, group_id, kind, description, amount, paid_by, split, deleted").eq("id", expense_id).maybeSingle();
    if (!e) return fail(`Gasto no encontrado (${expense_id}): ${ee?.message || "sin fila"}`, 404);
    const { data: members } = await admin.from("group_members").select("id, name, user_id").eq("group_id", e.group_id);
    const { data: g } = await admin.from("groups").select("name, created_by").eq("id", e.group_id).single();
    const me = (members || []).find((m) => m.user_id === user.id);
    if (!me && g?.created_by !== user.id) return fail("Quien llama no es parte del grupo", 403);

    const others = (members || []).filter((m) => m.user_id && m.user_id !== user.id);
    console.log(`[notify] grupo ${g?.name}: ${others.length} persona(s) para avisar`);
    if (!others.length) return json({ sent: 0, reason: "nadie más vinculado al grupo" });
    const { data: subs, error: se } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", others.map((m) => m.user_id));
    if (se) return fail(`No pude leer los teléfonos: ${se.message}`, 500);
    console.log(`[notify] ${subs?.length || 0} teléfono(s) con avisos activos`);
    if (!subs?.length) return json({ sent: 0, reason: "sin teléfonos con avisos activos" });

    webpush.setVapidDetails((Deno.env.get("VAPID_SUBJECT") || "mailto:avisos@example.com").trim(), Deno.env.get("VAPID_PUBLIC_KEY")!.trim(), Deno.env.get("VAPID_PRIVATE_KEY")!.trim());
    const who = me?.name || "Alguien";
    const desc = e.description || "un gasto";
    let sent = 0;
    const errors: string[] = [];
    for (const s of subs) {
      const target = others.find((m) => m.user_id === s.user_id);
      const share = target && e.split ? Number(e.split[target.id] || 0) : 0;
      let body: string;
      if (action === "borrado") body = `${who} borró "${desc}" (${money(e.amount)})`;
      else if (e.kind === "pago") body = share ? `${who} te pagó ${money(e.amount)}` : `${who} registró un pago de ${money(e.amount)}`;
      else body = `${who} ${action === "editado" ? "editó" : "agregó"} "${desc}" por ${money(e.amount)}${share ? ` · tu parte: ${money(share)}` : ""}`;
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: g?.name || "Delta Finance", body, tag: `${e.id}-${action}`, url: `./?grupo=${e.group_id}` }), { TTL: 86400, urgency: "high" });
        sent++;
      } catch (err) {
        const x = err as { statusCode?: number; body?: string; message?: string };
        errors.push(`${x.statusCode || ""} ${x.body || x.message || err}`);
        console.error(`[notify] envío falló: ${x.statusCode} ${x.body || x.message}`);
        if (x.statusCode === 404 || x.statusCode === 410) await admin.from("push_subscriptions").delete().eq("id", s.id); // teléfono que ya no existe
      }
    }
    console.log(`[notify] enviados ${sent}/${subs.length}`);
    return json({ sent, errors });
  } catch (err) {
    return fail(String(err), 500);
  }
});
