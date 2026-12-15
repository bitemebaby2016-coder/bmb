# PWA Logo (Server Manifest) + In-Web Install Banner — Implementation Plan

Date: 2026-12-15 · Mode: plan only (no source edits in this turn)
Screenshot evidence: installed home-screen icon "BMB" (orange pixel-B) is byte-for-byte the
`public/pwa-512x512.png` shipped in the static build manifest — i.e. the admin logo never
reached the installed icon.

## User decisions (confirmed)

1. **Install prompt UX:** custom install banner **in the website itself** (not native Chrome
   prompt alone).
2. **Logo architecture:** real server-side icons + real `/manifest.webmanifest` (handler reads
   the default brand; generated PNG set 192/512/maskable/apple-touch) — admin changes take
   effect **without a redeploy**. Drop the runtime blob-manifest swap.
3. **Banner trigger:** show only when ready **and** the user has engaged (see Phase 5 rules).

## Verified diagnosis (code evidence)

### Why the set logo does not change the PWA icon

- Admin path exists: `/admin/tenants?tab=brands` (`OrgHub` → `AdminBrands`,
  `src/components/admin/AdminHubs.tsx:170`) — upload to bucket `Bite_Mascot`
  (`MASCOT_BUCKET`, `src/lib/mascotService.ts:137`) or paste URL →
  `brands.logo_url_icon` (`src/pages/admin/AdminBrands.tsx:53-75,126`).
- Boot chain: `hydratePlatformConfigFromServer()` reads the brand where
  `is_default = true` via `.maybeSingle()`
  (`src/lib/platformConfigBootstrap.ts:119`) → `brandLogoUrl` →
  `RuntimeBrandIcons` (`src/App.tsx:234`) → `applyRuntimeBrandIcons()` swaps
  favicon/apple-touch and replaces `<link rel=manifest>` with a **blob:**
  manifest (`src/lib/runtimeBrandIcons.ts:75-90`).
- Bugs/risks found:
  1. **Blob manifest + size lie:** the blob manifest declares the *same single image* as
     192×192, 512×512 and maskable (`runtimeBrandIcons.ts:42-46`) without checking real
     dimensions. The bundled fallback `/Head Logo.webp` is a wide mascot+text image, not a
     square 512 png — Chrome can reject/warn such icons, and `purpose:"any maskable"` on one
     non-padded image gets cropped by Android masks. iOS ignores manifest icons entirely and
     needs a real PNG apple-touch-icon (static head link points at a `.webp`,
     `index.html:15`).
  2. **Timing:** Chrome fetches/parses the manifest linked in `index.html:16`
     (`/manifest.webmanifest`, generated from `vite.config.ts:48-65` →
     `/pwa-192x192.png`/`/pwa-512x512.png` = orange "B") for its installability pipeline;
     the blob swap happens after React mount + async Supabase hydrate — a race the installed
     icon in the screenshot already lost.
  3. **Default-brand fragility:** no migration enforces a single `is_default` brand (checked
     `supabase/migrations` — no unique partial index found), and `AdminBrands.handleSubmit`
     never unsets other defaults. With ≥2 defaults `.maybeSingle()` errors → brand = null →
     silent fallback keeps the old logo. Editing a brand that is **not** `is_default` also
     has zero effect on the live PWA, with no warning in the UI.
  4. **Push icon orphaned:** `src/sw.ts:76-77` hardcodes `icon`/`badge` to
     `/pwa-192x192.png` (orange B) regardless of admin logo.
  5. **Already-installed icons are sticky:** an installed shortcut keeps the icon captured at
     install time (Android WebAPK / launcher cache). Even a perfect manifest change does not
     repaint existing home-screen icons reliably — uninstall + reinstall is the guaranteed
     path (must be communicated, not "fixed" by code).

### Why no install prompt appears

1. **The screenshot device already has BMB installed** → Chromium never fires
   `beforeinstallprompt` again for that profile. Expected behaviour, not a bug.
2. **PC Incognito test is invalid:** Chromium does not install web apps in off-the-record
   (incognito) profiles and does not fire `beforeinstallprompt` there; engagement heuristics
   (≥1 tap/click ever + ≥30 s viewing) are also unmet in a fresh profile. Correct test =
   a *normal, fresh* Chrome profile with any prior install removed (`chrome://apps`).
3. **Real bug (normal Chrome):** code calls `preventDefault()` on `beforeinstallprompt` in two
   places (`src/components/InAppBrowserBanner.tsx:37-44` module listener;
   `src/hooks/useInAppBrowser.ts:89-93`), suppressing Chrome's native UI — but the only
   install UI in the codebase (`PwaInstallButton`, `InAppBrowserBanner.tsx:87-136`) renders
   **only inside FB/IG/LINE WebViews** (`if (!isFB || dismissed) return children`, line 290).
   In real Chrome/Safari there is no banner at all → user sees nothing (desktop keeps only
   the omnibox install icon).
4. **In WebView it can never fire:** `src/main.tsx:24-36` intentionally unregisters the SW
   in in-app browsers (stale-build fix), so WebView visitors only ever get the manual
   "copy link / open in Chrome" guide. That part is by design and stays.
5. Secondary: `useInAppBrowser` returns `canInstall: !!installPromptRef.current` read during
   render (`useInAppBrowser.ts:155`) — stale-ref bug; consolidate capture (Phase 5).

## Phase 0 — Reproduction evidence (before any fix, do not skip)

1. DB: list `brands` rows (`id, name, is_default, is_published, status, logo_url_icon`);
   count defaults; record which row the owner edited. Fetch the current
   `logo_url_icon` and record its **real pixel dimensions/format** (download + inspect).
2. PC, **normal fresh profile** (delete old install in `chrome://apps` first; NOT incognito):
   open site (HTTPS prod), DevTools → Application → Manifest: screenshot the Installability
   section + console warnings; hard-reload; record
   `document.querySelector('link[rel=manifest]').href` (static vs `blob:`), whether
   `beforeinstallprompt` fires (temporary console listener), SW activated state, and whether
   the omnibox install icon exists. Interact (click/scroll ≥30 s) and re-check.
3. Record outcomes in the work log; decide the backfill source image for Phase 1
   (current default brand's `logo_url_icon` if it is a usable square-ish image, otherwise
   the bundled square source `Logo/Head Logo.png` — the cream "Bite me baby" artwork —
   pending owner confirmation when Phase 0 shows the set logo is unusable).

## Phase 1 — DB: generated icon columns + single-default enforcement

1. New migration (next sequential number after the latest applied; follow repo ledger rules):
   - `ALTER TABLE public.brands ADD COLUMN logo_url_icon_192 text, logo_url_icon_512 text,
     logo_url_icon_512_maskable text, logo_apple_touch_180 text;` (all nullable = fallback).
   - Dedupe `is_default` per tenant using the Phase 0 finding (keep the owner's intended
     BMB default; this step is data, confirm row before writing).
   - Partial unique index: one default per tenant
     (`CREATE UNIQUE INDEX ... ON brands(tenant_id) WHERE is_default`).
   - RPC `set_default_brand(p_brand_id)` (follow existing admin-RPC security conventions in
     the repo): in one transaction unset `is_default` for the same tenant, set the target;
     admin-role guard like sibling RPCs.
2. Backfill the 4 columns for the current default brand from the Phase 0 source image
   (one-off script/runbook in `scripts/`, outputs committed as evidence of URLs).
3. **Deploy order:** apply migration *before* code that selects the new columns, and make
   that code tolerate their absence (pre-migration deploy window falls back to static).

## Phase 2 — Icon generation at upload (browser canvas, pure core)

1. New pure lib `src/lib/brandIconGen.ts` (crop/pad math separated from canvas so it is
   unit-testable without a real canvas):
   - `any` 192/512: center-crop square, full-bleed PNG.
   - `maskable` 512: icon fitted to 80% centered on solid background (`#FFF7ED`, matching
     manifest `background_color`) — safe zone, no critical art in the crop circle.
   - apple-touch 180: square PNG (opaque background, no transparency).
   - Reject: SVG input, animated formats, longest side < 512 px → Thai error message in UI.
     Output blobs must have *actual* dimensions equal to declared sizes (assert in code).
2. Wire into `AdminBrands` upload flow (`handleLogoUpload`): generate the 4 PNGs, show
   previews (incl. circular mask preview), upload to `Bite_Mascot` at
   `brand-logos/{tenantId}/icons/{timestamp}-{size}.png` (**unique names, `upsert:false`** —
   never overwrite, so caches bust naturally), then save brand row + generated URLs in the
   single existing update. If generation/upload fails → block save with the error shown;
   never save a half-updated row.
3. UX guards in `AdminBrands`: badge/warning on the form when editing a **non-default**
   brand ("โลโก้นี้ใช้กับหน้าเว็บจริง/PWA ก็ต่อเมื่อเป็นแบรนด์ค่าเริ่มต้น"); marking
   "แบรนด์ค่าเริ่มต้น" calls `set_default_brand` RPC instead of a plain column write; list
   rows show the current PWA icon set preview for the default brand.
4. Do not change the existing `theme_tokens` overwrite behaviour (out of scope).

## Phase 3 — Real manifest endpoint (+ apple-touch route)

1. Shared manifest-builder (pure, in the serving layer): identity fields **unchanged** from
   today's build manifest (`name`, `short_name:"BMB"`, `start_url:"/"`, `scope:"/"`,
   `display:"standalone"`, theme/background colors, `orientation:"portrait"`) — changing
   identity would orphan existing installs as a different app. Icons array from the default
   brand's generated columns with exact `sizes`/`type:"image/png"`/`purpose` entries
   (`192 any`, `512 any`, `512 maskable` as separate entries/files).
2. Serving points (both, sharing the same logic shape):
   - Main domain: Cloudflare **Pages Function** `functions/manifest.webmanifest.ts`
     (verify this Pages project then deploys `functions/` from repo root; if the project
     root differs, adapt and note it). Tenant resolution: default brand of
     `DEFAULT_TENANT_ID` for the main origin.
   - Custom tenant domains: intercept `GET /manifest.webmanifest` in
     `workers/tenant-proxy/src/index.ts` **before** proxying, resolving tenant by
     `custom_domain` exactly like its existing `lookupTenant`.
   - Headers: `Content-Type: application/manifest+json`,
     `Cache-Control: public, max-age=300` (logo propagates ≤5 min; generated icon URLs are
     unique per upload so they cache forever safely).
   - **Fallback contract:** DB unreachable / no generated icons → serve the static fallback
     manifest (Phase 4 file) with 200. Never return JSON errors or `index.html` for this
     path; verify route precedence against SPA fallback on the live domain.
3. Apple-touch route: `GET /apple-touch-icon.png` via the same serving points returning the
   default brand's 180 PNG bytes (fetch server-side from Storage; fallback static file).
   Change `index.html:15` href to `/apple-touch-icon.png` (keep the static file as fallback
   asset). iOS still only snapshots the icon at Add-to-Home-Screen time — existing iOS home
   icons require remove + re-add (documented expectation).
4. Remove the blob-manifest step from `applyRuntimeBrandIcons`
   (`src/lib/runtimeBrandIcons.ts:75-90`); keep favicon + apple-touch runtime updates for
   in-session freshness. Delete/replace `buildRuntimeManifest` and update
   `src/__tests__/runtimeBrandIcons.test.ts` accordingly.

## Phase 4 — Static fallback assets (retire the orange B)

1. Add `scripts/generate-pwa-icons.mjs` producing from the square source
   (`Logo/Head Logo.png`, confirmed in Phase 0):
   `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/pwa-512-maskable.png`,
   `public/apple-touch-icon.png` (fallback file). Run once, commit outputs.
2. `vite.config.ts` manifest icons: point maskable at the new separate maskable file
   (today `any maskable` is combined on one file, lines 59-64); keep identity fields
   byte-identical to Phase 3 output.
3. `public/_headers`: explicit short cache for `/manifest.webmanifest`,
   `/apple-touch-icon.png`, `/pwa-*.png` (verify worker/function headers win on live).
4. Push: `supabase/functions/push-send` adds the default brand's `logo_url_icon_192` to the
   payload as `icon`; `src/sw.ts:74-88` uses `payload.icon ?? '/pwa-192x192.png'` for
   `icon` (badge keeps the monochrome-safe static fallback — note badge must be a simple
   silhouette; full-color logo as badge renders poorly on Android).

## Phase 5 — Install banner (custom, engagement-gated)

1. **Early capture:** tiny inline script in `index.html` head (before the bundle):
   store the deferred event on `window.__bmbDeferredInstallPrompt`, `preventDefault()`,
   dispatch `bmb:install-prompt`; `appinstalled` clears it, sets
   `localStorage bmb:pwa-installed=1`, dispatches `bmb:app-installed`.
   (preventDefault is now correct everywhere *because* the banner below exists in real
   browsers; FB WebView flow unchanged.)
2. New `src/hooks/usePwaInstallPrompt.ts` + pure helpers (dismiss TTL extracted like
   `useInAppBrowser.isDismissed`): state = captured event, `standalone`
   (`matchMedia('(display-mode: standalone)')` or `navigator.standalone`), in-app UA
   (reuse `isInAppBrowser`), interacted (first `pointerdown`/`keydown`), iOS-Safari
   eligibility, dismissed (`bmb:pwa-install-dismissed {at}`, TTL **14 days**), installed.
   Build-time kill switch `VITE_PWA_INSTALL_BANNER=false` hides everything.
3. New `src/components/PwaInstallBanner.tsx`, mounted once in `App.tsx` (sibling of
   `RuntimeBrandIcons`, outside routes), fixed bottom **above BottomNav** (check its
   height/z-index in `Layout`; `env(safe-area-inset-bottom)`), `z` below modals/BottomNav.
   Hidden on: standalone/installed, in-app browsers (existing FB banner owns that case),
   `/admin/*`, `/rider`, `/login`, `/register`, `/reset-password`, `/checkout`, `/payment/*`.
   Show rules:
   - Chromium (event captured): captured + interacted + not dismissed.
   - iOS Safari (no event; exclude CriOS/FxiOS which cannot install): not standalone +
     engaged ≥30 s in-session **or** ≥2 distinct paths (SPA route changes) + not dismissed.
   - Content: generated 192 icon preview, "Bite Me Baby" + one-line benefit (Thai),
     buttons `ติดตั้งเลย` / `ทีหลัง` (✕ = same as ทีหลัง). Android/PC button calls
     `prompt()` synchronously as the first statement of the click handler, then
     `userChoice`: accepted → hide permanently (installed key); dismissed → 14-day
     dismiss (Chrome refires the event after dismissal — timestamp must suppress it).
     iOS button opens a guide sheet (แชร์ → เพิ่มบนหน้าจอโฮม) reusing the existing
     `PwaInstallButton` guide copy from `InAppBrowserBanner.tsx:108-133` (extract shared
     strings/component; do not duplicate copy).
   - A11y: `role="region"` + aria-label, ≥44 px targets, visible focus; testids
     `pwa-install-banner/-install/-dismiss/-ios-guide`.
   - Never stack-cover the push-permission prompt: if `PushPermissionPrompt` is mounted,
     defer the install banner until it unmounts (check mount points; simplest robust check
     accepted by visual QA).
4. Consolidate duplicate capture: remove the module listener in
   `InAppBrowserBanner.tsx:37-44` and the hook listener/`canInstall` ref bug in
   `useInAppBrowser.ts:56-57,155`; both banners read the shared `window.__bmb…` +
   custom events. FB WebView behaviour must stay identical (event never fires there →
   manual guide path).

## Phase 6 — Bootstrap robustness (small, same PR)

- `platformConfigBootstrap.ts:119`: replace `.maybeSingle()` with
  `.order('created_at').limit(1)` + `console.error` on error (no longer silent-null brand);
  add/extend unit test (multiple defaults → first wins, no throw).
- After a successful brand save in `AdminBrands`, re-run
  `hydratePlatformConfigFromServer()` so the admin's own header/favicon update without a
  manual reload.

## Tests (repo style: vitest + source-contract tests)

- `brandIconGen`: crop/pad math (pure), size assertions on outputs, rejection cases.
- Manifest handler: mock DB rows → exact icons/types/purposes/identity; DB-down and
  missing-columns → static fallback served; tenant-proxy interception order test or
  contract assert on source.
- Banner gates: pure tests for dismiss TTL (14 d), standalone/in-app/route denylist,
  iOS engagement rule; source-contract asserts: early-capture script present in
  `index.html`, single capture site (no second `preventDefault` listener), no blob-manifest
  code remains, banner mounted once in `App.tsx`.
- Regression suites to re-run: `runtimeBrandIcons`, `platformConfigBootstrap`, `r70…PWA`,
  `r204…Push`, `r46LinkOut` (in-app detection), plus `npm run build` (fallback manifest
  emitted) and lint/typecheck scripts defined in `package.json`.

## Manual validation matrix (acceptance — PC Incognito explicitly NOT a valid test)

1. **Chrome PC, normal fresh profile:** uninstall old app (`chrome://apps`) → interact →
   banner appears (desktop width) → install → `chrome://apps` icon = new logo → relaunch
   standalone → banner never reappears in the installed app.
2. **Chrome PC, existing orange-B install:** after deploy + manifest revalidation the old
   icon may persist → uninstall + reinstall → new icon. (Documented platform behaviour.)
3. **Android Chrome, real device, fresh:** banner after engagement → native install dialog
   with correct icon/name → home-screen icon correct; maskable crop checked on the actual
   launcher shape.
4. **FB/Messenger WebView:** existing banner + copy-link + guide unchanged, no crash, no
   duplicate PWA banner stacked.
5. **iOS Safari, real device:** guide banner after engagement → Add to Home Screen → icon =
   generated apple-touch; repeat-add after logo change requires remove + re-add (documented).
6. **Admin self-service:** upload new square logo on the default brand → previews correct
   (incl. mask circle) → save → hard-reload storefront: header/favicon/new manifest
   (DevTools: no icon warnings, correct sizes) → `/manifest.webmanifest` curl shows
   `application/manifest+json` + `max-age=300` → Lighthouse installable audit passes.
   Editing a non-default brand shows the warning and does not affect the live PWA.
   Uploading a 256 px or SVG file → clear Thai rejection, nothing saved.
7. **Push:** test notification displays the new logo icon.
8. **Rollback check:** disable Worker/Function route → static fallback manifest still
   installable; set `VITE_PWA_INSTALL_BANNER=false` → banner gone, capture no longer
   suppresses… (note: with the flag off the early script must not preventDefault — wire the
   flag into the inline script via build-time define or accept kill-switch = banner-only
   hide with native prompt also suppressed; pick the former if trivial, else document).

## Rollout order

1. Phase 0 evidence → 2. Migration (Phase 1) applied → 3. Code Phases 2–6 →
   4. `npm run build` + unit suites → 5. Deploy site (Pages Function ships with it) →
   6. `wrangler deploy` in `workers/tenant-proxy/` (mind the account/token caveat already
   documented in its `wrangler.toml:5-9`) → 7. Live curl checks (manifest headers, fallback)
   + validation matrix. Owner test devices: uninstall + reinstall BMB once to pick up the
   new icon (announce this; it is not a regression).

## Out of scope

- Native store icons / splash screens beyond manifest fields above.
- Enabling SW/install inside FB/IG/LINE WebViews (intentionally blocked, `main.tsx:24`).
- Push-permission prompt redesign; per-tenant hostnames beyond the existing tenant-proxy
  resolution; `AdminBrands` theme-token overwrite behaviour.

## Open items (non-blocking)

- Phase 0 decides the backfill source image if the currently-set `logo_url_icon` is not a
  usable square image (candidate: `Logo/Head Logo.png`).
- Which exact duplicate `is_default` row is the intended BMB default (Phase 0 query; owner
  confirms before the dedupe migration writes).
