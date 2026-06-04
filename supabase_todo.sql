-- ═══════════════════════════════════════════════════════
-- WHISTLE GYM — SQL COMPLETO v2 (seguro, re-ejecutable)
-- ═══════════════════════════════════════════════════════

-- ── 1. Columnas nuevas ───────────────────────────────
ALTER TABLE sesiones  ADD COLUMN IF NOT EXISTS foto_url       text;
ALTER TABLE sesiones  ADD COLUMN IF NOT EXISTS allow_comments boolean default true;
ALTER TABLE profiles  ADD COLUMN IF NOT EXISTS avatar_url     text;

-- ── 2. Policy UPDATE sesiones ────────────────────────
DROP POLICY IF EXISTS "sesiones: owner update" ON sesiones;
CREATE POLICY "sesiones: owner update"
  ON sesiones FOR UPDATE USING (auth.uid() = user_id);

-- ── 3. Perfiles para usuarios sin perfil ─────────────
INSERT INTO profiles (id, username)
SELECT id, split_part(email,'@',1) FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- ── 4. Tabla likes ────────────────────────────────────
CREATE TABLE IF NOT EXISTS likes (
  user_id    uuid references auth.users(id) on delete cascade,
  sesion_id  uuid references sesiones(id)   on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, sesion_id)
);
ALTER TABLE likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "likes: read all"   ON likes;
DROP POLICY IF EXISTS "likes: insert own" ON likes;
DROP POLICY IF EXISTS "likes: delete own" ON likes;
CREATE POLICY "likes: read all"   ON likes FOR SELECT USING (true);
CREATE POLICY "likes: insert own" ON likes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "likes: delete own" ON likes FOR DELETE USING (auth.uid() = user_id);

-- ── 5. Tabla comentarios ─────────────────────────────
CREATE TABLE IF NOT EXISTS comentarios (
  id         uuid primary key default gen_random_uuid(),
  sesion_id  uuid references sesiones(id)   on delete cascade,
  user_id    uuid references auth.users(id) on delete cascade,
  texto      text not null check (char_length(texto) <= 300),
  created_at timestamptz default now()
);
ALTER TABLE comentarios ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "comentarios: read"                 ON comentarios;
DROP POLICY IF EXISTS "comentarios: insert own"           ON comentarios;
DROP POLICY IF EXISTS "comentarios: delete own"           ON comentarios;
DROP POLICY IF EXISTS "comentarios: delete session owner" ON comentarios;

CREATE POLICY "comentarios: read"
  ON comentarios FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM sesiones s WHERE s.id = sesion_id AND (
        s.user_id = auth.uid() OR
        EXISTS (SELECT 1 FROM follows WHERE follower_id = auth.uid() AND following_id = s.user_id)
      )
    )
  );
CREATE POLICY "comentarios: insert own"
  ON comentarios FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    -- No puedes comentar en tus propias sesiones
    NOT EXISTS (SELECT 1 FROM sesiones s WHERE s.id = sesion_id AND s.user_id = auth.uid()) AND
    EXISTS (SELECT 1 FROM sesiones s WHERE s.id = sesion_id AND s.allow_comments = true)
  );
CREATE POLICY "comentarios: delete own"
  ON comentarios FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "comentarios: delete session owner"
  ON comentarios FOR DELETE USING (
    EXISTS (SELECT 1 FROM sesiones s WHERE s.id = sesion_id AND s.user_id = auth.uid())
  );

-- ── 6. Storage policies ──────────────────────────────
DROP POLICY IF EXISTS "FotosPerfil: public read"  ON storage.objects;
DROP POLICY IF EXISTS "FotosPerfil: auth insert"  ON storage.objects;
DROP POLICY IF EXISTS "FotosPerfil: auth update"  ON storage.objects;
DROP POLICY IF EXISTS "FotosEjercicios: public read" ON storage.objects;
DROP POLICY IF EXISTS "FotosEjercicios: auth insert" ON storage.objects;

CREATE POLICY "FotosPerfil: public read"  ON storage.objects FOR SELECT      USING (bucket_id = 'FotosPerfil');
CREATE POLICY "FotosPerfil: auth insert"  ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'FotosPerfil');
CREATE POLICY "FotosPerfil: auth update"  ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'FotosPerfil');
CREATE POLICY "FotosEjercicios: public read" ON storage.objects FOR SELECT   USING (bucket_id = 'FotosEjercicios');
CREATE POLICY "FotosEjercicios: auth insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'FotosEjercicios');

-- Hacer públicos los buckets
UPDATE storage.buckets SET public = true WHERE id IN ('FotosPerfil','FotosEjercicios','FotosRutina');
