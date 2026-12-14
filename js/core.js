// Общие функции: форматирование, реестр шаблонов, вёрстка страниц, экспорт в PNG/PDF.
window.HBA = (() => {
  const MONTHS_GEN = ["Января", "Февраля", "Марта", "Апреля", "Мая", "Июня",
    "Июля", "Августа", "Сентября", "Октября", "Ноября", "Декабря"];
  const templates = {};

  const parse = (v) => (v ? new Date(v + "T00:00:00") : null);
  const pad = (n) => String(n).padStart(2, "0");

  const api = {
    templates,
    registerTemplate(t) { templates[t.id] = t; },
    escape: (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
    dateLong(v) { const d = parse(v); return d ? `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}` : ""; },
    // ГГГГ-ММ-ДД <-> ДД/ММ/ГГГГ для полей формы
    toDmy(v) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; },
    fromDmy(v) {
      const m = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/.exec((v || "").trim());
      if (!m) return "";
      const d = new Date(+m[3], +m[2] - 1, +m[1]);
      if (d.getDate() !== +m[1] || d.getMonth() !== +m[2] - 1) return "";
      return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
    },
    dateShort(v) { const d = parse(v); return d ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` : ""; },
    money(v) {
      const digits = String(v ?? "").replace(/\D/g, "");
      return digits ? String(parseInt(digits, 10)).replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
    },
    discordEmail(v) { v = String(v ?? "").trim(); return !v ? "" : v.endsWith("@sa.com") ? v : `${v}@sa.com`; },
    compact: (s) => String(s ?? "").replace(/[^\p{L}\p{N}_]/gu, "") || "doc",
  };

  // ---------- шрифты: встраиваем как data: URL, чтобы они попали в PNG ----------
  let fontCssPromise = null;
  const FONTS = [
    ["DocSerif", "normal", "normal", "Tinos-Regular.ttf"],
    ["DocSerif", "bold", "normal", "Tinos-Bold.ttf"],
    ["DocSerif", "normal", "italic", "Tinos-Italic.ttf"],
    ["DocSerif", "bold", "italic", "Tinos-BoldItalic.ttf"],
    ["Signature", "normal", "normal", "GreatVibes-Regular.ttf"],
    ["SigAlexBrush", "normal", "normal", "AlexBrush-Regular.ttf"],
    ["SigAllura", "normal", "normal", "Allura-Regular.ttf"],
    ["SigPinyon", "normal", "normal", "PinyonScript-Regular.ttf"],
    ["SigParisienne", "normal", "normal", "Parisienne-Regular.ttf"],
  ];
  // рукописные шрифты для подписи «Шрифтом из ФИО» (выбираются в личном кабинете)
  api.SIGN_FONTS = ["Signature", "SigAlexBrush", "SigAllura", "SigPinyon", "SigParisienne"];
  // Рисует ФИО выбранным шрифтом в PNG с прозрачным фоном (так подпись одинакова во всех шаблонах)
  api.nameSignature = async (name, family) => {
    await api.fontCss();
    const size = 110, c = document.createElement("canvas"), ctx = c.getContext("2d");
    const font = `normal ${size}px "${family}"`;
    ctx.font = font;
    const m = ctx.measureText(name);
    const left = Math.ceil(m.actualBoundingBoxLeft || 0), right = Math.ceil(m.actualBoundingBoxRight || m.width);
    const up = Math.ceil(m.actualBoundingBoxAscent || size), down = Math.ceil(m.actualBoundingBoxDescent || size * 0.3);
    const pad = 12;
    c.width = left + right + pad * 2; c.height = up + down + pad * 2;
    ctx.font = font; ctx.fillStyle = "#111";
    ctx.fillText(name, pad + left, pad + up);
    return c.toDataURL("image/png");
  };
  api.fontCss = () => (fontCssPromise ||= Promise.all(FONTS.map(async ([fam, w, s, file]) => {
    const url = `data:font/ttf;base64,${window.HBA_ASSETS.fonts[file]}`;
    return `@font-face { font-family: "${fam}"; font-weight: ${w}; font-style: ${s}; src: url("${url}") format("truetype"); }`;
  })).then((rules) => {
    const css = rules.join("\n");
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    // шрифты должны загрузиться до вёрстки, иначе страницы посчитаются с запасным шрифтом
    return Promise.all(FONTS.map(([fam, w, s]) => document.fonts.load(`${s} ${w} 16px "${fam}"`, "АаZz"))).then(() => css);
  }));


  // ---------- вёрстка по страницам ----------
  // Возвращает массив DOM-элементов страниц (уже вставленных в container).
  api.renderPages = async (templateId, values, lawyer, container) => {
    const t = templates[templateId];
    await api.fontCss();
    await document.fonts.ready;
    const images = window.HBA_ASSETS.images; // картинки из assets/*.png по имени файла
    const html = t.render(values, lawyer, { e: api.escape, images, emblem: images.emblem });

    container.innerHTML = "";
    if (!document.getElementById(`css-${t.id}`)) {
      const st = document.createElement("style"); st.id = `css-${t.id}`; st.textContent = t.css; document.head.appendChild(st);
    }
    const src = document.createElement("div");
    src.innerHTML = html;
    const blocks = [...src.children];
    await Promise.all([...src.querySelectorAll("img")].map((img) => img.decode?.().catch(() => {})));

    const pages = [];
    const newPage = () => {
      const page = document.createElement("div");
      page.className = `doc-page doc-${t.id}`;
      Object.assign(page.style, { width: t.page.width, height: t.page.height, padding: t.page.padding });
      const body = document.createElement("div");
      body.className = "doc-body";
      page.appendChild(body);
      container.appendChild(page);
      pages.push(page);
      return body;
    };
    const fits = (body) => {
      const last = body.lastElementChild;
      if (!last) return true;
      const limit = body.getBoundingClientRect().bottom;
      return last.getBoundingClientRect().bottom <= limit + 0.5;
    };

    let body = newPage();
    for (let i = 0; i < blocks.length; i++) {
      const group = [blocks[i]];
      // заголовок не оставляем в конце страницы
      while (/^H\d$/.test(group[group.length - 1].tagName) && i + 1 < blocks.length) group.push(blocks[++i]);
      if (group[0].classList.contains("break-before") && body.childElementCount) body = newPage();
      group.forEach((b) => body.appendChild(b));
      if (!fits(body) && body.childElementCount > group.length) {
        body = newPage();
        group.forEach((b) => body.appendChild(b));
      }
    }
    return pages;
  };

  // ---------- экспорт ----------
  api.pagesToPng = async (pages, templateId) => {
    const t = templates[templateId];
    const out = [];
    for (const page of pages) {
      const canvas = await html2canvas(page, { scale: t.page.pngWidth / page.offsetWidth, backgroundColor: "#ffffff", logging: false });
      out.push(canvas.toDataURL("image/png"));
    }
    return out; // data:image/png;base64,...
  };

  api.pngsToPdf = (pngs, templateId) => {
    const t = templates[templateId];
    const w = parseFloat(t.page.width), h = parseFloat(t.page.height);
    const pdf = new jspdf.jsPDF({ unit: "mm", format: [w, h], orientation: w > h ? "l" : "p" });
    pngs.forEach((png, i) => { if (i) pdf.addPage([w, h]); pdf.addImage(png, "PNG", 0, 0, w, h); });
    return pdf.output("blob");
  };

  api.pngsToZip = async (pngs, base) => {
    const zip = new JSZip();
    pngs.forEach((png, i) => zip.file(`${base}_p${i + 1}.png`, png.split(",")[1], { base64: true }));
    return zip.generateAsync({ type: "blob" });
  };

  api.download = (blobOrUrl, name) => {
    const a = document.createElement("a");
    const url = typeof blobOrUrl === "string" ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    if (typeof blobOrUrl !== "string") setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return api;
})();
