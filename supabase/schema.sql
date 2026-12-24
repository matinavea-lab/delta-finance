-- Phinance: esquema del servidor (Supabase / Postgres)
-- Pegar completo en Supabase → SQL Editor → Run. Se puede volver a ejecutar sin perder datos.

-- ---------- Respaldo personal (uno por usuario) ----------
create table if not exists public.backups (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------- Grupos compartidos ----------
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  kind text not null default 'otro',
  invite_code text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 8),
  created_by uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (group_id, user_id)
);

-- kind 'gasto': paid_by pagó amount; split = {member_id: monto} lo que le toca a cada uno
-- kind 'pago':  paid_by le pagó a quien aparece en split = {member_id: monto}
create table if not exists public.group_expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  kind text not null default 'gasto' check (kind in ('gasto', 'pago')),
  description text not null default '',
  amount bigint not null check (amount > 0),
  paid_by uuid not null references public.group_members(id) on delete cascade,
  split jsonb not null default '{}'::jsonb,
  cat text,
  date date not null default current_date,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists group_members_group_idx on public.group_members(group_id);
create index if not exists group_members_user_idx on public.group_members(user_id);
create index if not exists group_expenses_group_idx on public.group_expenses(group_id);

-- foto del grupo (imagen chica, cuadrada, guardada como texto; la pone cualquiera del grupo)
alter table public.groups add column if not exists photo text check (photo is null or char_length(photo) < 300000);

-- ¿El usuario actual pertenece al grupo? (security definer evita recursión en las políticas)
create or replace function public.is_member(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid())
      or exists (select 1 from public.groups where id = gid and created_by = auth.uid());
$$;

-- ---------- Seguridad: cada uno ve solo lo suyo y sus grupos ----------
alter table public.backups enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_expenses enable row level security;

drop policy if exists backups_own on public.backups;
create policy backups_own on public.backups for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups for select using (created_by = auth.uid() or public.is_member(id));
drop policy if exists groups_insert on public.groups;
create policy groups_insert on public.groups for insert with check (created_by = auth.uid());
drop policy if exists groups_update on public.groups;
create policy groups_update on public.groups for update using (public.is_member(id)) with check (public.is_member(id));
drop policy if exists groups_delete on public.groups;
create policy groups_delete on public.groups for delete using (created_by = auth.uid());

drop policy if exists members_select on public.group_members;
create policy members_select on public.group_members for select using (public.is_member(group_id));
drop policy if exists members_insert on public.group_members;
create policy members_insert on public.group_members for insert
  with check (public.is_member(group_id) and (user_id is null or user_id = auth.uid()));
drop policy if exists members_update on public.group_members;
create policy members_update on public.group_members for update
  using (public.is_member(group_id)) with check (public.is_member(group_id));
drop policy if exists members_delete on public.group_members;
create policy members_delete on public.group_members for delete
  using (public.is_member(group_id) and user_id is null
         and not exists (select 1 from public.group_expenses e where e.paid_by = group_members.id and not e.deleted));

drop policy if exists expenses_select on public.group_expenses;
create policy expenses_select on public.group_expenses for select using (public.is_member(group_id));
drop policy if exists expenses_insert on public.group_expenses;
create policy expenses_insert on public.group_expenses for insert with check (public.is_member(group_id));
drop policy if exists expenses_update on public.group_expenses;
create policy expenses_update on public.group_expenses for update
  using (public.is_member(group_id)) with check (public.is_member(group_id));

-- ---------- Invitaciones ----------
-- Ver un grupo por su código (antes de ser miembro): nombre y miembros, sin gastos.
create or replace function public.get_invite(code text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', g.id, 'name', g.name, 'kind', g.kind,
    'already', exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid()),
    'members', coalesce((select json_agg(json_build_object('id', m.id, 'name', m.name, 'claimed', m.user_id is not null) order by m.created_at)
                         from public.group_members m where m.group_id = g.id), '[]'::json))
  from public.groups g where g.invite_code = lower(trim(code));
$$;

-- Unirse: tomar un miembro que el creador ya nombró, o agregarse con un nombre nuevo.
create or replace function public.join_group(code text, member uuid default null, new_name text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare g uuid; mid uuid;
begin
  if auth.uid() is null then raise exception 'Necesitas iniciar sesión'; end if;
  select id into g from public.groups where invite_code = lower(trim(code));
  if g is null then raise exception 'Código no válido'; end if;
  select id into mid from public.group_members where group_id = g and user_id = auth.uid();
  if mid is not null then return g; end if;
  if member is not null then
    update public.group_members set user_id = auth.uid()
      where id = member and group_id = g and user_id is null returning id into mid;
    if mid is null then raise exception 'Ese nombre ya fue tomado por otra persona'; end if;
  else
    if coalesce(trim(new_name), '') = '' then raise exception 'Falta tu nombre'; end if;
    insert into public.group_members(group_id, name, user_id) values (g, left(trim(new_name), 40), auth.uid());
  end if;
  return g;
end $$;

-- Salir de un grupo: el miembro queda en el grupo (con su historial) pero sin cuenta asociada.
create or replace function public.leave_group(gid uuid)
returns void language sql security definer set search_path = public as $$
  update public.group_members set user_id = null where group_id = gid and user_id = auth.uid();
$$;

revoke all on function public.get_invite(text) from public, anon;
revoke all on function public.join_group(text, uuid, text) from public, anon;
revoke all on function public.leave_group(uuid) from public, anon;
grant execute on function public.get_invite(text) to authenticated;
grant execute on function public.join_group(text, uuid, text) to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;

-- Acceso de la app (usuarios con sesión) a las tablas; las reglas RLS de arriba deciden qué filas ve cada uno.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.backups, public.groups, public.group_members, public.group_expenses to authenticated;
revoke all on public.backups, public.groups, public.group_members, public.group_expenses from anon;

-- ---------- Borrar mi cuenta ----------
-- Borra el respaldo y la cuenta. Los grupos que creó pasan a otro integrante con cuenta (o se borran si no queda nadie);
-- sus gastos en grupos quedan, para que las cuentas de los demás sigan cuadrando.
create or replace function public.delete_account()
returns void language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid(); r record; heir uuid;
begin
  if uid is null then raise exception 'Necesitas iniciar sesión'; end if;
  for r in select id from public.groups where created_by = uid loop
    select user_id into heir from public.group_members
      where group_id = r.id and user_id is not null and user_id <> uid order by created_at limit 1;
    if heir is null then delete from public.groups where id = r.id;
    else update public.groups set created_by = heir where id = r.id; end if;
  end loop;
  update public.group_members set user_id = null where user_id = uid;
  delete from public.backups where user_id = uid;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

-- ---------- Reseñas públicas de las apps (sitio matinavea-lab) ----------
-- Cualquiera puede leerlas; solo quien tiene cuenta escribe, una reseña por app, y solo edita o borra la suya.
create table if not exists public.app_reviews (
  id uuid primary key default gen_random_uuid(),
  app text not null check (app in ('delta-finance', 'phi-tasks', 'sigma-fit', 'thinmap')),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  author_name text not null check (char_length(author_name) between 1 and 40),
  rating int not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (app, user_id)
);
create index if not exists app_reviews_app_idx on public.app_reviews(app, created_at desc);
-- Opiniones: Sigma Fit también puede recibir reseñas
alter table public.app_reviews drop constraint if exists app_reviews_app_check;
alter table public.app_reviews add constraint app_reviews_app_check check (app in ('delta-finance', 'phi-tasks', 'sigma-fit', 'thinmap'));

alter table public.app_reviews enable row level security;
drop policy if exists reviews_read on public.app_reviews;
create policy reviews_read on public.app_reviews for select using (true);
drop policy if exists reviews_insert on public.app_reviews;
create policy reviews_insert on public.app_reviews for insert with check (user_id = auth.uid());
drop policy if exists reviews_update on public.app_reviews;
create policy reviews_update on public.app_reviews for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists reviews_delete on public.app_reviews;
create policy reviews_delete on public.app_reviews for delete using (user_id = auth.uid());
grant select on public.app_reviews to anon, authenticated;
grant insert, update, delete on public.app_reviews to authenticated;

-- ---------- Avisos push de gastos compartidos ----------
-- Cada teléfono que activa los avisos guarda aquí su "dirección" de notificaciones. Solo el dueño la ve.
-- La función "notify" (supabase/functions/notify) los usa para avisar a los demás del grupo.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
-- de qué app es cada teléfono registrado ('delta' o 'sigma'): cada app recibe solo sus avisos
alter table public.push_subscriptions add column if not exists app text not null default 'delta';
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Teléfonos a los que avisar por un gasto: solo si quien pregunta es parte del grupo, y nunca los suyos.
create or replace function public.push_targets(eid uuid)
returns table (sub_id uuid, member_id uuid, endpoint text, p256dh text, auth_key text)
language sql stable security definer set search_path = public as $$
  select s.id, m.id, s.endpoint, s.p256dh, s.auth
  from public.group_expenses e
  join public.group_members m on m.group_id = e.group_id and m.user_id is not null and m.user_id <> auth.uid()
  join public.push_subscriptions s on s.user_id = m.user_id and s.app = 'delta'
  where e.id = eid and public.is_member(e.group_id);
$$;
revoke all on function public.push_targets(uuid) from public, anon;
grant execute on function public.push_targets(uuid) to authenticated;

-- Borra un teléfono que Apple/Google ya no reconoce (solo si es de alguien de tus grupos)
create or replace function public.drop_push(sid uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.push_subscriptions s where s.id = sid and exists (
    select 1 from public.group_members a join public.group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = s.user_id);
$$;
revoke all on function public.drop_push(uuid) from public, anon;
grant execute on function public.drop_push(uuid) to authenticated;

-- Estadísticas públicas de uso (solo totales, sin datos personales)
create or replace function public.app_stats() returns json
language sql security definer stable set search_path = public as $$
  select json_build_object(
    'total',         (select count(*) from auth.users where email_confirmed_at is not null),
    'delta-finance', (select count(*) from public.backups),
    'sigma-fit',     (select count(*) from (select user_id from public.app_backups where app = 'sigma-fit'
                                            union select user_id from public.profiles) s),
    'phi-tasks',     (select count(*) from public.app_backups where app = 'phi-tasks')
  );
$$;
revoke all on function public.app_stats() from public;
grant execute on function public.app_stats() to anon, authenticated;
