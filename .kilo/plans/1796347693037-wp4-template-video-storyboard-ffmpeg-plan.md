# WP4 Template-Based Video Promo Plan (Storyboard + ffmpeg Composition)

## Goal
Replace expensive/unreliable per-clip OpenRouter video generation with a **template-copy** approach: admin uploads a reference video (template), system extracts a storyboard, admin fills ingredients (menu images, brand text, promo, hours, contact, logo, background music), and ffmpeg composes a 9:16 promo video that matches the template 100%. No per-clip OpenRouter cost.

## Context (current code)
- WP4 UI: `src/components/admin/MarketingGrowthPanel.tsx` (mode `model` | `overlay`, menu picker, video upload, brand text, overlay preview).
- API: `src/lib/bmbAdminApi_marketingGrowth.ts` `createVideoJob` (mode/ref/overlay/background optional).
- EF: `supabase/functions/video-gen/index.ts` (OpenRouter async video — keep as optional fallback).
- Migration 252: `marketing_video_jobs` has `mode`, `reference_image_urls`, `background_video_url`, `overlay`.
- Uploads: `uploadMediaAsset(file, kind, alt)` → `media_assets` + storage `MEDIA_BUCKET` (supports image/video/audio).
- Storage buckets: `bmb-images` (public), `MEDIA_BUCKET` (media library).

## Decisions (locked)
1. **Template = source of truth.** Each uploaded template video gets its own storyboard JSON. Same template + same ingredients = identical output (deterministic).
2. **ffmpeg server-side** (not edge function). Needs a container/VPS with ffmpeg + Thai fonts installed.
3. **Audio modes:** `replace` | `mix` | `keep` per template. Admin can upload replacement mp3; volume/fade/start offset configurable.
4. **Background can be video** (not just image). ffmpeg scales/crops to 9:16, loops if short, overlays menu images/text with timed `enable`.
5. **Thai fonts mandatory** on ffmpeg host (Sarabun/Prompt/Kanit). Fallback: render text as transparent PNG overlay if font missing.
6. **Empty image slots** → show default (logo/placeholder) + warn in preview.
7. **Keep `model` mode** as optional fallback (warns about cost).
8. **Queue + status page** required (composition takes 30s–minutes).

## Data model (new tables, additive migration 253)
```
video_templates (
  id TEXT PK, tenant_id TEXT, name TEXT, source_video_url TEXT,
  duration NUMERIC, aspect TEXT DEFAULT '9:16',
  storyboard JSONB, status TEXT DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_at, updated_at
)
video_storyboard_scenes (
  id TEXT PK, template_id TEXT REFERENCES video_templates(id) ON DELETE CASCADE,
  scene_index INT, start_time NUMERIC, end_time NUMERIC,
  text_zone JSONB, image_slot_type TEXT, audio_config JSONB
)
video_compose_jobs (
  id TEXT PK, tenant_id TEXT, template_id TEXT REFERENCES video_templates(id),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','running','completed','failed')),
  input_assets JSONB, output_url TEXT, error TEXT, created_at, updated_at
)
```
RLS: tenant-scoped `is_tenant_admin_of` (same pattern as migration 250/252).

## ffmpeg composition contract
- Input: template video (or image bg) + menu images + brand text + optional replacement audio + logo.
- Steps: scale/crop bg to 1080x1920 → overlay images per scene `enable='between(t,start,end)'` → drawtext (Thai font path) or PNG overlay → audio map (replace/mix/keep) → libx264 + aac → mp4.
- Output: upload to `bmb-images/videos/{jobId}.mp4` → `output_url`.

## UI flow (admin)
1. Pick template (list `video_templates` where status=published).
2. Read-only storyboard view (scenes, timings, slots).
3. Fill ingredients: brand name, headline, hours, contact, pick menu image per image-slot (from `products`), upload replacement audio (optional), upload logo (optional).
4. Preview 9:16 (client-side DOM/canvas approximation; final render is ffmpeg).
5. Submit → `video_compose_jobs` pending → worker runs ffmpeg → output_url.
6. Status/progress page.

## Server / worker
- New EF or external worker `video-compose-worker` that: claims pending job → runs ffmpeg → uploads → marks completed/failed.
- Env: `FFMPEG_PATH`, `THAI_FONT_PATH`, storage keys.
- If no server available yet: mark as BLOCKED pending infra; MVP can fall back to client-side Canvas/MediaRecorder preview-only.

## Implementation phases (ordered tasks)
1. Migration 253 (tables + RLS) + ledger apply.
2. Template upload + storyboard extraction API (ffprobe-based scene split; manual override allowed).
3. Compose job API + worker skeleton (ffmpeg command builder).
4. Admin UI: template picker, storyboard view, ingredient form, preview, submit.
5. Audio replacement + video-background support in ffmpeg builder.
6. Thai font install + drawtext/PNG-overlay fallback.
7. Status/progress page + error handling.
8. Tests: migration contract, ffmpeg command builder unit tests, API integration, UI smoke.
9. Gates: tsc 0 · lint OK · vitest full · build. Deploy EF/worker + frontend (CF Pages). Owner live test both modes.

## Risks / open questions
- **Infra:** no ffmpeg host yet → BLOCKED until provided (VPS/container). MVP fallback = client preview only.
- **Thai font on host** required or text renders as boxes.
- **Long render times** → need queue + progress UI.
- **Template quality** (blurry / non-9:16) → crop may cut content.
- **Audio sync** across scenes needs careful `atrim`/`afade` timing.
- Open question: auto scene detection vs manual storyboard authoring — recommend **manual authoring with ffprobe assist** for MVP.

## Validation plan
- Upload template → storyboard JSON correct (scenes/timings/slots).
- Fill ingredients → preview 9:16 Thai text crisp, slots correct.
- Submit → output_url plays, matches template layout, audio replaced/mixed as configured.
- Empty slot → default shown + warning.
- No OpenRouter call in template mode (verify no `video-gen` invoke).
- Gates green + deployed + Owner live test.