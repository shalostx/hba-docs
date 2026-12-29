// Документ на странице входа: настоящий шаблон запроса, который один раз заполняется и подписывается.
// Имена и номера выдуманы, данных пользователей здесь нет.
window.LoginDoc = (() => {
  const LAWYER = { full_name: "Jane Smith", passport: "", phone: "", discord: "jane_smith", signature: "", title: "Адвокат", position: "Адвокат", position_en: "Lawyer" };
  const FULL = { number: "BAR-0001", contract: "LS-0001", client_name: "John Doe", officer: "GD00001", time_from: "12:21", time_to: "12:26" };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function play(box) {
    if (!box || !matchMedia("(min-width: 1061px)").matches) return;
    const t = HBA.templates.lawyer_request, d = new Date(), p = (n) => String(n).padStart(2, "0"), day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const v = { ...Object.fromEntries(t.fields.map((f) => [f.name, f.default ?? ""])), date: day, act_date: day, time: "12:40", _term: HBA.REQUEST_HOURS };
    const area = document.getElementById("render-area"), fit = () => box.querySelectorAll(".live-page").forEach((w) => (w.style.zoom = box.clientWidth / +w.dataset.w));
    const draw = async () => {
      const tmp = area.appendChild(document.createElement("div"));
      try {
        const [page] = await HBA.renderPages(t.id, v, LAWYER, tmp);
        const w = document.createElement("div"); w.className = "live-page"; w.dataset.w = page.offsetWidth; w.appendChild(page);
        box.replaceChildren(w); fit();
      } finally { tmp.remove(); }
    };
    new ResizeObserver(fit).observe(box);
    if (document.documentElement.dataset.motion === "off") { Object.assign(v, FULL); return draw(); }
    box.classList.add("unsigned");
    await draw(); await wait(900);
    for (const [k, text] of Object.entries(FULL)) {
      for (let i = 1; i <= text.length; i++) {
        if (!box.isConnected) return; // уже вошли
        v[k] = text.slice(0, i); await draw(); mark(box, v[k]); await wait(45);
      }
      await wait(260);
    }
    window.CSS?.highlights?.delete("field");
    box.classList.replace("unsigned", "signing");
  }
  // вписанное значение подсвечено, как в форме на сайте
  function mark(box, x) {
    if (!window.Highlight || !CSS.highlights || x.length < 2) return;
    const ranges = [], walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) { const i = n.data.indexOf(x); if (i >= 0) { const r = new Range(); r.setStart(n, i); r.setEnd(n, i + x.length); ranges.push(r); } }
    CSS.highlights.set("field", new Highlight(...ranges));
  }
  return { play: (box) => play(box).catch((x) => console.error(x)) };
})();
