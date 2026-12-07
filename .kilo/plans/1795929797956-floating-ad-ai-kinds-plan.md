# Plan: Make AI-Generated Images Selectable From Every Source (All Kinds)

## 1. Current State (verified)

- **AI albums** live in `bmb-images/ai-generated/<kind>/` (menu, studio, promo, festival, legacy root). Created via `ContentTab` tab (studio/promo/festival/menu/legacy) and moved between folders (`ai-generated/_disabled/<kind>/`).
- **Only `menu`-kind** AI images are wired into floating ads:
  - `FloatingAdTab.available.menu` filters `listAiAlbumFiles()` to `path.startsWith('ai-generated/menu/')` (line 111).
  - `FloatingAdBanners.tsx` badge labels/colors exist for all 4 `FloatingAdSourceType`s, but `menu` was hardcoded to `ai-generated/menu/`.
  - `FloatingAdResolver` resolves `item.type === 'menu'` from `catalog.menu` (which currently holds ONLY `ai-generated/menu/` rows).
- **`FloatingAdSourceType = 'promotion' | 'post' | 'product' | 'menu'`** — no `'ai'` type.
- `FloatingAdConfig.sources` only defines `promotions/posts/products`; no source-config card for `menu` either.
- Result: admin can only pick **menu** AI pictures into the rotating card; studio/promo/festival/legacy AI pictures are invisible to floating ads.

## 2. Gap
User asks: *"AI-generated images categorized by type, already tied to floating display rules — right? Create them and allow selecting from **all sources** which to show in floating ad display rules."*
→ Currently only `menu` kind is selectable. We need every kind (menu, studio, promo, festival, legacy) to appear in the rotating cards.

## 3. Design Decisions (existing rules preserved)

1. **Extend `FloatingAdSourceType`** → `'promotion' | 'post' | 'product' | 'menu' | 'ai'`.  
   `'ai'` = all AI-generated images regardless of category.
2. **Extend `FloatingAdConfig.sources`** → add `ai: { enabled: boolean; maxItems: number }`.
3. **`FloatingAdTab`**:
   - Build `available.ai` from **ALL** AI kinds (`listAiAlbumFiles()`, exclude `_disabled`), grouped by kind tag.
   - Add a source-config card for `ai` (enable + maxItems).
   - Expose `available.ai` in Section B "รายการว่าง" alongside the others.
4. **`floatingAdResolver.ts`**:
   - Add `ai?: Array<{id, name, url}>` to `FloatingAdCatalog`.
   - Add branch `item.type === 'ai'` → resolve from `catalog.ai` (mirroring `menu`).
   - Update `prefixOf()` mapping for `'ai'` → `'ai'` prefix for id tokenization.
5. **`FloatingAdBanners.tsx`**:
   - Add `'ai': 'ภาพ AI', 'bg-gray-500 text-white'` to `BADGE_LABELS` / `BADGE_COLORS`.
   - Extend `sourceTypeOf()` to detect ids prefixed `ai-`.
6. **Backward compatible**: `menu` keeps its old behavior (`ai-generated/menu/` only); all other types unchanged.

## 4. Implementation Tasks

### A. Types (`src/types/index.ts`)
```ts
export type FloatingAdSourceType = 'promotion' | 'post' | 'product' | 'menu' | 'ai'
```
### B. Settings (`src/lib/bmbAdminApi_settings.ts`)
- Add `ai: FloatingAdSourceConfig` to `DEFAULT_FLOATING_AD_CONFIG`.
- Extend `migrateLegacyFloatingAd` to carry `ai` fields.

### C. Resolver (`src/lib/floatingAdResolver.ts`)
- Add `ai?: Array<{id: string; name: string; url: string}>` to `FloatingAdCatalog`.
- Insert branch before `post`:
  ```ts
  if (item.type === 'ai') {
    const p = catalog.ai?.find((r) => String(r.id) === String(item.id))
    if (!p) continue
    out.push({
      id,
      sourceType: 'ai',
      title: item.title ?? String(p.name || 'AI'),
      description: item.description ?? '',
      image: item.image ?? p.url,
      coupon: undefined,
      href: '/ai',
    })
    continue
  }
  ```
- Update `prefixOf`:
  ```ts
  return type === 'promotion' ? 'promo' : type === 'product' ? 'prod' : type === 'menu' ? 'menu' : type === 'post' ? 'post' : type === 'ai' ? 'ai' : 'promotion';
  ```

### D. Tab UI (`src/components/admin/FloatingAdTab.tsx`)
- Import `listAiAlbumFiles`.
- Load effect: replace `menuFiles.filter(path.startsWith('ai-generated/menu/'))` with `listAiAlbumFiles().filter(f => f.path.startsWith('ai-generated/') && !f.path.includes('/_disabled/'))` mapped via `toSourceItemAi` (new helper returning `{id, title, description, image, type:'ai', meta}`).
- Add source-config card row for `ai` in Section A grid.
- Extend `updateSourceConfig` mapping:
  ```ts
  const sourceKey = source === 'promotion' ? 'promotions' : source === 'post' ? 'posts' : source === 'products' : source === 'menu' ? 'promotions' : source === 'ai' ? 'sources.ai' : ...
  ```
  *(simplify: add `ai` → `sources.ai`)*.
- Add `available.ai = getAvailablePool('ai')` in `getDisplayItems`/pool rendering.

### E. Badges (`src/components/home/FloatingAdBanners.tsx`)
- Add to `BADGE_LABELS`: `{ promotion: 'โปรโมชั่น', post: 'กิจกรรม', product: 'เมนูแนะนำ', menu: 'เมนูแนะนำ', ai: 'ภาพ AI' }`.
- Add to `BADGE_COLORS`: `{ promotion: 'bg-brand-primary text-white', product: 'bg-red-500 text-white', post: 'bg-amber-500 text-white', menu: 'bg-emerald-500 text-white', ai: 'bg-gray-500 text-white' }`.
- Extend `sourceTypeOf`:
  ```ts
  return promo.id.startsWith('promo-') ? 'promotion' : promo.id.startsWith('prod-') ? 'product' : promo.id.startsWith('menu-') ? 'menu' : promo.id.startsWith('ai-') ? 'ai' : promo.id.startsWith('post-') ? 'post' : 'promotion';
  ```

### F. Tests
- Add assertions in `__tests__` (e.g., `aiImageStudio.test.ts` already checks kinds; add `available.ai` includes all kinds, `resolveFloatingAdCards(ai item)` returns sourceType 'ai').
- Run full suite.

## 5. Validation
- `npx vitest run` → 270 files / 3,127 tests, all green.
- `tsc --noEmit` → 0 errors.
- ESLint → pass.
- `npm run build` → PWA v1.3.0 builds.

## 6. Open Questions
- `AdminMarketing.tsx` has a separate `floating_ad_image` single-image setting (from `business_settings`). Is this related to multi-source selection? Leave untouched unless requested.
- Migration 107 RLS on `media_assets`/storage bucket for `ai-generated/ai-*` paths — assumed covered by existing migration 011/105.
- Collision risk: two AI files with identical names in different kind folders could produce same `id` (`ai-name`). Filenames are unique per kind folder, but worth verifying.
