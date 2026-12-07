# R145 — Test, Verify (Ledger), Commit & Push

## Context
- R145 (Auto Reference Ingredients) code is complete from the prior turn but **uncommitted** on branch `main` (remote `origin` = GitHub `bitemebaby2016-coder/bmb`).
- Working tree: **8 modified** + **2 new (untracked)** files; **nothing staged yet**. Untracked `.kilo/plans/*.md` are planning artifacts (exclude from commit).
- Env guards: `git add` / `git commit` allowed; **`git push` NOT allowlisted → requires Owner approval**. Project rule: remote mutations need explicit Owner authorization. R145 is **client-only** → no EF deploy, no migration, no prod DB write.
- Goal: run all tests until genuinely green, reconcile the "ledger", then commit + push (with approval). Admin live-test on production is **out of scope** (post-push).

## Decisions
- "เท่ากับเลดจ์" = **both**: (a) reconcile documented vitest count (CHANGELOG/MASTER_STATUS say **273 files**) with actual; (b) read-only verify migration ledger **235/235**, no gap/dup (or mark Owner-verify if DB access unavailable).
- Stage **only** R145 source/test/doc files; **exclude** `.kilo/plans/**`.
- Commit message in repo style; push to `origin/main` only after gates 4/4 + Owner approval.
- Do **not** run `supabase functions deploy` / any migration (client-only).

## Files to stage (git add)
Modified:
- `docs/BMB_AI_WORKING_STATE.md`, `docs/BMB_CHANGELOG.md`, `docs/BMB_MASTER_STATUS.md`, `docs/BMB_WORK_QUEUE.md`
- `src/__tests__/r144ReferenceIngredients.test.ts`
- `src/components/admin/ContentTab.tsx`
- `src/lib/imageIngredients.ts`
- `src/pages/admin/AdminMarketing.tsx`
New (untracked → add):
- `src/__tests__/r145AutoReferenceIngredients.test.ts`
- `src/hooks/useReferenceIngredients.ts`
Exclude: `.kilo/plans/*.md`

## Ordered Tasks
1. **Stage** the 10 files above (explicit paths, not `git add -A`). Confirm `git status` shows exactly these staged and `.kilo/plans` still untracked.
2. **Gates 4/4** (all must pass; capture exact counts):
   - `npx tsc --noEmit` → 0 errors
   - `npm run lint` → OK (eslint + brandNameGuard + languageSanity)
   - `npm run test` → all files pass; record file/test totals
   - `npm run build` → success
3. **Ledger reconcile**:
   - a. Compare actual vitest **file count** to documented **273**. If drift → update the numbers in `docs/BMB_CHANGELOG.md` (R145) + `docs/BMB_MASTER_STATUS.md` (R145) to actual, re-stage docs. (Docs are part of the commit.)
   - b. Read-only migration ledger: `supabase migration list --linked` → expect **235/235**, no gap/dup. If DB not linked / no access → record `Owner-verify ledger 235/235` and **do not block** commit (client-only, no new migration).
4. **Commit** (only after 1–3 green). Suggested message:
   `R145: auto reference ingredients (สกัดวัตถุดิบ/ลักษณะอัตโนมัติ) + แยกแพกเกจ (client-only)`
5. **Push approval checkpoint**: present gates summary + `git diff --cached --stat` + commit hash; obtain Owner approval; then `git push origin main` (guarded — if denied, stop and report; never force-push).
6. **Handoff**: report commit hash + push result (HEAD == origin/main). Admin live-test is separate/out of scope.

## Validation
- Gates 4/4 green; vitest file count == documented (273) or docs reconciled.
- Migration ledger 235/235 no drift, or `Owner-verify` noted.
- `git status`: only `.kilo/plans/*` untracked remain; `git log` shows the new R145 commit; push confirmed (`git rev-parse HEAD` == `git rev-parse origin/main`).

## Risks / Edge cases
- **Push blocked by guard** → stop, report, await Owner approval; do not bypass.
- **CRLF warnings** (LF→CRLF) are benign; do not reformat unrelated files.
- Do **not** stage `.env*` or `.kilo/plans/**`.
- If test-count drift → reconcile **docs only** (not code) to match reality.
- No EF deploy / migration / prod write for R145 — do not run them.

## Out of Scope
- Admin/owner live testing on production.
- Any `supabase functions deploy`, migration apply, or DB write.

## Open Questions
- None blocking (ledger interpretation resolved: both). Default: exclude `.kilo/plans/**` from the commit.