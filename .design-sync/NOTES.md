# design-sync notes — matchday/frontend

## Repo shape

- `frontend/` is the app itself, not a published component library — there's no `dist/` library build, no `module`/`main`/`exports` field. The converter runs in **synth-entry mode**, scanning `frontend/src/components/*.tsx` directly (`cfg.srcDir: "src/components"`). `cfg.entry: "./frontend/src/index.ts"` is a deliberately non-existent path — it only anchors `PKG_DIR` to `frontend/` via the directory walk-up; there's nothing to build before re-syncing. **`cfg.entry` is resolved CWD-relative** (not package-relative like most other cfg paths) — always run `package-build.mjs`/`resync.mjs` from the repo root (`matchday/`), never from `frontend/`, or this path silently points at the wrong directory.
- 21 components are derived from 12 files — `NavIcons.tsx` exports 10 separate icon function components (no default export), everything else is `export default function <Name>(...)`.
- **Forked `lib/source-kit.mjs`** (`.design-sync/overrides/source-kit.mjs`, declared in `cfg.libOverrides`): the bundled synth-entry fallback emits a bare `export * from <file>` per src file, which never re-exports a file's DEFAULT export. Since every one of this repo's 11 non-icon components is `export default function X(){}`, none of them reached `window.Matchday` until the fork added an explicit `export { default as X } from <file>` alias per file. **Re-sync risk:** if the bundled `lib/source-kit.mjs` is ever updated upstream to handle this itself, diff it against the fork and consider dropping the fork.
- **`cfg.dtsPropsFor` is set for all 21 components.** Synth-entry mode has no real `.d.ts` tree (only `vite-env.d.ts` exists under `frontend/`), so `propsBodyFor`'s ts-morph scan never finds a real `<Name>Props` declaration and every component would otherwise emit the `[key: string]: unknown` stub. Each entry was hand-written from the component's own `interface <Name>Props`/destructured-prop-type in its `.tsx` source (`RosterRow`/`Select` inline the imported `Membership`/`Position`/`Role`/etc. shapes from `api/teams.ts` since a standalone `.d.ts` can't reference them). **Re-sync risk:** if a component's real prop signature changes, `dtsPropsFor` will silently drift out of sync since nothing re-derives it automatically — diff each changed component's source against its `dtsPropsFor` entry by hand.
- **Icons regrouped via `cfg.docsMap` stub files** (`.design-sync/docs-stubs/<Icon>.md`, each just `---\ncategory: Icons\n---`): the source dir is flat (`src/components/`, no subfolders), so every component would otherwise land in the default `general` group. This is the one place a non-default group reflects real source structure (all 10 icons live together in `NavIcons.tsx`).
- **`cfg.overrides`** sets `cardMode: "single"` for `Drawer`, `Select`, and `DateInput` — all three portal an open/backdrop state to `document.body` in at least one authored story, which would otherwise paint over every other cell in the same default grid view. Individual `?story=` grading captures are unaffected either way (full-bleed, one story per page) — the override only changes what's shown by default.

## Known floor-card-forever components (not a bug, don't try to "fix")

- **GoogleSignInButton** — gated on `import.meta.env.VITE_GOOGLE_CLIENT_ID`. The converter's IIFE build only defines a synthetic `import.meta.env` (`MODE`/`DEV`/`PROD`/`SSR`/`BASE_URL`), so this Vite-only env var is always `undefined` here → component always returns `null`. Can't be fixed without forking `lib/bundle.mjs` (off-limits). Accepted as a permanent floor card.
- **PasswordClearedNotice** — its `useQuery` calls a real backend endpoint (`consumePasswordClearedNotice` → `/api/auth/...`) that isn't running in the preview sandbox. The fetch fails/never resolves truthy, so `shouldShow` stays falsy and it renders `null`. Permanent floor card.
- **PageHeaderAction / PageHeaderTitle / PageHeaderSubtitle** — these read `useOutletContext<TeamLayoutContext>()` from this app's specific route layout (`headerActionsNode`, `setTitleOverride`, etc.). Standalone (no host `<Outlet context>`), the context is `undefined` and all three render `null` by construction — there's no prop combination that makes them visible in isolation. Permanent floor cards; still shipped fully functional since their `.d.ts`/API contract is real.

## Provider wiring

`cfg.provider` wraps every preview in `QueryClientProvider(client=previewQueryClient) > MemoryRouter`, needed because `AppHeader` and `RosterRow` call `useNavigate`/`useMutation`/`useQueryClient`/`<Link>`, which throw outside that context (vs. `useOutletContext`, which just returns `undefined` — no throw).

- `previewQueryClient` lives at `.design-sync/preview-support/queryClient.ts`, wired in via `cfg.extraEntries` as `../.design-sync/preview-support/queryClient.ts` (relative to `PKG_DIR` = `frontend/`) — a 2-line module per the `$ref` convention, not inlined.
- `@tanstack/react-query` and `react-router-dom` are also in `cfg.extraEntries` (bare specifiers) purely so `QueryClientProvider`/`MemoryRouter` are addressable bundle exports for the provider chain — neither adds new "components" to the synced list (component discovery only scans `cfg.srcDir`).

## Fonts

Space Grotesk / Inter / JetBrains Mono are loaded via a Google Fonts `<link>` in `frontend/index.html`, not via `@font-face` in `src/index.css` or anywhere in the bundled CSS. Used `cfg.runtimeFontPrefixes` to suppress `[FONT_MISSING]` rather than substituting fonts. **Re-sync risk:** if the app ever switches to self-hosted font files, this should become `cfg.extraFonts` instead — re-check if `[FONT_MISSING]` ever actually fires on a re-sync.

## Re-sync risks

- Component discovery is a live scan of `src/components/*.tsx` — adding/removing/renaming files there changes the synced set automatically; no `componentSrcMap` pins were needed so far.
- The 5 floor-card-forever components above will keep showing as "not yet authored" on every future render-check warning list — that's expected, not a regression to chase.
- `previewQueryClient`'s `retry: false` default avoids react-query hanging the render check on retries; if this repo's real `QueryClientProvider` setup (in `frontend/src/main.tsx`) changes defaults that matter for visual state, revisit.
