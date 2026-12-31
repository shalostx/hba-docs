// Интерфейс сайта: маршруты по #/..., вход по логину и паролю, кабинет, документы, администрирование.
(() => {
  const $root = document.getElementById("root");
  const $render = document.getElementById("render-area");
  const e = HBA.escape;
  let profile = null, groups = [], access = {}, banned = false;
  let appCount = 0; // заявок на рассмотрении (для заместителя и выше)
  let flash = ""; // сообщение для следующего экрана (например, «Черновик сохранён»)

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
    news: '<path d="M3 10v4h3l6 4V6L6 10z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
    log: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>',
    forum: '<path d="M4 5h16v11H9l-5 4z"/>',
    inbox: '<path d="M4 13 7 4h10l3 9v7H4z"/><path d="M4 13h5l1.5 3h3L15 13h5"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    folder: '<path d="M3 6h6l2 3h10v11H3z"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
  };
  const icon = (n) => `<svg class="ico" viewBox="0 0 24 24">${ICONS[n]}</svg>`;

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
  const isHead = () => profile?.group_id === "head";
  // заявка: new → pending → approved | rejected; пока не одобрена, доступен только личный кабинет (проверяет и сервер)
  const statusOf = (p) => p?.status || "approved";
  const isApproved = () => statusOf(profile) === "approved";
  const canReview = () => isApproved() && myLevel() >= (groupOf("deputy").level || 60);
  const STATUS = { new: ["Заявка не отправлена", "draft"], pending: ["Заявка на рассмотрении", "draft"], approved: ["Одобрен", "free"], rejected: ["В заявке отказано", "ban"] };
  const statusPill = (s) => `<span class="pill ${STATUS[s][1]}">${STATUS[s][0]}</span>`;
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : ""); // ссылку вписывает сам заявитель
  const canUse = (tplId) => !access[tplId] || groupOf(access[tplId]).level <= myLevel();
  const groupPill = (id) => `<span class="pill ${id === "admin" ? "admin" : ""}"><span class="dot"></span>${e(groupOf(id).name)}</span>`;
  const msg = (h) => { const m = document.getElementById("msg"); if (m) m.innerHTML = h; };

  // диалог в стиле сайта вместо системных confirm/prompt: ask(text) → true/false, ask(text, {input:true}) → строка или null
  function ask(text, { input = false, required = false, ok = "Да", danger = false, placeholder = "" } = {}) {
    return new Promise((res) => {
      const m = document.createElement("div");
      m.className = "modal";
      m.innerHTML = `<form class="modal-box card" autocomplete="off"><p>${e(text)}</p>
        ${input ? `<input name="v" type="text" placeholder="${e(placeholder)}" ${required ? 'required pattern=".*\\S.*" title="Заполните это поле"' : ""}>` : ""}
        <div class="row"><button class="btn ${danger ? "danger-btn" : ""}">${e(ok)}</button><button type="button" class="btn ghost" data-no>Отмена</button></div></form>`;
      document.body.appendChild(m);
      const f = m.querySelector("form");
      const done = (v) => { m.remove(); document.removeEventListener("keydown", esc); res(v); };
      const esc = (ev) => { if (ev.key === "Escape") done(input ? null : false); };
      document.addEventListener("keydown", esc);
      f.onsubmit = (ev) => { ev.preventDefault(); done(input ? f.v.value.trim() : true); };
      m.querySelector("[data-no]").onclick = () => done(input ? null : false);
      m.onclick = (ev) => { if (ev.target === m) done(input ? null : false); };
      (f.v || f.querySelector(".btn")).focus();
    });
  }

  // ---------- тема ----------
  // выбранная тема ставится до отрисовки страницы (скрипт в index.html), по умолчанию тёмная
  const isLight = () => document.documentElement.dataset.theme === "light";
  function setTheme(name) {
    document.documentElement.dataset.theme = name;
    localStorage.setItem("hba-theme", name);
    document.querySelector('meta[name="theme-color"]').content = name === "light" ? "#e6eff5" : "#0e1820";
    document.querySelectorAll("[data-theme-btn]").forEach((b) => (b.innerHTML = themeLabel()));
  }
  const themeLabel = () => `${icon(isLight() ? "moon" : "sun")}${isLight() ? "Тёмная тема" : "Светлая тема"}`;
  document.addEventListener("click", (ev) => { if (ev.target.closest("[data-theme-btn]")) setTheme(isLight() ? "dark" : "light"); });
  // анимации включены у всех, выключаются здесь же, в меню аккаунта (выбор помнит браузер)
  const motionOn = () => document.documentElement.dataset.motion !== "off";
  const motionLabel = () => `${icon("spark")}Анимации: ${motionOn() ? "вкл" : "выкл"}`;
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-motion-btn]");
    if (!b) return;
    if (motionOn()) document.documentElement.dataset.motion = "off"; else delete document.documentElement.dataset.motion;
    localStorage.setItem("hba-motion", motionOn() ? "on" : "off");
    b.innerHTML = motionLabel();
  });
  // выпадающие меню закрываются после выбора, по клику мимо и по Esc
  const closeMenus = (keep) => document.querySelectorAll("details.menu[open]").forEach((d) => { if (d !== keep) d.open = false; });
  document.addEventListener("click", (ev) => { const m = ev.target.closest("details.menu"); closeMenus(m && !ev.target.closest(".menu-list :is(a, button)") ? m : null); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") closeMenus(); });

  // ---------- каркас ----------
  let shownHash = null; // адрес показанной вкладки: при переходе на другую страницу открывается сверху
  // side — что показать справа (документ), fit — всё на одном экране, pick — документ выбирают в списке, tools — кнопки рядом с заголовком
  function shell(active, title, body, { side = "", fit = false, pick = fit, tools = "", docFirst = false, sideLabel = "Документ" } = {}) {
    if (routing !== null && routing !== location.hash) throw STALE;
    const nav = (href, key, text) => `<a href="${href}" class="${active === key ? "active" : ""}" ${active === key ? 'aria-current="page"' : ""}>${text}</a>`;
    const nick = profile.login || profile.username || profile.discord || "user", ok = isApproved();
    const count = appCount ? `<span class="count" title="Заявок ждут решения: ${appCount}">${appCount}</span>` : "";
    const manage = [
      canReview() && nav("#/applications", "applications", `${icon("inbox")}Заявки${count}`),
      isHead() && nav("#/staff", "staff", `${icon("users")}Сотрудники`),
      ...(ok && isAdmin() ? [nav("#/admin/users", "users", `${icon("users")}Пользователи`), nav("#/admin/bans", "bans", `${icon("ban")}Чёрный список`),
        nav("#/admin/log", "log", `${icon("log")}Журнал действий`), nav("#/admin/groups", "groups", `${icon("layers")}Группы`), nav("#/admin/access", "access", `${icon("lock")}Доступ к шаблонам`)] : []),
    ].filter(Boolean);
    const inManage = ["applications", "staff", "users", "bans", "log", "groups", "access"].includes(active);
    const head = `<div class="ui-head"><h1>${e(title)}</h1>${tools ? `<div class="row">${tools}</div>` : ""}</div>`;
    const view = `<div id="view">${flash ? `<div class="${flash.warn ? "warn" : "ok"}">${e(flash.warn || flash)}</div>` : ""}${body}</div>`;
    const reveal = swap();
    $root.innerHTML = `<div class="app">
      <header class="ui-top">
        <a class="logo" href="#/">HBA Docs</a>
        <nav class="nav" aria-label="Разделы">
          ${ok ? nav("#/", "new", "Создать") + nav("#/docs", "home", "Документы") + nav("#/cases", "cases", "Дела") + nav("#/clients", "clients", "Клиенты") + nav("#/news", "news", "Новости") : nav("#/profile", "profile", "Личный кабинет")}
          ${manage.length ? `<details class="menu"><summary class="${inManage ? "active" : ""}">Управление${count}</summary><div class="menu-list">${manage.join("")}</div></details>` : ""}
        </nav>
        <span class="ui-gap"></span>
        ${Store.demo ? `<span class="pill demo">Демо-режим</span>` : ""}
        ${ok ? `<div class="search">${icon("search")}<input type="search" id="gq" aria-label="Поиск по документам" placeholder="Номер или клиент" autocomplete="off"></div>
          <div class="bell" id="bell"><button type="button" class="btn ghost icon bell-btn" id="bell-btn" aria-label="Уведомления" aria-expanded="false">${icon("bell")}<span class="bell-n" id="bell-n" hidden></span></button><div class="bell-panel" id="bell-panel" hidden></div></div>` : ""}
        <details class="menu right"><summary class="avatar" aria-label="Мой аккаунт" title="${e(profile.full_name || nick)}">${e(nick[0].toUpperCase())}</summary>
          <div class="menu-list"><div class="me"><div class="who"><b>${e(profile.full_name || nick)}</b><span class="muted">@${e(nick)}</span>${ok ? groupPill(profile.group_id) : statusPill(statusOf(profile))}</div></div>
            <a href="#/profile">${icon("user")}Личный кабинет</a>
            <button type="button" data-theme-btn>${themeLabel()}</button>
            <button type="button" data-motion-btn>${motionLabel()}</button>
            <button type="button" id="logout">${icon("logout")}Выйти</button></div></details>
      </header>
      <main class="main">${side ? `<div class="ui-split ${fit ? "fit" : ""} ${pick ? "pick" : ""} ${docFirst ? "doc-first" : ""}"><div class="ui-left">${head}${view}</div><aside class="ui-right" aria-label="${sideLabel}">${side}</aside></div>` : head + view}</main></div>`;
    flash = "";
    Shots.bind($root); // поля для скриншотов (js/shots.js)
    bindBell();
    if (shownHash !== location.hash) { shownHash = location.hash; window.scrollTo(0, 0); }
    reveal();
    // поиск из шапки: на главной фильтрует список сразу, с других страниц открывает её по Enter
    const nav1 = $root.querySelector(".nav"), cur = nav1.querySelector(".active"); // на телефоне меню прокручивается вбок
    if (cur) nav1.scrollLeft = cur.offsetLeft - nav1.offsetLeft - 60;
    const gq = document.getElementById("gq");
    if (gq) gq.onkeydown = (ev) => { if (ev.key === "Enter" && active !== "home" && gq.value.trim()) { home.q = gq.value; home.tab = "all"; location.hash = "#/docs"; } };
    document.getElementById("logout").onclick = async () => { await Store.signOut(); profile = null; resetBell(); Object.assign(home, { id: null, q: "", tab: "all" }); if (location.hash && location.hash !== "#/") location.hash = "#/"; else route(); };
  }
  const paper = (dock = "") => `<div class="sheet"><div class="pages" role="group" aria-label="Страницы документа"></div><div class="paper" id="paper"><div class="sk-paper" role="status" aria-label="Готовлю документ">${"<i></i>".repeat(9)}</div></div></div><div class="dock" id="dock">${dock}</div>`;

  // ---------- колокольчик уведомлений ----------
  // Уведомления считаются по документам (js/deadlines.js); в базе хранится только то, что уже прочитано.
  const bell = { owner: null, docs: [], seen: new Set(), at: 0, seq: 0 };
  const resetBell = () => { Object.assign(bell, { owner: null, docs: [], seen: new Set(), at: 0 }); bell.seq++; document.title = "HBA Docs"; };
  const localSeen = () => `hba-seen-${profile?.id}`;
  async function loadBell() {
    if (!profile || banned || !isApproved()) return;
    const my = ++bell.seq, id = profile.id;
    const read = () => { try { return JSON.parse(localStorage.getItem(localSeen()) || "[]"); } catch { return []; } };
    // если schema.sql ещё не обновлён, прочитанное запоминается только в этом браузере
    const [docs, seen] = await Promise.all([Store.listDocs().catch(() => null), Store.listSeen().catch(() => [])]);
    if (my !== bell.seq || !docs || profile?.id !== id) return;
    Object.assign(bell, { owner: id, docs, seen: new Set([...seen, ...read()]), at: Date.now() });
    paintBell();
  }
  // новые заявки на регистрацию (для заместителя и выше); число считает route()
  const appItems = () => (canReview() && appCount ? [{ key: `apps:${appCount}:${iso(new Date())}`, level: "warn", href: "#/applications",
    title: "Заявки на регистрацию", text: `Ждут решения: ${appCount}` }] : []);
  const bellItems = () => (bell.owner && bell.owner === profile?.id ? [...appItems(), ...Deadlines.notifications(bell.docs, Date.now())] : []);
  function paintBell() {
    const n = document.getElementById("bell-n"), panel = document.getElementById("bell-panel");
    if (!n) return;
    const items = bellItems(), fresh = items.filter((x) => !bell.seen.has(x.key));
    n.hidden = !fresh.length; n.textContent = fresh.length > 99 ? "99+" : fresh.length;
    document.getElementById("bell-btn").title = fresh.length ? `Новых уведомлений: ${fresh.length}` : "Уведомления";
    document.title = fresh.length ? `(${fresh.length}) HBA Docs` : "HBA Docs";
    if (panel.hidden) return;
    const old = panel.querySelector(".bell-list")?.scrollTop || 0;
    panel.innerHTML = `<div class="card-head"><h2>Уведомления</h2>${fresh.length ? `<button type="button" class="link" id="bell-all">Прочитать все</button>` : ""}</div>
      <div class="bell-list">${items.length ? items.map((x) => `<div class="bell-item ${x.level} ${bell.seen.has(x.key) ? "seen" : ""}">
        <a href="${e(x.href)}" data-seen="${e(x.key)}"><b>${e(x.title)}</b><span>${e(x.text)}</span></a>
        ${x.complain && canUse("prosecutor_complaint") ? `<a class="btn small ghost" href="#/new/prosecutor_complaint/request/${x.complain}" data-seen="${e(x.key)}">Создать жалобу</a>` : ""}</div>`).join("")
        : `<p class="muted">Уведомлений нет. Здесь появятся сроки ответов на запросы и окончание договоров.</p>`}</div>`;
    panel.querySelector(".bell-list").scrollTop = old;
    panel.querySelectorAll("[data-seen]").forEach((a) => (a.onclick = () => { markSeen([a.dataset.seen]); toggleBell(false); }));
    const all = document.getElementById("bell-all");
    if (all) all.onclick = () => markSeen(fresh.map((x) => x.key));
  }
  async function markSeen(keys) {
    keys = keys.filter((k) => !bell.seen.has(k));
    if (!keys.length) return;
    keys.forEach((k) => bell.seen.add(k));
    const store = localSeen();
    paintBell();
    try { await Store.markSeen(keys); }
    catch { localStorage.setItem(store, JSON.stringify([...bell.seen].slice(-1000))); }
  }
  function toggleBell(open) {
    const panel = document.getElementById("bell-panel");
    if (!panel || panel.hidden === !open) return;
    panel.hidden = !open;
    document.getElementById("bell-btn").setAttribute("aria-expanded", String(open));
    paintBell();
  }
  function bindBell() {
    if (!document.getElementById("bell")) return;
    document.getElementById("bell-btn").onclick = () => toggleBell(document.getElementById("bell-panel").hidden);
    paintBell();
  }
  document.addEventListener("pointerdown", (ev) => { if (!ev.target.closest("#bell")) toggleBell(false); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") toggleBell(false); });

  // ---------- таймеры сроков ----------
  // <… data-due="мс"> раз в секунду обновляет подпись; [data-over] и [data-wait] видны после срока и до него
  function tickDue() {
    const now = Date.now();
    document.querySelectorAll("[data-bar]").forEach((el) => (el.style.width = `${Math.min(100, Math.max(4, 100 - (+el.dataset.bar - now) / ((+el.dataset.span || 24) * 36e3)))}%`)); // какая часть срока прошла
    document.querySelectorAll("[data-due]").forEach((el) => {
      const ms = +el.dataset.due - now, over = ms <= 0;
      el.classList.toggle("over", over);
      const text = el.dataset.clock !== undefined ? Deadlines.clock(ms) : el.dataset.big !== undefined ? `${Deadlines.left(ms)}${over ? " назад" : ""}` : el.dataset.until !== undefined ? `Срок ${over ? "истёк" : "до"} ${el.dataset.until}` : over ? `Просрочен на ${Deadlines.left(ms)}` : `Осталось ${Deadlines.left(ms)}`;
      if (el.textContent !== text) el.textContent = text;
      const box = el.closest("[data-duebox]");
      if (box) { box.querySelectorAll("[data-over]").forEach((x) => (x.hidden = !over)); box.querySelectorAll("[data-wait]").forEach((x) => (x.hidden = over)); }
    });
  }
  setInterval(tickDue, 1000);
  // напоминания появляются и без перезагрузки: раз в минуту пересчёт, раз в 5 минут свежие документы
  setInterval(() => { if (!profile) return; if (Date.now() - bell.at > 300e3) loadBell(); else paintBell(); }, 60e3);

  // отметка срока в списке документов
  function duePill(d, docs) {
    const st = Deadlines.requestState(d, docs, Date.now());
    if (st === "answered") return ` <span class="pill free">Ответ получен</span>`;
    if (st === "complaint") return ` <span class="pill">Жалоба создана</span>`;
    if (st) return ` <span class="pill due" data-due="${+Deadlines.requestDue(d)}"></span>`;
    const c = Deadlines.contractEnding(d, docs, Date.now());
    return c ? ` <span class="pill ${c.days < 0 ? "ban" : "draft"}">${e(c.text)}</span>` : "";
  }

  // карточка срока на странице адвокатского запроса: таймер, отметка «ответ получен», кнопка жалобы
  function dueCard(doc, docs, mine) {
    const d = { ...doc, num: doc.data.number, client: doc.data.client_name, date: doc.data.date, time: doc.data.time, term: doc.data._term, answer: doc.data._answer };
    const st = Deadlines.requestState(d, docs, Date.now());
    if (!st) return "";
    const due = Deadlines.requestDue(d), a = doc.data._answer, c = Deadlines.complaintFor(d, docs);
    const until = due ? `Срок ответа: до ${fmtDateTime(due)}` : "";
    if (st === "answered") {
      const url = safeUrl(a.url), late = due && a.at && new Date(a.at) > due;
      return `<div class="card due-card"><div class="card-head"><h2>${icon("check")}Ответ получен</h2><span class="muted">${e(until)}</span></div>
        <div class="row"><span class="muted">Отмечено ${e(fmtDateTime(a.at))}${late ? ", после срока" : ""}</span>
        ${url ? `<a class="btn small ghost" href="${e(url)}" target="_blank" rel="noopener">Открыть ответ ↗</a>` : ""}
        ${mine ? `<button type="button" class="link danger" id="unanswer">Снять отметку</button>` : ""}</div><div id="dmsg"></div></div>`;
    }
    const complaint = c ? `<a class="btn ghost" href="#/doc/${c.id}${c.draft ? "/edit" : ""}">${icon("file")}${c.draft ? "Продолжить жалобу" : "Открыть жалобу"}</a>`
      : canUse("prosecutor_complaint") ? `<a class="btn ghost" data-over href="#/new/prosecutor_complaint/request/${doc.id}" hidden>${icon("file")}Создать жалобу</a>` : "";
    return `<div class="card due-card" data-duebox><div class="card-head"><h2>${icon("clock")}<span data-wait>До конца срока ответа:</span><span data-over hidden>Срок ответа истёк, просрочка:</span></h2><span class="muted">${e(until)}</span></div>
      <div class="row due-row"><span class="due-clock" data-due="${+due}" data-clock></span>${mine ? complaint : ""}</div>
      ${mine ? `<form id="af" autocomplete="off"><input name="url" data-shot type="url" pattern="https?://.+" title="Ссылка начинается с https://" placeholder="Ссылка на ответ (скриншот, пост, альбом)" required>
        <button class="btn ghost">${icon("check")}Ответ получен</button></form><div id="dmsg"></div>` : ""}</div>`;
  }
  function bindDue(doc) {
    const save = async (answer) => {
      try { await Store.updateDoc(doc.id, doc.title, { ...doc.data, _answer: answer }); route(); }
      catch (x) { document.getElementById("dmsg").innerHTML = err(x.message); }
    };
    const af = document.getElementById("af"), un = document.getElementById("unanswer");
    if (af) af.onsubmit = (ev) => { ev.preventDefault(); save({ url: af.url.value.trim(), at: new Date().toISOString() }); };
    if (un) un.onclick = async () => { if (await ask("Снять отметку «Ответ получен»?", { ok: "Снять" })) save(undefined); };
  }

  // ---------- маршрутизация ----------
  // страницы открываются по одной. Если во время загрузки ушли на другую, прежняя уже не рисуется (см. shell) и не затирает новую
  const STALE = new Error("страница уже закрыта");
  let routing = null, again = false;
  async function route() {
    again = true;
    if (routing !== null) return;
    while (again) { again = false; routing = location.hash; await openPage().catch((x) => console.error(x)); }
    routing = null;
    tickDue();
    if (document.getElementById("bell")) loadBell();
  }
  // ---------- смена страниц ----------
  // Экран никогда не бывает пустым: прежняя страница остаётся, пока новая не готова, и растворяется в ней.
  // Если загрузка дольше SKEL_AFTER, прежняя растворяется в серой заготовке, а заготовка — в готовой странице.
  const SKEL_AFTER = 120, SKEL_IN = 280, SKEL_HOLD = 480, FADE = 380; // мс
  const EASE = "cubic-bezier(0.4, 0, 0.4, 1)";
  let waitTimer = null, skelAt = 0; // skelAt — когда появилась заготовка (0 — её нет)
  const bars = (n, cls = "") => `<div class="sk-list ${cls}">${"<i></i>".repeat(n)}</div>`;
  const navLink = () => $root.querySelector(`.nav a[href="${CSS.escape(location.hash || "#/")}"]`);
  function skeleton() {
    const [page = "new", arg] = (location.hash || "#/").slice(1).split("/").filter(Boolean);
    const split = ["docs", "doc", "case", "cases", "clients"].includes(page) || (page === "new" && arg), tiles = page === "new" && !arg;
    // заголовок раздела известен заранее, поэтому он сразу настоящий и не мигает
    const name = tiles ? "Создать документ" : [...(navLink()?.childNodes || [])].filter((n) => n.nodeType === 3).map((n) => n.data).join("").trim();
    const head = `<div class="ui-head">${name ? `<h1>${e(name)}</h1>` : "<b></b>"}</div>`;
    const body = tiles ? bars(6, "tiles") : split ? bars(page === "new" ? 7 : 5) : `<div class="card"><b></b>${bars(5, "rows")}</div>`;
    return `<div class="sk" role="status" aria-label="Загружаю страницу">${split ? `<div class="ui-split"><div>${head}${body}</div><div class="ui-right"><div class="paper"><div class="sk-paper">${"<i></i>".repeat(9)}</div></div></div></div>` : head + body}</div>`;
  }
  // снимок показанной страницы поверх новой: без id, имён и обработчиков, чтобы код новой страницы его не видел
  function ghost(main) {
    const r = main.getBoundingClientRect(), g = document.createElement("div"), copy = main.cloneNode(true);
    const scrolled = ".docs-list, .paper-text, .table-scroll", from = [...main.querySelectorAll(scrolled)].map((x) => [x.scrollTop, x.scrollLeft]);
    const right = main.querySelector(".ui-right")?.getBoundingClientRect().top;
    const tone = [...main.querySelectorAll(".sk :is(b, i)")].map((x) => getComputedStyle(x).opacity);
    copy.querySelectorAll(".sk :is(b, i)").forEach((x, i) => (x.style.opacity = tone[i]));
    [copy, ...copy.querySelectorAll("*")].forEach((x) => {
      if (x.id) { x.classList.add(`g-${x.id}`); x.removeAttribute("id"); }
      for (const a of [...x.attributes]) if (/^(name|for|form|role|aria-.*|data-.*|title)$/.test(a.name)) x.removeAttribute(a.name);
    });
    copy.className = "main"; g.className = "app snap"; g.inert = true; g.setAttribute("aria-hidden", "true");
    Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px` });
    // страница была прокручена: шапка вернётся наверх, снимок под неё не залезает
    const top = document.querySelector(".ui-top")?.offsetHeight + 22 || 0;
    if (window.scrollY > 0 && r.top < top) g.style.clipPath = `inset(${top - r.top}px -40px -40px)`;
    g.appendChild(copy); $root.parentElement.appendChild(g);
    copy.querySelectorAll(scrolled).forEach((x, i) => { [x.scrollTop, x.scrollLeft] = from[i]; });
    const gr = copy.querySelector(".ui-right"); // документ справа «прилипает» при прокрутке: в снимке он на том же месте
    if (gr) gr.style.transform = `translateY(${right - gr.getBoundingClientRect().top}px)`;
    return g;
  }
  const fade = (el, frames, opt) => { const a = el.animate(frames, { easing: "linear", fill: "both", ...opt }); a.onfinish = a.oncancel = () => el.classList.contains("snap") ? el.remove() : a.cancel(); return a; };
  const shownOpacity = (main) => +getComputedStyle(main).opacity * (main.querySelector(".sk") ? +getComputedStyle(main.querySelector(".sk")).opacity : 1);
  function leave() {
    const main = $root.querySelector(".app > .main");
    clearTimeout(waitTimer);
    if (!main) return;
    main.classList.add("leaving");
    const link = navLink(); // вкладка подсвечивается сразу, не дожидаясь загрузки
    if (link) {
      $root.querySelectorAll(".nav .active").forEach((a) => { a.classList.remove("active"); a.removeAttribute("aria-current"); });
      link.classList.add("active"); link.setAttribute("aria-current", "page");
      link.closest(".menu")?.querySelector("summary").classList.add("active");
    }
    waitTimer = setTimeout(() => {
      if (!main.isConnected) return;
      if (motionOn()) { const o = shownOpacity(main), g = ghost(main); fade(g, [{ opacity: o, easing: EASE }, { opacity: 0 }], { duration: SKEL_IN }); }
      main.getAnimations().forEach((a) => a.cancel());
      main.innerHTML = skeleton(); skelAt = performance.now();
      window.scrollTo(0, 0);
      if (motionOn()) fade(main.firstElementChild, [{ opacity: 0, easing: EASE }, { opacity: 1 }], { duration: SKEL_IN });
    }, SKEL_AFTER);
  }
  // вызывается из shell(): before() — перед заменой страницы, результат — после неё
  function swap() {
    clearTimeout(waitTimer);
    const old = $root.querySelector(".app > .main"), moved = shownHash !== location.hash, at = skelAt;
    skelAt = 0;
    if (!moved || !motionOn()) return () => {};
    const o = old ? shownOpacity(old) : 0, g = old && ghost(old);
    // заготовка, едва появившись, не пропадает: сначала дозреет, потом растворится. Страница под ней уже работает
    const hold = at ? Math.max(0, at + SKEL_HOLD - performance.now()) : 0, total = hold + FADE;
    return () => {
      if (g) fade(g, hold ? [{ opacity: o, easing: EASE }, { opacity: 1, offset: Math.min(hold, SKEL_IN * (1 - o)) / total }, { opacity: 1, offset: hold / total, easing: EASE }, { opacity: 0 }]
        : [{ opacity: o, easing: EASE }, { opacity: 0 }], { duration: total });
      fade($root.querySelector(".app > .main"), [{ opacity: 0, easing: EASE }, { opacity: 1 }], { duration: FADE, delay: hold });
    };
  }
  async function openPage() {
    const parts = (location.hash || "#/").slice(1).split("/").filter(Boolean);
    const user = await Store.user();
    // #/register открывает сразу регистрацию (старые ссылки-приглашения #/invite/... ведут туда же)
    if (!user) return viewLogin(["register", "invite"].includes(parts[0]));
    try {
      if (!$root.firstElementChild) $root.innerHTML = `<div class="app"><header class="ui-top"><span class="logo">HBA Docs</span></header><main class="main">${skeleton()}</main></div>`, skelAt = performance.now();
      if (!profile) { profile = await Store.getProfile(); banned = await Store.isBanned().catch(() => false); }
      if (banned) return viewBanned();
      if (!isApproved()) return await viewProfile();
      [groups, access, appCount] = await Promise.all([Store.listGroups(), Store.getTemplateAccess(), Store.countApplications().catch(() => 0)]);
      const [page, arg] = parts;
      if (page === "profile") return await viewProfile();
      if (page === "new" && arg === "prosecutor_complaint" && parts[2] === "request") return await viewComplaintFor(parts[3]);
      // #/new/ШАБЛОН/case/ID и #/new/ШАБЛОН/client/ID — документ сразу для дела или клиента
      if (page === "new") return arg ? viewForm(arg, null, null, {}, ["case", "client"].includes(parts[2]) ? `${parts[2]}:${parts[3]}` : null) : await viewNew();
      if (page === "clients") return await Cases.viewClients();
      if (page === "client" && arg) return await Cases.viewClient(arg);
      if (page === "cases") return await Cases.viewCases();
      if (page === "case" && arg) return arg === "new" ? await Cases.viewNewCase(parts[2]) : await Cases.viewCase(arg);
      if (page === "doc") return parts[2] === "edit" ? await viewEdit(arg) : await viewDoc(arg);
      if (page === "news") return await viewNews();
      if (page === "applications" && canReview()) return await viewApplications();
      if (page === "staff" && isHead()) return await viewStaff();
      if (page === "admin" && isAdmin()) {
        if (arg === "users") return await viewUsers();
        if (arg === "user" && parts[2]) return parts[3] === "docs" ? await viewUserDocs(decodeURIComponent(parts[2])) : await viewUserProfile(decodeURIComponent(parts[2]));
        if (arg === "bans") return await viewBans();
        if (arg === "log") return await viewLog();
        if (arg === "groups") return viewGroups();
        if (arg === "access") return viewAccess();
      }
      if (page === "docs") return await viewIndex();
      return await viewNew(); // стартовая страница: создание документа
    } catch (x) {
      if (x === STALE || routing !== location.hash) return;
      if (profile) shell("", "Ошибка", `<div class="card">${err(x.message)}</div>`);
      else $root.innerHTML = `<div class="auth"><div class="card">${err(x.message)}</div></div>`;
    }
  }
  window.addEventListener("hashchange", () => { leave(); route(); });
  // пока заявка на рассмотрении, статус проверяется сам: после решения страница обновится
  async function checkStatus() {
    if (statusOf(profile) !== "pending" || document.hidden) return;
    const was = profile, p = await Store.getProfile().catch(() => null);
    if (p && profile === was && statusOf(p) !== "pending") { profile = null; route(); }
  }
  setInterval(checkStatus, 30000);
  document.addEventListener("visibilitychange", checkStatus);

  // ---------- вход и регистрация (логин и пароль; после регистрации нужна одобренная заявка) ----------
  function viewLogin(reg) {
    $root.innerHTML = `<div class="auth"><div class="auth-doc" aria-hidden="true"><div class="paper" id="demo-doc"></div></div><div class="card">
      <button type="button" class="btn ghost small ui-theme" data-theme-btn>${themeLabel()}</button><div class="logo">HBA Docs</div>
      <h1>${reg ? "Регистрация" : "Добро пожаловать"}</h1>
      <p>${reg ? "Создайте аккаунт, заполните личный кабинет и отправьте заявку." : "Генерация документов по шаблонам. Войдите по логину и паролю."}</p>
      <div class="tabs auth-tabs"><label><input type="radio" name="am" value="in" ${reg ? "" : "checked"}> Вход</label>
        <label><input type="radio" name="am" value="up" ${reg ? "checked" : ""}> Регистрация</label></div>
      <div id="msg"></div>
      <form id="fin" class="${reg ? "hidden" : ""}" autocomplete="on">
        <label>Логин<input name="login" required autocomplete="username" placeholder="aris_l"></label>
        <label>Пароль<input name="password" type="password" required autocomplete="current-password"></label>
        <button class="btn">Войти</button></form>
      <form id="fup" class="${reg ? "" : "hidden"}" autocomplete="off">
        <label>Логин<input name="login" required autocomplete="username" placeholder="Латиница, цифры, точка, _ или -">
          <small class="muted">По нему вы будете входить на сайт.</small></label>
        <label>Пароль<input name="password" type="password" required minlength="6" autocomplete="new-password" placeholder="Не короче 6 символов"></label>
        <label>Повторите пароль<input name="password2" type="password" required autocomplete="new-password" placeholder="Ещё раз"></label>
        <button class="btn">Зарегистрироваться</button>
        <small class="muted">Документы станут доступны после того, как руководство Коллегии одобрит заявку.</small></form>
      ${Store.demo ? `<p class="muted" style="margin:16px 0 0;font-size:13px">Демо-режим: данные хранятся только в этом браузере. Первый пользователь становится администратором без заявки.</p>` : ""}
    </div></div>`;
    document.querySelectorAll("input[name=am]").forEach((r) => (r.onchange = () => {
      document.getElementById("fin").classList.toggle("hidden", r.value !== "in");
      document.getElementById("fup").classList.toggle("hidden", r.value !== "up");
      document.querySelector(".auth h1").textContent = r.value === "up" ? "Регистрация" : "Добро пожаловать";
      msg("");
    }));
    const run = (f, act) => (f.onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = f.querySelector(".btn"); btn.disabled = true;
      try { await act(); profile = null; if (/^#\/(invite|register)/.test(location.hash)) location.hash = "#/"; else route(); }
      catch (x) { btn.disabled = false; msg(err(x.message)); }
    });
    LoginDoc.play(document.getElementById("demo-doc"));
    const fin = document.getElementById("fin"), fup = document.getElementById("fup");
    run(fin, () => Store.signIn(fin.login.value, fin.password.value));
    run(fup, () => {
      if (fup.password.value !== fup.password2.value) throw new Error("Пароли не совпадают");
      return Store.signUp(fup.login.value, fup.password.value);
    });
  }

  // ---------- главная ----------
  // строки таблицы документов + поиск по клиенту, номеру, обвиняемому, сотрудникам и т.д.
  const haystack = (d) => [d.title, d.client, d.person, d.num, d.contract, d.officer, HBA.templates[d.template]?.name, d.draft ? "черновик" : "",
    { answered: "ответ получен", complaint: "жалоба создана", over: "просрочен", wait: "ждёт ответа" }[d.dueState],
    ...(Array.isArray(d.people) ? d.people.map((x) => x && x.name) : [])].filter(Boolean).join(" ").toLowerCase();
  // all — все документы, по которым считаются отметки срока (если в таблице показана только часть)
  // foreign — чужие документы (без правки), readonly — ещё и без удаления
  function docsTable(docs, { foreign = false, all = docs, readonly = false } = {}) {
    if (readonly) foreign = true;
    if (!docs.length) return `<p class="muted">Пока нет документов.</p>`;
    return `<table class="docs"><tr><th>Документ</th><th>Шаблон</th><th>Создан</th><th></th></tr>
      ${docs.map((d) => { d.dueState = Deadlines.requestState(d, all, Date.now()); const open = d.draft && !foreign ? `#/doc/${d.id}/edit` : `#/doc/${d.id}`;
        return `<tr data-q="${e(haystack(d))}"><td><a href="${open}">${e(d.title || "Без названия")}</a>${d.draft ? ` <span class="pill draft">Черновик</span>` : ""}${duePill(d, all)}</td>
        <td class="muted">${e(HBA.templates[d.template]?.name || d.template)}</td>
        <td class="muted">${e(fmtDateTime(d.created_at))}</td>
        <td class="actions">${d.forum ? `<a href="${e(d.forum)}" target="_blank" rel="noopener">Форум ↗</a>` : ""}${d.draft && !foreign
          ? `<a href="${open}">Продолжить</a>` : `<a href="#/doc/${d.id}">Открыть</a>${foreign ? "" : `<a href="#/doc/${d.id}/edit">Изменить</a>`}`}${readonly ? "" : `<button class="link danger" data-del="${d.id}">Удалить</button>`}</td></tr>`; }).join("")}
      </table><p class="muted hidden" id="nothing">Ничего не найдено.</p>`;
  }
  function bindDocsTable(reload) {
    document.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      if (!(await ask("Удалить документ?", { ok: "Удалить", danger: true }))) return;
      try { await Store.deleteDoc(b.dataset.del); reload(); } catch (x) { msg(err(x.message)); }
    }));
    const q = document.getElementById("q");
    if (q) q.oninput = () => {
      const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      document.querySelectorAll("table.docs tr[data-q]").forEach((tr) => { const ok = words.every((w) => tr.dataset.q.includes(w)); tr.hidden = !ok; shown += ok; });
      document.getElementById("nothing")?.classList.toggle("hidden", shown > 0 || !document.querySelector("table.docs tr[data-q]"));
    };
  }
  const searchBox = `<span class="search">${icon("search")}<input type="search" id="q" placeholder="Поиск: клиент, номер, обвиняемый…" autocomplete="off"></span>`;

  // ---------- список документов слева, выбранный документ справа (главная и страница дела) ----------
  const home = { id: null, tab: "all", q: "" }; // выбор на главной помнится, пока открыт сайт
  const KINDS = { lawyer_request: "Запросы", legal_contract: "Договоры", prosecutor_complaint: "Жалобы", rehabilitation: "Реабилитация", staff_order: "Постановления" };
  const wide = matchMedia("(min-width: 1061px)"); // на узком экране документ открывается отдельной страницей
  const shortName = (d) => (d.title || "Без названия").split(" — ")[0].replace(/^Адвокатский запрос/, "Запрос");
  const people = (d) => d.client || d.person || (Array.isArray(d.people) ? d.people.map((x) => x && x.name).filter(Boolean).join(", ") : "");
  const docHref = (d, readonly) => `#/doc/${d.id}${d.draft && !readonly ? "/edit" : ""}`;
  function docStatus(d, all) {
    if (d.draft) return `<span class="draft">Черновик</span>`;
    const st = Deadlines.requestState(d, all, Date.now());
    if (st === "answered") return `<span class="good">Ответ получен</span>`;
    if (st === "complaint") return `<span>Жалоба создана</span>`;
    if (st) return `<span data-due="${+Deadlines.requestDue(d)}"></span>`;
    const c = Deadlines.contractEnding(d, all, Date.now());
    if (c) return `<span class="${c.days < 0 ? "danger" : "draft"}">${e(c.text)}</span>`;
    return `<span>${d.template === "legal_contract" && d.period_to ? `До ${e(HBA.dateShort(d.period_to))}` : e(fmtDate(d.created_at))}</span>`;
  }
  // запросы, по которым ждём ответа: недавно просроченные и те, что истекают раньше
  const waiting = (docs) => docs.filter((d) => ["over", "wait"].includes(Deadlines.requestState(d, docs, Date.now())))
    .map((d) => ({ d, due: Deadlines.requestDue(d) })).filter((x) => Date.now() - x.due < 7 * 864e5).sort((a, b) => a.due - b.due);

  // state: { id, tab, q }; docs — показанные документы, all — все, по ним считаются сроки
  // дело как история: что и когда произошло, снизу последнее. rows(doc) → событие документа и его исход
  function history(docs, all, k, { links = false, readonly = false } = {}) {
    const now = Date.now(), list = [], at = (d) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(d.date || "") ? `${d.date}T${/^\d{2}:\d{2}$/.test(d.time || "") ? d.time : "00:00"}` : d.created_at);
    const put = (when, tone, title, note, o = {}) => list.push({ when: +when, n: list.length, tone, title, note, ...o });
    docs.forEach((d) => {
      const href = docHref(d, readonly);
      if (d.draft) return put(new Date(d.created_at), "draft", shortName(d), "Черновик", { d, href });
      const st = Deadlines.requestState(d, all, now), due = Deadlines.requestDue(d);
      put(at(d), "doc", shortName(d), d.template === "legal_contract" ? "Договор заключён" : d.template === "lawyer_request" ? "Запрос отправлен" : d.template === "prosecutor_complaint" ? "Жалоба подана" : HBA.templates[d.template]?.name || "", { d, href, day: d.template !== "lawyer_request" });
      if (st === "answered") put(new Date(d.answer.at || due), "good", "Ответ получен", `На запрос ${d.num || ""}`, { of: d });
      if (st === "over" || st === "complaint") put(due, "bad", "Ответа нет, срок истёк", `По запросу ${d.num || ""}`, { of: d,
        act: st === "over" && !readonly && !links && canUse("prosecutor_complaint") ? `<a class="btn small ghost" href="#/new/prosecutor_complaint/request/${d.id}">Создать жалобу</a>` : "" });
      if (st === "wait") put(due, "wait", "Ждём ответа", `На запрос ${d.num || ""}`, { of: d, until: true });
      const c = Deadlines.contractEnding(d, all, now);
      if (c) put(new Date(`${d.period_to}T23:59`), c.days < 0 ? "bad" : "wait", c.days < 0 ? "Договор закончился" : "Договор заканчивается", `Действует по ${HBA.dateShort(d.period_to)}`, { of: d, day: true });
    });
    if (k.closed_at) put(new Date(k.closed_at), "good", "Дело закрыто", "");
    list.sort((a, b) => a.when - b.when || a.n - b.n);
    const time = (x) => { const d = new Date(x.when); return `<time>${p2(d.getDate())}.${p2(d.getMonth() + 1)}${x.day ? "" : `<small>${p2(d.getHours())}:${p2(d.getMinutes())}</small>`}</time>`; };
    return list.map((x) => {
      const body = `${time(x)}<span class="hs-dot"></span><span class="hs-text"><b>${e(x.title)}</b><span class="muted">${e(x.note)}</span></span>${x.act || (x.until ? `<span class="hs-end" data-due="${x.when}"></span>` : "")}`;
      return x.d && !links ? `<a class="hs ${x.tone}" href="${x.href}" data-id="${x.d.id}" data-q="${e(haystack(x.d))}">${body}</a>` : `<div class="hs ${x.tone}">${body}</div>`;
    }).join("");
  }

  function browser(docs, { all = docs, state, readonly = false, empty = "", reload, story = null }) {
    const kinds = Object.keys(KINDS).concat(Object.keys(HBA.templates).filter((k) => !KINDS[k])).filter((k) => docs.some((d) => d.template === k));
    const tabs = [["all", "Все"], ...kinds.map((k) => [k, KINDS[k] || HBA.templates[k].name]), ...(docs.some((d) => d.draft) ? [["draft", "Черновики"]] : [])];
    if (!tabs.some(([k]) => k === state.tab)) state.tab = "all";
    docs.forEach((d) => (d.dueState = Deadlines.requestState(d, all, Date.now())));
    const html = !docs.length ? `<div class="docs-list"><p class="muted">${empty}</p></div>` : `
      ${tabs.length > 2 && !story ? `<div class="tabs" id="dtabs">${tabs.map(([k, n]) => `<button type="button" data-tab="${k}">${e(n)}</button>`).join("")}</div>` : ""}
      <div id="msg"></div>
      ${story ? `<div class="docs-list story" id="dlist"><h2>История дела</h2>${history(docs, all, story, { readonly })}
        <p class="muted" id="nothing" hidden></p></div>` : `<div class="docs-list" id="dlist">${docs.map((d) => `<a href="${docHref(d, readonly)}" data-id="${d.id}" data-q="${e(haystack(d))}" title="${e(`${d.title || ""}, создан ${fmtDateTime(d.created_at)}`)}">
        <b>${e(shortName(d))}</b><span class="muted">${e(people(d))}</span>${docStatus(d, all)}</a>`).join("")}
        <p class="muted" id="nothing" hidden>Ничего не найдено. Измените поиск или выберите «Все».</p></div>`}`;

    function bind() {
      const box = document.getElementById("paper"), dock = document.getElementById("dock");
      const byId = new Map(docs.map((d) => [String(d.id), d])), full = new Map();
      const load = (id) => { if (!full.has(id)) full.set(id, Store.getDoc(id).catch((x) => { full.delete(id); throw x; })); return full.get(id); };
      const sheet = Sheet.create(box, { onOpen: (i) => zoomDoc(i), onPage: () => copyLabels(sheet) });
      let seq = 0;
      const dataOf = async (id) => {
        const doc = await load(id), t = HBA.templates[doc.template];
        if (!t) throw new Error("Шаблон не найден");
        return { doc, t, v: t.upgrade ? t.upgrade(doc.data) : doc.data, l: doc.data._lawyer || (readonly ? {} : lawyerFrom(profile)) };
      };
      const zoomDoc = async (i) => { const { doc, v, l } = await dataOf(state.id); openViewer(await Sheet.pngs(doc.template, v, l), i); };
      const paintDock = (d) => {
        const t = HBA.templates[d.template], c = Deadlines.complaintFor(d, all), text = t?.output === "text";
        // копируют чаще всего, поэтому главная кнопка — «Скопировать», рядом следующий шаг по документу
        const next = readonly ? ["Открыть", docHref(d, true)] : d.draft ? ["Продолжить", docHref(d)]
          : d.dueState === "over" && c ? ["Продолжить жалобу", `#/doc/${c.id}/edit`]
          : d.dueState === "over" && canUse("prosecutor_complaint") ? ["Создать жалобу", `#/new/prosecutor_complaint/request/${d.id}`]
          : d.dueState === "wait" ? ["Отметить ответ", docHref(d)] : ["Открыть", docHref(d)];
        const more = [!d.draft && !text && `<button type="button" id="dget">${icon("download")}Скачать PNG</button>`,
          next[1] !== docHref(d, readonly) && `<a href="${docHref(d, readonly)}">${icon("file")}Открыть документ</a>`,
          !readonly && !d.draft && next[1] !== `#/doc/${d.id}/edit` && `<a href="#/doc/${d.id}/edit">${icon("edit")}Изменить</a>`,
          d.forum && `<a href="${e(d.forum)}" target="_blank" rel="noopener">${icon("forum")}Пост на форуме ↗</a>`,
          d.case_id && !location.hash.startsWith("#/case/") && `<a href="#/case/${d.case_id}">${icon("folder")}Открыть дело</a>`,
          !readonly && `<button type="button" class="danger" id="ddel">${icon("trash")}Удалить</button>`].filter(Boolean);
        dock.innerHTML = `${d.draft ? "" : copyBtn('id="dcopy"')}
          <a class="btn ${d.draft ? "main-act" : ""}" href="${next[1]}">${next[0]}</a>
          ${more.length ? `<details class="menu right up"><summary class="btn icon" aria-label="Ещё действия">${icon("more")}</summary><div class="menu-list">${more.join("")}</div></details>` : ""}`;
        const cp = document.getElementById("dcopy"), get = document.getElementById("dget"), del = document.getElementById("ddel");
        if (cp) cp.onclick = () => text
          ? copyAct(cp, async () => { const { v, l } = await dataOf(d.id); await copyText(t.render(v, l)); }, () => stamp())
          : copyPage(cp, sheet, async (i) => { const { doc, v, l } = await dataOf(d.id); return (await Sheet.pngs(doc.template, v, l, i))[0]; }, { same: () => state.id === String(d.id) });
        if (get) get.onclick = () => busy(cp, async () => { // меню закрывается, поэтому ход скачивания виден на главной кнопке
          const { doc, v, l } = await dataOf(d.id);
          await savePngs(await Sheet.pngs(doc.template, v, l), t.fileName(v, l));
        }, "Скачано");
        if (del) del.onclick = async () => {
          if (!(await ask(`Удалить ${shortName(d)}?`, { ok: "Удалить", danger: true }))) return;
          try { await Store.deleteDoc(d.id); if (state.id === String(d.id)) state.id = null; reload(); } catch (x) { msg(err(x.message)); }
        };
      };
      const select = async (id) => {
        const d = byId.get(String(id)), my = ++seq;
        if (!d) { dock.innerHTML = ""; return sheet.note(docs.length ? "Выберите документ в списке." : "Здесь появится выбранный документ."); }
        if (state.id !== String(id)) sheet.reset();
        state.id = String(id);
        document.querySelectorAll("[data-id]").forEach((a) => { a.classList.toggle("sel", a.dataset.id === state.id); a.toggleAttribute("aria-current", a.dataset.id === state.id); });
        if (!wide.matches) return;
        paintDock(d);
        try { const { doc, v, l } = await dataOf(state.id); if (my === seq) await sheet.render(doc.template, v, l); }
        catch (x) { if (my === seq) sheet.note(e(x.message)); }
      };
      document.querySelectorAll("a[data-id]").forEach((a) => {
        a.onclick = (ev) => { if (!wide.matches || ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); select(a.dataset.id); };
        a.ondblclick = () => { if (wide.matches) location.hash = a.getAttribute("href"); };
      });
      const filter = () => {
        const words = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
        let n = 0;
        document.querySelectorAll("#dlist > a").forEach((a) => {
          const d = byId.get(a.dataset.id);
          const ok = (state.tab === "all" || (state.tab === "draft" ? d.draft : d.template === state.tab)) && words.every((w) => a.dataset.q.includes(w));
          a.hidden = !ok; n += ok;
        });
        const none = document.getElementById("nothing"); if (none) none.hidden = n > 0;
        document.querySelectorAll("[data-tab]").forEach((b) => { b.classList.toggle("on", b.dataset.tab === state.tab); b.setAttribute("aria-pressed", String(b.dataset.tab === state.tab)); });
      };
      document.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { state.tab = b.dataset.tab; filter(); }));
      filter();
      const first = byId.has(state.id) ? state.id : waiting(docs)[0]?.d.id ?? docs[0]?.id;
      select(first);
      const onWide = () => { if (box.isConnected) select(state.id); else wide.removeEventListener("change", onWide); };
      wide.addEventListener("change", onWide);
      return { filter };
    }
    return { html, bind };
  }

  // вверху «Создать документ» и «Документов»: последнее объявление, пока его не закроют, и напоминание заполнить кабинет
  async function notices() {
    const last = (await Store.listNews().catch(() => []))[0], key = `hba-news-seen-${profile.id}`;
    const html = `${last && last.id > (+localStorage.getItem(key) || 0) ? `<div class="news-banner">${icon(last.kind === "changelog" ? "spark" : "news")}<a href="#/news"><b>${e(last.title)}</b> <span class="muted">${e(last.body.split("\n")[0])}</span></a>
          <button type="button" class="btn small ghost" id="hide-news">Скрыть</button></div>` : ""}
      ${complete(profile) ? "" : `<div class="warn">Заполните <a href="#/profile">личный кабинет</a> (ФИО, паспорт, телефон): эти данные подставляются в документы.</div>`}`;
    const bind = () => {
      const hide = document.getElementById("hide-news");
      if (hide) hide.onclick = () => { localStorage.setItem(key, last.id); hide.closest(".news-banner").remove(); };
    };
    return { html, bind };
  }

  async function viewIndex() {
    const [docs, top] = await Promise.all([Store.listDocs(), notices()]);
    const wait = waiting(docs), list = browser(docs, { state: home, reload: viewIndex, empty: `Пока нет документов. Нажмите «Создать», чтобы сделать первый.` });
    shell("home", "Документы", `
      ${top.html}
      ${wait.length ? `<div class="waits">${wait.slice(0, 3).map(({ d, due }) => `<a class="wait-card" href="#/doc/${d.id}" data-id="${d.id}">
          <span><b class="t">${e(d.num || shortName(d))}</b><span class="muted t">${e(d.client || "")}</span></span>
          <strong data-due="${+due}" data-big></strong><div class="bar"><i data-bar="${+due}" data-span="${e(d.term || 24)}"></i></div>
          <span class="muted until" data-due="${+due}" data-until="${e(iso(due) === iso(new Date()) ? fmtDateTime(due).slice(-5) : `${p2(due.getDate())}.${p2(due.getMonth() + 1)}, ${fmtDateTime(due).slice(-5)}`)}"></span></a>`).join("")}</div>` : ""}
      ${list.html}`, { side: paper(), fit: true, tools: wait.length ? `<span class="muted">Ждём ответа: ${wait.length}</span>` : "" });
    const { filter } = list.bind(), gq = document.getElementById("gq");
    gq.value = home.q;
    gq.oninput = () => { home.q = gq.value; filter(); };
    top.bind();
  }

  async function viewNew() {
    const top = await notices();
    const card = (t) => canUse(t.id)
        ? `<a class="tpl" href="#/new/${t.id}"><b>${e(t.name)}</b><span>${e(t.description)}</span>${TplArt.of(t)}</a>`
        : `<div class="tpl locked" title="Нет доступа"><b>${e(t.name)}</b><span>Доступно с группы ${e(groupOf(access[t.id]).name)}</span></div>`;
    const all = Object.values(HBA.templates);
    shell("new", "Создать документ", `${top.html}<div class="tpl-list">${all.filter((t) => t.output !== "text").map(card).join("")}</div>
      <h2 style="margin-top:14px">Тексты для форума</h2><p class="muted" style="margin:-10px 0 0">Заполняете форму и получаете готовый текст для вставки на форум.</p>
      <div class="tpl-list">${all.filter((t) => t.output === "text").map(card).join("")}</div>`);
    top.bind();
  }

  // ---------- личный кабинет ----------
  async function viewProfile() {
    const p = profile;
    const nick = p.discord || "";
    const needLogin = !Store.demo && !p.login; // старый аккаунт (вход через Discord): нужно задать логин и пароль
    const st = statusOf(p), apply = st === "new" || st === "rejected"; // заявку ещё нужно отправить
    const when = (v) => (v ? e(fmtDateTime(v)) : "");
    const appCard = st === "approved" ? "" : `<div class="card app-status ${st}"><div class="card-head"><h2>Заявка на доступ</h2>${statusPill(st)}</div>
      ${st === "new" ? `<p>Заполните данные ниже и нажмите «Отправить заявку». Документы откроются, когда руководство Коллегии одобрит заявку.</p>` : ""}
      ${st === "pending" ? `<p>Отправлена ${when(p.applied_at)}. Решение принимает заместитель Главы или выше. Пока заявка на рассмотрении, данные можно исправить.</p>` : ""}
      ${st === "rejected" ? `<p><b>Причина отказа:</b> ${e(p.reject_reason || "не указана")}</p>
        <p class="muted">${when(p.reviewed_at)}${p.reviewed_by_name ? ` · ${e(p.reviewed_by_name)}` : ""}. Исправьте данные и отправьте заявку снова.</p>` : ""}</div>`;
    shell("profile", "Личный кабинет", `${appCard}
      ${needLogin ? `<div class="card login-card"><h2>Задайте логин и пароль</h2>
        <p class="muted" style="margin-top:0">Вход через Discord отключён. Задайте логин и пароль, иначе после выхода вы не сможете войти.</p><div id="lmsg"></div>
        <form id="lf" class="row" autocomplete="off" style="align-items:flex-end">
          <label style="flex:1 1 200px">Логин<input name="login" required placeholder="Латиница, цифры, точка, _ или -"></label>
          <label style="flex:1 1 200px">Пароль<input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
          <button class="btn">Сохранить</button></form></div>` : ""}
      <div class="card">
      <div class="card-head"><h2>Данные для документов</h2>${st === "approved" ? groupPill(p.group_id) : ""}</div>
      <p class="muted" style="margin-top:0">Подставляются в документы автоматически.</p><div id="msg"></div>
      <form id="pf"><div class="grid">
        <label>ФИО<input name="full_name" value="${e(p.full_name)}" placeholder="Aris Lovelace" required></label>
        <label>Номер паспорта<input name="passport" value="${e(p.passport)}" placeholder="501500" required></label>
        <label>Телефон<input name="phone" value="${e(p.phone)}" placeholder="823-43-02" required></label>
        <label>Discord<input name="discord" value="${e(nick)}" placeholder="Ваш ник в Discord, например _hizel_" required>
          <small>В документах: <b id="mail">${e(HBA.discordEmail(nick || "username"))}</b></small></label>
        <label>Скриншот паспорта<input name="passport_link" data-shot type="url" value="${e(p.passport_link || "")}" placeholder="https://imgur.com/a/..." ${st === "approved" ? "" : 'required pattern="https?://.+" title="Ссылка начинается с https://"'}>
          <small class="muted">Используется в текстах для форума («копия паспорта»).</small></label>
        ${st !== "approved" ? "" : `<label>Группа (должность)<input value="${e(groupOf(p.group_id).name)}${groupOf(p.group_id).name_ru ? ` (${e(groupOf(p.group_id).name_ru)})` : ""}" readonly>
          <small class="muted">Назначает администратор (адвокатов, старших адвокатов и заместителей — также Глава). Название группы — ваша должность в документах.</small></label>`}
      </div>
      <h2 style="margin-top:8px">Подпись</h2>
      <div class="sig-current" id="sigcur"></div>
      <p class="muted" id="sigmode" style="margin:0 0 6px">Сменить подпись</p>
      <div class="tabs" role="radiogroup" aria-labelledby="sigmode">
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
      <div class="save-row hidden" id="saverow"><button class="btn">${apply ? "Отправить заявку" : "Сохранить"}</button>
        <button type="button" class="btn ghost ${apply ? "hidden" : ""}" id="undo">Отменить</button></div></form></div>
      ${p.login || Store.demo ? `<div class="card"><div class="card-head"><h2>Вход на сайт</h2><span class="muted">Логин: <b>${e(p.login || p.username)}</b></span></div><div id="pmsg"></div>
        <form id="pwf" class="row" autocomplete="off" style="align-items:flex-end">
          <label style="flex:1 1 200px">Новый пароль<input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
          <label style="flex:1 1 200px">Повторите<input name="password2" type="password" required autocomplete="new-password"></label>
          <button class="btn ghost">Сменить пароль</button></form></div>` : ""}`);
    const pwf = document.getElementById("pwf");
    if (pwf) pwf.onsubmit = async (ev) => {
      ev.preventDefault();
      const out = (h) => (document.getElementById("pmsg").innerHTML = h);
      try {
        if (pwf.password.value !== pwf.password2.value) throw new Error("Пароли не совпадают");
        await Store.setPassword(pwf.password.value); pwf.reset(); out(`<div class="ok">Пароль изменён</div>`);
      } catch (x) { out(err(x.message)); }
    };
    const lf = document.getElementById("lf");
    if (lf) lf.onsubmit = async (ev) => {
      ev.preventDefault();
      try { await Store.setLogin(lf.login.value, lf.password.value); profile = null; flash = "Логин и пароль сохранены. Теперь входите по ним."; route(); }
      catch (x) { document.getElementById("lmsg").innerHTML = err(x.message); }
    };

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
    const refresh = () => document.getElementById("saverow").classList.toggle("hidden", !apply && !changed());
    form.addEventListener("input", refresh); form.addEventListener("change", refresh);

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
        if (apply) {
          await Store.submitApplication();
          profile = null; flash = "Заявка отправлена"; return route();
        }
        Object.assign(profile, data);
        showSig();
        document.querySelector(".me .who b").textContent = profile.full_name || profile.username || "";
        msg(`<div class="ok">Сохранено</div>`);
        form.querySelectorAll("input[name=mode]").forEach((r) => (r.checked = false));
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
  // doc передаётся при редактировании ранее созданного документа или черновика
  // start: начальные значения полей нового документа, links: служебные данные (_request и т.п.), которые сохраняются вместе с ним,
  // pick: дело или клиент, для которого создаётся документ ("case:ID" / "client:ID", см. js/cases.js)
  function viewForm(id, doc, start = null, links = {}, pick = null) {
    const t = HBA.templates[id];
    if (!t) return shell("new", "Создать документ", `<div class="card">${err("Шаблон не найден")}</div>`);
    if (!canUse(id)) return shell("new", t.name, `<div class="card">${err(`Нет доступа: шаблон доступен с группы ${groupOf(access[id]).name}`)}</div>`);
    if (doc && t.upgrade) doc.data = t.upgrade(doc.data);
    const draftMode = !doc || !!doc.draft; // черновик можно сохранять, пока документ не готов
    const today = new Date(), month = new Date(); month.setDate(month.getDate() + 31);
    const now = `${p2(today.getHours())}:${p2(today.getMinutes())}`;
    // введённое сохраняется в браузере само (js/formkeep.js); kept — то, что не успели сохранить в прошлый раз
    const baseOf = (d) => d && t.fields.map((f) => d[f.name] ?? null);
    const keep = FormKeep.open([profile.id, doc ? `doc${doc.id}` : id, links._request ? `request${links._request}` : pick || ""].filter(Boolean).join("-"), baseOf(doc?.data));
    const kept = keep.stored;
    const def = (f) => kept && f.name in kept.v ? kept.v[f.name] : doc ? (doc.data[f.name] ?? "") : start && f.name in start ? start[f.name] : (f.default === "today" ? iso(today) : f.default === "month" ? iso(month) : f.default === "now" ? now : (f.default ?? ""));
    // разделы формы: section у первого поля раздела, in — поле из другого места списка
    const sections = [];
    t.fields.forEach((f) => {
      if (f.section || !sections.length) sections.push({ name: f.section || "", fields: [] });
      (sections.find((x) => f.in && x.name === f.in) || sections.at(-1)).fields.push(f);
    });
    const colHtml = (c) => c.type === "select"
      ? `<select data-k="${c.key}" title="${e(c.label || "")}">${c.options.map((o) => `<option value="${e(o.value)}">${e(o.label)}</option>`).join("")}</select>`
      : c.type === "checkbox" ? `<label class="fl-check" data-col="${c.key}"><input type="checkbox" data-k="${c.key}"> ${e(c.label)}</label>`
      : `<input type="text" ${c.shot ? "data-shot" : ""} data-k="${c.key}" placeholder="${e(c.placeholder || c.label)}" class="${c.wide ? "fl-wide" : ""}">`;
    const dateInput = (attrs, value = "") => `<span class="date-field">
          <input ${attrs} type="text" inputmode="numeric" maxlength="10" placeholder="дд/мм/гггг"
            pattern="\\d{2}/\\d{2}/\\d{4}" title="Формат: день/месяц/год, например 13/10/2026" value="${e(value)}">
          <button type="button" class="cal" title="Выбрать в календаре" aria-label="Выбрать в календаре" aria-haspopup="dialog" aria-expanded="false">${icon("cal")}</button></span>`;
    // список карточками (cards: true): у каждой колонки подпись, есть колонки-даты
    const cellHtml = (c) => `<label data-col="${c.key}">${e(c.label)}${c.type === "date" ? dateInput(`data-k="${c.key}"`) : colHtml(c)}</label>`;
    shell(doc ? "home" : "new", doc ? (doc.draft ? `Черновик: ${t.name}` : `Изменить: ${doc.title}`) : t.name, `
      ${(doc && !doc.draft) || complete(profile) ? "" : `<div class="warn">Сначала заполните <a href="#/profile">личный кабинет</a>.</div>`}
      <div id="msg"></div>
      <div class="fill"><div class="bar"><i id="filled"></i></div><div class="need-row"><p class="muted need" id="need"></p><span class="kept" id="kept" hidden></span></div></div>
      ${kept ? `<div class="restored" id="restored"><span>Вернули то, что вы не успели сохранить: ${e(fmtDateTime(kept.at))}.</span><button type="button" class="btn small ghost" id="refresh-form">${doc ? "Вернуть как было" : "Начать заново"}</button></div>` : ""}<form id="df" data-tpl="${e(id)}" autocomplete="off">${Cases.pickHtml(t, doc, pick)}
      ${sections.map((sec) => `<section class="form-sec" data-sec>${sec.name ? `<h2>${e(sec.name)}${icon("check")}</h2>` : ""}<div class="grid form-grid">${sec.fields.map((f) => f.type === "list"
        ? `<div class="field-list" data-field="${f.name}"><span class="fl-label">${e(f.label)}</span>${f.hint ? `<small class="muted">${e(f.hint)}</small>` : ""}<div class="fl-items" data-list="${f.name}"></div>
            <button type="button" class="btn ghost small fl-add">+ ${e(f.addLabel || "Добавить пункт")}</button></div>`
        : f.type === "checkbox"
        ? `<label class="check" data-field="${f.name}"><input type="checkbox" name="${f.name}" ${def(f) ? "checked" : ""}> ${e(f.label)}</label>`
        : `<label data-field="${f.name}" class="${f.type === "textarea" || f.wide ? "wide" : f.half ? "half" : ""} ${f.newRow ? "row-start" : ""}">${e(f.label)}
        ${f.type === "textarea" ? `<textarea name="${f.name}" rows="${f.rows || 6}" placeholder="${e(f.placeholder || "")}" ${f.required ? "required" : ""}>${e(def(f))}</textarea>`
        : f.type === "url" ? `<input name="${f.name}" type="url" ${f.shot ? "data-shot" : ""} value="${e(def(f))}" placeholder="${e(f.placeholder || "https://")}" ${f.required ? "required" : ""}>`
        : f.type === "select" ? `<select name="${f.name}" ${f.required ? "required" : ""}>${f.options.map((o) =>
            `<option value="${e(o.value)}" ${String(def(f)) === o.value ? "selected" : ""}>${e(o.label)}</option>`).join("")}</select>`
        : f.type === "time" ? `<input name="${f.name}" type="text" inputmode="numeric" maxlength="5" placeholder="чч:мм"
            pattern="([01]\\d|2[0-3]):[0-5]\\d" title="Формат: часы:минуты, например 12:21" value="${e(def(f))}" ${f.required ? "required" : ""}>`
        : f.type === "date" ? dateInput(`name="${f.name}" ${f.required ? "required" : ""}`, HBA.toDmy(def(f)))
        : `<input name="${f.name}" type="text" ${f.type === "money" ? 'inputmode="numeric"' : ""} ${f.lookup ? `list="dl-${f.name}" autocomplete="off"` : ""}
          value="${e(def(f))}" placeholder="${e(f.placeholder || "")}" ${f.required ? "required" : ""}>${f.lookup ? `<datalist id="dl-${f.name}"></datalist>` : ""}`}
        ${f.hint ? `<small class="muted">${e(f.hint)}</small>` : ""}</label>`).join("")}</div></section>`).join("")}
      <div class="warn" id="notice" style="margin-bottom:16px" hidden></div></form>`,
      { side: paper(`<button class="btn main-act" id="done" form="df" disabled>Готово</button>
        ${draftMode ? `<button type="button" class="btn" id="draft">${doc ? "Сохранить черновик" : "В черновики"}</button>` : ""}
        ${doc ? `<a class="btn" id="cancel" href="${doc.draft ? "#/docs" : `#/doc/${doc.id}`}">Отмена</a>` : ""}`) });
    const form = document.getElementById("df");
    // без браузерной истории ввода в полях документов
    const noHistory = () => form.querySelectorAll("input, textarea").forEach((el) => el.setAttribute("autocomplete", "off"));
    noHistory();
    // поля дат: ввод день/месяц/год с автоматическими «/», плюс выбор в календаре
    const bindDate = (input) => {
      input.addEventListener("input", (ev) => {
        if (ev.inputType && ev.inputType.startsWith("delete")) return;
        const d = input.value.replace(/\D/g, "").slice(0, 8);
        input.value = d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
        input.setCustomValidity("");
      });
      input.addEventListener("change", () => input.setCustomValidity(input.value && !HBA.fromDmy(input.value) ? "Нет такой даты" : ""));
      const cal = input.parentElement.querySelector(".cal");
      cal.onclick = () => Pickers.calendar(cal, HBA.fromDmy(input.value), (v) => { // календарь сайта (js/pickers.js)
        input.value = HBA.toDmy(v); input.setCustomValidity("");
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
    };
    t.fields.filter((f) => f.type === "date").forEach((f) => bindDate(form[f.name]));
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
    // поле-список: пункты (или строки из нескольких колонок) можно добавлять, удалять и переставлять
    const isText = (c) => !c.type || c.type === "text";
    const readRow = (f, r) => Object.fromEntries(f.columns.map((c) => {
      const el = r.querySelector(`[data-k="${c.key}"]`);
      if (c.type === "date") return [c.key, HBA.fromDmy(el.value)];
      return [c.key, c.type === "checkbox" ? el.checked && !el.closest("[data-col]").hidden : el.value.trim()];
    }));
    const rowFilled = (f, o) => f.columns.filter((c) => isText(c) || (f.cards && c.type !== "select" && c.type !== "checkbox")).some((c) => o[c.key]);
    // незаполненные обязательные колонки строки; в карточках проверяются и ссылки, а скрытые колонки пропускаются
    const cellBad = (f, c, o) => {
      if (!f.cards) return c.required && isText(c) && !o[c.key];
      if (c.when && !c.when(o)) return false;
      return (c.required && !o[c.key]) || (c.type === "url" && !!o[c.key] && !/^https?:\/\/\S+$/i.test(o[c.key]));
    };
    t.fields.filter((f) => f.type === "list").forEach((f) => {
      const box = form.querySelector(`[data-list="${f.name}"]`);
      const applyWhen = (r) => {
        const o = readRow(f, r);
        f.columns.filter((c) => c.when).forEach((c) => { r.querySelector(`[data-col="${c.key}"]`).hidden = !c.when(o); });
      };
      const row = (val = "") => {
        const r = document.createElement("div");
        r.className = `fl-row${f.cards ? " fl-card" : ""}`;
        const cols = f.columns ? f.columns.map(f.cards ? cellHtml : colHtml).join("") : `<input type="text" placeholder="${e(f.placeholder || "")}">`;
        r.innerHTML = `<span class="fl-n"></span>${f.cards ? "" : cols}
          <span class="fl-btns"><button type="button" class="btn ghost small" data-m="up" title="Выше">↑</button>
          <button type="button" class="btn ghost small" data-m="down" title="Ниже">↓</button>
          <button type="button" class="btn ghost small" data-m="del" title="Удалить">✕</button></span>${f.cards ? cols : ""}`;
        if (f.columns) {
          f.columns.forEach((c) => {
            const el = r.querySelector(`[data-k="${c.key}"]`), x = val && val[c.key];
            if (c.type === "checkbox") el.checked = !!x;
            else if (c.type === "select") el.value = x || c.options[0].value;
            else if (c.type === "date") { el.value = HBA.toDmy(x); bindDate(el); }
            else el.value = x || "";
          });
          r.addEventListener("change", () => applyWhen(r));
          applyWhen(r);
        } else r.querySelector("input").value = val;
        r.querySelectorAll("input").forEach((el) => el.setAttribute("autocomplete", "off"));
        box.appendChild(r);
        Shots.bind(r);
        return r;
      };
      const renumber = () => box.querySelectorAll(".fl-row").forEach((r, i, all) => {
        r.querySelector(".fl-n").textContent = `${i + 1}.`;
        r.querySelector('[data-m="up"]').disabled = i === 0 || r.closest("[data-field]").hidden;
        r.querySelector('[data-m="down"]').disabled = i === all.length - 1 || r.closest("[data-field]").hidden;
      });
      const had = def(f), start = Array.isArray(had) && had.length ? had : [""];
      start.forEach((x) => row(x));
      box.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-m]"); if (!b) return;
        const r = b.closest(".fl-row");
        if (b.dataset.m === "up" && r.previousElementSibling) box.insertBefore(r, r.previousElementSibling);
        if (b.dataset.m === "down" && r.nextElementSibling) box.insertBefore(r.nextElementSibling, r);
        if (b.dataset.m === "del") { r.remove(); if (!box.children.length) row(); }
        renumber(); changed();
      });
      form.querySelector(`[data-field="${f.name}"] .fl-add`).onclick = () => { row().querySelector("input[type=text], input:not([type])").focus(); renumber(); changed(); };
      box.renumber = renumber;
      renumber();
    });
    // поля с условием when(values) показываются только когда нужны; скрытые не проверяются
    const toggle = () => {
      const v = values();
      t.fields.filter((f) => f.when).forEach((f) => {
        const show = !!f.when(v);
        form.querySelector(`[data-field="${f.name}"]`).hidden = !show;
        form.querySelectorAll(`[data-field="${f.name}"] :is(input, select, textarea, button)`).forEach((el) => (el.disabled = !show));
        const list = form.querySelector(`[data-list="${f.name}"]`); if (list && show) list.renumber();
      });
      form.querySelectorAll("[data-sec]").forEach((x) => (x.hidden = ![...x.querySelectorAll("[data-field]")].some((y) => !y.hidden)));
    };
    // поля с auto(values, lawyer) заполняются сами, пока их не правили вручную; auto возвращает null, когда заполнять нечем
    const autos = t.fields.filter((f) => f.auto).map((f) => {
      const box = form.querySelector(`[data-field="${f.name}"]`);
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "btn ghost small auto-reset"; btn.textContent = "Вернуть автозаполнение"; btn.hidden = true;
      box.appendChild(btn);
      const a = { f, btn, on: null, had: false };
      btn.onclick = () => { a.on = true; changed(); };
      return a;
    });
    const syncAuto = () => autos.forEach((a) => {
      const { f } = a, v = values(), cur = v[f.name], next = f.auto(v, lawyerNow());
      if (a.on === null) a.on = !cur || cur === next; // открытие формы: сохранённый текст, изменённый вручную, не трогаем
      else if (a.on && cur !== a.last) a.on = false; // правка вручную
      if (next === null) { if (a.on && a.had) form[f.name].value = ""; if (!cur) a.on = true; }
      else if (a.on) form[f.name].value = next;
      a.had = next !== null;
      a.last = form[f.name].value.trim();
      a.btn.hidden = next === null || a.on;
    });
    const hiddenField = (f) => form.querySelector(`[data-field="${f.name}"]`).hidden;
    // stamp: служебные данные, от которых зависит текст документа (например, срок ответа на запрос)
    const values = () => Object.assign(t.stamp ? t.stamp(doc) : {}, Object.fromEntries(t.fields.map((f) => {
      if (f.type === "checkbox") return [f.name, form[f.name].checked];
      if (f.type === "list" && f.columns) return [f.name, [...form.querySelectorAll(`[data-list="${f.name}"] .fl-row`)]
        .map((r) => readRow(f, r)).filter((o) => rowFilled(f, o))];
      if (f.type === "list") return [f.name, [...form.querySelectorAll(`[data-list="${f.name}"] input`)].map((i) => i.value.trim()).filter(Boolean)];
      const v = form[f.name].value.trim();
      return [f.name, f.type === "date" ? HBA.fromDmy(v) : v];
    })));
    // что ещё не заполнено (пока список не пуст, кнопка «Готово» серая)
    const missing = () => {
      const names = [], out = { push: (text, field) => names.push({ text, field }) };
      if ((!doc || doc.draft) && !complete(profile)) out.push("личный кабинет");
      const v = values();
      if (Shots.busy(form)) out.push("дождитесь загрузки скриншотов");
      t.fields.forEach((f) => {
        if (hiddenField(f)) return;
        if (f.type === "list") {
          if ((typeof f.required === "function" ? f.required(v) : f.required) && !v[f.name].length) return out.push(f.label, f.name);
          if (!f.columns) return;
          [...form.querySelectorAll(`[data-list="${f.name}"] .fl-row`)].forEach((r, i) => {
            const o = readRow(f, r);
            const bad = rowFilled(f, o) && f.columns.some((c) => cellBad(f, c, o));
            f.columns.filter((c) => f.cards || (c.required && isText(c))).forEach((c) => r.querySelector(`[data-k="${c.key}"]`).classList.toggle("bad", rowFilled(f, o) && !!cellBad(f, c, o)));
            if (bad) out.push(`${f.label.split(":")[0]}, строка ${i + 1}`, f.name);
          });
          return;
        }
        if (f.type === "checkbox") return;
        const el = form[f.name];
        if (f.type === "date" ? (f.required || el.value.trim()) && !HBA.fromDmy(el.value) : !el.checkValidity()) out.push(f.label, f.name);
      });
      return names;
    };
    const done = document.getElementById("done"), need = document.getElementById("need");
    const notice = document.getElementById("notice");
    const short = (x) => x.replace(/^\d+\. /, "").replace(/ \(.*\)$/, "");
    need.onclick = (ev) => {
      const b = ev.target.closest("[data-go]"); if (!b) return;
      const box = form.querySelector(`[data-field="${b.dataset.go}"]`);
      box.scrollIntoView({ block: "center", behavior: motionOn() ? "smooth" : "auto" });
      box.querySelector("input:not([type=checkbox]), textarea, button")?.focus({ preventScroll: true });
    };
    const refreshState = () => {
      const m = missing(), warn = t.notice ? t.notice(values()) : "";
      notice.hidden = !warn; notice.textContent = warn || "";
      done.disabled = m.length > 0;
      // названия полей нажимаются и ведут к полю
      const left = m.length ? `Осталось ${m.length}: ${m.slice(0, 4).map((x) => (x.field ? `<button type="button" class="link" data-go="${x.field}">${e(short(x.text))}</button>` : e(x.text))).join(", ")}${m.length > 4 ? "…" : ""}` : "Всё заполнено, документ можно сохранять";
      if (need.last !== left) need.innerHTML = need.last = left;
      form.querySelectorAll("[data-sec]").forEach((x) => x.classList.toggle("full", ![...x.querySelectorAll("[data-field]")].some((y) => m.some((z) => z.field === y.dataset.field))));
      const all = t.fields.filter((f) => f.required && !hiddenField(f)).length + 1;
      document.getElementById("filled").style.width = `${m.length ? Math.max(6, Math.min(94, 100 * (1 - m.length / all))) : 100}%`;
    };

    // ---- предпросмотр в реальном времени ----
    const lawyerNow = () => (doc && !doc.draft ? withRole(doc.data._lawyer) : lawyerFrom(profile));
    // клик по странице: та же картинка, что будет в PNG, во весь экран
    const sheet = Sheet.create(document.getElementById("paper"), { onOpen: async (i) => openViewer(await Sheet.pngs(id, values(), lawyerNow()), i) });
    let timer = null;
    const renderLive = () => { if (form.isConnected) sheet.render(id, values(), lawyerNow()).catch((x) => { sheet.note("Не удалось построить документ"); console.error(x); }); };
    // значение поля, в котором стоит курсор, подсвечивается в документе
    const markField = (el) => sheet.mark(el && !["radio", "checkbox", "date"].includes(el.type) && el.name !== "case_pick" ? el.value : "");
    form.addEventListener("focusin", (ev) => markField(ev.target));
    form.addEventListener("focusout", () => sheet.mark(""));
    form.addEventListener("input", (ev) => { if (ev.target === document.activeElement) markField(ev.target); });
    const changed = () => { keep.changed(); syncAuto(); refreshState(); clearTimeout(timer); timer = setTimeout(renderLive, 250); };
    form.addEventListener("change", toggle);
    form.addEventListener("input", changed);
    form.addEventListener("change", changed);

    // подстановка из ранее созданных документов (например, данные клиента из юр. договора по его номеру)
    const lookups = t.fields.filter((f) => f.lookup).map(async (f) => {
      const L = f.lookup, input = form[f.name];
      let docs = [];
      try { docs = await Store.listDocsData(L.template); } catch { return; }
      const dl = document.getElementById(`dl-${f.name}`);
      dl.innerHTML = docs.map((d) => `<option value="${e(d.data[L.key] || "")}">${e(d.title)}</option>`).join("");
      const hint = document.createElement("small"); hint.className = "muted"; input.after(hint);
      let found = null;
      const apply = (fill) => {
        const key = String(input.value).trim().toLowerCase();
        const same = key ? docs.filter((x) => String(x.data[L.key] || "").trim().toLowerCase() === key) : [];
        const d = same.find((x) => x.id === links._request) || same[0]; // при одинаковых номерах важнее документ, из которого открыли форму
        hint.textContent = !key ? (docs.length ? "Начните вводить номер или выберите из списка" : "") : d ? `Найден: ${d.title}` : L.notFound || "Такой договор не найден, заполните данные вручную";
        // номер изменили на неизвестный: убираем данные, подставленные из прошлого документа
        if (!d && fill && found) Object.keys(L.fill).forEach((name) => { if (form[name] && form[name].tagName !== "SELECT") form[name].value = ""; });
        found = d || null;
        if (d && fill) {
          if (input.value !== d.data[L.key]) input.value = d.data[L.key]; // как в договоре (регистр)
          Object.entries(L.fill).forEach(([name, get]) => { if (form[name]) form[name].value = get(d) ?? ""; });
          // подставленный номер договора сам подтягивает данные из договора
          t.fields.filter((x) => x.lookup && x !== f && x.name in L.fill).forEach((x) => form[x.name].dispatchEvent(new Event("input")));
          Object.entries(L.fill).forEach(([name, get]) => { if (form[name] && get(d)) form[name].value = get(d); }); // если договор не найден, данные из запроса остаются
          form.dispatchEvent(new Event("change"));
        }
      };
      input.addEventListener("input", () => apply(true));
      input.addEventListener("change", () => apply(true));
      apply(!!start && !kept); // форма открыта из другого документа: подставляем данные сразу
    });
    Cases.bindPick(form, doc, Promise.all(lookups), kept?.pick);

    const save = async (draft) => {
      const btns = document.querySelectorAll("#dock button");
      btns.forEach((b) => (b.disabled = true));
      try {
        await Shots.ready(form); // черновик сохраняется вместе со скриншотами, которые ещё загружаются
        const v = values();
        // снимок данных адвоката на момент создания; при правке готового документа остаётся прежним (кроме должности)
        v._lawyer = lawyerNow();
        // служебные данные (ссылка на пост форума, отметка об ответе и т.п.) сохраняются при правке
        Object.entries({ ...links, ...(doc ? doc.data : {}) }).forEach(([k, x]) => { if (k[0] === "_" && !(k in v)) v[k] = x; });
        const title = String(t.title(v) || "").replace(/\s*—\s*$/, "").trim() || t.name;
        const docId = doc ? (await Store.updateDoc(doc.id, title, v, draft), doc.id) : await Store.saveDoc(t.id, title, v, draft);
        // готовый документ попадает в дело клиента (js/cases.js)
        const note = await Cases.afterSave({ id: docId, template: t.id, data: v, oldNumber: doc?.data.number }, form.case_pick?.value, draft);
        if (note) flash = { warn: note };
        if (doc && draft) keep.saved(baseOf(v)); else keep.forget();
        if (!draft) return (location.hash = `#/doc/${docId}`);
        if (!doc) { flash = "Черновик сохранён. Его можно продолжить из списка документов."; return (location.hash = `#/doc/${docId}/edit`); }
        msg(`<div class="ok">Черновик сохранён</div>`);
      } catch (x) { msg(err(x.message)); }
      btns.forEach((b) => (b.disabled = false));
      refreshState();
    };
    form.onsubmit = (ev) => {
      ev.preventDefault();
      const m = missing();
      if (m.length) { form.reportValidity(); return msg(err(`Заполните: ${m.join(", ")}`)); }
      save(false);
    };
    const draftBtn = document.getElementById("draft");
    if (draftBtn) draftBtn.onclick = () => save(true);
    keep.watch(form, () => ({ v: values(), pick: form.case_pick?.value || "" }), (state) => {
      const el = document.getElementById("kept");
      if (!el || !form.isConnected) return;
      el.hidden = !state; el.classList.toggle("fail", state === "fail");
      el.innerHTML = state === "fail" ? "Не сохраняется: нажмите «В черновики»" : `${icon("check")}${state === "saved" ? "Черновик сохранён" : "Сохранено"}`;
      el.title = state === "ok" ? "Введённое сохранено в этом браузере. Можно закрыть вкладку и продолжить позже" : "";
    });
    const again = document.getElementById("refresh-form"), cancel = document.getElementById("cancel");
    if (again) again.onclick = () => { keep.forget(); route(); };
    if (cancel) cancel.onclick = () => keep.forget(); // «Отмена» — осознанный отказ от правки
    toggle();
    syncAuto();
    refreshState();
    renderLive();
  }

  Shots.setViewer((srcs, i) => openViewer(srcs, i));

  // жалоба «Неисполнение адвокатского запроса» по выбранному запросу
  async function viewComplaintFor(reqId) {
    const [req, docs] = await Promise.all([Store.getDoc(reqId), Store.listDocs()]);
    if (req.template !== "lawyer_request" || req.user_id !== profile.id) throw new Error("Запрос не найден");
    const c = Deadlines.complaintFor({ id: req.id, num: req.data.number }, docs);
    if (c) return location.replace(`#/doc/${c.id}${c.draft ? "/edit" : ""}`); // жалоба по этому запросу уже есть
    viewForm("prosecutor_complaint", null, { preset: "request_ignored", request_number: req.data.number }, { _request: req.id }, req.case_id ? `case:${req.case_id}` : null);
  }

  // ---------- просмотр документа ----------
  async function viewDoc(id) {
    const doc = await Store.getDoc(id);
    const t = HBA.templates[doc.template];
    if (!t) throw new Error("Шаблон не найден");
    const mine = doc.user_id === profile.id;
    if (doc.draft && mine) return viewForm(doc.template, doc); // черновик открывается в форме
    if (t.upgrade) doc.data = t.upgrade(doc.data);
    const lawyer = doc.data._lawyer || {};
    const text = t.output === "text";
    const extra = t.texts ? t.texts(doc.data, lawyer).filter((x) => x && x.text) : [];
    const dated = ["lawyer_request", "legal_contract"].includes(doc.template) && !doc.draft;
    const siblings = dated ? await Store.listDocs(mine ? undefined : doc.user_id) : [];
    const ending = dated && Deadlines.contractEnding({ ...doc, client: doc.data.client_name, period_to: doc.data.period_to }, siblings, Date.now());
    const url = doc.data._forum, main = text ? t.render(doc.data, lawyer) : "";
    // шаги по порядку: файл или текст, сообщения, публикация, ссылка на пост. Сделанные помнит этот браузер
    const KEY = `hba-steps-${doc.id}`, done = new Set((() => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } })());
    const textStep = (key, name, value, note) => ({ key, name, note, act: copyBtn(`data-copy="${key}"`, "ghost"),
      more: `<details><summary>Показать текст</summary><textarea id="txt-${key}" readonly rows="${Math.min(16, value.split("\n").length + Math.ceil(value.length / 90) + 1)}">${e(value)}</textarea></details>` });
    const proofs = !doc.draft && t.proofs ? t.proofs(doc.data) : [];
    const openLink = (link, label) => (safeUrl(link) ? `<a class="btn ghost" href="${e(link)}" target="_blank" rel="noopener">${label}</a>` : "");
    const linkForm = (key, label, placeholder, shot) => (!mine ? "" : `<form data-link autocomplete="off"><input name="${key}" type="url" ${shot ? "data-shot" : ""} pattern="https?://.+" title="Ссылка начинается с https://" aria-label="${e(label)}" placeholder="${e(placeholder || "https://")}" value="${e(doc.data[key] || "")}"><button class="btn">Сохранить</button></form>`);
    const steps = [
      ...extra.map((x, i) => textStep(`x${i}`, x.title, x.text, x.forum ? "Для публикации на форуме" : "Готовый текст")),
      t.forumUrl && { key: "forum", name: "Опубликовать на форуме", note: "Откроется нужный раздел", act: `<a class="btn ghost" data-step="forum" href="${e(t.forumUrl)}" target="_blank" rel="noopener">Перейти на форум ↗</a>` },
      { key: "link", name: "Ссылка на пост", note: url || mine ? (doc.template === "lawyer_request" ? "Подставится в жалобу, если ответа не будет" : "Чтобы быстро найти публикацию") : "Не указана",
        act: openLink(url, "Открыть пост ↗"), more: linkForm("_forum", "Ссылка на пост", "https://forum.gta5rp.com/threads/…") },
      // ссылки, которые шаблон просит после публикации (уведомления по адвокатскому запросу)
      ...proofs.map((x) => ({ key: x.key, name: x.name, note: doc.data[x.key] || mine ? x.note : "Не указана",
        act: openLink(doc.data[x.key], "Открыть ↗"), more: linkForm(x.key, x.name, x.placeholder, x.shot) })),
    ].filter(Boolean);
    // шаг со ссылкой сделан, когда она сохранена; остальные шаги — по отметке в браузере или если пост уже опубликован
    const saved = { link: url, ...Object.fromEntries(proofs.map((x) => [x.key, doc.data[x.key]])) };
    const isDone = (k) => (k in saved ? mine && !!saved[k] : (url && mine) || done.has(k));
    const extraActs = `${mine || canReview() ? (doc.case_id ? `<a class="btn small ghost" href="#/case/${doc.case_id}">${icon("folder")}Открыть дело</a>` : doc.client_id ? `<a class="btn small ghost" href="#/client/${doc.client_id}">${icon("user")}Карточка клиента</a>` : "") : ""}`;
    shell(mine ? "home" : isAdmin() ? "users" : "cases", doc.title, `
      ${mine ? "" : `<div class="warn">Документ пользователя ${e(lawyer.full_name || "")}: ${isAdmin() ? `вы смотрите его как администратор. <a href="#/admin/user/${e(doc.user_id)}/docs">Все его документы</a>` : "вы можете его только смотреть."}</div>`}
      ${doc.draft ? `<div class="warn">Это черновик: документ ещё не готов.</div>` : ""}
      ${ending ? `<div class="warn">${e(ending.text)}: договор действует по ${e(HBA.dateShort(doc.data.period_to))}.</div>` : ""}
      ${dated ? dueCard(doc, siblings, mine) : ""}
      <h2 class="next-title">Что дальше</h2>
      <div class="steps">${steps.map((x) => `<div class="step" data-key="${x.key}"><div><b>${e(x.name)}</b><br><span class="muted">${e(x.note)}</span></div>${x.act}${x.more || ""}</div>`).join("")}</div>
      <div id="msg"></div>
      <p class="muted" style="margin:0">Создан ${e(fmtDateTime(doc.created_at))}${doc.updated_at ? `, изменён ${e(fmtDateTime(doc.updated_at))}` : ""}</p>`,
      { tools: extraActs, docFirst: true, side: paper(`${text ? `${copyBtn('data-copy="main"')}<textarea id="txt-main" readonly hidden>${e(main)}</textarea>` : `${copyBtn("data-page-copy")}<button type="button" class="btn" id="getpng">Скачать PNG</button>`}
        ${mine ? `<a class="btn" href="#/doc/${doc.id}/edit">Изменить</a>` : ""}`) });
    const paintSteps = () => {
      const cur = steps.find((x) => !isDone(x.key));
      document.querySelectorAll(".step").forEach((el) => { el.classList.toggle("done", !!isDone(el.dataset.key)); el.classList.toggle("cur", !!mine && el.dataset.key === cur?.key); });
    };
    const finish = (key) => { done.add(key); localStorage.setItem(KEY, JSON.stringify([...done])); paintSteps(); };
    paintSteps();
    tickDue();
    if (mine) bindDue(doc);
    bindCopy((key) => { finish(key); if (key === "main") stamp(); });
    document.querySelectorAll("[data-step]").forEach((a) => a.addEventListener("click", () => finish(a.dataset.step)));
    // после сохранения страница рисуется заново, поэтому вместе с нажатым полем сохраняются и остальные заполненные ссылки
    const linkForms = [...document.querySelectorAll("form[data-link]")];
    linkForms.forEach((form) => (form.onsubmit = async (ev) => {
      ev.preventDefault();
      const btns = linkForms.map((f) => f.querySelector(".btn"));
      btns.forEach((b) => (b.disabled = true));
      try {
        await Promise.all(linkForms.map((f) => Shots.ready(f)));
        const data = { ...doc.data };
        linkForms.forEach((f) => { const i = f.querySelector("input[name]"); if (f === form || i.checkValidity()) data[i.name] = i.value.trim() || undefined; });
        await Store.updateDoc(doc.id, doc.title, data); route();
      } catch (x) { msg(err(x.message)); btns.forEach((b) => (b.disabled = false)); }
    }));
    // картинки готовятся один раз, при первом скачивании, копировании или просмотре
    let made = null;
    const pngs = () => (made ||= Sheet.pngs(doc.template, doc.data, lawyer).catch((x) => { made = null; throw x; }));
    const sheet = Sheet.create(document.getElementById("paper"), { onOpen: async (i) => openViewer(await pngs(), i), onPage: () => {
      copyLabels(sheet);
    } });
    const get = (b) => busy(b, async () => { await savePngs(await pngs(), t.fileName(doc.data, lawyer)); finish("png"); }, "Скачано");
    const getBtn = document.getElementById("getpng");
    if (getBtn) getBtn.onclick = () => get(getBtn);
    // копируется открытая страница (потом Ctrl+V в Discord, на форум и т.д.)
    const one = new Map(), pageOf = (i) => (made ? made.then((x) => x[i]) : one.get(i) || one.set(i, Sheet.pngs(doc.template, doc.data, lawyer, i).then((x) => x[0]).catch((x) => { one.delete(i); throw x; })).get(i));
    document.querySelectorAll("[data-page-copy]").forEach((b) => (b.onclick = () => copyPage(b, sheet, pageOf, { all: () => finish("png") })));
    await sheet.render(doc.template, doc.data, lawyer);
  }

  // кнопка на время работы: «Готовлю…», потом итог
  async function busy(b, act, ok) {
    const old = b.innerHTML; b.disabled = true; b.textContent = "Готовлю…";
    try { await act(); b.textContent = ok; } catch (x) { b.textContent = "Не получилось"; msg(err(x.message)); }
    b.disabled = false; setTimeout(() => (b.innerHTML = old), 1600);
  }
  // каждая страница отдельным файлом
  async function savePngs(pngs, base) {
    for (let i = 0; i < pngs.length; i++) {
      HBA.download(await (await fetch(pngs[i])).blob(), `${base}_p${i + 1}.png`);
      if (i < pngs.length - 1) await new Promise((r) => setTimeout(r, 400));
    }
  }
  // ---------- копирование ----------
  const copyBtn = (attrs, cls = "main-act") => `<button type="button" class="btn copy ${cls}" ${attrs}>${icon("copy")}<span>Скопировать</span></button>`;
  // у многостраничного документа на кнопке видно, какая страница попадёт в буфер
  const copyLabels = (sheet) => document.querySelectorAll("#dcopy, [data-page-copy]").forEach((b) => {
    b.rest = `${icon("copy")}<span>Скопировать${sheet.count > 1 ? ` стр. ${sheet.page + 1}` : ""}</span>`;
    if (!b.disabled) b.innerHTML = b.rest;
  });
  async function copyText(text, ta) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const x = ta || document.body.appendChild(document.createElement("textarea"));
      if (ta) ta.closest("details")?.setAttribute("open", ""); else x.value = text;
      x.select(); const ok = document.execCommand("copy"); if (!ta) x.remove();
      if (!ok) throw new Error("Браузер не дал скопировать текст. Откройте «Показать текст» и скопируйте его вручную.");
    }
  }
  // кнопка копирования: «Готовлю…», затем зелёная с галочкой. Успех показывается, только когда буфер действительно записан
  async function copyAct(b, work, after) {
    b.rest = b.innerHTML; b.style.minWidth = `${Math.floor(b.getBoundingClientRect().width)}px`; b.disabled = true;
    const slow = setTimeout(() => (b.textContent = "Готовлю…"), 150);
    let ok = true;
    try { await work(); } catch (x) { ok = false; msg(err(x.message)); }
    clearTimeout(slow);
    b.classList.add(ok ? "is-ok" : "is-bad");
    b.innerHTML = ok ? `${icon("check")}<span>Скопировано</span>` : "<span>Не скопировано</span>";
    if (ok) {
      msg("");
      const step = b.closest(".step");
      if (step) { step.classList.remove("flash"); void step.offsetWidth; step.classList.add("flash"); }
      after?.();
    }
    setTimeout(() => { b.classList.remove("is-ok", "is-bad"); b.disabled = false; b.innerHTML = b.rest; b.style.minWidth = ""; }, 1900);
  }
  // png(i) → картинка страницы; после копирования сама открывается следующая страница
  function copyPage(b, sheet, png, { same = () => true, all } = {}) {
    const at = sheet.page;
    return copyAct(b, async () => {
      if (!window.ClipboardItem || !navigator.clipboard?.write) throw new Error("Этот браузер не умеет копировать картинки. Скачайте документ в PNG.");
      let made = null; // ошибка подготовки картинки важнее общей ошибки буфера
      const blob = png(at).then((x) => fetch(x)).then((r) => r.blob()).catch((x) => { made = x; throw x; });
      try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); }
      catch { throw made || new Error("Браузер не дал скопировать картинку. Нажмите ещё раз, не переключая вкладку, или скачайте PNG."); }
    }, () => {
      if (!same()) return;
      const n = sheet.count;
      if (sheet.markCopied(at)) all?.();
      stamp(n > 1 ? `Страница ${at + 1} из ${n}` : "");
      if (at < n - 1) setTimeout(() => { if (same() && sheet.page === at) sheet.go(at + 1); }, 1700);
    });
  }
  // на лист справа ложится штамп «Скопировано»
  function stamp(note = "") {
    const box = document.querySelector(".sheet");
    if (!box) return;
    box.querySelector(".stamp")?.remove();
    const s = document.createElement("div");
    s.className = "stamp"; s.setAttribute("role", "status");
    s.innerHTML = `<div class="stamp-ink"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="95" stroke-width="5"/><circle cx="100" cy="100" r="84" stroke-width="1.5"/><path d="m66 74 24 24 46-50" stroke-width="13" pathLength="1"/></svg><b>Скопировано</b></div>
      <p>${note ? `${e(note)}. ` : ""}Вставьте через Ctrl+V</p>`;
    box.appendChild(s);
    setTimeout(() => s.remove(), 2000);
  }
  function bindCopy(after) {
    document.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => {
      const ta = document.getElementById(`txt-${b.dataset.copy}`);
      return copyAct(b, () => copyText(ta.value, ta), () => after?.(b.dataset.copy));
    }));
  }

  async function viewEdit(id) {
    const doc = await Store.getDoc(id);
    if (!HBA.templates[doc.template]) throw new Error("Шаблон не найден");
    if (doc.user_id !== profile.id) return viewDoc(id); // чужие документы только смотреть
    viewForm(doc.template, doc);
  }

  // просмотр страницы во весь экран: зум кнопками, колёсиком с Ctrl, клавишами + / - / 0, листание стрелками
  function openViewer(pngs, start) {
    let i = start, z = 1;
    const v = document.createElement("div");
    v.className = "viewer";
    v.innerHTML = `<div class="viewer-bar">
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
      size();
      v.querySelector(".vp").textContent = `${i + 1} / ${pngs.length}`;
      v.querySelector(".vz").textContent = `${Math.round(z * 100)}%`;
      v.querySelector('[data-a="prev"]').disabled = i === 0;
      v.querySelector('[data-a="next"]').disabled = i === pngs.length - 1;
    };
    // по размеру экрана: страница по высоте, широкий скриншот по ширине
    const size = () => {
      const wide = img.naturalWidth ? (sc.clientWidth - 32) * img.naturalHeight / img.naturalWidth : Infinity;
      img.style.height = `${Math.round(Math.min(sc.clientHeight - 32, wide) * z)}px`;
    };
    img.onload = size;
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

  // ---------- администрирование ----------
  const groupOptions = (sel, withNone) => (withNone ? `<option value="">Все (без ограничений)</option>` : "") +
    groups.map((g) => `<option value="${e(g.id)}" ${g.id === sel ? "selected" : ""}>${e(g.name)} (уровень ${g.level})</option>`).join("");
  const userName = (u) => u.full_name || u.login || u.username || u.discord || "—";

  // поиск и сортировка списка пользователей; выбор сохраняется, пока открыт сайт
  const USER_SORTS = {
    group: { name: "По группе", desc: true, dirs: ["Сначала младшие", "Сначала старшие"], cmp: (a, b) => groupOf(a.group_id).level - groupOf(b.group_id).level },
    name: { name: "По имени", desc: false, dirs: ["От А до Я", "От Я до А"], cmp: (a, b) => byUserName(a, b) },
    date: { name: "По дате регистрации", desc: true, dirs: ["Сначала старые", "Сначала новые"], cmp: (a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0) },
  };
  const byUserName = (a, b) => userName(a).localeCompare(userName(b), "ru", { sensitivity: "base", numeric: true });
  const userList = { q: "", sort: "group", desc: true };
  const sortUsers = (users) => users.slice().sort((a, b) => (userList.desc ? -1 : 1) * USER_SORTS[userList.sort].cmp(a, b) || byUserName(a, b));
  const userHaystack = (u, extra) => [u.login, u.username, u.full_name, u.discord, u.passport, groupOf(u.group_id).name, groupOf(u.group_id).name_ru, extra]
    .filter(Boolean).join(" ").toLowerCase();

  async function viewUsers() {
    const [users, bans] = await Promise.all([Store.listUsers(), Store.listBans().catch(() => [])]);
    const banOf = (u) => bans.find((b) => b.user_id === u.id);
    shell("users", "Пользователи", `<div class="card"><div class="card-head"><h2>Все пользователи <span class="muted" id="ucount"></span></h2>
        <span class="row users-tools"><span class="search">${icon("search")}<input type="search" id="uq" value="${e(userList.q)}" placeholder="Поиск: логин, ФИО, группа…" autocomplete="off"></span>
          <select id="usort" aria-label="Сортировка">${Object.entries(USER_SORTS).map(([k, s]) => `<option value="${k}" ${k === userList.sort ? "selected" : ""}>${s.name}</option>`).join("")}</select>
          <button type="button" class="btn small ghost" id="udir"></button></span></div>
      <div id="msg"></div>
      <div class="table-scroll"><table class="users"><tr><th>Логин</th><th>ФИО</th><th>Зарегистрирован</th><th>Группа</th><th></th></tr>
      ${sortUsers(users).map((u) => { const b = banOf(u), me = u.id === profile.id;
        return `<tr class="${b ? "banned" : ""}" data-uid="${e(u.id)}" data-q="${e(userHaystack(u, [b && "в чс", statusOf(u) !== "approved" && STATUS[statusOf(u)][0]].filter(Boolean).join(" ")))}"><td>${u.login ? e(u.login) : `${e(u.username || "—")} <span class="muted">(Discord, логин не задан)</span>`}${b ? ` <span class="pill ban">В ЧС</span>` : ""}</td><td>${e(u.full_name || "—")}</td>
        <td class="muted">${u.created_at ? e(fmtDate(u.created_at)) : "—"}</td>
        <td>${statusOf(u) !== "approved" ? statusPill(statusOf(u)) : `<select data-user="${e(u.id)}">${groups.map((g) => `<option value="${e(g.id)}" ${g.id === u.group_id ? "selected" : ""}>${e(g.name)}</option>`).join("")}</select>`}</td>
        <td class="actions"><a href="#/admin/user/${e(u.id)}">Профиль</a><a href="#/admin/user/${e(u.id)}/docs">Документы</a>${me ? `<span class="row-more"></span>` : `<details class="menu right row-more"><summary class="btn icon ghost" aria-label="Ещё действия: ${e(userName(u))}">${icon("more")}</summary><div class="menu-list">
          ${u.group_id === "admin" ? "" : b ? `<button type="button" data-unban="${b.id}">${icon("ban")}Убрать из чёрного списка</button>` : `<button type="button" data-ban="${e(u.id)}" data-name="${e(userName(u))}">${icon("ban")}В чёрный список</button>`}
          <button type="button" class="danger" data-deluser="${e(u.id)}" data-name="${e(userName(u))}">${icon("trash")}Удалить аккаунт</button></div></details>`}</td></tr>`; }).join("")}
      </table></div><p class="muted hidden" id="nothing">Никого не найдено.</p></div>`);
    const uq = document.getElementById("uq"), usort = document.getElementById("usort"), udir = document.getElementById("udir");
    const rows = new Map([...document.querySelectorAll("tr[data-uid]")].map((tr) => [tr.dataset.uid, tr]));
    const filterUsers = () => {
      const words = userList.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      rows.forEach((tr) => { const ok = words.every((w) => tr.dataset.q.includes(w)); tr.hidden = !ok; shown += ok; });
      document.getElementById("ucount").textContent = words.length ? `${shown} из ${users.length}` : users.length;
      document.getElementById("nothing").classList.toggle("hidden", shown > 0);
    };
    const orderUsers = () => {
      udir.textContent = `${userList.desc ? "↓" : "↑"} ${USER_SORTS[userList.sort].dirs[+userList.desc]}`;
      sortUsers(users).forEach((u) => { const tr = rows.get(u.id); tr.parentNode.appendChild(tr); });
    };
    uq.oninput = () => { userList.q = uq.value; filterUsers(); };
    usort.onchange = () => { userList.sort = usort.value; userList.desc = USER_SORTS[usort.value].desc; orderUsers(); };
    udir.onclick = () => { userList.desc = !userList.desc; orderUsers(); };
    orderUsers(); filterUsers();
    // таблица прокручивается вбок и обрезала бы меню, поэтому оно встаёт по месту кнопки поверх страницы
    document.querySelectorAll("details.row-more").forEach((d) => d.addEventListener("toggle", () => {
      if (!d.open) return;
      const r = d.querySelector("summary").getBoundingClientRect(), m = d.querySelector(".menu-list"), below = r.bottom + 8 + m.offsetHeight < innerHeight;
      Object.assign(m.style, { top: `${below ? r.bottom + 8 : r.top - 8 - m.offsetHeight}px`, right: `${document.documentElement.clientWidth - r.right}px` });
      addEventListener("scroll", () => (d.open = false), { once: true, capture: true });
    }));
    const reload = async (ok) => { await viewUsers(); if (ok) msg(`<div class="ok">${e(ok)}</div>`); };
    document.querySelectorAll("[data-user]").forEach((s) => (s.onchange = async () => {
      try {
        await Store.setUserGroup(s.dataset.user, s.value);
        if (s.dataset.user === profile.id) { profile = null; route(); }
        else await reload("Группа изменена");
      } catch (x) { await viewUsers(); msg(err(x.message)); }
    }));
    document.querySelectorAll("[data-ban]").forEach((b) => (b.onclick = async () => {
      const why = await ask(`Внести ${b.dataset.name} в чёрный список? Укажите причину:`, { input: true, ok: "В ЧС", danger: true, placeholder: "Причина (необязательно)" });
      if (why === null) return;
      try { await Store.banUser(b.dataset.ban, why.trim()); reload(`${b.dataset.name} добавлен в чёрный список`); } catch (x) { msg(err(x.message)); }
    }));
    document.querySelectorAll("[data-unban]").forEach((b) => (b.onclick = async () => {
      try { await Store.unban(b.dataset.unban); reload("Пользователь разблокирован"); } catch (x) { msg(err(x.message)); }
    }));
    document.querySelectorAll("[data-deluser]").forEach((b) => (b.onclick = async () => {
      if (!(await ask(`Удалить аккаунт ${b.dataset.name} вместе со всеми его документами? Это нельзя отменить.`, { ok: "Удалить", danger: true }))) return;
      try { await Store.deleteUser(b.dataset.deluser); reload(`Аккаунт ${b.dataset.name} удалён`); } catch (x) { msg(err(x.message)); }
    }));
  }

  // личный кабинет другого пользователя (правит admin)
  async function viewUserProfile(uid) {
    const u = await Store.getUserProfile(uid);
    shell("users", `Профиль: ${userName(u)}`, `<div class="card">
      <div class="card-head"><h2>Данные для документов</h2><span class="row">${groupPill(u.group_id)}<a class="btn small ghost" href="#/admin/user/${e(uid)}/docs">Документы</a></span></div>
      <div id="msg"></div>
      <form id="pf" autocomplete="off"><div class="grid">
        <label>ФИО<input name="full_name" value="${e(u.full_name)}"></label>
        <label>Номер паспорта<input name="passport" value="${e(u.passport)}"></label>
        <label>Телефон<input name="phone" value="${e(u.phone)}"></label>
        <label>Discord<input name="discord" value="${e(u.discord || u.username)}"></label>
        <label class="wide">Скриншот паспорта<input name="passport_link" data-shot type="url" value="${e(u.passport_link || "")}" placeholder="https://"></label>
      </div>
      <h2 style="margin-top:8px">Подпись</h2>
      <div class="sig-current">${u.signature ? `<img src="${e(u.signature)}" alt="подпись">` : `<span class="muted">Своей подписи нет: в документах ФИО рукописным шрифтом.</span>`}</div>
      ${u.signature ? `<label class="check"><input type="checkbox" name="nosig"> Убрать подпись</label>` : ""}
      <div class="save-row"><button class="btn">Сохранить</button><a class="btn ghost" href="#/admin/users">Назад</a></div></form></div>`);
    const form = document.getElementById("pf");
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const data = { full_name: form.full_name.value.trim(), passport: form.passport.value.trim(), phone: form.phone.value.trim(),
        discord: form.discord.value.trim().replace(/@sa\.com$/, ""), passport_link: form.passport_link.value.trim() };
      if (form.nosig && form.nosig.checked) data.signature = "";
      try {
        await Store.adminSaveProfile(uid, data);
        if (uid === profile.id) profile = null;
        await viewUserProfile(uid); msg(`<div class="ok">Сохранено</div>`);
      } catch (x) { msg(err(x.message)); }
    };
  }

  async function viewUserDocs(uid) {
    const [u, docs] = await Promise.all([Store.getUserProfile(uid), Store.listDocs(uid)]);
    shell("users", `Документы: ${userName(u)}`, `<div class="card"><div class="card-head"><h2>Документы пользователя</h2>
      <span class="row">${docs.length ? searchBox : ""}<a class="btn small ghost" href="#/admin/user/${e(uid)}">Профиль</a></span></div>
      <div id="msg"></div>${docsTable(docs, { foreign: uid !== profile.id })}</div>`);
    bindDocsTable(() => viewUserDocs(uid));
  }

  async function viewBans() {
    const bans = await Store.listBans();
    shell("bans", "Чёрный список", `<div class="card"><div class="card-head"><h2>Заблокированные</h2><span class="muted">${bans.length}</span></div>
      <p class="muted" style="margin-top:0">Заблокированный не может пользоваться сайтом: ни создавать, ни смотреть документы. Новый аккаунт откроет доступ только после одобрения заявки. Добавить в список можно в разделе <a href="#/admin/users">Пользователи</a>.</p>
      <div id="msg"></div>
      ${bans.length ? `<table><tr><th>Пользователь</th><th>Discord ID</th><th>Причина</th><th>Дата</th><th></th></tr>
      ${bans.map((b) => `<tr><td>${e(b.nick || "—")}</td><td class="muted">${e(b.discord_id || "—")}</td><td>${e(b.reason || "—")}</td>
        <td class="muted">${e(fmtDateTime(b.created_at))}</td><td class="actions"><button class="link" data-unban="${b.id}">Разблокировать</button></td></tr>`).join("")}
      </table>` : `<p class="muted">Список пуст.</p>`}</div>`);
    document.querySelectorAll("[data-unban]").forEach((b) => (b.onclick = async () => {
      try { await Store.unban(b.dataset.unban); await viewBans(); msg(`<div class="ok">Разблокирован</div>`); } catch (x) { msg(err(x.message)); }
    }));
  }

  async function viewLog() {
    const log = await Store.listLog();
    shell("log", "Журнал действий", `<div class="card"><div class="card-head"><h2>Последние действия</h2>
      <span class="search">${icon("search")}<input type="search" id="lq" placeholder="Поиск по журналу" autocomplete="off"></span></div>
      ${log.length ? `<table class="log"><tr><th>Время</th><th>Кто</th><th>Действие</th><th>Объект</th><th>Подробности</th></tr>
      ${log.map((r) => `<tr data-q="${e([r.actor_name, r.action, r.target, r.details].join(" ").toLowerCase())}"><td class="muted nowrap">${e(fmtDateTime(r.at))}</td>
        <td>${e(r.actor_name || "система")}</td><td>${e(r.action)}</td><td>${e(r.target || "")}</td><td class="muted">${e(r.details || "")}</td></tr>`).join("")}
      </table>` : `<p class="muted">Журнал пуст.</p>`}<small class="muted">Показаны последние 300 записей.</small></div>`);
    const q = document.getElementById("lq");
    q.oninput = () => { const w = q.value.trim().toLowerCase(); document.querySelectorAll("table.log tr[data-q]").forEach((tr) => (tr.hidden = !!w && !tr.dataset.q.includes(w))); };
  }

  // ---------- объявления и список изменений ----------
  const kindName = (k) => (k === "changelog" ? "Обновление сайта" : "Объявление");
  const fmtText = (s) => e(s).replace(/\n/g, "<br>");
  async function viewNews() {
    const news = await Store.listNews();
    if (news[0]) localStorage.setItem(`hba-news-seen-${profile.id}`, news[0].id); // прочитано: баннер на главной больше не показываем
    shell("news", "Новости", `
      ${isAdmin() ? `<div class="card"><h2>Новое объявление</h2><div id="msg"></div>
        <form id="nf" autocomplete="off"><div class="grid">
          <label>Тип<select name="kind"><option value="news">Объявление</option><option value="changelog">Обновление сайта (changelog)</option></select></label>
          <label>Заголовок<input name="title" required placeholder="Например: обновили шаблон договора"></label>
          <label class="wide">Текст<textarea name="body" rows="5" required placeholder="Что нового"></textarea></label></div>
          <button class="btn">${icon("news")}Опубликовать</button></form></div>` : ""}
      <div class="card"><div class="card-head"><h2>Объявления и обновления</h2>
        <span class="tabs" style="margin:0"><label><input type="radio" name="nk" value="" checked> Все</label><label><input type="radio" name="nk" value="news"> Объявления</label><label><input type="radio" name="nk" value="changelog"> Обновления</label></span></div>
      ${news.length ? news.map((n) => `<div class="news-item" data-kind="${e(n.kind)}"><div class="card-head"><h3>${icon(n.kind === "changelog" ? "spark" : "news")}${e(n.title)}</h3>
          ${isAdmin() ? `<button class="link danger" data-delnews="${n.id}">Удалить</button>` : ""}</div>
        <div class="news-body">${fmtText(n.body)}</div>
        <small class="muted">${e(kindName(n.kind))} · ${e(fmtDateTime(n.created_at))}${n.author_name ? ` · ${e(n.author_name)}` : ""}</small></div>`).join("")
        : `<p class="muted">Пока ничего нет.</p>`}</div>`);
    document.querySelectorAll("input[name=nk]").forEach((r) => (r.onchange = () =>
      document.querySelectorAll(".news-item").forEach((it) => (it.hidden = !!r.value && it.dataset.kind !== r.value))));
    const nf = document.getElementById("nf");
    if (nf) nf.onsubmit = async (ev) => {
      ev.preventDefault();
      try { await Store.addNews(nf.kind.value, nf.title.value.trim(), nf.body.value.trim()); await viewNews(); msg(`<div class="ok">Опубликовано</div>`); }
      catch (x) { msg(err(x.message)); }
    };
    document.querySelectorAll("[data-delnews]").forEach((b) => (b.onclick = async () => {
      if (!(await ask("Удалить объявление?", { ok: "Удалить", danger: true }))) return;
      try { await Store.deleteNews(b.dataset.delnews); viewNews(); } catch (x) { msg(err(x.message)); }
    }));
  }

  // ---------- заявки (заместитель Главы и выше) ----------
  async function viewApplications(ok) {
    const list = await Store.listApplications();
    const wait = list.filter((a) => a.status === "pending").sort((a, b) => new Date(a.applied_at) - new Date(b.applied_at)); // сначала те, кто ждёт дольше
    const done = list.filter((a) => a.status !== "pending");
    appCount = wait.length;
    const name = (a) => a.full_name || a.login || "—";
    const passLink = (a) => (safeUrl(a.passport_link) ? `<a href="${e(a.passport_link)}" target="_blank" rel="noopener noreferrer">Открыть ↗</a>` : e(a.passport_link || "не указан"));
    shell("applications", "Заявки", `<div id="msg">${ok ? `<div class="ok">${e(ok)}</div>` : ""}</div>
      <div class="card"><div class="card-head"><h2>На рассмотрении</h2><span class="muted">${wait.length}</span></div>
      ${wait.length ? wait.map((a) => `<div class="application"><div class="card-head"><h3>${e(name(a))}</h3><span class="muted">${e(fmtDateTime(a.applied_at))}</span></div>
        <dl><div><dt>Логин</dt><dd>${e(a.login || "—")}</dd></div><div><dt>Номер паспорта</dt><dd>${e(a.passport || "—")}</dd></div>
          <div><dt>Телефон</dt><dd>${e(a.phone || "—")}</dd></div><div><dt>Discord</dt><dd>${e(a.discord || "—")}</dd></div>
          <div><dt>Скриншот паспорта</dt><dd>${passLink(a)}</dd></div></dl>
        ${a.reject_reason ? `<p class="muted">Ранее отказано${a.reviewed_by_name ? ` (${e(a.reviewed_by_name)})` : ""}: ${e(a.reject_reason)}</p>` : ""}
        <div class="row"><button class="btn small" data-approve="${e(a.id)}" data-name="${e(name(a))}">${icon("check")}Одобрить</button>
          <button class="btn small ghost" data-reject="${e(a.id)}" data-name="${e(name(a))}">Отказать</button></div></div>`).join("")
        : `<p class="muted">Новых заявок нет.</p>`}</div>
      <div class="card"><div class="card-head"><h2>Рассмотренные</h2><span class="muted">${done.length}</span></div>
      ${done.length ? `<div class="table-scroll"><table><tr><th>Кто</th><th>Решение</th><th>Причина отказа</th><th>Рассмотрел</th><th>Дата</th><th></th></tr>
      ${done.map((a) => `<tr><td>${e(name(a))} <span class="muted">${e(a.login || "")}</span></td><td><span class="pill ${STATUS[a.status][1]}">${a.status === "approved" ? "Одобрена" : "Отказ"}</span></td>
        <td>${e(a.reject_reason || "—")}</td><td>${e(a.reviewed_by_name || "—")}</td><td class="muted">${e(fmtDateTime(a.reviewed_at))}</td>
        <td class="actions">${a.status === "rejected" ? `<button class="link" data-approve="${e(a.id)}" data-name="${e(name(a))}">Одобрить</button>` : ""}</td></tr>`).join("")}
      </table></div>` : `<p class="muted">Пока пусто.</p>`}</div>`);
    const review = async (b, id, approve, why, text) => {
      b.disabled = true;
      try { await Store.reviewApplication(id, approve, why); await viewApplications(text); }
      catch (x) { await viewApplications().catch(() => {}); msg(err(x.message)); } // например, заявку уже рассмотрел другой
    };
    document.querySelectorAll("[data-approve]").forEach((b) => (b.onclick = () => review(b, b.dataset.approve, true, "", `Заявка одобрена: ${b.dataset.name}`)));
    document.querySelectorAll("[data-reject]").forEach((b) => (b.onclick = async () => {
      const why = await ask(`Отказать в заявке: ${b.dataset.name}? Причину увидит заявитель.`, { input: true, required: true, ok: "Отказать", danger: true, placeholder: "Причина отказа" });
      if (why) review(b, b.dataset.reject, false, why, `В заявке отказано: ${b.dataset.name}`);
    }));
  }

  // ---------- сотрудники (Глава: назначить заместителем или снять до адвоката) ----------
  async function viewStaff() {
    const users = await Store.listStaff();
    const opt = (id, sel) => `<option value="${id}" ${sel === id ? "selected" : ""}>${e(groupOf(id).name_ru || groupOf(id).name)}</option>`;
    shell("staff", "Сотрудники", `<div class="card"><div class="card-head"><h2>Сотрудники Коллегии</h2><span class="muted">${users.length}</span></div>
      <p class="muted" style="margin-top:0">Глава может назначать сотрудников адвокатом, старшим адвокатом или заместителем. Остальные группы меняет администратор.</p>
      <div id="msg"></div>
      <table><tr><th>Логин</th><th>ФИО</th><th>Зарегистрирован</th><th>Группа</th></tr>
      ${users.map((u) => `<tr><td>${e(u.login || u.username || "—")}</td><td>${e(u.full_name || "—")}</td>
        <td class="muted">${u.created_at ? e(fmtDate(u.created_at)) : "—"}</td>
        <td>${u.id !== profile.id && ["lawyer", "senior", "deputy"].includes(u.group_id)
          ? `<select data-staff="${e(u.id)}">${opt("lawyer", u.group_id)}${opt("senior", u.group_id)}${opt("deputy", u.group_id)}</select>` : groupPill(u.group_id)}</td></tr>`).join("")}
      </table></div>`);
    document.querySelectorAll("[data-staff]").forEach((sel) => (sel.onchange = async () => {
      try { await Store.setUserGroup(sel.dataset.staff, sel.value); msg(`<div class="ok">Группа изменена</div>`); }
      catch (x) { await viewStaff(); msg(err(x.message)); }
    }));
  }

  function viewBanned() {
    $root.innerHTML = `<div class="auth"><div class="card">
      <button type="button" class="btn ghost small ui-theme" data-theme-btn>${themeLabel()}</button><div class="logo">HBA Docs</div>
      <h1>Доступ закрыт</h1><p>Ваш аккаунт в чёрном списке. Если это ошибка, обратитесь к руководству Коллегии адвокатов.</p>
      <button class="btn ghost" id="logout">${icon("logout")}Выйти</button></div></div>`;
    document.getElementById("logout").onclick = async () => { await Store.signOut(); profile = null; resetBell(); route(); };
  }

  function viewGroups() {
    shell("groups", "Группы", `<div class="card"><div class="card-head"><h2>Группы</h2></div>
      <p class="muted" style="margin-top:0">Чем выше уровень, тем больше доступ. Шаблон, открытый с группы, доступен ей и всем группам выше.</p>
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
        <label style="flex:1 1 200px">Название (англ.)<input name="name" required placeholder="Senior Lawyer"></label>
        <label style="flex:1 1 200px">Название (рус.)<input name="name_ru" placeholder="Старший адвокат"></label>
        <label style="width:140px">Уровень<input name="level" type="number" min="1" max="1000" required placeholder="30"></label>
        <button class="btn">${icon("plus")}Добавить</button></form></div>`);
    const reload = async (ok) => { groups = await Store.listGroups(); viewGroups(); if (ok) msg(`<div class="ok">${e(ok)}</div>`); };
    document.querySelectorAll("[data-save]").forEach((b) => (b.onclick = async () => {
      const id = b.dataset.save;
      try { await Store.updateGroup(id, document.querySelector(`[data-name="${id}"]`).value, document.querySelector(`[data-nameru="${id}"]`).value, document.querySelector(`[data-level="${id}"]`).value); reload("Сохранено"); }
      catch (x) { msg(err(x.message)); }
    }));
    document.querySelectorAll("[data-delg]").forEach((b) => (b.onclick = async () => {
      if (!(await ask("Удалить группу?", { ok: "Удалить", danger: true }))) return;
      try { await Store.deleteGroup(b.dataset.delg); reload("Группа удалена"); } catch (x) { msg(err(x.message)); }
    }));
    document.getElementById("ng").onsubmit = async (ev) => {
      ev.preventDefault();
      try { await Store.addGroup(ev.target.name.value, ev.target.name_ru.value, ev.target.level.value); reload("Группа добавлена"); } catch (x) { msg(err(x.message)); }
    };
  }

  function viewAccess() {
    shell("access", "Доступ к шаблонам", `<div class="card"><div class="card-head"><h2>Минимальная группа для шаблона</h2></div>
      <p class="muted" style="margin-top:0">Шаблоном могут пользоваться выбранная группа и все группы с уровнем выше. Проверяется и на сервере.</p>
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

  const Cases = HBA.casePages({ shell, icon, ask, msg, err, docsTable, bindDocsTable, browser, paper, history, docStatus, shortName, docHref, wide, tickDue, fmtDate, canUse, canReview, flash: (m) => (flash = m) });
  HBA.fontCss(); // рукописный шрифт для подписи в личном кабинете
  route();
})();
