// Servidor simulado para pruebas (misma interfaz que la de Supabase en app.js). No se carga en producción.
(() => {
  const K = 'mockdb', SK = 'mock-session';
  const db = () => JSON.parse(localStorage.getItem(K) || '{"users":{},"backups":{},"groups":[],"members":[],"expenses":[]}');
  const put = (d) => localStorage.setItem(K, JSON.stringify(d));
  const me = () => JSON.parse(localStorage.getItem(SK) || 'null');
  const id = () => crypto.randomUUID();
  const isMember = (d, gid, uid) => d.members.some((m) => m.group_id === gid && m.user_id === uid) || d.groups.some((g) => g.id === gid && g.created_by === uid);
  const delay = () => new Promise((r) => setTimeout(r, 30));
  window.DELTA_MOCK = {
    async session() { return me(); },
    async signUp(email, password, name) {
      await delay(); const d = db();
      if (d.users[email]) throw new Error('User already registered');
      if (password.length < 6) throw new Error('Password should be at least 6 characters');
      const u = { id: id(), email, name }; d.users[email] = { ...u, password }; put(d);
      localStorage.setItem(SK, JSON.stringify(u)); return { user: u, needsConfirm: false };
    },
    async signIn(email, password) {
      await delay(); const u = db().users[email];
      if (!u || u.password !== password) throw new Error('Invalid login credentials');
      const s = { id: u.id, email, name: u.name }; localStorage.setItem(SK, JSON.stringify(s)); return s;
    },
    async signOut() { localStorage.removeItem(SK); },
    async resetPassword() {},
    async updatePassword() {},
    async getBackup() { const d = db(); return d.backups[me().id] || null; },
    async putBackup(data) { const d = db(); d.backups[me().id] = { data, updated_at: new Date().toISOString() }; put(d); },
    async listGroups() {
      await delay(); const d = db(), u = me().id;
      return d.groups.filter((g) => isMember(d, g.id, u)).map((g) => ({ ...g, members: d.members.filter((m) => m.group_id === g.id), expenses: d.expenses.filter((e) => e.group_id === g.id) }));
    },
    async createGroup(g, names, myName) {
      const d = db(), gid = id(), u = me().id;
      d.groups.push({ id: gid, name: g.name, kind: g.kind, invite_code: Math.random().toString(16).slice(2, 10), created_by: u, created_at: new Date().toISOString() });
      [{ name: myName, user_id: u }].concat(names.map((n) => ({ name: n, user_id: null }))).forEach((m, i) => d.members.push({ id: id(), group_id: gid, created_at: new Date(Date.now() + i).toISOString(), ...m }));
      put(d); return gid;
    },
    async updateGroup(gid, patch) { const d = db(); Object.assign(d.groups.find((g) => g.id === gid), patch); put(d); },
    async addMembers(gid, names) { const d = db(), out = []; names.forEach((n) => { const m = { id: id(), group_id: gid, name: n, user_id: null, created_at: new Date().toISOString() }; d.members.push(m); out.push({ id: m.id, name: n }); }); put(d); return out; },
    async renameMember(mid, name) { const d = db(); d.members.find((m) => m.id === mid).name = name; put(d); },
    async deleteMember(mid) { const d = db(); d.members = d.members.filter((m) => m.id !== mid); put(d); },
    async getInvite(code) {
      const d = db(), g = d.groups.find((x) => x.invite_code === code); if (!g) return null;
      return { id: g.id, name: g.name, kind: g.kind, already: d.members.some((m) => m.group_id === g.id && m.user_id === me().id), members: d.members.filter((m) => m.group_id === g.id).map((m) => ({ id: m.id, name: m.name, claimed: !!m.user_id })) };
    },
    async joinGroup(code, member, newName) {
      const d = db(), g = d.groups.find((x) => x.invite_code === code); if (!g) throw new Error('Código no válido');
      if (member) { const m = d.members.find((x) => x.id === member && x.group_id === g.id); if (!m || m.user_id) throw new Error('Ese nombre ya fue tomado por otra persona'); m.user_id = me().id; }
      else d.members.push({ id: id(), group_id: g.id, name: newName, user_id: me().id, created_at: new Date().toISOString() });
      put(d); return g.id;
    },
    async deleteAccount() {
      const d = db(), u = me().id;
      d.groups.forEach((g) => { if (g.created_by === u) { const h = d.members.find((m) => m.group_id === g.id && m.user_id && m.user_id !== u); if (h) g.created_by = h.user_id; else g.deleted = true; } });
      d.groups = d.groups.filter((g) => !g.deleted);
      d.members.forEach((m) => { if (m.user_id === u) m.user_id = null; });
      delete d.backups[u]; Object.keys(d.users).forEach((e) => { if (d.users[e].id === u) delete d.users[e]; });
      put(d); localStorage.removeItem(SK);
    },
    async deleteGroup(gid) { const d = db(); d.groups = d.groups.filter((g) => g.id !== gid); d.members = d.members.filter((m) => m.group_id !== gid); d.expenses = d.expenses.filter((e) => e.group_id !== gid); put(d); },
    async leaveGroup(gid) { const d = db(); d.members.forEach((m) => { if (m.group_id === gid && m.user_id === me().id) m.user_id = null; }); put(d); },
    async saveExpense(e) {
      const d = db(); if (!isMember(d, e.group_id, me().id)) throw new Error('RLS');
      const i = d.expenses.findIndex((x) => x.id === e.id); const row = { ...e, updated_at: new Date().toISOString() };
      if (i >= 0) d.expenses[i] = { ...d.expenses[i], ...row }; else d.expenses.push(row); put(d);
    },
  };
})();
