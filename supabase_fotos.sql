-- ─────────────────────────────────────────────────────────
-- FOTOS DE RUTINA
-- Ejecutar en Supabase → SQL Editor
-- ─────────────────────────────────────────────────────────

-- 1. Añadir columna foto_url a sesiones
ALTER TABLE sesiones ADD COLUMN IF NOT EXISTS foto_url text;

-- 2. Políticas de Storage para el bucket FotosRutina
-- (El bucket ya existe como PUBLIC)

-- Cualquier usuario autenticado puede subir su propia foto
INSERT INTO storage.policies (bucket_id, name, definition, check_definition, command, roles)
VALUES (
  'FotosRutina',
  'Authenticated upload own folder',
  'true',
  '(bucket_id = ''FotosRutina''::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)',
  'INSERT',
  ARRAY['authenticated']::text[]
)
ON CONFLICT DO NOTHING;

-- Lectura pública (el bucket ya es PUBLIC, pero por si acaso)
INSERT INTO storage.policies (bucket_id, name, definition, check_definition, command, roles)
VALUES (
  'FotosRutina',
  'Public read',
  'true',
  NULL,
  'SELECT',
  ARRAY['anon', 'authenticated']::text[]
)
ON CONFLICT DO NOTHING;
