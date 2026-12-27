// Клиенты и дела. Дело собирает договор, запросы, жалобы и заявления одного клиента.
// Готовый документ попадает в дело сам: по номеру договора, а клиент находится по паспорту или ФИО.
// ui — общие функции интерфейса из app.js.
HBA.casePages = (ui) => {
  const { shell, icon, ask, msg, err, docsTable, bindDocsTable, browser, paper, fmtDate, canUse, canReview } = ui;
  const e = HBA.escape;
  const view = () => document.getElementById("view");

  const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const normNum = (s) => norm(s).replace(/[№\s]/g, "");
  const caseName = (k) => (k.number ? `Дело №${k.number}` : k.title ? `Дело «${k.title}»` : `Дело от ${fmtDate(k.created_at)}`);
  const caseFull = (k) => caseName(k) + (k.number && k.title ? ` · ${k.title}` : "");
  // в дело входят документы, в которых есть клиент (постановления о кадрах не входят)
  const hasClient = (t) => !!t && t.fields.some((f) => f.name === "client_name");
  const caseTemplates = () => Object.values(HBA.templates).filter(hasClient);
  const loadAll = async () => {
    const [clients, cases, docs] = await Promise.all([Store.listClients(), Store.listCases(), Store.listDocs()]);
    return { clients, cases, docs };
  };

  // ---------- просмотр чужих клиентов и дел (заместитель Главы и выше) ----------
  let scope = "mine"; // "mine" | "all" | id адвоката
  const forOwner = (st, id) => ({ owners: st.owners, ...Object.fromEntries(["clients", "cases", "docs"].map((k) => [k, st[k].filter((x) => x.user_id === id)])) });
  const loadScope = async () => {
    if (!canReview()) scope = "mine";
    if (scope === "mine") return { ...(await loadAll()), owners: canReview() ? (await Store.listTeam()).owners : [] };
    const st = await Store.listTeam();
    return scope === "all" ? st : forOwner(st, scope);
  };
  const scopeSelect = (st) => !canReview() ? "" : `<select id="scope" title="Чьи данные показать">${[["mine", "Мои"], ["all", "Все адвокаты"], ...st.owners.map((o) => [o.id, o.name])]
    .map(([v, n]) => `<option value="${e(v)}" ${v === scope ? "selected" : ""}>${e(n)}</option>`).join("")}</select>`;
  const bindScope = (reload) => { const s = document.getElementById("scope"); if (s) s.onchange = () => { scope = s.value; reload(); }; };
  const ownerName = (st, id) => st.owners.find((o) => o.id === id)?.name || "";
  // своя запись или, для руководства, чужая только для просмотра
  async function findRow(kind, id) {
    const st = await loadAll(), row = st[kind].find((x) => x.id === +id);
    if (row || !canReview()) return { st, row, readonly: false };
    const team = await Store.listTeam(), other = team[kind].find((x) => x.id === +id);
    return other ? { st: forOwner(team, other.user_id), row: other, readonly: true } : { st };
  }
  const foreignNote = (st, row) => `<div class="warn">Адвокат: ${e(ownerName(st, row.user_id))}. Вы можете только смотреть.</div>`;

  // ---------- привязка документов ----------
  // значение поля документа; скрытое условием when поле считается пустым
  const val = (t, v, name) => { const f = t.fields.find((x) => x.name === name); return f && (!f.when || f.when(v)) ? String(v[name] ?? "").trim() : ""; };
  const contractNo = (t, v) => (t.id === "legal_contract" ? val(t, v, "number") : val(t, v, "contract"));
  const clientFrom = (t, v) => ({
    full_name: val(t, v, "client_name"), passport: val(t, v, "client_passport"), phone: val(t, v, "client_phone"),
    discord: (val(t, v, "client_discord") || val(t, v, "client_email")).replace(/@sa\.com$/i, ""),
    passport_link: val(t, v, "client_passport_link") || val(t, v, "passport_url"),
  });
  function findCase(st, number, c) {
    const n = normNum(number);
    if (!n) return null;
    const byDoc = st.docs.filter((d) => d.template === "legal_contract" && normNum(d.num) === n && d.case_id).map((d) => d.case_id);
    // тот же номер, но другой паспорт или другое ФИО: это дело другого клиента
    const same = (k) => {
      const o = st.clients.find((x) => x.id === k.client_id);
      if (!o) return false;
      return c.passport && o.passport ? norm(c.passport) === norm(o.passport) : norm(c.full_name) === norm(o.full_name);
    };
    return st.cases.find((k) => (normNum(k.number) === n || byDoc.includes(k.id)) && same(k)) || null;
  }
  // подходящий клиент; undefined — таких несколько, выбрать нельзя
  function findClient(st, c) {
    if (c.passport) {
      const p = st.clients.find((x) => norm(x.passport) === norm(c.passport));
      if (p) return p;
    }
    const names = st.clients.filter((x) => norm(x.full_name) === norm(c.full_name) && !(c.passport && x.passport));
    return names.length > 1 ? undefined : names[0] || null;
  }
  // pick: "auto" | "none" (без дела) | "case:ID" | "client:ID" (клиент известен, дело по договору)
  // Возвращает false, если клиента не удалось определить. st дополняется созданными клиентами и делами.
  async function linkDoc(doc, st, pick = "auto") {
    const t = HBA.templates[doc.template], v = doc.data, c = clientFrom(t, v), number = contractNo(t, v);
    const [kind, pid] = pick.split(":");
    let k = kind === "case" ? st.cases.find((x) => x.id === +pid) : null;
    if (kind === "case" && !k) throw new Error("дело не найдено");
    let client = k ? st.clients.find((x) => x.id === k.client_id) : kind === "client" ? st.clients.find((x) => x.id === +pid) : null;
    if (kind === "client" && !client) throw new Error("клиент не найден");
    if (!client) {
      if (!c.full_name) return false;
      const byNumber = findCase(st, number, c);
      client = byNumber ? st.clients.find((x) => x.id === byNumber.client_id) : findClient(st, c);
      if (client === undefined) return false;
      if (!client) { client = await Store.addClient(c); st.clients.unshift(client); }
    }
    if (!k && kind !== "none") {
      const own = { clients: st.clients, docs: st.docs, cases: st.cases.filter((x) => x.client_id === client.id) };
      k = findCase(own, number, { full_name: client.full_name, passport: client.passport });
      if (!k && number) { k = await Store.addCase(client.id, { number }); st.cases.unshift(k); }
      if (!k) { const open = own.cases.filter((x) => !x.closed_at); if (open.length === 1) k = open[0]; }
    }
    // пустые поля карточки клиента дополняются из документа, заполненные не меняются
    const add = Object.fromEntries(Object.entries(c).filter(([f, x]) => x && !client[f]));
    if (Object.keys(add).length) { await Store.updateClient(client.id, add); Object.assign(client, add); }
    // номер дела следует за номером договора, если его исправили
    if (k && t.id === "legal_contract" && number && k.number !== number && (!k.number || normNum(k.number) === normNum(doc.oldNumber))) {
      await Store.updateCase(k.id, { number }); k.number = number;
    }
    await Store.linkDoc(doc.id, client.id, k ? k.id : null);
    const row = st.docs.find((d) => d.id === +doc.id);
    if (row) Object.assign(row, { client_id: client.id, case_id: k ? k.id : null });
    return true;
  }

  // ---------- выбор дела в форме документа ----------
  const pickOf = (doc, start) => !doc ? start || "auto" : doc.case_id ? `case:${doc.case_id}` : !doc.client_id ? "auto" : doc.draft ? `client:${doc.client_id}` : "none";
  const pickHtml = (t, doc, start) => !hasClient(t) ? "" : `<label class="wide">Дело или клиент
      <select name="case_pick"><option value="${e(pickOf(doc, start))}">Загружаю…</option></select>
      <small class="muted">Данные клиента подставятся в документ. Если не выбирать, готовый документ сам попадёт в дело по номеру договора.</small></label>`;
  // ready — когда загружены подсказки по номеру договора (их обработчики нужны для подстановки)
  // kept — выбор из автосохранённой формы: поля уже заполнены, подставлять данные клиента заново нельзя
  async function bindPick(form, doc, ready, kept = "") {
    const sel = form.case_pick;
    if (!sel) return;
    let st;
    try { [st] = await Promise.all([loadAll(), ready]); }
    catch (x) { sel.innerHTML = `<option value="${e(sel.value)}">Не удалось загрузить список дел</option>`; return; }
    if (!sel.isConnected) return;
    const want = kept || sel.value;
    const clientOf = (k) => st.clients.find((c) => c.id === k.client_id) || {};
    const cases = st.cases.filter((k) => !k.closed_at || `case:${k.id}` === want);
    const opt = (v, text) => `<option value="${v}">${e(text)}</option>`;
    sel.innerHTML = opt("auto", "Определить автоматически") + opt("none", "Без дела, только в историю клиента") +
      (cases.length ? `<optgroup label="Открытые дела">${cases.map((k) => opt(`case:${k.id}`, `${clientOf(k).full_name || ""}: ${caseFull(k)}`)).join("")}</optgroup>` : "") +
      (st.clients.length ? `<optgroup label="Клиенты (дело по номеру договора)">${st.clients.map((c) => opt(`client:${c.id}`, c.full_name + (c.passport ? ` · паспорт ${c.passport}` : ""))).join("")}</optgroup>` : "");
    sel.value = want;
    if (sel.selectedIndex < 0) sel.value = "auto";
    const fill = (first) => {
      const [kind, id] = sel.value.split(":");
      const k = kind === "case" ? st.cases.find((x) => x.id === +id) : null;
      const c = k ? clientOf(k) : kind === "client" ? st.clients.find((x) => x.id === +id) : null;
      if (!c || (doc && !doc.draft)) return; // в готовом документе меняется только дело, текст остаётся прежним
      const contracts = k ? st.docs.filter((d) => d.case_id === k.id && d.template === "legal_contract" && !d.draft) : [];
      const number = k ? contracts[0]?.num || k.number : "";
      const field = form.dataset.tpl === "legal_contract" ? (contracts.length ? null : form.number) : form.contract;
      if (field && !(first && field.value)) { // номер, уже подставленный из запроса, не трогаем
        field.value = number;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const set = { client_name: c.full_name, client_passport: c.passport, client_phone: c.phone, client_discord: c.discord,
        client_email: c.discord ? HBA.discordEmail(c.discord) : "", client_passport_link: c.passport_link, passport_url: c.passport_link };
      Object.entries(set).forEach(([n, x]) => { if (form[n]) form[n].value = x || ""; });
      form.dispatchEvent(new Event("change"));
    };
    sel.onchange = () => fill(false);
    if (!doc && !kept && want !== "auto") fill(true);
  }
  // после сохранения документа; возвращает предупреждение или пустую строку (сам документ уже сохранён)
  async function afterSave(doc, pick, draft) {
    if (!hasClient(HBA.templates[doc.template]) || !pick) return "";
    try {
      if (draft) { // черновик запоминает только явно выбранное дело или клиента
        const [kind, id] = pick.split(":");
        const k = kind === "case" ? (await Store.listCases()).find((x) => x.id === +id) : null;
        await Store.linkDoc(doc.id, k ? k.client_id : kind === "client" ? +id : null, k ? k.id : null);
        return "";
      }
      return (await linkDoc(doc, await loadAll(), pick)) ? "" : "Документ сохранён, но не добавлен в дело: клиентов с таким ФИО несколько. Выберите клиента через «Изменить».";
    } catch (x) { return `Документ сохранён, но не добавлен в дело: ${x.message}`; }
  }

  // ---------- общие части страниц ----------
  const casePill = (k) => (k.closed_at ? `<span class="pill">Закрыто ${e(fmtDate(k.closed_at))}</span>` : `<span class="pill free">Открыто</span>`);
  const search = (ph) => `<span class="search">${icon("search")}<input type="search" id="cq" placeholder="${e(ph)}" autocomplete="off"></span>`;
  function bindRows() { // поиск и фильтр по статусу
    const q = document.getElementById("cq"), f = document.getElementById("cf");
    const run = () => {
      const words = norm(q?.value).split(" ").filter(Boolean);
      let n = 0;
      view().querySelectorAll("[data-s]").forEach((tr) => {
        const ok = words.every((w) => tr.dataset.s.includes(w)) && (!f || !f.value || tr.dataset.f === f.value);
        tr.hidden = !ok; n += ok;
      });
      document.getElementById("cnone").classList.toggle("hidden", n > 0);
    };
    if (q) q.oninput = run;
    if (f) f.onchange = run;
    if (q || f) run();
  }
  function casesTable(st, cases, { withClient = true, team = false } = {}) {
    return `<div class="table-scroll"><table class="cases"><tr><th>Дело</th>${withClient ? "<th>Клиент</th>" : ""}${team ? "<th>Адвокат</th>" : ""}<th>Статус</th><th>Документы</th><th>Создано</th></tr>
      ${cases.map((k) => {
        const c = st.clients.find((x) => x.id === k.client_id) || {}, docs = st.docs.filter((d) => d.case_id === k.id);
        return `<tr data-s="${e(norm([caseFull(k), k.note, c.full_name, c.passport, team ? ownerName(st, k.user_id) : "", ...docs.map((d) => d.title)].join(" ")))}" data-f="${k.closed_at ? "closed" : "open"}">
          <td><a href="#/case/${k.id}">${e(caseFull(k))}</a></td>${withClient ? `<td><a href="#/client/${c.id}">${e(c.full_name || "")}</a></td>` : ""}${team ? `<td class="muted">${e(ownerName(st, k.user_id))}</td>` : ""}
          <td>${casePill(k)}</td><td class="muted">${docs.length}</td><td class="muted">${e(fmtDate(k.created_at))}</td></tr>`; }).join("")}
      </table></div><p class="muted hidden" id="cnone">Ничего не найдено.</p>`;
  }
  const run = async (btn, act) => { // действие по кнопке с показом ошибки
    btn.disabled = true;
    try { await act(); } catch (x) { btn.disabled = false; msg(err(x.message)); }
  };
  // документы, созданные до появления дел (или после удаления клиента)
  const loose = (docs) => docs.filter((d) => !d.draft && !d.client_id && d.client && hasClient(HBA.templates[d.template]));

  // ---------- карточка справа от списка ----------
  const panel = `<div class="card side-card" id="side"></div><div class="dock" id="side-dock"></div>`;
  const shownRow = {}; // что выбрано в списке, пока открыт сайт
  // на чём остановилось дело: самое срочное из его документов
  function caseNow(k, docs, all) {
    if (k.closed_at) return `<span>Закрыто ${e(fmtDate(k.closed_at))}</span>`;
    const st = docs.map((d) => ({ d, s: Deadlines.requestState(d, all, Date.now()) }));
    const hot = st.filter((x) => x.s === "over" || x.s === "wait").sort((a, b) => Deadlines.requestDue(a.d) - Deadlines.requestDue(b.d))[0];
    if (hot) return `<span data-due="${+Deadlines.requestDue(hot.d)}"></span>`;
    if (st.some((x) => x.s === "complaint")) return `<span>Жалоба подана</span>`;
    return st.some((x) => x.s === "answered") ? `<span class="good">Ответ получен</span>` : `<span>Открыто</span>`;
  }
  const fact = (label, html) => (html ? `<div><small class="muted">${label}</small><div>${html}</div></div>` : "");
  const photo = (c) => (/^https?:/i.test(c.passport_link || "") ? ` <a href="${e(c.passport_link)}" target="_blank" rel="noopener">фото ↗</a>` : "");
  function clientPanel(st, c, readonly) {
    const cases = st.cases.filter((k) => k.client_id === c.id), docs = st.docs.filter((d) => d.client_id === c.id);
    return [`<h2>${e(c.full_name)}</h2><div class="facts">${fact("Паспорт", c.passport || photo(c) ? e(c.passport || "") + photo(c) : "")}${fact("Телефон", e(c.phone))}${fact("Discord", e(c.discord))}</div>
      ${c.note ? `<p class="case-note">${e(c.note)}</p>` : ""}
      <h3>Дела</h3>${cases.length ? cases.map((k) => `<a class="side-row" href="#/case/${k.id}"><b>${e(caseName(k))}</b>${caseNow(k, st.docs.filter((d) => d.case_id === k.id), st.docs)}</a>`).join("") : `<p class="muted">Пока нет дел.</p>`}
      <h3>Документы</h3>${docs.length ? docs.slice(0, 5).map((d) => `<a class="side-row" href="${ui.docHref(d, readonly)}"><b>${e(ui.shortName(d))}</b>${ui.docStatus(d, st.docs)}</a>`).join("") : `<p class="muted">Пока нет документов.</p>`}
      ${docs.length > 5 ? `<p class="muted">Ещё ${docs.length - 5} в карточке клиента.</p>` : ""}`,
      `${!readonly && canUse("legal_contract") ? `<a class="btn main-act" href="#/new/legal_contract/client/${c.id}">Новый договор</a>` : ""}<a class="btn" href="#/client/${c.id}">Открыть карточку</a>`];
  }
  function casePanel(st, k, readonly) {
    const c = st.clients.find((x) => x.id === k.client_id) || {}, docs = st.docs.filter((d) => d.case_id === k.id);
    return [`<h2>${e(caseName(k))}</h2>${k.number && k.title ? `<p class="case-note">${e(k.title)}</p>` : ""}
      <div class="facts">${fact("Клиент", `<a href="#/client/${c.id}">${e(c.full_name || "")}</a>`)}${fact("Телефон", e(c.phone))}${fact("Discord", e(c.discord))}</div>
      <h3>История</h3>${docs.length ? `<div class="story">${ui.history(docs, st.docs, k, { links: true, readonly })}</div>` : `<p class="muted">В деле пока нет документов.</p>`}`,
      `<a class="btn main-act" href="#/case/${k.id}">Открыть дело</a><a class="btn" href="#/client/${c.id}">Клиент</a>`];
  }
  // на широком экране строка открывает карточку справа, двойное нажатие или узкий экран — отдельную страницу
  function bindPanel(kind, rows, draw) {
    const box = document.getElementById("side"), dock = document.getElementById("side-dock"), links = [...view().querySelectorAll("[data-pick]")];
    const select = (id) => {
      const x = rows.find((r) => r.id === +id);
      if (!x) { box.innerHTML = `<p class="muted">Здесь появится выбранная запись.</p>`; return; }
      shownRow[kind] = x.id;
      links.forEach((a) => { const on = ui.wide.matches && +a.dataset.pick === x.id; a.classList.toggle("sel", on); a.toggleAttribute("aria-current", on); });
      [box.innerHTML, dock.innerHTML] = draw(x);
      ui.tickDue();
    };
    links.forEach((a) => {
      a.onclick = (ev) => { if (!ui.wide.matches || ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); select(a.dataset.pick); };
      a.ondblclick = () => { if (ui.wide.matches) location.hash = a.getAttribute("href"); };
    });
    const open = kind === "case" ? rows.find((k) => !k.closed_at) : null;
    select(rows.some((r) => r.id === shownRow[kind]) ? shownRow[kind] : (open || rows[0])?.id);
  }

  // ---------- список клиентов ----------
  async function viewClients() {
    const st = await loadScope(), team = scope !== "mine", old = team ? [] : loose(st.docs);
    shell("clients", "Клиенты", `
      ${old.length ? `<div class="card"><div class="card-head"><h2>Документы без клиента: ${old.length}</h2><button class="btn small" id="sort">Разнести по делам</button></div>
        <p class="muted" style="margin:0">Сайт найдёт или создаст клиентов по паспорту и ФИО, а дела по номеру договора. Сами документы не изменятся.</p></div>` : ""}
      <div class="row list-tools">${st.clients.length ? search("ФИО, паспорт, телефон…") : ""}${scopeSelect(st)}</div><div id="msg"></div>
      ${st.clients.length ? `<div class="docs-list pickers">${st.clients.map((c) => {
          const cases = st.cases.filter((k) => k.client_id === c.id), open = cases.filter((k) => !k.closed_at).length;
          return `<a href="#/client/${c.id}" data-pick="${c.id}" data-s="${e(norm([c.full_name, c.passport, c.phone, c.discord, c.note, team ? ownerName(st, c.user_id) : "", ...cases.map(caseFull)].join(" ")))}">
            <b>${e(c.full_name)}</b><span class="muted">${e(team ? ownerName(st, c.user_id) : c.phone || c.passport || "")}</span><span class="${open ? "good" : ""}">${open ? (open > 1 ? `Открытых дел: ${open}` : "Дело открыто") : cases.length ? "Дела закрыты" : "Без дел"}</span></a>`; }).join("")}
        <p class="muted hidden" id="cnone">Ничего не найдено.</p></div>`
        : `<div class="docs-list"><p class="muted">${team ? "Пока нет клиентов." : "Пока нет клиентов. Клиент появится сам, когда вы создадите для него договор, или добавьте его вручную."}</p></div>`}`, { side: panel, fit: true, sideLabel: "Клиент", tools: team ? "" : `<a class="btn small" href="#/client/new">${icon("plus")}Добавить</a>` });
    bindPanel("client", st.clients, (c) => clientPanel(st, c, team));
    bindRows(); bindScope(viewClients);
    const sort = document.getElementById("sort");
    if (sort) sort.onclick = () => run(sort, async () => {
      let done = 0;
      // сначала договоры: в них есть паспорт и телефон
      const order = old.slice().sort((a, b) => (b.template === "legal_contract") - (a.template === "legal_contract") || a.id - b.id);
      for (const d of order) {
        sort.textContent = `Разношу: ${done + 1} из ${order.length}`;
        const full = await Store.getDoc(d.id), t = HBA.templates[full.template];
        if (await linkDoc({ id: d.id, template: full.template, data: t.upgrade ? t.upgrade(full.data) : full.data }, st)) done++;
      }
      ui.flash(done === order.length ? `Документы разнесены по делам: ${done}` : `Разнесено ${done} из ${order.length}. У остальных клиентов совпадает ФИО: выберите клиента через «Изменить» в документе.`);
      viewClients();
    });
  }

  // ---------- карточка клиента ----------
  async function viewClient(id) {
    const isNew = id === "new";
    const { st, row, readonly } = isNew ? { st: await loadAll() } : await findRow("clients", id);
    const c = isNew ? {} : row;
    if (!c) throw new Error("Клиент не найден");
    const cases = st.cases.filter((k) => k.client_id === c.id), docs = isNew ? [] : st.docs.filter((d) => d.client_id === c.id);
    const input = (name, label, ph, attrs = "") => `<label>${label}<input name="${name}" value="${e(c[name] || "")}" placeholder="${e(readonly ? "" : ph)}" ${attrs} ${readonly ? "readonly" : ""}></label>`;
    shell("clients", isNew ? "Новый клиент" : c.full_name, `${readonly ? foreignNote(st, c) : ""}
      <div class="card"><div class="card-head"><h2>Данные клиента</h2>${isNew || readonly ? "" : `<button class="btn small ghost danger" id="del">Удалить клиента</button>`}</div><div id="msg"></div>
        <form id="cf-form" autocomplete="off"><div class="grid">
          ${input("full_name", "ФИО", "Bin Schmidtev", "required")}${input("passport", "Номер паспорта", "528883")}
          ${input("phone", "Телефон", "352-62-85")}${input("discord", "Discord", "buxanich")}
          ${input("passport_link", "Скриншот паспорта", "https://imgur.com/...", 'type="url" data-shot')}
          <label class="wide">Заметка<textarea name="note" rows="3" ${readonly ? "readonly" : ""}>${e(c.note || "")}</textarea></label></div>
          <div class="row" ${readonly ? "hidden" : ""}><button class="btn" id="save" ${isNew ? "" : "disabled"}>${isNew ? "Добавить клиента" : "Сохранить"}</button>${isNew ? `<a class="btn ghost" href="#/clients">Отмена</a>` : ""}</div></form></div>
      ${isNew ? "" : `<div class="card"><div class="card-head"><h2>Дела</h2>${readonly ? "" : `<a class="btn small" href="#/case/new/${c.id}">${icon("plus")}Новое дело</a>`}</div>
        ${cases.length ? casesTable(st, cases, { withClient: false }) : `<p class="muted">Пока нет дел.${readonly ? "" : " Дело появится само вместе с договором."}</p>`}</div>
      <div class="card"><div class="card-head"><h2>История документов</h2>${!readonly && canUse("legal_contract") ? `<a class="btn small" href="#/new/legal_contract/client/${c.id}">${icon("plus")}Новый договор</a>` : ""}</div>${docsTable(docs, { all: st.docs, readonly })}</div>`}`);
    if (readonly) return;
    bindDocsTable(() => viewClient(id));
    const form = document.getElementById("cf-form"), save = document.getElementById("save");
    form.oninput = () => (save.disabled = false);
    form.onsubmit = (ev) => {
      ev.preventDefault();
      run(save, async () => {
        const data = Object.fromEntries(["full_name", "passport", "phone", "discord", "passport_link", "note"].map((k) => [k, form[k].value.trim()]));
        data.discord = data.discord.replace(/@sa\.com$/i, "");
        if (!data.full_name) throw new Error("Укажите ФИО");
        const twin = data.passport && st.clients.find((x) => x.id !== c.id && norm(x.passport) === norm(data.passport));
        if (twin) throw new Error(`Клиент с таким паспортом уже есть: ${twin.full_name}`);
        if (isNew) return (location.hash = `#/client/${(await Store.addClient(data)).id}`);
        await Store.updateClient(c.id, data);
        ui.flash("Сохранено"); viewClient(id);
      });
    };
    const del = document.getElementById("del");
    if (del) del.onclick = async () => {
      if (!(await ask(`Удалить клиента ${c.full_name}${cases.length ? ` и его дела (${cases.length})` : ""}? Документы останутся в «Моих документах».`, { ok: "Удалить", danger: true }))) return;
      run(del, async () => { await Store.deleteClient(c.id); ui.flash("Клиент удалён"); location.hash = "#/clients"; });
    };
  }

  // ---------- список дел ----------
  async function viewCases() {
    const st = await loadScope(), team = scope !== "mine";
    shell("cases", "Дела", `<div class="row list-tools">${st.cases.length ? `${search("Клиент, номер договора…")}
        <select id="cf" aria-label="Какие дела показать"><option value="open">Открытые</option><option value="closed">Закрытые</option><option value="">Все</option></select>` : ""}${scopeSelect(st)}</div><div id="msg"></div>
      ${st.cases.length ? `<div class="docs-list pickers">${st.cases.map((k) => {
          const c = st.clients.find((x) => x.id === k.client_id) || {}, docs = st.docs.filter((d) => d.case_id === k.id), now = caseNow(k, docs, st.docs);
          return `<a href="#/case/${k.id}" data-pick="${k.id}" data-f="${k.closed_at ? "closed" : "open"}" data-s="${e(norm([caseFull(k), k.note, c.full_name, c.passport, team ? ownerName(st, k.user_id) : "", ...docs.map((d) => d.title)].join(" ")))}">
            <span class="two"><b>${e(caseName(k))}</b>${k.number && k.title ? `<small class="muted">${e(k.title)}</small>` : ""}</span><span class="muted">${e(c.full_name || "")}${team ? `, ${e(ownerName(st, k.user_id))}` : ""}</span>${now}</a>`; }).join("")}
        <p class="muted hidden" id="cnone">Ничего не найдено.</p></div>`
        : `<div class="docs-list"><p class="muted">${team ? "Пока нет дел." : `Пока нет дел. Дело появится само, когда вы создадите договор. Ещё его можно завести в карточке <a href="#/clients">клиента</a>.`}</p></div>`}`, { side: panel, fit: true, sideLabel: "Дело" });
    bindPanel("case", st.cases, (k) => casePanel(st, k, team));
    bindRows(); bindScope(viewCases);
  }

  // ---------- карточка дела ----------
  const caseForm = (k) => `<form id="kf" autocomplete="off"><div class="grid">
      <label>Номер договора<input name="number" value="${e(k.number || "")}" placeholder="LS-1407"><small class="muted">По нему документы сами попадают в дело.</small></label>
      <label>Название<input name="title" value="${e(k.title || "")}" placeholder="Например: задержание 12 декабря"></label>
      <label class="wide">Заметка<textarea name="note" rows="3">${e(k.note || "")}</textarea></label></div>
      <div class="row"><button class="btn">Сохранить</button><a class="btn ghost" data-cancel href="#/client/${k.client_id}">Отмена</a></div></form>`;
  const readCase = (f) => {
    const x = { number: f.number.value.trim(), title: f.title.value.trim(), note: f.note.value.trim() };
    if (!x.number && !x.title) throw new Error("Укажите номер договора или название");
    return x;
  };
  async function viewNewCase(clientId) {
    const c = (await Store.listClients()).find((x) => x.id === +clientId);
    if (!c) throw new Error("Клиент не найден");
    shell("cases", "Новое дело", `<div class="card"><h2>Клиент: ${e(c.full_name)}</h2><div id="msg"></div>${caseForm({ client_id: c.id })}</div>`);
    const f = document.getElementById("kf");
    f.onsubmit = (ev) => { ev.preventDefault(); run(f.querySelector(".btn"), async () => (location.hash = `#/case/${(await Store.addCase(c.id, readCase(f))).id}`)); };
  }
  const picks = new Map(); // выбранный документ каждого дела, пока открыт сайт
  const picked = (id) => { if (!picks.has(id)) picks.set(id, { id: null, tab: "all", q: "" }); return picks.get(id); };
  async function viewCase(id) {
    const { st, row: k, readonly } = await findRow("cases", id);
    if (!k) throw new Error("Дело не найдено");
    const c = st.clients.find((x) => x.id === k.client_id) || {}, docs = st.docs.filter((d) => d.case_id === k.id);
    const contract = docs.find((d) => d.template === "legal_contract" && !d.draft && d.period_to);
    const add = readonly ? [] : caseTemplates().filter((t) => canUse(t.id));
    const list = browser(docs, { all: st.docs, state: picked(k.id), readonly, reload: () => viewCase(id), story: k, empty: "В деле пока нет документов." });
    shell("cases", caseName(k), `${readonly ? foreignNote(st, k) : ""}
      <div class="card">${k.number && k.title ? `<h2>${e(k.title)}</h2>` : ""}<div id="cmsg"></div>
        <div id="info"><div class="facts">
          ${fact("Клиент", `<a href="#/client/${c.id}">${e(c.full_name || "")}</a>`)}${fact("Паспорт", e(c.passport) + (c.passport_link ? ` <a href="${e(c.passport_link)}" target="_blank" rel="noopener">фото ↗</a>` : ""))}
          ${fact("Телефон", e(c.phone))}${fact("Discord", e(c.discord))}
          ${contract ? fact("Договор до", e(HBA.dateShort(contract.period_to))) : ""}</div>
          ${k.note ? `<p class="case-note">${e(k.note)}</p>` : ""}
          <div class="row" ${readonly ? "hidden" : ""}><button class="btn small ghost" id="edit">Изменить</button>
            <button class="btn small ghost" id="toggle">${k.closed_at ? "Открыть снова" : "Закрыть дело"}</button>
            <button class="btn small ghost danger" id="del">Удалить дело</button></div></div>
        <div id="editbox" class="hidden">${caseForm(k)}</div></div>
      ${list.html}`, { side: paper(), pick: true, tools: `${casePill(k)}${add.length ? `<details class="menu right"><summary class="btn small">Добавить документ</summary><div class="menu-list">${add.map((t) => `<a href="#/new/${t.id}/case/${k.id}">${icon("file")}${e(t.name)}</a>`).join("")}</div></details>` : ""}` });
    list.bind();
    if (readonly) return;
    const swap = (edit) => { document.getElementById("info").classList.toggle("hidden", edit); document.getElementById("editbox").classList.toggle("hidden", !edit); };
    document.getElementById("edit").onclick = () => swap(true);
    const f = document.getElementById("kf");
    f.querySelector("[data-cancel]").onclick = (ev) => { ev.preventDefault(); f.reset(); swap(false); };
    f.onsubmit = (ev) => { ev.preventDefault(); run(f.querySelector(".btn"), async () => { await Store.updateCase(k.id, readCase(f)); viewCase(id); }); };
    const tg = document.getElementById("toggle"), del = document.getElementById("del");
    tg.onclick = () => run(tg, async () => { await Store.updateCase(k.id, { closed_at: k.closed_at ? null : new Date().toISOString() }); viewCase(id); });
    del.onclick = async () => {
      if (!(await ask(`Удалить ${caseName(k).replace("Дело", "дело")}? Документы останутся в истории клиента.`, { ok: "Удалить", danger: true }))) return;
      run(del, async () => { await Store.deleteCase(k.id); ui.flash("Дело удалено"); location.hash = `#/client/${k.client_id}`; });
    };
  }

  return { viewClients, viewClient, viewCases, viewCase, viewNewCase, pickHtml, bindPick, afterSave };
};
