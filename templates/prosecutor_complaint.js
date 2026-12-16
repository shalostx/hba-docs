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

  HBA.registerTemplate({
    id: "prosecutor_complaint",
    output: "text",
    name: "Жалоба в прокуратуру",
    description: "Обращение в прокуратуру: готовый текст для форума.",
    defaultMinGroup: "lawyer",
    title: (d) => `Жалоба в прокуратуру — ${d.client_name}${d.person_name ? ` на ${d.person_name}` : ""}`,
    forumUrl: "https://forum.gta5rp.com/forums/zhaloby-v-prokuraturu.2265/",
    // заголовок поста на форуме (отдельно от текста)
    texts: (v, lawyer) => [{ title: "Заголовок поста", forum: true,
      text: `ОБРАЩЕНИЕ В ОФИС ГЕНЕРАЛЬНОГО ПРОКУРОРА №${String(v.complaint_number || "").trim()} ОТ АДВОКАТА ${String(lawyer.full_name || "").trim()} В ИНТЕРЕСАХ ГР-А ${String(v.client_name || "").trim()}` }],
    fields: [
      { name: "complaint_number", label: "Номер жалобы (для заголовка поста)", type: "text", placeholder: "Например: 15", required: true },
      { name: "contract", label: "Юр. договор (номер)", type: "text", placeholder: "LS-1407", required: true,
        lookup: { template: "legal_contract", key: "number", fill: {
          client_name: (d) => d.data.client_name, client_passport: (d) => d.data.client_passport, contract_url: (d) => d.data._forum || "" } } },
      { name: "contract_url", label: "7. Ссылка на пост договора на форуме", type: "url", required: true },
      { name: "client_name", label: "2. Доверитель: имя и фамилия", type: "text", placeholder: "Bin Schmidtev", required: true },
      { name: "client_passport", label: "2. Доверитель: номер паспорта", type: "text", placeholder: "528883", required: true },
      { name: "person_name", label: "3. Обвиняемый: имя и фамилия (если есть)", type: "text", placeholder: "John Doe" },
      { name: "person_org", label: "3. Обвиняемый: организация", type: "text", placeholder: "LSPD" },
      { name: "person_badge", label: "3. Обвиняемый: идентификационный знак", type: "text", placeholder: "GD56334" },
      { name: "description", label: "4. Подробное описание ситуации и обстоятельств", type: "textarea", rows: 7, required: true },
      { name: "event_date", label: "5. Дата события (если есть)", type: "date", default: "today" },
      { name: "time_from", label: "5. Время: с", type: "time", placeholder: "12:21" },
      { name: "time_to", label: "5. Время: по", type: "time", placeholder: "12:26" },
      { name: "evidence", label: "6. Доказательства нарушения", type: "list", addLabel: "Добавить доказательство", required: true,
        columns: [{ key: "title", label: "Заголовок", placeholder: "Заголовок, например: Видеозапись задержания" },
          { key: "url", label: "Ссылка", type: "url", placeholder: "https://youtu.be/...", wide: true }] },
    ],
    render(v, lawyer) {
      const when = v.event_date
        ? [HBA.dateShort(v.event_date), v.time_from && v.time_to ? `с ${v.time_from} по ${v.time_to}` : v.time_from ? `около ${v.time_from}` : ""].filter(Boolean).join(", ")
        : "—";
      const evidence = (v.evidence || []).map((x) => (x.url ? link(x.url, x.title || x.url) : x.title)).join("\n");
      const email = HBA.discordEmail(lawyer.discord);
      return [
        `1. Сведения об адвокате: имя, фамилия, номер паспорта: ${list(lawyer.full_name, lawyer.passport)}`,
        `2. Сведения о доверителе: имя, фамилия, номер паспорта: ${list(v.client_name, v.client_passport)}`,
        `3. Сведения о лице, в отношении которого подается обращение, при наличии: имя, фамилия, организация, идентификационный знак: ${list(v.person_name, v.person_org, v.person_badge) || "—"}`,
        `4. Подробное описание ситуации и обстоятельств, послуживших основанием для обращения: ${String(v.description || "").trim()}`,
        `5. Дата и примерное время события, если обращение связано с конкретным событием: ${when}`,
        `6. Доказательства нарушения:\n${evidence}`,
        `7. Документ, подтверждающий полномочия адвоката на представление интересов доверителя: ${link(v.contract_url, `Договор №${v.contract}`)}`,
        `8. Адрес электронной почты адвоката, копия паспорта адвоката: ${list(email, lawyer.passport_link ? link(lawyer.passport_link, "копия паспорта") : "")}`,
        `9. Подпись адвоката и ее расшифровка: ${initials(lawyer.full_name)}`,
      ].join("\n");
    },
  });
})();
