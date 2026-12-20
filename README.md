# Second Brain

App personal de Daniela: Hoy, mail y calendario, trabajo, contenido (UP) y los agentes que trabajan solos.

- **Web:** se publica en GitHub Pages al mergear en `master` (`.github/workflows/deploy-pages.yml`).
- **Escritorio:** la misma app empaquetada en Electron (`electron.cjs`).
- **Servidor:** Supabase (proyecto `second-brain`): base con RLS, Edge Functions en `supabase/functions/` y tareas
  programadas con pg_cron.

## Para probar en la compu

```
npm install
npm run dev
```

Entra contra el Supabase real con tu usuario y contraseña (no hay modo de prueba).

## Antes de subir un cambio

```
node --test src/*.test.mjs supabase/functions/*/*.test.mjs
npx oxlint
npx vite build
```

Cómo está organizado el código y las reglas para trabajar en él: ver `CLAUDE.md`.
