-- Выполнить в Supabase: SQL Editor → New query → вставить весь файл → Run.
-- Файл можно запускать повторно (например, после обновления сайта): данные не теряются.

-- ============ Группы ============
-- Чем выше level, тем больше прав. Группа admin управляет пользователями, группами и доступом к шаблонам.
create table if not exists public.groups (
  id text primary key,
  name text not null,                  -- название по-английски (Title 1 — … в постановлениях)
  level int not null check (level between 1 and 1000),
  created_at timestamptz not null default now()
);
alter table public.groups add column if not exists name_ru text not null default '';   -- должность по-русски
insert into public.groups (id, name, name_ru, level) values
  ('admin', 'Admin', 'Администратор', 100),
  ('head', 'Head of the Bar Association', 'Глава Коллегии Адвокатов', 80),
  ('deputy', 'Deputy Head of the Bar Association', 'Заместитель Главы Коллегии Адвокатов', 60),
  ('senior', 'Senior Lawyer', 'Старший Адвокат', 30),
  ('lawyer', 'Lawyer', 'Адвокат', 10)
on conflict (id) do nothing;
update public.groups set name_ru = 'Администратор' where id = 'admin' and name_ru = '';
update public.groups set name_ru = 'Адвокат' where id = 'lawyer' and name_ru = '';

-- ============ Профили ============
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text,
  full_name text not null default '',
  passport text not null default '',
  phone text not null default '',
  discord text not null default '',
  signature text,                      -- подпись картинкой (data:image/png;base64,...) или null
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists title text not null default 'Адвокат';   -- больше не используется: приписка берётся из группы
alter table public.profiles add column if not exists passport_link text not null default '';   -- ссылка на скриншот паспорта
alter table public.profiles add column if not exists group_id text not null default 'lawyer'
  references public.groups (id) on delete restrict;

-- ============ Доступ к шаблонам ============
-- Минимальная группа для шаблона. Нет строки: шаблон доступен всем.
create table if not exists public.template_access (
  template_id text primary key,
  min_group text not null references public.groups (id) on delete restrict
);
-- постановление о кадровых изменениях: с Deputy Head и выше
insert into public.template_access (template_id, min_group) values ('staff_order', 'deputy')
on conflict (template_id) do nothing;

-- переход со старой группы hba-high (прошлая версия) на deputy
do $$ begin
  if exists (select 1 from public.groups where id = 'hba-high') then
    update public.profiles set group_id = 'deputy' where group_id = 'hba-high';
    update public.template_access set min_group = 'deputy' where min_group = 'hba-high';
    delete from public.groups where id = 'hba-high';
  end if;
end $$;

-- ============ Документы ============
create table if not exists public.documents (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  template text not null,
  title text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists documents_user_idx on public.documents (user_id, id desc);
alter table public.documents add column if not exists updated_at timestamptz;
alter table public.documents add column if not exists draft boolean not null default false;   -- черновик

-- ============ Чёрный список, журнал действий, объявления ============
alter table public.profiles add column if not exists discord_id text;   -- id аккаунта Discord (для чёрного списка)
update public.profiles p set discord_id = coalesce(u.raw_user_meta_data ->> 'provider_id', u.raw_user_meta_data ->> 'sub')
from auth.users u where u.id = p.id and p.discord_id is null;

-- заблокированные: по аккаунту на сайте и по Discord id (чтобы не зашёл снова после удаления аккаунта)
create table if not exists public.blacklist (
  id bigint generated always as identity primary key,
  user_id uuid,
  discord_id text,
  nick text not null default '',
  reason text not null default '',
  created_at timestamptz not null default now()
);

-- журнал действий: пишется только сервером (триггеры и функции ниже), читает только admin
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid default auth.uid(),
  actor_name text not null default '',
  action text not null,
  target text not null default '',
  details text not null default ''
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);

-- объявления и changelog от администратора
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  kind text not null default 'news' check (kind in ('news', 'changelog')),
  title text not null,
  body text not null default '',
  author_name text not null default '',
  created_at timestamptz not null default now()
);

-- ============ Вход по логину и коды приглашения ============
-- логин для входа (вход по логину и паролю; у старых аккаунтов Discord пусто, пока не зададут)
alter table public.profiles add column if not exists login text;
create unique index if not exists profiles_login_idx on public.profiles (lower(login));

-- одноразовые коды приглашения: регистрация только по коду (кроме самого первого пользователя)
create table if not exists public.invites (
  code text primary key,
  created_by uuid references public.profiles (id) on delete set null,
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  used_by uuid references public.profiles (id) on delete set null,
  used_by_name text,
  used_at timestamptz
);

-- ============ Функции проверки прав ============
create or replace function public.my_level() returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select g.level from public.profiles p join public.groups g on g.id = p.group_id
                   where p.id = auth.uid()), 0)
$$;

create or replace function public.is_banned() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blacklist b left join public.profiles p on p.id = auth.uid()
                 where b.user_id = auth.uid() or (b.discord_id is not null and b.discord_id = p.discord_id))
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and group_id = 'admin') and not public.is_banned()
$$;

-- запись в журнал действий от имени текущего пользователя
create or replace function public.log_action(act text, tgt text default '', det text default '') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, actor_name, action, target, details)
  values (auth.uid(), coalesce((select coalesce(nullif(full_name, ''), username, '') from public.profiles where id = auth.uid()), 'система'),
          act, coalesce(tgt, ''), coalesce(det, ''))
$$;
revoke execute on function public.log_action(text, text, text) from public, anon, authenticated;

create or replace function public.can_use_template(t text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select g.level from public.template_access a join public.groups g on g.id = a.min_group
                   where a.template_id = t), 0) <= public.my_level()
$$;

-- Смена группы пользователя: admin — любую (нельзя оставить сайт без админов);
-- Глава (head) — только назначить заместителем (deputy) или снять до адвоката (lawyer).
create or replace function public.set_user_group(target uuid, new_group text) returns void
language plpgsql security definer set search_path = '' as $$
declare cur text := (select group_id from public.profiles where id = target);
begin
  if public.is_admin() then
    if new_group <> 'admin' and cur = 'admin'
       and (select count(*) from public.profiles where group_id = 'admin') <= 1 then
      raise exception 'Нельзя убрать последнего admin';
    end if;
  elsif public.is_head() then
    if target = auth.uid() or cur not in ('lawyer', 'senior', 'deputy') or new_group not in ('lawyer', 'senior', 'deputy') then
      raise exception 'Глава может только назначать адвокатов, старших адвокатов и заместителей';
    end if;
  else
    raise exception 'Только admin может менять группы';
  end if;
  update public.profiles set group_id = new_group where id = target;
  perform public.log_action('Смена группы', (select coalesce(nullif(full_name, ''), login, username) from public.profiles where id = target), new_group);
end $$;

-- Глава Коллегии (head): приглашения и назначение заместителей
create or replace function public.is_head() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and group_id = 'head') and not public.is_banned()
$$;
create or replace function public.can_invite() returns boolean
language sql stable security definer set search_path = '' as $$ select public.is_admin() or public.is_head() $$;

-- новый одноразовый код приглашения (admin и Глава)
create or replace function public.create_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  if not public.can_invite() then raise exception 'Коды приглашения создают только admin и Глава'; end if;
  c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into public.invites (code, created_by, created_by_name)
  values (c, auth.uid(), coalesce((select coalesce(nullif(full_name, ''), login, username, '') from public.profiles where id = auth.uid()), ''));
  perform public.log_action('Код приглашения создан', c, '');
  return c;
end $$;

-- проверка кода перед регистрацией (доступна без входа; сам код всё равно проверяется при создании аккаунта)
create or replace function public.check_invite(c text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.invites where code = upper(trim(c)) and used_at is null)
$$;

-- список сотрудников для Главы (без паспортов и подписей)
create or replace function public.list_staff()
returns table (id uuid, login text, username text, full_name text, group_id text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_invite() then raise exception 'Недостаточно прав'; end if;
  return query select p.id, p.login, p.username, p.full_name, p.group_id, p.created_at from public.profiles p order by p.created_at;
end $$;

-- логин для старого аккаунта (вход через Discord): пароль задаётся через Supabase Auth, здесь запоминается логин
create or replace function public.set_my_login(lg text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  lg := lower(trim(lg));
  if lg !~ '^[a-z0-9_.-]{3,32}$' then raise exception 'Логин: 3–32 символа, латиница, цифры, точка, _ или -'; end if;
  if exists (select 1 from public.profiles where lower(login) = lg and id <> auth.uid()) then raise exception 'Такой логин уже занят'; end if;
  update public.profiles set login = lg where id = auth.uid();
  perform public.log_action('Задан логин', lg, '');
end $$;

-- Удаление аккаунта (вместе с его документами): только admin, себя и последнего admin удалить нельзя
create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  if not public.is_admin() then raise exception 'Только admin может удалять аккаунты'; end if;
  if target = auth.uid() then raise exception 'Нельзя удалить свой аккаунт'; end if;
  select coalesce(nullif(full_name, ''), username, '') into who from public.profiles where id = target;
  perform public.log_action('Аккаунт удалён', who, '');
  begin
    delete from auth.users where id = target;   -- вместе с аккаунтом удаляются профиль и документы
  exception when insufficient_privilege then
    delete from public.documents where user_id = target;
    delete from public.profiles where id = target;
  end;
end $$;

-- Чёрный список: заблокированный не может входить в данные сайта; admin заблокировать нельзя
create or replace function public.ban_user(target uuid, why text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  if not public.is_admin() then raise exception 'Только admin может блокировать'; end if;
  select * into p from public.profiles where id = target;
  if p.id is null then raise exception 'Пользователь не найден'; end if;
  if p.group_id = 'admin' then raise exception 'Нельзя заблокировать admin'; end if;
  insert into public.blacklist (user_id, discord_id, nick, reason)
  values (p.id, p.discord_id, coalesce(nullif(p.full_name, ''), p.username, ''), coalesce(why, ''));
  perform public.log_action('Блокировка', coalesce(nullif(p.full_name, ''), p.username, ''), coalesce(why, ''));
end $$;

create or replace function public.unban(ban_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare n text;
begin
  if not public.is_admin() then raise exception 'Только admin может разблокировать'; end if;
  delete from public.blacklist where id = ban_id returning nick into n;
  perform public.log_action('Разблокировка', coalesce(n, ''), '');
end $$;

-- ============ Защита данных (RLS) ============
alter table public.groups enable row level security;
alter table public.profiles enable row level security;
alter table public.template_access enable row level security;
alter table public.documents enable row level security;
alter table public.blacklist enable row level security;
alter table public.audit_log enable row level security;
alter table public.announcements enable row level security;
alter table public.invites enable row level security;

-- группы: читать могут все вошедшие, менять только admin; группу admin удалить нельзя
drop policy if exists "groups read" on public.groups;
drop policy if exists "groups insert" on public.groups;
drop policy if exists "groups update" on public.groups;
drop policy if exists "groups delete" on public.groups;
create policy "groups read" on public.groups for select to authenticated using (true);
create policy "groups insert" on public.groups for insert to authenticated with check (public.is_admin());
create policy "groups update" on public.groups for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "groups delete" on public.groups for delete to authenticated using (public.is_admin() and id <> 'admin');

-- профили: свой профиль видит каждый, admin видит всех
drop policy if exists "own profile read" on public.profiles;
drop policy if exists "own profile update" on public.profiles;
drop policy if exists "profiles read" on public.profiles;
drop policy if exists "profiles update" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
-- admin может править данные других пользователей
create policy "profiles update" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
-- свою группу пользователь сам поменять не может: разрешено менять только эти колонки
-- ============ Права доступа к таблицам ============
-- В новых проектах Supabase таблицы больше не открываются для сайта автоматически,
-- поэтому права выдаются явно. Кто что видит и меняет, дальше решают политики RLS.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.groups, public.template_access to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, delete on public.documents to authenticated;
grant select on public.blacklist, public.audit_log to authenticated;
grant select, insert, delete on public.announcements to authenticated;
grant select, delete on public.invites to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.my_level(), public.is_admin(), public.is_banned(), public.can_use_template(text),
  public.set_user_group(uuid, text), public.admin_delete_user(uuid), public.ban_user(uuid, text), public.unban(bigint),
  public.is_head(), public.can_invite(), public.create_invite(), public.list_staff(), public.set_my_login(text) to authenticated;
grant execute on function public.check_invite(text) to anon, authenticated;
revoke update on public.profiles from authenticated, anon;
grant update (full_name, passport, phone, discord, signature, title, passport_link) on public.profiles to authenticated;

-- доступ к шаблонам: читать могут все, менять только admin
drop policy if exists "access read" on public.template_access;
drop policy if exists "access write" on public.template_access;
create policy "access read" on public.template_access for select to authenticated using (true);
create policy "access write" on public.template_access for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- документы: только свои; создать можно только по шаблону, доступному группе пользователя
drop policy if exists "own documents" on public.documents;
drop policy if exists "documents read" on public.documents;
drop policy if exists "documents insert" on public.documents;
drop policy if exists "documents delete" on public.documents;
drop policy if exists "documents update" on public.documents;
-- admin видит и может удалять документы всех; заблокированный ничего не создаёт и не меняет
create policy "documents read" on public.documents for select to authenticated using ((user_id = auth.uid() and not public.is_banned()) or public.is_admin());
create policy "documents insert" on public.documents for insert to authenticated
  with check (user_id = auth.uid() and public.can_use_template(template) and not public.is_banned());
create policy "documents delete" on public.documents for delete to authenticated using (user_id = auth.uid() or public.is_admin());
-- правка своих документов (шаблон и автора менять нельзя), только если шаблон всё ещё доступен
create policy "documents update" on public.documents for update to authenticated
  using (user_id = auth.uid() and public.can_use_template(template) and not public.is_banned())
  with check (user_id = auth.uid() and public.can_use_template(template) and not public.is_banned());
revoke update on public.documents from authenticated, anon;
grant update (title, data, updated_at, draft) on public.documents to authenticated;

-- чёрный список и журнал видит только admin; меняются только через функции выше
drop policy if exists "blacklist read" on public.blacklist;
create policy "blacklist read" on public.blacklist for select to authenticated using (public.is_admin());
drop policy if exists "log read" on public.audit_log;
create policy "log read" on public.audit_log for select to authenticated using (public.is_admin());

-- объявления: читают все вошедшие, пишет и удаляет admin
-- коды приглашения: admin видит все, Глава — свои; удалить можно только неиспользованный
drop policy if exists "invites read" on public.invites;
drop policy if exists "invites delete" on public.invites;
create policy "invites read" on public.invites for select to authenticated using (public.is_admin() or (public.is_head() and created_by = auth.uid()));
create policy "invites delete" on public.invites for delete to authenticated
  using (used_at is null and (public.is_admin() or (public.is_head() and created_by = auth.uid())));

drop policy if exists "news read" on public.announcements;
drop policy if exists "news insert" on public.announcements;
drop policy if exists "news delete" on public.announcements;
create policy "news read" on public.announcements for select to authenticated using (true);
create policy "news insert" on public.announcements for insert to authenticated with check (public.is_admin());
create policy "news delete" on public.announcements for delete to authenticated using (public.is_admin());

-- ============ Журнал: автоматические записи ============
create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; who text;
begin
  if tg_table_name = 'documents' then
    r := coalesce(new, old);
    if tg_op = 'INSERT' then perform public.log_action(case when r.draft then 'Черновик создан' else 'Документ создан' end, r.title, r.template);
    elsif tg_op = 'UPDATE' then perform public.log_action(case when new.draft then 'Черновик изменён' else 'Документ изменён' end, r.title, r.template);
    else
      select coalesce(nullif(full_name, ''), username, '') into who from public.profiles where id = old.user_id;
      perform public.log_action('Документ удалён', r.title, case when old.user_id <> auth.uid() then 'владелец: ' || coalesce(who, '') else '' end);
    end if;
  elsif tg_table_name = 'profiles' then
    if row(new.full_name, new.passport, new.phone, new.discord, new.passport_link, new.signature)
       is distinct from row(old.full_name, old.passport, old.phone, old.discord, old.passport_link, old.signature) then
      perform public.log_action(case when new.id = auth.uid() then 'Профиль изменён' else 'Профиль изменён администратором' end,
                                coalesce(nullif(new.full_name, ''), new.username, ''), '');
    end if;
  elsif tg_table_name = 'groups' then
    r := coalesce(new, old);
    perform public.log_action(case tg_op when 'INSERT' then 'Группа добавлена' when 'UPDATE' then 'Группа изменена' else 'Группа удалена' end, r.id, r.name);
  elsif tg_table_name = 'template_access' then
    r := coalesce(new, old);
    perform public.log_action('Доступ к шаблону', r.template_id, case when tg_op = 'DELETE' then 'для всех' else 'с группы ' || r.min_group end);
  elsif tg_table_name = 'announcements' then
    r := coalesce(new, old);
    perform public.log_action(case when tg_op = 'INSERT' then 'Объявление опубликовано' else 'Объявление удалено' end, r.title, r.kind);
  end if;
  return null;
end $$;

drop trigger if exists audit_documents on public.documents;
create trigger audit_documents after insert or update or delete on public.documents for each row execute function public.audit_trigger();
drop trigger if exists audit_profiles on public.profiles;
create trigger audit_profiles after update on public.profiles for each row execute function public.audit_trigger();
drop trigger if exists audit_groups on public.groups;
create trigger audit_groups after insert or update or delete on public.groups for each row execute function public.audit_trigger();
drop trigger if exists audit_access on public.template_access;
create trigger audit_access after insert or update or delete on public.template_access for each row execute function public.audit_trigger();
drop trigger if exists audit_news on public.announcements;
create trigger audit_news after insert or delete on public.announcements for each row execute function public.audit_trigger();

-- автор объявления подставляется сервером
create or replace function public.news_author() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.author_name := coalesce((select coalesce(nullif(full_name, ''), username, '') from public.profiles where id = auth.uid()), '');
  new.created_at := now();
  return new;
end $$;
drop trigger if exists news_author on public.announcements;
create trigger news_author before insert on public.announcements for each row execute function public.news_author();

-- ============ Новый пользователь ============
-- Регистрация по логину и паролю: нужен действующий код приглашения (он сразу становится использованным).
-- Самый первый пользователь регистрируется без кода и становится admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  lg text := nullif(lower(trim(coalesce(m ->> 'login', ''))), '');
  inv_code text := upper(trim(coalesce(m ->> 'invite', '')));
  first_user boolean := not exists (select 1 from public.profiles);
  nick text := regexp_replace(coalesce(m ->> 'user_name', m ->> 'preferred_username', m ->> 'full_name', m ->> 'name', m ->> 'username', ''), '#0+$', '');
begin
  if not first_user then
    update public.invites set used_at = now(), used_by_name = coalesce(lg, nick) where invites.code = inv_code and used_at is null;
    if not found then raise exception 'INVITE_INVALID: код приглашения неверный или уже использован'; end if;
  end if;
  if lg is not null and lg !~ '^[a-z0-9_.-]{3,32}$' then raise exception 'LOGIN_INVALID'; end if;
  insert into public.profiles (id, username, login, discord, full_name, group_id, discord_id)
  values (new.id, coalesce(lg, nullif(nick, '')), lg, case when lg is null then nick else '' end, '',
          case when exists (select 1 from public.profiles where group_id = 'admin') then 'lawyer' else 'admin' end,
          case when lg is null then coalesce(m ->> 'provider_id', m ->> 'sub') end);
  if not first_user then update public.invites set used_by = new.id where invites.code = inv_code; end if;
  insert into public.audit_log (actor, actor_name, action, target, details)
  values (new.id, coalesce(lg, nick), 'Новый пользователь', coalesce(lg, nick), case when first_user then '' else 'код ' || inv_code end);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Если admin ещё нет (база создана старой версией), им станет самый первый зарегистрированный.
update public.profiles set group_id = 'admin'
where id = (select id from public.profiles order by created_at limit 1)
  and not exists (select 1 from public.profiles where group_id = 'admin');
