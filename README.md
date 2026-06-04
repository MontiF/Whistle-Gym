# 💪 Whistle Gym

App móvil PWA para registrar entrenamientos, seguir tu progreso y compartirlo con amigos.

## Stack

- **Frontend** — React 18 + React Router 6 + Vite
- **Backend / Auth / Storage** — Supabase (PostgreSQL + RLS + Storage)
- **PWA** — Workbox (instalable en móvil)

## Funcionalidades

- **Entrenamientos** — Crea rutinas personalizadas, registra series/peso/reps en tiempo real, arrastra para reordenar ejercicios, desliza para borrar series
- **Timer de descanso** — Barra flotante al fondo que no bloquea la pantalla; ajustable ±15s en cualquier momento
- **Récords personales** — Detecta automáticamente nuevo récord de peso o volumen al completar una serie
- **Progreso** — Historial de sesiones, gráficas de volumen semanal, evolución de peso corporal y progresión por ejercicio
- **Exportar CSV** — Descarga todo tu historial de entrenamiento
- **Social** — Sigue usuarios, dale like a sesiones, comenta, perfil público
- **Peso corporal** — Registro histórico con tendencia
- **Foto por sesión** — Adjunta una foto al finalizar cada entrenamiento
- **Unidades** — Cambia entre kg y lb desde ajustes

## Primeros pasos

```bash
# 1. Clona el repo
git clone <repo-url>
cd whistle-gym

# 2. Instala dependencias
npm install

# 3. Configura el entorno
cp .env.example .env
# Edita .env con tus credenciales de Supabase

# 4. Arranca en desarrollo
npm run dev
```

## Supabase

Necesitas un proyecto en [supabase.com](https://supabase.com). Ejecuta los ficheros SQL en este orden desde el SQL Editor:

1. `supabase_setup.sql` — tablas principales (rutinas, sesiones)
2. `supabase_social.sql` — perfiles, follows, likes, comentarios
3. `supabase_ejercicios.sql` — biblioteca de ejercicios predefinidos
4. `supabase_peso_corporal.sql` — registro de peso
5. `supabase_avatars.sql` — storage de avatares
6. `supabase_fotos.sql` — storage de fotos de sesión

Crea dos buckets públicos en Storage: `FotosRutina` y `FotosPerfil`.

## Scripts

```bash
npm run dev      # Desarrollo con HMR
npm run build    # Build de producción
npm run preview  # Previsualizar el build
```

## Variables de entorno

| Variable | Descripción |
|---|---|
| `VITE_SUPABASE_URL` | URL de tu proyecto Supabase |
| `VITE_SUPABASE_ANON_KEY` | Clave anon pública de Supabase |
