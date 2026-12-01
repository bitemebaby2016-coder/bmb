// ============================================
// Bite Me Baby — AI Upsell Context (R160/R166, re-export)
// ============================================
// R166 (Owner 2026-12-01): pure logic ย้ายไป `supabase/functions/_shared/aiUpsellContext.ts`
//   เป็นแหล่งเดียว (single-source) ใช้ได้ทั้ง client (TalkToBite.composeRealContext)
//   และ server EF (social-ai-worker / social-post-worker) — AI ทุกช่องทางได้ข้อมูลเดียวกัน
// ไฟล์นี้ re-export เท่านั้น (คง import path เดิมสำหรับ caller ทั้งหมด)
// ============================================

export * from '../../supabase/functions/_shared/aiUpsellContext.ts'