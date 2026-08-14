# Studio como web app en Cloudflare Pages

## Contexto

El repo tenía trabajo sin commitear que convertía `packages/studio` en una app de Electron (`electron/main.cjs`, `electron-builder.config.cjs`, scripts `app:dev`/`app:pack`/`app:build`). El único motivo de ese trabajo era inyectar los headers `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` que necesita `ffmpeg-wasm` (usa `SharedArrayBuffer`).

Decisión: descartar el camino Electron y publicar Studio como app web estática en Cloudflare Pages, conectada vía git integration al remote existente (`github.com/davidfrtl-sketch/generative-tool-ASCII`).

## Alcance

- Publicar únicamente `packages/studio` (el editor). Player queda fuera de este deploy.
- Deploy vía git integration de Cloudflare Pages (push a `main` dispara build automático).

## Cambios

### 1. Quitar scaffolding de Electron
- Eliminar `packages/studio/electron/` y `packages/studio/electron-builder.config.cjs`.
- En `packages/studio/package.json`: quitar el campo `main`, las dependencias `electron` y `electron-builder`, y los scripts `app:dev`, `app:pack`, `app:build`.
- `camera.ts` no requiere cambios — usa `getUserMedia`, que funciona igual en navegador.

### 2. Headers cross-origin sin Electron
Crear `packages/studio/public/_headers`:

```
/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
```

Cloudflare Pages lee `_headers` en la raíz del sitio publicado. Vite copia el contenido de `public/` a `dist/` en cada build, así que no hace falta lógica adicional.

### 3. Config de build en Cloudflare Pages
- Root directory: raíz del repo.
- Build command: `pnpm install --frozen-lockfile && pnpm --filter studio... build`
- Output directory: `packages/studio/dist`
- Fijar pnpm para corepack: añadir `"packageManager": "pnpm@10.33.2"` en el `package.json` raíz.

### 4. Documentación
Crear `docs/deploy-cloudflare-pages.md` con los valores exactos de configuración para pegar en el dashboard de Cloudflare Pages (no se puede crear el proyecto de Cloudflare vía código — lo conecta el usuario manualmente).

## Fuera de alcance

- Deploy del Player o de una demo del Player.
- Dominio custom.
- `wrangler.toml` / deploy manual con Wrangler CLI (se eligió git integration).

## Testing

- `pnpm --filter studio build` debe completar sin errores tras quitar Electron.
- Verificar localmente que `dist/_headers` existe tras el build.
- Smoke test existente de studio (`pnpm --filter studio test`) debe seguir pasando.
