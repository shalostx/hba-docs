# HBA Docs (версия для GitHub Pages)

Сайт для генерации документов по шаблонам. Работает целиком в браузере: документ, PNG-страницы
и PDF создаются на компьютере пользователя, отдельный сервер не нужен.
Вход через Discord, личный кабинет, группы и история документов хранятся в бесплатном Supabase.

Без настройки Supabase сайт открывается в **демо-режиме**: вход по введённому нику, всё хранится
только в текущем браузере. Так можно проверить сайт, открыв `index.html` двойным щелчком.

## Шаблоны

| Шаблон | Файл | Доступ по умолчанию |
|---|---|---|
| Юридический договор | `templates/legal_contract.js` | все |
| Постановление о кадровых изменениях | `templates/staff_order.js` | Deputy Head и выше |
| Адвокатский запрос (видеофиксация / личные данные) | `templates/lawyer_request.js` | Lawyer и выше |
| Жалоба в прокуратуру (текст для форума) | `templates/prosecutor_complaint.js` | Lawyer и выше |

Доступ меняется в разделе **Администрирование → Доступ к шаблонам**.

## Группы

| Группа | Должность в документах | Уровень |
|---|---|---|
| Admin | Администратор | 100 |
| Head of the Bar Association | Глава Коллегии Адвокатов | 80 |
| Deputy Head of the Bar Association | Заместитель Главы Коллегии Адвокатов | 60 |
| Lawyer | Адвокат | 10 |

Чем выше уровень, тем больше доступ. Группу видно в личном кабинете, но поменять её может только admin
(раздел **Администрирование → Пользователи**). Admin может также добавлять группы и менять их названия и уровни.
Должность в постановлениях берётся из группы. **Самый первый вошедший пользователь становится admin**, остальные получают Lawyer.
Все права проверяются на стороне Supabase (правила RLS), а не только в интерфейсе.

## Публикация

### Шаг 1. Supabase (база)

1. Зарегистрируйтесь на https://supabase.com и нажмите **New project** (тариф Free).
2. **SQL Editor → New query**: вставьте весь файл `supabase/schema.sql` и нажмите **Run**.
   Файл можно запускать повторно после обновления сайта, данные сохраняются.
3. **Project Settings → API** (или **Data API**): скопируйте **Project URL** и ключ **anon public**
   в `js/config.js` (`SUPABASE_URL` и `SUPABASE_ANON_KEY`).
   Ключ anon публичный, его можно хранить в коде. Ключ `service_role` никуда не вставляйте.

### Шаг 2. Приложение Discord (вход)

1. Откройте https://discord.com/developers/applications → **New Application**, назовите, например, `HBA Docs`.
2. Слева **OAuth2**: скопируйте **Client ID**, нажмите **Reset Secret** и скопируйте **Client Secret**.
3. Там же в **Redirects** нажмите **Add Redirect** и вставьте адрес
   `https://<ваш-проект>.supabase.co/auth/v1/callback` (его показывает Supabase на следующем шаге). Сохраните.
4. В Supabase: **Authentication → Sign In / Providers → Discord**: включите, вставьте Client ID и Client Secret, **Save**.
   Здесь же видно поле **Callback URL**, это и есть адрес для пункта 3.
5. В Supabase: **Authentication → URL Configuration**: в **Site URL** укажите адрес сайта на GitHub Pages
   (`https://<ваш-логин>.github.io/hba-docs/`), и добавьте его же в **Redirect URLs**.

### Шаг 3. GitHub Pages (сайт)

1. На https://github.com нажмите **New repository**, назовите `hba-docs`, тип **Public**.
2. **Add file → Upload files**: перетащите все файлы и папки этого проекта, **Commit changes**.
3. **Settings → Pages**: Source **Deploy from a branch**, Branch **main**, папка **/ (root)**, **Save**.
4. Через 1–2 минуты сайт откроется по адресу `https://<ваш-логин>.github.io/hba-docs/`.
   Войдите через Discord первым, чтобы стать admin.

Вход через Discord работает только на опубликованном сайте (по адресу https://…), не при открытии файла с диска.

## Как добавить новый шаблон

1. Скопировать `templates/legal_contract.js` (многостраничный) или `templates/staff_order.js` (одна страница)
   в `templates/<id>.js` и поменять `id`, `name`, поля (`fields`), стили (`css`) и текст (`render`).
   В `render` доступны введённые поля, `lawyer` (данные из личного кабинета) и картинки `images` из `assets/*.png`.
   Многостраничный документ режется на страницы по блокам верхнего уровня; класс `break-before`
   начинает блок с новой страницы, `keep-together` не даёт блок разорвать.
2. Подключить файл в `index.html` строкой `<script src="templates/<id>.js"></script>`.
3. Если нужна минимальная группа, задать её в разделе «Доступ к шаблонам».

Если добавили картинку в `assets/` или шрифт в `assets/fonts/`, пересоберите встроенные файлы:
`python tools/build_assets.py`.
