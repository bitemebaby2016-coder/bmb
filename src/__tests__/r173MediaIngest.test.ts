// ============================================
// Bite Me Baby — R173 tests: normalizeName + mediaIngest (pure parts)
// ============================================
// normalizeName: รองรับชื่อที่มาจากหลายแหล่ง (ช่องว่าง/ศูนย์ความกว้าง/ตัวพิมพ์)
//   "ยำเนื้อย่าง" == "ยำเนื้อ ย่าง" == "ยำเนื้อย่าง " (zero-width)
// mediaIngest: canonicalPathFromUrl ตรวจ path ใน bmb-images
import { describe, expect, it } from 'vitest'
import {
  normalizeName,
  nameMatchKey,
  buildNameIndex,
  findByMatchKey,
} from '@/lib/normalizeName'
import { canonicalPathFromUrl, type IngestCategory } from '@/lib/mediaIngest'

describe('normalizeName (R173)', () => {
  it('normalizeName ยุบช่องว่าง + ลบ zero-width + lowercase', () => {
    expect(normalizeName('  ยำเนื้อ   ย่าง ')).toBe('ยำเนื้อ ย่าง')
    expect(normalizeName('ยำเนื้อย่าง\u200B')).toBe('ยำเนื้อย่าง')
    expect(normalizeName('BITE Burger')).toBe('bite burger')
  })

  it('normalizeName คืนค่าว่างเมื่อ input ว่าง/null', () => {
    expect(normalizeName('')).toBe('')
    expect(normalizeName(null)).toBe('')
    expect(normalizeName(undefined)).toBe('')
  })

  it('nameMatchKey ลบ whitespace ทั้งหมด → จับคู่ชื่อที่ต่างกันแค่ช่องว่าง', () => {
    expect(nameMatchKey('ยำเนื้อย่าง')).toBe(nameMatchKey('ยำเนื้อ ย่าง'))
    expect(nameMatchKey('ยำเนื้อย่าง')).toBe(nameMatchKey(' ยำเนื้อ  ย่าง '))
    expect(nameMatchKey('ข้าวหน้ากุ้งราดซอสมะขาม')).toBe(
      nameMatchKey('ข้าวหน้ากุ้ง ราดซอสมะขาม'),
    )
  })

  it('nameMatchKey ลบ zero-width + punctuation + lowercase', () => {
    expect(nameMatchKey('Bite-Burger')).toBe(nameMatchKey('bite burger'))
    expect(nameMatchKey('ยำเนื้อย่าง\u200B')).toBe(nameMatchKey('ยำเนื้อย่าง'))
  })
})

describe('buildNameIndex / findByMatchKey (R173)', () => {
  const products = [
    { id: 'p1', name: 'ยำเนื้อย่าง' },
    { id: 'p2', name: 'ข้าวหน้ากุ้งราดซอสมะขาม' },
    { id: 'p3', name: 'ปลา nilนึ่งสมุนไพร' },
  ]

  it('buildNameIndex จับคู่ด้วย normalized key', () => {
    const idx = buildNameIndex(products)
    expect(idx.size).toBe(3)
    expect(findByMatchKey(idx, 'ยำเนื้อ ย่าง')?.id).toBe('p1')
    expect(findByMatchKey(idx, ' ข้าวหน้ากุ้ง ราดซอสมะขาม ')?.id).toBe('p2')
  })

  it('findByMatchKey คืน undefined เมื่อไม่พบ', () => {
    const idx = buildNameIndex(products)
    expect(findByMatchKey(idx, 'เมนูที่ไม่มีอยู่')).toBeUndefined()
    expect(findByMatchKey(idx, '')).toBeUndefined()
    expect(findByMatchKey(idx, null)).toBeUndefined()
  })

  it('buildNameIndex first-wins เมื่อชื่อซ้ำ (normalized)', () => {
    const idx = buildNameIndex([
      { id: 'a', name: 'ยำเนื้อย่าง' },
      { id: 'b', name: 'ยำเนื้อ ย่าง' },
    ])
    expect(idx.size).toBe(1)
    expect(findByMatchKey(idx, 'ยำเนื้อย่าง')?.id).toBe('a')
  })
})

describe('canonicalPathFromUrl (R173)', () => {
  const base = 'https://xyz.supabase.co/storage/v1/object/public/bmb-images'
  const cats: IngestCategory[] = ['products', 'marketing', 'ai-generated', 'uploads']

  it('ดึง path ออกจาก canonical bmb-images URL', () => {
    for (const c of cats) {
      const url = `${base}/${c}/abc.webp`
      expect(canonicalPathFromUrl(url)).toBe(`${c}/abc.webp`)
    }
  })

  it('คืน null สำหรับ URL ภายนอก / bucket อื่น / ว่าง', () => {
    expect(canonicalPathFromUrl('https://other.supabase.co/storage/v1/object/public/x/y.webp')).toBeNull()
    expect(canonicalPathFromUrl('https://cdn.example.com/img.png')).toBeNull()
    expect(canonicalPathFromUrl('')).toBeNull()
    expect(canonicalPathFromUrl(null)).toBeNull()
    expect(canonicalPathFromUrl(undefined)).toBeNull()
  })
})