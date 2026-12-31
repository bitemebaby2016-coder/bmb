// ============================================
// R248 — Owner live 2026-12-31: "❌ สร้างไม่สำเร็จ: ERR_UNCAUGHT Maximum call stack size exceeded"
//   ต้นเหตุ (โค้ด R227 ใน EF image-gen): `btoa(String.fromCharCode(...r.bytes))`
//     = กระจายทุกไบต์ของรูปอ้างอิงเป็น argument ของฟังก์ชัน (V8 รับได้ ~125k ตัว · 150k = โยน)
//     รูปอ้างอิงจริงของร้าน 200KB–1.2MB (REF_MAX_BYTES) → RangeError "Maximum call stack size exceeded"
//     หลุดไป outer catch (บรรทัด ERR_UNCAUGHT) = 500 ทั้งที่ยังไม่เรียกโมเดลสักตัว (attempts ว่าง)
//   แก้: bytesToBase64 แบ่งก้อน 0x8000 (แพตเทิร์นเดียวกับ src/lib/marketingPostText.ts)
//     + เข้ารหัสใน try ต่อใบ (รูปเดียวพังไม่ฆ่าทั้ง request)
// ============================================
import { describe, expect, it } from 'vitest'
import efSrc from '../../supabase/functions/image-gen/index.ts?raw'
import unifiedSrc from '@/lib/unifiedImageGeneration.ts?raw'

/** ดึง body ของ bytesToBase64 ออกจาก EF มารันจริง (EF เรียก Deno.serve ตอน import จึง import ตรงไม่ได้) */
function loadBytesToBase64(src: string): (bytes: Uint8Array) => string {
  const m = /function bytesToBase64\([^)]*\)[^{]*\{/.exec(src)
  if (!m) throw new Error('ไม่พบ bytesToBase64 ใน EF image-gen')
  const start = m.index + m[0].length
  let depth = 1
  let i = start
  while (i < src.length && depth > 0) {
    const ch = src[i]
    if (ch === '{') depth++
    else if (ch === '}') depth--
    i++
  }
  const body = src.slice(start, i - 1)
  return new Function('bytes', body) as (bytes: Uint8Array) => string
}

describe('R248 — EF image-gen: base64 รูปอ้างอิงแบบแบ่งก้อน (กัน RangeError → ERR_UNCAUGHT)', () => {
  it('มี bytesToBase64 แบ่งก้อน 0x8000 และเลิกกระจายไบต์ทั้งไฟล์เป็น argument', () => {
    expect(efSrc).toContain('function bytesToBase64(')
    expect(efSrc).toContain('const CHUNK = 0x8000')
    expect(efSrc).toContain('String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)))')
    expect(efSrc).toContain('return btoa(bin)')
    expect(efSrc).not.toContain('String.fromCharCode(...r.bytes)')
    // ห้ามมี spread ของ Uint8Array/ไบต์ทั้งไฟล์กลับมาอีก (ต้นเหตุเดิม)
    expect(efSrc).not.toContain('String.fromCharCode(...')
  })

  it('helper เข้ารหัสไบต์จริงได้ถูกต้อง และไม่ระเบิดที่ขนาดที่ทำให้โค้ดเดิมพัง', () => {
    const encode = loadBytesToBase64(efSrc)
    const bytes = new Uint8Array(300_000)
    for (let i = 0; i < bytes.length; i++) bytes[i] = i % 256

    // ยืนยันว่าขนาดนี้คือขนาดที่โค้ดเดิม (spread ทั้งไฟล์) โยน RangeError จริงในรันไทม์นี้
    let legacyThrew = false
    try {
      String.fromCharCode(...bytes)
    } catch (e) {
      legacyThrew = /Maximum call stack size exceeded/.test(String(e))
    }
    expect(legacyThrew).toBe(true)

    const b64 = encode(bytes)
    expect(b64.length).toBe(Math.ceil(bytes.length / 3) * 4)
    const back = atob(b64)
    expect(back.length).toBe(bytes.length)
    // ตรวจข้ามเส้นแบ่งก้อน (32768/65536) + หัว/ท้ายไฟล์
    for (const idx of [0, 1, 2, 32767, 32768, 65535, 65536, bytes.length - 2, bytes.length - 1]) {
      expect(back.charCodeAt(idx)).toBe(bytes[idx])
    }
  })

  it('เข้ารหัสรูปอ้างอิงใน try ต่อใบ → รูปเดียวพังไม่ลากทั้ง request ไป ERR_UNCAUGHT', () => {
    expect(efSrc).toContain('dataUrl: `data:${conv.mime};base64,${bytesToBase64(conv.bytes)}`')
    expect(efSrc).toContain('const refDataUrls = refPrepared.map((r) => r.dataUrl)')
  })

  it('ไม่ทำสัญญา R227/R40 เสีย: data URL ยังถูกส่งเข้า edit/chat path และ error ชั้นนอกยังเป็น ERR_UNCAUGHT', () => {
    expect(efSrc).toContain('input_references: refsForEdit')
    expect(efSrc).toContain("{ type: 'image_url', image_url: { url: refDataUrls[0] || refUrl } }")
    expect(efSrc).toContain("return json({ error: 'ERR_UNCAUGHT'")
    // ลูกค้ายังอ่าน error+detail รวมกันได้ (ข้อความที่ Owner เห็น)
    expect(unifiedSrc).toContain("const d = `${b?.error ?? ''} ${b?.detail ?? ''}`.trim()")
  })
})
