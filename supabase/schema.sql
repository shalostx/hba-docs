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

-- ============ Вход по логину и заявки ============
-- логин для входа (вход по логину и паролю; у старых аккаунтов Discord пусто, пока не зададут)
alter table public.profiles add column if not exists login text;
create unique index if not exists profiles_login_idx on public.profiles (lower(login));

-- Заявка: new (аккаунт создан, заявка не отправлена) → pending (на рассмотрении) → approved или rejected.
-- Все, кто был зарегистрирован до появления заявок, при первом запуске получают approved.
alter table public.profiles add column if not exists status text not null default 'approved'
  check (status in ('new', 'pending', 'approved', 'rejected'));
alter table public.profiles alter column status set default 'new';
alter table public.profiles add column if not exists applied_at timestamptz;                        -- когда отправлена заявка
alter table public.profiles add column if not exists reviewed_at timestamptz;                       -- когда принято решение
alter table public.profiles add column if not exists reviewed_by_name text not null default '';     -- кто принял решение
alter table public.profiles add column if not exists reject_reason text not null default '';        -- причина последнего отказа

-- ============ Функции проверки прав ============
create or replace function public.is_banned() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blacklist b left join public.profiles p on p.id = auth.uid()
                 where b.user_id = auth.uid() or (b.discord_id is not null and b.discord_id = p.discord_id))
$$;

-- Полный доступ к сайту: заявка одобрена и пользователь не в чёрном списке.
-- Политики всех таблиц с данными должны требовать is_approved(): до одобрения доступен только свой профиль.
create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved') and not public.is_banned()
$$;

-- уровень группы; 0, пока заявка не одобрена
create or replace function public.my_level() returns int
language sql stable security definer set search_path = '' as $$
  select case when public.is_approved() then coalesce((select g.level from public.profiles p join public.groups g on g.id = p.group_id
                                                       where p.id = auth.uid()), 0) else 0 end
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_approved() and exists (select 1 from public.profiles where id = auth.uid() and group_id = 'admin')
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
  select public.is_approved() and coalesce((select g.level from public.template_access a join public.groups g on g.id = a.min_group
                                            where a.template_id = t), 0) <= public.my_level()
$$;

-- Смена группы пользователя: admin — любую (нельзя оставить сайт без админов);
-- Глава (head) — только назначить заместителем (deputy) или снять до адвоката (lawyer).
create or replace function public.set_user_group(target uuid, new_group text) returns void
language plpgsql security definer set search_path = '' as $$
declare cur text := (select group_id from public.profiles where id = target);
begin
  if exists (select 1 from public.profiles where id = target and status <> 'approved') then
    raise exception 'Сначала одобрите заявку этого пользователя';
  end if;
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

-- Глава Коллегии (head): назначение адвокатов и заместителей
create or replace function public.is_head() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_approved() and exists (select 1 from public.profiles where id = auth.uid() and group_id = 'head')
$$;

-- ============ Заявки ============
-- рассматривают заявки все с уровнем заместителя (deputy) и выше
create or replace function public.can_review() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_level() >= coalesce((select level from public.groups where id = 'deputy'), 60)
$$;

-- отправить свою заявку (после заполнения личного кабинета; после отказа можно исправить данные и отправить снова)
create or replace function public.submit_application() returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid() for update;
  if p.id is null or public.is_banned() then raise exception 'Недостаточно прав'; end if;
  if p.status not in ('new', 'rejected') then raise exception 'Заявка уже отправлена'; end if;
  if trim(p.full_name) = '' or trim(p.passport) = '' or trim(p.phone) = '' or trim(p.discord) = '' then
    raise exception 'Заполните ФИО, номер паспорта, телефон и Discord';
  end if;
  if trim(p.passport_link) !~* '^https?://\S+$' then
    raise exception 'Укажите ссылку на скриншот паспорта (начинается с https://)';
  end if;
  update public.profiles set status = 'pending', applied_at = now() where id = p.id;
  perform public.log_action('Заявка отправлена', p.full_name, coalesce(p.login, ''));
end $$;

-- заявки на рассмотрении и уже рассмотренные (личные данные одобренных здесь не показываются)
drop function if exists public.list_applications();
create function public.list_applications()
returns table (id uuid, login text, full_name text, passport text, phone text, discord text, passport_link text,
               status text, applied_at timestamptz, reviewed_at timestamptz, reviewed_by_name text, reject_reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_review() then raise exception 'Недостаточно прав'; end if;
  return query
    select p.id, coalesce(p.login, p.username), p.full_name,
           case when p.status = 'approved' then '' else p.passport end, case when p.status = 'approved' then '' else p.phone end,
           p.discord, case when p.status = 'approved' then '' else p.passport_link end,
           p.status, p.applied_at, p.reviewed_at, p.reviewed_by_name, p.reject_reason
    from public.profiles p
    where (p.status = 'pending' or (p.status in ('approved', 'rejected') and p.reviewed_at is not null))
      and not exists (select 1 from public.blacklist b where b.user_id = p.id or (b.discord_id is not null and b.discord_id = p.discord_id))
    order by (p.status = 'pending') desc, coalesce(p.reviewed_at, p.applied_at) desc
    limit 300;
end $$;

create or replace function public.count_applications() returns int
language sql stable security definer set search_path = '' as $$
  select case when public.can_review() then
    (select count(*)::int from public.profiles p where p.status = 'pending'
       and not exists (select 1 from public.blacklist b where b.user_id = p.id or (b.discord_id is not null and b.discord_id = p.discord_id)))
  else 0 end
$$;

-- решение по заявке; при отказе причина обязательна. Отказанную заявку можно потом одобрить.
create or replace function public.review_application(target uuid, approve boolean, why text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  if not public.can_review() then raise exception 'Заявки рассматривают заместитель Главы и выше'; end if;
  if approve is null then raise exception 'Не указано решение'; end if;
  why := trim(coalesce(why, ''));
  select * into p from public.profiles where id = target for update;
  if p.id is null then raise exception 'Заявка не найдена'; end if;
  if not (p.status = 'pending' or (approve and p.status = 'rejected')) then raise exception 'Эта заявка уже рассмотрена'; end if;
  if not approve and why = '' then raise exception 'Укажите причину отказа'; end if;
  update public.profiles set status = case when approve then 'approved' else 'rejected' end, reviewed_at = now(),
    reviewed_by_name = coalesce((select coalesce(nullif(full_name, ''), login, username, '') from public.profiles where id = auth.uid()), ''),
    reject_reason = case when approve then '' else why end
  where id = target;
  perform public.log_action(case when approve then 'Заявка одобрена' else 'Заявка отклонена' end, coalesce(nullif(p.full_name, ''), p.login, p.username), why);
end $$;

-- список сотрудников для Главы (без паспортов и подписей)
create or replace function public.list_staff()
returns table (id uuid, login text, username text, full_name text, group_id text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_admin() or public.is_head()) then raise exception 'Недостаточно прав'; end if;
  return query select p.id, p.login, p.username, p.full_name, p.group_id, p.created_at from public.profiles p where p.status = 'approved' order by p.created_at;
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
    delete from public.clients where user_id = target;   -- вместе с делами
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

-- группы: читать могут все одобренные, менять только admin; группу admin удалить нельзя
drop policy if exists "groups read" on public.groups;
drop policy if exists "groups insert" on public.groups;
drop policy if exists "groups update" on public.groups;
drop policy if exists "groups delete" on public.groups;
create policy "groups read" on public.groups for select to authenticated using (public.is_approved());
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
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.my_level(), public.is_admin(), public.is_banned(), public.can_use_template(text),
  public.set_user_group(uuid, text), public.admin_delete_user(uuid), public.ban_user(uuid, text), public.unban(bigint),
  public.is_head(), public.list_staff(), public.set_my_login(text),
  public.is_approved(), public.can_review(), public.submit_application(), public.list_applications(), public.count_applications(),
  public.review_application(uuid, boolean, text) to authenticated;
revoke update on public.profiles from authenticated, anon;
grant update (full_name, passport, phone, discord, signature, title, passport_link) on public.profiles to authenticated;

-- доступ к шаблонам: читать могут все одобренные, менять только admin
drop policy if exists "access read" on public.template_access;
drop policy if exists "access write" on public.template_access;
create policy "access read" on public.template_access for select to authenticated using (public.is_approved());
create policy "access write" on public.template_access for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- документы: только свои; создать можно только по шаблону, доступному группе пользователя
drop policy if exists "own documents" on public.documents;
drop policy if exists "documents read" on public.documents;
drop policy if exists "documents insert" on public.documents;
drop policy if exists "documents delete" on public.documents;
drop policy if exists "documents update" on public.documents;
-- admin видит и может удалять документы всех; неодобренный или заблокированный ничего не создаёт и не меняет
create policy "documents read" on public.documents for select to authenticated using ((user_id = auth.uid() and public.is_approved()) or public.is_admin());
create policy "documents insert" on public.documents for insert to authenticated
  with check (user_id = auth.uid() and public.can_use_template(template) and public.is_approved());
create policy "documents delete" on public.documents for delete to authenticated using (user_id = auth.uid() or public.is_admin());
-- правка своих документов (шаблон и автора менять нельзя), только если шаблон всё ещё доступен
create policy "documents update" on public.documents for update to authenticated
  using (user_id = auth.uid() and public.can_use_template(template) and public.is_approved())
  with check (user_id = auth.uid() and public.can_use_template(template) and public.is_approved());
revoke update on public.documents from authenticated, anon;
grant update (title, data, updated_at, draft) on public.documents to authenticated;

-- чёрный список и журнал видит только admin; меняются только через функции выше
drop policy if exists "blacklist read" on public.blacklist;
create policy "blacklist read" on public.blacklist for select to authenticated using (public.is_admin());
drop policy if exists "log read" on public.audit_log;
create policy "log read" on public.audit_log for select to authenticated using (public.is_admin());

-- объявления: читают все одобренные, пишет и удаляет admin
drop policy if exists "news read" on public.announcements;
drop policy if exists "news insert" on public.announcements;
drop policy if exists "news delete" on public.announcements;
create policy "news read" on public.announcements for select to authenticated using (public.is_approved());
create policy "news insert" on public.announcements for insert to authenticated with check (public.is_admin());
create policy "news delete" on public.announcements for delete to authenticated using (public.is_admin());

-- ============ Прочитанные уведомления ============
-- Сами уведомления сайт считает по документам, здесь хранятся только ключи прочитанных (каждый видит и меняет свои).
create table if not exists public.notification_reads (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (length(key) <= 200),
  read_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.notification_reads enable row level security;
revoke all on public.notification_reads from anon, authenticated;
grant select, insert on public.notification_reads to authenticated;
drop policy if exists "reads read" on public.notification_reads;
drop policy if exists "reads insert" on public.notification_reads;
create policy "reads read" on public.notification_reads for select to authenticated using (user_id = auth.uid() and public.is_approved());
create policy "reads insert" on public.notification_reads for insert to authenticated with check (user_id = auth.uid() and public.is_approved());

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
-- привязка к делу (client_id, case_id) в журнал не пишется
create trigger audit_documents after insert or update of title, data, draft or delete on public.documents for each row execute function public.audit_trigger();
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
-- Регистрация по логину и паролю открыта всем, но новый аккаунт получает статус new: до одобрения заявки
-- человеку доступен только личный кабинет. Самый первый пользователь сразу одобрен и становится admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  lg text := nullif(lower(trim(coalesce(m ->> 'login', ''))), '');
  first_admin boolean := not exists (select 1 from public.profiles where group_id = 'admin');
  nick text := regexp_replace(coalesce(m ->> 'user_name', m ->> 'preferred_username', m ->> 'full_name', m ->> 'name', m ->> 'username', ''), '#0+$', '');
begin
  if lg is not null and lg !~ '^[a-z0-9_.-]{3,32}$' then raise exception 'LOGIN_INVALID'; end if;
  insert into public.profiles (id, username, login, discord, full_name, group_id, status, discord_id)
  values (new.id, coalesce(lg, nullif(nick, '')), lg, case when lg is null then nick else '' end, '',
          case when first_admin then 'admin' else 'lawyer' end, case when first_admin then 'approved' else 'new' end,
          case when lg is null then coalesce(m ->> 'provider_id', m ->> 'sub') end);
  insert into public.audit_log (actor, actor_name, action, target, details)
  values (new.id, coalesce(lg, nick), 'Новый пользователь', coalesce(lg, nick), '');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Если admin ещё нет (база создана старой версией), им станет самый первый зарегистрированный.
update public.profiles set group_id = 'admin', status = 'approved'
where id = (select id from public.profiles order by created_at limit 1)
  and not exists (select 1 from public.profiles where group_id = 'admin');

-- ============ Старые коды приглашения ============
-- Приглашения заменены заявками: функции удаляются, таблица (если была) остаётся архивом без доступа с сайта.
do $$ begin
  if to_regclass('public.invites') is not null then
    drop policy if exists "invites read" on public.invites;
    drop policy if exists "invites delete" on public.invites;
    alter table public.invites enable row level security;
    revoke all on public.invites from anon, authenticated;
  end if;
end $$;
drop function if exists public.create_invite();
drop function if exists public.check_invite(text);
drop function if exists public.can_invite();

-- ============ Клиенты и дела ============
-- Каждый адвокат видит и меняет только своих клиентов и свои дела;
-- заместитель Главы и выше (can_review) может смотреть всех, но не менять.
create table if not exists public.clients (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  full_name text not null check (trim(full_name) <> ''),
  passport text not null default '',
  phone text not null default '',
  discord text not null default '',
  passport_link text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists clients_user_idx on public.clients (user_id, id desc);

create table if not exists public.cases (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id bigint not null,
  number text not null default '',     -- номер юр. договора, по нему документы сами попадают в дело
  title text not null default '',
  note text not null default '',
  closed_at timestamptz,               -- пусто: дело открыто
  created_at timestamptz not null default now(),
  unique (id, user_id),
  -- дело можно завести только на своего клиента; вместе с клиентом удаляются его дела
  foreign key (client_id, user_id) references public.clients (id, user_id) on delete cascade
);
create index if not exists cases_user_idx on public.cases (user_id, id desc);
create index if not exists cases_client_idx on public.cases (client_id);

-- привязка документа к клиенту и делу того же адвоката; при удалении клиента или дела документ остаётся
alter table public.documents add column if not exists client_id bigint;
alter table public.documents add column if not exists case_id bigint;
create index if not exists documents_client_idx on public.documents (client_id);
create index if not exists documents_case_idx on public.documents (case_id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'documents_client_fk') then
    alter table public.documents add constraint documents_client_fk foreign key (client_id, user_id)
      references public.clients (id, user_id) on delete set null (client_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'documents_case_fk') then
    alter table public.documents add constraint documents_case_fk foreign key (case_id, user_id)
      references public.cases (id, user_id) on delete set null (case_id);
  end if;
end $$;
grant update (client_id, case_id) on public.documents to authenticated;

alter table public.clients enable row level security;
alter table public.cases enable row level security;
revoke all on public.clients, public.cases from anon, authenticated;
grant select, insert, delete on public.clients, public.cases to authenticated;
grant update (full_name, passport, phone, discord, passport_link, note) on public.clients to authenticated;
grant update (number, title, note, closed_at) on public.cases to authenticated;
grant usage, select on all sequences in schema public to authenticated;
drop policy if exists "own clients" on public.clients;
create policy "own clients" on public.clients for all to authenticated
  using (user_id = auth.uid() and public.is_approved()) with check (user_id = auth.uid() and public.is_approved());
drop policy if exists "own cases" on public.cases;
create policy "own cases" on public.cases for all to authenticated
  using (user_id = auth.uid() and public.is_approved()) with check (user_id = auth.uid() and public.is_approved());

drop policy if exists "clients review" on public.clients;
create policy "clients review" on public.clients for select to authenticated using (public.can_review());
drop policy if exists "cases review" on public.cases;
create policy "cases review" on public.cases for select to authenticated using (public.can_review());
-- вместе с делом руководство видит и его готовые документы (черновики и документы без клиента не видны)
drop policy if exists "documents review" on public.documents;
create policy "documents review" on public.documents for select to authenticated
  using (client_id is not null and not draft and public.can_review());
-- имена адвокатов, у которых есть клиенты
create or replace function public.case_owners() returns table (id uuid, name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_review() then raise exception 'Недостаточно прав'; end if;
  return query select p.id, coalesce(nullif(p.full_name, ''), p.login, p.username, '') from public.profiles p
    where exists (select 1 from public.clients c where c.user_id = p.id) order by 2;
end $$;
revoke execute on function public.case_owners() from public, anon;
grant execute on function public.case_owners() to authenticated;

-- журнал: добавление и удаление клиентов и дел, закрытие дел
create or replace function public.audit_cases() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  if tg_table_name = 'clients' then
    if tg_op = 'INSERT' then perform public.log_action('Клиент добавлен', new.full_name);
    elsif tg_op = 'UPDATE' then perform public.log_action('Клиент изменён', new.full_name);
    else perform public.log_action('Клиент удалён', old.full_name); end if;
    return null;
  end if;
  select full_name into who from public.clients where id = coalesce(new.client_id, old.client_id);
  if tg_op = 'INSERT' then perform public.log_action('Дело создано', coalesce(nullif(new.number, ''), new.title), who);
  elsif tg_op = 'DELETE' then perform public.log_action('Дело удалено', coalesce(nullif(old.number, ''), old.title), who);
  elsif (new.closed_at is null) <> (old.closed_at is null) then
    perform public.log_action(case when new.closed_at is null then 'Дело открыто снова' else 'Дело закрыто' end, coalesce(nullif(new.number, ''), new.title), who);
  end if;
  return null;
end $$;
drop trigger if exists audit_clients on public.clients;
create trigger audit_clients after insert or update or delete on public.clients for each row execute function public.audit_cases();
drop trigger if exists audit_cases on public.cases;
create trigger audit_cases after insert or update or delete on public.cases for each row execute function public.audit_cases();

-- ============ Загрузка скриншотов ============
-- Счётчик загрузок на imgpile: бесплатный ключ даёт 500 в день на весь сайт. Сами картинки в базе не хранятся.
create table if not exists public.screenshot_uploads (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists screenshot_uploads_at on public.screenshot_uploads (at);
alter table public.screenshot_uploads enable row level security;
revoke all on public.screenshot_uploads from anon, authenticated;

-- Вызывает функция screenshot перед каждой загрузкой. До одобрения заявки тоже можно: нужен скриншот паспорта.
-- За сутки: адвокат 100, новый пользователь 10, все новые вместе 150, весь сайт 490.
create or replace function public.take_upload_slot() returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); ok boolean := public.is_approved(); mine int; fresh int; total int;
begin
  if me is null or public.is_banned() or not exists (select 1 from public.profiles where id = me) then
    raise exception 'Недостаточно прав';
  end if;
  perform pg_advisory_xact_lock(hashtext('screenshot_uploads'));
  delete from public.screenshot_uploads where at < now() - interval '1 day';
  select count(*) filter (where u.user_id = me), count(*) filter (where p.status is distinct from 'approved'), count(*)
    into mine, fresh, total from public.screenshot_uploads u left join public.profiles p on p.id = u.user_id;
  if mine >= (case when ok then 100 else 10 end) then
    raise exception 'Вы загрузили слишком много скриншотов за сутки. Попробуйте позже или вставьте ссылку вручную';
  end if;
  if total >= 490 or (not ok and fresh >= 150) then
    raise exception 'Дневной лимит загрузок на сайте исчерпан. Попробуйте позже или вставьте ссылку вручную';
  end if;
  insert into public.screenshot_uploads (user_id) values (me);
  return me;
end $$;
revoke execute on function public.take_upload_slot() from public, anon;
grant execute on function public.take_upload_slot() to authenticated;
