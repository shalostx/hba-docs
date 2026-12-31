// Текст для форума: заявление о юридической реабилитации в суд штата. Результат: готовый BB-код.
// Доступен всем, начиная с группы lawyer.
(() => {
  const str = (x) => String(x || "").trim();
  const link = (url, text) => `[URL='${str(url).replace(/'/g, "%27")}']${text}[/URL]`;
  // подпись: Aris Lovelace -> A.L
  const initials = (name) => str(name).split(/\s+/).filter(Boolean).map((p) => p[0].toUpperCase()).join(".");
  // «Подпись. Текст.»: точка в конце одна, даже если её уже ввели
  const line = (label, value) => `${label} ${str(value).replace(/\.+$/, "") || "—"}.`;
  const plural = (n, one, few, many) => {
    const a = n % 10, b = n % 100;
    return `${n} ${a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many}`;
  };
  const number = (v) => str(v.number).replace(/^№\s*/, "");
  const byRep = (v) => !!v.with_rep;
  const isAct = (o) => o.basis === "act";

  // сколько дней прошло от окончания наказания до даты подачи; null, если дат нет
  const daysPassed = (from, to) => (from && to ? Math.round((Date.parse(from) - Date.parse(to)) / -864e5) : null);
  const passedText = (n) => (n === null || n < 0 ? "—" : n === 0 ? "менее одного дня" : plural(n, "день", "дня", "дней"));

  const links = (rows) => (rows || []).filter((x) => x.url || x.title).map((x) => (x.url ? link(x.url, x.title || "ссылка") : x.title)).join(", ");
  const linkColumns = (example) => [{ key: "title", label: "Название", placeholder: `Название, например: ${example}` },
    { key: "url", label: "Ссылка", type: "url", shot: true, placeholder: "https://imgur.com/...", wide: true }];

  const conviction = (v) => (c) => [
    line("Статьи Уголовного кодекса", c.articles),
    line("Дата назначения наказания", HBA.dateShort(c.date)),
    line("Основание назначения наказания", isAct(c) ? (c.act_url ? link(c.act_url, c.act_name || "судебный акт") : c.act_name) : c.arrest),
    line("Назначенное наказание", c.penalty),
    line("Дата окончания отбывания наказания", HBA.dateShort(c.end_date)),
    line("Время, прошедшее после окончания отбывания наказания", passedText(daysPassed(c.end_date, v.date))),
  ].join("\n");

  HBA.registerTemplate({
    id: "rehabilitation",
    output: "text",
    forumPost: true, // превью в виде поста на форуме (js/forumpost.js)
    name: "Заявление о юридической реабилитации",
    description: "Заявление в суд о снятии судимостей: готовый текст для форума.",
    defaultMinGroup: "lawyer",
    title: (d) => `Заявление о реабилитации №${number(d)} — ${d.client_name}`,
    forumUrl: "https://forum.gta5rp.com/forums/yuridicheskiye-reabilitatsii.2276/",
    // название темы на форуме (отдельно от текста)
    texts: (v) => [{ title: "Название темы", forum: true, text: `Юридическая реабилитация. ${str(v.client_name)}, Номер Заявления №${number(v)}` }],
    fields: [
      { name: "number", section: "Заявление", label: "Номер заявления (для названия темы)", type: "text", placeholder: "Например: 15", required: true },
      { name: "date", label: "Дата подачи (от неё считается прошедшее время)", type: "date", required: true, default: "today" },
      { name: "with_rep", label: "Заявление подаёт представитель (ваши данные из личного кабинета)", type: "checkbox", default: true },
      { name: "contract", section: "Полномочия представителя", label: "Юр. договор (номер)", type: "text", placeholder: "LS-1407", required: true, when: byRep, newRow: true,
        lookup: { template: "legal_contract", key: "number", fill: {
          client_name: (d) => d.data.client_name, client_passport: (d) => d.data.client_passport, client_phone: (d) => d.data.client_phone,
          client_email: (d) => HBA.discordEmail(d.data.client_discord), passport_url: (d) => d.data.client_passport_link || "", contract_url: (d) => d.data._forum || "" } } },
      { name: "contract_url", label: "Документ о полномочиях: ссылка на пост договора", type: "url", required: true, when: byRep },
      { name: "client_name", section: "Заявитель", label: "Заявитель: имя и фамилия", type: "text", placeholder: "Bin Schmidtev", required: true, newRow: true },
      { name: "client_passport", label: "Заявитель: номер паспорта", type: "text", placeholder: "528883", required: true },
      { name: "client_phone", label: "Заявитель: номер телефона", type: "text", placeholder: "352-62-85", required: true },
      { name: "client_email", label: "Заявитель: электронная почта", type: "text", placeholder: "buxanich@sa.com", required: true },
      { name: "convictions", section: "Судимости", label: "Судимости", type: "list", cards: true, addLabel: "Добавить судимость", required: true,
        hint: "Статьи, по которым наказание назначено в рамках одного ареста или судебного акта, укажите вместе в одной судимости",
        columns: [
          { key: "articles", label: "Статьи Уголовного кодекса", placeholder: "ч. 1 ст. 12.8, ч. 2 ст. 16.10", required: true },
          { key: "penalty", label: "Назначенное наказание: вид и размер", placeholder: "лишение свободы на 5 лет", required: true },
          { key: "date", label: "Дата назначения наказания", type: "date", required: true },
          { key: "end_date", label: "Дата окончания отбывания наказания", type: "date", required: true },
          { key: "basis", label: "Основание назначения наказания", type: "select", options: [{ value: "arrest", label: "Арест" }, { value: "act", label: "Судебный акт" }] },
          { key: "arrest", label: "Сведения об аресте", placeholder: "арест сотрудниками LSPD 10.11.2026", required: true, when: (o) => !isAct(o) },
          { key: "act_name", label: "Наименование судебного акта", placeholder: "Приговор по делу №15", required: true, when: isAct },
          { key: "act_url", label: "Ссылка на судебный акт", type: "url", placeholder: "https://forum.gta5rp.com/...", required: true, when: isAct },
        ] },
      { name: "grounds", section: "Основания", label: "Основания обращения", type: "textarea", rows: 8, required: true,
        placeholder: "Цель юридической реабилитации, поведение после отбывания наказания, дальнейшие планы и обстоятельства, подтверждающие намерение соблюдать закон" },
      { name: "early", label: "Испытательный срок ещё не истёк", type: "checkbox" },
      { name: "early_reason", label: "Причины обращения до истечения испытательного срока", type: "textarea", rows: 5, required: true, when: (v) => v.early,
        placeholder: "Почему заявитель обращается раньше срока и как намерен социализироваться" },
      { name: "passport_url", section: "Приложения", label: "Приложение: копия паспорта заявителя", type: "url", shot: true, placeholder: "https://imgur.com/...", required: true, wide: true },
      { name: "docs_conviction", label: "Приложение: документы о судимостях и наказании (если есть)", type: "list", addLabel: "Добавить документ", columns: linkColumns("Приговор суда") },
      { name: "docs_served", label: "Приложение: подтверждение окончания наказания (если есть)", type: "list", addLabel: "Добавить документ", columns: linkColumns("Справка об освобождении") },
      { name: "fee_url", label: "Приложение: документ об уплате пошлины (если уже уплачена)", type: "url", shot: true, placeholder: "https://imgur.com/...", wide: true },
      { name: "docs_other", label: "Приложение: иные материалы (если есть)", type: "list", addLabel: "Добавить материал", columns: linkColumns("Характеристика") },
    ],
    notice(v) {
      const n = v.convictions.findIndex((c) => daysPassed(c.end_date, v.date) < 0);
      if (n >= 0) return `Судимость ${n + 1}: наказание заканчивается позже даты подачи. Проверьте даты.`;
      const m = v.convictions.findIndex((c) => c.date && c.end_date && c.end_date < c.date);
      return m >= 0 ? `Судимость ${m + 1}: дата окончания наказания раньше даты назначения. Проверьте даты.` : "";
    },
    render(v, lawyer) {
      const rep = byRep(v), list = v.convictions || [];
      const attachments = [
        ["Копия паспорта", v.passport_url && link(v.passport_url, "ссылка")],
        ["Имеющиеся документы и материалы о судимостях и назначенном наказании", links(v.docs_conviction)],
        ["Документы и материалы, подтверждающие окончание отбывания наказания", links(v.docs_served)],
        ["Документ об уплате пошлины", v.fee_url && link(v.fee_url, "ссылка")],
        ["Иные материалы в подтверждение заявления", links(v.docs_other)],
      ].filter(([, x]) => x).map(([label, x], i) => `${i + 1}. ${label} ${x}.`);
      return [
        `[RIGHT]В суд штата Сан-Андреас\nЗаявитель ${v.client_name || "—"}${rep ? `\nПредставитель ${lawyer.full_name || "—"}` : ""}[/RIGHT]`,
        "[CENTER][B]ЗАЯВЛЕНИЕ\nО ЮРИДИЧЕСКОЙ РЕАБИЛИТАЦИИ[/B][/CENTER]",
        "[B]ЛИЧНЫЕ ДАННЫЕ[/B]",
        ["Заявитель", line("Имя и фамилия", v.client_name), line("Номер паспорта", v.client_passport),
          line("Номер телефона", v.client_phone), line("Электронная почта", v.client_email)].join("\n"),
        rep && ["Представитель", line("Имя и фамилия", lawyer.full_name),
          line("Документ о полномочиях и сведения о праве представительства", v.contract_url ? link(v.contract_url, `Договор №${v.contract}`) : ""),
          line("Номер телефона и электронная почта", [lawyer.phone, HBA.discordEmail(lawyer.discord)].filter(Boolean).join(", "))].join("\n"),
        "[B]СВЕДЕНИЯ О СУДИМОСТЯХ[/B]",
        ...(list.length > 1 ? list.map((c, i) => `Судимость ${i + 1}\n${conviction(v)(c)}`) : [conviction(v)(list[0] || {})]),
        "[B]ОСНОВАНИЯ ОБРАЩЕНИЯ[/B]",
        str(v.grounds) || "—",
        v.early && str(v.early_reason),
        "[B]ПРИЛОЖЕНИЯ[/B]",
        attachments.join("\n") || "—",
        "[B]ТРЕБОВАНИЯ К СУДУ[/B]",
        "На основании статьи 40 Процессуального кодекса штата Сан-Андреас прошу суд",
        "1. Провести в отношении меня юридическую реабилитацию по указанным в заявлении судимостям.\n" +
          "2. Восстановить меня в правах и снять связанные с указанными судимостями ограничения на осуществление деятельности в органах государственной власти и участие в избирательных процессах.",
        `[RIGHT]Подпись ${initials(rep ? lawyer.full_name : v.client_name)}[/RIGHT]`,
      ].filter(Boolean).join("\n\n");
    },
  });
})();
