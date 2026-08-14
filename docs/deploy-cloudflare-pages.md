# Deploy Studio to Cloudflare Pages

Studio (`packages/studio`) deploys as a static site via Cloudflare Pages' git
integration, connected to `github.com/davidfrtl-sketch/generative-tool-ASCII`.

## One-time setup (Cloudflare dashboard)

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git.
2. Select the `generative-tool-ASCII` repository, branch `main`.
3. Build settings:
   - **Framework preset:** None
   - **Root directory:** `/` (repo root — required so pnpm can resolve the
     `@gv/core` workspace dependency)
   - **Build command:** `pnpm install --frozen-lockfile && pnpm --filter studio... build`
   - **Build output directory:** `packages/studio/dist`
4. Save and deploy. Cloudflare reads `packageManager` from the root
   `package.json` via corepack to install the pinned pnpm version
   (`10.33.2`).

## What ships

- Studio's static bundle (HTML/CSS/JS), including the `_headers` file that
  sets `Cross-Origin-Opener-Policy: same-origin` and
  `Cross-Origin-Embedder-Policy: require-corp` — required for `ffmpeg-wasm`'s
  use of `SharedArrayBuffer` (GIF/MP4 export).

## Out of scope

- Player is not deployed here (Studio only).
- No custom domain configured.
- No `wrangler.toml` / manual CLI deploy — this uses git integration only.
