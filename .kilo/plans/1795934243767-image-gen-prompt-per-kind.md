# R143 — Image-Gen Prompt Refactor: per-kind prompts, no pastel, reference=ingredients, conflict-free details

## Goal
Make `image-gen` produce correct, consistent images per image type by:
1. Removing `โทนพาสเทล` (pastel) from the studio preset — it conflicts with realistic studio (`#FFFFFF`, 45°, macro).
2. Splitting the prompt into 4 kind-specific builders (`menu` / `promo` / `festival` / `studio`), each pulling only the relevant real fields.
3. Using the reference image as an **ingredient/subject source** (keep food, change packaging) instead of a style-only reference, with an explicit `reference_mode`.
4. Guaranteeing admin-entered details (`package`, `size`, `note`, `extra`) never conflict (package replaces container; conflicting container words are neutralized).
5. Keeping the same camera/light for every studio image.
6. Adding a curry/hot-dish category so `แกงคั่วชะอมไข่เป็ด` maps to the right container/texture.

## Bootstrap compliance (mandatory)
- Bootstrap read: `AI_ENTRYPOINT.md`, `UNIVERSAL_MASTER_AI_RULES.md`, `docs/BMB_AI_WORKING_STATE.md`, `docs/BMB_MASTER_STATUS.md`, `docs/BMB_WORK_QUEUE.md`.
- Task ID: **R143** (next after R142). Type: FEATURE/FIX (image prompt correctness).
- No DB migration. No schema change. No new architecture.
- Docs to sync at closure (§0): `docs/BMB_MASTER_STATUS.md`, `docs/BMB_WORK_QUEUE.md`, `docs/BMB_CHANGELOG.md` (R143), `docs/BMB_AI_WORKING_STATE.md` (top handoff).
- Gates 4/4 required: `tsc` 0 · `npm run lint` · `npm run test` (vitest) · `npm run build`.

## Decisions (recommended defaults — confirm if different)
- **D1 Prompt language:** bilingual — Thai label + English visual directive. Keeps UI/tests readable and improves model adherence. (Alternative English-only would require rewriting contract assertions; not chosen.)
- **D2 Reference role:** add `reference_mode: 'auto' | 'ingredients' | 'style'`. `auto` = `ingredients` when `package` is set, else `style`. UI select exposes it.
- **D3 Show prompt:** EF already returns `prompt`; surface it in `genStatus` (collapsible) for debugging. Low risk.
- **D4 Content QA:** add a non-blocking "ตรงกับเมนู" confirm in the status box; do **not** auto-attach/auto-use (R55 needs Owner approval).
- **D5 Out of scope:** BEN2 secret (`BEN2_ENDPOINT`/`BEN2_API_KEY`) = Owner config; catalog price grounding stays in R141 post-text; model order unchanged (`qwen` first).

## Current behavior (evidence)
- `supabase/functions/image-gen/index.ts`: `KIND_PRESETS` (L63–70), `STUDIO_SYSTEM_RULES` (L82–87), `LOGO_RULE` (L89–90), payload bits (L180–191), model loop (L248–299).
- `src/lib/aiImageStudio.ts`: `TEXTURE_BY_CATEGORY` (L232–238), `buildStudioPayload` (L242–250).
- `src/pages/admin/AdminMarketing.tsx` (L504–586) and `src/components/admin/ContentTab.tsx` (L282–340): build payload and invoke EF.
- Contract tests that constrain strings: `r130StudioPipeline.test.ts`, `r61Contracts.test.ts` (model order), `r47AiStudio.test.ts`, `r34Contracts.test.ts`, `r39Contracts.test.ts`, `marketingClient.test.ts`.

## Implementation tasks (ordered, atomic)

### T1 — EF: per-kind prompt builder (`supabase/functions/image-gen/index.ts`)
- Replace the single `KIND_PRESETS` usage with `buildUserPrompt(kind, ctx)` where `ctx = { subject, note, extra, menuName, category, containerType, textureKeywords, packageName, size, referenceMode }`.
- **studio**: remove `โทนพาสเทล` / `pastel` entirely. Fixed tokens: `45° angle`, `45° soft studio light`, `100mm macro look, tack-sharp focus`, `pure white #FFFFFF background`. Add `single serving / one package / no duplicate / no extra props / no logo / not a dessert shop`.
- **menu**: `45°`, soft natural light, clean background, dish prominent, `4:3 full frame`, reference = cutout/layout base.
- **promo**: vibrant poster; if `note` has discount (`%`, `ลด`, `ส่วนลด`, `โค้ด`, `coupon`, `discount`) render it exactly; otherwise **no** price/discount text.
- **festival**: warm/joyful, clear festival elements, text matches subject/note.
- Keep `STYLE_MODIFIERS` append and `srefStyle`.
- Keep `STUDIO_SYSTEM_RULES` + `LOGO_RULE` for studio; keep required substrings for tests (`100mm macro look, tack-sharp focus`, `#FFFFFF`, `Geometry Lock`, `ห้ามตีความว่า Bite Me Baby เป็นร้านขนมหวาน`, `ห้ามเจน/วาด/ติดโลโก้`, `role: 'system'`).

### T2 — EF: conflict-free payload + reference mode
- When `isStudio && packageName`: emit only `แพกเกจ/ภาชนะ: {packageName}` and **omit** `container_type` (keep existing `isStudio && packageName` branch).
- Add `reference_mode` to `StudioPayload`; compute `effectiveMode = reference_mode === 'auto' ? (packageName ? 'ingredients' : 'style') : reference_mode`.
- `ingredients` directive: `ใช้รูปต้นแบบเป็นแหล่งวัตถุดิบ/หัวข้ออาหารเท่านั้น — คงวัตถุดิบอาหาร เปลี่ยนแพกเกจเป็น {packageName} · ห้ามคงภาชนะ/พื้นหลังจากรูปต้นแบบ`.
- `style` directive: keep current `ไม่ต้องคงสินค้าเดิม` wording (so r130 assertion still passes).
- Neutralize conflicts: if `packageName` present, prefix note/extra with `ภาชนะตามที่ระบุเท่านั้น` and drop container nouns (`จาน/ชาม/ตะกร้า/แก้ว`) from the auto `container_type` (already omitted).
- Return `prompt` (already returned) — no change needed.

### T3 — Client payload (`src/lib/aiImageStudio.ts`)
- Extend `StudioPayload` with `reference_mode?: 'auto' | 'ingredients' | 'style'`.
- `buildStudioPayload(subject, note, packageName, size, referenceMode = 'auto')`.
- Add curry/hot-dish entry to `TEXTURE_BY_CATEGORY` (before generic): regex `/แกง|คั่ว|เผ็ด|ชะอม|ไข่เป็ด|น้ำกะทิ|ต้ม|ผัดกะเพรา/i` → category `แกง/จานร้อน`, container `ชามแกง/ชามเซรามิก`, textures `thick creamy curry, fluffy omelet, cha-om leaves, steam rising`.
- Keep existing categories and `package`/`size` behavior (r130 assertions).

### T4 — UI wiring (`AdminMarketing.tsx` + `ContentTab.tsx`)
- Add `reference_mode` state (select: อัตโนมัติ / วัตถุดิบจากรูปต้นแบบ / สไตล์+มุมกล้อง) shown for `studio` (and `menu` where reference is used).
- Send `reference_mode` in the `image-gen` invoke body for both pages.
- Store `data.prompt` into `genStatus` and render a collapsible `<details>` "ดูพรอมป์ที่ส่งไป".
- Add non-blocking confirm checkbox "ตรงกับเมนู" in the `ok` status box (does not auto-attach).
- Keep existing testids (`mk-studio-extra-prompt`, `mk-studio-package-size`, `mk-studio-package-input`, `mk-studio-size-input`, `mk-gen-status`).

### T5 — Tests
- Update `src/__tests__/r130StudioPipeline.test.ts`:
  - Add: studio preset/prompt no longer contains `โทนพาสเทล` or `pastel`.
  - Add: `reference_mode` + `ingredients` directive present; `style` keeps `ไม่ต้องคงสินค้าเดิม`.
  - Add: curry payload case (`แกงคั่วชะอมไข่เป็ด` → category `แกง/จานร้อน`, texture matches `curry|omelet`).
  - Keep all existing package/size/system-rule assertions.
- Add `src/__tests__/r143ImagePromptKinds.test.ts`: per-kind token assertions (studio `#FFFFFF`/`45`/`macro`; menu `4:3`; promo discount guard; festival warm), pastel absent, package-replaces-container, reference_mode auto logic.
- Do not weaken `r61Contracts` (model order), `r47AiStudio`, `r34Contracts`, `r39Contracts`, `marketingClient`.

### T6 — Deploy + verify
- `supabase functions deploy image-gen` (project `ivkdfognyiwjcmrhcnwz`, Management API) → exit=0. No secret changes.
- Run gates: `tsc` (`npm run typecheck:functions` + app tsc), `npm run lint`, `npm run test`, `npm run build`.
- Optional smoke (reuse `e2e/_r129ImageGenStudioSmoke.cjs` pattern) with `kind=studio`, `package` set, `reference_mode=ingredients` → assert 200 + `bg_removed`/`fallback` fields; cleanup upload.

### T7 — Docs sync (§0)
- `docs/BMB_CHANGELOG.md`: add R143 card (goal, files, gates, deploy, LIVE_TEST_PENDING).
- `docs/BMB_MASTER_STATUS.md`: add R143 block + update LIVE STATE line.
- `docs/BMB_WORK_QUEUE.md`: add R143 row.
- `docs/BMB_AI_WORKING_STATE.md`: add top handoff R143.

## Validation plan
- Unit: new/updated vitest specs green; full `npm run test` 0 fail.
- Static: `tsc` 0, lint clean, build 0.
- EF: deploy exit=0; smoke returns 200 with expected fields.
- Live (Owner): `/admin/marketing` Studio + `/admin/marketing-promotions` → `แกงคั่วชะอมไข่เป็ด` + package `กล่องพลาสติกPP สีเหลี่ยม ฝาปิดสีดำ` + size `750 ml` + reference menu photo → image shows curry/omelet ingredients in the specified black-lid PP box, white studio background, 45°/macro, one product/one package; prompt visible in status.

## Risks / rollback
- Contract tests encode old Thai strings → update deliberately (spec change), never delete assertions.
- Model may still ignore fine details → bilingual + explicit conflict-free block mitigates; verify by live test.
- Reference=ingredients could reintroduce "two products" → keep single-serving rule and "change packaging only".
- Rollback: revert `image-gen` to previous deploy (R142) and revert T1–T5 commits; no DB/migration to roll back.

## Out of scope
- BEN2 secret configuration (Owner).
- Auto-attach/auto-use of generated images (R55 — Owner approval).
- Model order / new providers.
- Catalog price grounding for images (remains R141 post-text).