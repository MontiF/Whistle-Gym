-- Columna avatar en profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_url text;

-- Bucket avatars (ejecutar en Storage si no existe, o crear desde dashboard)
-- Si usas SQL:
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- Policies bucket avatars
CREATE POLICY "avatars: public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');

CREATE POLICY "avatars: auth insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars');

CREATE POLICY "avatars: auth update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars');
