// Шаблон: постановление о кадровых изменениях (Коллегия адвокатов). Одна страница.
// Доступ по умолчанию с группы deputy (Deputy Head of the Bar Association) (задаётся в supabase/schema.sql и в разделе «Доступ к шаблонам»).
(() => {
  const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  const dateUs = (v) => { const d = v ? new Date(v + "T00:00:00") : null; return d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : ""; };
  // Pavel Clayton -> Pavel CLAYTON
  const people = (d) => (Array.isArray(d.people) && d.people.length ? d.people : d.person_name
    ? [{ action: d.action || "appoint", name: d.person_name, passport: d.person_passport, position: d.person_position, dismiss: !!d.dismiss }] : []);
  const sentence = (x, e) => x.action === "release"
    ? `Освободить ${e(x.name)} (н. п. ${e(x.passport)}) от должности ${e(x.position)}${x.dismiss ? " с последующим увольнением" : ""}`
    : `Назначить ${e(x.name)} (н. п. ${e(x.passport)}) на должность ${e(x.position)}`;
  const nameCaps = (s) => { const [first, ...rest] = String(s || "").trim().split(/\s+/); return [first, ...rest.map((x) => x.toUpperCase())].join(" "); };

  HBA.registerTemplate({
    id: "staff_order",
    name: "Постановление о кадровых изменениях",
    description: "Назначение на должность в Коллегии адвокатов.",
    defaultMinGroup: "deputy",
    // старые документы (один человек в полях person_*) приводятся к списку people
    upgrade: (d) => (Array.isArray(d.people) && d.people.length ? d : { ...d, people: d.person_name ? [{ action: d.action || "appoint",
      name: d.person_name, passport: d.person_passport, position: d.person_position, dismiss: !!d.dismiss }] : [] }),
    fileName: (d) => `${String(d.number || "").replace(/[^\p{L}\p{N}_-]/gu, "") || "doc"}_${HBA.compact(people(d)[0]?.name)}${people(d).length > 1 ? `_i_esche_${people(d).length - 1}` : ""}`,
    title: (d) => `Постановление ${d.number} — ${people(d).map((x) => x.name).filter(Boolean).join(", ")}`,
    page: { width: "210mm", height: "247mm", padding: "0", pngWidth: 2148 },
    fields: [
      { name: "number", section: "Постановление", label: "Номер (после No.)", type: "text", placeholder: "KA-XXXX", required: true },
      { name: "date", label: "Дата", type: "date", required: true, default: "today" },
      { name: "people", section: "Сотрудники", label: "Кого назначить или освободить", type: "list", addLabel: "Добавить сотрудника", required: true,
        columns: [
          { key: "action", type: "select", options: [{ value: "appoint", label: "Назначить" }, { value: "release", label: "Освободить" }] },
          { key: "name", label: "Ник сотрудника", placeholder: "Ник, например Aris Lovelace", required: true },
          { key: "passport", label: "Паспорт", placeholder: "Паспорт", required: true },
          { key: "position", label: "Должность", placeholder: "Должность", wide: true, required: true },
          { key: "dismiss", type: "checkbox", label: "Уволить?", when: (row) => row.action === "release" },
        ] },
    ],
    css: `
.doc-staff_order { font-family: "DocSerif", serif; color: #111; }
.doc-staff_order .sheet { position: relative; height: 247mm; }
.doc-staff_order .seal { position: absolute; left: 15.6mm; top: 5.2mm; width: 10.8mm; }
.doc-staff_order .rule2 { position: absolute; left: 15.6mm; right: 15.6mm; top: 18.8mm; border-top: 0.45mm solid #111; border-bottom: 0.2mm solid #111; height: 1.1mm; }
.doc-staff_order .head { position: absolute; left: 0; right: 0; top: 24.3mm; text-align: center; line-height: 1.3; }
.doc-staff_order .head .h1 { font-weight: bold; font-size: 16.5pt; }
.doc-staff_order .head .h2 { font-size: 16.5pt; }
.doc-staff_order .reg { position: absolute; left: 15.6mm; top: 42.2mm; font-size: 9.9pt; line-height: 5.1mm; }
.doc-staff_order .reg b { font-weight: bold; }
.doc-staff_order .rule1 { position: absolute; left: 15.6mm; right: 15.6mm; top: 59.1mm; border-top: 0.4mm solid #111; }
.doc-staff_order .body { position: absolute; left: 15.6mm; right: 15.6mm; top: 61.7mm; display: flex; gap: 1.4mm; }
.doc-staff_order .side { width: 21.5mm; flex: 0 0 21.5mm; font-weight: bold; font-size: 11.3pt; line-height: 5.8mm; }
.doc-staff_order .txt { flex: 1; }
.doc-staff_order .ttl { font-weight: bold; font-size: 11.3pt; line-height: 5.8mm; }
.doc-staff_order .lead { font-weight: bold; font-size: 9.9pt; line-height: 5.1mm; text-align: justify; margin: 0.6mm 0 0; }
.doc-staff_order .sec { font-size: 9.9pt; line-height: 5.1mm; text-align: justify; margin: 1.8mm 0 0; }
.doc-staff_order .sec b { letter-spacing: 0.04em; }
.doc-staff_order .sign { position: absolute; left: 15.6mm; right: 15.6mm; top: 185.7mm; height: 25mm; }
.doc-staff_order .sign .pos { position: absolute; left: 0; top: 8.6mm; width: 30mm; font-size: 11pt; line-height: 5.4mm; }
.doc-staff_order .sign .art { position: absolute; left: 50mm; width: 60mm; top: 0; height: 25mm; display: flex; align-items: center; justify-content: center; }
.doc-staff_order .sign .art img { max-width: 60mm; max-height: 25mm; }
.doc-staff_order .sign .art .script { font-family: "Signature", cursive; font-size: 30pt; white-space: nowrap; color: #111; }
.doc-staff_order .sign .who { position: absolute; right: 0; top: 11mm; font-size: 11pt; }
.doc-staff_order .foot { position: absolute; left: 0; right: 0; top: 226mm; text-align: center; font-size: 10pt; line-height: 5mm; }
.doc-staff_order .foot i { font-style: italic; }
`,
    render(v, lawyer, { e, images }) {
      const date = e(dateUs(v.date));
      const list = people(v);
      const position = e(lawyer.position || "Глава Коллегии Адвокатов");
      const sideTitle = e(lawyer.position_en || "Head of the Bar Association");
      return `<div class="sheet">
  <img class="seal" src="${images.seal}" alt="">
  <div class="rule2"></div>
  <div class="head"><div class="h1">STATE OF SAN ANDREAS</div><div class="h2">BAR ASSOCIATION</div></div>
  <div class="reg"><b>San Andreas Register</b><br>No. ${e(v.number)}<br>${date}</div>
  <div class="rule1"></div>
  <div class="body">
    <div class="side">Title 1 — ${sideTitle}</div>
    <div class="txt">
      <div class="ttl">Постановление от ${date}.<br>О кадровых изменениях</div>
      <p class="lead">Я, действующий ${position} Штата Сан-Андреас ${e(lawyer.full_name)}, руководствуясь действующей Конституцией Штата Сан-Андреас, а также другими нормативно-правовыми актами Штата Сан-Андреас, заявляю:</p>
      <p class="sec"><b>Section 1.</b> <i>Резолюция.</i> ${list.length === 1 ? `${sentence(list[0], e)}.`
        : list.map((x, i) => `<br>${i + 1}. ${sentence(x, e)}${i === list.length - 1 ? "." : ";"}`).join("")}</p>
      <p class="sec"><b>Section 2.</b> <i>Вступление в силу.</i> Настоящее постановление вступает в законную силу с момента его публикации.</p>
      <p class="sec"><b>Section 3.</b> <i>Ответственность.</i> Контроль за исполнением настоящего постановления оставляю за собой.</p>
    </div>
  </div>
  <div class="sign">
    <div class="pos">${position}</div>
    <div class="art">${lawyer.signature ? `<img src="${e(lawyer.signature)}" alt="">` : `<span class="script">${e(lawyer.full_name)}</span>`}</div>
    <div class="who">${e(nameCaps(lawyer.full_name))}</div>
  </div>
  <div class="foot">SAN ANDREAS CAPITOL<br><i>${date}</i></div>
</div>`;
    },
  });
})();
