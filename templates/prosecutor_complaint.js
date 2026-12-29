// Текст для форума: жалоба (обращение) в прокуратуру. Результат: готовый BB-код для вставки на форум.
// Доступен всем, начиная с группы lawyer.
(() => {
  // [URL='https://...']текст[/URL]
  const link = (url, text) => `[URL='${String(url || "").trim().replace(/'/g, "%27")}']${text}[/URL]`;
  // Aris Lovelace -> A. L. Aris Lovelace
  const initials = (name) => {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    return `${parts.map((p) => `${p[0].toUpperCase()}.`).join(" ")} ${parts.join(" ")}`.trim();
  };
  const list = (...xs) => xs.map((x) => String(x || "").trim()).filter(Boolean).join(", ");
  // обвиняемые: список people; старые документы хранили одного в person_name / person_org / person_badge
  const accused = (d) => (Array.isArray(d.people) ? d.people : d.person_name || d.person_org || d.person_badge
    ? [{ name: d.person_name, org: d.person_org, badge: d.person_badge }] : []).filter((x) => x && (x.name || x.org || x.badge));

  // ---------- внутренние шаблоны жалобы ----------
  const PRESETS = [
    { value: "custom", label: "Свой шаблон" },
    { value: "request_ignored", label: "Неисполнение адвокатского запроса" },
  ];
  const WHO = [
    { value: "chiefs", label: "Начальство" },
    { value: "officer", label: "Сотрудник" },
    { value: "both", label: "Начальство и сотрудник" },
  ];
  const ignored = (v) => v.preset === "request_ignored";
  const noPreset = (v) => !ignored(v);
  const withOfficer = (v) => v.who !== "chiefs";
  const reqNo = (v) => `№${String(v.request_number || "").trim().replace(/^№\s*/, "")}`;

  // данные из адвокатского запроса (документ шаблона lawyer_request)
  const toOfficerOnly = (d) => d.kind === "video" || d.recipient === "officer";
  const reqWho = (d) => (toOfficerOnly(d) ? "officer" : d.kind === "both" ? "both" : "chiefs");
  // в винительном падеже: «требовалось предоставить …»
  const reqSubject = (d) => ({
    both: "видеофиксацию процессуальных действий, доказательства и личные данные сотрудника",
    video: "видеофиксацию процессуальных действий и доказательства",
    personal: "личные данные сотрудника",
  }[d.kind] || (d.items || []).join("; "));

  // срок ответа считается так же, как в самом запросе
  const deadline = (v) => HBA.requestDue(v.request_date, v.request_time, v.request_term);
  const p2 = (n) => String(n).padStart(2, "0");
  const deadlineText = (v) => { const d = deadline(v); return d ? `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} в ${p2(d.getHours())}:${p2(d.getMinutes())}` : "—"; };

  const autoDescription = (v, lawyer) => {
    if (!ignored(v) || !v.request_number) return null;
    const side = { chiefs: "со стороны начальства", officer: "со стороны сотрудника", both: "ни со стороны начальства, ни со стороны сотрудника" }[v.who];
    return [
      `${HBA.dateShort(v.request_date) || "—"} в ${v.request_time || "—"} мной, адвокатом ${String(lawyer.full_name || "").trim() || "—"}, в интересах доверителя ${v.client_name || "—"} на основании договора №${v.contract || "—"} был направлен официальный адвокатский запрос ${reqNo(v)}.`,
      v.request_subject ? `В запросе требовалось предоставить ${v.request_subject.replace(/\.$/, "")}.` : "",
      `О запросе было сообщено через спец. связь${withOfficer(v) ? ", сотруднику дополнительно направлено почтовое уведомление" : ""}. На личную почту ответов от лиц, указанных в пункте 3, не поступило.`,
      `Согласно ст. 3.1 закона «Об адвокатуре и адвокатской деятельности в штате Сан-Андреас» срок ответа на запрос составляет 1 день. Срок истёк ${deadlineText(v)}, однако ${side} ответа ${v.who === "both" ? "не поступило" : "так и не поступило"}, запрошенная информация не предоставлена, об отказе с указанием причин не сообщено.`,
      `В указанных действиях (бездействии) усматриваются признаки преступления, предусмотренного ч. 2 ст. 16.10 Уголовного кодекса штата Сан-Андреас, а именно «неисполнение представителем власти, государственным служащим, муниципальным служащим, а также служащим государственного или муниципального учреждения, коммерческой или иной организации вступивших в законную силу приговора суда, постановления Офиса генерального прокурора или иного органа следствия, официального адвокатского запроса или выданного ордера, решения суда или иного судебного акта, а равно воспрепятствование их исполнению».`,
      `На основании изложенного прошу Офис генерального прокурора разобраться в сложившейся ситуации, провести проверку по факту неисполнения адвокатского запроса ${reqNo(v)}, дать правовую оценку действиям (бездействию) указанных лиц и привлечь виновных к предусмотренной законом ответственности.`,
    ].filter(Boolean).join("\n\n");
  };

  // доказательства шаблона идут первыми, в заданном порядке
  const evidenceOf = (v) => (ignored(v) ? [
    { title: `Адвокатский запрос ${reqNo(v)}`, url: v.request_url },
    { title: "Уведомление в спец. связи", url: v.gov_url },
    v.gov_post_url && { title: "Уведомление в спец. связи (ссылка на пост)", url: v.gov_post_url }, // в старых жалобах поля нет
    withOfficer(v) && { title: "Почтовое уведомление", url: v.mail_url },
    { title: "Входящие сообщения на личной почте", url: v.inbox_url },
    ...(v.evidence_extra || []),
  ] : v.evidence || []).filter(Boolean);

  HBA.registerTemplate({
    id: "prosecutor_complaint",
    output: "text",
    forumPost: true, // превью в виде поста на форуме (js/forumpost.js)
    name: "Жалоба в прокуратуру",
    description: "Обращение в прокуратуру: готовый текст для форума.",
    defaultMinGroup: "lawyer",
    title: (d) => { const n = accused(d).map((x) => x.name || [x.org, x.badge].filter(Boolean).join(" ")).filter(Boolean); return `Жалоба в прокуратуру — ${d.client_name}${n.length ? ` на ${n.join(", ")}` : ""}`; },
    // request_term появился 29.12: в жалобах, созданных раньше, срок ответа был 1 день
    upgrade: (d) => ({ ...d, people: Array.isArray(d.people) ? d.people : accused(d), request_term: d.request_term || "24" }),
    forumUrl: "https://forum.gta5rp.com/forums/zhaloby-v-prokuraturu.2265/",
    // заголовок поста на форуме (отдельно от текста)
    texts: (v, lawyer) => [{ title: "Заголовок поста", forum: true,
      text: `ОБРАЩЕНИЕ В ОФИС ГЕНЕРАЛЬНОГО ПРОКУРОРА №${String(v.complaint_number || "").trim()} ОТ АДВОКАТА ${String(lawyer.full_name || "").trim()} В ИНТЕРЕСАХ ГР-А ${String(v.client_name || "").trim()}` }],
    fields: [
      { name: "complaint_number", section: "Жалоба", label: "Номер жалобы (для заголовка поста)", type: "text", placeholder: "Например: 15", required: true },
      { name: "preset", label: "Шаблон жалобы", type: "select", options: PRESETS, default: "custom", required: true },
      { name: "request_number", section: "Запрос без ответа", label: "Адвокатский запрос (номер)", type: "text", placeholder: "BAR-XXXX", required: true, when: ignored,
        lookup: { template: "lawyer_request", key: "number", notFound: "Такой запрос не найден, заполните данные вручную", fill: {
          request_url: (d) => d.data._forum || "", gov_post_url: (d) => d.data._notice || "", mail_url: (d) => d.data._mail || "", request_date: (d) => HBA.toDmy(d.data.date), request_time: (d) => d.data.time, request_term: (d) => String(d.data._term || 24),
          request_subject: (d) => reqSubject(d.data), who: (d) => reqWho(d.data),
          // сначала очищаем данные договора, чтобы не остались от другого клиента; затем их подставит номер договора
          client_name: (d) => d.data.client_name, client_passport: () => "", contract_url: () => "", contract: (d) => d.data.contract } } },
      { name: "who", label: "Кто не исполнил запрос", type: "select", options: WHO, default: "both", required: true, when: ignored },
      { name: "request_date", label: "Дата запроса", type: "date", required: true, when: ignored },
      { name: "request_time", label: "Время запроса", type: "time", required: true, when: ignored },
      { name: "request_term", label: "Срок ответа, указанный в запросе", type: "select", default: String(HBA.REQUEST_HOURS), required: true, when: ignored,
        options: [{ value: "26", label: "1 день и 2 часа" }, { value: "24", label: "1 день (запросы, созданные до обновления)" }] },
      { name: "request_subject", label: "Что требовалось предоставить", type: "text", placeholder: "видеофиксацию процессуальных действий", required: true, wide: true, when: ignored },
      { name: "contract", section: "Договор и доверитель", label: "Юр. договор (номер)", type: "text", placeholder: "LS-1407", required: true,
        lookup: { template: "legal_contract", key: "number", fill: {
          client_name: (d) => d.data.client_name, client_passport: (d) => d.data.client_passport, contract_url: (d) => d.data._forum || "" } } },
      { name: "contract_url", label: "7. Ссылка на пост договора на форуме", type: "url", required: true },
      { name: "client_name", label: "2. Доверитель: имя и фамилия", type: "text", placeholder: "Bin Schmidtev", required: true },
      { name: "client_passport", label: "2. Доверитель: номер паспорта", type: "text", placeholder: "528883", required: true },
      { name: "people", section: "Обстоятельства", label: "3. Обвиняемые (если есть): имя и фамилия, организация, идентификационный знак", type: "list", addLabel: "Добавить обвиняемого", required: ignored,
        hint: "Каждый обвиняемый отдельной строкой. Имена начальства и сотрудника укажите сами",
        columns: [{ key: "name", label: "Имя и фамилия", placeholder: "Имя и фамилия, например John Doe" },
          { key: "org", label: "Организация", placeholder: "Организация, например LSPD" },
          { key: "badge", label: "Идентификационный знак", placeholder: "Знак, например GD56334" }] },
      { name: "description", label: "4. Подробное описание ситуации и обстоятельств", type: "textarea", rows: 12, required: true, auto: autoDescription },
      { name: "event_date", section: "Когда это произошло", label: "5. Дата события (если есть)", type: "date", default: "today", when: noPreset },
      { name: "time_from", half: true, label: "5. Время: с", type: "time", placeholder: "12:21", when: noPreset },
      { name: "time_to", half: true, label: "5. Время: по", type: "time", placeholder: "12:26", when: noPreset },
      { name: "evidence", section: "Доказательства", label: "6. Доказательства нарушения", type: "list", addLabel: "Добавить доказательство", required: true, when: noPreset,
        columns: [{ key: "title", label: "Заголовок", placeholder: "Заголовок, например: Видеозапись задержания" },
          { key: "url", label: "Ссылка", type: "url", shot: true, placeholder: "https://youtu.be/...", wide: true }] },
      // доказательства шаблона «Неисполнение адвокатского запроса»
      { name: "request_url", label: "6. Адвокатский запрос: ссылка на пост на форуме", type: "url", required: true, wide: true, when: ignored,
        hint: "Подставится сама, если ссылка на пост сохранена на странице запроса" },
      { name: "gov_url", label: "6. Уведомление в спец. связи: скриншот", type: "url", shot: true, placeholder: "https://imgur.com/...", required: true, wide: true, when: ignored,
        hint: "Нужен скриншот вашего сообщения с уведомлением в канале gov-уведомления на сервере ЧП в Discord" },
      { name: "gov_post_url", label: "6. Уведомление в спец. связи: ссылка на сообщение в Discord", type: "url", placeholder: "https://discord.com/channels/...", required: true, wide: true, when: ignored,
        hint: "Ссылка на это же сообщение в канале gov-уведомления: нажмите на него правой кнопкой мыши и выберите «Копировать ссылку на сообщение». Подставится сама, если сохранена на странице запроса" },
      { name: "mail_url", label: "6. Почтовое уведомление: скриншот", type: "url", shot: true, placeholder: "https://imgur.com/...", required: true, wide: true, when: (v) => ignored(v) && withOfficer(v),
        hint: "Нужен скриншот письма, которое вы отправили сотруднику по игровой почте. Его можно сделать и после отправки: на почте встаньте на метку получения товара, в меню, которое откроется справа, есть раздел отправленных писем. Подставится сам, если сохранён на странице запроса" },
      { name: "inbox_url", label: "6. Входящие сообщения на личной почте: скриншоты переписок", type: "url", shot: true, placeholder: "https://imgur.com/a/...", required: true, wide: true, when: ignored,
        hint: "Вставьте скриншоты личных переписок с обвиняемыми: несколько картинок сами сложатся в один альбом. Это доказывает, что они вам никак не ответили" },
      { name: "evidence_extra", label: "6. Дополнительные доказательства (если есть)", type: "list", addLabel: "Добавить доказательство", when: ignored,
        columns: [{ key: "title", label: "Заголовок", placeholder: "Заголовок, например: Видеозапись задержания" },
          { key: "url", label: "Ссылка", type: "url", shot: true, placeholder: "https://youtu.be/...", wide: true }] },
    ],
    // мягкое предупреждение в форме, если срок ответа на запрос ещё идёт
    notice: (v) => (ignored(v) && deadline(v) > new Date() ? `Срок ответа на запрос истекает только ${deadlineText(v)}. Подавать жалобу стоит после этого времени.` : ""),
    render(v, lawyer) {
      const when = ignored(v) ? `${deadlineText(v)} (истёк срок ответа на адвокатский запрос)` : v.event_date
        ? [HBA.dateShort(v.event_date), v.time_from && v.time_to ? `с ${v.time_from} по ${v.time_to}` : v.time_from ? `около ${v.time_from}` : ""].filter(Boolean).join(", ")
        : "—";
      const evidence = evidenceOf(v).map((x) => (x.url ? link(x.url, x.title || x.url) : x.title)).filter(Boolean).join(", "); // одной строкой
      const email = HBA.discordEmail(lawyer.discord);
      const ppl = accused(v).map((x) => list(x.name, x.org, x.badge));
      const who = ppl.join("; ") || "—"; // в одну строку
      return [
        `1. Сведения об адвокате: имя, фамилия, номер паспорта: ${list(lawyer.full_name, lawyer.passport)}`,
        `2. Сведения о доверителе: имя, фамилия, номер паспорта: ${list(v.client_name, v.client_passport)}`,
        `3. Сведения о лице, в отношении которого подается обращение, при наличии: имя, фамилия, организация, идентификационный знак: ${who}`,
        // описание отделено пустыми строками, чтобы выделялось в посте
        `\n[B]4. Подробное описание ситуации и обстоятельств, послуживших основанием для обращения:[/B]\n\n${String(v.description || "").trim()}\n`,
        `5. Дата и примерное время события, если обращение связано с конкретным событием: ${when}`,
        `6. Доказательства нарушения: ${evidence}`,
        `7. Документ, подтверждающий полномочия адвоката на представление интересов доверителя: ${link(v.contract_url, `Договор №${v.contract}`)}`,
        `8. Адрес электронной почты адвоката, копия паспорта адвоката: ${list(email, lawyer.passport_link ? link(lawyer.passport_link, "копия паспорта") : "")}`,
        `9. Подпись адвоката и ее расшифровка: ${initials(lawyer.full_name)}`,
      ].join("\n");
    },
  });
})();
