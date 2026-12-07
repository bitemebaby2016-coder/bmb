# Plan — Sticker: Shift Row + NOTICE 2 Rows, Batch-Print Hang Fix, Sticker Status on Orders

## Goal (Owner request, 3 parts)
1. **Sticker template (แบบ B, +2 rows only):** add a delivery-shift row `○ รอบเช้า ○ กลางวัน ○ รอบเย็น` (● = matching the order's real delivery round) **and** make `NOTICE :` wrap to **2 rows** (overflow cut). ORDER LIST stays 4 rows.
2. **Batch-print must not hang:** accepting/receiving many orders at once then printing must not jam the BLE printer.
3. **Sticker status on the order summary page:** show which orders already had a sticker printed.

## Decisions (resolved)
- **Sticker status storage:** DB `print_jobs` with new `job_type = 'sticker'` (durable, multi-device, matches project "print_jobs = audit surface" + honesty principle: `sent` on queue, `printed` on device confirm, `failed` on reject).
- **Shift source:** `orders.delivery_round_id` → `delivery_rounds.round_key` (`morning`/`midday`/`evening`). No round / unknown key = no circle ticked (null).
- **Batch fix:** serialize all sticker prints through one in-memory promise-chain (mutex) in `stickerQueue.ts` so concurrent fire-and-forget calls can't collide on the single BLE GATT connection.
- **Scope = 2 rows:** shift (+1) + NOTICE 2nd row (+1). ORDER LIST unchanged (4). QR shrinks 150px → ~94px (still scannable).
- **Next migration number:** 236 (latest applied = 235).

## Key files
- `src/lib/stickerForm.ts` — form fields (add `shift`)
- `src/lib/stickerPng.ts` — PNG layout (shift row + NOTICE 2 rows)
- `src/lib/printService.ts` — `PrintOrderData`/`PrintableOrder` (+shift fields), `buildBmbStickerHtml` (HTML shift row + NOTICE 2 rows)
- `src/lib/stickerQueue.ts` — serial print queue (hang fix)
- `src/pages/admin/AdminOrders.tsx` — resolve shift, record sticker job, summary badge
- `src/pages/admin/AdminPos.tsx` — resolve shift, record sticker job
- `supabase/migrations/236_print_jobs_sticker_type.sql` — allow `'sticker'` job type
- Tests: `bmbSticker.test.ts`, `stickerPng.test.ts`, `stickerForm.test.ts`, `r73StickerLayoutNotice.test.ts`, `stickerQueueR31.test.ts`, `printTemplates.test.ts`

## Ordered tasks

### T1 — Migration 236: allow `job_type='sticker'`
- New `supabase/migrations/236_print_jobs_sticker_type.sql`:
  - Drop + recreate `print_jobs` `job_type` CHECK to `IN ('receipt','kitchen_ticket','sticker')` (keep RLS policy `print_jobs_admin_all`, `print_jobs_staff_all`, grants, indexes).
  - Update `enqueue_print_job` RPC guard to accept `'sticker'`; deterministic id `pj-<order_number>-sticker` (ON CONFLICT DO NOTHING, idempotent).
  - `mark_print_job` is generic — no change expected (verify).
- Apply via Supabase CLI/Management API; run `supabase migration list --linked` → confirm 236 Remote value present (ledger integrity, AI_ENTRYPOINT §20).

### T2 — `stickerForm.ts`: shift field
- Add `STICKER_SHIFT_LABELS = { morning:'รอบเช้า', midday:'รอบกลางวัน', evening:'รอบเย็น' }`, `StickerShiftKey`, `STICKER_SHIFT_KEYS`.
- Add `shift: StickerShiftKey | null` to `StickerFormFields`.
- Add pure `detectStickerShift(o)` reading `o.delivery_shift` (resolved upstream) → validate against keys, else null.
- Populate `shift` in `stickerFormFields()`.

### T3 — Thread shift through print data
- `printService.ts`: add `delivery_round_id?: string | null` and `delivery_shift?: StickerShiftKey | null` to `PrintOrderData` **and** `PrintableOrder`.
- `buildPrintOrderData()` maps `delivery_shift` (value resolved by caller; pure, no network).

### T4 — `stickerPng.ts`: draw shift row + NOTICE 2 rows
- After the service row (`y += ROW`), draw shift row: `○ รอบเช้า   ○ กลางวัน   ○ รอบเย็น` with `●` on `f.shift` (size 26 centered, same as svc/mode).
- NOTICE: split `f.notice` into 2 lines (reuse a pack helper, ~per-line chars) and draw 2 rows; overflow already truncated by pack. Keep `y += ROW` per row.
- ORDER LIST loop stays `ORDER_LIST_ROWS = 4`.
- QR block auto-shrinks (existing contentBottom logic) → verify ~94px.

### T5 — `printService.ts` `buildBmbStickerHtml`: HTML shift row + NOTICE 2 rows
- After `.opts.svc` div, add `<div class="opts shift">` with 3 spans + `markShift()`.
- NOTICE: render 2 `.f.col` rows (first `NOTICE:`, second `:` cont), each `nowrap; overflow:hidden` (existing `.f > span` rule) so overflow is cut.
- Add `.opts.shift` to the R59 sizing group (match `.opts.mode`/`.opts.svc`).

### T6 — `stickerQueue.ts`: serial print queue (hang fix)
- Add module-level `let chain: Promise<void> = Promise.resolve()`.
- `printStickerRoll()` becomes: `chain = chain.then(() => doPrint(roll, opts)).catch(() => {})`; return the chained promise so callers still `await`/`.then`. Each BLE job runs strictly one-at-a-time; a failed job never blocks the next.
- Keep `stickerRollForOrder` unchanged (1 sticker/order consolidated).

### T7 — Record sticker job + resolve shift in trigger paths
- `AdminOrders.autoPrintStickerRoll` & `AdminPos` sticker block:
  - After `getOrder`, resolve round: `getRoundsByIds([full.delivery_round_id])` → `round_key` → set `delivery_shift` on the payload before `buildPrintOrderData`/`stickerRollForOrder`.
  - `enqueue_print_job(order, 'sticker')` (idempotent) → mark `sent` before print, `printed` on resolve, `failed` on reject (honesty principle).
  - Keep fire-and-forget UX but serialized by T6.

### T8 — `AdminOrders` summary: sticker status badge
- In `loadOrders`, batch-fetch sticker jobs for the page's order numbers (pattern like `getPaymentIntentsFor`): `supabase.from('print_jobs').select('order_number,status').eq('job_type','sticker').in('order_number', numbers)` → `stickerStatusByOrder` map.
- Render a badge per order row (near existing badges, `admin-order-badges`): `🖨 พิมพ์แล้ว` (printed) / `⏳ ส่งแล้ว` (sent) / `❌ ล้มเหลว` (failed) / `— ยังไม่พิมพ์` (none).

### T9 — Update/add tests
- Update assertions for new shift row + NOTICE 2 rows in `bmbSticker.test.ts`, `stickerPng.test.ts`, `stickerForm.test.ts`, `r73StickerLayoutNotice.test.ts`, `printTemplates.test.ts`.
- Add: `detectStickerShift` mapping; PNG shift `●` position; NOTICE 2-row split; `stickerQueue` serial order (concurrent calls run sequentially); migration 236 contract (job_type 'sticker' accepted, id deterministic).

### T10 — Gates + doc sync (mandatory per AI_ENTRYPOINT §18)
- `npm run typecheck:functions` / `tsc`, `npm run lint`, `npm run test`, `npm run build` — all green.
- Update `docs/BMB_MASTER_STATUS.md`, `docs/BMB_WORK_QUEUE.md`, `docs/BMB_CHANGELOG.md` (new R-entry). No PRODUCT_SPEC change (no requirement change beyond Owner-approved scope).

## Risks / edge cases
- QR ~94px (scannable, > 55 min). HTML `.sheet overflow:hidden` may cut NOTICE 2nd line if extremely long — acceptable per "ยาวเกินตัดออก".
- POS orders (pickup/SAME_DAY) often have no `delivery_round_id` → shift null → no tick (intended).
- Migration must preserve existing RLS policies + grants (copy from 128/129/158).
- Serial queue must not swallow errors silently — each job surfaces its own toast; chain continues.

## Validation
- Unit: form/png/html/queue/migration tests green.
- Live (Owner): accept an order with a round → sticker shows correct shift ● + NOTICE up to 2 rows; accept several orders quickly → stickers print one-by-one, no hang; `/admin/orders` shows `พิมพ์แล้ว` badge on printed orders.