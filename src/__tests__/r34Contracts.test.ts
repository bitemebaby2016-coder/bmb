// ============================================
// Bite Me Baby — R34 contracts (Owner 2026-10-30 · 11 คำสั่ง)
// ============================================
// source contracts + pure checks รวมในที่เดียว (กัน regression ข้ามไฟล์)
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import homeSrc from '../pages/HomePage.tsx?raw'
import carouselSrc from '../components/home/ReviewCarouselSection.tsx?raw'
import roundsSrc from '../pages/admin/AdminRounds.tsx?raw'
import footerSrc from '../components/layout/Footer.tsx?raw'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import panelSrc from '../components/admin/ImageStudioPanel.tsx?raw'
import unifiedSrc from '../lib/unifiedImageGeneration.ts?raw'
// R246: คีย์ประเภทภาพ (food_photo:photo/cutout) อยู่ใน registry เดียว
import typesSrc from '../lib/marketingCreativeTypes.ts?raw'
import imageGenSrc from '../../supabase/functions/image-gen/index.ts?raw'
import socialSrc from '../lib/socialLinks.ts?raw'
import homePopularSrc from '../lib/homePopular.ts?raw'
import { REAL_REVIEW_PHOTOS } from '@/lib/realReviews'
import { resolvePopularItems, DEFAULT_HOME_POPULAR } from '@/lib/homePopular'
import type { Product, ProductCategory } from '@/types'

describe('R34 · หน้าแรก = หัวข้อแอดมิน + อัลบั้มรีวิวจริง + การ์ดชวนเพื่อนจริง', () => {
  it('หัวข้อเซกชันโหมด = ชื่อหมวดจากแอดมิน (ไม่ hardcode) — แท็บ + h2 ใช้ตัวแปรเดียวกัน', () => {
    expect(homeSrc).toContain("modeSectionTitle('same_day'")
    expect(homeSrc).toContain("modeSectionTitle('pre_order'")
    expect(homeSrc).toContain('sameDaySectionTitle')
    expect(homeSrc).toContain('preOrderSectionTitle')
    // h2/แท็บต้อง render ตัวแปร (ไม่ใช่สตริงตายตัวเดิม — fallback ห้ามฝังใน JSX)
    expect(homeSrc).not.toContain('>🚗 ส่งวันนี้</h2>')
    expect(homeSrc).not.toContain('>{🚗 ส่งวันนี้}<')
  })

  it('เมนูยอดนิยม: resolvePopularItems ส่ง schedule — pre-order ไม่มีปฏิทินถูกกรองออก', () => {
    expect(homeSrc).toContain('resolvePopularItems(products, categories, popularCfg, undefined, scheduleMap)')
    expect(homePopularSrc).toContain('productModeOf(p)')
    expect(homePopularSrc).toContain('!schedule[p.id]')
    // pure: pre-order ไม่มี schedule → ไม่ติดลิสต์ · มี schedule/เซมเดย์ → ติด
    const cat = { id: 'c1', name: 'จองล่วงหน้า', slug: 'preorder', icon: '', sort_order: 1, is_active: true, created_at: '' } as ProductCategory
    const pre = (id: string, sched?: boolean): Product => ({
      id, name: id, description: '', price: 10, category_id: 'c1', image_url: '', is_available: true,
      is_featured: false, is_preorder: !!sched, available_preorder: true, available_same_day: false,
      prep_minutes: 10, sort_order: 1, created_at: '',
      ...(sched ? {} : {}),
    } as Product)
    const out = resolvePopularItems([pre('no-cal'), pre('on-cal', true)], [cat], { ...DEFAULT_HOME_POPULAR, productIds: ['no-cal', 'on-cal'], disabledIds: [], autoRotate: false }, Date.now(), { 'on-cal': '2026-11-01' })
    expect(out.map((p) => p.id)).toEqual(['on-cal'])
  })

  it('อัลบั้มรีวิวจริง = หน้า /reviews ที่เดียว (R100: ปุ่ม "ดูทั้งหมด" บนหน้าแรกเป็นลิงก์ — แก้ปุ่มตกนอกกรอบจอแคบ) + รายชื่อ = ไฟล์จริง 32 ใบ (ไม่มีรูปผี 404)', () => {
    expect(homeSrc).toContain('<ReviewCarouselSection')
    expect(homeSrc).not.toContain('<ReviewGallerySection') // N4: ยุบรีวิว 2 เซกชั่นแล้ว
    // R100: ปุ่ม "ดูทั้งหมด" = ลิงก์ไป /reviews (อัลบั้ม+รีวิวจริงครบอยู่ใน ReviewPage แล้ว)
    // — ห้ามกลับไปเปิด modal อัลบั้มบนหน้าแรก + header กัน overflow (h2 หดได้ + ปุ่มไม่ตกแถว)
    expect(carouselSrc).toContain('to="/reviews"')
    expect(carouselSrc).not.toContain('setAlbumOpen')
    expect(carouselSrc).not.toContain("from '@/lib/realReviews'") // อัลบั้มไม่ import มาบนหน้าแรกแล้ว
    expect(carouselSrc).toContain('min-w-0') // h2 หดได้ — ข้อความไม่ดันปุ่มออกนอกกรอบ
    expect(carouselSrc).toContain('shrink-0') // ปุ่ม/ป้าย/โลโก้ไม่ถูกบีบจนพัง
    expect(REAL_REVIEW_PHOTOS.length).toBe(32)
    const dir = path.resolve(__dirname, '../../public/assets/reviews/small')
    const onDisk = fs.readdirSync(dir).filter((f) => f.endsWith('.jpg')).sort()
    const inCode = REAL_REVIEW_PHOTOS.map((p) => p.src.split('/').pop()).sort()
    expect(inCode).toEqual(onDisk)
  })

  it('การ์ดชวนเพื่อน = policy จริงจากแอดมิน (referral_policy) — ห้าม hardcode ฿30 · ปิดนโยบาย = ไม่โชว์', () => {
    expect(homeSrc).toContain("settings?.['referral_policy']")
    expect(homeSrc).toContain('referral?.enabled')
    expect(homeSrc).not.toContain('รับคูปองคนละ ฿30')
  })
})

describe('R34 · AdminRounds กระชับ — หน้าต่าง 7/14 วัน + ซ่อนวันผ่าน/นอกหน้าต่าง', () => {
  it('มี control หน้าต่าง + กรองวัน (ค่าเริ่มต้น 7 วัน · วันผ่าน/นอก = ซ่อน ดูย้อนหลังได้ ไม่ลบ)', () => {
    expect(roundsSrc).toContain('rounds-window-7')
    expect(roundsSrc).toContain('rounds-window-14')
    expect(roundsSrc).toContain('rounds-show-past')
    expect(roundsSrc).toContain("useState<7 | 14>(7)")
    expect(roundsSrc).toContain('d < todayStr') // past partition
    expect(roundsSrc).toContain('d > windowEnd') // beyond partition
    expect(roundsSrc).toContain('visibleDates')
    expect(roundsSrc).toContain('showPast ? pastDates : []')
  })
})

describe('R34 · Footer — ลิงก์ชวนเพื่อนจริง + โลโก้จริงจาก public/', () => {
  it('footer ชี้ /share (ระบบ referral จริง) — ไม่ใช่ /viral (หน้า mock)', () => {
    expect(footerSrc).toContain("path: '/share'")
    expect(footerSrc).not.toContain("path: '/viral'")
    expect(footerSrc).toContain('social.img')
    expect(socialSrc).toContain("/FB logo.webp")
    expect(socialSrc).toContain("/line logo.webp")
    // ไฟล์โลโก้มีจริงบนดิสก์ (รวม line logo ที่ต้อง git add)
    expect(fs.existsSync(path.resolve(__dirname, '../../public/FB logo.webp'))).toBe(true)
    expect(fs.existsSync(path.resolve(__dirname, '../../public/line logo.webp'))).toBe(true)
  })
})

describe('R34 → R47 — รูปเมนูใช้ภาพจริงเป็นต้นแบบ · ยกเลิกกฎห้ามเจนอาหาร (Owner 2026-11-01) · โมเดล image ที่มีจริง', () => {
  it('Picker select image_url + แนบรูปจริง + UI เสนอเมนูอาหารคืน (R47 ปลดห้าม) + EF ไม่ตายเพราะโมเดลร้าง', () => {
    // R79: อ่านเมนูผ่าน getProducts() (Product เต็ม รวม image_url/category_id — canonical TEN-06)
    expect(marketingSrc).toContain('getProducts()')
    // R78: จิ้มเมนู = append รูปจริงเข้าชุดภาพโพสต์ (สูงสุด 5 รูป — ไม่ทับชุดเดิม)
    expect(marketingSrc).toContain('addImages([p.image_url])')
    // R47 + R182 + R200 + R246: เมนู/อาหารยังเจนได้ — ประเภทภาพมาจาก registry เดียว
    // R249: คีย์ประเภทภาพใหม่ = food_photo / food_cutout / marketing
    expect(typesSrc).toContain("key: 'food_photo'")
    expect(panelSrc).toContain('const PURPOSE_CARDS = MARKETING_IMAGE_TYPES')
    expect(unifiedSrc).toContain("menu_product_studio: 'menu'")
    expect(panelSrc).toContain("(effectiveKind === 'studio' || effectiveKind === 'menu')")
    expect(panelSrc).not.toContain('สร้างภาพ AI เฉพาะป้ายโปรโมต/เทศกาลเท่านั้น')
    expect(imageGenSrc).toContain('IMAGE_MODEL_CANDIDATES')
    // R61 (Owner 2026-11-03): default = สลับลำดับ — qwen-image-2.1-pro หลัก (ใช้ก่อน) · seedream-5-0-flash รอง
    expect(imageGenSrc).toContain("'qwen/qwen-image-2.1-pro,bytedance-seed/seedream-5-0-flash'")
    // โมเดลร้าง/หมดเครดิต (402) ที่เคยทำ image-gen พัง ต้องออกจาก default
    expect(imageGenSrc).not.toContain('google/gemini-2.5-flash-image-preview')
    expect(imageGenSrc).not.toContain('google/gemini-2.0-flash-preview-image-generation')
  })
})
