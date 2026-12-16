// Шаблон: договор на оказание юридических услуг.
// render() возвращает HTML из блоков верхнего уровня: по ним документ режется на страницы.
// Классы блоков: break-before (с новой страницы), keep-together (не разрывать), h2 держится со следующим блоком.
HBA.registerTemplate({
  id: "legal_contract",
  name: "Юридический договор",
  description: "Договор на оказание юридических услуг (адвокат и доверитель).",
  fileName: (d, lawyer) => `${HBA.compact(lawyer.full_name)}_${HBA.compact(d.client_name)}`,
  title: (d) => `Договор №${d.number} — ${d.client_name}`,
  page: { width: "210mm", height: "258.4mm", padding: "3mm 9mm 26mm 8.5mm", pngWidth: 1432 },
  fields: [
    { name: "number", label: "Номер договора", type: "text", placeholder: "LS-1407", required: true },
    { name: "date", label: "Дата создания", type: "date", required: true, default: "today" },
    { name: "period_from", label: "Срок договора: с", type: "date", required: true, default: "today" },
    { name: "period_to", label: "Срок договора: по", type: "date", required: true, default: "month" },
    { name: "client_name", label: "ФИО доверителя", type: "text", placeholder: "Bin Schmidtev", required: true },
    { name: "client_passport", label: "Номер паспорта доверителя", type: "text", placeholder: "528883", required: true },
    { name: "price", label: "Стоимость услуг (цифрами, $)", type: "money", placeholder: "50000", required: true },
    { name: "price_words", label: "Стоимость услуг (прописью)", type: "text", placeholder: "пятьдесят тысяч долларов", required: true, wordsFrom: "price" },
    { name: "client_phone", label: "Телефон доверителя", type: "text", placeholder: "352-62-85", required: true },
    { name: "client_discord", label: "Discord доверителя", type: "text", placeholder: "buxanich", required: true,
      hint: "В договоре будет указан как email: username@sa.com" },
    { name: "client_passport_link", label: "Ссылка на паспорт доверителя", type: "url", placeholder: "https://imgur.com/...", required: true,
      hint: "Для кода форума: «Ксерокопия паспорта клиента»" },
    { name: "signing_link", label: "Ссылка на отыгровку заключения договора", type: "url", placeholder: "https://imgur.com/...", required: true,
      hint: "Для кода форума: «Подтверждение заключения договора»" },
  ],
  css: `
.doc-legal_contract { font-family: "DocSerif", serif; font-size: 10.4pt; line-height: 1.42; color: #111; }
.doc-legal_contract .emblem { text-align: center; margin-top: 0; }
.doc-legal_contract .emblem img { width: 21mm; }
.doc-legal_contract .title { text-align: center; margin-top: 2mm; font-weight: bold; letter-spacing: 0.06em; }
.doc-legal_contract .title .t1 { font-size: 13pt; line-height: 1.25; }
.doc-legal_contract .title .t2 { font-size: 11.5pt; line-height: 1.25; }
.doc-legal_contract .meta { display: flex; justify-content: space-between; margin-top: 3mm; }
.doc-legal_contract .meta .date { font-style: italic; }
.doc-legal_contract .meta .reg { text-align: right; font-weight: bold; line-height: 1.55; }
.doc-legal_contract p { margin: 0 0 1.8mm 0; line-height: 1.55; }
.doc-legal_contract p.intro { margin: 3mm 0 1.4mm 0; line-height: 1.5; }
.doc-legal_contract h2 { text-align: center; font-size: 12pt; font-weight: bold; letter-spacing: 0.07em; margin: 3.5mm 0; }
.doc-legal_contract h2.s1 { margin: 2mm 0; }
.doc-legal_contract h2.break-before { margin-top: 0; }
.doc-legal_contract .num { display: flex; margin: 0 0 0.8mm 0; line-height: 1.5; }
.doc-legal_contract .num .n { flex: 0 0 auto; width: 8.6mm; }
.doc-legal_contract .num .t { flex: 1; }
.doc-legal_contract .li { position: relative; margin: 0 0 0.2mm 10.8mm; line-height: 1.36; }
.doc-legal_contract .li::before { content: "•"; position: absolute; left: -4.6mm; font-size: 0.8em; top: 0.1em; }
.doc-legal_contract .li.s2 { line-height: 1.5; margin-bottom: 0.6mm; }
.doc-legal_contract .li.s2.last { margin-bottom: 1.8mm; }
.doc-legal_contract .justify { text-align: justify; }
.doc-legal_contract h2.req-title { margin-top: 15mm; margin-bottom: 7mm; font-size: 12.2pt; }
.doc-legal_contract .parties { display: flex; justify-content: space-between; text-align: center; line-height: 1.75; }
.doc-legal_contract .party { width: 48%; }
.doc-legal_contract .party .b { font-weight: bold; letter-spacing: 0.06em; }
.doc-legal_contract .party .role { font-weight: bold; letter-spacing: 0.06em; font-size: 12.2pt; }
.doc-legal_contract .party .lb { font-weight: bold; }
.doc-legal_contract .signs { display: flex; justify-content: space-between; margin-top: 15mm; }
.doc-legal_contract .sign { width: 46%; }
.doc-legal_contract .sign .line { display: flex; align-items: flex-end; justify-content: space-between; border-bottom: 0.6pt solid #999; height: 14mm; }
.doc-legal_contract .sign .name { font-weight: bold; padding-bottom: 1mm; }
.doc-legal_contract .sign .script { color: #111; font-family: "Signature", cursive; font-size: 23pt; line-height: 1; padding-right: 2mm; white-space: nowrap; }
.doc-legal_contract .sign img { max-height: 15mm; max-width: 45mm; margin-bottom: -2mm; }
.doc-legal_contract .sign .cap { font-style: italic; font-size: 9pt; margin-top: 1.5mm; }
`,
  // готовые тексты на странице документа: код для форума
  // раздел форума, куда выкладывается договор (кнопка «Перейти на форум»)
  forumUrl: "https://forum.gta5rp.com/threads/soglasheniya-na-okazaniye-yuridicheskikh-uslug-fizicheskim-i-yuridicheskim-litsam.3427101/page-1000",
  texts(v, lawyer) {
    const n = (i) => `[COLOR=rgb(191, 55, 144)][I]${i}[/I][/COLOR]`;
    const link = (url, text) => (url ? `[URL='${String(url).trim().replace(/'/g, "%27")}']${text}[/URL]` : "");
    return [{ title: "Код для форума", forum: true, text: [
      `${n(1)}. Имя и фамилия адвоката: ${lawyer.full_name || ""}`,
      `${n(2)}. Номер договора (только цифры): ${String(v.number || "").replace(/\D/g, "")}`,
      `${n(3)}. Ксерокопия паспорта адвоката (включая страницу лицензий): ${link(lawyer.passport_link, "копия паспорта")}`,
      `${n(4)}. Имя и фамилия клиента: ${v.client_name || ""}`,
      `${n(5)}. Ксерокопия паспорта клиента: ${link(v.client_passport_link, "копия паспорта")}`,
      `${n(6)}. Дата заключение договора: ${HBA.dateShort(v.date)}`,
      `${n(7)}. Подтверждение заключения договора ((скрин с отыгровкой)): ${link(v.signing_link, "отыгровка")}`,
      `${n(8)}. Копия положений договора ((скрин с положениями)): `,
    ].join("\n") }];
  },
  render(v, lawyer, { e, images }) {
    const d = Object.assign({}, v, {
      date_long: HBA.dateLong(v.date),
      period_from_short: HBA.dateShort(v.period_from),
      period_to_short: HBA.dateShort(v.period_to),
      price_fmt: HBA.money(v.price),
      client_email: HBA.discordEmail(v.client_discord),
    });
    lawyer = Object.assign({}, lawyer, { email: HBA.discordEmail(lawyer.discord) });
    return `
<div class="emblem"><img src="${images.seal}" alt=""></div>

<div class="title">
  <div class="t1">Договор №${e(d.number)}</div>
  <div class="t2">На оказание юридических услуг от</div>
</div>

<div class="meta">
  <div class="date">${e(d.date_long)}</div>
  <div class="reg">San Andreas Register<br>No. ${e(d.number)}</div>
</div>

<p class="intro">${e(d.client_name)} с номером паспорта ${e(d.client_passport)}, именуемый в дальнейшем «Доверитель», «Заказчик», с одной стороны, ${e(lawyer.title || "Адвокат")} ${e(lawyer.full_name)} с номером паспорта ${e(lawyer.passport)} действующий на основании закона «Об адвокатуре и адвокатской деятельности в штате Сан-Андреас», именуемый в дальнейшем «Исполнитель», «Представитель», «Поверенный» с другой стороны, заключили настоящий договор о нижеследующем:</p>

<h2 class="s1">1. Предмет договора (поручения)</h2>
<div class="num"><span class="n">1.1.</span><span class="t">По Договору Законный представитель обязуется оказывать юридическую помощь Доверителю, а Доверитель обязуется оплатить такую помощь.</span></div>
<div class="num"><span class="n">1.2.</span><span class="t">В рамках Договора Законный представитель обязуется:</span></div>
<div class="li s1">давать консультации и справки по правовым вопросам как в устной, так и в письменной форме;</div>
<div class="li s1">представлять интересы доверителя в органах исполнительной власти, органах местного самоуправления, общественных объединениях и иных организациях;</div>
<div class="li s1">подготавливать необходимые документы направлять их в Суд или органы государственной власти, в том числе Офис Генерального прокурора, в том числе от имени Доверителя и в его интересах;</div>
<div class="li s1">требовать или запрашивать необходимые сведения от органов государственной власти, в том числе Офиса Генерального прокурора, которые касаются Доверителя, в том числе о проводящихся или проводившихся процессуальных действиях, расследованиях, проверок в сторону Доверителя;</div>
<div class="li s1">составлять заявления, жалобы, ходатайства и другие документы правового характера в органы государственной власти, в том числе от имени Доверителя и в его интересах;</div>
<div class="li s1">присутствовать при задержаниях Доверителя, допросе или при проведении других процессуальных действий в его сторону;</div>
<div class="li s1">посещать Доверителя в местах лишения свободы в случае его ареста, в том числе Федеральной тюрьме и КПЗ региональных правоохранительных ведомств;</div>
<div class="li s1">оформлять внесение залоговой суммы для оказания Доверителю услуги освобождения под залог из мест лишения свободы в рамках предусмотренных законодательством;</div>
<div class="li s1">принимать все правовые методы для положительного для Доверителя решения Суда или органа государственной власти;</div>
<div class="li s1">участвовать в качестве представителя доверителя в гражданском и административном судопроизводстве;</div>
<div class="li s1">участвовать в качестве представителя или защитника доверителя в уголовном и административном судопроизводстве;</div>
<div class="li s1">выступать в качестве представителя доверителя в налоговых правоотношениях;</div>
<div class="num"><span class="n">1.3.</span><span class="t">Услуги по настоящему Договору подлежат оказанию Законным представителем с ${e(d.period_from_short)} по ${e(d.period_to_short)}.</span></div>

<h2 class="break-before">2. Права и обязанности сторон</h2>
<p>2.1. Законный представитель обязуется:</p>
<div class="li s2">Оказать услуги по настоящему Договору с надлежащим качеством и в соответствии с нормами действующего законодательства;</div>
<div class="li s2">Оказать услуги в сроки, установленные настоящим Договором;</div>
<div class="li s2">При исполнении настоящего Договора действовать в интересах Доверителя и от его имени;</div>
<div class="li s2">Своевременно извещать Доверителя о необходимости участия последнего в переговорах, судебных заседаниях либо о необходимости присутствия Заказчика на иных мероприятиях.</div>
<div class="li s2 last">Предоставлять Доверителю устные отчеты о ходе оказания услуг по настоящему Договору.</div>
<p>2.2. Законный представитель имеет право:</p>
<div class="li s2 last">Требовать от Доверителя оплаты понесенных Законным представителем расходов в рамках исполнения предмета поручения Договора, таких как: оплата судебной пошлины; покупка и передача продуктов Доверителю в места лишения свободы; оплата проезда такси от места пребывания Законного представителя до места пребывания Доверителя.</div>
<p>2.3. Доверитель обязуется:</p>
<div class="li s2">Предоставить Законному представителю документы, сведения, информацию, необходимые для надлежащего исполнения настоящего Договора.</div>
<div class="li s2">Присутствовать на переговорах, судебных заседаниях, при проведении иных мероприятий, на необходимость посещения которых указал Законный представитель.</div>
<div class="li s2 last">Оплатить услуги Законного представителя в размере, порядке и на условиях, которые установлены настоящим Договором.</div>
<p>2.4. Доверитель имеет право:</p>
<div class="li s2">Осуществлять контроль за процессом оказания услуг Законным представителем, не вмешиваясь при этом в деятельность Законного представителя.</div>
<div class="li s2">Требовать от Законного представителя представления устного отчета о ходе оказания услуг.</div>
<div class="li s2 last">Присутствовать на всех судебных заседаниях, проводимых Законным представителем.</div>

<h2>3. Порядок внесения изменений в Договор и расторжения Договора</h2>
<p>3.1. Доверитель и Законный представитель имеют право в любое время суток, по обоюдному согласию вносить изменения в пункты 1, 2 и 4 настоящего Договора, дополнять или отменять действия определенных ранее пунктов.</p>
<p>3.2. Для внесения изменений в настоящий Договор достаточным условием является устное согласие уведомляемой Стороны с изменениями в Договор.</p>
<p>3.3. Стороны вправе расторгнуть настоящий Договор досрочно при обоюдном согласии.</p>
<p>3.4. Законный представитель может расторгнуть настоящий Договор досрочно в случае если его услуги не будут оплачены в течении одного часа после подписания Договора.</p>

<h2>4. Стоимость услуг и порядок расчетов</h2>
<p>4.1. Стоимость услуг по данному Договору определяется в размере ${e(d.price_fmt)}$ (${e(d.price_words)}).</p>
<p>4.2. Оплата услуг Законного представителя осуществляется Доверителем в виде передачи Доверителем Законному представителю наличной денежной суммы, которая указана в пункте 4.1. настоящего Договора, или путем совершения банковского перевода на сумму, которая указана в пункте 4.1. настоящего Договора, на банковский счет Законного представителя.</p>
<p>4.3. Оплата услуг Законного представителя осуществляется Доверителем в течении одного часа после подписании Договора всеми Сторонами.</p>
<p>4.4. Оплата услуги по освобождению под залог Доверителя из КПЗ региональных правоохранительных ведомств осуществляется отдельно согласно статье 12.1 Кодекса об Административных правонарушениях.</p>
<p>4.5. Не подлежит возврату денежная сумма, которая была уплачена Доверителем Законному представителю в рамках оплаты стоимости услуг по настоящему Договору, в случае расторжения Договора по обоюдному согласию Сторон.</p>

<h2>5. Ответственность сторон. Форс-Мажор</h2>
<p class="justify">5.1. За неисполнение или ненадлежащее исполнение обязательств по настоящему Договору Стороны несут гражданскую ответственность и имеют право требовать от другой Стороны компенсацию в денежном эквиваленте, сумма которой будет определена судом исходя из обстоятельств.</p>
<p>5.2. Законный представитель не несет ответственности за последствия, связанные с предоставлением Заказчиком документов или сведений, не соответствующих действительности.</p>
<p class="justify">5.3. Стороны освобождаются от ответственности за неисполнение или ненадлежащее исполнение обязательств по Договору, если надлежащее исполнение оказалось невозможным вследствие непреодолимой силы, то есть чрезвычайных и непредотвратимых при данных условиях обстоятельств, под которыми понимаются: противоправные действия властей, гражданские волнения, эпидемии, блокада, эмбарго, землетрясения, наводнения, пожары или другие стихийные бедствия и иные форс-мажорные обстоятельства.</p>
<p>5.4. В случае наступления этих обстоятельств Сторона обязана в течение 24 часов уведомить об этом другую Сторону в письменном виде.</p>

<h2>6. Порядок разрешения споров</h2>
<p>6.1. Стороны договорились о применении обязательного претензионного порядка урегулирования споров в досудебном порядке. В случае возникновения споров стороны направляют друг другу претензии в письменном виде. При получении претензии сторона, получившая претензию, обязуется рассмотреть претензию в течение 14 (четырнадцати) календарных дней с момента ее получения с направлением другой стороне письменного ответа на претензию в указанный срок.</p>
<p>6.2. Все не урегулированные путем переговоров споры, связанные с заключением, толкованием, исполнением, изменением и расторжением Договора, передаются в суд соответствующей юрисдикции.</p>

<h2>7. Заключительные положение</h2>
<p>7.1. Настоящий Договор составлен в одном физическом экземпляре и хранится у Законного представителя или Доверителя, а также в одном электронном экземпляре (электронной копии) на сайте Департамента юстиции в разделе Договоры на оказание юридической помощи гражданам и организациям.</p>
<p>7.2. Высшую и окончательную юридическую силу несет электронный экземпляр, который опубликован на сайте Департамента юстиции в разделе Договоры на оказание юридической помощи гражданам и организациям.</p>
<p>7.3. Настоящий Договор публикуется Законным представителем на сайте Департамента юстиции в разделе Договоры на оказание юридической помощи гражданам и организациям в течении 6 часов с момента подписания Договора всеми сторонами Договора.</p>
<p>7.4. Подписывая настоящий Договор Доверитель считается уведомленным о том, что он может ознакомиться с настоящим Договором на сайте Департамента юстиции или непосредственно запросить электронную копию настоящего Договора у Законного представителя.</p>
<p>7.5. По требованию Доверителя Законный представитель обязуется предоставить Доверителю электронную копию Договора немедленно по электронной почте.</p>
<p>7.6. Доверитель по правовому статусу также приравнивается к подзащитному и/или клиенту адвоката</p>
<p>7.7. Законный представитель по правовому статусу приравнивается к Представителю доверителя, Адвокату и Защитнику доверителя.</p>

<div class="keep-together">
<h2 class="req-title">8. Реквизиты и подписи сторон</h2>
<div class="parties">
  <div class="party">
    <div class="role">ИСПОЛНИТЕЛЬ</div>
    <div class="b">${e(lawyer.title || "Адвокат")}</div>
    <div>${e(lawyer.full_name)}</div>
    <div class="b">Номер паспорта:</div>
    <div>${e(lawyer.passport)}</div>
    <div><span class="b">Контактный телефон:</span> ${e(lawyer.phone)}</div>
    <div><span class="lb">e-mail:</span> ${e(lawyer.email)}</div>
  </div>
  <div class="party">
    <div class="role">ЗАКАЗЧИК</div>
    <div class="b">Гражданин штата Сан-Андреас</div>
    <div>${e(d.client_name)}</div>
    <div class="b">Номер паспорта:</div>
    <div>${e(d.client_passport)}</div>
    <div><span class="b">Контактный телефон:</span> ${e(d.client_phone)}</div>
    <div><span class="lb">e-mail:</span> ${e(d.client_email)}</div>
  </div>
</div>

<div class="signs">
  <div class="sign">
    <div class="line">
      <span class="name">${e(lawyer.full_name)}</span>
      ${lawyer.signature ? `<img src="${e(lawyer.signature)}" alt="">` : `<span class="script">${e(lawyer.full_name)}</span>`}
    </div>
    <div class="cap">Name and signature</div>
  </div>
  <div class="sign">
    <div class="line">
      <span class="name">${e(d.client_name)}</span>
      <span class="script">${e(d.client_name)}</span>
    </div>
    <div class="cap">Name and signature</div>
  </div>
</div>
</div>`;
  },
});
