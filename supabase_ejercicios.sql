-- Ejecutar en Supabase → SQL Editor

create table if not exists ejercicios_predefinidos (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null,
  categoria text not null
);

-- Sin RLS: lectura pública (son datos de referencia globales)
alter table ejercicios_predefinidos enable row level security;

create policy "ejercicios_predefinidos: lectura pública"
  on ejercicios_predefinidos for select using (true);

-- Datos
insert into ejercicios_predefinidos (nombre, categoria) values
  -- Pecho
  ('Press banca plano', 'Pecho'),
  ('Press banca inclinado', 'Pecho'),
  ('Press banca declinado', 'Pecho'),
  ('Press mancuernas plano', 'Pecho'),
  ('Press mancuernas inclinado', 'Pecho'),
  ('Aperturas mancuernas', 'Pecho'),
  ('Fondos en paralelas', 'Pecho'),
  ('Pullover', 'Pecho'),
  ('Crossover polea', 'Pecho'),
  ('Flexiones', 'Pecho'),

  -- Espalda
  ('Dominadas', 'Espalda'),
  ('Jalón al pecho', 'Espalda'),
  ('Remo con barra', 'Espalda'),
  ('Remo mancuerna', 'Espalda'),
  ('Remo en polea baja', 'Espalda'),
  ('Remo en máquina', 'Espalda'),
  ('Peso muerto', 'Espalda'),
  ('Peso muerto rumano', 'Espalda'),
  ('Hiperextensiones', 'Espalda'),
  ('Pull-over polea', 'Espalda'),

  -- Hombros
  ('Press militar barra', 'Hombros'),
  ('Press militar mancuernas', 'Hombros'),
  ('Elevaciones laterales', 'Hombros'),
  ('Elevaciones frontales', 'Hombros'),
  ('Pájaro / Elevaciones posteriores', 'Hombros'),
  ('Arnold press', 'Hombros'),
  ('Encogimientos de hombros', 'Hombros'),
  ('Face pull', 'Hombros'),

  -- Bíceps
  ('Curl barra', 'Bíceps'),
  ('Curl mancuernas alterno', 'Bíceps'),
  ('Curl martillo', 'Bíceps'),
  ('Curl en polea baja', 'Bíceps'),
  ('Curl concentrado', 'Bíceps'),
  ('Curl predicador', 'Bíceps'),

  -- Tríceps
  ('Press francés', 'Tríceps'),
  ('Extensión polea alta', 'Tríceps'),
  ('Extensión mancuerna sobre cabeza', 'Tríceps'),
  ('Fondos en banco', 'Tríceps'),
  ('Kickback mancuerna', 'Tríceps'),
  ('Press cerrado', 'Tríceps'),

  -- Piernas
  ('Sentadilla barra', 'Piernas'),
  ('Sentadilla goblet', 'Piernas'),
  ('Sentadilla hack', 'Piernas'),
  ('Prensa de piernas', 'Piernas'),
  ('Zancadas', 'Piernas'),
  ('Extensión de cuádriceps', 'Piernas'),
  ('Curl femoral tumbado', 'Piernas'),
  ('Curl femoral sentado', 'Piernas'),
  ('Hip thrust', 'Piernas'),
  ('Peso muerto piernas rígidas', 'Piernas'),
  ('Elevación de talones de pie', 'Piernas'),
  ('Elevación de talones sentado', 'Piernas'),
  ('Abductores en máquina', 'Piernas'),
  ('Aductores en máquina', 'Piernas'),

  -- Core
  ('Crunch abdominal', 'Core'),
  ('Plancha', 'Core'),
  ('Plancha lateral', 'Core'),
  ('Elevación de piernas', 'Core'),
  ('Rueda abdominal', 'Core'),
  ('Russian twist', 'Core'),
  ('Crunch en polea', 'Core'),
  ('Encogimiento en máquina', 'Core'),

  -- Cardio
  ('Cinta de correr', 'Cardio'),
  ('Bicicleta estática', 'Cardio'),
  ('Elíptica', 'Cardio'),
  ('Remo ergómetro', 'Cardio'),
  ('Saltar a la comba', 'Cardio'),
  ('Escaladora', 'Cardio');
