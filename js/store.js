// Хранилище: Supabase (если настроен) или демо-режим в localStorage.
// Права (группы, доступ к шаблонам) в Supabase проверяются на сервере правилами RLS из supabase/schema.sql.
window.Store = (() => {
  const cfg = window.HBA_CONFIG || {};
  const demo = !(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  const PROFILE_FIELDS = ["full_name", "passport", "phone", "discord", "signature", "passport_link"];
  const pick = (p) => Object.fromEntries(PROFILE_FIELDS.filter((k) => k in p).map((k) => [k, p[k]]));
  const slug = (s) => s.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9а-яё_-]/gi, "");
  const DEFAULT_GROUPS = [
    { id: "admin", name: "Admin", name_ru: "Администратор", level: 100 },
    { id: "head", name: "Head of the Bar Association", name_ru: "Глава Коллегии Адвокатов", level: 80 },
    { id: "deputy", name: "Deputy Head of the Bar Association", name_ru: "Заместитель Главы Коллегии Адвокатов", level: 60 },
    { id: "lawyer", name: "Lawyer", name_ru: "Адвокат", level: 10 },
  ];

  if (!demo) {
    const sb = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { flowType: "pkce" } });
    const ok = ({ data, error }) => {
      if (error) throw new Error(/row-level security|permission denied/i.test(error.message) ? "Недостаточно прав" : error.message);
      return data;
    };
    const uid = async () => (await sb.auth.getSession()).data.session?.user.id;
    return {
      demo,
      async user() { const { data } = await sb.auth.getSession(); return data.session?.user || null; },
      // ник Discord из данных входа (для подстановки в личный кабинет)
      async discordNick() {
        const m = (await sb.auth.getSession()).data.session?.user.user_metadata || {};
        return String(m.user_name || m.preferred_username || m.full_name || m.name || m.username || "").replace(/#0$/, "");
      },
      // Вход через Discord: Supabase перенаправит на Discord и обратно на этот сайт
      async signInDiscord() {
        ok(await sb.auth.signInWithOAuth({ provider: "discord", options: { redirectTo: location.href.split("#")[0] } }));
      },
      async signOut() { await sb.auth.signOut(); },
      async getProfile() { return ok(await sb.from("profiles").select("*").eq("id", await uid()).single()); },
      async saveProfile(p) { ok(await sb.from("profiles").update(pick(p)).eq("id", await uid())); },

      async listGroups() { return ok(await sb.from("groups").select("id,name,name_ru,level").order("level", { ascending: false })); },
      async addGroup(name, nameRu, level) { ok(await sb.from("groups").insert({ id: slug(name), name: name.trim(), name_ru: nameRu.trim(), level: +level })); },
      async updateGroup(id, name, nameRu, level) { ok(await sb.from("groups").update({ name: name.trim(), name_ru: nameRu.trim(), level: +level }).eq("id", id)); },
      async deleteGroup(id) {
        const r = await sb.from("groups").delete().eq("id", id);
        if (r.error && /foreign key/i.test(r.error.message)) throw new Error("В группе есть пользователи или она указана для шаблона");
        ok(r);
      },
      async listUsers() { return ok(await sb.from("profiles").select("id,username,full_name,group_id,created_at").order("created_at")); },
      async setUserGroup(id, group) { ok(await sb.rpc("set_user_group", { target: id, new_group: group })); },
      async getTemplateAccess() {
        return Object.fromEntries(ok(await sb.from("template_access").select("*")).map((r) => [r.template_id, r.min_group]));
      },
      async setTemplateAccess(template, group) {
        if (!group) ok(await sb.from("template_access").delete().eq("template_id", template));
        else ok(await sb.from("template_access").upsert({ template_id: template, min_group: group }));
      },

      async listDocs() { return ok(await sb.from("documents").select("id,template,title,created_at,forum:data->>_forum").order("id", { ascending: false })); },
      // документы одного шаблона вместе с данными (для подстановки, например, из договора)
      async listDocsData(template) { return ok(await sb.from("documents").select("id,title,data,created_at").eq("template", template).order("id", { ascending: false })); },
      async getDoc(id) { return ok(await sb.from("documents").select("*").eq("id", id).single()); },
      async saveDoc(template, title, data) { return ok(await sb.from("documents").insert({ template, title, data }).select("id").single()).id; },
      async updateDoc(id, title, data) { ok(await sb.from("documents").update({ title, data, updated_at: new Date().toISOString() }).eq("id", id).select("id").single()); },
      async deleteDoc(id) { ok(await sb.from("documents").delete().eq("id", id)); },
    };
  }

  // ---------- демо-режим: те же правила, но всё в этом браузере ----------
  const load = () => {
    const db = JSON.parse(localStorage.getItem("hba-demo") || '{"users":{},"docs":[],"seq":0}');
    if (!db.groups || db.groups.some((g) => g.id === "hba-high")) { // первая загрузка или старая версия демо
      db.groups = DEFAULT_GROUPS.slice();
      Object.values(db.users || {}).forEach((u) => { if (u.profile.group_id === "hba-high") u.profile.group_id = "deputy"; });
      delete db.access;
    }
    if (!db.access) {
      db.access = {};
      Object.values(HBA.templates).forEach((t) => { if (t.defaultMinGroup) db.access[t.id] = t.defaultMinGroup; });
    }
    return db;
  };
  const save = (db) => localStorage.setItem("hba-demo", JSON.stringify(db));
  const me = () => localStorage.getItem("hba-demo-user");
  const level = (db, gid) => (db.groups.find((g) => g.id === gid) || { level: 0 }).level;
  const isAdmin = (db) => db.users[me()]?.profile.group_id === "admin";
  const needAdmin = (db) => { if (!isAdmin(db)) throw new Error("Недостаточно прав"); };
  return {
    demo,
    async user() { const u = me(); return u && load().users[u] ? { id: u, username: u } : null; },
    async discordNick() { return me() || ""; },
    // демо: вместо настоящего Discord просто спрашиваем ник
    async signInDiscord(nick) {
      const db = load(), u = String(nick || "").trim().toLowerCase();
      if (!u) throw new Error("Введите ник Discord");
      if (!db.users[u]) {
        const hasAdmin = Object.values(db.users).some((x) => x.profile.group_id === "admin");
        db.users[u] = { profile: { id: u, username: u, discord: u, title: "Адвокат", group_id: hasAdmin ? "lawyer" : "admin", created_at: new Date().toISOString() } };
        save(db);
      }
      localStorage.setItem("hba-demo-user", u);
    },
    async signOut() { localStorage.removeItem("hba-demo-user"); },
    async getProfile() { return Object.assign({ title: "Адвокат", group_id: "lawyer" }, load().users[me()].profile); },
    async saveProfile(p) { const db = load(); Object.assign(db.users[me()].profile, pick(p)); save(db); },

    async listGroups() { return load().groups.slice().sort((a, b) => b.level - a.level); },
    async addGroup(name, nameRu, lvl) {
      const db = load(); needAdmin(db); const id = slug(name);
      if (!id || db.groups.some((g) => g.id === id)) throw new Error("Такая группа уже есть");
      db.groups.push({ id, name: name.trim(), name_ru: nameRu.trim(), level: +lvl }); save(db);
    },
    async updateGroup(id, name, nameRu, lvl) { const db = load(); needAdmin(db); Object.assign(db.groups.find((g) => g.id === id), { name: name.trim(), name_ru: nameRu.trim(), level: +lvl }); save(db); },
    async deleteGroup(id) {
      const db = load(); needAdmin(db);
      if (id === "admin") throw new Error("Группу admin удалить нельзя");
      if (Object.values(db.users).some((u) => u.profile.group_id === id) || Object.values(db.access).includes(id))
        throw new Error("В группе есть пользователи или она указана для шаблона");
      db.groups = db.groups.filter((g) => g.id !== id); save(db);
    },
    async listUsers() { const db = load(); needAdmin(db); return Object.values(db.users).map((u) => u.profile); },
    async setUserGroup(id, group) {
      const db = load(); needAdmin(db);
      const admins = Object.values(db.users).filter((u) => u.profile.group_id === "admin");
      if (group !== "admin" && db.users[id].profile.group_id === "admin" && admins.length <= 1) throw new Error("Нельзя убрать последнего admin");
      db.users[id].profile.group_id = group; save(db);
    },
    async getTemplateAccess() { return load().access; },
    async setTemplateAccess(template, group) { const db = load(); needAdmin(db); if (group) db.access[template] = group; else delete db.access[template]; save(db); },

    async listDocs() { return load().docs.filter((d) => d.user_id === me()).sort((a, b) => b.id - a.id).map((d) => ({ ...d, forum: d.data?._forum || null })); },
    async listDocsData(template) { return load().docs.filter((d) => d.user_id === me() && d.template === template).sort((a, b) => b.id - a.id); },
    async getDoc(id) { const d = load().docs.find((x) => x.id === +id && x.user_id === me()); if (!d) throw new Error("Документ не найден"); return d; },
    async saveDoc(template, title, data) {
      const db = load();
      if (level(db, db.access[template]) > level(db, db.users[me()].profile.group_id)) throw new Error("Недостаточно прав");
      const id = ++db.seq;
      db.docs.push({ id, user_id: me(), template, title, data, created_at: new Date().toISOString() }); save(db); return id;
    },
    async updateDoc(id, title, data) {
      const db = load(), d = db.docs.find((x) => x.id === +id && x.user_id === me());
      if (!d) throw new Error("Документ не найден");
      if (level(db, db.access[d.template]) > level(db, db.users[me()].profile.group_id)) throw new Error("Недостаточно прав");
      Object.assign(d, { title, data, updated_at: new Date().toISOString() }); save(db);
    },
    async deleteDoc(id) { const db = load(); db.docs = db.docs.filter((d) => !(d.id === +id && d.user_id === me())); save(db); },
  };
})();
