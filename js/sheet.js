// Документ справа: показывает страницы шаблона (или текст для форума) по ширине колонки,
// листает их и подсвечивает значение поля, которое сейчас заполняют.
window.Sheet = (() => {
  const e = HBA.escape;
  const area = document.getElementById("render-area");
  const textHtml = (t, v, l) => {
    const extra = t.texts ? t.texts(v, l).filter((x) => x && x.text) : [];
    return `${extra.map((x) => `<h4>${e(x.title)}</h4><pre>${e(x.text)}</pre>`).join("")}${extra.length ? "<h4>Текст</h4>" : ""}<pre>${e(t.render(v, l))}</pre>`;
  };
  // картинки PNG всех страниц или только одной (only — её номер с нуля)
  async function pngs(templateId, v, l, only = null) {
    const tmp = document.createElement("div"); area.appendChild(tmp);
    try {
      const pages = await HBA.renderPages(templateId, v, l, tmp);
      return await HBA.pagesToPng(only === null ? pages : [pages[only]], templateId);
    } finally { tmp.remove(); }
  }

  // как значение поля может быть записано в документе
  function variants(raw) {
    raw = String(raw || "").trim();
    const iso = /^\d{2}\/\d{2}\/\d{4}$/.test(raw) ? HBA.fromDmy(raw) : "";
    if (iso) return [HBA.dateShort(iso), HBA.dateLong(iso), new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })];
    return raw.split("\n").map((x) => x.trim()).filter((x) => x.length > 1).concat(/^[\d. ]{4,}$/.test(raw) ? [HBA.money(raw)] : []);
  }

  // box — контейнер .paper; onOpen(страница) — клик по странице, onPage() — показана другая страница или другой документ
  // закладки страниц стоят сбоку от листа (.pages) и не закрывают текст
  function create(box, { onOpen, onPage } = {}) {
    let seq = 0, pages = [], at = 0, marked = null, fresh = true; // fresh — документ показывается впервые и мягко проявляется
    const tabs = box.parentElement.querySelector(".pages"), copied = new Set(); // copied — уже скопированные страницы
    const shown = () => [...box.children].find((x) => !x.hidden && !x.classList.contains("sheet-out"));
    const alive = (my) => my === seq && box.isConnected;
    const fit = () => pages.forEach((w) => { if (box.clientWidth) w.style.zoom = box.clientWidth / +w.dataset.w; });
    const go = (i) => {
      at = Math.max(0, Math.min(pages.length - 1, i));
      pages.forEach((w, k) => (w.hidden = k !== at));
      paintTabs();
      onPage?.();
    };
    const paintTabs = () => {
      if (tabs.children.length !== (pages.length > 1 ? pages.length : 0)) {
        tabs.innerHTML = pages.length > 1 ? pages.map((_, i) => `<button type="button">${i + 1}<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg></button>`).join("") : "";
        [...tabs.children].forEach((b, i) => (b.onclick = () => go(i)));
      }
      [...tabs.children].forEach((b, i) => {
        b.classList.toggle("on", i === at); b.classList.toggle("copied", copied.has(i));
        b.toggleAttribute("aria-current", i === at);
        b.title = `Страница ${i + 1} из ${pages.length}${copied.has(i) ? ", скопирована" : ""}`; b.setAttribute("aria-label", b.title);
      });
    };
    // подсветка через CSS Highlight API: сам документ не меняется; в старых браузерах её просто нет
    function mark(raw, turn = true) {
      marked = raw;
      if (!window.Highlight || !CSS.highlights) return;
      CSS.highlights.delete("field");
      const list = raw ? variants(raw) : [];
      if (!list.length) return;
      const ranges = [], walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode());) {
        if (n.parentElement.closest(".sheet-out")) continue;
        for (const x of list) for (let i = n.data.indexOf(x); i >= 0; i = n.data.indexOf(x, i + x.length)) {
          const r = new Range(); r.setStart(n, i); r.setEnd(n, i + x.length); ranges.push(r);
        }
      }
      // в посте на форуме адрес спрятан под текстом ссылки, поэтому подсвечивается сама ссылка
      box.querySelectorAll(".fp-body a").forEach((a) => {
        if (a.textContent !== list[0] && a.getAttribute("href") === list[0]) { const r = new Range(); r.selectNodeContents(a); ranges.push(r); }
      });
      if (!ranges.length) return;
      CSS.highlights.set("field", new Highlight(...ranges));
      const on = pages.findIndex((w) => ranges.some((r) => w.contains(r.startContainer)));
      if (turn && on >= 0 && !ranges.some((r) => pages[at].contains(r.startContainer))) go(on);
    }
    // прежний документ или серая заготовка растворяется поверх нового, а не пропадает
    const dissolve = (was) => {
      if (!fresh || !was || document.documentElement.dataset.motion === "off") return;
      const out = document.createElement("div");
      out.className = "sheet-out"; out.appendChild(was); box.appendChild(out);
      out.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, easing: "ease-in-out", fill: "both" }).onfinish = () => out.remove();
    };
    async function render(templateId, v, l) {
      const my = ++seq, t = HBA.templates[templateId];
      if (t.output === "text") {
        const old = box.querySelector(".paper-text")?.scrollTop || 0, was = shown();
        pages = [];
        if (t.forumPost) { // вид готового поста на форуме
          const title = t.texts(v, l).find((x) => x.forum)?.text || "", text = t.render(v, l);
          box.innerHTML = `<div class="paper-text forum" tabindex="0">${ForumPost.html(title, text)}<button type="button" class="fp-open">Открыть крупно</button></div>`;
          box.querySelector(".fp-open").onclick = () => ForumPost.open(title, text);
        } else box.innerHTML = `<div class="paper-text" tabindex="0">${textHtml(t, v, l)}</div>`;
        box.firstChild.scrollTop = old;
        dissolve(was);
        paintTabs(); onPage?.();
      } else {
        const tmp = document.createElement("div"); area.appendChild(tmp);
        let list;
        try { list = await HBA.renderPages(templateId, v, l, tmp); } catch (x) { tmp.remove(); throw x; }
        if (!alive(my)) return tmp.remove();
        pages = list.map((p, i) => {
          const w = document.createElement("div");
          w.className = "live-page"; w.dataset.w = p.offsetWidth; w.title = "Открыть крупно"; w.appendChild(p);
          if (onOpen) w.onclick = () => onOpen(i);
          return w;
        });
        tmp.remove();
        const was = shown();
        box.replaceChildren(...pages);
        dissolve(was);
        fit(); go(at);
      }
      fresh = false;
      if (marked) mark(marked, false);
    }
    const note = (html) => { seq++; pages = []; box.innerHTML = `<p class="paper-note">${html}</p>`; paintTabs(); };
    // страница скопирована: отметка на закладке; возвращает true, когда скопированы все
    const markCopied = (i) => { copied.add(i); paintTabs(); return copied.size >= pages.length; };
    new ResizeObserver(fit).observe(box);
    return { render, mark, note, go, markCopied, reset() { at = 0; copied.clear(); fresh = true; }, get page() { return at; }, get count() { return pages.length; } };
  }
  return { create, pngs };
})();
