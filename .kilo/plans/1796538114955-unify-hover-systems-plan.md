# Plan: Unify All Image Hover Systems (Option A)

## Goal
Replace 11+ competing hover systems with **ONE unified paradigm** applied consistently across all card types.

---

## Current Systems Inventory (11+)

| # | System | Card Types | Base State | Hover State | Notes |
|---|--------|------------|------------|-------------|-------|
| 1 | Food Card | `.food-card` | `scale(1)` | `scale(1.05)` | Aspect 4/3 → overridden to 1/1 |
| 2 | Home Card (carousel) | `.home-card` | `scale(1)` | `scale(1.06)` | **Overridden by #7** |
| 3 | Drink/Snack | `.drink-card`, `.snack-card` | `scale(1)` | `scale(1.06)` | **Overridden by #7** |
| 4 | FMC/Menu | `.fmc-card`, `.menu-card` | — | — | **Overridden by #7** |
| 5 | Review Card 3D | `.review-card-3d` | `scale(1.02)` | `scale(1.08)` | 3D tilt + scale |
| 6 | Review Gallery | `.review-gallery-item` | `scale(1)` | `scale(1.04)` | Simple |
| 7 | **Unified Floating** | `.drink/snack/home/fmc/menu` | `translateY(-10px) scale(1.04)` | `translateY(-16px) scale(1.08)` | **Dominant, overrides 2-4** |
| 8 | Promo Card | `.promo-card` | card lift | card lift only | No image zoom |
| 9 | Theater Hero/Rec | `.theater-hero`, `.theater-rec` | — | shade/glow only | No image zoom |
| 10 | Review Card 3D | `.review-card-3d` | 3D tilt + `scale(1.02)` | 3D tilt + `scale(1.08)` | Unique |
| 11 | FLAD/Hero/Other | various | various | various | Specialized |

---

## Decision: Which Paradigm to Keep?

**Recommendation: Modified "Simple Scale" (System 6 style)**

### Why:
- **Predictable**: `scale(1)` → `scale(1.04~1.06)` is universally understood
- **Performant**: No translateY layout shifts, no z-index/overflow management
- **Accessible**: Works with `prefers-reduced-motion` easily
- **Consistent**: Same behavior regardless of container geometry
- **Frame-agnostic**: Works with any aspect-ratio (4/3, 1/1, 4/5)

### What to Discard:
- **Floating base transform** (`translateY(-10px) scale(1.04)`) — causes layout instability, inconsistent overflow, z-index wars
- **3D tilt** (review-card-3d) — keep ONLY for `.review-card-3d` (unique UX)
- **Card lift** (promo-card) — keep card lift, no image zoom
- **Theater shade/glow** — keep as-is (no image zoom)

---

## Unified Paradigm Spec

### Base State (all card media images)
```css
.card-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease, box-shadow 0.3s ease;
  transform: scale(1);  /* explicit base */
}
```

### Hover State (configurable per card "tier")

| Tier | Card Types | Image Hover | Card Hover | Rationale |
|------|------------|-------------|------------|-----------|
| **Standard** | `.food-card`, `.home-card`, `.drink-card`, `.snack-card`, `.fmc-card`, `.menu-card`, `.promo-card` | `scale(1.04)` | `translateY(-2px) + shadow` | Subtle, consistent |
| **Emphasis** | `.review-card-3d` | `scale(1.08)` | 3D tilt `perspective(1100px) rotateX(3deg) rotateY(-3deg) translateY(-4px)` | Unique 3D UX preserved |
| **Subtle** | `.review-gallery-item` | `scale(1.04)` | none | Gallery context |
| **None** | `.theater-hero`, `.theater-rec`, `.theater-rec-card`, `.flad-card`, `.hero-section` | `none` | card-only or none | Theater/brand cards |

---

## Implementation Tasks

### 1. Create Unified CSS Module (new file or section)
- Define `.card-media` base class (or reuse existing media classes)
- Define hover tiers as modifier classes
- Use CSS custom properties for scale values (easy to tweak)

### 2. Remove All Conflicting Rules
Delete from `index.css`:
- Lines 328-330: `.food-card:hover .food-card-image img`
- Lines 1086: `.home-card:hover .home-card-media img`
- Lines 1444-1445: `.drink-card:hover .drink-card-media img`, `.snack-card:hover...`
- Lines 1643-1683: **Entire Unified Floating System block** (the root cause)
- Lines 1654, 1678: Floating base/hover transforms
- Lines 1646-1647: `overflow: visible` + border-radius on media containers
- Lines 1648-1657: Base transform on media images
- Lines 1661-1683: Hover transforms on media containers and images

### 3. Apply Unified Classes to HTML/TSX
Update components to use unified media class:
- `HomeProductCard.tsx` → add `card-media` to image wrapper
- `FoodCard.tsx` (if exists) → unify
- `DrinkCard.tsx`, `SnackCard.tsx` → unify
- `FMC/MenuCard.tsx` → unify
- `ReviewCard3D.tsx` → keep special tier
- `ReviewGallery.tsx` → subtle tier
- Theater cards → no-zoom tier

### 3. Fix frameCanonical.css Conflict
- Move `aspect-ratio` definitions OUT of frameCanonical OR
- Make frameCanonical use CSS custom properties so components can override
- Or: remove frameCanonical aspect-ratio for media classes, let each card type define its own

### 4. Clean Up `overflow: visible` / `z-index` Cruft
- Remove `overflow: visible` from all card/media containers (default `overflow: hidden` is safer)
- Remove z-index management for media (no longer needed without floating)

### 5. Add `prefers-reduced-motion` Support
```css
@media (prefers-reduced-motion: reduce) {
  .card-media img { transition: none; }
  .card-media:hover img { transform: none; }
}
```

### 6. Verify All Card Types
Test each card type in:
- Carousel (HorizontalCarousel)
- Grid (CategorySections)
- Theater (FoodTheater)
- Review sections
- Promo banners

---

## File Targets

### Primary: `src/index.css`
- Remove ~80 lines of conflicting hover code
- Add unified system (~40 lines)

### Secondary: `src/styles/frameCanonical.css`
- Remove media aspect-ratio overrides OR make them configurable

### Components (if class names change):
- `src/components/home/HomeProductCard.tsx`
- `src/components/home/FMC/MenuCard.tsx` (if exists)
- `src/components/theater/FoodTheater.tsx`
- `src/components/review/ReviewCard3D.tsx`
- `src/components/home/HorizontalCarousel.tsx` (indirect)

---

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Visual regression on specific card | Medium | High | Test each card type in isolation |
| frameCanonical aspect-ratio breaks layout | High | Medium | Fix frameCanonical first or use `!important` on component level |
| `overflow: visible` removal clips floating badges | Medium | Medium | Move badges to card level, not media level |
| 3D review card breaks | Low | High | Isolate `.review-card-3d` tier completely |
| Z-index issues with sched-cal popup | Medium | Medium | Verify sched-cal z-index > card |

---

## Validation Checklist

- [ ] All standard cards show `scale(1.04)` on hover
- [ ] Review 3D card shows 3D tilt + `scale(1.08)`
- [ ] Gallery cards show `scale(1.04)` only
- [ ] Theater cards show NO image zoom
- [ ] Promo cards lift only (no image zoom)
- [ ] No `translateY` on images in base state
- [ ] No `overflow: visible` on media containers
- [ ] `prefers-reduced-motion` disables all transforms
- [ ] Badges/chips/sched-cal still visible and clickable
- [ ] No layout shift on hover
- [ ] Consistent across carousel, grid, theater, review sections

---

## Rollout Strategy

1. **Branch**: `feat/unify-hover-systems`
2. **Phase 1**: Add unified CSS, remove conflicting rules, fix frameCanonical
3. **Phase 2**: Update component class names (if needed)
4. **Phase 3**: Visual QA on all pages
5. **Phase 4**: Merge after stakeholder review

---

## Open Questions for User

1. **Scale values**: Confirm `1.04` standard / `1.08` emphasis / `1.04` subtle — or different values?
2. **Card lift**: Keep `translateY(-2px)` on card hover for standard tier? Or just image scale?
3. **Shadow on hover**: Keep box-shadow increase on card hover for standard tier?
4. **frameCanonical**: Remove media aspect-ratio entirely, or make it a CSS variable per component?
5. **Badges on media**: Currently `z-index: 40` on `.home-card-badge` etc. — move to card level?
6. **Sched-cal popup**: Verify z-index (currently 32) still works above unified cards.

---

## Recommended Answers (User Confirmation Needed)

| Question | Recommended |
|----------|-------------|
| Scale values | 1.04 std / 1.08 emphasis / 1.04 subtle ✓ |
| Card lift | Yes, `translateY(-2px)` + shadow increase ✓ |
| frameCanonical | Remove media aspect-ratio lines; let each card define own ✓ |
| Badges | Move to card (`.home-card`) not media; keep `z-index: 40` ✓ |
| Sched-cal | Verify z-index 32 > card (card z-index auto) ✓ |