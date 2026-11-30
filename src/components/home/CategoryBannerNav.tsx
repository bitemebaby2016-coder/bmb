// ============================================
// Bite Me Baby — CategoryBannerNav (F-A3)
// Visual category navigation: each category is a banner card using a real
// menu image (product.image_url) + brand gradient overlay + icon + name.
// Mobile-first horizontal scroll (edge-to-edge on phones), reduced-motion safe.
// Reuses existing catalog data only — no new category/product source.
// ============================================

import type { Product, ProductCategory } from '@/types'

interface CategoryBannerNavProps {
  /** Categories to show, in display order (caller passes headingChips(...)). */
  categories: ProductCategory[]
  /** Full product list — used only to pick a representative image per category. */
  products: Product[]
  /** Fired with the category id (caller scrolls to that section). */
  onSelect: (categoryId: string) => void
}

/** First available, non-archived product image in a category (or undefined). */
function pickCategoryImage(categoryId: string, products: Product[]): string | undefined {
  const hit = (products || []).find(
    (p) => p.category_id === categoryId && p.is_available && !p.archived && !!p.image_url,
  )
  return hit?.image_url || undefined
}

export function CategoryBannerNav({ categories, products, onSelect }: CategoryBannerNavProps) {
  const items = (categories || []).map((cat) => ({
    cat,
    img: pickCategoryImage(cat.id, products),
  }))
  if (items.length === 0) return null

  return (
    <div
      className="category-banner-nav flex gap-3 overflow-x-auto pb-2 mt-3 -mx-4 px-4 sm:mx-0 sm:px-0"
      role="group"
      aria-label="เลือกหมวดหมู่เมนู"
    >
      {items.map(({ cat, img }) => (
        <button
          key={cat.id}
          type="button"
          data-testid={`home-banner-cat-${cat.id}`}
          onClick={() => onSelect(cat.id)}
          className="relative shrink-0 w-[140px] h-[92px] rounded-2xl overflow-hidden border border-brand-border shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
        >
          {img ? (
            <img
              src={img}
              alt=""
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-brand-primary to-brand-accent" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <span className="absolute inset-x-0 bottom-0 p-2 text-left text-white text-sm font-semibold leading-tight drop-shadow">
            <span aria-hidden="true">{cat.icon}</span> {cat.name}
          </span>
        </button>
      ))}
    </div>
  )
}