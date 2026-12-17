# AI Image Watermark & Sort Plan

## Overview
Plan to fix generated image display issues: hide file names, adjust mascot watermark spacing, sort AI album by most recent date, and show dimmed items with reason markers.

## Affected Components
- `src/components/admin/ImageStudioPanel.tsx` - AI album grid, sorting, display
- `src/lib/aiImageStudio.ts` - Mascot watermark positioning
- `src/lib/unifiedImageGeneration.ts` - Quality check and condition handling

## Decisions

### 1. Hide generated image file names in AI album grid
- **Location**: `ImageStudioPanel.tsx` lines 943-991
- **Change**: Remove `alt={a.name}` from `<img>` tag; replace filename display with generic placeholder
- **Rationale**: User requested "ไม่ต้องแสดงชื่อ ไฟล์ภาพที่เจนมา" - don't show gen image file names

### 2. Adjust mascot watermark to not cover image content
- **Location**: `aiImageStudio.ts` `applyBrandWatermark` function
- **Change**: Add minimum margin so mascot doesn't stick to image edges; adjust `py` calculation to leave space below for text; ensure mascot doesn't overlap critical image area
- **Rationale**: "มาสคอตเอามาทับภาพที่เจนมาเฉยๆ และทับอักษรเยอะ" - mascot covers image and too much text

### 3. Sort AI album by most recent generation date across all types
- **Location**: `ImageStudioPanel.tsx` `loadAiAlbum` function
- **Change**: Collect all images from all kinds, sort uniformly by `created_at` descending; when `aiAlbumTab === 'all'`, display sorted by generation date
- **Rationale**: "เรียงตามวันเจนล่าสุด ทุกๆประเภท" - sort by most recent generation date across all types

### 4. Dim items not meeting conditions with reason marking
- **Location**: `ImageStudioPanel.tsx` album grid + `unifiedImageGeneration.ts` quality check
- **Change**: 
  - Items failing quality check (`qa.ok === false`) show opacity-50 + banner with warning reason
  - Root cause fix: ensure `checkGenQuality` properly validates all item types
  - Display dimmed style with the quality warning text
- **Rationale**: "รายการที่ยังไม่เข้าเงื่อนไขแสดงแบบจางพร้อมเหตุผลกำกับ" - dimmed with reason; "แก้ต้นเหตุแล้วการ์ดจะขึ้นเอง" - fix root cause

### 5. Approvals pending display
- **Location**: Existing approval system (already handles `shouldShowApproval`)
- **Change**: Ensure pending approvals always show regardless of filter date (R203 already handles this)
- **Rationale**: "โปรที่รออนุมัติเพิ่มไว้ก่อนได้ จะแสดงเมื่ออนุมัติ" - already handled

## Validation
- AI album grid shows no filenames
- Mascot watermark has proper spacing, doesn't cover image content
- "All" tab sorts images by most recent generation date across all kinds
- Items not meeting quality conditions appear dimmed with reason banner
- Approved promotions show when approved (existing behavior)

## Open Questions
- Exact mascot positioning values (padding amount)
- Whether to show any replacement text where filenames were removed