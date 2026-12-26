// Выпадающие списки, подсказки и календарь в стиле сайта вместо системных.
// Обычные <select> и <input list> на странице заменяются сами: сам select остаётся в форме (значение, проверка, события),
// поверх него показывается своя кнопка. Календарь: Pickers.calendar(кнопка, "ГГГГ-ММ-ДД", (iso) => …).
window.Pickers = (() => {
  const CHEVRON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>';
  const CHECK = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
  const el = (tag, cls, props = {}) => Object.assign(document.createElement(tag), { className: cls }, props);
  let open = null, uid = 0; // открыто всегда не больше одного окна: { box, anchor, owner, done }

  // ---------- всплывающее окно ----------
  function close() {
    if (!open) return;
    const { box, owner, done } = open;
    open = null;
    box.remove();
    owner.setAttribute("aria-expanded", "false");
    done?.();
  }
  // owner — кнопка или поле, anchor — плашка, под которой открывается окно
  function show(owner, box, { stretch = false, done } = {}) {
    close();
    const anchor = owner.closest("label") || owner.closest(".date-field") || owner;
    box.classList.add("pop");
    box.addEventListener("pointerdown", (ev) => ev.preventDefault()); // фокус остаётся в поле
    document.body.appendChild(box);
    open = { box, anchor, owner, stretch, done };
    owner.setAttribute("aria-expanded", "true");
    place();
  }
  function place() {
    if (!open) return;
    const { box, anchor, stretch } = open;
    if (!anchor.isConnected || !anchor.getClientRects().length) return close();
    const r = anchor.getBoundingClientRect(), gap = 6, edge = 10;
    if (stretch) box.style.minWidth = `${Math.min(r.width, innerWidth - edge * 2)}px`;
    const below = innerHeight - r.bottom - gap - edge, above = r.top - gap - edge;
    box.style.maxHeight = "";
    const want = Math.min(box.scrollHeight + 2, stretch ? 340 : 1000), up = below < want && above > below;
    if (stretch) box.style.maxHeight = `${Math.max(120, Math.min(340, up ? above : below))}px`;
    const h = box.offsetHeight;
    box.classList.toggle("up", up);
    box.style.top = `${Math.max(edge, Math.min(innerHeight - h - edge, up ? r.top - gap - h : r.bottom + gap))}px`;
    box.style.left = `${Math.max(edge, Math.min(r.left, document.documentElement.clientWidth - box.offsetWidth - edge))}px`;
  }
  addEventListener("resize", place);
  addEventListener("scroll", (ev) => { if (open && !open.box.contains(ev.target)) place(); }, true);
  addEventListener("hashchange", close);
  document.addEventListener("pointerdown", (ev) => { if (open && !open.box.contains(ev.target) && !open.anchor.contains(ev.target)) close(); }, true);
  // Esc закрывает только список, а не диалог под ним
  document.addEventListener("keydown", (ev) => { if (open && ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); const o = open.owner; close(); o.focus(); } }, true);

  // ---------- список вариантов ----------
  // items: [{ text, note, value, group, selected, disabled }]
  function list(owner, items, pick, done) {
    const box = el("div", "pop-list"), id = `pop-${++uid}`;
    box.id = id; box.setAttribute("role", "listbox");
    let group = "", at = -1;
    const nodes = items.map((x, i) => {
      if ((x.group || "") !== group) { group = x.group || ""; if (group) box.appendChild(el("div", "pop-group", { textContent: group })); }
      const n = el("div", "pop-item", { id: `${id}-${i}` });
      n.setAttribute("role", "option"); n.setAttribute("aria-selected", String(!!x.selected));
      if (x.disabled) n.setAttribute("aria-disabled", "true");
      const t = el("span", "", { textContent: x.text });
      if (x.note) t.append(el("small", "muted", { textContent: x.note }));
      n.append(t); n.insertAdjacentHTML("beforeend", x.selected ? CHECK : "");
      n.onpointermove = () => { if (at !== i) move(i, false); };
      n.onclick = () => choose(i);
      box.appendChild(n);
      return n;
    });
    function move(i, scroll = true) {
      if (items[i]?.disabled) return;
      nodes[at]?.classList.remove("at");
      at = i;
      if (!nodes[at]) return owner.removeAttribute("aria-activedescendant");
      nodes[at].classList.add("at");
      owner.setAttribute("aria-activedescendant", nodes[at].id);
      if (scroll) nodes[at].scrollIntoView({ block: "nearest" });
    }
    const step = (d, from = at) => { for (let i = from + d; i >= 0 && i < items.length; i += d) if (!items[i].disabled) return move(i); };
    function choose(i) { if (!items[i] || items[i].disabled) return; close(); pick(items[i]); }
    owner.setAttribute("aria-controls", id);
    show(owner, box, { stretch: true, done: () => { owner.removeAttribute("aria-activedescendant"); owner.removeAttribute("aria-controls"); done?.(); } });
    const first = items.findIndex((x) => x.selected);
    if (first >= 0) move(first);
    return { step, choose: () => choose(at), get at() { return at; }, first: () => step(1, -1), last: () => step(-1, items.length),
      type: (q) => { const i = items.findIndex((x) => !x.disabled && x.text.toLowerCase().startsWith(q)); if (i >= 0) move(i); } };
  }

  // ---------- <select> ----------
  const proto = HTMLSelectElement.prototype;
  const selects = new WeakMap();
  function dressSelect(sel) {
    if (selects.has(sel) || sel.multiple) return;
    const wrap = el("span", "pick-box"), btn = el("button", "sel-btn", { type: "button" }), text = el("span", "");
    btn.append(text); btn.insertAdjacentHTML("beforeend", CHEVRON);
    btn.setAttribute("role", "combobox"); btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
    const name = sel.getAttribute("aria-label") || sel.title;
    if (name) btn.setAttribute("aria-label", name);
    if (sel.title) btn.title = sel.title;
    const paint = () => {
      const o = sel.options[sel.selectedIndex];
      text.textContent = o ? o.text : "";
      if (name) btn.setAttribute("aria-label", `${name}: ${text.textContent}`);
      btn.disabled = sel.disabled;
    };
    selects.set(sel, paint);
    sel.replaceWith(wrap);
    wrap.append(btn, sel); // кнопка первой: нажатие на подпись поля открывает список
    sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
    sel.addEventListener("focus", () => btn.focus()); // сюда браузер ведёт при незаполненном поле
    // значение, поставленное из кода, сразу видно на кнопке
    ["value", "selectedIndex"].forEach((k) => {
      const d = Object.getOwnPropertyDescriptor(proto, k);
      Object.defineProperty(sel, k, { configurable: true, get() { return d.get.call(sel); }, set(v) { d.set.call(sel, v); paint(); } });
    });
    sel.addEventListener("change", paint);
    new MutationObserver(paint).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["disabled", "selected"] });
    paint();

    let menu = null, typed = "", typedAt = 0;
    const openList = () => {
      const items = [...sel.options].map((o) => ({ text: o.text, i: o.index, selected: o.selected, disabled: o.disabled,
        group: o.parentElement.tagName === "OPTGROUP" ? o.parentElement.label : "" }));
      menu = list(btn, items, (x) => {
        btn.focus();
        if (x.i === sel.selectedIndex) return;
        sel.selectedIndex = x.i;
        ["input", "change"].forEach((t) => sel.dispatchEvent(new Event(t, { bubbles: true })));
      }, () => (menu = null));
    };
    btn.onclick = () => (menu ? close() : openList());
    btn.onblur = () => { if (menu) close(); };
    btn.onkeydown = (ev) => {
      const k = ev.key;
      if (k === "Tab") return close();
      if (k.length === 1 && k !== " " && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { // набор первых букв
        typed = Date.now() - typedAt < 800 ? typed + k.toLowerCase() : k.toLowerCase(); typedAt = Date.now();
        if (!menu) openList();
        return menu.type(typed);
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(k)) return;
      ev.preventDefault();
      if (!menu) return openList();
      if (k === "ArrowDown") menu.step(1); else if (k === "ArrowUp") menu.step(-1);
      else if (k === "Home") menu.first(); else if (k === "End") menu.last(); else menu.choose();
    };
  }

  // ---------- подсказки поля (<input list>) ----------
  function dressInput(input) {
    const source = document.getElementById(input.getAttribute("list"));
    if (!source) return;
    input.removeAttribute("list"); // без системного списка
    input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list"); input.setAttribute("aria-expanded", "false");
    let menu = null, quiet = false;
    const update = (all) => {
      const q = all ? "" : input.value.trim().toLowerCase();
      const items = [...source.options].map((o) => ({ text: o.value, note: o.text === o.value ? "" : o.text, value: o.value }))
        .filter((x) => x.value && `${x.text} ${x.note}`.toLowerCase().includes(q)).slice(0, 50);
      if (!items.length || (items.length === 1 && items[0].value.toLowerCase() === q)) return menu && close();
      menu = list(input, items, (x) => {
        quiet = true; input.value = x.value;
        ["input", "change"].forEach((t) => input.dispatchEvent(new Event(t, { bubbles: true })));
        quiet = false;
      }, () => (menu = null));
    };
    input.addEventListener("click", () => { if (!menu) update(true); });
    input.addEventListener("input", () => { if (!quiet && document.activeElement === input) update(false); });
    input.addEventListener("blur", () => { if (menu) close(); });
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); if (!menu) update(true); menu?.step(ev.key === "ArrowDown" ? 1 : -1); }
      else if (ev.key === "Enter" && menu && menu.at >= 0) { ev.preventDefault(); menu.choose(); }
    });
  }

  // ---------- календарь ----------
  const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  const DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  const p2 = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const arrow = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d < 0 ? "m14 7-5 5 5 5" : "m10 7 5 5-5 5"}"/></svg>`;
  function calendar(owner, value, pick) {
    if (open && open.owner === owner) return close();
    const today = iso(new Date());
    let at = new Date(`${value || today}T00:00:00`), months = false; // at — день под курсором клавиатуры
    const box = el("div", "calendar");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Выбор даты");
    const shift = (n) => { const day = at.getDate(); at.setDate(1); at.setMonth(at.getMonth() + n); at.setDate(Math.min(day, new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate())); };
    const draw = () => {
      const y = at.getFullYear(), m = at.getMonth(), cur = iso(at);
      let body;
      if (months) body = `<div class="cal-months">${MONTHS.map((n, i) => `<button type="button" data-month="${i}" class="${i === m ? "at" : ""} ${value.startsWith(`${y}-${p2(i + 1)}`) ? "on" : ""}">${n}</button>`).join("")}</div>`;
      else {
        const lead = (new Date(y, m, 1).getDay() + 6) % 7;
        const cells = Array.from({ length: 42 }, (_, i) => new Date(y, m, 1 - lead + i)); // всегда 6 недель: окно не меняет высоту
        body = `<div class="cal-days">${DAYS.map((d) => `<span>${d}</span>`).join("")}${cells.map((d) => { const v = iso(d);
          return `<button type="button" data-day="${v}" tabindex="${v === cur ? 0 : -1}" aria-label="${d.getDate()}.${p2(d.getMonth() + 1)}.${d.getFullYear()}" ${v === value ? 'aria-current="date"' : ""} class="${d.getMonth() !== m ? "out" : ""} ${v === today ? "today" : ""} ${v === value ? "on" : ""}">${d.getDate()}</button>`; }).join("")}</div>`;
      }
      box.innerHTML = `<div class="cal-head"><button type="button" data-go="-1" aria-label="${months ? "Предыдущий год" : "Предыдущий месяц"}">${arrow(-1)}</button>
        <button type="button" class="cal-title" data-title aria-label="${MONTHS[m]} ${y}, выбрать месяц">${months ? y : `${MONTHS[m]} ${y}`}</button>
        <button type="button" data-go="1" aria-label="${months ? "Следующий год" : "Следующий месяц"}">${arrow(1)}</button></div>${body}
        <button type="button" class="cal-today" data-day="${today}">Сегодня</button>`;
    };
    const focus = () => box.querySelector(months ? ".cal-months .at" : '.cal-days [tabindex="0"]')?.focus({ preventScroll: true });
    box.onclick = (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      if (b.dataset.day) { close(); owner.focus(); return pick(b.dataset.day); }
      if (b.dataset.go) shift(+b.dataset.go * (months ? 12 : 1));
      else if (b.dataset.month) { shift(+b.dataset.month - at.getMonth()); months = false; }
      else months = !months;
      draw(); focus();
    };
    box.onkeydown = (ev) => {
      if (ev.key === "Tab") { // Tab ходит внутри календаря
        const all = [...box.querySelectorAll('button:not([tabindex="-1"])')], i = all.indexOf(document.activeElement);
        ev.preventDefault(); return all[(i + (ev.shiftKey ? -1 : 1) + all.length) % all.length].focus();
      }
      if (!document.activeElement.closest(".cal-days, .cal-months")) return;
      const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: months ? -3 : -7, ArrowDown: months ? 3 : 7 }[ev.key], page = { PageUp: -1, PageDown: 1 }[ev.key];
      if (!k && !page) return;
      ev.preventDefault();
      if (page) shift(page * (months ? 12 : 1)); else if (months) shift(k); else at.setDate(at.getDate() + k);
      draw(); focus();
    };
    draw(); show(owner, box); focus();
  }

  // ---------- всё, что появляется на странице ----------
  const dress = (root) => {
    if (root.nodeType !== 1 || root.closest(".snap")) return; // снимок уходящей страницы не трогаем
    (root.matches("select") ? [root] : root.querySelectorAll("select")).forEach(dressSelect);
    root.querySelectorAll("input[list]").forEach(dressInput);
  };
  new MutationObserver((all) => all.forEach((m) => m.addedNodes.forEach(dress))).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("reset", (ev) => setTimeout(() => ev.target.querySelectorAll("select").forEach((s) => selects.get(s)?.())));
  dress(document.body);
  return { calendar, close };
})();
