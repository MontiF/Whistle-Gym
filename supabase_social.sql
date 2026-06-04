-- ─────────────────────────────────────────────────────────
-- SOCIAL: profiles + follows
-- Ejecutar en Supabase → SQL Editor
-- ─────────────────────────────────────────────────────────

-- 1. Profiles (public, one row per user)
create table if not exists profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  username   text unique not null,
  bio        text,
  created_at timestamptz default now()
);
alter table profiles enable row level security;

-- Todos pueden leer perfiles
create policy "profiles: public read"
  on profiles for select using (true);

-- Solo el propio usuario puede actualizar su perfil
create policy "profiles: owner update"
  on profiles for update using (auth.uid() = id);

-- El propio usuario puede insertar su perfil
create policy "profiles: owner insert"
  on profiles for insert with check (auth.uid() = id);

-- Trigger: crear perfil automáticamente al registrarse
create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into profiles (id, username)
  values (
    new.id,
    coalesce(
      split_part(new.email, '@', 1),
      'user_' || substr(new.id::text, 1, 8)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Insertar perfiles para usuarios ya existentes (retrocompatibilidad)
insert into profiles (id, username)
select
  id,
  coalesce(split_part(email, '@', 1), 'user_' || substr(id::text, 1, 8)) as username
from auth.users
on conflict (id) do nothing;

-- 2. Follows
create table if not exists follows (
  follower_id  uuid references auth.users(id) on delete cascade,
  following_id uuid references auth.users(id) on delete cascade,
  created_at   timestamptz default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
alter table follows enable row level security;

create policy "follows: read own"
  on follows for select using (auth.uid() = follower_id or auth.uid() = following_id);

create policy "follows: insert own"
  on follows for insert with check (auth.uid() = follower_id);

create policy "follows: delete own"
  on follows for delete using (auth.uid() = follower_id);

-- 3. Sesiones: permitir lectura a seguidores
-- Primero eliminar policy existente si la hay
drop policy if exists "sesiones: owner read" on sesiones;
drop policy if exists "Users can read own sessions" on sesiones;

-- Owner puede leer las suyas
create policy "sesiones: owner read"
  on sesiones for select
  using (auth.uid() = user_id);

-- Los seguidores pueden leer las sesiones de quien siguen
create policy "sesiones: followers read"
  on sesiones for select
  using (
    exists (
      select 1 from follows
      where follower_id = auth.uid()
        and following_id = sesiones.user_id
    )
  );

-- 4. Peso corporal: permitir lectura a seguidores
drop policy if exists "peso: owner read" on peso_corporal;
drop policy if exists "Users can read own peso" on peso_corporal;

create policy "peso: owner read"
  on peso_corporal for select
  using (auth.uid() = user_id);

create policy "peso: followers read"
  on peso_corporal for select
  using (
    exists (
      select 1 from follows
      where follower_id = auth.uid()
        and following_id = peso_corporal.user_id
    )
  );
