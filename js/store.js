// Хранилище: Supabase (если настроен) или демо-режим в localStorage.
// Права (группы, доступ к шаблонам) в Supabase проверяются на сервере правилами RLS из supabase/schema.sql.
window.Store = (() => {
  const cfg = window.HBA_CONFIG || {};
  const demo = !(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  const PROFILE_FIELDS = ["full_name", "passport", "phone", "discord", "signature", "passport_link"];
  const pick = (p) => Object.fromEntries(PROFILE_FIELDS.filter((k) => k in p).map((k) => [k, p[k]]));
  // вход по логину: Supabase Auth работает с email, поэтому логин превращается в служебный адрес login@<домен>.
  // Писем на него не отправляется (в Supabase выключено подтверждение email).
  const LOGIN_DOMAIN = cfg.LOGIN_EMAIL_DOMAIN || "hba.shalostx.com";
  const normLogin = (l) => {
    const x = String(l || "").trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(x)) throw new Error("Логин: 3–32 символа, латинские буквы, цифры, точка, _ или -");
    return x;
  };
  const checkPass = (p) => { if (String(p || "").length < 6) throw new Error("Пароль должен быть не короче 6 символов"); };
  const slug = (s) => s.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9а-яё_-]/gi, "");
  const DEFAULT_GROUPS = [
    { id: "admin", name: "Admin", name_ru: "Администратор", level: 100 },
    { id: "head", name: "Head of the Bar Association", name_ru: "Глава Коллегии Адвокатов", level: 80 },
    { id: "deputy", name: "Deputy Head of the Bar Association", name_ru: "Заместитель Главы Коллегии Адвокатов", level: 60 },
    { id: "senior", name: "Senior Lawyer", name_ru: "Старший Адвокат", level: 30 },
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
      async discordNick() { return ""; },
      // вход по логину и паролю
      async signIn(login, password) {
        const r = await sb.auth.signInWithPassword({ email: `${normLogin(login)}@${LOGIN_DOMAIN}`, password });
        if (r.error) throw new Error(/invalid login credentials/i.test(r.error.message) ? "Неверный логин или пароль" : r.error.message);
      },
      // регистрация только по коду приглашения (код проверяется ещё раз на сервере при создании аккаунта)
      async signUp(login, password, code) {
        const lg = normLogin(login); checkPass(password);
        code = String(code || "").trim().toUpperCase();
        if (code && !ok(await sb.rpc("check_invite", { c: code }))) throw new Error("Код приглашения неверный или уже использован");
        const r = await sb.auth.signUp({ email: `${lg}@${LOGIN_DOMAIN}`, password, options: { data: { login: lg, invite: code } } });
        if (r.error) {
          const m = r.error.message;
          if (/already registered|already exists/i.test(m)) throw new Error("Такой логин уже занят");
          if (/database error/i.test(m)) throw new Error(code ? "Код приглашения неверный или уже использован" : "Нужен код приглашения");
          if (/invalid/i.test(m) && /email/i.test(m)) throw new Error(`Supabase не принял служебный адрес ${lg}@${LOGIN_DOMAIN}. Укажите другой домен в js/config.js (LOGIN_EMAIL_DOMAIN).`);
          throw new Error(m);
        }
        if (!r.data.session) throw new Error("Аккаунт создан, но в Supabase включено подтверждение email. Выключите его (Authentication → Sign In / Providers → Email → Confirm email) и войдите.");
      },
      // старый аккаунт (вход через Discord): задать логин и пароль
      async setLogin(login, password) {
        const lg = normLogin(login); checkPass(password);
        const r = await sb.auth.updateUser({ email: `${lg}@${LOGIN_DOMAIN}`, password });
        if (r.error) throw new Error(/already/i.test(r.error.message) ? "Такой логин уже занят" : r.error.message);
        ok(await sb.rpc("set_my_login", { lg }));
      },
      async setPassword(password) { checkPass(password); const r = await sb.auth.updateUser({ password }); if (r.error) throw new Error(r.error.message); },
      // ---- коды приглашения (admin и Глава) ----
      async createInvite() { return ok(await sb.rpc("create_invite")); },
      async listInvites() { return ok(await sb.from("invites").select("*").order("created_at", { ascending: false })); },
      async deleteInvite(code) { ok(await sb.from("invites").delete().eq("code", code)); },
      async listStaff() { return ok(await sb.rpc("list_staff")); },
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
      async listUsers() { return ok(await sb.from("profiles").select("id,username,login,full_name,group_id,created_at,discord,passport,phone,passport_link,discord_id").order("created_at")); },
      async isBanned() { return !!ok(await sb.rpc("is_banned")); },
      // ---- администрирование пользователей ----
      async getUserProfile(id) { return ok(await sb.from("profiles").select("*").eq("id", id).single()); },
      async adminSaveProfile(id, p) { ok(await sb.from("profiles").update(pick(p)).eq("id", id).select("id").single()); },
      async deleteUser(id) { ok(await sb.rpc("admin_delete_user", { target: id })); },
      async listBans() { return ok(await sb.from("blacklist").select("*").order("id", { ascending: false })); },
      async banUser(id, reason) { ok(await sb.rpc("ban_user", { target: id, why: reason || "" })); },
      async unban(banId) { ok(await sb.rpc("unban", { ban_id: banId })); },
      async listLog() { return ok(await sb.from("audit_log").select("*").order("id", { ascending: false }).limit(300)); },
      // ---- объявления и changelog ----
      async listNews() { return ok(await sb.from("announcements").select("*").order("id", { ascending: false }).limit(50)); },
      async addNews(kind, title, body) { ok(await sb.from("announcements").insert({ kind, title, body })); },
      async deleteNews(id) { ok(await sb.from("announcements").delete().eq("id", id)); },
      async setUserGroup(id, group) { ok(await sb.rpc("set_user_group", { target: id, new_group: group })); },
      async getTemplateAccess() {
        return Object.fromEntries(ok(await sb.from("template_access").select("*")).map((r) => [r.template_id, r.min_group]));
      },
      async setTemplateAccess(template, group) {
        if (!group) ok(await sb.from("template_access").delete().eq("template_id", template));
        else ok(await sb.from("template_access").upsert({ template_id: template, min_group: group }));
      },

      // свои документы или (для admin) документы другого пользователя; поля для поиска берутся из данных
      async listDocs(userId) {
        return ok(await sb.from("documents").select("id,template,title,created_at,updated_at,draft,user_id,forum:data->>_forum,client:data->>client_name,person:data->>person_name,num:data->>number,contract:data->>contract,officer:data->>officer,people:data->people")
          .eq("user_id", userId || await uid()).order("id", { ascending: false }));
      },
      // документы одного шаблона вместе с данными (для подстановки, например, из договора)
      async listDocsData(template) {
        return ok(await sb.from("documents").select("id,title,data,created_at").eq("user_id", await uid()).eq("template", template).eq("draft", false).order("id", { ascending: false }));
      },
      async getDoc(id) { return ok(await sb.from("documents").select("*").eq("id", id).single()); },
      async saveDoc(template, title, data, draft = false) { return ok(await sb.from("documents").insert({ template, title, data, draft }).select("id").single()).id; },
      async updateDoc(id, title, data, draft = false) { ok(await sb.from("documents").update({ title, data, draft, updated_at: new Date().toISOString() }).eq("id", id).select("id").single()); },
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
    if (!db.groups.some((g) => g.id === "senior")) db.groups.push(DEFAULT_GROUPS.find((g) => g.id === "senior"));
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
  const demoHash = (p) => { let h = 5381; for (const c of String(p)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return "h" + h.toString(36); };
  const isHead = (db) => db.users[me()]?.profile.group_id === "head";
  const canInvite = (db) => (isAdmin(db) || isHead(db)) && !banned(db, me());
  const needAdmin = (db) => { if (!isAdmin(db)) throw new Error("Недостаточно прав"); };
  const nameOf = (db, u) => (db.users[u] ? db.users[u].profile.full_name || db.users[u].profile.username : u) || "";
  const banned = (db, u) => (db.bans || []).some((b) => b.user_id === u);
  const log = (db, action, target = "", details = "") => {
    db.log = db.log || []; db.lseq = (db.lseq || 0) + 1;
    db.log.unshift({ id: db.lseq, at: new Date().toISOString(), actor: me(), actor_name: nameOf(db, me()), action, target, details });
    db.log = db.log.slice(0, 300);
  };
  const searchFields = (d) => ({ ...d, forum: d.data?._forum || null, client: d.data?.client_name, person: d.data?.person_name, num: d.data?.number,
    contract: d.data?.contract, officer: d.data?.officer, people: d.data?.people, draft: !!d.draft });
  return {
    demo,
    async user() { const u = me(); return u && load().users[u] ? { id: u, username: u } : null; },
    async discordNick() { return me() || ""; },
    // демо: логин и пароль хранятся только в этом браузере (не для настоящих данных)
    async signIn(login, password) {
      const db = load(), u = normLogin(login), x = db.users[u];
      if (!x || (x.pass && x.pass !== demoHash(password))) throw new Error("Неверный логин или пароль");
      if (!x.pass) { x.pass = demoHash(password); save(db); } // старый демо-аккаунт без пароля
      localStorage.setItem("hba-demo-user", u);
    },
    async signUp(login, password, code) {
      const db = load(), u = normLogin(login); checkPass(password);
      if (db.users[u]) throw new Error("Такой логин уже занят");
      const first = !Object.keys(db.users).length;
      code = String(code || "").trim().toUpperCase();
      const inv = (db.invites || []).find((i) => i.code === code && !i.used_at);
      if (!first && !inv) throw new Error(code ? "Код приглашения неверный или уже использован" : "Нужен код приглашения");
      const hasAdmin = Object.values(db.users).some((x) => x.profile.group_id === "admin");
      db.users[u] = { pass: demoHash(password), profile: { id: u, username: u, login: u, discord: "", group_id: hasAdmin ? "lawyer" : "admin", created_at: new Date().toISOString() } };
      if (inv) Object.assign(inv, { used_at: new Date().toISOString(), used_by: u, used_by_name: u });
      localStorage.setItem("hba-demo-user", u); log(db, "Новый пользователь", u, inv ? `код ${inv.code}` : "");
      save(db);
    },
    async setLogin() { throw new Error("В демо-режиме не нужно"); },
    async setPassword(password) { checkPass(password); const db = load(); db.users[me()].pass = demoHash(password); save(db); },
    async createInvite() {
      const db = load(); if (!canInvite(db)) throw new Error("Коды приглашения создают только admin и Глава");
      const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
      db.invites = db.invites || [];
      db.invites.unshift({ code, created_by: me(), created_by_name: nameOf(db, me()), created_at: new Date().toISOString(), used_at: null });
      log(db, "Код приглашения создан", code); save(db); return code;
    },
    async listInvites() { const db = load(); if (!canInvite(db)) throw new Error("Недостаточно прав"); return (db.invites || []).filter((i) => isAdmin(db) || i.created_by === me()); },
    async deleteInvite(code) { const db = load(); if (!canInvite(db)) throw new Error("Недостаточно прав"); db.invites = (db.invites || []).filter((i) => !(i.code === code && !i.used_at && (isAdmin(db) || i.created_by === me()))); save(db); },
    async listStaff() { const db = load(); if (!canInvite(db)) throw new Error("Недостаточно прав"); return Object.values(db.users).map((u) => u.profile); },
    async signOut() { localStorage.removeItem("hba-demo-user"); },
    async getProfile() { return Object.assign({ title: "Адвокат", group_id: "lawyer" }, load().users[me()].profile); },
    async saveProfile(p) { const db = load(); Object.assign(db.users[me()].profile, pick(p)); log(db, "Профиль изменён", nameOf(db, me())); save(db); },
    async isBanned() { return banned(load(), me()); },
    async getUserProfile(id) { const db = load(); needAdmin(db); return db.users[id].profile; },
    async adminSaveProfile(id, p) { const db = load(); needAdmin(db); Object.assign(db.users[id].profile, pick(p)); log(db, "Профиль изменён администратором", nameOf(db, id)); save(db); },
    async deleteUser(id) {
      const db = load(); needAdmin(db);
      if (id === me()) throw new Error("Нельзя удалить свой аккаунт");
      log(db, "Аккаунт удалён", nameOf(db, id));
      delete db.users[id]; db.docs = db.docs.filter((d) => d.user_id !== id); save(db);
    },
    async listBans() { const db = load(); needAdmin(db); return db.bans || []; },
    async banUser(id, reason) {
      const db = load(); needAdmin(db);
      if (db.users[id].profile.group_id === "admin") throw new Error("Нельзя заблокировать admin");
      db.bans = db.bans || []; db.bseq = (db.bseq || 0) + 1;
      db.bans.unshift({ id: db.bseq, user_id: id, nick: nameOf(db, id), reason: reason || "", created_at: new Date().toISOString() });
      log(db, "Блокировка", nameOf(db, id), reason || ""); save(db);
    },
    async unban(banId) { const db = load(); needAdmin(db); const b = db.bans.find((x) => x.id === +banId); db.bans = db.bans.filter((x) => x.id !== +banId); log(db, "Разблокировка", b?.nick || ""); save(db); },
    async listLog() { const db = load(); needAdmin(db); return db.log || []; },
    async listNews() { return (load().news || []).slice(); },
    async addNews(kind, title, body) {
      const db = load(); needAdmin(db); db.news = db.news || []; db.nseq = (db.nseq || 0) + 1;
      db.news.unshift({ id: db.nseq, kind, title, body, author_name: nameOf(db, me()), created_at: new Date().toISOString() });
      log(db, "Объявление опубликовано", title, kind); save(db);
    },
    async deleteNews(id) { const db = load(); needAdmin(db); const n = db.news.find((x) => x.id === +id); db.news = db.news.filter((x) => x.id !== +id); log(db, "Объявление удалено", n?.title || ""); save(db); },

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
      const db = load();
      if (isHead(db) && !isAdmin(db)) {
        if (id === me() || !["lawyer", "senior", "deputy"].includes(db.users[id].profile.group_id) || !["lawyer", "senior", "deputy"].includes(group))
          throw new Error("Глава может только назначать адвокатов, старших адвокатов и заместителей");
        db.users[id].profile.group_id = group; log(db, "Смена группы", nameOf(db, id), group); save(db); return;
      }
      needAdmin(db);
      const admins = Object.values(db.users).filter((u) => u.profile.group_id === "admin");
      if (group !== "admin" && db.users[id].profile.group_id === "admin" && admins.length <= 1) throw new Error("Нельзя убрать последнего admin");
      db.users[id].profile.group_id = group; log(db, "Смена группы", nameOf(db, id), group); save(db);
    },
    async getTemplateAccess() { return load().access; },
    async setTemplateAccess(template, group) { const db = load(); needAdmin(db); if (group) db.access[template] = group; else delete db.access[template]; save(db); },

    async listDocs(userId) {
      const db = load(), u = userId || me();
      if (u !== me()) needAdmin(db);
      if (banned(db, me())) return [];
      return db.docs.filter((d) => d.user_id === u).sort((a, b) => b.id - a.id).map(searchFields);
    },
    async listDocsData(template) { return load().docs.filter((d) => d.user_id === me() && d.template === template && !d.draft).sort((a, b) => b.id - a.id); },
    async getDoc(id) {
      const db = load(), d = db.docs.find((x) => x.id === +id && (x.user_id === me() || isAdmin(db)));
      if (!d || banned(db, me())) throw new Error("Документ не найден"); return d;
    },
    async saveDoc(template, title, data, draft = false) {
      const db = load();
      if (banned(db, me()) || level(db, db.access[template]) > level(db, db.users[me()].profile.group_id)) throw new Error("Недостаточно прав");
      const id = ++db.seq;
      db.docs.push({ id, user_id: me(), template, title, data, draft, created_at: new Date().toISOString() });
      log(db, draft ? "Черновик создан" : "Документ создан", title, template); save(db); return id;
    },
    async updateDoc(id, title, data, draft = false) {
      const db = load(), d = db.docs.find((x) => x.id === +id && x.user_id === me());
      if (!d) throw new Error("Документ не найден");
      if (banned(db, me()) || level(db, db.access[d.template]) > level(db, db.users[me()].profile.group_id)) throw new Error("Недостаточно прав");
      Object.assign(d, { title, data, draft, updated_at: new Date().toISOString() });
      log(db, draft ? "Черновик изменён" : "Документ изменён", title, d.template); save(db);
    },
    async deleteDoc(id) {
      const db = load(), d = db.docs.find((x) => x.id === +id && (x.user_id === me() || isAdmin(db)));
      if (!d) return;
      db.docs = db.docs.filter((x) => x !== d);
      log(db, "Документ удалён", d.title, d.user_id !== me() ? `владелец: ${nameOf(db, d.user_id)}` : ""); save(db);
    },
  };
})();
