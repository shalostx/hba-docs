// Шаблон: адвокатский запрос (видеофиксация и/или личные данные сотрудника). Одна страница.
// Доступен всем, начиная с группы lawyer.
(() => {
  const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  const dateUs = (v) => { const d = v ? new Date(v + "T00:00:00") : null; return d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : ""; };
  const nameCaps = (s) => { const [first, ...rest] = String(s || "").trim().split(/\s+/); return [first, ...rest.map((x) => x.toUpperCase())].join(" "); };
  // срок ответа: 13.10.2026 12:00 -> 14.10.2026 14:00
  const p2 = (n) => String(n).padStart(2, "0");
  const dueText = (v) => {
    const d = HBA.requestDue(v.date, v.time, v._term);
    return d ? `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}${v.time ? ` ${p2(d.getHours())}:${p2(d.getMinutes())}` : ""}` : "";
  };

  const KINDS = [
    { value: "both", label: "Видеофиксация процессуальных действий и личные данные сотрудника" },
    { value: "personal", label: "Только личные данные сотрудника" },
    { value: "video", label: "Только видеофиксация" },
    { value: "custom", label: "Свой вариант (пункты пишет адвокат)" },
  ];
  // кому направлен запрос личных данных (в дательном падеже)
  const RECIPIENTS = [
    { value: "Шефу LSPD", label: "Шеф LSPD" },
    { value: "Шерифу LSSD", label: "Шериф LSSD" },
    { value: "Директору FIB", label: "Директор FIB" },
    { value: "Генералу Армии SANG", label: "Генерал Армии SANG" },
    { value: "Директору USSS", label: "Директор USSS" },
    { value: "Начальнику тюрьмы SASPA", label: "Начальник тюрьмы SASPA" },
    { value: "officer", label: "Сотрудник (отвечает сам)" },
  ];
  const hasVideo = (v) => v.kind === "both" || v.kind === "video";
  const hasPersonal = (v) => v.kind === "both" || v.kind === "personal";
  const isCustom = (v) => v.kind === "custom";
  const needsRecipient = (v) => hasPersonal(v) || isCustom(v);
  // запрос (или его часть) направлен конкретному сотруднику: ему отдельно пишут по игровой почте
  const toOfficer = (v) => hasVideo(v) || (needsRecipient(v) && v.recipient === "officer");
  const badge = (s) => { s = String(s || "").trim(); return s.startsWith("[") ? s : `[${s}]`; };
  const FACTIONS = ["LSPD", "LSSD", "FIB", "SANG", "USSS", "SASPA"];
  const clean = (s) => String(s || "").replace(/[\[\]]/g, "").trim(); // квадратные скобки не попадают в текст
  // фракция сотрудника: из адресата запроса (Шефу LSPD -> LSPD), а если запрос идёт самому сотруднику или адресата нет — из поля
  const factionOf = (v) => (needsRecipient(v) && v.recipient !== "officer" ? FACTIONS.find((f) => String(v.recipient).includes(f)) : v.officer_faction) || "";
  // «LSPD с нашивкой GD56334» или «LSPD John Doe»; старые документы (без выбора) — как раньше, в скобках
  const officerDesc = (v) => !v.officer_type ? badge(v.officer)
    : `${factionOf(v)}${v.officer_type === "badge" ? " с нашивкой" : ""} ${clean(v.officer)}`.trim();

  HBA.registerTemplate({
    id: "lawyer_request",
    name: "Адвокатский запрос",
    description: "Запрос видеофиксации и/или личных данных сотрудника.",
    defaultMinGroup: "lawyer",
    // готовый запрос сохраняет срок, с которым опубликован; новый и черновик получают действующий
    stamp: (doc) => ({ _term: doc && !doc.draft ? doc.data._term : HBA.REQUEST_HOURS }),
    fileName: (d) => `${String(d.number || "").replace(/[^\p{L}\p{N}_-]/gu, "") || "doc"}_${HBA.compact(d.client_name)}`,
    title: (d) => `Адвокатский запрос ${d.number} — ${d.client_name}`,
    page: { width: "210mm", height: "280.4mm", padding: "0", pngWidth: 2148 },
    fields: [
      { name: "kind", section: "Запрос", label: "Вид запроса", type: "select", options: KINDS, default: "both", required: true },
      { name: "number", label: "Номер (после No.)", type: "text", placeholder: "BAR-XXXX", required: true },
      { name: "date", label: "Дата запроса", type: "date", required: true, default: "today" },
      { name: "time", label: "Время запроса (срок ответа: +1 день и 2 часа)", type: "time", required: true, default: "now" },
      { name: "contract", section: "Клиент", label: "Номер договора", type: "text", placeholder: "LS-1407", required: true,
        // если такой юр. договор уже создан на сайте, ФИО клиента подставится из него
        lookup: { template: "legal_contract", key: "number", fill: { client_name: (d) => d.data.client_name } } },
      { name: "client_name", label: "ФИО клиента", type: "text", placeholder: "Bin Schmidtev", required: true },
      { name: "officer_type", section: "Сотрудник и время действий", label: "Как указать сотрудника", type: "select", default: "badge", required: true,
        options: [{ value: "badge", label: "По нашивке" }, { value: "name", label: "По имени и фамилии" }] },
      { name: "officer", label: "Нашивка или имя и фамилия сотрудника", type: "text", placeholder: "GD56334 или John Doe", required: true,
        hint: "Скобки не нужны, в тексте будет «LSPD с нашивкой GD56334» или «LSPD John Doe»" },
      { name: "act_date", label: "Дата действий", type: "date", required: true, default: "today", when: hasVideo },
      { name: "time_from", half: true, label: "Время: с", type: "time", placeholder: "12:21", required: true, when: hasVideo },
      { name: "time_to", half: true, label: "Время: по", type: "time", placeholder: "12:26", required: true, when: hasVideo },
      { name: "items", label: "Пункты запроса (какую информацию запрашиваете)", type: "list", placeholder: "Например: записи камер наблюдения у здания LSPD за 13.10.2026", required: true, when: isCustom },
      { name: "recipient", section: "Кому направить", label: "Кому направлен запрос", type: "select", options: RECIPIENTS, default: "Шефу LSPD", required: true, when: needsRecipient, newRow: true },
      { name: "officer_faction", label: "Фракция сотрудника", type: "select", default: "LSPD", required: true,
        options: FACTIONS.map((f) => ({ value: f, label: f })), when: (v) => !needsRecipient(v) || v.recipient === "officer" },
      { name: "deputies", label: "Заместители тоже?", type: "checkbox", default: true, when: (v) => needsRecipient(v) && v.recipient !== "officer" },
    ],
    css: `
.doc-lawyer_request { font-family: "DocSerif", serif; color: #111; }
.doc-lawyer_request .sheet { position: relative; height: 280.4mm; }
.doc-lawyer_request .seal { position: absolute; left: 15.8mm; top: 5.6mm; width: 11.8mm; }
.doc-lawyer_request .rule2 { position: absolute; left: 15.8mm; right: 15.8mm; top: 20.6mm; border-top: 0.45mm solid #111; border-bottom: 0.2mm solid #111; height: 1.1mm; }
.doc-lawyer_request .head { position: absolute; left: 0; right: 0; top: 23.6mm; text-align: center; line-height: 7.1mm; }
.doc-lawyer_request .head .h1 { font-weight: bold; font-size: 15.6pt; }
.doc-lawyer_request .head .h2 { font-size: 15.6pt; }
.doc-lawyer_request .reg { position: absolute; left: 15.8mm; top: 41.5mm; font-size: 9.9pt; line-height: 4.9mm; }
.doc-lawyer_request .rule1 { position: absolute; left: 15.8mm; right: 15.8mm; top: 58mm; border-top: 0.4mm solid #111; }
/* текст, подпись и низ идут потоком: подпись всегда ниже текста, при коротком тексте стоит на прежнем месте (220.5mm) */
.doc-lawyer_request .flow { position: absolute; left: 15.8mm; right: 15.8mm; top: 60.6mm; bottom: 12.2mm; display: flex; flex-direction: column; }
.doc-lawyer_request .body { display: flex; box-sizing: border-box; min-height: 159.9mm; padding-bottom: 2mm; flex: 0 0 auto; }
/* длинный запрос: секции плотнее, чтобы всё влезло на страницу */
.doc-lawyer_request .compact .sec { margin-top: 3.6mm; }
.doc-lawyer_request .side { width: 23.6mm; flex: 0 0 23.6mm; font-weight: bold; font-size: 11.3pt; line-height: 8mm; }
.doc-lawyer_request .txt { flex: 1; }
.doc-lawyer_request .ttl { font-weight: bold; font-size: 11.3pt; line-height: 6.3mm; }
.doc-lawyer_request .lead { font-weight: bold; font-size: 9.9pt; line-height: 5.15mm; margin: 0.8mm 0 0; }
.doc-lawyer_request .sec { font-size: 9.9pt; line-height: 5.18mm; margin: 6.3mm 0 0; }
.doc-lawyer_request .sign { position: relative; height: 26mm; flex: 0 0 auto; }
.doc-lawyer_request .sign .pos { position: absolute; left: 0; top: 10.2mm; width: 50mm; font-size: 11pt; line-height: 5.6mm; }
.doc-lawyer_request .sign .art { position: absolute; left: 50%; transform: translateX(-50%); width: 60mm; top: 0; height: 26mm; display: flex; align-items: center; justify-content: center; }
.doc-lawyer_request .sign .art img { max-width: 60mm; max-height: 22mm; }
.doc-lawyer_request .sign .art .script { font-family: "Signature", cursive; font-size: 30pt; white-space: nowrap; color: #111; }
.doc-lawyer_request .sign .who { position: absolute; right: 0; top: 10.2mm; font-size: 11pt; line-height: 5.6mm; }
.doc-lawyer_request .foot { margin-top: auto; text-align: center; font-size: 10.3pt; line-height: 5.9mm; }
`,
    forumUrl: "https://forum.gta5rp.com/threads/advokat-skiye-zaprosy-advokatov-shtata-san-andreas.3427099/page-1000",
    // подтверждения уведомлений: сохраняются на странице готового запроса и подставляются в жалобу
    proofs: (v) => [
      { key: "_notice", name: "Ссылка на уведомление в ЧП", placeholder: "https://discord.com/channels/…",
        note: "Ваше сообщение в канале gov-уведомления на сервере ЧП в Discord: правая кнопка мыши, «Копировать ссылку на сообщение»" },
      toOfficer(v) && { key: "_mail", name: "Скриншот почтового уведомления", shot: true,
        note: "Письмо, которое вы отправили сотруднику по игровой почте" },
    ].filter(Boolean),
    // уведомление сотруднику через игровую почту, если часть запроса направлена ему лично
    texts(v, lawyer) {
      if (!toOfficer(v)) return [];
      const name = v.officer_type === "name" ? clean(v.officer) : v.officer_type ? officerDesc(v) : String(v.officer || "").replace(/^\[|\]$/g, "").trim();
      const what = hasVideo(v)
        ? `предоставить полную видеофиксацию процессуальных действий, а также доказательства и основания привлечения к ответственности в отношении ${v.client_name} за период ${HBA.dateShort(v.act_date)} с ${v.time_from} по ${v.time_to}`
        : `предоставить информацию, указанную в адвокатском запросе, по делу ${v.client_name}`;
      return [{ title: "Уведомление сотруднику (игровая почта)", text:
        `Здравствуйте, ${name}!\nУведомляю Вас о том, что Вам необходимо в срок до ${dueText(v)} ${what} на личную электронную почту ${HBA.discordEmail(lawyer.discord) || "—"}, согласно адвокатскому запросу ${v.number}. ` +
        `В случае не предоставления информации в срок Вы можете понести уголовное наказание, согласно Законодательству.//\n${lawyer.position || "Адвокат"} - ${lawyer.full_name}` }];
    },
    render(v, lawyer, { e, images }) {
      const date = e(dateUs(v.date));
      const position = e(lawyer.position || "Адвокат");
      const sideTitle = e(lawyer.position_en || "Lawyer");
      const client = e(v.client_name), officer = e(officerDesc(v));
      const officerTo = v.officer_type ? `сотруднику ${officer}` : officer; // кому: «направлен сотруднику LSPD с нашивкой …»
      const email = e(HBA.discordEmail(lawyer.discord));
      const items = [];
      let videoRef = "", personalRef = "";
      if (hasVideo(v)) {
        const d = e(HBA.dateShort(v.act_date));
        items.push(`Полную видеофиксацию всех процессуальных действий с записывающего устройства сотрудника ${officer} за ${d} с ${e(v.time_from)} по ${e(v.time_to)} в отношении гражданина ${client} в полном объёме и в исходном виде, а также все доказательства (видео-, фото- и иные материалы), подтверждающие факт совершения правонарушения или преступления и послужившие основанием для задержания гражданина ${client}, привлечения его к административной и (или) уголовной ответственности и применения к нему мер принуждения.`);
        items.push(`В случае, если процессуальные действия, а также фиксация правонарушения или преступления проводились вне промежутка времени, указанного в текущем документе, предоставить полную видеофиксацию всех процессуальных действий в отношении гражданина ${client} за ${d}, а также все доказательства и основания привлечения его к административной и (или) уголовной ответственности.`);
        videoRef = "п. 1, п. 2";
      }
      if (hasPersonal(v)) {
        items.push(hasVideo(v)
          ? "Личные данные сотрудника: ФИО, занимаемая должность, данные из государственной базы данных database.gov, данные из планшета (при наличии такового)."
          : `Личные данные сотрудника ${officer}: ФИО, занимаемая должность, данные из государственной базы данных database.gov, данные из планшета (при наличии такового).`);
        personalRef = `п. ${items.length}`;
      }
      if (isCustom(v)) (v.items || []).forEach((x) => items.push(e(x)));
      // адресат: руководитель (и его заместители) или сам сотрудник
      const target = v.recipient === "officer" ? officerTo : `${e(v.recipient)}${v.deputies ? " и его заместителям" : ""}`;
      const to = [];
      if (isCustom(v)) to.push(`Адвокатский запрос о предоставлении информации (${items.map((_, i) => `п. ${i + 1}`).join(", ")}) направлен ${target}.`);
      if (personalRef) to.push(`Адвокатский запрос о предоставлении личных данных (${personalRef}) направлен ${target}.`);
      if (videoRef) to.push(`Адвокатский запрос о предоставлении видеофиксации и доказательств (${videoRef}) направлен ${officerTo}.`);
      return `<div class="sheet">
  <img class="seal" src="${images.seal}" alt="">
  <div class="rule2"></div>
  <div class="head"><div class="h1">STATE OF SAN ANDREAS</div><div class="h2">BAR ASSOCIATION</div></div>
  <div class="reg"><b>San Andreas Register</b><br>No. ${e(v.number)}<br>${date}</div>
  <div class="rule1"></div>
  <div class="flow${items.join("").length > 700 ? " compact" : ""}">
  <div class="body">
    <div class="side">Title —<br>${sideTitle}</div>
    <div class="txt">
      <div class="ttl">Адвокатский запрос от ${date}.<br>О предоставлении запрашиваемой информации</div>
      <p class="lead">Я, действующий ${position} штата Сан-Андреас ${e(lawyer.full_name)}, руководствуясь действующей Конституцией Штата Сан-Андреас, а также другими нормативно-правовыми актами Штата Сан-Андреас, заявляю:</p>
      <p class="sec"><b>Section 1.</b> <i>Резолюция.</i>&nbsp; На основании заключенного договора ${e(v.contract)} об оказании юридической помощи гражданину ${client} Настоящим адвокатским запросом требую предоставить ${e(lawyer.full_name)} на электронную почту ${email} информацию указанную далее:${items.map((x, i) => `<br>${i + 1}. ${x}`).join("")}</p>
      <p class="sec"><b>Section 2.</b> <i>Срок исполнения, причины отказа.</i>&nbsp; Согласно ст. 3.1 закона "Об адвокатуре и адвокатской деятельности в штате Сан-Андреас" срок ответа на текущий запрос составляет 1 день, в срок до ${e(dueText(v))}. Отказ в предоставлении сведений предусматривается только в случаях предусмотренных законом;</p>
      <p class="sec"><b>Section 3.</b> <i>Ответственность.</i>&nbsp; ${to.join(" ")}</p>
      <p class="sec"><b>Section 4.</b> <i>Вступление в силу.</i>&nbsp; Настоящий запрос вступает в законную силу с момента его публикации.</p>
    </div>
  </div>
  <div class="sign">
    <div class="pos">${position}</div>
    <div class="art">${lawyer.signature ? `<img src="${e(lawyer.signature)}" alt="">` : `<span class="script">${e(lawyer.full_name)}</span>`}</div>
    <div class="who">${e(nameCaps(lawyer.full_name))}</div>
  </div>
  <div class="foot">SAN ANDREAS CAPITOL<br><i>${date}</i></div>
  </div>
</div>`;
    },
  });
})();
