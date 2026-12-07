# R141 — AI เจนข้อความโพสต์ (Studio) จากภาพ + ชื่อเมนู + รายละเอียด

## เป้าหมาย
ในแท็บ **"✍️ สร้างโพสต์ (ส่งเข้ากล่องอนุมัติ)"** ให้มีปุ่ม **"✨ เอไอเจนข้อความโพสต์"** ซึ่งอ่าน **รูปที่แนบ/เลือก + ชื่อเมนู + รายละเอียด** แล้วเจน **หัวข้อ + เนื้อหาโพสต์น่าซื้อ + CTA (ทักแชท/สั่งเว็บ QR) + แฮชแท็ก** มาเติมในฟอร์ม (แก้ต่อได้) ก่อนกดปุ่มเดิม "📨 สร้างโพสต์ (รอคนอนุมัติ)" → `createMarketingPost` → `content_approvals` (กล่องอนุมัติเดิม)

**ต้องใช้ร่วมกันได้ทั้ง 2 หน้าเดิม (ห้ามสร้างระบบใหม่):**
- `/admin/marketing` → `AdminMarketing` (แท็บ `studio` = "✍️&🎨 สร้างโพสต์")
- `/admin/marketing-promotions` → `AdminMarketingPromotions` → `ContentTab` (หัวข้อเดียวกัน "✍️ สร้างโพสต์ (ส่งเข้ากล่องอนุมัติ)")

## หลักฐานสถานะปัจจุบัน (ตรวจโค้ดแล้ว)
- เส้นทางสร้างโพสต์: `handleCreatePost` (AdminMarketing L235) / `handleSubmitPost` (ContentTab L563) → `createMarketingPost` (`src/lib/adminMarketing.ts`) → `content_approvals` (pending) + `marketing_posts` — **ห้ามแตะ**
- ฟอร์มมี 2 ตัวซ้ำ: `src/components/admin/PostForm.tsx` (shared, ContentTab ใช้) และ inline `PostForm` ใน `AdminMarketing.tsx` L1229 — ต้องเพิ่มปุ่มให้ทั้ง 2 ตัว
- state ที่มี: `title/bodyText/images` (AdminMarketing) · `postTitle/postBody/postImages` + `genSubject/genNote/genExtra` + `catalog` (ContentTab) · AdminMarketing มี `catalog`/`menuCategories`
- `ai-proxy` (`verify_jwt=false`) รองรับ `imageBase64` เฉพาะ `task=ocr_extract` (vision helper `ocrExtract` L262) — ต้องยกเป็น helper ร่วม
- `aiPolicy.ts` มี `MODEL_OCR_PRIMARY='z-ai/glm-5.3-flash'` (vision) อยู่แล้ว — ใช้เป็น primary ของ task ใหม่ได้

## การออกแบบ (ผสานเดิม)
1. **`_shared/aiPolicy.ts`** — เพิ่ม task `marketing_post_draft` (status `ACTIVE`, primary `z-ai/glm-5.3-flash`, fallback `qwen/qwen3.7-flash`, maxTokens ~1200, timeout 30s) ใน `TASK_POLICY` + `WORKER_ACTIVE_TASKS` ไม่ต้อง (client เรียกเอง) · ต้อง **ไม่** อยู่ใน `PROXY_BLOCKED_TASKS`
2. **`ai-proxy/index.ts`** — ยก `ocrExtract` เป็น `visionExtract(req, apiKey, policy, task, callerKey, {imageBase64, mimeType, systemPrompt, userText, json})` (โค้ดเดิมของ ocr ห้ามเปลี่ยนพฤติกรรม) · เพิ่ม `MARKETING_POST_PROMPT` + สาขา `if (resolved.task === 'marketing_post_draft') return visionExtract(...)` ก่อน path text-only · เพิ่ม `context?: string` ใน payload type (userText = context)
3. **`src/lib/marketingPostText.ts` (ใหม่, shared)** — `generateMarketingPostText({images, subject, note, menuContext})`:
   - เลือกรูปแรก (ถ้ามี `/ai-generated/` ให้รูปนั้นก่อน) → ดึงเป็น base64 (บีดด้วย `compressToWebLimits` ถ้าใหญ่)
   - `supabase.functions.invoke('ai-proxy', { body:{ task:'marketing_post_draft', imageBase64, mimeType, context } })`
   - parse `data.choices[0].message.content` เป็น `{title, body, tags[]}` → คืน `{ok, title, body, tags}` หรือ `{ok:false, reason}` (fail-closed)
4. **`PostForm` (shared + inline)** — เพิ่ม props `onAiGenerate?: ()=>void`, `aiBusy?: boolean` และ render ปุ่ม `✨ เอไอเจนข้อความโพสต์` (data-testid `mk-ai-post-text`) เมื่อมี `onAiGenerate`
5. **Wire ทั้งสองหน้า:**
   - AdminMarketing: state `aiPostBusy` + `handleAiPostText()` (subject = `genSubject||title`, note = `[genNote,genExtra]`, images = `images`, menuContext จาก `catalog`) → `setTitle`/`setBodyText` · ส่ง `onAiGenerate`/`aiBusy` ให้ inline PostForm
   - ContentTab: เช่นเดียวกัน (subject=`genSubject||postTitle`, note=`[genNote,genExtra]`, images=`postImages`, menuContext จาก `catalog`) → `setPostTitle`/`setPostBody` · ส่งให้ shared PostForm
6. **menuContext (client สร้าง)** — จาก `catalog` (ชื่อ/ราคา/`is_available`) เช่น `ชื่อ — ราคาบาท (ขายได้/หมด)` + subject + note — ส่งไป grounding; ห้ามให้ AI แต่งราคา
7. **ห้ามแตะ:** `createMarketingPost`, `content_approvals`, approval/review/schedule, EF อื่น (ยกเว้น `ai-proxy`+`aiPolicy`)

## Prompt/Output contract (marketing_post_draft)
- System: persona Bite + กติกาโพสต์ขายอาหาร + อ่านภาพจริง + ห้ามแต่งราคา/สต็อก + ห้ามเขียน URL เอง (ระบบแนบลิงก์/QR) + CTA "ทักแชท/สั่งเว็บ biteme-baby.com/shop" + ใส่แฮชแท็ก
- User: `context` (subject/note/menu) + รูป
- Output JSON: `{"title":string,"body":string,"tags":string[]}` (json_object, temp ~0.7, reasoning off)

## ลำดับงาน (ordered)
1. `aiPolicy.ts`: เพิ่ม `marketing_post_draft`
2. `ai-proxy/index.ts`: ยก `visionExtract` + `MARKETING_POST_PROMPT` + สาขา task + `context` ใน payload
3. `src/lib/marketingPostText.ts`: helper ใหม่
4. `PostForm.tsx` (shared): props + ปุ่ม
5. `AdminMarketing.tsx`: inline PostForm props + `handleAiPostText` + wire
6. `ContentTab.tsx`: `handleAiPostText` + wire shared PostForm
7. เทสใหม่ `src/__tests__/r141AiPostText.test.ts` (aiPolicy task + ai-proxy รองรับ image + PostForm/หน้ามีปุ่ม + helper CTA/tags/grounding)
8. Gates 4/4: `tsc --noEmit` · `npm run lint` · `npm test` · `npm run build`
9. Deploy `ai-proxy` (`supabase functions deploy ai-proxy --project-ref ivkdfognyiwjcmrhcnwz`) — image-gen ไม่ต้อง
10. Commit + push + sync docs (CHANGELOG/MASTER_STATUS/WORK_QUEUE/AI_WORKING_STATE)

## Edge cases
- ไม่มีรูป → เจนจาก subject+note (ปุ่มทำงานได้, รูปไม่บังคับ)
- รูปใหญ่ → บีด base64 ฝั่ง client ก่อน
- ai-proxy timeout/fail → toast + คงค่าเดิม (แก้เองได้)
- หลายรูป → ใช้รูปแรก (หรือ `/ai-generated/` ก่อน)
- contentType อื่น (promotion/banner/announcement) → helper ใช้ context เดิม ได้ (โฟกัส post)

## Validation
- อัตโนมัติ: gates 4/4 + เทสใหม่
- Manual (Owner, ไลฟ์): `/admin/marketing` (Studio) และ `/admin/marketing-promotions` (Content) → แนบรูปเมนู/กรอกชื่อเมนู+รายละเอียด → กด "✨ เอไอเจนข้อความโพสต์" → ได้หัวข้อ+เนื้อหา+CTA+tags → แก้ได้ → "สร้างโพสต์ (รอคนอนุมัติ)" → เข้าคิวอนุมัติเหมือนเดิม

## ขอบเขตที่ไม่อยู่ในแผน
- ไม่สร้าง EF/ระบบใหม่ · ไม่บังคับอนุมัติ/เผยแพร่ · ไม่�.exports ราคา/สต็อกจาก AI · ไม่ทำ vision ฝั่ง image-gen