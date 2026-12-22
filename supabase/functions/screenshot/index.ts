// Загрузка скриншотов на imgpile. Работает в Supabase Edge Functions (Deno), имя функции: screenshot.
// Ключ imgpile хранится только в секретах Supabase (IMGPILE_KEY) и в браузер не попадает.
//
// POST /screenshot?album=new             тело: картинка → открывает альбом и кладёт в него картинку
// POST /screenshot?album=КОД&sig=ПОДПИСЬ  тело: картинка → добавляет картинку в свой альбом
// Ответ: { link, thumb, album, albumUrl, sig } или { error }.
const env = (name: string) => (Deno.env.get(name) || "").trim();
const UPLOAD_URL = env("IMGPILE_URL") || "https://imgpile.com/uploads";
const MAX_BYTES = 10 * 1024 * 1024;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors });

// по первым байтам: PNG, JPEG или WebP
const isImage = (b: Uint8Array) => {
  const at = (i: number, ...x: number[]) => x.every((v, k) => b[i + k] === v);
  return at(0, 0x89, 0x50, 0x4e, 0x47) || at(0, 0xff, 0xd8, 0xff) || (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50));
};

// Подпись альбома: добавлять картинки может только тот, кто этот альбом открыл.
const encode = (s: string) => new TextEncoder().encode(s);
const hmacKey = () => crypto.subtle.importKey("raw", encode(env("IMGPILE_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
const sign = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(), encode(text)))].map((x) => x.toString(16).padStart(2, "0")).join("");
const verify = async (text: string, sig: string) => {
  if (!/^[0-9a-f]{64}$/.test(sig)) return false;
  const raw = Uint8Array.from(sig.match(/../g)!, (h) => parseInt(h, 16));
  return crypto.subtle.verify("HMAC", await hmacKey(), raw, encode(text));
};

// Кто загружает: база проверяет вход и дневной лимит (take_upload_slot в schema.sql) и возвращает id пользователя.
async function takeSlot(req: Request) {
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/take_upload_slot`, {
    method: "POST",
    headers: {
      Authorization: req.headers.get("authorization") || "",
      apikey: req.headers.get("apikey") || env("SUPABASE_ANON_KEY"),
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  const data = await res.json().catch(() => null);
  if (res.ok && typeof data === "string") return { user: data };
  if (res.status === 401) return { status: 401, error: "Войдите на сайт заново" };
  if (res.status === 404) return { status: 503, error: "База не обновлена: выполните supabase/schema.sql" };
  return { status: 403, error: data?.message || "Не удалось проверить доступ" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Нужен запрос POST" });
  try {
    if (!env("IMGPILE_KEY")) return reply(503, { error: "Не задан ключ imgpile (секрет IMGPILE_KEY в Supabase)" });
    if (Number(req.headers.get("content-length") || 0) > MAX_BYTES) return reply(413, { error: "Картинка больше 10 МБ" });
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length > MAX_BYTES) return reply(413, { error: "Картинка больше 10 МБ" });
    if (!isImage(bytes)) return reply(415, { error: "Нужна картинка PNG, JPG или WebP" });

    const slot = await takeSlot(req);
    if (!slot.user) return reply(slot.status!, { error: slot.error });

    const query = new URL(req.url).searchParams;
    const album = query.get("album") || "new";
    if (album !== "new" && !(await verify(`${slot.user}:${album}`, query.get("sig") || ""))) {
      return reply(403, { error: "Этот альбом открыт другим пользователем" });
    }

    const target = new URL(UPLOAD_URL);
    target.searchParams.set("album", album);
    const res = await fetch(target, {
      method: "POST",
      headers: { Authorization: `Bearer ${env("IMGPILE_KEY")}`, "Content-Type": "application/octet-stream" },
      body: bytes,
    });
    const data = (await res.json().catch(() => null))?.data;
    if (!res.ok || !data?.urls?.original || !data.album?.slug) {
      console.error("imgpile", res.status, JSON.stringify(data));
      return reply(502, {
        error: res.status === 401 || res.status === 403 ? "imgpile не принял ключ: проверьте секрет IMGPILE_KEY"
          : res.status === 429 ? "Дневной лимит imgpile исчерпан, попробуйте завтра или вставьте ссылку вручную"
          : "imgpile сейчас не отвечает, попробуйте ещё раз или вставьте ссылку вручную",
      });
    }
    return reply(200, {
      link: data.urls.original,
      thumb: data.urls.sm || data.urls.thumb || data.urls.original,
      album: data.album.slug,
      albumUrl: data.album.url,
      sig: await sign(`${slot.user}:${data.album.slug}`),
    });
  } catch (x) {
    console.error(x);
    return reply(502, { error: "Не удалось загрузить скриншот, попробуйте ещё раз" });
  }
});
