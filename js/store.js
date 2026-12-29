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
  // поля карточек клиента и дела, которые можно менять
  const CLIENT_FIELDS = ["full_name", "passport", "phone", "discord", "passport_link", "note"];
  const CASE_FIELDS = ["number", "title", "note", "closed_at"];
  const only = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
  const slug = (s) => s.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9а-яё_-]/gi, "");
  const DEFAULT_GROUPS = [
    { id: "admin", name: "Admin", name_ru: "Администратор", level: 100 },
    { id: "head", name: "Head of the Bar Association", name_ru: "Глава Коллегии Адвокатов", level: 80 },
    { id: "deputy", name: "Deputy Head of the Bar Association", name_ru: "Заместитель Главы Коллегии Адвокатов", level: 60 },
    { id: "senior", name: "Senior Lawyer", name_ru: "Старший Адвокат", level: 30 },
    { id: "lawyer", name: "Lawyer", name_ru: "Адвокат", level: 10 },
  ];

  // загрузка скриншота на сервер (supabase/functions/screenshot); адрес можно заменить настройкой UPLOAD_URL
  async function postShot(url, headers, blob, { album = "new", sig = "" } = {}) {
    let r;
    try { r = await fetch(`${url}?${new URLSearchParams({ album, sig })}`, { method: "POST", headers: { "Content-Type": blob.type || "application/octet-stream", ...headers }, body: blob }); }
    catch { throw new Error("Нет связи с сервером загрузки. Попробуйте ещё раз или вставьте ссылку вручную"); }
    const data = await r.json().catch(() => ({}));
    if (r.status === 404) throw new Error("Загрузка скриншотов ещё не настроена, вставьте ссылку вручную");
    if (!r.ok || !data.link) throw new Error(data.error || "Не удалось загрузить скриншот");
    return data;
  }

  if (!demo) {
    const sb = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { flowType: "pkce" } });
    const ok = ({ data, error }) => {
      if (error) throw new Error(/row-level security|permission denied/i.test(error.message) ? "Недостаточно прав" : error.message);
      return data;
    };
    const DOC_FIELDS = "id,template,title,created_at,updated_at,draft,user_id,client_id,case_id,period_from:data->>period_from,forum:data->>_forum,client:data->>client_name,person:data->>person_name,num:data->>number,contract:data->>contract,officer:data->>officer,people:data->people,date:data->>date,time:data->>time,answer:data->_answer,period_to:data->>period_to,preset:data->>preset,request_number:data->>request_number,request:data->>_request,term:data->>_term";
    // все строки запроса: Supabase отдаёт не больше 1000 за раз
    const everything = async (query) => {
      const out = [];
      for (;;) { const part = ok(await query().range(out.length, out.length + 999)); out.push(...part); if (part.length < 1000) return out; }
    };
    const uid = async () => (await sb.auth.getSession()).data.session?.user.id;
    return {
      demo,
      async uploadShot(blob, opts) {
        const token = (await sb.auth.getSession()).data.session?.access_token;
        return postShot(cfg.UPLOAD_URL || `${cfg.SUPABASE_URL}/functions/v1/screenshot`, { Authorization: `Bearer ${token}`, apikey: cfg.SUPABASE_ANON_KEY }, blob, opts);
      },
      async user() { const { data } = await sb.auth.getSession(); return data.session?.user || null; },
      async discordNick() { return ""; },
      // вход по логину и паролю
      async signIn(login, password) {
        const r = await sb.auth.signInWithPassword({ email: `${normLogin(login)}@${LOGIN_DOMAIN}`, password });
        if (r.error) throw new Error(/invalid login credentials/i.test(r.error.message) ? "Неверный логин или пароль" : r.error.message);
      },
      // регистрация открыта; новый аккаунт ждёт одобрения заявки (статус ставит сервер)
      async signUp(login, password) {
        const lg = normLogin(login); checkPass(password);
        const r = await sb.auth.signUp({ email: `${lg}@${LOGIN_DOMAIN}`, password, options: { data: { login: lg } } });
        if (r.error) {
          const m = r.error.message;
          if (/already registered|already exists/i.test(m)) throw new Error("Такой логин уже занят");
          if (/database error/i.test(m)) throw new Error("Не удалось создать аккаунт: возможно, логин занят или база не обновлена (supabase/schema.sql)");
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
      // ---- заявки: отправляет сам пользователь, рассматривают заместитель и выше ----
      async submitApplication() { ok(await sb.rpc("submit_application")); },
      async listApplications() { return ok(await sb.rpc("list_applications")); },
      async countApplications() { return ok(await sb.rpc("count_applications")) || 0; },
      async reviewApplication(id, approve, reason) { ok(await sb.rpc("review_application", { target: id, approve, why: reason || "" })); },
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
      async listUsers() { return ok(await sb.from("profiles").select("id,username,login,full_name,group_id,status,created_at,discord,passport,phone,passport_link,discord_id").order("created_at")); },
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
        return ok(await sb.from("documents").select(DOC_FIELDS)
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
      // ---- прочитанные уведомления (общие для всех устройств пользователя) ----
      async listSeen() { return ok(await sb.from("notification_reads").select("key").order("read_at", { ascending: false }).limit(1000)).map((r) => r.key); },
      async markSeen(keys) { ok(await sb.from("notification_reads").upsert(keys.map((key) => ({ key })), { onConflict: "user_id,key", ignoreDuplicates: true })); },

      // ---- клиенты и дела (только свои) ----
      async listClients() { return ok(await sb.from("clients").select("*").eq("user_id", await uid()).order("id", { ascending: false })); },
      async addClient(c) { return ok(await sb.from("clients").insert(only(c, CLIENT_FIELDS)).select("*").single()); },
      async updateClient(id, c) { ok(await sb.from("clients").update(only(c, CLIENT_FIELDS)).eq("id", id).select("id").single()); },
      async deleteClient(id) { ok(await sb.from("clients").delete().eq("id", id)); },
      async listCases() { return ok(await sb.from("cases").select("*").eq("user_id", await uid()).order("id", { ascending: false })); },
      // клиенты, дела и их готовые документы всех адвокатов: только смотреть, заместитель Главы и выше
      async listTeam() {
        const [clients, cases, docs, owners] = await Promise.all([
          everything(() => sb.from("clients").select("*").order("id", { ascending: false })),
          everything(() => sb.from("cases").select("*").order("id", { ascending: false })),
          everything(() => sb.from("documents").select(DOC_FIELDS).not("client_id", "is", null).eq("draft", false).order("id", { ascending: false })),
          sb.rpc("case_owners").then(ok)]);
        return { clients, cases, docs, owners };
      },
      async addCase(clientId, c) { return ok(await sb.from("cases").insert({ client_id: clientId, ...only(c, CASE_FIELDS) }).select("*").single()); },
      async updateCase(id, c) { ok(await sb.from("cases").update(only(c, CASE_FIELDS)).eq("id", id).select("id").single()); },
      async deleteCase(id) { ok(await sb.from("cases").delete().eq("id", id)); },
      async linkDoc(docId, clientId, caseId) { ok(await sb.from("documents").update({ client_id: clientId, case_id: caseId }).eq("id", docId).select("id").single()); },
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
    Object.values(db.users || {}).forEach((u) => { u.profile.status = u.profile.status || "approved"; }); // созданы до появления заявок
    if (!db.access) {
      db.access = {};
      Object.values(HBA.templates).forEach((t) => { if (t.defaultMinGroup) db.access[t.id] = t.defaultMinGroup; });
    }
    return db;
  };
  const save = (db) => localStorage.setItem("hba-demo", JSON.stringify(db));
  const me = () => localStorage.getItem("hba-demo-user");
  const level = (db, gid) => (db.groups.find((g) => g.id === gid) || { level: 0 }).level;
  const approved = (db, u) => db.users[u]?.profile.status === "approved" && !banned(db, u);
  const isAdmin = (db) => approved(db, me()) && db.users[me()].profile.group_id === "admin";
  const demoHash = (p) => { let h = 5381; for (const c of String(p)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return "h" + h.toString(36); };
  const isHead = (db) => approved(db, me()) && db.users[me()].profile.group_id === "head";
  const canReview = (db) => approved(db, me()) && level(db, db.users[me()].profile.group_id) >= (level(db, "deputy") || 60);
  const needAdmin = (db) => { if (!isAdmin(db)) throw new Error("Недостаточно прав"); };
  const nameOf = (db, u) => (db.users[u] ? db.users[u].profile.full_name || db.users[u].profile.username : u) || "";
  const banned = (db, u) => (db.bans || []).some((b) => b.user_id === u);
  const log = (db, action, target = "", details = "") => {
    db.log = db.log || []; db.lseq = (db.lseq || 0) + 1;
    db.log.unshift({ id: db.lseq, at: new Date().toISOString(), actor: me(), actor_name: nameOf(db, me()), action, target, details });
    db.log = db.log.slice(0, 300);
  };
  // чужие документы: admin видит все, заместитель и Глава — готовые документы из дел и карточек клиентов
  const canSee = (db, d) => d.user_id === me() || isAdmin(db) || (canReview(db) && !!d.client_id && !d.draft);
  // строки таблиц clients и cases: только свои
  const mineOf = (db, k) => (!approved(db, me()) ? [] : (db[k] || []).filter((x) => x.user_id === me()).sort((a, b) => b.id - a.id));
  const ownRow = (db, k, id) => { const x = mineOf(db, k).find((r) => r.id === +id); if (!x) throw new Error("Запись не найдена"); return x; };
  const addRow = (db, k, row) => {
    if (!approved(db, me())) throw new Error("Недостаточно прав");
    db.cseq = (db.cseq || 0) + 1;
    const x = { id: db.cseq, user_id: me(), created_at: new Date().toISOString(), ...row };
    (db[k] = db[k] || []).push(x); return x;
  };
  const searchFields = (d) => ({ ...d, forum: d.data?._forum || null, client: d.data?.client_name, person: d.data?.person_name, num: d.data?.number,
    contract: d.data?.contract, officer: d.data?.officer, people: d.data?.people, draft: !!d.draft,
    date: d.data?.date, time: d.data?.time, answer: d.data?._answer || null, period_to: d.data?.period_to, preset: d.data?.preset, request_number: d.data?.request_number, request: d.data?._request || null, term: d.data?._term || null,
    client_id: d.client_id ?? null, case_id: d.case_id ?? null, period_from: d.data?.period_from });
  return {
    demo,
    async uploadShot(blob, opts) {
      if (!cfg.UPLOAD_URL) throw new Error("В демо-режиме загрузка не работает, вставьте ссылку вручную");
      return postShot(cfg.UPLOAD_URL, {}, blob, opts);
    },
    async user() { const u = me(); return u && load().users[u] ? { id: u, username: u } : null; },
    async discordNick() { return me() || ""; },
    // демо: логин и пароль хранятся только в этом браузере (не для настоящих данных)
    async signIn(login, password) {
      const db = load(), u = normLogin(login), x = db.users[u];
      if (!x || (x.pass && x.pass !== demoHash(password))) throw new Error("Неверный логин или пароль");
      if (!x.pass) { x.pass = demoHash(password); save(db); } // старый демо-аккаунт без пароля
      localStorage.setItem("hba-demo-user", u);
    },
    async signUp(login, password) {
      const db = load(), u = normLogin(login); checkPass(password);
      if (db.users[u]) throw new Error("Такой логин уже занят");
      const hasAdmin = Object.values(db.users).some((x) => x.profile.group_id === "admin");
      db.users[u] = { pass: demoHash(password), profile: { id: u, username: u, login: u, discord: "", group_id: hasAdmin ? "lawyer" : "admin", status: hasAdmin ? "new" : "approved", created_at: new Date().toISOString() } };
      localStorage.setItem("hba-demo-user", u); log(db, "Новый пользователь", u);
      save(db);
    },
    async setLogin() { throw new Error("В демо-режиме не нужно"); },
    async setPassword(password) { checkPass(password); const db = load(); db.users[me()].pass = demoHash(password); save(db); },
    async submitApplication() {
      const db = load(), p = db.users[me()].profile;
      if (banned(db, me())) throw new Error("Недостаточно прав");
      if (!["new", "rejected"].includes(p.status)) throw new Error("Заявка уже отправлена");
      if (!(p.full_name && p.passport && p.phone && p.discord)) throw new Error("Заполните ФИО, номер паспорта, телефон и Discord");
      if (!/^https?:\/\/\S+$/i.test(p.passport_link || "")) throw new Error("Укажите ссылку на скриншот паспорта (начинается с https://)");
      Object.assign(p, { status: "pending", applied_at: new Date().toISOString() });
      log(db, "Заявка отправлена", nameOf(db, me()), p.login || ""); save(db);
    },
    async listApplications() {
      const db = load(); if (!canReview(db)) throw new Error("Недостаточно прав");
      return Object.values(db.users).map((u) => u.profile).filter((p) => !banned(db, p.id) && (p.status === "pending" || (p.status !== "new" && p.reviewed_at)))
        .sort((a, b) => (b.status === "pending") - (a.status === "pending") || new Date(b.reviewed_at || b.applied_at) - new Date(a.reviewed_at || a.applied_at));
    },
    async countApplications() { const db = load(); return canReview(db) ? Object.values(db.users).filter((u) => u.profile.status === "pending" && !banned(db, u.profile.id)).length : 0; },
    async reviewApplication(id, approve, reason) {
      const db = load(); if (!canReview(db)) throw new Error("Заявки рассматривают заместитель Главы и выше");
      const p = db.users[id]?.profile, why = String(reason || "").trim();
      if (!p) throw new Error("Заявка не найдена");
      if (!(p.status === "pending" || (approve && p.status === "rejected"))) throw new Error("Эта заявка уже рассмотрена");
      if (!approve && !why) throw new Error("Укажите причину отказа");
      Object.assign(p, { status: approve ? "approved" : "rejected", reviewed_at: new Date().toISOString(), reviewed_by_name: nameOf(db, me()), reject_reason: approve ? "" : why });
      log(db, approve ? "Заявка одобрена" : "Заявка отклонена", nameOf(db, id), why); save(db);
    },
    async listStaff() { const db = load(); if (!isAdmin(db) && !isHead(db)) throw new Error("Недостаточно прав"); return Object.values(db.users).map((u) => u.profile).filter((p) => p.status === "approved"); },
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
      delete db.users[id]; ["docs", "clients", "cases"].forEach((k) => (db[k] = (db[k] || []).filter((x) => x.user_id !== id))); save(db);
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
    async listNews() { const db = load(); return approved(db, me()) ? (db.news || []).slice() : []; },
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
      if (db.users[id].profile.status !== "approved") throw new Error("Сначала одобрите заявку этого пользователя");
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
      if (u !== me() && !canReview(db)) throw new Error("Недостаточно прав");
      if (!approved(db, me())) return [];
      return db.docs.filter((d) => d.user_id === u && canSee(db, d)).sort((a, b) => b.id - a.id).map(searchFields);
    },
    async listDocsData(template) { return load().docs.filter((d) => d.user_id === me() && d.template === template && !d.draft).sort((a, b) => b.id - a.id); },
    async getDoc(id) {
      const db = load(), d = db.docs.find((x) => x.id === +id && canSee(db, x));
      if (!d || !approved(db, me())) throw new Error("Документ не найден"); return d;
    },
    async saveDoc(template, title, data, draft = false) {
      const db = load();
      if (!approved(db, me()) || level(db, db.access[template]) > level(db, db.users[me()].profile.group_id)) throw new Error("Недостаточно прав");
      const id = ++db.seq;
      db.docs.push({ id, user_id: me(), template, title, data, draft, created_at: new Date().toISOString() });
      log(db, draft ? "Черновик создан" : "Документ создан", title, template); save(db); return id;
    },
    async updateDoc(id, title, data, draft = false) {
      const db = load(), d = db.docs.find((x) => x.id === +id && x.user_id === me());
      if (!d) throw new Error("Документ не найден");
      if (!approved(db, me()) || level(db, db.access[d.template]) > level(db, db.users[me()].profile.group_id)) throw new Error("Недостаточно прав");
      Object.assign(d, { title, data, draft, updated_at: new Date().toISOString() });
      log(db, draft ? "Черновик изменён" : "Документ изменён", title, d.template); save(db);
    },
    async listSeen() { return load().users[me()]?.seen || []; },
    async markSeen(keys) { const db = load(), u = db.users[me()]; u.seen = [...new Set([...keys, ...(u.seen || [])])].slice(0, 1000); save(db); },
    async deleteDoc(id) {
      const db = load(), d = db.docs.find((x) => x.id === +id && (x.user_id === me() || isAdmin(db)));
      if (!d) return;
      db.docs = db.docs.filter((x) => x !== d);
      log(db, "Документ удалён", d.title, d.user_id !== me() ? `владелец: ${nameOf(db, d.user_id)}` : ""); save(db);
    },

    // ---- клиенты и дела (только свои) ----
    async listClients() { return mineOf(load(), "clients"); },
    async addClient(c) {
      const db = load(), x = addRow(db, "clients", { full_name: "", passport: "", phone: "", discord: "", passport_link: "", note: "", ...only(c, CLIENT_FIELDS) });
      log(db, "Клиент добавлен", x.full_name); save(db); return x;
    },
    async updateClient(id, c) { const db = load(), x = ownRow(db, "clients", id); Object.assign(x, only(c, CLIENT_FIELDS)); log(db, "Клиент изменён", x.full_name); save(db); },
    async deleteClient(id) {
      const db = load(), x = ownRow(db, "clients", id);
      const gone = db.cases ? db.cases.filter((k) => k.client_id === x.id).map((k) => k.id) : [];
      db.docs.forEach((d) => { if (d.client_id === x.id) d.client_id = null; if (gone.includes(d.case_id)) d.case_id = null; });
      db.cases = (db.cases || []).filter((k) => !gone.includes(k.id)); db.clients = db.clients.filter((k) => k !== x);
      log(db, "Клиент удалён", x.full_name); save(db);
    },
    async listCases() { return mineOf(load(), "cases"); },
    async listTeam() {
      const db = load(); if (!canReview(db)) throw new Error("Недостаточно прав");
      const rows = (k) => (db[k] || []).slice().sort((a, b) => b.id - a.id), clients = rows("clients");
      return { clients, cases: rows("cases"), docs: rows("docs").filter((d) => d.client_id && !d.draft).map(searchFields),
        owners: [...new Set(clients.map((c) => c.user_id))].map((id) => ({ id, name: nameOf(db, id) })) };
    },
    async addCase(clientId, c) {
      const db = load(), who = ownRow(db, "clients", clientId);
      const x = addRow(db, "cases", { client_id: who.id, number: "", title: "", note: "", closed_at: null, ...only(c, CASE_FIELDS) });
      log(db, "Дело создано", x.number || x.title, who.full_name); save(db); return x;
    },
    async updateCase(id, c) {
      const db = load(), x = ownRow(db, "cases", id), was = !!x.closed_at;
      Object.assign(x, only(c, CASE_FIELDS));
      if (was !== !!x.closed_at) log(db, x.closed_at ? "Дело закрыто" : "Дело открыто снова", x.number || x.title);
      save(db);
    },
    async deleteCase(id) {
      const db = load(), x = ownRow(db, "cases", id);
      db.docs.forEach((d) => { if (d.case_id === x.id) d.case_id = null; });
      db.cases = db.cases.filter((k) => k !== x); log(db, "Дело удалено", x.number || x.title); save(db);
    },
    async linkDoc(docId, clientId, caseId) {
      const db = load(), d = ownRow(db, "docs", docId);
      if (clientId) ownRow(db, "clients", clientId);
      if (caseId) ownRow(db, "cases", caseId);
      Object.assign(d, { client_id: clientId ?? null, case_id: caseId ?? null }); save(db);
    },
  };
})();
