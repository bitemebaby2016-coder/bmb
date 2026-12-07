# Plan: Order Mode Notice as Blocking Gate Before OrderBuilderModal

## Problem
Currently `OrderModeNoticeModal` fires via `ORDER_MODE_ADD_EVENT` as a fire-and-forget notification. It appears **after** `OrderBuilderModal` opens (z-60 over z-50) or briefly before direct `addItem()` calls. User wants it to be a **blocking gate**: show mode notice → user clicks "เข้าใจแล้ว" → **then** open OrderBuilderModal / proceed to add-to-cart.

## Current Flow (Broken)
```
User clicks "Add to Cart"
    │
    ▼ emitOrderModeAdd(mode) fires event
    ▼ OrderModeNoticeModal opens (z-60)  ← non-blocking, fires immediately
    ▼ openBuilder() opens OrderBuilderModal (z-50)  ← opens regardless
    ▼ User configures add-ons → clicks "เพิ่มลงตะกร้า"
    ▼ addItem() → item in cart
```

## Desired Flow
```
User clicks "Add to Cart"
    │
    ▼ showModeNotice(mode) → returns Promise
    ▼ OrderModeNoticeModal opens (z-60)  ← BLOCKING
    ▼ User clicks "เข้าใจแล้ว ดำเนินการต่อ"
    ▼ Promise resolves
    ▼ openBuilder() opens OrderBuilderModal (z-50)  ← ONLY after acknowledgment
    ▼ User configures add-ons → clicks "เพิ่มลงตะกร้า"
    ▼ addItem() → item in cart
```

## Changes Required

### 1. `src/lib/orderNotice.ts` — Add Promise-based API
- Add `showModeNotice(mode: OrderMode): Promise<void>` function
- Returns Promise that resolves when user clicks "เข้าใจแล้ว"
- Internally uses a queue to handle rapid calls (dedupe while open)
- Keep existing `emitOrderModeAdd` for backward compat (fire-and-forget)

### 2. `src/components/order/OrderModeNoticeModal.tsx` — Support Promise Resolution
- Add `resolveRef` to store pending promise resolvers
- Expose `show(mode)` static method or use context/store to trigger
- When "เข้าใจแล้ว" clicked → resolve all pending promises for that mode
- Keep localStorage count logic unchanged

### 3. `src/lib/orderEntry.ts` — Await Notice Before Opening Builder
```typescript
// BEFORE (line 82-83):
emitOrderModeAdd(mode)
useOrderBuilderStore.getState().openBuilder(...)

// AFTER:
await showModeNotice(mode)
useOrderBuilderStore.getState().openBuilder(...)
```

### 4. Update Other Call Sites
- `src/components/theater/FoodTheater.tsx` — `add()` and `customize()`
- `src/pages/HomePage.tsx` — `handleSameDay`/`handlePreOrder`
- `src/components/ai/TalkToBite.tsx` — `addToCart()` and `confirmDraft()`

For **direct-add paths** (no OrderBuilderModal): await notice → then `addItem()`
For **builder paths**: await notice → then `openBuilder()`

### 5. `src/components/layout/Layout.tsx` — Ensure Modal Mounted
- `OrderModeNoticeModal` already mounted globally (z-60)
- No changes needed unless we move to Portal/Context pattern

## Edge Cases
| Scenario | Handling |
|----------|----------|
| Rapid clicks on multiple items | Queue promises; show notice once; resolve all when dismissed |
| Notice already shown (count ≥ NOTICE_MAX) | Promise resolves immediately (no modal) |
| User closes modal via backdrop/ESC | Treat as "accept" → resolve promise (same as button) |
| Guest → Login mid-flow | Subject changes; notice may show again (existing behavior) |

## Testing
- Unit test `showModeNotice` returns resolved promise when count ≥ NOTICE_MAX
- Integration test: click "Add to Cart" → notice appears → click accept → OrderBuilderModal opens
- Verify direct-add paths: notice → accept → item added to cart
- Verify PRE_ORDER vs SAME_DAY independent counts

## Rollout
- Single PR with all call sites updated
- No migration needed (localStorage keys unchanged)
- Feature flag not needed (behavioral improvement only)