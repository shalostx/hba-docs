// Превью поста: показывает текст с BB-кодами так, как он будет выглядеть на forum.gta5rp.com.
// Размеры и цвета сняты с опубликованной жалобы; шаблон включает этот вид через forumPost: true.
window.ForumPost = (() => {
  const e = HBA.escape;
  const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  // BB-коды: [URL], обычные ссылки, [B] [I] [U] [S], [LEFT] [CENTER] [RIGHT]. Остальное остаётся текстом
  function bb(text) {
    let html = e(text).replace(/\[URL=(?:&#39;|&quot;)?(.*?)(?:&#39;|&quot;)?\]([\s\S]*?)\[\/URL\]|https?:\/\/[^\s<>[\]]+/gi, (all, url, label) => {
      if (label === undefined) { const tail = /(?:&quot;|&#39;|&gt;|[.,;:!?)»])*$/.exec(all)[0], u = all.slice(0, all.length - tail.length); return link(u, u) + tail; }
      return /^https?:\/\/\S+$/i.test(url) ? link(url, label) : label; // ссылка ещё не заполнена
    });
    for (let was = ""; was !== html;) {
      was = html;
      html = html.replace(/\[([BIUS])\]((?:(?!\[\1\])[\s\S])*?)\[\/\1\]/gi, (_, tag, x) => `<${tag.toLowerCase()}>${x}</${tag.toLowerCase()}>`);
    }
    // выравнивание — отдельный блок; один перенос строки сразу после него форум не показывает
    return html.replace(/\[(LEFT|CENTER|RIGHT)\]([\s\S]*?)\[\/\1\]\n?/gi, (_, side, x) => `<div style="text-align:${side.toLowerCase()}">${x}</div>`);
  }
  const html = (title, text) => `<div class="fpost"><div class="fp-title">${e(title)}</div>
    <div class="fp-msg"><div class="fp-user"><svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="48"/><path d="M48 48a16 16 0 1 0 0-32 16 16 0 0 0 0 32Zm-30 30a30 24 0 0 1 60 0 48 48 0 0 1-60 0Z"/></svg><div><b>Ник на форуме</b><span>Пользователь</span></div></div>
    <div class="fp-main"><div class="fp-head"><span>Только что</span><span>#1</span></div><div class="fp-body">${bb(text)}</div></div></div></div>`;

  // пост во всю ширину, как на компьютере
  function open(title, text) {
    const v = document.createElement("div"), back = document.activeElement;
    v.className = "viewer"; v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", "Пост на форуме");
    v.innerHTML = `<div class="viewer-bar"><button type="button" class="btn ghost small">✕ Закрыть</button></div><div class="viewer-scroll fp-wide" tabindex="-1">${html(title, text)}</div>`;
    const close = () => { v.remove(); document.removeEventListener("keydown", key); window.removeEventListener("hashchange", close); back?.focus?.(); };
    const key = (ev) => { if (ev.key === "Escape") close(); };
    document.body.appendChild(v);
    v.querySelector("button").onclick = close;
    v.querySelector(".viewer-scroll").onclick = (ev) => { if (ev.target === ev.currentTarget) close(); };
    document.addEventListener("keydown", key); window.addEventListener("hashchange", close);
    v.querySelector("button").focus();
  }
  return { bb, html, open };
})();
