# R154 — Add-on Library (Relational, Option A) + Click-to-Toggle UX

## Goal
Replace per-product add-on authoring with a tenant-scoped **library** (`addon_groups` / `addons` / `product_addon_groups` — tables already exist from 067, RLS from 071, grants from 158) and let admins click chips to attach add-ons/upsells to each menu. `products.addons` JSON stays the **materialized snapshot** used by pricing (237) and the storefront, so no pricing/order regression.

## Decisions (resolved)
- **Source of truth for authoring:** relational library. **Source of truth for runtime pricing:** `products.addons` JSON (write-through, never edited by hand in UI).
- **Schema:** extend existing tables in **new migration 238** (never edit 067/070/071/158/237).
- **Tenant:** every row carries `tenant_id` via `resolveAdminTenantId()`; reads filter by tenant.
- **Permissions:** write = `admin` / `tenant_admin` (matches RLS `is_tenant_admin`); kitchen/inventory read-only.
- **Legacy JSON import:** one-time admin button, idempotent, dedupe by group name per tenant.
- **Out of scope:** per-branch add-on overrides, option-level cost/margin, drag reorder (numeric `sort_order` instead), changes to `compute_addons_price`.

## Data mapping (library → JSON)
| JSON field (`products.addons[]`) | Library source |
|---|---|
| `id` | `addon_groups.id` |
| `name` | `addon_groups.name` |
| `price` | `addon_groups.price` |
| `type` | `addon_groups.type` |
| `options` | active `addons.name` ordered by `addons.sort_order` |
| `max_selections` | `product_addon_groups.max_selection > 0 ? max_selection : addon_groups.max_selections` |
| `option_prices` | `{ addon.name: addon.price }` for `price > 0` |
| `promo_price` / `cost` / `margin_weight` / `max_len` / `cross_sell` | `addon_groups` columns (omit when default) |
| `is_active` | `product_addon_groups.is_active && addon_groups.is_active` |

## Migration 238 (new file, one version)
- `addon_groups`: add `type text NOT NULL DEFAULT 'checkbox'`, `price numeric(10,2) NOT NULL DEFAULT 0`, `max_selections int NOT NULL DEFAULT 1`, `promo_price numeric(10,2) NOT NULL DEFAULT 0`, `cost numeric(10,2) NOT NULL DEFAULT 0`, `margin_weight int NOT NULL DEFAULT 0`, `cross_sell bool NOT NULL DEFAULT true`, `max_len int NOT NULL DEFAULT 0`.
- `addons`: add `promo_price numeric(10,2) NOT NULL DEFAULT 0`, `cost numeric(10,2) NOT NULL DEFAULT 0`, `margin_weight int NOT NULL DEFAULT 0` (option `price` already exists).
- `product_addon_groups`: add `sort_order int NOT NULL DEFAULT 0`, `is_active bool NOT NULL DEFAULT true`.
- Backfill `tenant_id = 'tenant-bmb-001'` where null, then `SET NOT NULL` on all three tables (070 already guarantees no nulls).
- Indexes: `addons(addon_group_id)`, `product_addon_groups(addon_group_id)`.
- No RLS/grant changes (071/158 already cover). Idempotent (`ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`).
- Ledger: apply via `supabase db push` (postgres role) after backup; verify `migration list --linked` = 238/238.

## New code
1. `src/lib/bmbAdminApi_addonLibrary.ts`
   - `listAddonLibrary(tenantId)` → groups + options + links (tenant-filtered, ordered).
   - `createGroup/updateGroup/softDeleteGroup` (soft when linked, hard only when unused).
   - `createOption/updateOption/deleteOption` (recompute JSON for linked products after option change).
   - `linkGroup(productId, groupId, {maxSelection,sortOrder})` / `unlinkGroup` / `setLinkActive`.
   - `importAddonsFromProducts(tenantId)` → idempotent JSON→library import + link.
   - All writes use `resolveAdminTenantId()` and `writeAuditLog`.
2. `src/lib/addonCompose.ts`
   - `composeProductAddons(productId, links, groups, options): AddonJson[]` implementing the mapping table.
   - `recomposeProductAddons(productId)` helper used after any library/link change.
3. `src/types/index.ts`: `AddonGroup`, `AddonOption`, `ProductAddonLink` interfaces.

## UX changes (click, no retyping)
- `AddonUpsellManager.tsx`
  - Zone A becomes: product picker → **chips of library groups** (search + category) with checkbox/toggle; selected groups show `max_selection` override + sort; button “สร้างกลุ่มใหม่ในคลัง”.
  - New “คลังแอดออน” section: list groups, edit via existing `AddonsEditor` (map group↔draft), duplicate, soft delete, “นำเข้าจาก products.addons”.
  - Zone B upsell: keep config, add chips for per-product pairing (already `perProduct`).
- `AdminProducts.tsx` product card
  - “จิ้มแอดออน” button → popover chips (library groups) → toggle link → recompose → `updateProduct(id,{addons})`.
  - “จิ้มอัพเซล” button → popover product chips → update `upsell_config.perProduct`.
  - Remove the inline `AddonsEditor` from the product form (library is the authoring surface); keep a read-only summary of linked groups.
- Read-only roles: disable chips/save with the existing `addon-upsell-readonly` notice.

## Back-compat / rollout
1. Apply 238 (backup + ledger verify).
2. Deploy client; open tab → “นำเข้าจาก products.addons” once (idempotent).
3. Verify storefront add-on prices unchanged (237 snapshot), then continue using chips.
4. Dual-write rule: any library/link/option mutation calls `recomposeProductAddons` for affected products; never save `products.addons` from the old JSON editor.

## Validation
- Unit: compose mapping (order, active flags, max override, option_prices, empty), import dedupe/idempotency, link toggle recompose.
- Source contract: chips exist in `AdminProducts`/`AddonUpsellManager`, old inline editor removed, read-only guard.
- Fresh replay `e2e/ci/w2_fresh_replay_full.sh` 001→238 (no skip) + `migration list --linked` 238/238.
- Gates: tsc 0 · lint (brandNameGuard + languageSanity) · `vitest run` 276+ files 0 fail · `npm run build` 0.
- Docs: update `BMB_CHANGELOG.md`, `BMB_MASTER_STATUS.md`, `BMB_WORK_QUEUE.md`, `BMB_AI_WORKING_STATE.md` (R154), then commit + push only after all gates pass.

## Ordered tasks
1. Write migration 238; run fresh replay locally.
2. Add types + `bmbAdminApi_addonLibrary.ts` + `addonCompose.ts`.
3. Build library section + chips in `AddonUpsellManager`.
4. Add card chips + remove inline editor in `AdminProducts`; wire recompose on save.
5. Implement idempotent import button.
6. Add/adjust tests (compose, import, source contract, read-only).
7. Run gates (tsc/lint/vitest/build) + fresh replay + ledger 238/238.
8. Update 4 canonical docs.
9. Commit + push (implementation agent only, after Owner approval).
10. Owner live test: library CRUD, chip attach/detach, import, price parity, kitchen read-only.

## Risks
- JSON drift if any path writes `products.addons` directly → centralize recompose; add test asserting only compose writes.
- Concurrent admin edits → last-write-wins; acceptable single-tenant.
- Existing `addon_groups` rows may be empty (067 note) → import is the migration path for JSON data.