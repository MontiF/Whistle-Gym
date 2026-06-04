-- Ejecutar en Supabase → SQL Editor

-- Tabla rutinas
create table if not exists rutinas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users(id) on delete cascade not null,
  nombre      text not null,
  ejercicios  jsonb not null default '[]',
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- Tabla sesiones
create table if not exists sesiones (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users(id) on delete cascade not null,
  rutina_id    uuid references rutinas(id) on delete set null,
  nombre       text not null,
  duracion_min integer default 0,
  ejercicios   jsonb not null default '[]',
  fecha        date not null default current_date
);

-- RLS rutinas
alter table rutinas enable row level security;

create policy "rutinas: solo el dueño puede ver"
  on rutinas for select using (auth.uid() = user_id);

create policy "rutinas: solo el dueño puede insertar"
  on rutinas for insert with check (auth.uid() = user_id);

create policy "rutinas: solo el dueño puede actualizar"
  on rutinas for update using (auth.uid() = user_id);

create policy "rutinas: solo el dueño puede borrar"
  on rutinas for delete using (auth.uid() = user_id);

-- RLS sesiones
alter table sesiones enable row level security;

create policy "sesiones: solo el dueño puede ver"
  on sesiones for select using (auth.uid() = user_id);

create policy "sesiones: solo el dueño puede insertar"
  on sesiones for insert with check (auth.uid() = user_id);

create policy "sesiones: solo el dueño puede borrar"
  on sesiones for delete using (auth.uid() = user_id);
