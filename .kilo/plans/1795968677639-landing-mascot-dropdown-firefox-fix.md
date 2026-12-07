# Plan: Landing Page UX — Bigger Mascot + Dropdown Quick Actions + Firefox Fix

## Context

Landing page (`TalkToBiteHomePage` → `TalkToBite.tsx` mode="home") has three issues:
1. Mascot is too small (`w-36 h-36 md:w-44 md:h-44`)
2. 5 quick-action buttons clutter the page and cause Firefox content cut-off at the bottom
3. Main CTA button label is "คุยกับ Bite ได้เลย" — Owner wants "สั่งอาหารกับ BITE"

## Files to Modify

- `src/components/ai/TalkToBite.tsx` — single file, lines 1038–1080

## Tasks (Atomic — one at a time)

### Task 1: Expand mascot size (line ~1043)

**Current:**
```tsx
className="animate-float w-36 h-36 md:w-44 md:h-44"
```

**Change to:**
```tsx
className="animate-float w-48 h-48 md:w-56 md:h-56"
```

`size="lg"` prop on `<MascotBadge>` stays as-is (CSS class `.mascot-badge--lg` = 104px is overridden by className anyway).

### Task 2: Change main CTA button text (line ~1056)

**Current:**
```tsx
🎙 คุยกับ Bite ได้เลย
```

**Change to:**
```tsx
🎙 สั่งอาหารกับ BITE
```

Keep the same `onClick`, `className`, `data-testid="ttb-talk"`.

### Task 3: Replace Quick Actions div (lines ~1060-1079) with dropdown button

Remove the existing `<div className="mt-5 flex flex-wrap ...">` block with 5 buttons.

Replace with a new dropdown button + panel:

```tsx
{/* Quick actions dropdown — hidden behind button to save space */}
<div className="mt-4 relative">
  <button
    type="button"
    onClick={() => setQuickOpen(!quickOpen)}
    className="text-sm text-brand-muted hover:text-brand-accent transition-colors flex items-center gap-1"
    aria-expanded={quickOpen}
    data-testid="ttb-quick-toggle"
  >
    หรือ ทางลัดสำหรับคนขี้เกียจพิมพ์
    <span className={`transition-transform ${quickOpen ? 'rotate-180' : ''}`}>▾</span>
  </button>
  {quickOpen && (
    <>
      <div className="fixed inset-0 z-40" onClick={() => setQuickOpen(false)} />
      <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 z-50 bg-brand-surface rounded-xl shadow-lg border border-brand-border p-2 flex flex-col gap-1.5 min-w-[200px]">
        <button type="button" onClick={() => { setQuickOpen(false); openConversation(() => void handleOrderAgain()) }} className="px-4 py-1.5 text-brand-accent border border-brand-border bg-white hover:bg-brand-bg rounded-full text-sm font-medium text-left" data-testid="ttb-again">
          🔄 สั่งเหมือนเดิม
        </button>
        <button type="button" onClick={() => { setQuickOpen(false); openConversation(() => void handleRecommend()) }} className="px-4 py-1.5 text-brand-accent border border-brand-border bg-white hover:bg-brand-bg rounded-full text-sm font-medium text-left" data-testid="ttb-recommend">
          ✨ แนะนำให้หน่อย
        </button>
        <button type="button" onClick={() => { setQuickOpen(false); openConversation(() => void showMenu()) }} className="px-4 py-1.5 text-brand-accent border border-brand-border bg-white hover:bg-brand-bg rounded-full text-sm font-medium text-left" data-testid="ttb-menu">
          🍽️ เมนูทั้งหมด
        </button>
        <button type="button" onClick={() => { setQuickOpen(false); openConversation(() => void handleBestSellers()) }} className="px-4 py-1.5 text-brand-accent border border-brand-border bg-white hover:bg-brand-bg rounded-full text-sm font-medium text-left" data-testid="ttb-bestsell">
          🔥 ขายดีวันนี้
        </button>
        {customer && (
          <button type="button" onClick={() => { setQuickOpen(false); openConversation(() => void handleFavorites()) }} className="px-4 py-1.5 text-brand-primary border border-brand-primary bg-brand-bg rounded-full text-sm font-medium text-left" data-testid="ttb-fav">
            ❤️ ของโปรด
          </button>
        )}
      </div>
    </>
  )}
</div>
```

**Add new state** near the top of `TalkToBite` function:
```tsx
const [quickOpen, setQuickOpen] = useState(false)
```

### Task 4: Fix container for Firefox — prevent content cut-off (line ~1038)

**Current:**
```tsx
<div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-6">
```

**Change to:**
```tsx
<div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-6 min-h-[80vh]">
```

This ensures the content area has a minimum height of 80% viewport height, preventing Firefox from cutting off bottom content when the total content height exceeds the available space.

## Verification

1. `npm run typecheck` — tsc passes
2. `npm run lint` — lint passes
3. `npm run build` — build succeeds
4. `npm run test` — vitest passes (no new tests needed, but verify existing TalkToBite tests)
5. Visual: Open `/` in Firefox — mascot is larger, quick actions hidden behind dropdown button, no bottom cut-off, CTA button says "สั่งอาหารกับ BITE"

## Rules Compliance

- **Atomic execution**: Each task is a single small edit to one file
- **No placeholders**: Full implementation code provided
- **No scope reduction**: All 4 changes implemented
- **Bootstrap**: AI_ENTRYPOINT.md → UNIVERSAL_MASTER_AI_RULES.md → BMB_AI_WORKING_STATE.md read and followed
- **Source of truth**: Actual code is source of truth
- **No duplicate work**: This is new UX work, not redoing any LIVE_VERIFIED task

## Out of Scope

- Changes to `MascotBadge.tsx` component itself
- Changes to `MascotWrapper.tsx`
- CSS changes to `.mascot-badge--lg` in `index.css`
- Any backend/API/migration changes
- Deploy (client-only change)