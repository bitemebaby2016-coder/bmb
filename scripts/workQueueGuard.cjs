#!/usr/bin/env node
// ============================================
// workQueueGuard — ตัวตรวจไฟล์ docs/BMB_WORK_QUEUE.md
// ============================================
// รันอัตโนมัติทุกครั้งผ่าน `npm run lint` (ซึ่ง CI เรียกทุก push)
// หน้าที่: กันไม่ให้คิวงานกลับไปซ้ำ/รกแบบเดิม
//   1. รหัสงานซ้ำ (หัวข้อ ### <รหัส> — ...) ห้ามซ้ำ
//   2. ทุกบล็อกงานต้องมีช่องบังคับ: สถานะ / ฝั่งผู้ทดสอบ /
//      ขั้นตอนทดสอบ + ผ่านเมื่อ (หรือ สิ่งที่รอ สำหรับงานรอตัดสิน)
//   3. สถานะต้องเป็นกลุ่มที่อนุญาตเท่านั้น — งานปิด (LIVE_VERIFIED/CLOSED/DONE)
//      ห้ามค้างในคิว ต้องย้ายไป CHANGELOG
//   4. บล็อกยาวเกินกำหนดไม่ได้ (รายละเอียดเชิงเทคนิคอยู่ CHANGELOG)
//   5. สารบัญงานทั้งหมดต้องตรงกับบล็อกงานจริงทีละรหัส (ไม่มีบล็อกลอย/แถวผี)
// exit 0 = ผ่าน · exit 1 = พบปัญหา (CI จะตก)
// ============================================
'use strict'
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const FILE = path.join(ROOT, 'docs', 'BMB_WORK_QUEUE.md')

/** สถานะที่อนุญาตในคิว (งานปิดทุกชนิดห้ามอยู่ที่นี่) */
const ALLOWED_STATUS = ['LIVE_TEST_PENDING', 'BLOCKED', 'OWNER_DECISION', 'IN_PROGRESS']
const MAX_BLOCK_LINES = 45

function main() {
  if (!fs.existsSync(FILE)) {
    console.error('workQueueGuard: FAIL — หาไฟล์ไม่เจอ: docs/BMB_WORK_QUEUE.md')
    process.exit(1)
  }
  const lines = fs.readFileSync(FILE, 'utf8').split(/\r?\n/)
  const errors = []

  // ---- แยกส่วนสารบัญ: ระหว่างหัวข้อ "## สารบัญงานทั้งหมด" ถึงหัวข้อ ## ถัดไป ----
  const indexIds = []
  let inIndex = false
  for (const line of lines) {
    if (/^##\s+สารบัญงานทั้งหมด/.test(line)) { inIndex = true; continue }
    if (inIndex && /^##\s+/.test(line)) inIndex = false
    if (!inIndex) continue
    const m = line.match(/^\|\s*([^|]+?)\s*\|/)
    if (!m) continue
    const cell = m[1].trim().replace(/`/g, '')
    if (cell === 'รหัส' || /^-+$/.test(cell)) continue
    indexIds.push(cell)
  }
  if (!indexIds.length) errors.push('ไม่พบแถวในส่วนสารบัญงานทั้งหมด (หรือไม่มีส่วนนี้)')

  // ---- แยกบล็อกงานจากหัวข้อ ### <รหัส> — ... ----
  const blocks = []
  let current = null
  lines.forEach((line, i) => {
    const h = line.match(/^###\s+(\S+)\s+—/)
    if (h) {
      if (current) blocks.push(current)
      current = { id: h[1], start: i + 1, head: line.trim(), body: [] }
      return
    }
    if (/^##\s+/.test(line) && current) { blocks.push(current); current = null; return }
    if (current) current.body.push(line)
  })
  if (current) blocks.push(current)

  if (!blocks.length) errors.push('ไม่พบหัวข้อบล็อกงาน (### <รหัส> — ...) เลยสักบล็อก')

  // ---- รหัสซ้ำ ----
  const seen = new Map()
  for (const b of blocks) {
    if (seen.has(b.id)) errors.push(`รหัสซ้ำ: ${b.id} (บรรทัด ${seen.get(b.id)} และ ${b.start}) — ต้องยุบรวมหรือเปลี่ยนรหัส`)
    else seen.set(b.id, b.start)
  }

  // ---- ตรวจช่องบังคับทีละบล็อก ----
  for (const b of blocks) {
    const text = b.body.join('\n')
    const statusLine = b.body.find((l) => /^-\s*สถานะ:/.test(l))
    if (!statusLine) errors.push(`${b.id} (บรรทัด ${b.start}): ขาดช่อง "- สถานะ:"`)
    const token = statusLine && ALLOWED_STATUS.find((t) => statusLine.includes(`(${t})`))
    if (statusLine && !token) {
      errors.push(`${b.id} (บรรทัด ${b.start}): สถานะไม่อยู่ในกลุ่มที่อนุญาต ${ALLOWED_STATUS.join(' / ')} — งานปิดต้องย้ายไป CHANGELOG: ${statusLine.trim()}`)
    }
    if (!/^- ฝั่ง:/m.test(text)) errors.push(`${b.id} (บรรทัด ${b.start}): ขาดช่อง "- ฝั่ง:" (ต้องบอกว่าใครทดสอบ: แอดมิน/ลูกค้า/ไรเดอร์/หลายฝั่ง)`)
    if (token === 'OWNER_DECISION') {
      if (!/^- สิ่งที่รอ:/m.test(text)) errors.push(`${b.id} (บรรทัด ${b.start}): งานรอตัดสินต้องมีช่อง "- สิ่งที่รอ:"`)
    } else if (token) {
      if (!/^- ขั้นตอนทดสอบ:/m.test(text)) errors.push(`${b.id} (บรรทัด ${b.start}): ขาดช่อง "- ขั้นตอนทดสอบ:"`)
      if (!/^- ผ่านเมื่อ:/m.test(text)) errors.push(`${b.id} (บรรทัด ${b.start}): ขาดช่อง "- ผ่านเมื่อ:" (เกณฑ์ผ่านที่สังเกตได้จริง)`)
    }
    const nonBlank = b.body.filter((l) => l.trim().length > 0).length
    if (nonBlank > MAX_BLOCK_LINES) {
      errors.push(`${b.id} (บรรทัด ${b.start}): บล็อกยาว ${nonBlank} บรรทัด เกินกำหนด ${MAX_BLOCK_LINES} — ย้ายรายละเอียดไป CHANGELOG เหลือเฉพาะข้อมูลที่ต้องทำต่อ`)
    }
  }

  // ---- สารบัญต้องตรงบล็อกจริง ----
  const blockIds = new Set(blocks.map((b) => b.id))
  const indexSet = new Set(indexIds)
  if (indexIds.length !== indexSet.size) errors.push('สารบัญมีรหัสซ้ำในตาราง')
  for (const id of blockIds) if (!indexSet.has(id)) errors.push(`บล็อก ${id} ไม่มีแถวในสารบัญงานทั้งหมด`)
  for (const id of indexSet) if (!blockIds.has(id)) errors.push(`สารบัญมีแถว ${id} แต่ไม่มีบล็อกจริง (แถวผี)`)

  if (errors.length) {
    console.error('workQueueGuard: FAIL — BMB_WORK_QUEUE.md ผิดกติกาไฟล์นี้:')
    errors.forEach((e) => console.error('  - ' + e))
    process.exit(1)
  }
  console.log(`workQueueGuard: OK — ${blocks.length} บล็อกงาน รหัสไม่ซ้ำ สารบัญตรงบล็อกจริง`)
}

main()
