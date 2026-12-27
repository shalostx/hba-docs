// Сроки: ответ на адвокатский запрос (+1 день), окончание договора и уведомления для колокольчика.
// Здесь только расчёты по списку документов (Store.listDocs), интерфейс в js/app.js.
window.Deadlines = (() => {
  const HOUR = 3600e3, DAY = 24 * HOUR;
  const SOON_REQUEST = 3 * HOUR;  // за сколько до срока ответа напоминать
  const SOON_CONTRACT = 3;        // за сколько дней до окончания договора напоминать
  const KEEP = 7 * DAY;           // сколько после срока уведомление остаётся в колокольчике
  const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "");
  const norm = (s) => String(s || "").trim().replace(/\s+/g, " ").toLowerCase();
  const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };

  // срок ответа на запрос: следующий день в то же время (как в тексте документа)
  const requestDue = (d) => {
    if (!isDate(d.date)) return null;
    const x = new Date(`${d.date}T${/^\d{2}:\d{2}$/.test(d.time) ? d.time : "00:00"}:00`);
    x.setDate(x.getDate() + 1);
    return x;
  };
  // договор действует весь последний день; дней до конца: 0 = сегодня последний день, -1 = закончился вчера
  const daysLeft = (to, now) => {
    if (!isDate(to)) return null;
    const n = new Date(now);
    return Math.round((new Date(`${to}T00:00:00`) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / DAY);
  };

  // «1 д 3 ч», «5 ч 12 мин», «12 мин»
  const left = (ms) => {
    const m = Math.max(0, Math.floor(Math.abs(ms) / 60e3)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24;
    return d ? `${d} д${h ? ` ${h} ч` : ""}` : h ? `${h} ч${m % 60 ? ` ${m % 60} мин` : ""}` : m ? `${m} мин` : "меньше минуты";
  };
  // «23:59:59» для таймера на странице запроса (часов может быть больше 24)
  const clock = (ms) => {
    const s = Math.floor(Math.abs(ms) / 1000), p = (n) => String(n).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  };

  // жалоба по этому запросу: создана кнопкой (data._request) или в ней указан тот же номер запроса
  const complaintFor = (req, docs) => {
    const all = docs.filter((d) => d.template === "prosecutor_complaint" && (d.request
      ? +d.request === +req.id : d.preset === "request_ignored" && !!norm(req.num) && norm(d.request_number) === norm(req.num)));
    return all.find((d) => !d.draft) || all[0] || null;
  };
  // answered | complaint | over | wait; null, если это не готовый запрос
  const requestState = (d, docs, now) => {
    if (d.template !== "lawyer_request" || d.draft) return null;
    if (d.answer) return "answered";
    const c = complaintFor(d, docs);
    if (c && !c.draft) return "complaint";
    const due = requestDue(d);
    return due ? (due <= now ? "over" : "wait") : null;
  };
  // с клиентом уже есть договор с более поздним сроком: о старом не напоминаем
  const renewed = (d, docs) => docs.some((x) => x.template === "legal_contract" && !x.draft && x.id !== d.id
    && norm(x.client) && norm(x.client) === norm(d.client) && isDate(x.period_to) && x.period_to > d.period_to);
  // { days, text }, если договор скоро закончится или закончился не больше недели назад
  const contractEnding = (d, docs, now) => {
    if (d.template !== "legal_contract" || d.draft) return null;
    const n = daysLeft(d.period_to, now);
    if (n === null || n > SOON_CONTRACT || n * DAY < -KEEP || renewed(d, docs)) return null;
    return { days: n, text: n > 0 ? `Заканчивается через ${n} ${plural(n, "день", "дня", "дней")}` : n === 0 ? "Заканчивается сегодня" : "Срок закончился" };
  };

  // уведомления по документам, новые сверху. key меняется вместе со сроком, поэтому после правки дат напоминание придёт заново
  const notifications = (docs, now) => {
    const out = [];
    docs.forEach((d) => {
      const st = requestState(d, docs, now);
      if (st === "over" || st === "wait") {
        const due = requestDue(d), ms = due - now, name = `Запрос ${d.num || ""}`.trim(), who = d.client ? ` Клиент: ${d.client}.` : "";
        if (ms <= 0 && -ms <= KEEP) out.push({ key: `req-over:${d.id}:${+due}`, level: "bad", at: +due, href: `#/doc/${d.id}`, complain: d.id,
          title: `${name}: срок ответа истёк`, text: `Ответ не отмечен.${who}` });
        else if (ms > 0 && ms <= SOON_REQUEST) out.push({ key: `req-soon:${d.id}:${+due}`, level: "warn", at: +due - SOON_REQUEST, href: `#/doc/${d.id}`,
          title: `${name}: скоро истекает срок ответа`, text: `Осталось ${left(ms)}.${who}` });
      }
      const c = contractEnding(d, docs, now);
      if (c) {
        const end = new Date(`${d.period_to}T00:00:00`), at = new Date(end);
        at.setDate(at.getDate() + (c.days < 0 ? 1 : c.days === 0 ? 0 : -SOON_CONTRACT));
        out.push({ key: `con-${c.days < 0 ? "end" : c.days === 0 ? "last" : "soon"}:${d.id}:${d.period_to}`, level: c.days < 0 ? "bad" : "warn", at: +at, href: `#/doc/${d.id}`,
          title: `Договор №${d.num || "—"}: ${c.text.toLowerCase()}`, text: `${d.client ? `Клиент: ${d.client}. ` : ""}Действует по ${HBA.dateShort(d.period_to)}.` });
      }
    });
    return out.sort((a, b) => b.at - a.at);
  };

  return { requestDue, requestState, complaintFor, contractEnding, notifications, left, clock };
})();
