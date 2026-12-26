// Автосохранение форм документов в этом браузере: закрытая вкладка или уход со страницы не стирают введённое.
// Запись удаляется, когда документ или черновик сохранён, и сама устаревает через 30 дней.
window.FormKeep = (() => {
  const PRE = "hba-form-", DAYS = 30;
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const fresh = (x) => x && x.v && Date.now() - x.at < DAYS * 864e5;
  function sweep() {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PRE) && !fresh(read(k))) localStorage.removeItem(k);
  }
  // порядок ключей в базе может быть другим, поэтому сравниваем с отсортированными
  const stable = (x) => JSON.stringify(x, (_, o) => (o && typeof o === "object" && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))) : o));

  // id — какая форма у какого пользователя, base — данные документа из базы, с которых началась правка
  function open(id, base = null) {
    const key = PRE + id;
    let from = stable(base), stored = read(key);
    // документ с тех пор сохранили в другом месте: старая копия затёрла бы новые данные
    if (!fresh(stored) || stored.base !== from) stored = null;
    let timer = null, off = false, touched = false, start = null, collect = null, onState = () => {};
    const write = () => {
      clearTimeout(timer); timer = null;
      if (off || !collect) return;
      const x = collect();
      if (stable(x) === start) { localStorage.removeItem(key); return onState(""); } // всё вернули как было
      try { localStorage.setItem(key, JSON.stringify({ ...x, base: from, at: Date.now() })); onState("ok"); }
      catch { onState("fail"); }
    };
    const flush = () => { if (timer) write(); };
    addEventListener("pagehide", flush);
    addEventListener("hashchange", flush);
    document.addEventListener("visibilitychange", flush);
    return {
      stored,
      // collect() → { v: значения полей, pick }; form — чтобы отличить действия человека от автоподстановки при открытии
      watch(form, get, state) {
        collect = get; onState = state;
        if (stored) { touched = true; onState("ok"); }
        const touch = (ev) => { if (!touched && ev.isTrusted) { touched = true; start = stable(collect()); } };
        ["pointerdown", "keydown", "beforeinput", "paste", "drop"].forEach((t) => form.addEventListener(t, touch, true));
      },
      changed() { if (!touched || off) return; clearTimeout(timer); timer = setTimeout(write, 400); },
      forget() { clearTimeout(timer); timer = null; off = true; localStorage.removeItem(key); },
      // черновик сохранён в базу, форма осталась открытой: дальше отсчёт от него
      saved(data) { clearTimeout(timer); timer = null; localStorage.removeItem(key); from = stable(data); start = collect && stable(collect()); onState("saved"); },
    };
  }
  sweep();
  return { open };
})();
