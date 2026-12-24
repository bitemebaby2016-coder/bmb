// ============================================
// R227 — ใช้รูปเมนูแนบเจนไม่ได้: เพิ่ม Images-edit path + แปลง PNG โปร่งใส + โชว์ attempts
//   ต้นเหตุ (ภาพไลฟ์ 2026-12-24): โมเดลสำเร็จเป็น images-api text-only = รอบแนบรูปพังทุกตัวแล้วตกเงียบ
//   เดิม with-ref บังคับ chat อย่างเดียว + ส่ง URL PNG โปร่งใสตรง ๆ (โมเดลภาพรับ alpha/ใหญ่ไม่ไหว)
// ============================================
import { describe, expect, it } from 'vitest'
import efSrc from '../../supabase/functions/image-gen/index.ts?raw'
import unifiedSrc from '@/lib/unifiedImageGeneration.ts?raw'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'

describe('R227 — EF: เตรียมรูปก่อนส่ง (JPEG พื้นขาว)', () => {
  it('มี convertRefToJpegWhite + โหลดรูปจริงก่อนวนโมเดล + จำกัดขนาด', () => {
    expect(efSrc).toContain('convertRefToJpegWhite')
    expect(efSrc).toContain('REF_MAX_SIDE = 1024')
    expect(efSrc).toContain('refPrepared')
    expect(efSrc).toContain('converted-jpeg-white')
  })

  it('chat path ใช้รูปที่แปลงแล้ว (data URL) ไม่ใช่ URL PNG ตรง ๆ', () => {
    expect(efSrc).toContain('refDataUrls')
    expect(efSrc).toContain("{ type: 'image_url', image_url: { url: refDataUrls[0] || refUrl } }")
  })
})

describe('R227 — EF: Images-edit เป็นทางแรกของรอบที่มีรูป', () => {
  it('ยิง /api/v1/images + input_references ก่อน chat และบันทึก edit ใน attempts', () => {
    expect(efSrc).toContain('https://openrouter.ai/api/v1/images')
    expect(efSrc).toContain('input_references: refsForEdit')
    expect(efSrc).toContain('images-edit')
    expect(efSrc).toContain('edit${er.status}')
    expect(efSrc).toContain("usedPass === 'with-refs'")
    // used_reference ยึดรูปที่เตรียมได้จริง
    expect(efSrc).toContain('refPrepared.length > 0')
    expect(efSrc).toContain('ref_prepared:')
  })
})

describe('R227 — client: โชว์เหตุ attempts + วิธีเตรียมรูปเมื่อไม่ใช้รูปอ้างอิง', () => {
  it('unified ส่งต่อ ref_prepared/attempts และ panel แสดงในบล็อกเตือน', () => {
    expect(unifiedSrc).toContain('refPrepared: Array.isArray(data.ref_prepared)')
    expect(panelSrc).toContain('data-testid="mk-gen-attempts"')
    expect(panelSrc).toContain('data-testid="mk-gen-ref-prepared"')
    expect(panelSrc).toContain('attempts: result.attempts')
    expect(panelSrc).toContain('refPrepared: result.refPrepared')
  })
})
