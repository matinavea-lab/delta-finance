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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // quién llama (su sesión de Delta Finance)
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: ud } = await admin.auth.getUser(token);
    const user = ud?.user;
    if (!user) return json({ error: "Sin sesión" }, 401);

    const { expense_id, action } = await req.json();
    const { data: e } = await admin.from("group_expenses").select("id, group_id, kind, description, amount, paid_by, split, deleted").eq("id", expense_id).maybeSingle();
    if (!e) return json({ error: "Gasto no encontrado" }, 404);
    const { data: members } = await admin.from("group_members").select("id, name, user_id").eq("group_id", e.group_id);
    const { data: g } = await admin.from("groups").select("name, created_by").eq("id", e.group_id).single();
    const me = (members || []).find((m) => m.user_id === user.id);
    if (!me && g?.created_by !== user.id) return json({ error: "No eres parte del grupo" }, 403);

    const others = (members || []).filter((m) => m.user_id && m.user_id !== user.id);
    if (!others.length) return json({ sent: 0 });
    const { data: subs } = await admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", others.map((m) => m.user_id));
    if (!subs?.length) return json({ sent: 0 });

    webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:avisos@matinavea-lab.github.io", Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);
    const who = me?.name || "Alguien";
    const desc = e.description || "un gasto";
    let sent = 0;
    for (const s of subs) {
      const target = others.find((m) => m.user_id === s.user_id);
      const share = target && e.split ? Number(e.split[target.id] || 0) : 0;
      let body: string;
      if (action === "borrado") body = `${who} borró "${desc}" (${money(e.amount)})`;
      else if (e.kind === "pago") body = share ? `${who} te pagó ${money(e.amount)}` : `${who} registró un pago de ${money(e.amount)}`;
      else body = `${who} ${action === "editado" ? "editó" : "agregó"} "${desc}" por ${money(e.amount)}${share ? ` · tu parte: ${money(share)}` : ""}`;
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: g?.name || "Delta Finance", body, tag: `${e.id}-${action}`, url: `./?grupo=${e.group_id}` }));
        sent++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("id", s.id); // teléfono que ya no existe
      }
    }
    return json({ sent });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
