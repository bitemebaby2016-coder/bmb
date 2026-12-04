# BMB Recovery Verification Matrix — 2026-12-04

> Baseline: `6fddddeb1678b473b0c1af44087a42988ec17b1a`
> Scope: Phase 0 read-only reproduction. No production migration, no deploy, no data write.
> Evidence rule: source/schema/test evidence only. Document claims are not acceptance evidence.

## 1. Baseline

| Item | Value | Evidence |
|---|---|---|
| HEAD | `6fddddeb1678b473b0c1af44087a42988ec17b1a` | `git rev-parse HEAD` |
| Branch | `main` | `git branch --show-current` |
| Working tree | dirty: `README.md`, untracked `.kilo/plans/*` | `git status --short` |
| Latest numbered migration file | `250_marketing_growth_wp3_wp5.sql` | migration directory |
| Production ledger | claimed applied through 250 in status docs; not independently verified in Phase 0 | `BMB_MASTER_STATUS.md`, `BMB_WORK_QUEUE.md` |
| Bootstrap docs read | `BMB_MASTER_STATUS.md`, `BMB_WORK_QUEUE.md`, `BMB_CHANGELOG.md`, `BMB_AI_WORKING_STATE.md`, `BMB_MASTER_PRODUCT_SPEC.md`, `BMB_MIGRATION_RULES.md` | file reads |

## 2. P0 Reproduction

| ID | Finding | Source / schema evidence | Runtime path | Actual result | Root cause | Phase 1 fix |
|---|---|---|---|---|---|---|
| P0-1 | AI Manager worker reads non-existent columns | `marketing-manager-worker/index.ts:62-63`; `137_marketing_posts_rules.sql:14-33`; `022_phases_5_7.sql:87-98`; `126_admin_content_and_queue.sql:18-19` | `cron-tick` → `automation-worker` → `marketing-manager-worker` | Worker read fails with `db_read_failed`; no AI plan is produced | Worker uses `approval`, `scheduled_at`, `type`, `changes_requested`; schema has `approval_id`, `scheduled_for`, `content_type`, `pending/approved/rejected` | Align worker reads to real columns |
| P0-2 | RPC 249 inserts non-existent columns | `249_marketing_manager_draft_rpc.sql:66-72`; `e2e/contracts_249_marketing_manager.sql:20-27`; schema as above | Worker → `marketing_create_system_draft` | RPC fails at first `INSERT INTO content_approvals` | RPC/contract assume `type`, `source`, `external_ref_id`, `payload`, `image_url`, `approval` | Add migration 251 with a corrected additive RPC; update worker to call it |
| P0-3 | Meta Ads UI calls a service-role-only RPC | `250_marketing_growth_wp3_wp5.sql:161-162`; `bmbAdminApi_marketingGrowth.ts:163`; `MarketingGrowthPanel.tsx:86` | Browser → `supabase.rpc('marketing_create_ad_draft')` | Browser receives permission denied / RPC privilege error | UI bypasses `meta-ads-worker`; RPC is granted only to `service_role` | UI calls `meta-ads-worker`; worker keeps service-role RPC |
| P0-4 | Tenant isolation is not enforced on worker paths | `marketing-manager-worker/index.ts:57-63`; `marketing-measurement-worker/index.ts:29,56-64`; `video-gen/index.ts:45-51`; `bmbAdminApi_marketingFoundation.ts:99-110` | Worker/service-role paths bypass RLS | Cross-tenant read/processing is possible | No trusted tenant context; collector trusts body; video job lookup by id only | Phase 2 security recovery; not silently accepted in Phase 1 |

## 3. WP Gap Reproduction

| WP | Status after Phase 0 | Evidence |
|---|---|---|
| WP1 | Partial | `MarketingFoundationPanel.tsx` has pillars/campaigns only; no weekly planning, campaign-pillar UI, dynamic templates/dropdowns, AI media search |
| WP2 | Not runnable + security blocker | P0-1/P0-2/P0-4; fact check lacks price/promo validity/delivery/CTA/image-product relation |
| WP3 | Partial | `marketingTracking.ts` emits only `landing_view`; `250` schema has no order linkage/revenue/refund/consent/idempotency |
| WP4 | Prototype | `video-gen/index.ts` only accepts prompt, calls model chain, stores URL; no template/scene/subtitle/voiceover/CTA/media-library/cost/rights |
| WP5 | Draft-only | `meta-ads-worker/index.ts:1-2,27-34` never calls Meta; P0-3 blocks UI path |

## 4. Document Contradiction

| Source | Claim | Conflict |
|---|---|---|
| `BMB_WORK_QUEUE.md:36-40` | WP2–WP5 tasks DONE | `BMB_WORK_QUEUE.md:48-50` says WP3/WP4/WP5 NOT_STARTED |
| `BMB_MASTER_STATUS.md` | WP0–WP5 deployed/ready | WP0 report uses old HEAD `aec37117` and says production not verified |
| `BMB_WORK_QUEUE.md` header | WP1 IN PROGRESS | WP1 task rows say migration/UI DONE |

## 5. Test Evidence Before Fix

| Command | Result |
|---|---|
| `npx vitest run src/__tests__/marketingManager.test.ts src/__tests__/marketingGrowth.test.ts` | 2 files / 15 tests PASS |

Interpretation: existing tests are source-scan/unit tests and do not execute the worker/RPC against a real schema. They therefore do not disprove P0-1/P0-2/P0-3.

## 6. Phase 1 Plan

1. Add `251_marketing_manager_draft_schema_recovery.sql` with corrected additive RPC using real columns and pending approval/post statuses.
2. Update `marketing-manager-worker` to read real columns and call the corrected RPC.
3. Change Meta Ads client path to invoke `meta-ads-worker` instead of direct RPC.
4. Add behavior tests for the new client path and corrected worker/RPC source contract.
5. Run `tsc`, `lint`, targeted/full `vitest`, and `build`.
6. Update status docs only with the actual Phase 1 result; migration 251 remains not applied to production.

## 7. Phase 1 Result (2026-12-04)

| Item | Result | Evidence |
|---|---|---|
| P0-1 worker schema | FIXED in source | worker reads `approval_id/status/scheduled_for` and `content_type/title/created_at` |
| P0-2 RPC schema | FIXED additively | `251_marketing_manager_draft_schema_recovery.sql` creates `marketing_create_system_draft_v2` with real columns and pending statuses |
| P0-3 Meta Ads path | FIXED | `createAdDraft` invokes `meta-ads-worker`; behavior test covers success and business error |
| P0-4 tenant isolation | OPEN | Phase 2 required; no negative tenant tests accepted yet |
| Migration 251 | NOT APPLIED | production unchanged; apply requires Owner approval |
| `npx tsc --noEmit` | PASS | exit 0 |
| `npm run lint` | PASS | exit 0 |
| `npm test` | PASS | 294 files / 3,319 tests |
| `npm run build` | PASS | PWA v1.3.0 |
| Phase status | IMPLEMENTED · TESTED_LOCAL | not COMPLETE; WP1–WP5 remain partial/prototype/draft-only |