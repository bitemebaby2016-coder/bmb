// ============================================
// Bite Me Baby — Admin Add-ons Editor
// Visual form builder for products.addons (gated by the browser):
//   - add / remove add-on groups (radio / checkbox / text),
//   - set name, price (+฿), max selections, option list,
//   - R151: ราคาต่อตัวเลือก (option_prices) · เปิด/ปิดกลุ่ม (is_active) ·
//           เลือกโชว์ cross-sell (cross_sell) · เพดาน note (max_len)
// and emits the JSON array shape stored in products.addons by the product form
// (no raw JSON typing anywhere in the admin flow · เพิ่ม/ลบ/แก้ได้เองไม่มีฮาร์ดโค้ด)
// ============================================

export interface AddonDraft {
  id: string
  name: string
  price: number
  type: 'radio' | 'checkbox' | 'text'
  options: string[]
  max_selections: number
  /** R49: ราคาโปรโมชัน (0 = ไม่ใช้โปร) */
  promo_price: number
  /** R49: ต้นทุน/หน่วย — ใช้คำนวณกำไรจริง */
  cost: number
  /** R49: น้ำหนักกำไร (0-100) — เรียง cross-sell เมื่อไม่กรอกต้นทุน */
  margin_weight: number
  /** R151: ราคาต่อหน่วยของแต่ละตัวเลือก (key = ข้อความตัวเลือก · ทับราคากลุ่ม) */
  option_prices: Record<string, number>
  /** R151: เปิดขายกลุ่มนี้ (false = ซ่อนหน้าร้าน + server ไม่คิดราคา) */
  is_active: boolean
  /** R151: โชว์ในแผง cross-sell (default true) */
  cross_sell: boolean
  /** R151: เพดานความยาว note (0 = ไม่จำกัด) */
  max_len: number
  /** ช่วงราคาที่โชว์ที่หัวกลุ่ม (คำนวณจาก option_prices หรือตั้งเอง) */
  price_range_min?: number
  price_range_max?: number
}

export function emptyAddonGroup(): AddonDraft {
  return {
    id: 'ad-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    name: '',
    price: 0,
    type: 'checkbox',
    options: [''],
    max_selections: 1,
    promo_price: 0,
    cost: 0,
    margin_weight: 0,
    option_prices: {},
    is_active: true,
    cross_sell: true,
    max_len: 0,
    price_range_min: undefined,
    price_range_max: undefined,
  }
}

function num(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function optionPriceTable(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const n = num(v)
      if (n > 0) out[String(k)] = n
    }
  }
  return out
}

export function toAddonDrafts(value: unknown): AddonDraft[] {
  const raw: any[] = Array.isArray(value) ? value : []
  return raw.map((a) => {
    const type: AddonDraft['type'] = a?.type === 'text' ? 'text' : (a?.type === 'radio' ? 'radio' : 'checkbox')
    const options: string[] = Array.isArray(a?.options) ? a.options.map(String) : []
    const table = optionPriceTable(a?.option_prices)
    return {
      id: String(a?.id ?? 'ad-' + Math.random().toString(36).slice(2, 8)),
      name: String(a?.name ?? ''),
      price: num(a?.price),
      type,
      options,
      max_selections: Math.max(1, num(a?.max_selections) || 1),
      promo_price: num(a?.promo_price),
      cost: num(a?.cost),
      margin_weight: num(a?.margin_weight),
      option_prices: table,
      is_active: a?.is_active !== false,
      cross_sell: a?.cross_sell !== false,
      max_len: Math.max(0, num(a?.max_len)),
      price_range_min: a?.price_range_min ? num(a?.price_range_min) : undefined,
      price_range_max: a?.price_range_max ? num(a?.price_range_max) : undefined,
    }
  })
}

/** Filter empty rows and map back to the products.addons JSON shape. */
export function addonDraftsToJson(drafts: AddonDraft[]): Array<Omit<AddonDraft, 'promo_price' | 'cost' | 'margin_weight' | 'option_prices' | 'is_active' | 'cross_sell' | 'max_len' | 'price_range_min' | 'price_range_max'> & { promo_price?: number; cost?: number; margin_weight?: number; option_prices?: Record<string, number>; is_active?: boolean; cross_sell?: boolean; max_len?: number; price_range_min?: number; price_range_max?: number }> {
  return drafts
    .filter((d) => d.name.trim() !== '')
    .map((d) => {
      const options = d.options.map((o) => o.trim()).filter((o) => o !== '')
      // R151: เก็บเฉพาะราคาตัวเลือกที่ยังอยู่ในรายการจริง (กันค่าค้างจากตัวเลือกที่ลบแล้ว)
      const optionPrices: Record<string, number> = {}
      for (const o of options) {
        const p = num(d.option_prices?.[o])
        if (p > 0) optionPrices[o] = p
      }
      return {
        id: d.id || ('ad-' + Date.now() + '-' + Math.floor(Math.random() * 1000)),
        name: d.name.trim(),
        price: Number(d.price) || 0,
        type: d.type,
        options,
        max_selections: Math.max(1, Number(d.max_selections) || 1),
        // R49: คงเฉพาะฟิลด์ที่แอดมินกรอก (>0) — JSON สะอาด ไม่รั่วค่า 0 เกินจำเป็น
        ...(Number(d.promo_price) > 0 ? { promo_price: Number(d.promo_price) || 0 } : {}),
        ...(Number(d.cost) > 0 ? { cost: Number(d.cost) || 0 } : {}),
        ...(Number(d.margin_weight) > 0 ? { margin_weight: Number(d.margin_weight) || 0 } : {}),
        // R151: ตัวเลือกราคา/สถานะ/เพดาน note — เก็บเฉพาะค่าที่ต่างจากค่าเริ่มต้น
        ...(Object.keys(optionPrices).length > 0 ? { option_prices: optionPrices } : {}),
        ...(d.is_active === false ? { is_active: false } : {}),
        ...(d.cross_sell === false ? { cross_sell: false } : {}),
        ...(Number(d.max_len) > 0 ? { max_len: Number(d.max_len) } : {}),
        ...(d.price_range_min !== undefined && d.price_range_min > 0 ? { price_range_min: Number(d.price_range_min) } : {}),
        ...(d.price_range_max !== undefined && d.price_range_max > 0 ? { price_range_max: Number(d.price_range_max) } : {}),
      }
    })
}

interface Props {
  value: AddonDraft[]
  onChange: (next: AddonDraft[]) => void
}

export function AddonsEditor({ value, onChange }: Props) {
  const setGroup = (gi: number, patch: Partial<AddonDraft>) => {
    const next = value.map((g, i) => (i === gi ? { ...g, ...patch } : g))
    onChange(next)
  }
  const setOption = (gi: number, oi: number, text: string) => {
    const next = value.map((g, i) => {
      if (i !== gi) return g
      const old = g.options[oi] ?? ''
      const options = g.options.map((o, j) => (j === oi ? text : o))
      // R151: ย้ายราคาของตัวเลือกตามข้อความใหม่ (ไม่ให้ราคาหาย/ติดค้างที่ชื่อเก่า)
      const option_prices = { ...g.option_prices }
      const had = Object.prototype.hasOwnProperty.call(option_prices, old)
      if (had) {
        delete option_prices[old]
        if (text.trim() !== '') option_prices[text] = option_prices[text] ?? 0
        if (!option_prices[text]) delete option_prices[text]
      }
      return { ...g, options, option_prices }
    })
    onChange(next)
  }
  const removeOption = (gi: number, oi: number) => {
    const next = value.map((g, i) => {
      if (i !== gi) return g
      const removed = g.options[oi] ?? ''
      const option_prices = { ...g.option_prices }
      delete option_prices[removed]
      return { ...g, options: g.options.filter((_, j) => j !== oi), option_prices }
    })
    onChange(next)
  }
  const addOption = (gi: number) => {
    const next = value.map((g, i) => (i === gi ? { ...g, options: [...g.options, ''] } : g))
    onChange(next)
  }
  const setOptionPrice = (gi: number, oi: number, price: number) => {
    const next = value.map((g, i) => {
      if (i !== gi) return g
      const opt = (g.options[oi] ?? '').trim()
      if (!opt) return g
      const option_prices = { ...g.option_prices }
      if (price > 0) option_prices[opt] = price
      else delete option_prices[opt]
      return { ...g, option_prices }
    })
    onChange(next)
  }

  // R152: เตือนข้อมูลที่จะทำให้แอดออนใช้งานไม่ได้/หายเงียบตอนบันทึก
  const warnings: string[] = []
  {
    const seenNames = new Set<string>()
    value.forEach((g, i) => {
      const name = g.name.trim()
      const label = name || `กลุ่มที่ ${i + 1}`
      if (!name) warnings.push(`${label}: ยังไม่มีชื่อ (จะไม่ถูกบันทึก)`)
      else if (seenNames.has(name.toLowerCase())) warnings.push(`ชื่อกลุ่มซ้ำ: ${name}`)
      else seenNames.add(name.toLowerCase())
      if (g.type !== 'text') {
        const opts = g.options.map((o) => o.trim()).filter(Boolean)
        if (opts.length === 0) warnings.push(`${label}: ยังไม่มีตัวเลือก (ลูกค้าจะเห็นกลุ่มแต่ไม่มีตัวเลือก)`)
        const dup = opts.filter((o, idx) => opts.findIndex((x) => x.toLowerCase() === o.toLowerCase()) !== idx)
        if (dup.length > 0) warnings.push(`${label}: ตัวเลือกซ้ำ ${Array.from(new Set(dup)).join(', ')}`)
        if (g.max_selections > opts.length && opts.length > 0) {
          warnings.push(`${label}: เลือกได้ ${g.max_selections} อย่าง แต่มีตัวเลือกแค่ ${opts.length}`)
        }
      }
    })
  }

  return (
    <div>
      {warnings.length > 0 && (
        <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800" data-testid="addon-warnings">
          <p className="font-semibold mb-1">⚠️ ข้อควรตรวจก่อนเพิ่มลงตะกร้า</p>
          <ul className="list-disc pl-4 space-y-0.5">
            {warnings.slice(0, 8).map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        </div>
      )}
      <div className="flex items-center justify-between mb-2">
        <h4 className="font-bold text-brand-accent">➕ แอดออน / ตัวเลือกเพิ่มเติม</h4>
        <button
          type="button"
          onClick={() => onChange([...value, emptyAddonGroup()])}
          className="btn btn-outline text-sm"
          data-testid="add-addon-group"
        >
          ➕ เพิ่มกลุ่ม
        </button>
      </div>
      <p className="text-xs text-brand-muted mb-3">
        กลุ่มตัวเลือก (แอดออน) ที่ลูกค้าเลือกได้หน้าร้าน — เพิ่ม/แก้/ลบ/ปิดขาย/ตั้งราคาต่อตัวเลือกได้เอง
        ระบบบันทึกเป็น JSON อัตโนมัติโดยไม่ต้องพิมพ์โค้ดเลย
      </p>
      {value.length === 0 && (
        <p className="text-sm text-brand-muted italic">ยังไม่มีแอดออน — กด "เพิ่มกลุ่ม" เพื่อเริ่ม</p>
      )}

      <div className="space-y-3" data-testid="addon-groups">
        {value.map((group, gi) => (
          <div key={group.id} className="rounded-xl border border-brand-border bg-white p-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-brand-accent mb-1">ชื่อกลุ่ม (เช่น เพิ่มชีส +15฿)</label>
                <input
                  type="text"
                  value={group.name}
                  data-testid="addon-group-name"
                  onChange={(e) => setGroup(gi, { name: e.target.value })}
                  className="input py-1.5 text-sm"
                  placeholder="e.g. Extra cheese / เพิ่มไข่ดาว"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-brand-accent mb-1">ราคา (+฿)</label>
                <input
                  type="number"
                  min={0}
                  value={group.price || ''}
                  data-testid="addon-group-price"
                  onChange={(e) => setGroup(gi, { price: parseFloat(e.target.value) || 0 })}
                  className="input py-1.5 text-sm"
                  placeholder="15"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-brand-accent mb-1">ราคาโปร (฿ · 0 = ไม่ใช้)</label>
                <input
                  type="number"
                  min={0}
                  value={group.promo_price || ''}
                  data-testid="addon-group-promo-price"
                  onChange={(e) => setGroup(gi, { promo_price: parseFloat(e.target.value) || 0 })}
                  className="input py-1.5 text-sm"
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-brand-accent mb-1">ต้นทุน/หน่วย (฿ · คำนวณกำไร)</label>
                <input
                  type="number"
                  min={0}
                  value={group.cost || ''}
                  data-testid="addon-group-cost"
                  onChange={(e) => setGroup(gi, { cost: parseFloat(e.target.value) || 0 })}
                  className="input py-1.5 text-sm"
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-brand-accent mb-1">น้ำหนักกำไร (0-100 · เรียง cross-sell)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={group.margin_weight || ''}
                  data-testid="addon-group-margin-weight"
                  onChange={(e) => setGroup(gi, { margin_weight: parseFloat(e.target.value) || 0 })}
                  className="input py-1.5 text-sm"
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-brand-accent mb-1">ราคาขั้นต่ำในกลุ่ม (฿ · โชว์หน้าร้าน)</label>
                <input
                  type="number"
                  min={0}
                  value={group.price_range_min || ''}
                  data-testid="addon-group-price-min"
                  onChange={(e) => setGroup(gi, { price_range_min: parseFloat(e.target.value) || 0 })}
                  className="input py-1.5 text-sm"
                  placeholder="10"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-brand-accent mb-1">ราคาสูงสุดในกลุ่ม (฿ · โชว์หน้าร้าน)</label>
                <input
                  type="number"
                  min={0}
                  value={group.price_range_max || ''}
                  data-testid="addon-group-price-max"
                  onChange={(e) => setGroup(gi, { price_range_max: parseFloat(e.target.value) || 0 })}
                  className="input py-1.5 text-sm"
                  placeholder="15"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-brand-accent mb-1">เลือกได้กี่อย่าง</label>
                <input
                  type="number"
                  min={1}
                  value={group.max_selections || 1}
                  onChange={(e) => setGroup(gi, { max_selections: parseInt(e.target.value) || 1 })}
                  className="input py-1.5 text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-brand-accent mb-1">ประเภท</label>
                <select
                  value={group.type}
                  onChange={(e) => setGroup(gi, { type: e.target.value as AddonDraft['type'] })}
                  className="input py-1.5 text-sm"
                >
                  <option value="checkbox">Checkbox — เลือกได้หลายอย่าง</option>
                  <option value="radio">Radio — เลือกได้อย่างเดียว</option>
                  <option value="text">Text — กรอกข้อความ</option>
                </select>
              </div>
              {group.type === 'text' && (
                <div>
                  <label className="block text-xs font-medium text-brand-accent mb-1">ความยาวข้อความสูงสุด (0 = ไม่จำกัด)</label>
                  <input
                    type="number"
                    min={0}
                    value={group.max_len || ''}
                    data-testid="addon-group-maxlen"
                    onChange={(e) => setGroup(gi, { max_len: parseInt(e.target.value) || 0 })}
                    className="input py-1.5 text-sm"
                    placeholder="0"
                  />
                </div>
              )}
              <div className="col-span-2 flex items-end gap-4">
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                  <input
                    type="checkbox"
                    data-testid="addon-group-active"
                    checked={group.is_active}
                    onChange={(e) => setGroup(gi, { is_active: e.target.checked })}
                  />
                  เปิดขายกลุ่มนี้
                </label>
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                  <input
                    type="checkbox"
                    data-testid="addon-group-crosssell"
                    checked={group.cross_sell}
                    onChange={(e) => setGroup(gi, { cross_sell: e.target.checked })}
                  />
                  โชว์ใน Cross-sell
                </label>
                <button
                  type="button"
                  onClick={() => onChange(value.filter((_, i) => i !== gi))}
                  className="btn btn-outline text-sm text-red-500 ml-auto"
                >
                  🗑️ ลบกลุ่ม
                </button>
              </div>
            </div>

            {group.type !== 'text' && (
              <div className="mt-2">
                <label className="block text-xs font-medium text-brand-accent mb-1">
                  ตัวเลือก (เช่น ปกติ / ชีสเพิ่ม / ชีสเพิ่ม x2) — ตั้งราคาต่อตัวเลือกได้ (ว่าง = ใช้ราคากลุ่ม)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {group.options.map((opt, oi) => (
                    <div key={oi} className="flex items-center gap-1">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => setOption(gi, oi, e.target.value)}
                        className="input py-1 px-2 text-sm w-32"
                        placeholder={`ตัวเลือก ${oi + 1}`}
                      />
                      <input
                        type="number"
                        min={0}
                        value={group.option_prices?.[opt.trim()] || ''}
                        data-testid="addon-option-price"
                        onChange={(e) => setOptionPrice(gi, oi, parseFloat(e.target.value) || 0)}
                        className="input py-1 px-2 text-sm w-20"
                        placeholder="ราคา"
                        aria-label={`ราคาของตัวเลือก ${opt || oi + 1}`}
                      />
                      <button
                        type="button"
                        onClick={() => removeOption(gi, oi)}
                        className="text-sm text-red-500 hover:underline px-1"
                        aria-label="ลบตัวเลือก"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={() => addOption(gi)} className="btn btn-outline text-xs">
                    + เพิ่มตัวเลือก
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}