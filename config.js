// Conexión al servidor de Delta Finance (Supabase).
// La clave "publishable" es pública por diseño: la seguridad la dan las reglas (RLS) del servidor.
window.DELTA_CONFIG = {
  supabaseUrl: 'https://vlkozhwajjfdrqrermzt.supabase.co',
  supabaseKey: 'sb_publishable_GOLZZ8gigevPvxHzzG081g_oUQZpNnQ',
  // clave pública para avisos push (la privada vive solo en Supabase)
  // nombre (slug) de la función de avisos en Supabase → Edge Functions
  notifyFunction: 'quick-handler',
  vapidPublicKey: 'BIHNsdFPlGK5jNIAM1mQdDu9pp3nPPGSztA1lMDX_zNcZFzTXnENQb7mEVSVaaEpvLBzHnxDHa5oVdQj_ZOTM7E',
};
