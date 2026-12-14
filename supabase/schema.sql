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

-- ============ Функции проверки прав ============
create or replace function public.my_level() returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select g.level from public.profiles p join public.groups g on g.id = p.group_id
                   where p.id = auth.uid()), 0)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and group_id = 'admin')
$$;

create or replace function public.can_use_template(t text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select g.level from public.template_access a join public.groups g on g.id = a.min_group
                   where a.template_id = t), 0) <= public.my_level()
$$;

-- Смена группы пользователя: только admin, и нельзя оставить сайт без админов.
create or replace function public.set_user_group(target uuid, new_group text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Только admin может менять группы'; end if;
  if new_group <> 'admin' and (select group_id from public.profiles where id = target) = 'admin'
     and (select count(*) from public.profiles where group_id = 'admin') <= 1 then
    raise exception 'Нельзя убрать последнего admin';
  end if;
  update public.profiles set group_id = new_group where id = target;
end $$;

-- ============ Защита данных (RLS) ============
alter table public.groups enable row level security;
alter table public.profiles enable row level security;
alter table public.template_access enable row level security;
alter table public.documents enable row level security;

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
create policy "profiles update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- свою группу пользователь сам поменять не может: разрешено менять только эти колонки
-- ============ Права доступа к таблицам ============
-- В новых проектах Supabase таблицы больше не открываются для сайта автоматически,
-- поэтому права выдаются явно. Кто что видит и меняет, дальше решают политики RLS.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.groups, public.template_access to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, delete on public.documents to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.my_level(), public.is_admin(), public.can_use_template(text),
  public.set_user_group(uuid, text) to authenticated;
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
create policy "documents read" on public.documents for select to authenticated using (user_id = auth.uid());
create policy "documents insert" on public.documents for insert to authenticated
  with check (user_id = auth.uid() and public.can_use_template(template));
create policy "documents delete" on public.documents for delete to authenticated using (user_id = auth.uid());
-- правка своих документов (шаблон и автора менять нельзя), только если шаблон всё ещё доступен
create policy "documents update" on public.documents for update to authenticated
  using (user_id = auth.uid() and public.can_use_template(template))
  with check (user_id = auth.uid() and public.can_use_template(template));
revoke update on public.documents from authenticated, anon;
grant update (title, data, updated_at) on public.documents to authenticated;

-- ============ Новый пользователь ============
-- Вход через Discord: профиль создаётся автоматически, ник Discord подставляется сам.
-- Самый первый пользователь становится admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nick text := regexp_replace(coalesce(m ->> 'user_name', m ->> 'preferred_username', m ->> 'full_name', m ->> 'name', m ->> 'username', ''), '#0+$', '');
begin
  insert into public.profiles (id, username, discord, full_name, group_id)
  values (new.id, nullif(nick, ''), nick, '',
          case when exists (select 1 from public.profiles where group_id = 'admin') then 'lawyer' else 'admin' end);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Если admin ещё нет (база создана старой версией), им станет самый первый зарегистрированный.
update public.profiles set group_id = 'admin'
where id = (select id from public.profiles order by created_at limit 1)
  and not exists (select 1 from public.profiles where group_id = 'admin');
