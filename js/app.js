// Интерфейс сайта: маршруты по #/..., вход через Discord, кабинет, документы, администрирование.
(() => {
  const $root = document.getElementById("root");
  const $render = document.getElementById("render-area");
  const e = HBA.escape;
  let profile = null, groups = [], access = {};

  // ---------- иконки ----------
  const ICONS = {
    docs: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .6 3.5 2.4 3.5 5.5"/>',
    layers: '<path d="M12 3 2 8l10 5 10-5z"/><path d="m2 13 10 5 10-5"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h4"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  };
  const icon = (n) => `<svg class="ico" viewBox="0 0 24 24">${ICONS[n]}</svg>`;
  const DISCORD = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18 18 0 0 0-5.6 0L8.6 3a19.6 19.6 0 0 0-4.9 1.4C.6 9 -.3 13.5.2 18a19.8 19.8 0 0 0 6 3l1.3-2a12.7 12.7 0 0 1-2-1l.5-.4a14 14 0 0 0 12 0l.5.4-2 1 1.3 2a19.7 19.7 0 0 0 6-3c.5-5.2-.9-9.7-3.5-13.6ZM8.3 15.3c-1.2 0-2.1-1-2.1-2.3s.9-2.3 2.1-2.3 2.2 1 2.1 2.3c0 1.2-.9 2.3-2.1 2.3Zm7.4 0c-1.2 0-2.1-1-2.1-2.3s.9-2.3 2.1-2.3 2.2 1 2.1 2.3c0 1.2-.9 2.3-2.1 2.3Z"/></svg>';

  // ---------- помощники ----------
  const err = (m) => `<div class="err">${e(m)}</div>`;
  const complete = (p) => p && p.full_name && p.passport && p.phone && p.discord;
  // должность (и приписка в договоре) берётся из группы пользователя (её меняет только admin)
  const posGroup = (id) => groupOf(id);
  const lawyerFrom = (p) => ({ full_name: p.full_name, passport: p.passport, phone: p.phone, discord: p.discord, signature: p.signature || "", passport_link: p.passport_link || "",
    title: posGroup(p.group_id).name_ru || "Адвокат", position: posGroup(p.group_id).name_ru || "", position_en: posGroup(p.group_id).name || "" });
  // при правке документа роль (должность) обновляется по текущей группе, остальные данные остаются прежними
  const withRole = (l) => { const n = lawyerFrom(profile); return { ...l, title: n.title, position: n.position, position_en: n.position_en }; };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const p2 = (n) => String(n).padStart(2, "0");
  const fmtDate = (v) => { const d = new Date(v); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`; };
  const fmtDateTime = (v) => { const d = new Date(v); return `${fmtDate(v)} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const groupOf = (id) => groups.find((g) => g.id === id) || { id, name: id || "—", level: 0 };
  const myLevel = () => groupOf(profile?.group_id).level;
  const isAdmin = () => profile?.group_id === "admin";
  const canUse = (tplId) => !access[tplId] || groupOf(access[tplId]).level <= myLevel();
  const groupPill = (id) => `<span class="pill ${id === "admin" ? "admin" : ""}"><span class="dot"></span>${e(groupOf(id).name)}</span>`;
  const msg = (h) => { const m = document.getElementById("msg"); if (m) m.innerHTML = h; };

  // ---------- каркас ----------
  function shell(active, title, body) {
    const nav = (href, key, ic, text) => `<a href="${href}" class="${active === key ? "active" : ""}">${icon(ic)}${text}</a>`;
    const nick = profile.username || profile.discord || "user";
    $root.innerHTML = `<div class="app">
      <aside class="sidebar">
        <a class="logo" href="#/"><span class="logo-mark">H</span><b>HBA Docs</b></a>
        <nav class="nav">
          <div class="nav-title">Основное</div>
          ${nav("#/", "home", "docs", "Документы")}
          ${nav("#/new", "new", "plus", "Создать документ")}
          ${nav("#/profile", "profile", "user", "Личный кабинет")}
          ${isAdmin() ? `<div class="nav-title">Администрирование</div>
            ${nav("#/admin/users", "users", "users", "Пользователи")}
            ${nav("#/admin/groups", "groups", "layers", "Группы")}
            ${nav("#/admin/access", "access", "lock", "Доступ к шаблонам")}` : ""}
        </nav>
        <div class="side-bottom">
          <div class="me"><div class="avatar">${e(nick[0].toUpperCase())}</div>
            <div class="who"><b>${e(profile.full_name || nick)}</b>${groupPill(profile.group_id)}</div></div>
          <button class="btn ghost small" id="logout" style="width:100%">${icon("logout")}Выйти</button>
        </div>
      </aside>
      <div class="main">
        <header class="topbar panel"><h1>${e(title)}</h1>
          <div class="row">${Store.demo ? `<span class="pill">Демо-режим</span>` : ""}<span class="muted">@${e(nick)}</span></div></header>
        <div id="view">${body}</div>
      </div></div>`;
    document.getElementById("logout").onclick = async () => { await Store.signOut(); profile = null; if (location.hash && location.hash !== "#/") location.hash = "#/"; else route(); };
  }

  // ---------- маршрутизация ----------
  async function route() {
    const parts = (location.hash || "#/").slice(1).split("/").filter(Boolean);
    const user = await Store.user();
    // после возврата из Discord: запоминаем ошибку входа (если была) и чистим адрес
    const q = new URLSearchParams(location.search + "&" + (location.hash.includes("error") ? location.hash.replace(/^#\/?/, "") : ""));
    const authError = q.get("error_description") || q.get("error");
    if (q.has("code") || authError) history.replaceState(null, "", location.pathname + (authError ? "" : location.hash));
    if (!user) return viewLogin(authError);
    try {
      if (!profile) profile = await Store.getProfile();
      [groups, access] = await Promise.all([Store.listGroups(), Store.getTemplateAccess()]);
      const [page, arg] = parts;
      if (page === "profile") return await viewProfile();
      if (page === "new") return arg ? viewForm(arg) : viewNew();
      if (page === "doc") return parts[2] === "edit" ? await viewEdit(arg) : await viewDoc(arg);
      if (page === "admin" && isAdmin()) {
        if (arg === "users") return await viewUsers();
        if (arg === "groups") return viewGroups();
        if (arg === "access") return viewAccess();
      }
      return await viewIndex();
    } catch (x) {
      if (profile) shell("", "Ошибка", `<div class="card">${err(x.message)}</div>`);
      else $root.innerHTML = `<div class="auth"><div class="card">${err(x.message)}</div></div>`;
    }
  }
  window.addEventListener("hashchange", route);

  // ---------- вход ----------
  function viewLogin(authError) {
    $root.innerHTML = `<div class="auth"><div class="card">
      <div class="logo"><span class="logo-mark">H</span><b>HBA Docs</b></div>
      <h1>Добро пожаловать</h1>
      <p>Генерация документов по шаблонам. Войдите через свой аккаунт Discord.</p>
      <div id="msg"></div>
      ${Store.demo ? `<form id="f"><label>Демо-режим: ваш ник Discord<input name="nick" required placeholder="username"></label>
          <button class="btn discord">${DISCORD}Войти через Discord</button></form>`
        : `<button class="btn discord" id="discord">${DISCORD}Войти через Discord</button>`}
    </div></div>`;
    if (authError) msg(err(`Discord не пустил: ${authError}. Подождите несколько минут и нажмите «Войти» один раз.`));
    const go = async (nick) => {
      const btn = document.querySelector("button.discord");
      btn.disabled = true; // защита от повторных нажатий: Discord ограничивает частые входы
      try { await Store.signInDiscord(nick); profile = null; if (Store.demo) route(); }
      catch (x) { btn.disabled = false; msg(err(x.message)); }
    };
    if (Store.demo) document.getElementById("f").onsubmit = (ev) => { ev.preventDefault(); go(ev.target.nick.value); };
    else document.getElementById("discord").onclick = () => go();
  }

  // ---------- главная ----------
  async function viewIndex() {
    const docs = await Store.listDocs();
    const now = new Date();
    const month = docs.filter((d) => { const c = new Date(d.created_at); return c.getMonth() === now.getMonth() && c.getFullYear() === now.getFullYear(); }).length;
    const avail = Object.values(HBA.templates).filter((t) => canUse(t.id)).length;
    shell("home", "Документы", `
      ${complete(profile) ? "" : `<div class="warn">Заполните <a href="#/profile">личный кабинет</a> (ФИО, паспорт, телефон): эти данные подставляются в документы.</div>`}
      <div class="tiles">
        <div class="tile"><div class="label">Всего документов</div><div class="value">${docs.length}</div></div>
        <div class="tile"><div class="label">За этот месяц</div><div class="value">${month}</div></div>
        <div class="tile"><div class="label">Доступно шаблонов</div><div class="value">${avail}</div></div>
      </div>
      <div class="card"><div class="card-head"><h2>Мои документы</h2><a class="btn small" href="#/new">${icon("plus")}Создать</a></div>
      ${docs.length ? `<table><tr><th>Документ</th><th>Шаблон</th><th>Создан</th><th></th></tr>
        ${docs.map((d) => `<tr><td><a href="#/doc/${d.id}">${e(d.title)}</a></td>
          <td class="muted">${e(HBA.templates[d.template]?.name || d.template)}</td>
          <td class="muted">${e(fmtDateTime(d.created_at))}</td>
          <td class="actions">${d.forum ? `<a href="${e(d.forum)}" target="_blank" rel="noopener">Форум ↗</a>` : ""}<a href="#/doc/${d.id}">Открыть</a><a href="#/doc/${d.id}/edit">Изменить</a><button class="link danger" data-del="${d.id}">Удалить</button></td></tr>`).join("")}
        </table>` : `<p class="muted">Пока нет документов.</p>`}</div>`);
    document.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Удалить документ?")) return;
      await Store.deleteDoc(b.dataset.del); viewIndex();
    }));
  }

  function viewNew() {
    const card = (t) => canUse(t.id)
        ? `<a class="tpl" href="#/new/${t.id}"><span class="ico-box">${icon("file")}</span><b>${e(t.name)}</b><span>${e(t.description)}</span></a>`
        : `<div class="tpl locked" title="Нет доступа"><span class="ico-box">${icon("lock")}</span><b>${e(t.name)}</b><span>Доступно с группы ${e(groupOf(access[t.id]).name)}</span></div>`;
    const all = Object.values(HBA.templates);
    shell("new", "Создать документ", `<div class="card"><h2>Документы (PNG / PDF)</h2><div class="tpl-list">
      ${all.filter((t) => t.output !== "text").map(card).join("")}</div></div>
      <div class="card"><h2>Тексты для форума</h2><p class="muted" style="margin-top:-6px">Заполняете форму и получаете готовый текст для вставки на форум.</p><div class="tpl-list">
      ${all.filter((t) => t.output === "text").map(card).join("")}</div></div>`);
  }

  // ---------- личный кабинет ----------
  async function viewProfile() {
    const p = profile;
    const nick = p.discord || p.username || (await Store.discordNick()) || "";
    shell("profile", "Личный кабинет", `<div class="card">
      <div class="card-head"><h2>Данные для документов</h2>${groupPill(p.group_id)}</div>
      <p class="muted" style="margin-top:-6px">Подставляются в документы автоматически.</p><div id="msg"></div>
      <form id="pf"><div class="grid">
        <label>ФИО<input name="full_name" value="${e(p.full_name)}" placeholder="Aris Lovelace" required></label>
        <label>Номер паспорта<input name="passport" value="${e(p.passport)}" placeholder="501500" required></label>
        <label>Телефон<input name="phone" value="${e(p.phone)}" placeholder="823-43-02" required></label>
        <label>Discord<input name="discord" value="${e(nick)}" placeholder="_hizel_" required>
          <small>В документах: <b id="mail">${e(HBA.discordEmail(nick || "username"))}</b></small></label>
        <label>Ссылка на скриншот паспорта<input name="passport_link" type="url" value="${e(p.passport_link || "")}" placeholder="https://imgur.com/a/...">
          <small class="muted">Используется в текстах для форума («копия паспорта»).</small></label>
        <label>Группа (должность)<input value="${e(groupOf(p.group_id).name)}${groupOf(p.group_id).name_ru ? ` (${e(groupOf(p.group_id).name_ru)})` : ""}" readonly>
          <small class="muted">Назначает администратор. Название группы — ваша должность в документах.</small></label>
      </div>
      <h2 style="margin-top:8px">Подпись</h2>
      <div class="sig-current" id="sigcur"></div>
      <div class="tabs">
        <label><input type="radio" name="mode" value="keep" checked> Оставить</label>
        <label><input type="radio" name="mode" value="font"> Шрифтом из ФИО</label>
        <label><input type="radio" name="mode" value="draw"> Нарисовать</label>
        <label><input type="radio" name="mode" value="upload"> Загрузить</label>
      </div>
      <div id="fonts" class="hidden sig-fonts">${HBA.SIGN_FONTS.map((f, i) => `<label class="sig-font">
          <input type="radio" name="sigfont" value="${f}" ${i === 0 ? "checked" : ""}><span class="script" style="font-family:'${f}'">${e(p.full_name || "Ваше Имя")}</span></label>`).join("")}</div>
      <div id="draw" class="hidden"><canvas id="pad" width="600" height="200"></canvas>
        <button type="button" class="btn ghost small" id="clear">Очистить</button></div>
      <div id="upload" class="hidden"><input type="file" id="file" accept="image/png,image/jpeg">
        <small class="muted">Лучше всего PNG с прозрачным фоном.</small></div>
      <div class="save-row hidden" id="saverow"><button class="btn">Сохранить</button>
        <button type="button" class="btn ghost" id="undo">Отменить</button></div></form></div>`);

    const showSig = () => {
      document.getElementById("sigcur").innerHTML = profile.signature
        ? `<img src="${e(profile.signature)}" alt="подпись">`
        : `<span class="script">${e(profile.full_name || "Ваше Имя")}</span><small class="muted">Подпись генерируется из ФИО рукописным шрифтом.</small>`;
    };
    showSig();
    const form = document.getElementById("pf");
    form.discord.oninput = () => (document.getElementById("mail").textContent = HBA.discordEmail(form.discord.value.replace(/@sa\.com$/, "") || "username"));
    form.querySelectorAll("input[name=mode]").forEach((r) => (r.onchange = () => {
      document.getElementById("draw").classList.toggle("hidden", form.mode.value !== "draw");
      document.getElementById("upload").classList.toggle("hidden", form.mode.value !== "upload");
      document.getElementById("fonts").classList.toggle("hidden", form.mode.value !== "font");
    }));
    // превью шрифтов повторяет введённое ФИО
    form.full_name.addEventListener("input", () => form.querySelectorAll(".sig-font .script").forEach((el) => (el.textContent = form.full_name.value || "Ваше Имя")));
    // кнопка «Сохранить» появляется только когда что-то изменили
    const snap = () => JSON.stringify([form.full_name.value, form.passport.value, form.phone.value, form.discord.value, form.passport_link.value, form.mode.value, form.sigfont.value]);
    let saved = snap();
    const changed = () => snap() !== saved || (form.mode.value === "draw" && dirty) || (form.mode.value === "upload" && document.getElementById("file").files.length > 0);
    const refresh = () => document.getElementById("saverow").classList.toggle("hidden", !changed());
    form.addEventListener("input", refresh); form.addEventListener("change", refresh);
    // ник из Discord подставлен, но ещё не сохранён: сразу показываем кнопку
    if (!p.discord && nick) saved = "";

    const pad = document.getElementById("pad"), ctx = pad.getContext("2d");
    let drawing = false, dirty = false;
    ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = "#111";
    const pos = (ev) => { const r = pad.getBoundingClientRect(); return [(ev.clientX - r.left) * pad.width / r.width, (ev.clientY - r.top) * pad.height / r.height]; };
    pad.onpointerdown = (ev) => { drawing = dirty = true; ctx.beginPath(); ctx.moveTo(...pos(ev)); pad.setPointerCapture(ev.pointerId); };
    pad.onpointermove = (ev) => { if (drawing) { ctx.lineTo(...pos(ev)); ctx.stroke(); } };
    pad.onpointerup = () => { drawing = false; refresh(); };
    document.getElementById("clear").onclick = () => { ctx.clearRect(0, 0, pad.width, pad.height); dirty = false; refresh(); };
    document.getElementById("undo").onclick = () => route();
    refresh();

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const data = {
        full_name: form.full_name.value.trim(), passport: form.passport.value.trim(),
        phone: form.phone.value.trim(), discord: form.discord.value.trim().replace(/@sa\.com$/, ""),
        passport_link: form.passport_link.value.trim(),
      };
      const mode = form.mode.value;
      if (mode === "font") data.signature = await HBA.nameSignature(data.full_name, form.sigfont.value);
      if (mode === "draw" && dirty) data.signature = pad.toDataURL("image/png");
      if (mode === "upload" && document.getElementById("file").files[0]) data.signature = await shrinkImage(document.getElementById("file").files[0]);
      try {
        await Store.saveProfile(data);
        Object.assign(profile, data);
        showSig();
        document.querySelector(".me .who b").textContent = profile.full_name || profile.username || "";
        msg(`<div class="ok">Сохранено</div>`);
        form.querySelector('input[name=mode][value=keep]').checked = true;
        ["draw", "upload", "fonts"].forEach((id) => document.getElementById(id).classList.add("hidden"));
        dirty = false; document.getElementById("file").value = "";
        saved = snap(); refresh();
      } catch (x) { msg(err(x.message)); }
    };
  }

  function shrinkImage(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 900 / img.width, 300 / img.height);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL("image/png"));
      };
      img.onerror = () => rej(new Error("Не удалось прочитать картинку"));
      img.src = URL.createObjectURL(file);
    });
  }

  // ---------- форма документа ----------
  // doc передаётся при редактировании ранее созданного документа
  function viewForm(id, doc) {
    const t = HBA.templates[id];
    if (!t) return shell("new", "Создать документ", `<div class="card">${err("Шаблон не найден")}</div>`);
    if (!canUse(id)) return shell("new", t.name, `<div class="card">${err(`Нет доступа: шаблон доступен с группы ${groupOf(access[id]).name}`)}</div>`);
    const today = new Date(), month = new Date(); month.setDate(month.getDate() + 31);
    const now = `${p2(today.getHours())}:${p2(today.getMinutes())}`;
    const def = (f) => doc ? (doc.data[f.name] ?? "") : (f.default === "today" ? iso(today) : f.default === "month" ? iso(month) : f.default === "now" ? now : (f.default ?? ""));
    shell(doc ? "home" : "new", doc ? `Изменить: ${doc.title}` : t.name, `<div class="card">
      ${doc || complete(profile) ? "" : `<div class="warn" style="margin-bottom:14px">Сначала заполните <a href="#/profile">личный кабинет</a>.</div>`}
      <div id="msg"></div>
      <form id="df" autocomplete="off"><div class="grid">
      ${t.fields.map((f) => f.type === "list"
        ? `<div class="field-list" data-field="${f.name}"><span class="fl-label">${e(f.label)}</span><div class="fl-items" data-list="${f.name}"></div>
            <button type="button" class="btn ghost small fl-add">+ ${e(f.addLabel || "Добавить пункт")}</button></div>`
        : f.type === "checkbox"
        ? `<label class="check" data-field="${f.name}"><input type="checkbox" name="${f.name}" ${def(f) ? "checked" : ""}> ${e(f.label)}</label>`
        : `<label data-field="${f.name}" class="${f.type === "textarea" || f.wide ? "wide" : ""}">${e(f.label)}
        ${f.type === "textarea" ? `<textarea name="${f.name}" rows="${f.rows || 6}" placeholder="${e(f.placeholder || "")}" ${f.required ? "required" : ""}>${e(def(f))}</textarea>`
        : f.type === "url" ? `<input name="${f.name}" type="url" value="${e(def(f))}" placeholder="${e(f.placeholder || "https://")}" ${f.required ? "required" : ""}>`
        : f.type === "select" ? `<select name="${f.name}" ${f.required ? "required" : ""}>${f.options.map((o) =>
            `<option value="${e(o.value)}" ${String(def(f)) === o.value ? "selected" : ""}>${e(o.label)}</option>`).join("")}</select>`
        : f.type === "time" ? `<input name="${f.name}" type="text" inputmode="numeric" maxlength="5" placeholder="чч:мм"
            pattern="([01]\\d|2[0-3]):[0-5]\\d" title="Формат: часы:минуты, например 12:21" value="${e(def(f))}" ${f.required ? "required" : ""}>`
        : f.type === "date" ? `<span class="date-field">
          <input name="${f.name}" type="text" inputmode="numeric" maxlength="10" placeholder="дд/мм/гггг"
            pattern="\\d{2}/\\d{2}/\\d{4}" title="Формат: день/месяц/год, например 13/10/2026"
            value="${e(HBA.toDmy(def(f)))}" ${f.required ? "required" : ""}>
          <span class="cal" title="Выбрать в календаре">${icon("cal")}<input type="date" tabindex="-1" data-for="${f.name}"></span></span>`
        : `<input name="${f.name}" type="text" ${f.type === "money" ? 'inputmode="numeric"' : ""} ${f.lookup ? `list="dl-${f.name}" autocomplete="off"` : ""}
          value="${e(def(f))}" placeholder="${e(f.placeholder || "")}" ${f.required ? "required" : ""}>${f.lookup ? `<datalist id="dl-${f.name}"></datalist>` : ""}`}
        ${f.hint ? `<small class="muted">${e(f.hint)}</small>` : ""}</label>`).join("")}
      </div><div class="row">
        <button class="btn">${doc ? "Сохранить изменения" : "Сохранить"}</button>
        ${doc ? `<a class="btn ghost" href="#/doc/${doc.id}">Отмена</a>` : ""}
        <button type="button" class="btn ghost" id="preview">Предпросмотр</button></div></form></div>
      <div id="out"></div>`);
    const form = document.getElementById("df");
    // без браузерной истории ввода в полях документов
    const noHistory = () => form.querySelectorAll("input, textarea").forEach((el) => el.setAttribute("autocomplete", "off"));
    noHistory();
    // сумма прописью заполняется автоматически, пока её не правили вручную
    t.fields.filter((f) => f.wordsFrom).forEach((f) => {
      let auto = !doc;
      form[f.name].oninput = () => (auto = false);
      form[f.wordsFrom].addEventListener("input", () => { if (auto) form[f.name].value = dollarsToWords(form[f.wordsFrom].value); });
    });
    // поля дат: ввод день/месяц/год с автоматическими «/», плюс выбор в календаре
    t.fields.filter((f) => f.type === "date").forEach((f) => {
      const input = form[f.name], picker = form.querySelector(`input[data-for="${f.name}"]`);
      input.addEventListener("input", (ev) => {
        if (ev.inputType && ev.inputType.startsWith("delete")) return;
        const d = input.value.replace(/\D/g, "").slice(0, 8);
        input.value = d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
        input.setCustomValidity("");
      });
      input.addEventListener("change", () => input.setCustomValidity(input.value && !HBA.fromDmy(input.value) ? "Нет такой даты" : ""));
      picker.addEventListener("focus", () => { picker.value = HBA.fromDmy(input.value); });
      // календарь открывается по клику в любом месте кнопки, а не только по центру
      picker.closest(".cal").addEventListener("click", (ev) => {
        ev.preventDefault();
        picker.value = HBA.fromDmy(input.value);
        try { picker.showPicker(); } catch { picker.focus(); picker.click(); }
      });
      picker.addEventListener("change", () => {
        input.value = HBA.toDmy(picker.value); input.setCustomValidity("");
        input.dispatchEvent(new Event("change"));
      });
    });
    if (form.date && form.period_from) form.date.addEventListener("change", () => (form.period_from.value = form.date.value));

    // время: ввод чч:мм с автоматическим «:»
    t.fields.filter((f) => f.type === "time").forEach((f) => {
      const input = form[f.name];
      input.addEventListener("input", (ev) => {
        if (ev.inputType && ev.inputType.startsWith("delete")) return;
        const d = input.value.replace(/\D/g, "").slice(0, 4);
        input.value = d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
      });
    });
    // поля с условием when(values) показываются только когда нужны; скрытые не проверяются
    // поле-список: пункты можно добавлять, удалять и переставлять
    t.fields.filter((f) => f.type === "list").forEach((f) => {
      const box = form.querySelector(`[data-list="${f.name}"]`);
      const row = (val = "") => {
        const r = document.createElement("div");
        r.className = "fl-row";
        r.innerHTML = `<span class="fl-n"></span>${f.columns
          ? f.columns.map((c) => `<input type="${c.type || "text"}" data-k="${c.key}" placeholder="${e(c.placeholder || c.label)}" class="${c.wide ? "fl-wide" : ""}">`).join("")
          : `<input type="text" placeholder="${e(f.placeholder || "")}">`}
          <button type="button" class="btn ghost small" data-m="up" title="Выше">↑</button>
          <button type="button" class="btn ghost small" data-m="down" title="Ниже">↓</button>
          <button type="button" class="btn ghost small" data-m="del" title="Удалить">✕</button>`;
        if (f.columns) r.querySelectorAll("input[data-k]").forEach((i) => (i.value = (val && val[i.dataset.k]) || ""));
        else r.querySelector("input").value = val;
        r.querySelectorAll("input").forEach((el) => el.setAttribute("autocomplete", "off"));
        box.appendChild(r);
        return r;
      };
      const renumber = () => box.querySelectorAll(".fl-row").forEach((r, i, all) => {
        r.querySelector(".fl-n").textContent = `${i + 1}.`;
        r.querySelector('[data-m="up"]').disabled = i === 0 || r.closest("[data-field]").hidden;
        r.querySelector('[data-m="down"]').disabled = i === all.length - 1 || r.closest("[data-field]").hidden;
      });
      const start = doc && Array.isArray(doc.data[f.name]) && doc.data[f.name].length ? doc.data[f.name] : [""];
      start.forEach((x) => row(x));
      box.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-m]"); if (!b) return;
        const r = b.closest(".fl-row");
        if (b.dataset.m === "up" && r.previousElementSibling) box.insertBefore(r, r.previousElementSibling);
        if (b.dataset.m === "down" && r.nextElementSibling) box.insertBefore(r.nextElementSibling, r);
        if (b.dataset.m === "del") { r.remove(); if (!box.children.length) row(); }
        renumber();
      });
      form.querySelector(`[data-field="${f.name}"] .fl-add`).onclick = () => { row().querySelector("input").focus(); renumber(); };
      box.renumber = renumber;
      renumber();
    });
    const toggle = () => {
      const v = values();
      t.fields.filter((f) => f.when).forEach((f) => {
        const show = !!f.when(v);
        form.querySelector(`[data-field="${f.name}"]`).hidden = !show;
        form.querySelectorAll(`[data-field="${f.name}"] :is(input, select, button)`).forEach((el) => (el.disabled = !show));
        const list = form.querySelector(`[data-list="${f.name}"]`); if (list && show) list.renumber();
      });
    };
    form.addEventListener("change", toggle);
    const values = () => Object.fromEntries(t.fields.map((f) => {
      if (f.type === "checkbox") return [f.name, form[f.name].checked];
      if (f.type === "list" && f.columns) return [f.name, [...form.querySelectorAll(`[data-list="${f.name}"] .fl-row`)]
        .map((r) => Object.fromEntries([...r.querySelectorAll("input[data-k]")].map((i) => [i.dataset.k, i.value.trim()])))
        .filter((o) => Object.values(o).some(Boolean))];
      if (f.type === "list") return [f.name, [...form.querySelectorAll(`[data-list="${f.name}"] input`)].map((i) => i.value.trim()).filter(Boolean)];
      const v = form[f.name].value.trim();
      return [f.name, f.type === "date" ? HBA.fromDmy(v) : v];
    }));
    const check = () => {
      if (!doc && !complete(profile)) throw new Error("Сначала заполните личный кабинет");
      if (!form.reportValidity()) throw new Error("Заполните все поля");
      const v = values();
      const emptyList = t.fields.find((f) => f.type === "list" && f.required && !form.querySelector(`[data-field="${f.name}"]`).hidden && !v[f.name].length);
      if (emptyList) throw new Error(`Добавьте хотя бы один пункт: ${emptyList.label}`);
      const bad = t.fields.find((f) => f.type === "date" && !form[f.name].disabled && (f.required || form[f.name].value.trim()) && !HBA.fromDmy(form[f.name].value));
      if (bad) throw new Error(`Неверная дата: ${bad.label}. Формат день/месяц/год`);
    };
    toggle();
    // подстановка из ранее созданных документов (например, данные клиента из юр. договора по его номеру)
    t.fields.filter((f) => f.lookup).forEach(async (f) => {
      const L = f.lookup, input = form[f.name];
      let docs = [];
      try { docs = await Store.listDocsData(L.template); } catch { return; }
      const dl = document.getElementById(`dl-${f.name}`);
      dl.innerHTML = docs.map((d) => `<option value="${e(d.data[L.key] || "")}">${e(d.title)}</option>`).join("");
      const hint = document.createElement("small"); hint.className = "muted"; input.after(hint);
      const apply = (fill) => {
        const key = String(input.value).trim().toLowerCase();
        const d = key && docs.find((x) => String(x.data[L.key] || "").trim().toLowerCase() === key);
        hint.textContent = !key ? (docs.length ? "Начните вводить номер или выберите из списка" : "") : d ? `Найден: ${d.title}` : "Такой договор не найден, заполните данные вручную";
        if (d && fill) {
          if (input.value !== d.data[L.key]) input.value = d.data[L.key]; // как в договоре (регистр)
          Object.entries(L.fill).forEach(([name, get]) => { if (form[name]) form[name].value = get(d) ?? ""; });
          form.dispatchEvent(new Event("change"));
        }
      };
      input.addEventListener("input", () => apply(true));
      input.addEventListener("change", () => apply(true));
      apply(false);
    });
    const lawyerNow = () => (doc ? withRole(doc.data._lawyer) : lawyerFrom(profile));
    document.getElementById("preview").onclick = async () => {
      try { check(); } catch (x) { return msg(err(x.message)); }
      msg("");
      const out = document.getElementById("out");
      if (t.output === "text") return showText(out, t.render(values(), lawyerNow()));
      await showPages(out, t.id, values(), lawyerNow(), null);
    };
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        check();
        const v = values();
        // снимок данных адвоката на момент создания; при правке остаётся прежним
        v._lawyer = lawyerNow();
        if (doc && doc.data._forum) v._forum = doc.data._forum; // ссылка на пост форума сохраняется при правке
        const docId = doc ? (await Store.updateDoc(doc.id, t.title(v), v), doc.id) : await Store.saveDoc(t.id, t.title(v), v);
        location.hash = `#/doc/${docId}`;
      } catch (x) { msg(err(x.message)); }
    };
  }

  // ---------- просмотр документа ----------
  async function viewDoc(id) {
    const doc = await Store.getDoc(id);
    const t = HBA.templates[doc.template];
    const text = t && t.output === "text";
    const when = `${e(fmtDateTime(doc.created_at))}${doc.updated_at ? ` · изменён ${e(fmtDateTime(doc.updated_at))}` : ""}`;
    shell("home", doc.title, `<div class="card"><div class="card-head"><h2>${text ? "Текст для форума" : "Скачать"}</h2><span class="muted">${when}</span></div>
      <div class="row" id="btns">${text ? "" : `<span class="loading">Генерирую страницы…</span>`}</div></div>
      <div class="card forum-card"><div class="card-head"><h2>Пост на форуме</h2>${doc.data._forum ? `<a class="btn small ghost" href="${e(doc.data._forum)}" target="_blank" rel="noopener">Открыть пост ↗</a>` : ""}</div>
        <form id="ff" class="row" autocomplete="off"><input name="forum" type="url" placeholder="https://forum.../threads/..." value="${e(doc.data._forum || "")}" style="flex:1">
        <button class="btn ghost">Сохранить ссылку</button></form><div id="msg"></div></div>
      <div id="out"></div>`);
    document.getElementById("ff").onsubmit = async (ev) => {
      ev.preventDefault();
      const url = ev.target.forum.value.trim();
      try { await Store.updateDoc(doc.id, doc.title, { ...doc.data, _forum: url || undefined }); route(); }
      catch (x) { msg(err(x.message)); }
    };
    const btns = document.getElementById("btns");
    if (text) showText(document.getElementById("out"), t.render(doc.data, doc.data._lawyer), btns);
    else await showPages(document.getElementById("out"), doc.template, doc.data, doc.data._lawyer, btns);
    btns.insertAdjacentHTML("beforeend", `<a class="btn ghost" href="#/doc/${doc.id}/edit">Изменить</a>`);
  }

  // готовый текст (BB-код для форума) с кнопкой копирования
  function showText(out, text, btns) {
    out.innerHTML = `<div class="card"><div class="card-head"><h2>Готовый текст</h2>
        <button type="button" class="btn small" id="copy">Скопировать</button></div>
      <textarea class="bb" readonly rows="${Math.min(40, text.split("\n").length + Math.ceil(text.length / 110) + 1)}">${e(text)}</textarea></div>`;
    const ta = out.querySelector("textarea");
    const copy = async (b) => {
      try { await navigator.clipboard.writeText(text); } catch { ta.select(); document.execCommand("copy"); }
      const old = b.textContent; b.textContent = "Скопировано ✓"; setTimeout(() => (b.textContent = old), 1500);
    };
    out.querySelector("#copy").onclick = (ev) => copy(ev.target);
    if (btns) {
      btns.insertAdjacentHTML("afterbegin", `<button class="btn" id="copy2">Скопировать текст</button>`);
      document.getElementById("copy2").onclick = (ev) => copy(ev.target);
    }
  }

  async function viewEdit(id) {
    const doc = await Store.getDoc(id);
    if (!HBA.templates[doc.template]) throw new Error("Шаблон не найден");
    viewForm(doc.template, doc);
  }

  // просмотр страницы во весь экран: зум кнопками, колёсиком с Ctrl, клавишами + / - / 0, листание стрелками
  function openViewer(pngs, start) {
    let i = start, z = 1;
    const v = document.createElement("div");
    v.className = "viewer";
    v.innerHTML = `<div class="viewer-bar panel">
        <button class="btn ghost small" data-a="prev" title="Предыдущая">‹</button><span class="vp"></span>
        <button class="btn ghost small" data-a="next" title="Следующая">›</button>
        <span class="sep"></span>
        <button class="btn ghost small" data-a="out" title="Уменьшить">−</button><span class="vz"></span>
        <button class="btn ghost small" data-a="in" title="Увеличить">+</button>
        <button class="btn ghost small" data-a="fit" title="По размеру экрана">По экрану</button>
        <button class="btn ghost small" data-a="close" title="Закрыть (Esc)">✕</button></div>
      <div class="viewer-scroll"><img alt=""></div>`;
    document.body.appendChild(v);
    const img = v.querySelector("img"), sc = v.querySelector(".viewer-scroll");
    const draw = () => {
      img.src = pngs[i];
      img.style.height = `${Math.round((sc.clientHeight - 32) * z)}px`;
      v.querySelector(".vp").textContent = `${i + 1} / ${pngs.length}`;
      v.querySelector(".vz").textContent = `${Math.round(z * 100)}%`;
      v.querySelector('[data-a="prev"]').disabled = i === 0;
      v.querySelector('[data-a="next"]').disabled = i === pngs.length - 1;
    };
    const zoom = (k) => { z = Math.min(5, Math.max(0.25, Math.round(z * k * 100) / 100)); draw(); };
    const close = () => { v.remove(); document.removeEventListener("keydown", key); };
    const act = { prev: () => { if (i > 0) { i--; draw(); } }, next: () => { if (i < pngs.length - 1) { i++; draw(); } },
      in: () => zoom(1.25), out: () => zoom(0.8), fit: () => { z = 1; draw(); }, close };
    const key = (ev) => {
      const k = { Escape: "close", ArrowLeft: "prev", ArrowRight: "next", "+": "in", "=": "in", "-": "out", "0": "fit" }[ev.key];
      if (k) { ev.preventDefault(); act[k](); }
    };
    v.querySelector(".viewer-bar").onclick = (ev) => { const b = ev.target.closest("[data-a]"); if (b) act[b.dataset.a](); };
    sc.onclick = (ev) => { if (ev.target === sc) close(); };
    img.onclick = () => (z === 1 ? zoom(2) : act.fit());
    sc.addEventListener("wheel", (ev) => { if (ev.ctrlKey) { ev.preventDefault(); zoom(ev.deltaY < 0 ? 1.1 : 0.9); } }, { passive: false });
    document.addEventListener("keydown", key);
    draw();
  }

  async function showPages(out, templateId, values, lawyer, btns) {
    const t = HBA.templates[templateId];
    out.innerHTML = `<p class="loading">Генерирую страницы…</p>`;
    const pages = await HBA.renderPages(templateId, values, lawyer, $render);
    const pngs = await HBA.pagesToPng(pages, templateId);
    $render.innerHTML = "";
    const base = t.fileName(values, lawyer);
    out.innerHTML = `<div class="pages">${pngs.map((p, i) => `<div class="page panel"><img src="${p}" alt="Страница ${i + 1}">
      <a href="#" data-png="${i}">${e(base)}_p${i + 1}.png</a></div>`).join("")}</div>`;
    out.querySelectorAll(".page img").forEach((img, i) => (img.onclick = () => openViewer(pngs, i)));
    out.querySelectorAll("[data-png]").forEach((a) => (a.onclick = (ev) => {
      ev.preventDefault(); HBA.download(pngs[+a.dataset.png], `${base}_p${+a.dataset.png + 1}.png`);
    }));
    if (btns) {
      btns.innerHTML = `<button class="btn" id="zip">Все страницы PNG (zip)</button>
        <button class="btn ghost" id="pdf">PDF</button>`;
      document.getElementById("zip").onclick = async () => HBA.download(await HBA.pngsToZip(pngs, base), `${base}_png.zip`);
      document.getElementById("pdf").onclick = () => HBA.download(HBA.pngsToPdf(pngs, templateId), `${base}.pdf`);
    }
  }

  // ---------- администрирование ----------
  const groupOptions = (sel, withNone) => (withNone ? `<option value="">Все (без ограничений)</option>` : "") +
    groups.map((g) => `<option value="${e(g.id)}" ${g.id === sel ? "selected" : ""}>${e(g.name)} (уровень ${g.level})</option>`).join("");

  async function viewUsers() {
    const users = await Store.listUsers();
    shell("users", "Пользователи", `<div class="card"><div class="card-head"><h2>Все пользователи</h2><span class="muted">${users.length}</span></div>
      <div id="msg"></div>
      <table><tr><th>Discord</th><th>ФИО</th><th>Зарегистрирован</th><th>Группа</th></tr>
      ${users.map((u) => `<tr><td>@${e(u.username || "—")}</td><td>${e(u.full_name || "—")}</td>
        <td class="muted">${u.created_at ? e(fmtDate(u.created_at)) : "—"}</td>
        <td><select data-user="${e(u.id)}">${groupOptions(u.group_id)}</select></td></tr>`).join("")}
      </table></div>`);
    document.querySelectorAll("[data-user]").forEach((s) => (s.onchange = async () => {
      try {
        await Store.setUserGroup(s.dataset.user, s.value);
        msg(`<div class="ok">Группа изменена</div>`);
        if (s.dataset.user === profile.id) { profile = null; route(); }
      } catch (x) { await viewUsers(); msg(err(x.message)); }
    }));
  }

  function viewGroups() {
    shell("groups", "Группы", `<div class="card"><div class="card-head"><h2>Группы</h2></div>
      <p class="muted" style="margin-top:-6px">Чем выше уровень, тем больше доступ. Шаблон, открытый с группы, доступен ей и всем группам выше.</p>
      <div id="msg"></div>
      <table><tr><th>Название (англ.)</th><th>Название (рус.)</th><th>Уровень</th><th></th></tr>
      ${groups.map((g) => `<tr><td><input data-name="${e(g.id)}" value="${e(g.name)}" style="width:100%"></td>
        <td><input data-nameru="${e(g.id)}" value="${e(g.name_ru || "")}" style="width:100%"></td>
        <td><input data-level="${e(g.id)}" type="number" min="1" max="1000" value="${g.level}" style="width:100px"></td>
        <td class="actions"><button class="btn ghost small" data-save="${e(g.id)}">Сохранить</button>
          ${g.id === "admin" ? "" : `<button class="link danger" data-delg="${e(g.id)}">Удалить</button>`}</td></tr>`).join("")}
      </table></div>
      <div class="card"><h2>Новая группа</h2>
      <form id="ng" class="row" style="align-items:flex-end">
        <label style="flex:1;margin:0">Название (англ.)<input name="name" required placeholder="Senior Lawyer"></label>
        <label style="flex:1;margin:0">Название (рус.)<input name="name_ru" placeholder="Старший адвокат"></label>
        <label style="width:140px;margin:0">Уровень<input name="level" type="number" min="1" max="1000" required placeholder="30"></label>
        <button class="btn">${icon("plus")}Добавить</button></form></div>`);
    const reload = async (ok) => { groups = await Store.listGroups(); viewGroups(); if (ok) msg(`<div class="ok">${e(ok)}</div>`); };
    document.querySelectorAll("[data-save]").forEach((b) => (b.onclick = async () => {
      const id = b.dataset.save;
      try { await Store.updateGroup(id, document.querySelector(`[data-name="${id}"]`).value, document.querySelector(`[data-nameru="${id}"]`).value, document.querySelector(`[data-level="${id}"]`).value); reload("Сохранено"); }
      catch (x) { msg(err(x.message)); }
    }));
    document.querySelectorAll("[data-delg]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Удалить группу?")) return;
      try { await Store.deleteGroup(b.dataset.delg); reload("Группа удалена"); } catch (x) { msg(err(x.message)); }
    }));
    document.getElementById("ng").onsubmit = async (ev) => {
      ev.preventDefault();
      try { await Store.addGroup(ev.target.name.value, ev.target.name_ru.value, ev.target.level.value); reload("Группа добавлена"); } catch (x) { msg(err(x.message)); }
    };
  }

  function viewAccess() {
    shell("access", "Доступ к шаблонам", `<div class="card"><div class="card-head"><h2>Минимальная группа для шаблона</h2></div>
      <p class="muted" style="margin-top:-6px">Шаблоном могут пользоваться выбранная группа и все группы с уровнем выше. Проверяется и на сервере.</p>
      <div id="msg"></div>
      <table><tr><th>Шаблон</th><th>Доступен с группы</th></tr>
      ${Object.values(HBA.templates).map((t) => `<tr><td>${e(t.name)}<br><small class="muted">${e(t.id)}</small></td>
        <td><select data-tpl="${e(t.id)}">${groupOptions(access[t.id], true)}</select></td></tr>`).join("")}
      </table></div>`);
    document.querySelectorAll("[data-tpl]").forEach((s) => (s.onchange = async () => {
      try { await Store.setTemplateAccess(s.dataset.tpl, s.value || null); access = await Store.getTemplateAccess(); msg(`<div class="ok">Сохранено</div>`); }
      catch (x) { msg(err(x.message)); }
    }));
  }

  HBA.fontCss(); // рукописный шрифт для подписи в личном кабинете
  route();
})();
