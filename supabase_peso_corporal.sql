-- Ejecutar en Supabase → SQL Editor

create table if not exists peso_corporal (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid references auth.users(id) on delete cascade not null,
  peso     numeric(5,2) not null,
  fecha    date not null default current_date
);

alter table peso_corporal enable row level security;

create policy "peso_corporal: solo el dueño puede ver"
  on peso_corporal for select using (auth.uid() = user_id);

create policy "peso_corporal: solo el dueño puede insertar"
  on peso_corporal for insert with check (auth.uid() = user_id);

create policy "peso_corporal: solo el dueño puede borrar"
  on peso_corporal for delete using (auth.uid() = user_id);
