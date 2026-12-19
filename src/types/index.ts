// ============================================
// Core Types
// ============================================

export type PromoStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'expired';
export type PromoTrigger = 'code' | 'automatic' | 'manual_apply';
export type PromoType = 'fixed_discount' | 'percentage_discount' | 'free_shipping' | 'spend_threshold' | 'buy_x_get_y' | 'combo' | 'loyalty' | 'referral' | 'birthday' | 'flash_sale' | 'round_based';

export type OrderStatus = 'pending' | 'confirmed' | 'preparing' | 'ready_for_dispatch' | 'dispatched' | 'in_transit' | 'arrived' | 'delivered' | 'cancelled' | 'failed';
export type DeliveryMethod = 'self_delivery' | 'grab_rider' | 'linemen_rider' | 'foodpanda_rider';
export type PaymentStatus = 'pending' | 'paid' | 'refund' | 'partially_refunded';
export type PaymentMethod = 'promptpay_qr' | 'credit_card' | 'cash_on_delivery';
export type RoundPeriod = 'morning' | 'midday' | 'evening';

// ============================================
// Product & Menu Types
// ============================================

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  category_id: string;
  image_url: string;
  is_available: boolean;
  is_featured: boolean;
  is_preorder: boolean;           // DEPRECATED alias (migration 023): one-way mirror of available_preorder
  available_same_day?: boolean;   // ✅ migration 023 — canonical mode column (server gate authority)
  available_preorder?: boolean;   // ✅ migration 023 — canonical mode column (server gate authority)
  prep_minutes: number;
  sort_order: number;
  delivery_round_id?: string;     // ✅ v3.1: Delivery round ID (สำหรับ pre-order)
  scheduled_date?: string;        // ✅ v3.1: Scheduled delivery date (สำหรับ pre-order)
  stock?: number;                 // migration 012 — display stock (not authoritative capacity)
  rating?: number;                // migration 012 — display rating (1–5)
  review_count?: number;          // migration 012 — display review count
  addons?: ProductAddon[];        // migration 016 — add-ons (server-priced)
  archived?: boolean;             // migration 055 — soft archive (CAT-D04=B); archived → server rejects orders
  // ✅ migration 170 (Owner 2026-10-29): ต้นทุนต่อหน่วยสำหรับ Gross Margin / Net Profit
  cogs?: number;                  // ต้นทุนวัตถุดิบ/หน่วย (แอดมินกรอกเอง)
  packaging_cost?: number;        // ค่าแพ็กเกจจิ้ง/หน่วย
  other_unit_cost?: number;       // ต้นทุนอื่น/หน่วย (ค่าแรง/ค่าไฟ)
  unit_cost?: number;             // generated = cogs + packaging_cost + other_unit_cost
  branch_id?: string;             // TEN-07: which branch this product belongs to (global = null)
  created_at: string;
  /** R80 (Owner 2026-11-20): true = แอดมินต้องการให้เมนูนี้แสดงเป็น Floating Ad บนหน้าแรก (โคลนข้อมูลตรง ไม่ได้จาก popular auto-select) */
  is_floating_ad?: boolean;
}

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
  menu_section_id?: string | null; // migration 055 — section this category belongs to (Menu → Section → Category)
  archived?: boolean;              // migration 055 — soft archive
  /** migration 185 — สวิตช์แอดมิน per-category (default true = แถวเดิมไม่กระทบ) */
  allow_same_day?: boolean;        // เปิดรับโหมด SAME_DAY
  allow_pre_order?: boolean;       // เปิดรับโหมด PRE_ORDER
}

// migration 055 (CAT-01) — Menu → Section level (tenant-owned catalog, TEN-D01=A)
export interface MenuSection {
  id: string;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductAddon {
  id: string;
  product_id: string;
  name: string;
  price: number;
  type: 'radio' | 'checkbox' | 'text';
  options: string[];
  max_selections: number;
  /** R49 (Admin ตั้ง): ราคาโปรโมชันแอดออน — >0 = ใช้โปรนี้แทน price (server compute_addons_price อ่านเอง) */
  promo_price?: number;
  /** R49 (Admin ตั้ง): ต้นทุนแอดออนต่อหน่วย — ใช้คำนวณ margin จริง (Profit Weight) */
  cost?: number;
  /** R151 (Admin ตั้ง): ราคา/หน่วยของ "แต่ละตัวเลือก" — key = ข้อความตัวเลือก (ทับราคากลุ่ม) */
  option_prices?: Record<string, number>;
  /** R151 (Admin ตั้ง): false = ปิดขายชั่วคราว (ไม่โชว์หน้าร้าน / server ไม่คิดราคา) */
  is_active?: boolean;
  /** R151 (Admin ตั้ง): false = ไม่โชว์ในแผง cross-sell (default true) */
  cross_sell?: boolean;
  /** R151 (Admin ตั้ง): เพดานความยาวข้อความสำหรับ type=text (0/ไม่ตั้ง = ไม่จำกัด) */
  max_len?: number;
  /** R49 (Admin ตั้ง): น้ำหนักกำไร (คะแนน 0-100) สำหรับเรียง cross-sell เมื่อไม่กรอกต้นทุน */
  margin_weight?: number;
  /** ลำดับการแสดงของกลุ่มแอดออนในเมนูนี้ (มาจาก product_addon_groups.sort_order) */
  sort_order?: number;
  /** ช่วงราคาที่แอดมินตั้งให้โชว์ที่หัวกลุ่ม (คำนวณอัตโนมัติจาก option_prices หรือตั้งเองได้) */
  price_range_min?: number;
  price_range_max?: number;
}

// ============================================
// R154: Add-on Library (Relational, Option A)
// แหล่งกว้าง (authoring) = ตาราง addon_groups/addons/product_addon_groups
// แหล่งราคารันไทม์ = products.addons (JSON snapshot ที่ compose เขียนเท่านั้น)
// ============================================

/** R154: ตัวเลือกในกลุ่มแอดออน (library) — price เป็นราคาต่อตัวเลือก (ทับราคากลุ่มเมื่อ compose) */
export interface AddonOption {
  id: string;
  addon_group_id: string;
  tenant_id: string;
  name: string;
  price: number;
  promo_price?: number;
  cost?: number;
  margin_weight?: number;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

/** R154: กลุ่มแอดออนในคลัง (library) — canonical ของ id/name/price/type + ค่าที่ compose ไปใส่ JSON */
export interface AddonGroup {
  id: string;
  tenant_id: string;
  name: string;
  type: 'radio' | 'checkbox' | 'text';
  price: number;
  max_selections: number;
  promo_price?: number;
  cost?: number;
  margin_weight?: number;
  cross_sell?: boolean;
  max_len?: number;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

/** R154: ลิงก์เมนู↔กลุ่มแอดออน (library) — max_selection > 0 = override ค่ากลุ่ม, -1 = ใช้ค่ากลุ่ม */
export interface ProductAddonLink {
  product_id: string;
  addon_group_id: string;
  tenant_id: string;
  is_required?: boolean;
  min_selection?: number;
  max_selection: number;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

/** R151: รูป customizations ของ order_items จริง (ราคาที่แสดง = display · ราคาคิดเงิน server คิดใหม่) */
export interface OrderItemCustomizations {
  addOns?: Array<{ addonId?: string; addonName?: string; selections?: string[]; note?: string }>;
  /** R51: หมายเหตุรายเมนูถึงร้าน (พิมพ์ช่อง NOTICE / คิวครัว 📝) */
  notice?: string;
  /** server เขียนตอน create order (compute_addons_price) — ใช้พิมพ์ใบเสร็จ */
  addOnTotal?: number;
  [key: string]: unknown;
}

// ============================================
// Order Types
// ============================================

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  delivery_round_id: string;
  status: OrderStatus;
  delivery_method: DeliveryMethod;
  pickup_latitude: number;
  pickup_longitude: number;
  dropoff_latitude: number;
  dropoff_longitude: number;
  dropoff_detail: string;
  is_outside_self_zone: boolean;
  subtotal: number;
  delivery_fee: number;
  service_fee: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  special_instructions: string;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  customizations: OrderItemCustomizations;
  special_request: string;
  item_total: number;
}

export interface DeliveryRound {
  id: string;
  round_key: RoundPeriod;         // TypeScript property (DB column: 'name')
  display_name: string;
  cutoff_time: string;
  delivery_start: string;
  delivery_end: string;
  max_capacity: number;
  current_count: number;
  date: string;                   // TypeScript property (DB column: 'scheduled_date')
  status: string;
  branch_id: string;              // TEN-07: FK to branches(id) — round belongs to a branch
  tenant_id: string;              // TEN-02: FK to tenants(id)
  // Note: Supabase returns DB column names as object keys:
  // - 'scheduled_date' (not 'date')
  // - 'name' (not 'round_key')
  // Access via: data.scheduled_date, data.name
}

// ============================================
// TEN-07: Branch / Store / Location Types
// ============================================

export interface Branch {
  id: string;                     // 'branch-{tenant_slug}-{code}'
  tenant_id: string;              // FK to tenants(id)
  code: string;                   // unique per tenant: 'main', 'sukhumvit', 'rangsit'
  name: string;                   // 'Bite Me Baby Sukhumvit'
  slug: string;                   // 'sukhumvit'
  display_name: string | null;
  address_line1: string;
  address_line2: string | null;
  city: string;
  province: string;
  postal_code: string | null;
  country: string;
  latitude: number;
  longitude: number;
  service_radius_km: number;
  kitchen_latitude: number | null;
  kitchen_longitude: number | null;
  operating_hours: {
    open: string;
    close: string;
    timezone?: string;
    exceptions?: Array<{ date: string; open: string; close: string; closed: boolean }>;
  };
  status: 'active' | 'inactive' | 'maintenance';
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface BranchForm {
  code: string;
  name: string;
  slug: string;
  display_name?: string;
  address_line1: string;
  address_line2?: string;
  city?: string;
  province?: string;
  postal_code?: string;
  country?: string;
  latitude: number;
  longitude: number;
  service_radius_km?: number;
  kitchen_latitude?: number;
  kitchen_longitude?: number;
  operating_hours?: Branch['operating_hours'];
  is_default?: boolean;
}

// ============================================
// Customer Types
// ============================================

export interface Customer {
  /**
   * Auth user ที่เป็นเจ้าของบัญชีนี้
   * `null` = "orphan row" — ข้อมูลลูกค้าที่ไม่มีบัญชีผูก (ข้อมูลย้ายมาก่อนมีระบบ login)
   *
   * สำคัญ: **ห้ามสมมติว่ามีค่า** ทุกจุดที่อ่านต้องยอมรับ null
   * RLS `customers_own_read` ใช้ `user_id = auth.uid()` → แถว null
   * "มองไม่เห็น" สำหรับ user ทั่วไป (ไม่รั่ว, ไม่ error, เห็นเฉพาะ admin)
   *
   * Guest Checkout (P2) สร้าง account phone-keyed แล้วผูก user_id เสมอ
   * ดังนั้นแขกใหม่จะ "ไม่มีทาง" ได้แถวนี้ — เป็นของยุคก่อนระบบเท่านั้น
   */
  user_id?: string | null;
  id: string;
  email: string;
  phone: string;
  name: string;
  line_id: string;
  default_latitude: number;
  default_longitude: number;
  default_address_detail: string;
  loyalty_points: number;
  total_orders: number;
  total_spent: number;
  created_at: string;
  updated_at: string;
  /** วันเกิด YYYY-MM-DD (เก็บวัน/เดือน สำหรับ CRM อวยพร — m192 · nullable = ยังไม่กรอก) */
  birthday?: string | null;
  /** ยินยอมรับข้อความ CRM in-app (m193 · default false = ไม่รับ) */
  crm_consent?: boolean;
}

export interface CustomerAddress {
  id: string;
  customer_id: string;
  label: string;
  name: string;
  phone: string;
  latitude: number;
  longitude: number;
  detail: string;
  is_default: boolean;
}

// ============================================
// Promotion Types
// ============================================

export interface Promotion {
  id: string;
  name: string;
  description: string;
  type: PromoType;
  status: PromoStatus;
  trigger: PromoTrigger;
  discount_value: number;
  max_discount_cap?: number;
  min_cart_total: number;
  usage_limit?: number;
  current_uses: number;
  max_uses_per_user: number;
  valid_from: string;
  valid_until?: string;
  is_stackable: boolean;
  priority: number;
}

export interface UserCoupon {
  id: string;
  code: string;
  promotion_id: string;
  uses_remaining: number;
  expires_at?: string;
  is_active: boolean;
}

export interface ComboSet {
  id: string;
  name: string;
  description: string;
  image_url: string;
  original_price: number;
  combo_price: number;
  max_quantity_per_order: number;
  is_available: boolean;
  valid_from: string;
  valid_until: string;
}

export interface ComboSetItem {
  id: string;
  combo_set_id: string;
  product_id: string;
  quantity: number;
}

// ============================================
// Review & Rating Types
// ============================================

export interface Review {
  id: string;
  order_id: string;
  customer_id: string;
  product_id: string;
  rating: number; // 1-5
  comment: string;
  images: string[];
  created_at: string;
  updated_at: string;
}

export interface MenuVote {
  id: string;
  product_id: string;
  customer_id: string;
  vote_type: 'upvote' | 'downvote' | 'favorite';
  created_at: string;
}

export interface MenuPoll {
  id: string;
  title: string;
  description: string;
  options: PollOption[];
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  total_votes: number;
}

export interface PollOption {
  id: string;
  poll_id: string;
  product_id: string;
  name: string;
  image_url: string;
  vote_count: number;
}

// ============================================
// Random Menu Types
// ============================================

export interface RandomMenuDraw {
  id: string;
  customer_id: string;
  selected_product_id: string;
  discount_code: string;
  used: boolean;
  created_at: string;
}

// ============================================
// Rewards & Points Types
// ============================================

export interface LoyaltyPoint {
  id: string;
  user_id: string;
  points: number;
  points_type: 'earned' | 'redeemed' | 'expired';
  source: string;
  order_id?: string;
  expires_at?: string;
  is_used: boolean;
  created_at: string;
}

export interface RewardRedemption {
  id: string;
  user_id: string;
  points_used: number;
  reward_type: string;
  reward_value: string;
  redeemed_at: string;
  status: 'pending' | 'completed' | 'cancelled';
}

// ============================================
// Share & Viral Types
// ============================================

export interface Referral {
  id: string;
  referrer_user_id: string;
  referred_user_id: string;
  referrer_reward: number;
  referred_reward: number;
  status: 'pending' | 'completed' | 'expired';
  referred_order_id?: string;
  created_at: string;
  completed_at?: string;
}

export interface ShareEvent {
  id: string;
  user_id: string;
  platform: 'line' | 'facebook' | 'twitter' | 'whatsapp' | 'copy_link';
  content_type: 'menu' | 'order' | 'promotion' | 'profile';
  content_id: string;
  created_at: string;
}

export interface ViralActivity {
  id: string;
  name: string;
  type: 'daily_challenge' | 'streak' | 'leaderboard' | 'spin_wheel' | 'badge';
  description: string;
  points_reward: number;
  is_active: boolean;
  starts_at: string;
  ends_at?: string;
  metadata: Record<string, any>;
}

export interface ViralActivityProgress {
  id: string;
  user_id: string;
  activity_id: string;
  progress: number;
  target: number;
  completed: boolean;
  completed_at?: string;
}

// ============================================
// Inventory & Ingredient Types (NEW!)
// ============================================

export type InventoryStatus = 'in_stock' | 'low_stock' | 'out_of_stock' | 'critical';
export type IngredientUnit = 'kg' | 'g' | 'liter' | 'ml' | 'piece' | 'dozen' | 'pack' | 'bunch';

export interface Ingredient {
  id: string;
  name: string;
  category: string; // 'protein', 'vegetable', 'carbohydrate', 'sauce', 'seasoning', 'beverage', 'other'
  unit: IngredientUnit;
  current_stock: number;
  min_stock: number; // reorder point
  max_stock: number; // max capacity
  unit_price: number;
  supplier_name: string;
  supplier_phone: string;
  last_restocked_at: string;
  next_expected_date?: string;
  expiration_date?: string;
  status: InventoryStatus;
  image_url?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface IngredientUsage {
  id: string;
  ingredient_id: string;
  product_id: string;
  quantity_per_unit: number; // how much ingredient per product unit
  last_updated_at: string;
}

export interface InventoryTransaction {
  id: string;
  ingredient_id: string;
  type: 'in' | 'out' | 'adjustment' | 'waste';
  quantity: number;
  reason: string;
  reference_type: 'order' | 'purchase' | 'manual' | 'waste' | 'adjustment';
  reference_id?: string;
  performed_by: string;
  performed_at: string;
}

export interface ReorderAlert {
  id: string;
  ingredient_id: string;
  ingredient_name: string;
  current_stock: number;
  min_stock: number;
  recommended_quantity: number;
  estimated_cost: number;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  generated_at: string;
  is_resolved: boolean;
  resolved_at?: string;
}

// ============================================
// Supplier & Supplier Product Types (Phase 1)
// ============================================

export interface Supplier {
  id: string;
  name: string;
  code: string;
  contact_name?: string;
  phone?: string;
  email?: string;
  address?: string;
  payment_terms_days: number;
  lead_time_days: number;
  is_active: boolean;
  tenant_id?: string;
  branch_id?: string;
  created_at: string;
  updated_at: string;
}

export interface SupplierForm {
  id?: string;
  name: string;
  code?: string;
  contact_name?: string;
  phone?: string;
  email?: string;
  address?: string;
  payment_terms_days?: number;
  lead_time_days?: number;
  is_active?: boolean;
  tenant_id?: string;
  branch_id?: string;
}

export interface SupplierProduct {
  id: string;
  supplier_id: string;
  ingredient_id: string;
  supplier_sku?: string;
  supplier_name?: string;
  purchase_unit: string;
  use_unit: string;
  conversion_factor: number;
  
  // Three Price States — Owner Decision B4
  last_committed_price?: number;      // PO approved (committed)
  last_realized_price?: number;       // GRN posted (realized)
  last_approved_price?: number;       // Admin approved for costing
  
  last_committed_at?: string;
  last_realized_at?: string;
  last_approved_at?: string;
  
  last_purchase_date?: string;
  min_order_qty: number;
  lead_time_days: number;
  is_preferred: boolean;
  is_active: boolean;
  tenant_id?: string;
  branch_id?: string;
  created_at: string;
  updated_at: string;
  
  // Joined relations (optional, for admin UI)
  supplier?: Supplier;
  ingredient?: Ingredient;
}

export interface SupplierProductForm {
  id?: string;
  supplier_id: string;
  ingredient_id: string;
  supplier_sku?: string;
  supplier_name?: string;
  purchase_unit: string;
  use_unit: string;
  conversion_factor?: number;
  last_committed_price?: number;
  last_realized_price?: number;
  last_approved_price?: number;
  min_order_qty?: number;
  lead_time_days?: number;
  is_preferred?: boolean;
  is_active?: boolean;
  tenant_id?: string;
  branch_id?: string;
}

// Extended Ingredient with new Phase 1 fields
export interface Ingredient {
  id: string;
  name: string;
  category: string; // 'protein', 'vegetable', 'carbohydrate', 'sauce', 'seasoning', 'beverage', 'other'
  unit: IngredientUnit;                    // Legacy: same as use_unit
  current_stock: number;
  min_stock: number; // reorder point
  max_stock: number; // max capacity
  unit_price: number;                       // LEGACY: retained for backward compat
  supplier_name: string;
  supplier_phone: string;
  last_restocked_at: string;
  next_expected_date?: string;
  expiration_date?: string;
  status: InventoryStatus;
  image_url?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
  
  // Phase 1: New fields (Owner Decisions B1, B2, B3)
  supplier_id?: string;                     // FK to suppliers table
  prep_yield_factor: number;                // Ingredient prep yield (e.g., 0.85 for veg trim)
  prep_waste_pct: number;                   // Ingredient prep waste %
  purchase_unit?: string;                   // Unit when purchasing (e.g., carton)
  use_unit?: string;                        // Unit used in recipes (base unit)
  conversion_factor: number;                // use_units per 1 purchase_unit
  package_size?: number;                    // Units per package
  gross_weight?: number;                    // kg per package
  net_weight?: number;                      // kg per package (net)
  wavg_cost?: number;                       // Perpetual Moving Weighted Average per use_unit
  last_purchase_price?: number;             // Last GRN realized landed cost per use_unit
  last_approved_price?: number;             // Last admin-approved price for costing
}

export interface PurchaseOrder {
  id: string;
  supplier_name: string;
  supplier_phone: string;
  items: PurchaseOrderItem[];
  total_amount: number;
  status: 'draft' | 'pending' | 'ordered' | 'received' | 'cancelled';
  expected_date: string;
  actual_date?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderItem {
  id: string;
  purchase_order_id: string;
  ingredient_id: string;
  ingredient_name: string;
  quantity: number;
  unit: IngredientUnit;
  unit_price: number;
  total_price: number;
  received_quantity?: number;
}

// ============================================
// Purchase Order Types (Phase 2 WP2 — DB-backed, migration 219/224)
// Named distinctly from the legacy PurchaseOrder/PurchaseOrderItem above
// (legacy UI types kept for backward compat; WP2 uses the schema 219 shape).
// ============================================

export type POStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'ordered'
  | 'partially_received'
  | 'completed'
  | 'cancelled'
  | 'rejected'
  | 'closed';

export interface PurchaseOrderHeader {
  id: string;
  po_number: string;
  supplier_id: string;
  status: POStatus;
  order_date: string;
  expected_date?: string | null;
  requested_by?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  subtotal: number;
  discount_amount: number;
  shipping_amount: number;
  tax_amount: number;
  total_amount: number;
  notes?: string | null;
  attachments?: unknown;
  tenant_id?: string | null;
  branch_id?: string | null;
  version: number;
  parent_po_id?: string | null;
  revision_reason?: string | null;
  revision_number?: number | null;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderLine {
  id: string;
  po_id: string;
  supplier_product_id: string;
  ingredient_id: string;
  ordered_qty: number;
  received_qty: number;
  purchase_unit: string;
  use_unit: string;
  conversion_factor: number;
  unit_price: number;
  line_discount: number;
  line_total: number;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderLineForm {
  supplier_product_id: string;
  ordered_qty: number;
  unit_price?: number;
  line_discount?: number;
  notes?: string;
}

export interface PurchaseOrderForm {
  supplier_id: string;
  lines: PurchaseOrderLineForm[];
  expected_date?: string | null;
  shipping_amount?: number;
  discount_amount?: number;
  tax_amount?: number;
  notes?: string | null;
  tenant_id?: string | null;
  branch_id?: string | null;
}

export interface PurchaseOrderWithLines extends PurchaseOrderHeader {
  lines: PurchaseOrderLine[];
}

// ============================================
// Goods Receipt (GRN) Types (Phase 2 WP4 — DB-backed, migration 220/225)
// ============================================

export type GRNStatus = 'draft' | 'submitted' | 'approved' | 'posted' | 'rejected' | 'cancelled' | 'reversed';

export interface GoodsReceipt {
  id: string;
  grn_number: string;
  po_id: string;
  supplier_id: string;
  status: GRNStatus;
  receipt_date: string;
  received_by?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  posted_by?: string | null;
  posted_at?: string | null;
  reversal_of?: string | null;
  idempotency_key?: string | null;
  idempotency_payload_hash?: string | null;
  notes?: string | null;
  attachments?: unknown;
  tenant_id?: string | null;
  branch_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GoodsReceiptLine {
  id: string;
  grn_id: string;
  po_line_id: string;
  supplier_product_id: string;
  ingredient_id: string;
  received_qty: number;
  accepted_qty: number;
  rejected_qty: number;
  purchase_unit: string;
  use_unit: string;
  conversion_factor: number;
  actual_unit_price: number;
  line_discount: number;
  shipping_allocated: number;
  tax_treatment?: 'recoverable' | 'non_recoverable' | 'exempt' | null;
  tax_amount: number;
  lot_number?: string | null;
  expiry_date?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GRNLineForm {
  po_line_id: string;
  received_qty: number;
  accepted_qty?: number;
  rejected_qty?: number;
  actual_unit_price?: number;
  line_discount?: number;
  shipping_allocated?: number;
  tax_treatment?: 'recoverable' | 'non_recoverable' | 'exempt';
  tax_amount?: number;
  lot_number?: string;
  expiry_date?: string;
  notes?: string;
}

export interface GRNForm {
  po_id: string;
  lines: GRNLineForm[];
  receipt_date?: string | null;
  notes?: string | null;
}

export interface GoodsReceiptWithLines extends GoodsReceipt {
  lines: GoodsReceiptLine[];
}

// ============================================
// Price History + Dashboard Types (Phase 2 WP7/WP8 — read APIs, migration 227/228)
// ============================================

export type PriceType = 'quoted' | 'committed' | 'realized' | 'landed' | 'approved' | 'correction';

export interface PurchasePriceHistory {
  id: number;
  supplier_id: string;
  supplier_product_id: string;
  ingredient_id: string;
  po_id?: string | null;
  po_line_id?: string | null;
  grn_id?: string | null;
  grn_line_id?: string | null;
  price_type: PriceType;
  purchase_unit: string;
  use_unit: string;
  conversion_factor: number;
  ordered_qty?: number | null;
  received_qty?: number | null;
  unit_price: number;
  price_per_use_unit: number;
  discount_allocated?: number | null;
  shipping_allocated?: number | null;
  tax_treatment?: 'recoverable' | 'non_recoverable' | 'exempt' | null;
  landed_cost?: number | null;
  effective_date: string;
  approval_status?: 'pending' | 'approved' | 'rejected' | null;
  source_user?: string | null;
  source_document?: string | null;
  tenant_id?: string | null;
  branch_id?: string | null;
  created_at: string;
}

export interface PODashboard {
  po_counts: Record<string, number> | null;
  grn_pending: number;
  total_spend: number;
  outstanding_qty: number;
  pos_needing_action: Array<{
    po_id: string;
    po_number: string;
    supplier: string;
    status: string;
    expected_date?: string | null;
    outstanding: number;
  }> | null;
  grns_awaiting_approval: Array<{
    grn_id: string;
    grn_number: string;
    po_number: string;
    supplier: string;
    receipt_date: string;
  }> | null;
  top_suppliers: Array<{
    supplier_id: string;
    supplier_name: string;
    total_spend: number;
  }> | null;
}

// ============================================
// Notification Types
// ============================================

export type NotificationType = 'order_status' | 'promo' | 'reminder' | 'inventory_alert' | 'achievement' | 'system';

// Event-based notification triggers for automation
export type NotificationEventType = 
  | 'order_placed'
  | 'order_confirmed'
  | 'order_preparing'
  | 'order_ready_for_dispatch'
  | 'order_dispatched'
  | 'order_delivered'
  | 'payment_confirmed'
  | 'payment_pending'
  | 'low_stock_alert'
  | 'promotion_expired'
  | 'referral_awarded'
  | 'loyalty_points_earned'
  | 'system_announcement';

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: NotificationType;
  data: Record<string, any>;
  channel: 'push' | 'email' | 'sms' | 'line' | 'in_app';
  is_read: boolean;
  sent_at: string;
  read_at?: string;
  created_at: string;
}

// ============================================
// Delivery Zone Types
// ============================================

export interface ServiceZone {
  id: string;
  shop_name: string;
  shop_address: string;
  shop_lat: number;
  shop_lng: number;
  self_delivery_radius_km: number;
  rider_overlay_min_km: number;
  rider_overlay_max_km: number;
  min_order_amount: number;
  self_delivery_fee: number;
  is_open: boolean;
  opening_time: string;
  closing_time: string;
}

export interface DeliveryZone {
  id: string;
  name: string;
  min_distance_km: number;
  max_distance_km: number;
  fee: number;
  is_active: boolean;
  branch_id: string;              // TEN-07: FK to branches(id) — zone belongs to a branch
  tenant_id: string;              // TEN-02: FK to tenants(id)
  created_at: string;
  updated_at: string;
}

// ============================================
// Business Settings Types (TEN-04 + TEN-07)
// ============================================

export interface BusinessSettingsRow {
  key: string;
  value: Record<string, any>;
  tenant_id: string;              // TEN-04: FK to tenants(id)
  branch_id: string | null;       // TEN-07: FK to branches(id) — NULL = tenant default, non-NULL = branch override
  created_at: string;
  updated_at: string;
}

export type BusinessSettingsKey = 
  | 'kitchen_location'
  | 'delivery_policy'
  | 'hours'
  | 'operating_hours'
  | 'order_policy';

export interface KitchenLocation {
  latitude: number;
  longitude: number;
  address: string;
}

export interface DeliveryPolicy {
  radius_km: number;
  currency: string;
  min_order: number;
}

export interface HoursSettings {
  open: string;
  close: string;
}

export interface OperatingHours {
  open: string;
  close: string;
  timezone: string;
  exceptions?: Array<{ date: string; open: string; close: string; closed: boolean }>;
}

export interface OrderPolicy {
  pre_order_lead_days: number;
  max_pre_order_days: number;
  // 148 (Owner 2026-10-24): same_day_cutoff_minutes ถูกลบ — SAME_DAY ไม่มีปิดรอบใด ๆ
}

// ============================================
// Profile Types (TEN-02 + TEN-07)
// ============================================

export interface Profile {
  id: string;                     // UUID from auth.users
  email: string | null;
  phone: string | null;
  name: string | null;
  role: 'customer' | 'admin' | 'tenant_admin' | 'branch_staff';
  is_active: boolean;
  avatar_url: string;
  tenant_id: string | null;       // TEN-02: FK to tenants(id) — nullable for customers
  branch_id: string | null;       // TEN-07: FK to branches(id) — set for branch_staff role
  is_platform: boolean;           // TEN-02: platform admin flag (single user)
  created_at: string;
  updated_at: string;
}

// ============================================
// AI & SEO Types
// ============================================

export interface AIParsedOrder {
  items: Array<{
    productId: string;
    name: string;
    quantity: number;
    customizations?: Record<string, string | string[]>;
  }>;
  deliveryAddress: {
    detail: string;
    latitude: number;
    longitude: number;
  };
  round?: RoundPeriod;
  specialInstructions?: string;
}

export interface DailyReport {
  date: string;
  total_revenue: number;
  total_orders: number;
  average_order_value: number;
  new_customers: number;
  returning_customers: number;
  top_products: Array<{ name: string; quantity: number; revenue: number }>;
  round_summary: Array<{ round: RoundPeriod; orders: number; revenue: number }>;
  low_stock_items: string[];
  insights: string[];
  generated_at: string;
}

export interface SEOMeta {
  title: string;
  description: string;
  keywords: string[];
  ogImage: string;
  url?: string;                 // canonical path (e.g. '/menu') for hreflang/canonical
  ogLocale?: string;
  schema: Record<string, any>;
}

// ============================================
// AI Chat Types
// ============================================

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

// ============================================
// UI Component Types
// ============================================

export type OrderMode = 'same-day' | 'pre-order';

export type AvailabilityState =
  | 'available'
  | 'limited'
  | 'sold_out'
  | 'temporarily_unavailable'
  | 'store_closed'
  | 'delivery_unavailable';

// ============================================
// Social Proof Review Feed Types (UI v4.0)
// @see docs/COMPONENT_SPEC_UI.md §12 CustomerReviewCard + Glassmorphism Spec
// ============================================

export type SocialProofSource = 'facebook' | 'grabfood' | 'website';

export interface SocialProofReview {
  id: string;
  customerName: string;
  rating: number;              // 1-5 (curated integers — whole stars for 3D rating)
  comment: string;             // real review copy from Facebook / GrabFood
  source: SocialProofSource;
  sourceLabel: string;         // e.g. "Facebook", "GrabFood"
  dateLabel: string;           // e.g. "2 สัปดาห์ที่แล้ว"
  foodName: string;            // อะไรของร้านที่ลูกค้าสั่ง
  productId: string;           // deep link → real product (products.id)
  /** R54 (Owner "รูปประกอบรีวิวหาย"): ภาพอาหารจริงสำหับพื้หลังการ์ด — ตกแต่งเท่านั้น ไม่ผูก deep link */
  image?: string;
}

export interface MenuHighlightClip {
  id: string;
  title: string;
  subtitle?: string;
  videoUrl: string;            // mp4/webm — short clip only (max 2 clips, see video policy)
  posterUrl?: string;          // WebP poster (lazy)
}

// ============================================
// Mascot "น้อง Bite" — Pose System (Mascot Asset System v1.0)
// @see docs/COMPONENT_SPEC_UI.md §18 Mascot Asset System (Scale & Placement Guide)
// ============================================

export type MascotPose =
  | 'greeting'  // ถือถาดอาหาร / กวักมือทักทาย — Hero Banner Header / Splash
  | 'heart'     // Mini Heart — Customer Review Cards (มุมการ์ดรีวิว)
  | 'thumbsup'  // การันตีความอร่อย — Featured Menu Badges (asset: bite_badge_thumbsup_approval)
  | 'running'   // ถือกล่องอาหาร / วิ่งส่งของ — Delivery Round Cards / Tracking
  | 'pointing'  // ชี้ไปที่ปุ่ม — Call-to-Action Buttons
  | 'peeking'   // โผล่มาจากมุมการ์ด — Glassmorphism Overlay Cards
  | 'thinking'  // ถือลูกเต๋า 3D ครุ่นคิด — Random Menu Feature
  | 'empty'     // หน้าหงอย / จานว่าง — Empty Cart / Sold Out State
  | 'bye'       // โบกมือลา / ขอบคุณ — Delivery Complete / Payment Success
  // 🆕 Asset Set 2026-09-20 (เจ้าของร้านอัปโหลด 3D ชุดใหม่)
  | 'award'     // ถ้วยรางวัล — Rewards / Loyalty
  | 'cooking'   // ทำอาหาร — Kitchen / Batch Production
  | 'eating'    // กินอาหาร — Review / Social Proof
  | 'feedback'  // ฟีดแบ็ก — Review Forms
  | 'menu'      // ถือเมนู — Menu Page
  | 'ready'     // พร้อมเสิร์ฟ — Ready for Pickup
  | 'recommend' // แนะนำเมนู — AI Recommendation / Bite Hero
  | 'reviewing' // อ่านรีวิว — Review Carousel
  | 'shopping'  // ถือตะกร้า — Cart / Add-ons
  | 'success'   // ชนะ/สำเร็จ — Payment Success / Vote Success
  | 'vote'      // โหวต — Pre-order Voting
  | 'waiting'  // รอคิว — Order Tracking (waiting states)
  | 'sad'      // เศร้า — Order failed / payment failed
  | 'closed';  // ปิดร้าน — Store closed banner
                // (asset: /assets/mascot/bite_good bye.webp — ตัดสินใจ 2026-09-17)

export type MascotSize = 'sm' | 'md' | 'lg' | 'fluid'

export interface FoodMenuCardProps {
  product: Product;
  category?: ProductCategory;
  mode: OrderMode;
  availability: AvailabilityState;
  studioImageUrl?: string;
  onSameDayOrder: (payload: SameDayOrderPayload) => void;
  onPreOrder: (payload: PreOrderPayload) => void;
}

export interface SameDayOrderPayload {
  productId: string;
  quantity: number;
  timestamp: string;
  availabilitySnapshot: {
    isAvailable: boolean;
    engineState: AvailabilityState;
    source: string;
    snapshotAt: string;
  };
}

export interface PreOrderPayload {
  productId: string;
  quantity: number;
  deliveryRoundId: string;
  scheduledDate: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  /** R151: คล้าย order_items.customizations (addOns nested + notice + addOnTotal) */
  customizations: OrderItemCustomizations;
  subtotal: number;
}

export interface CartState {
  items: CartItem[];
  couponCode: string;
  appliedPromotion: Promotion | null;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
}

export interface UIConfig {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bgColor: string;
  textColor: string;
  fontFamily: string;
  borderRadius: string;
  shadow: string;
}

export const UI_CONFIG: UIConfig = {
  primaryColor: '#FF5E1E',    // ส้มหลัก (Bite Me Baby brand)
  secondaryColor: '#FBBF24',  // เหลือง (secondary)
  accentColor: '#92400E',     // น้ำตาลเข้ม (text/accents)
  bgColor: '#FFF7ED',         // Cream/Beige background
  textColor: '#1C1917',       // Dark text
  fontFamily: "'Nunito', 'Quicksand', sans-serif",
  borderRadius: '16px',
  shadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)'
}
// ============================================
// HOME UI/UX v5 — Data Contracts (View Model)
// Mock providers feed these → real provider (Supabase/Admin) later WITHOUT UI change.
// ============================================

export type HomeMode = 'same-day' | 'pre-order'

export interface HomeProduct {
  id: string
  name: string
  image: string
  price: number
  description: string
  category_id: string
  categoryName?: string
  categoryIcon?: string
  mode: HomeMode
  availability: AvailabilityState
  stock?: number
  badge?: string
  rating?: number
  reviewCount?: number
  cta: string
  scheduledDate?: string // pre-order only
}

export interface HomeReview {
  id: string
  displayName: string
  rating: number
  text: string
  source: 'grabfood' | 'facebook' | 'website'
  sourceLabel: string
  dateLabel: string
  image?: string
  relatedProduct?: Product
  relatedProductName?: string
  visible: boolean
}

export interface HomePromotion {
  id: string
  title: string
  description: string
  image?: string
  coupon?: string
  expiry?: string
  eligibility?: string
  cta: string
}

export interface StoreStatus {
  isOpen: boolean
  state: 'open' | 'same_day_closed' | 'preorder_only' | 'closed'
  currentRoundLabel?: string
  cutoff?: string
  deliveryWindowLabel?: string
  capacityPct?: number
  message: string
  /** สายพรีออเดอร์ (Owner 2026-10-25): รอบถัดไปที่ยังสั่งได้/ปิดรอบที่ตั้งไว้ — แยกจากสายเซมเดย์ */
  preOrderLine?: string
  /** R44/R52 (Owner 2026-11-01): บรรทัดสถานะขนส่งเซมเดย์ (เนื้อหา — หัวข้ออยู่ฝั่ง strip) — ในหน้าต่างส่ง "จัดส่งทันทีหลังปรุงเสร็จ" · ยังไม่ถึงรอบ "เริ่มส่ง HH:MM AM" · ปิด = "ปิดรับแล้ว" */
  sameDayLine?: string
  /** R16 (Owner 2026-10-28): สีสถานะรายสาย — เปิด-ปิดแยกกันจริงเซมเดย์/พรีออเดอร์ (ห้ามเดาจาก isOpen) */
  sameDayOpen?: boolean
  preOrderOpen?: boolean
  /** SYNC (Owner 2026-10-26): เวลาปิดร้านจาก business_settings.hours (เช่น '20:00') — โชว์แทนคำว่า "ปิดร้าน" เฉย ๆ */
  hoursClose?: string
  /** N-2 (Owner 2026-11-05): เวลาเปิดร้านจาก business_settings.hours (เช่น '08:00') — ใช้สร้างบรรทัด "เริ่มส่ง (HH:MM–HH:MM)" */
  hoursOpen?: string
}

export interface QuickAction {
  id: string
  label: string
  icon: string
  to: string
  mascotPose?: MascotPose
}

export interface BiteMessage {
  greeting: string
  statusLine: string
  recommendLabel: string
  quickActions: QuickAction[]
}

export interface BiteContext {
  storeStatus: StoreStatus
  sameDayCount: number
  preOrderCount: number
}

// ============================================
// CAT-04: Multi-Branch Catalog & Review Types
// ============================================

/** Branch-level product override (migration 092) */
export interface ProductBranchOverride {
  id: string
  product_id: string
  branch_id: string
  is_available_override: boolean
  out_of_stock: boolean
  out_of_stock_reason: 'sold_out' | 'paused_for_branch' | 'supply_issue' | 'seasonal' | null
  branch_sort_order: number
  created_at: string
  updated_at: string
}

/** Verified customer review from orders table (migration 093) */
export interface VerifiedCustomerReview {
  id: string
  order_number: string | null
  product_id: string
  product_name_display: string | null
  customer_id: string
  customer_name: string
  rating: number
  comment: string
  branch_id: string | null
  is_verified: true // always true — comes from actual purchase
  created_at: string
  // R88 (m199): คิวอนุมัติรีวิว — pending = ยังไม่ขึ้นเว็บ · approved = สาธารณะเห็น · rejected = ถูกปัดตก
  status?: 'pending' | 'approved' | 'rejected'
  reply?: string | null // R88: คำตอบจากร้าน (แอดมินตอบ)
  replied_at?: string | null
}

/** Admin portfolio item (migration 094, extended 201 for theater carousel) */
export interface AdminPortfolioItem {
  id: string
  title: string
  description: string | null
  image_url: string
  media_asset_id: string | null
  display_order: number
  is_active: boolean
  created_at: string
  updated_at: string
  // Theater carousel fields (migration 201)
  product_id: string | null
  is_theater_carousel: boolean
  theater_caption: string | null
}

/** Homepage configuration settings (admin-configurable catalog display) */
export interface HomepageConfig {
  show_same_day_carousel: boolean
  show_preorder_carousel: boolean
  show_drinks_section: boolean
  show_snacks_section: boolean
  show_reviews_carousel: boolean
  show_promotions: boolean
  same_day_max_items: number
  preorder_max_items: number
  featured_category_ids?: string[] // categories to highlight on homepage
  home_hero_text?: string
}

/** Floating Ad configuration (admin-configurable overlay cards on /shop) */
// R143 (Owner 2026-11-29): + 'ai' = ภาพที่ AI เจนทุกหมวด (ai-generated/menu|studio|promo|festival + รูต)
// เลือกใส่การ์ดได้จาก "ทุกแหล่ง" ผ่าน FloatingAdTab (เหมือน promotion/post/product/menu)
export type FloatingAdSourceType = 'promotion' | 'post' | 'product' | 'menu' | 'ai'

export interface FloatingAdSourceConfig {
  enabled: boolean
  maxItems: number
}

export interface FloatingAdItem {
  id: string
  type: FloatingAdSourceType
  title?: string
  description?: string
  image?: string
  order: number
  enabled: boolean
  /** R215: ขนาดมาสคอตประกอบบนรูป (% ของความสูงช่องรูป 12–80) — ไม่ระบุ = 46% เดิม */
  mascotSizePct?: number
  /** R215: ตำแหน่งมาสคอต 0=ขวาล่าง 1=ซ้ายล่าง 2=ขวาบน 3=ซ้ายบน — ไม่ระบุ = สลับตามลำดับโพสเดิม */
  mascotPos?: number
}

export interface FloatingAdConfig {
  enabled: boolean
  maxCount: number
  backgroundImage?: string
  sources: {
    promotions: FloatingAdSourceConfig
    posts: FloatingAdSourceConfig
    products: FloatingAdSourceConfig
    /** R143: คลังภาพ AI เจนทุกหมวด (optional — config เก่าที่ไม่มีค่านี้ = ใช้ default) */
    ai?: FloatingAdSourceConfig
  }
  items?: FloatingAdItem[]
}

