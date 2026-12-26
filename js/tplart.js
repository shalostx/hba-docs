// Картинки карточек на странице «Создать документ». Движение при наведении описано в css/app.css (раздел «картинки карточек»).
// Ключ — id шаблона. Для шаблона без своей картинки берётся лист, для текста без своей картинки — печатная машинка.
window.TplArt = (() => {
  const svg = (name, body) => `<svg class="art ${name}" viewBox="0 0 104 108" aria-hidden="true">${body}</svg>`;
  const line = (d, dark) => `<path class="${dark ? "ln dk" : "ln"}" d="${d}"/>`;
  const SIGN = "M31 82c5-15 11-19 10-11s-6 13-3 10 7-13 10-10-4 11 1 9 6-10 9-8-1 9 4 7 7-6 13-8"; // тот же путь в css: по нему идёт перо
  const PAD = '<rect x="-20" y="-140" width="144" height="270" fill="#fff" opacity=".002"/>'; // запас вокруг: иначе при повороте края выходят ступеньками
  const keys = [[79, 27, 10], [87.5, 24, 11.2]].map(([y, x, dx], r) => Array.from({ length: 6 }, (_, i) =>
    `<circle class="ty-key" style="animation-delay:${((i * 5 + r * 3) % 7) * 0.09}s" cx="${x + i * dx}" cy="${y}" r="3.1"/>`).join("")).join("");

  const typewriter = svg("typer", `
    <g class="ty-paper"><rect x="25" y="13" width="54" height="62" rx="4" fill="#fff"/>${line("M33 24h38", 1)}<path pathLength="1" class="ln ty-line" d="M33 33h32"/><path pathLength="1" class="ln ty-line" d="M33 42h38"/><path pathLength="1" class="ln ty-line" d="M33 51h26"/></g>
    <g fill="#35566c"><rect x="13" y="56" width="78" height="11" rx="5.5"/><rect x="5" y="58" width="10" height="7" rx="3"/><rect x="89" y="58" width="10" height="7" rx="3"/></g>
    <path fill="#7394ac" d="M21 63h62a5 5 0 0 1 5 4l8 32a6 6 0 0 1-6 7H14a6 6 0 0 1-6-7l8-32a5 5 0 0 1 5-4z"/><rect x="38" y="67" width="28" height="4" rx="2" fill="#35566c"/>
    <g fill="#f2f7fa">${keys}<rect class="ty-key" style="animation-delay:.3s" x="35" y="94.5" width="34" height="5" rx="2.5"/></g>`);

  const own = {
    // договор: перо ставит подпись
    legal_contract: svg("sign", `<rect x="18" y="8" width="68" height="94" rx="6" fill="#fff"/>
      ${line("M38 21h28", 1)}${line("M29 33h46M29 42h46M29 51h34")}<path d="M29 89h46" stroke="#a3b6c4" stroke-width="1.6" stroke-linecap="round"/>
      <path class="sg-ink" pathLength="1" d="${SIGN}"/>
      <g class="sg-pen"><path d="M0 0l2.4-9 5.4 3.6z" fill="#35566c"/><path d="M2.4-9L19-34l5.4 3.6L7.8-5.4z" fill="#7394ac"/><path d="M19-34l3.2-4.8a3.2 3.2 0 0 1 5.4 3.6l-3.2 4.8z" fill="#35566c"/></g>`),
    // запрос: конверт открывается, из него выходит письмо
    lawyer_request: svg("mail", `<rect x="8" y="46" width="88" height="56" rx="7" fill="#35566c"/><path class="ml-back" d="M11 47h82L55 76a5 5 0 0 1-6 0z" fill="#4d7089"/>
      <clipPath id="ml-clip"><path d="M0-40h104V98H0z"/></clipPath><g clip-path="url(#ml-clip)"><g class="ml-letter"><rect x="18" y="50" width="68" height="68" rx="4" fill="#fff"/>${line("M36 60h32", 1)}${line("M27 70h50M27 79h50M27 88h36")}</g></g>
      <path d="M8 53l39 27a9 9 0 0 0 10 0l39-27v42a7 7 0 0 1-7 7H15a7 7 0 0 1-7-7z" fill="#7394ac"/><path d="M12 99l29-23M92 99L63 76" stroke="#5f8199" stroke-width="2" stroke-linecap="round" fill="none"/>
      <path class="ml-flap" d="M11 47h82a3.4 3.4 0 0 1 2.5 6L57.5 82a8.5 8.5 0 0 1-11 0L8.5 53a3.4 3.4 0 0 1 2.5-6z" fill="#8fadc1"/>`),
    // постановление о кадрах: бейдж сотрудника на ленте
    staff_order: svg("badge", `<g class="bd-swing">${PAD}<path d="M34-130L51 30M70-130L53 30" stroke="#7394ac" stroke-width="5" fill="none"/><rect x="45" y="25" width="14" height="13" rx="3" fill="#35566c"/>
      <rect x="20" y="34" width="64" height="70" rx="7" fill="#fff"/><path d="M27 34h50a7 7 0 0 1 7 7v6H20v-6a7 7 0 0 1 7-7z" fill="#35566c"/><rect x="45" y="38.5" width="14" height="4" rx="2" fill="#fff"/>
      <circle cx="52" cy="61" r="7.5" fill="#7394ac"/><path d="M38 82a14 12 0 0 1 28 0z" fill="#7394ac"/>${line("M35 90h34", 1)}${line("M41 97.5h22")}</g>`),
    // жалоба: молоток судьи
    prosecutor_complaint: svg("gavel", `<rect x="12" y="93" width="60" height="9" rx="4.5" fill="#35566c"/><rect x="20" y="84" width="44" height="11" rx="4" fill="#7394ac"/>
      <path class="gv-ring" d="M12 82L5 77M72 82l7-5M9 90H2M75 90h7" stroke="#a3b6c4" stroke-width="3" stroke-linecap="round" fill="none"/>
      <g class="gv-arm">${PAD}<rect x="50" y="59" width="50" height="8" rx="4" fill="#5f8199"/><rect x="29" y="44" width="26" height="38" rx="3" fill="#7394ac"/><rect x="26" y="42" width="32" height="9" rx="4" fill="#35566c"/><rect x="26" y="75" width="32" height="9" rx="4" fill="#35566c"/></g>`),
    rehabilitation: typewriter,
  };
  // молоток и бейдж доигрывают движение до конца, даже если курсор уже ушёл: так нет рывка
  const play = (ev) => {
    const tpl = ev.target.closest?.(".tpl"), art = tpl?.querySelector(".gavel, .badge");
    if (!art || art.classList.contains("play") || (ev.relatedTarget && tpl.contains(ev.relatedTarget))) return;
    art.classList.add("play");
    setTimeout(() => art.classList.remove("play"), 2300);
  };
  document.addEventListener("pointerover", play);
  document.addEventListener("focusin", play);
  return { of: (t) => own[t.id] || (t.output === "text" ? typewriter : "<i></i>") };
})();
