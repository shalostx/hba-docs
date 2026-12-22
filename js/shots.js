// Скриншоты в полях-ссылках (input с атрибутом data-shot): Ctrl+V, перетаскивание или выбор файла.
// Картинка уходит на сервер загрузки (Store.uploadShot), в поле встаёт ссылка: одна картинка — прямая ссылка,
// несколько — одна ссылка на альбом. Ссылку можно по-прежнему вставить вручную.
window.Shots = (() => {
  const KEY = "hba-shots", KEEP = 200, MAX_SIDE = 2048;
  const e = HBA.escape;
  const fields = new WeakMap(); // input → состояние поля
  const blobs = new Map();      // ссылка → { blob, src }: картинки, вставленные в этой вкладке
  let viewer = null;            // просмотр во весь экран, задаёт app.js

  // что лежит за ссылкой (миниатюры, альбом): помнит этот браузер, чтобы черновик открывался с миниатюрами
  const recall = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const remember = (url, rec) => {
    const all = recall(); delete all[url]; all[url] = rec;
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-KEEP)))); } catch { /* память браузера заполнена */ }
  };
  const isImageLink = (url) => /^https:\/\/cdn\.imgpile\.com\/\S+\.(webp|png|jpe?g)$/i.test(url);
  const recordOf = (url) => (url && recall()[url]) || { items: isImageLink(url) ? [{ link: url, thumb: url }] : [] };

  // imgpile всё равно уменьшает до 2048 px, поэтому большие картинки уменьшаем сразу: загрузка идёт быстрее
  async function prepare(file) {
    if (!/^image\/(png|jpeg|webp|bmp)$/.test(file.type)) throw new Error("Нужна картинка PNG, JPG или WebP");
    let img;
    try { img = await createImageBitmap(file); } catch { throw new Error("Не удалось прочитать картинку"); }
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    if (k === 1 && file.type !== "image/bmp" && file.size < 1.5e6) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, 0, 0, c.width, c.height);
    const out = await new Promise((r) => c.toBlob(r, "image/webp", 0.93));
    if (!out) throw new Error("Не удалось подготовить картинку");
    return out;
  }
  const blobOf = async (item) => {
    const known = blobs.get(item.link);
    if (known) return known.blob;
    const r = await fetch(item.link);
    if (!r.ok) throw new Error();
    return r.blob();
  };
  const plural = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "скриншот" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "скриншота" : "скриншотов"}`;

  function attach(input) {
    if (fields.has(input)) return;
    const box = document.createElement("span"), line = document.createElement("span"), strip = document.createElement("span");
    box.className = "shot"; line.className = "shot-line"; strip.className = "shot-strip";
    input.replaceWith(box);
    const add = document.createElement("button");
    add.type = "button"; add.className = "shot-add"; add.title = "Выбрать файлы скриншотов";
    add.innerHTML = `<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m4 17 5-4 3 2.5 4-4.5 4 4"/></svg>`;
    line.append(input, add); box.append(line, strip);
    input.placeholder = "Ctrl+V: скриншот или ссылка";

    const s = { items: [], waiting: [], url: null, queue: Promise.resolve(), busy: 0, error: "", undo: "", keep: "" };
    fields.set(input, s);

    const paint = () => {
      const tile = (it, i, wait) => `<span class="shot-tile${wait ? " wait" : ""}">
        <img src="${e(wait ? it.src : blobs.get(it.link)?.src || it.thumb)}" alt="Скриншот ${i + 1}" ${wait ? "" : `data-open="${i}" title="Открыть крупно"`}>
        ${wait ? "<i></i>" : `<button type="button" data-del="${i}" title="Убрать" ${s.busy ? "disabled" : ""}>✕</button>`}</span>`;
      const n = s.items.length;
      const state = s.busy ? "Загружаю…" : n > 1 ? `Альбом: ${plural(n)}` : n ? "Скриншот загружен" : "";
      strip.innerHTML = `${s.items.map((x, i) => tile(x, i)).join("")}${s.waiting.map((x, i) => tile(x, n + i, true)).join("")}
        ${n || s.busy ? `<span class="shot-info"><b>${state}</b>${s.busy || !input.value ? "" : `<a href="${e(input.value)}" target="_blank" rel="noopener">Открыть ссылку ↗</a>`}
          ${n && !s.busy ? `<small class="muted">Ctrl+V добавит ещё один</small>` : ""}</span>` : ""}
        ${s.undo ? `<span class="shot-note">Прежняя ссылка заменена. <button type="button" class="link" data-undo>Вернуть</button></span>` : ""}
        ${s.error ? `<span class="shot-err">${e(s.error)}</span>` : ""}`;
      strip.hidden = !(n || s.waiting.length || s.busy || s.undo || s.error);
      input.setCustomValidity(s.busy ? "Дождитесь загрузки скриншота" : "");
    };
    // ссылку в поле могли поменять вручную или подставить из другого документа
    const sync = () => {
      const url = input.value.trim();
      if (s.busy || url === s.url) return;
      Object.assign(s, { album: null, albumUrl: null, sig: null, error: "", undo: "" }, recordOf(url), { url });
      paint();
    };
    s.sync = sync;
    const setUrl = (url) => {
      input.value = s.url = url;
      if (url && s.items.length) remember(url, { items: s.items, album: s.album, albumUrl: s.albumUrl, sig: s.sig });
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const commit = () => { const keep = s.keep; s.keep = ""; setUrl(keep || (s.items.length > 1 ? s.albumUrl : s.items[0]?.link || "")); };

    const sendOne = async (blob, src) => {
      const r = await Store.uploadShot(blob, s.album ? { album: s.album, sig: s.sig } : {});
      Object.assign(s, { album: r.album, albumUrl: r.albumUrl, sig: r.sig });
      blobs.set(r.link, { blob, src });
      s.items = [...s.items, { link: r.link, thumb: r.thumb }];
    };
    // собрать новый альбом из прежних картинок: убрать картинку из готового альбома imgpile не позволяет
    const rebuild = async (items) => {
      const old = { items: s.items, album: s.album, albumUrl: s.albumUrl, sig: s.sig };
      try {
        const list = await Promise.all(items.map(async (it) => ({ blob: await blobOf(it), src: blobs.get(it.link)?.src || it.thumb })));
        Object.assign(s, { items: [], album: null });
        for (const x of list) await sendOne(x.blob, x.src);
      } catch (x) {
        Object.assign(s, old);
        throw new Error(x.message && !(x instanceof TypeError) ? x.message : "Не удалось пересобрать альбом. Очистите поле и вставьте нужные скриншоты заново");
      }
    };
    // операции с полем идут по очереди
    const run = (job) => {
      s.busy++; s.error = ""; paint();
      input.dispatchEvent(new Event("input", { bubbles: true })); // форма увидит, что поле ещё не готово
      s.queue = s.queue.then(job).catch((x) => (s.error = x.message)).then(() => { s.busy--; if (!s.busy) { input.setCustomValidity(""); commit(); } paint(); });
      return s.queue;
    };
    const addFiles = (files) => {
      if (!files.length || input.disabled || input.readOnly) return;
      sync();
      const waiting = files.map((f) => ({ file: f, src: URL.createObjectURL(f) }));
      s.waiting.push(...waiting);
      const before = input.value.trim();
      if (!s.items.length && before && !s.busy) s.undo = before; // чужая ссылка: заменяем, но её можно вернуть
      run(async () => {
        try {
          if (s.items.length && !s.album) await rebuild(s.items);
          for (const w of waiting) {
            await sendOne(await prepare(w.file), w.src);
            s.waiting = s.waiting.filter((x) => x !== w); paint();
          }
        } finally {
          s.waiting = s.waiting.filter((x) => !waiting.includes(x));
          if (!s.items.length && s.undo) restore();
        }
      });
    };
    const restore = () => { const url = s.undo; Object.assign(s, { album: null, albumUrl: null, sig: null, undo: "" }, recordOf(url)); s.keep = url; };
    const remove = (i) => run(async () => {
      const rest = s.items.filter((_, k) => k !== i);
      if (rest.length > 1) await rebuild(rest);
      else Object.assign(s, { items: rest, album: null, albumUrl: null, sig: null });
    });

    input.addEventListener("paste", (ev) => {
      const files = [...(ev.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
      if (!files.length || ev.clipboardData.getData("text/plain").trim()) return; // обычный текст или ссылка
      ev.preventDefault(); addFiles(files);
    });
    add.onclick = () => {
      const pick = document.createElement("input");
      pick.type = "file"; pick.accept = "image/png,image/jpeg,image/webp,image/bmp"; pick.multiple = true;
      pick.onchange = () => addFiles([...pick.files]);
      pick.click();
    };
    strip.addEventListener("click", (ev) => {
      if (ev.target.closest("a")) return;
      ev.preventDefault(); // внутри label щелчок не должен уводить фокус в поле
      const del = ev.target.closest("[data-del]"), open = ev.target.closest("[data-open]");
      if (del && !del.disabled) remove(+del.dataset.del);
      else if (open) viewer?.(s.items.map((x) => blobs.get(x.link)?.src || x.link), +open.dataset.open);
      else if (ev.target.closest("[data-undo]")) { restore(); commit(); paint(); }
    });
    box.addEventListener("dragover", () => box.classList.add("over"));
    box.addEventListener("dragleave", (ev) => { if (!box.contains(ev.relatedTarget)) box.classList.remove("over"); });
    box.addEventListener("drop", (ev) => {
      box.classList.remove("over");
      const files = [...ev.dataTransfer.files];
      if (files.length) { ev.preventDefault(); addFiles(files); }
    });
    input.addEventListener("input", sync);
    sync();
  }

  const inside = (root) => [...root.querySelectorAll("input[data-shot]")].map((i) => fields.get(i)).filter(Boolean);
  // значения могли поменяться программно (подстановка по номеру договора)
  ["input", "change"].forEach((n) => document.addEventListener(n, () => inside(document).forEach((s) => s.sync())));
  // файл, брошенный мимо поля, не должен открываться вместо сайта (несохранённая форма пропала бы)
  const hasFiles = (ev) => [...(ev.dataTransfer?.types || [])].includes("Files");
  document.addEventListener("dragover", (ev) => { if (hasFiles(ev) && !ev.target.closest?.("input[type=file]")) { ev.preventDefault(); document.body.classList.add("dragging"); } });
  document.addEventListener("dragleave", (ev) => { if (!ev.relatedTarget) document.body.classList.remove("dragging"); });
  document.addEventListener("drop", (ev) => { document.body.classList.remove("dragging"); if (hasFiles(ev) && !ev.target.closest?.("input[type=file]")) ev.preventDefault(); });

  return {
    bind: (root) => root.querySelectorAll("input[data-shot]:not([readonly])").forEach(attach),
    busy: (root) => inside(root).some((s) => s.busy),
    ready: (root) => Promise.all(inside(root).map((s) => s.queue)),
    setViewer: (f) => (viewer = f),
  };
})();
