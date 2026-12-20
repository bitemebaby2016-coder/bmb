import type { SEOMeta } from '@/types'
import { getFaqs } from './faqContent'
import { KITCHEN_LAT, KITCHEN_LNG } from '@/config/kitchenLocation'
import { getCachedSocialLinks } from './socialLinks'
import { getSeoSettingsSync, DEFAULT_SEO_SETTINGS } from './seoSettings'

export function generateJsonLd(schema: Record<string, any>): string {
  return JSON.stringify(schema).replace(/<\/script>/g, '<\\/script>')
}

export const SITE_CONFIG = {
  name: 'Bite Me Baby',
  nameShort: 'BMB',
  url: 'https://biteme-baby.com',
  description: DEFAULT_SEO_SETTINGS.description,
  ogImage: '/og-image.png',
  keywords: ['สั่งอาหารจันทบุรี', 'อาหารจัดส่ง', 'ร้านอาหารเมืองจันทบุรี', 'Bite Me Baby', 'ส่งอาหารจันทบุรี', 'cloud kitchen จันทบุรี'],
}

/** Absolute page URL used for canonical / hreflang / og:url. */
export function seoUrl(path: string = '/'): string {
  return path && path !== '/' ? SITE_CONFIG.url + path : SITE_CONFIG.url + '/'
}

/** sameAs (schema.org) — ใช้ลิงก์โซเชียลจริง (values ที่แอดมินตั้งใน
 * business_settings.social_links) ไม่ใช้ handle เก่าที่เคยค้างในโค้ด */
function socialSameAs(): string[] {
  const s = getCachedSocialLinks()
  const out: string[] = []
  for (const u of [s.facebook, s.messenger, s.line]) {
    const t = (u || '').trim()
    if (/^https?:\/\//i.test(t) && !out.includes(t)) out.push(t)
  }
  return out
}

/** R12: schema สร้างจากค่าจริง (copy = business_settings 'seo' · social = 'social_links') */
function buildHomeSchema(): Record<string, any> {
  return {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Restaurant",
      "@id": "https://biteme-baby.com/#restaurant",
      "name": SITE_CONFIG.name,
      "url": "https://biteme-baby.com/",
      "image": "https://biteme-baby.com/og-image.png",
      "servesCuisine": ["Thai", "Asian"],
      "priceRange": "$$",
      "currenciesAccepted": "THB",
      "paymentAccepted": "QR PromptPay, Cash",
      "address": {
        "@type": "PostalAddress",
        "streetAddress": "ในตัวเมืองจันทบุรี",
        "addressLocality": "Chanthaburi",
        "addressRegion": "Chanthaburi",
        "postalCode": "22000",
        "addressCountry": "TH"
      },
      "geo": { "@type": "GeoCoordinates", "latitude": KITCHEN_LAT, "longitude": KITCHEN_LNG },
      "openingHoursSpecification": [{
        "@type": "OpeningHoursSpecification",
        "dayOfWeek": ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],
        "opens": "06:00",
        "closes": "20:00"
      }],
      "areaServed": { "@type": "AdministrativeArea", "name": "Chanthaburi" },
      "hasMenu": { "@type": "Menu", "name": "Bite Me Baby Menu", "url": "https://biteme-baby.com/menu" },
      "sameAs": socialSameAs()
    },
    {
      "@type": "WebSite",
      "@id": "https://biteme-baby.com/#website",
      "url": "https://biteme-baby.com/",
      "name": SITE_CONFIG.name,
      "description": getSeoSettingsSync().tagline,
      "inLanguage": ["th", "en"],
      "publisher": { "@id": "https://biteme-baby.com/#restaurant" }
    }
  ]
}
}

export function getHomeMeta(): SEOMeta {
  return {
    title: `${SITE_CONFIG.name} - ${getSeoSettingsSync().tagline}`,
    description: getSeoSettingsSync().description,
    keywords: SITE_CONFIG.keywords,
    ogImage: SITE_CONFIG.ogImage,
    url: seoUrl('/'),
    schema: buildHomeSchema(),
  }
}

/** /shop — the food-shopping home (FoodTheater stage). Canonical = itself. */
export function getShopMeta(): SEOMeta {
  return {
    title: `${SITE_CONFIG.name} - ร้านอาหารออนไลน์ สั่งอาหารจัดส่งเมืองจันทบุรี`,
    description: getSeoSettingsSync().description,
    keywords: SITE_CONFIG.keywords,
    ogImage: SITE_CONFIG.ogImage,
    url: seoUrl('/shop'),
    schema: buildHomeSchema(),
  }
}

export function getMenuMeta(): SEOMeta {
  return {
    title: `เมนูอาหาร | ${SITE_CONFIG.name}`,
    description: `ดูเมนูอาหารทั้งหมดของ Bite Me Baby สั่งออนไลน์ได้ ส่งถึงบ้านในรัศมี 5 กม.`,
    keywords: [...SITE_CONFIG.keywords, 'menu food', 'อาหารจันทบุรี', 'order online'],
    ogImage: SITE_CONFIG.ogImage,
    url: seoUrl('/menu'),
    schema: { "@context": "https://schema.org", "@type": "Menu", "name": "Bite Me Baby Menu", "url": seoUrl('/menu') }
  }
}

export function getCartMeta(): SEOMeta {
  return {
    title: `ตะกร้า | ${SITE_CONFIG.name}`,
    description: `ตรวจสอบรายการสินค้าในตะกร้าและดำเนินการสั่งซื้อ`,
    keywords: [...SITE_CONFIG.keywords, 'ตะกร้า', 'shopping cart'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/cart'), schema: {}
  }
}

export function getCheckoutMeta(): SEOMeta {
  return {
    title: `ชำระเงิน | ${SITE_CONFIG.name}`,
    description: `หน้าชำระเงิน สั่งซื้ออาหารจาก Bite Me Baby`,
    keywords: [...SITE_CONFIG.keywords, 'ชำระเงิน', 'checkout', 'payment'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/checkout'), schema: {}
  }
}

/**
 * /payment/:orderNumber — canonical ชี้ /checkout (thin/ซ้ำ ไม่ต้องการให้ index ซ้ำ
 * ตาม precedent เดิม) แต่ title/description ต้อง carry เลขออเดอร์จริง:
 * ลูกค้าที่เปิดหลายแท็บต้องแยกหน้าจ่ายเงินของออเดอร์ตัวเองออก (handoff §11 P2#2)
 * ต้องเรียกผ่าน <PaymentSeo/> เท่านั้น — ห้ามส่ง literal ':orderNumber'
 */
export function getPaymentMeta(orderNumber: string): SEOMeta {
  const n = (orderNumber || '').trim()
  const base = getCheckoutMeta()
  if (!n) return base
  return {
    ...base,
    title: `ชำระเงิน ออเดอร์ ${n} | ${SITE_CONFIG.name}`,
    description: `หน้าชำระเงิน ออเดอร์ ${n} — สั่งซื้ออาหารจาก ${SITE_CONFIG.name}`,
  }
}

export function getOrderTrackMeta(orderNumber: string): SEOMeta {
  return {
    title: `ติดตามออเดอร์ ${orderNumber} | ${SITE_CONFIG.name}`,
    description: `ติดตามสถานะออเดอร์เลขที่ ${orderNumber}`,
    keywords: [...SITE_CONFIG.keywords, 'tracking', 'order tracking'],
    ogImage: SITE_CONFIG.ogImage,
    url: seoUrl('/track/' + orderNumber),
    schema: { "@context": "https://schema.org", "@type": "Order", "orderNumber": orderNumber }
  }
}
export function getAboutMeta(): SEOMeta {
  return {
    title: `เกี่ยวกับเรา | ${SITE_CONFIG.name}`,
    description: `เรียนรู้เกี่ยวกับ Bite Me Baby Cloud Kitchen ในเมืองจันทบุรี บริการจัดส่งอาหารสดใหม่คุณภาพสูง`,
    keywords: [...SITE_CONFIG.keywords, 'about us', 'cloud kitchen'],
    ogImage: SITE_CONFIG.ogImage,
    url: seoUrl('/about'),
    schema: { "@context": "https://schema.org", "@type": "AboutPage" }
  }
}

export function getFaqMeta(): SEOMeta {
  return {
    title: `คำถามที่พบบ่อย (FAQ) | ${SITE_CONFIG.name}`,
    description: `คำตอบสำหรับคำถามที่พบบ่อยเกี่ยวกับการจัดส่ง โปรโมชั่น และวิธีการสั่ง`,
    keywords: [...SITE_CONFIG.keywords, 'FAQ', 'คำถามที่พบบ่อย'],
    ogImage: SITE_CONFIG.ogImage,
    url: seoUrl('/faq'),
    // AEO: FAQPage JSON-LD built from the SAME array FaqPage renders
    // (lib/faqContent) — structured data can never drift from visible content.
    schema: {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: getFaqs().map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  }
}

export function getBlogMeta(): SEOMeta {
  return {
    title: `บทความ | ${SITE_CONFIG.name}`,
    description: `อ่านบทความ เคล็ดลับการทำอาหาร ข่าวสาร และโปรโมชั่นล่าสุด`,
    keywords: [...SITE_CONFIG.keywords, 'blog', 'ข่าวสาร', 'เคล็ดลับอาหาร'],
    ogImage: SITE_CONFIG.ogImage,
    url: seoUrl('/blog'),
    schema: { "@context": "https://schema.org", "@type": "Blog" }
  }
}

export function getContactMeta(): SEOMeta {
  return {
    title: `ติดต่อเรา | ${SITE_CONFIG.name}`,
    description: `ติดต่อ Bite Me Baby สำหรับคำถาม ข้อเสนอแนะ หรือร่วมงานกับเรา`,
    keywords: [...SITE_CONFIG.keywords, 'contact', 'ติดต่อเรา'],
    ogImage: SITE_CONFIG.ogImage,
    url: seoUrl('/contact'),
    schema: { "@context": "https://schema.org", "@type": "ContactPage" }
  }
}

export function getPrivacyMeta(): SEOMeta {
  return {
    title: `นโยบายความเป็นส่วนตัว | ${SITE_CONFIG.name}`,
    description: `นโยบายความเป็นส่วนตัวในการใช้ข้อมูลส่วนบุคคลของคุณที่ Bite Me Baby`,
    keywords: [...SITE_CONFIG.keywords, 'privacy', 'ส่วนตัว', 'GDPR'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/privacy'), schema: {}
  }
}

export function getTermsMeta(): SEOMeta {
  return {
    title: `ข้อกำหนดในการใช้งาน | ${SITE_CONFIG.name}`,
    description: `ข้อกำหนดและเงื่อนไขในการใช้งานบริการ Bite Me Baby`,
    keywords: [...SITE_CONFIG.keywords, 'terms', 'ข้อกำหนด', 'เงื่อนไข'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/terms'), schema: {}
  }
}

export function getPromotionsMeta(): SEOMeta {
  return {
    title: `โปรโมชั่น | ${SITE_CONFIG.name}`,
    description: `ดูโปรโมชั่นและส่วนลดสุดพิเศษจาก Bite Me Baby คูปองโค้ดและข้อเสนอจำกัดเวลา`,
    keywords: [...SITE_CONFIG.keywords, 'promotions', 'โปรโมชั่น', 'คูปอง'],
    ogImage: SITE_CONFIG.ogImage,
    url: seoUrl('/promotions'),
    schema: { "@context": "https://schema.org", "@type": "OfferPage" }
  }
}

export function getRewardsMeta(): SEOMeta {
  return {
    title: `รางวัลและแต้ม | ${SITE_CONFIG.name}`,
    description: `สะสมแต้มแลกของขวัญกับโปรแกรม Loyalty ของ Bite Me Baby`,
    keywords: [...SITE_CONFIG.keywords, 'rewards', 'แต้มสะสม', 'loyalty'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/rewards'), schema: {}
  }
}

export function getVoteMeta(): SEOMeta {
  return {
    title: `โหวตเมนู | ${SITE_CONFIG.name}`,
    description: `ช่วยเลือกเมนูใหม่ของ Bite Me Baby โหวตเมนูที่คุณอยากกิน!`,
    keywords: [...SITE_CONFIG.keywords, 'vote', 'โหวต', 'เมนูใหม่'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/vote'), schema: {}
  }
}

export function getRandomMenuMeta(): SEOMeta {
  return {
    title: `สุ่มเมนู | ${SITE_CONFIG.name}`,
    description: `ให้ Bite Me Baby สุ่มเมนูอร่อยให้คุณ ลองสุ่มเมนูวันนี้เลย!`,
    keywords: [...SITE_CONFIG.keywords, 'random menu', 'สุ่มเมนู'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/random-menu'), schema: {}
  }
}

export function getShareMeta(): SEOMeta {
  return {
    title: `เชิญเพื่อน รับแต้ม | ${SITE_CONFIG.name}`,
    description: `เชิญเพื่อนมาสั่งอาหารกับ Bite Me Baby รับคูปองคนละ ฿30`,
    keywords: [...SITE_CONFIG.keywords, 'share', 'เชิญเพื่อน', 'referral'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/share'), schema: {}
  }
}
export function getViralMeta(): SEOMeta {
  return {
    title: `ไวรัล | ${SITE_CONFIG.name}`,
    description: `เข้าร่วมกิจกรรมไวรัลของ Bite Me Baby เพื่อรับรางวัลพิเศษ`,
    keywords: [...SITE_CONFIG.keywords, 'viral', 'กิจกรรมไวรัล'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/viral'), schema: {}
  }
}

export function getProfileMeta(): SEOMeta {
  return {
    title: `โปรไฟล์ | ${SITE_CONFIG.name}`,
    description: `ดูประวัติการสั่งอาหาร แต้มสะสม และคูปองของคุณที่ Bite Me Baby`,
    keywords: [...SITE_CONFIG.keywords, 'profile', 'แต้มสะสม'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/profile'), schema: {}
  }
}

export function getOrdersMeta(): SEOMeta {
  return {
    title: `ออเดอร์ของฉัน | ${SITE_CONFIG.name}`,
    description: `ประวัติออเดอร์และติดตามสถานะการจัดส่งของฉัน | ${SITE_CONFIG.name}`,
    keywords: [...SITE_CONFIG.keywords, 'ออเดอร์ของฉัน', 'ประวัติการสั่งซื้อ', 'ติดตามออเดอร์'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/orders'), schema: {}
  }
}

export function getNotificationsMeta(): SEOMeta {
  return {
    title: `การแจ้งเตือน | ${SITE_CONFIG.name}`,
    description: `ศูนย์แจ้งเตือนสถานะออเดอร์ โปรโมชั่น และข่าวสารจาก ${SITE_CONFIG.name}`,
    keywords: [...SITE_CONFIG.keywords, 'การแจ้งเตือน', 'notification'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/notifications'), schema: {}
  }
}

export function getReviewsMeta(): SEOMeta {
  return {
    title: `รีวิวจากลูกค้า | ${SITE_CONFIG.name}`,
    description: `รีวิวจริงจากลูกค้าที่สั่งอาหารผ่าน ${SITE_CONFIG.name} — เมนูแนะนำจากรีวิว`,
    keywords: [...SITE_CONFIG.keywords, 'รีวิว', 'รีวิวลูกค้า', 'review'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/reviews'), schema: {}
  }
}

/**
 * /reviews/:productId — the param page shares ONE canonical with its list page
 * (same precedent as /payment/:orderNumber → /checkout): the route has no
 * product-name data at SEO time, so a self-canonical per id would index thin
 * near-duplicate pages. NEVER emit the literal ':productId' placeholder.
 */
export function getReviewDetailMeta(productId: string): SEOMeta {
  return {
    title: `รีวิวสินค้า | ${SITE_CONFIG.name}`,
    description: `รีวิวจากลูกค้าจริงสินค้ารหัส ${productId} | ${SITE_CONFIG.name}`,
    keywords: [...SITE_CONFIG.keywords, 'รีวิวสินค้า', 'review'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/reviews'), schema: {}
  }
}

export function getAdminMeta(): SEOMeta {
  return {
    title: `Admin Dashboard | ${SITE_CONFIG.name}`,
    description: `แดชบอร์ดจัดการร้าน Bite Me Baby จัดการออเดอร์ เมนู สต็อก และโปรโมชั่น`,
    keywords: [...SITE_CONFIG.keywords, 'admin', 'dashboard'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/admin'), schema: {}
  }
}

export function getLoginMeta(): SEOMeta {
  return {
    title: `เข้าสู่ระบบ | ${SITE_CONFIG.name}`,
    description: `เข้าสู่ระบบหรือสมัครสมาชิกเพื่อสั่งอาหาร`,
    keywords: [...SITE_CONFIG.keywords, 'login', 'register', 'เข้าสู่ระบบ'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/login'), schema: {}
  }
}

// ===========================================
// R62 PHASE 3 (D-1) — เส้นทางที่ SEO block ไม่เคยลงทะเบียน
// (audit: e2e/r62SeoAuditV2.cjs → missingSeo 4 เส้นทางจริง
//  หลังหัก redirect /profile/orders + /ai-chat)
// ===========================================

/** /reset-password — หน้าตั้งรหัสผ่านใหม่จากลิงก์อีเมล (canonical ตัวเอง) */
export function getResetPasswordMeta(): SEOMeta {
  return {
    title: `ตั้งรหัสผ่านใหม่ | ${SITE_CONFIG.name}`,
    description: `ตั้งรหัสผ่านใหม่สำหรับบัญชี ${SITE_CONFIG.name}`,
    keywords: [...SITE_CONFIG.keywords, 'reset password', 'ตั้งรหัสผ่านใหม่'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/reset-password'), schema: {}
  }
}

/** /track (เปล่า) — หน้ากรอกเลขติดตามออเดอร์ · canonical ตัวเอง (คนละหน้ากับ /track/:orderNumber) */
export function getTrackIndexMeta(): SEOMeta {
  return {
    title: `ติดตามออเดอร์ | ${SITE_CONFIG.name}`,
    description: `ติดตามสถานะออเดอร์ของคุณแบบเรียลไทม์ | ${SITE_CONFIG.name}`,
    keywords: [...SITE_CONFIG.keywords, 'tracking', 'order tracking', 'ติดตามออเดอร์'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/track'), schema: {}
  }
}

/** /talk-to-bite — ผู้ช่วยสั่งอาหาร AI (canonical ตัวเอง · / ชี้หน้าแรกตามเดิม) */
export function getTalkToBiteMeta(): SEOMeta {
  return {
    title: `Talk To Bite — ผู้ช่วยสั่งอาหาร AI | ${SITE_CONFIG.name}`,
    description: `คุยกับผู้ช่วย AI ของ ${SITE_CONFIG.name} ดูเมนู แนะนำอาหาร และสั่งได้ทันทีในแชท`,
    keywords: [...SITE_CONFIG.keywords, 'AI', 'chat', 'ผู้ช่วยสั่งอาหาร'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/talk-to-bite'), schema: {}
  }
}

/** /voice-demo — หน้าเดโมเสียง (Behind ProtectedRoute — meta ไว้กัน title ว่างตอนผู้ใช้เปิด) */
export function getVoiceDemoMeta(): SEOMeta {
  return {
    title: `Voice Demo | ${SITE_CONFIG.name}`,
    description: `เดโมระบบสั่งอาหารด้วยเสียงของ ${SITE_CONFIG.name}`,
    keywords: [...SITE_CONFIG.keywords, 'voice', 'demo', 'สั่งอาหารด้วยเสียง'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/voice-demo'), schema: {}
  }
}

/** /rider — หน้างานไรเดอร์ (PWA · ผู้ใช้ทั่วไปเปิดได้ · canonical ตัวเอง)
 *  R67-T3: ปิดช่องว่างสุดท้ายของ SEO route matrix — ทุกหน้ามี meta ครบแล้ว */
export function getRiderMeta(): SEOMeta {
  return {
    title: `งานจัดส่ง (ไรเดอร์) | ${SITE_CONFIG.name}`,
    description: `หน้างานจัดส่งสำหรับไรเดอร์ของ ${SITE_CONFIG.name} — ดูงาน เส้นทาง และอัปเดตสถานะจัดส่ง`,
    keywords: [...SITE_CONFIG.keywords, 'rider', 'delivery', 'ไรเดอร์', 'งานจัดส่ง'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/rider'), schema: {}
  }
}

/** R216 (Owner 2026-12-20): หน้าเช็กระยะจัดส่ง/ค่าส่ง — ลิงก์จากแชท Messenger
 *  (ลูกค้าแชร์พิกัดในแชทธุรกิจไม่ได้) — หน้าเดียวจบ ไม่ต้องล็อกอิน/ตะกร้า */
export function getCheckDeliveryMeta(): SEOMeta {
  return {
    title: `เช็คระยะจัดส่งและค่าส่ง | ${SITE_CONFIG.name}`,
    description: `เช็คระยะทางและค่าจัดส่งของ ${SITE_CONFIG.name} จากพิกัด GPS หรือปักหมุดบนแผนที่ — ค่าส่งตามโซนที่ร้านตั้ง ไม่ต้องล็อกอิน ไม่ต้องมีตะกร้า`,
    keywords: [...SITE_CONFIG.keywords, 'check delivery', 'เช็คระยะ', 'ค่าส่ง', 'พิกัด', 'ปักหมุด'],
    ogImage: SITE_CONFIG.ogImage, url: seoUrl('/check-delivery'), schema: {}
  }
}