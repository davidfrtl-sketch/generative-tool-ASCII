# Studio Web Deploy (Cloudflare Pages) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `packages/studio` back into a pure Vite web app (removing the in-progress Electron scaffolding) and prepare it to be deployed as a static site on Cloudflare Pages via git integration.

**Architecture:** Studio already builds as a static Vite bundle. We remove the Electron-only files/scripts, add a `_headers` file (via Vite's `public/` convention) so Cloudflare Pages serves the `Cross-Origin-Opener-Policy`/`Cross-Origin-Embedder-Policy` headers `ffmpeg-wasm` needs, pin the pnpm version for Cloudflare's corepack detection, and document the exact Cloudflare Pages dashboard settings.

**Tech Stack:** Vite, pnpm workspaces, vitest, Cloudflare Pages (git integration).

## Global Constraints

- pnpm version for the repo: `10.33.2` (from spec, matches locally installed `pnpm -v`).
- Build command for Cloudflare Pages: `pnpm install --frozen-lockfile && pnpm --filter studio... build`.
- Output directory for Cloudflare Pages: `packages/studio/dist`.
- Root directory for Cloudflare Pages: repo root (not `packages/studio`).
- No Player deploy, no custom domain, no `wrangler.toml` — out of scope per spec.

---

### Task 1: Remove Electron scaffolding from Studio

**Files:**
- Delete: `packages/studio/electron/main.cjs` (and the `packages/studio/electron/` directory)
- Delete: `packages/studio/electron-builder.config.cjs`
- Modify: `packages/studio/package.json`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: a `packages/studio/package.json` with no `main`, `electron`, or `electron-builder` fields/scripts. Later tasks (build verification) rely on `pnpm --filter studio build` and `pnpm --filter studio test` still working after this change.

- [ ] **Step 1: Delete the Electron directory and builder config**

```bash
rm -rf "packages/studio/electron"
rm "packages/studio/electron-builder.config.cjs"
```

- [ ] **Step 2: Edit `packages/studio/package.json` to drop Electron**

Remove the `"main": "electron/main.cjs"` line, the `app:dev`, `app:pack`, `app:build` scripts, and the `electron`/`electron-builder` devDependencies. The resulting file should look like:

```json
{
  "name": "studio",
  "version": "0.0.1",
  "type": "module",
  "description": "Generative Visuals editor — Lottie/text/generative source with rotary dials UI",
  "license": "MIT",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run"
  },
  "dependencies": {
    "@ffmpeg/ffmpeg": "^0.12.15",
    "@ffmpeg/util": "^0.12.2",
    "@gv/core": "workspace:*",
    "lottie-web": "^5.12.0"
  },
  "devDependencies": {
    "typescript": "^5.4.2",
    "vite": "^5.0.0",
    "vitest": "^1.6.1"
  }
}
```

- [ ] **Step 3: Reinstall to update the lockfile and prune Electron from node_modules**

Run: `pnpm install`
Expected: completes without error; `pnpm-lock.yaml` no longer references `electron`/`electron-builder` under the `studio` package.

- [ ] **Step 4: Run the studio test suite to confirm nothing broke**

Run: `pnpm --filter studio test`
Expected: PASS (the existing `smoke.test.ts` suite passes unchanged).

- [ ] **Step 5: Commit**

```bash
git add -A packages/studio pnpm-lock.yaml
git status
git commit -m "chore(studio): remove Electron scaffolding, back to pure web app"
```

Note: use `git add -A packages/studio` (not individual file paths) so the deletions of `packages/studio/electron/` and `packages/studio/electron-builder.config.cjs` are staged along with the `package.json` edit.

---

### Task 2: Add `_headers` for cross-origin isolation

**Files:**
- Create: `packages/studio/public/_headers`

**Interfaces:**
- Consumes: nothing.
- Produces: a file that Vite copies verbatim into `packages/studio/dist/_headers` on every build (Vite's `public/` directory is copied as-is to the build output root). Task 4's build verification checks for this file's presence in `dist/`.

- [ ] **Step 1: Create the `public` directory and `_headers` file**

```bash
mkdir -p "packages/studio/public"
```

Write `packages/studio/public/_headers` with exactly:

```
/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
```

- [ ] **Step 2: Build studio and verify the file is copied to `dist/`**

Run: `pnpm --filter studio build`
Expected: build succeeds; then run `ls packages/studio/dist/_headers` — the file must exist.

- [ ] **Step 3: Commit**

```bash
git add "packages/studio/public/_headers"
git commit -m "feat(studio): serve COOP/COEP headers via Cloudflare Pages _headers"
```

---

### Task 3: Pin pnpm version for Cloudflare corepack

**Files:**
- Modify: `package.json` (repo root)

**Interfaces:**
- Consumes: nothing.
- Produces: a `packageManager` field Cloudflare Pages' build image reads via corepack to install the exact pnpm version.

- [ ] **Step 1: Add the `packageManager` field**

In the root `package.json`, add (alongside the existing top-level fields, e.g. right after `"license": "MIT",`):

```json
"packageManager": "pnpm@10.33.2",
```

- [ ] **Step 2: Verify pnpm still resolves the workspace correctly**

Run: `pnpm install`
Expected: completes without error, no warning about a `packageManager` mismatch (if a mismatch warning appears, replace `10.33.2` with the version reported by `pnpm -v` and re-run).

- [ ] **Step 3: Commit**

```bash
git add package.json
git commit -m "chore: pin pnpm version for Cloudflare Pages corepack"
```

---

### Task 4: End-to-end build verification + Cloudflare Pages docs

**Files:**
- Create: `docs/deploy-cloudflare-pages.md`

**Interfaces:**
- Consumes: the build command and output path defined in Task 1–3 (`pnpm --filter studio... build`, `packages/studio/dist`).
- Produces: nothing consumed by later tasks — this is the final task.

- [ ] **Step 1: Run the full build exactly as Cloudflare Pages will**

From the repo root:

```bash
pnpm install --frozen-lockfile
pnpm --filter studio... build
```

Expected: both commands succeed. `--filter studio...` builds `@gv/core` (the `...` includes workspace dependencies) followed by `studio`.

- [ ] **Step 2: Verify the build output**

```bash
ls packages/studio/dist/index.html
ls packages/studio/dist/_headers
```

Expected: both files exist.

- [ ] **Step 3: Write the Cloudflare Pages setup doc**

Create `docs/deploy-cloudflare-pages.md`:

```markdown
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
```

- [ ] **Step 4: Commit**

```bash
git add docs/deploy-cloudflare-pages.md
git commit -m "docs: Cloudflare Pages deploy instructions for Studio"
```

---

## After this plan

The user connects the repo in the Cloudflare Pages dashboard manually (not automatable from code) using the settings documented in `docs/deploy-cloudflare-pages.md`.
