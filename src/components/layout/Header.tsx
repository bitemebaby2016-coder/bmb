import { Link, useLocation } from 'react-router-dom'
import { useState, useEffect, Fragment } from 'react'
import { useCartStore } from '@/store/cartStore'
import { useAuthStore } from '@/store/authStore'
import { shouldShowAdminLink } from '@/lib/adminUi'
import { useRiderIdentity } from '@/hooks/useRiderIdentity'
import { NotificationDropdown } from '@/components/notification/NotificationDropdown'
import { AmbientMusicToggle } from '@/components/audio/AmbientMusicToggle'
import { applyTheme, cycleTheme, getTheme, THEME_LABELS, type ThemeName } from '@/lib/theme'
import { scrollMainToTop } from '@/lib/scrollTo'
import { usePlatformConfig } from '@/config/platformConfig'

const MOBILE_NAV_LINKS = [
  { path: '/menu', label: 'เมนู' },
  { path: '/promotions', label: 'โปรโมชั่น' },
  { path: '/vote', label: 'โหวตเมนู' },
  { path: '/random-menu', label: 'สุ่มเมนู' },
]

export function Header() {
  const cartCount = useCartStore((s) => s.getCartCount())
  const customer = useAuthStore((s) => s.customer)
  const role = useAuthStore((s) => s.role)
  const logout = useAuthStore((s) => s.logout)
  const riderIdentity = useRiderIdentity()
  const location = useLocation()
  const { brandName, brandLogoUrl } = usePlatformConfig()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [theme, setTheme] = useState<ThemeName>(() => getTheme())
  // Admin area keeps a slim header: no customer menu links, no hamburger
  // (navigation there = AdminNav sidebar/drawer only — single nav set).
  const isAdminArea = location.pathname.startsWith('/admin')

  function handleCycleTheme() {
    const next = cycleTheme(theme)
    setTheme(next)
    applyTheme(next)
  }

  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  // R54 (Owner 2026-11-20 "กดออกแล้วไม่ออกไปเข้าระบบใหม่จริง"): เดิม logout() ไม่ถูก await
  // → supabase.auth.signOut() ยังไม่เสร็จก่อน window.location ยิง → session ค้างทั้ง
  // localStorage/server กลับมา login เจอ session เดิม = ไม่เปิดฟอร์มให้เข้าใหม่
  // await ให้เสร็จจริง (A4: logout clear store แม้ signOut throw) แล้วพาไป /login เสมอ
  async function handleLogout() {
    try {
      await logout()
    } finally {
      window.location.href = '/login'
    }
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false)
  }

  // L-3 (N-4 #3): จิ้มลิงก์บนหน้าที่เป็นหน้าปัจจุบันอยู่แล้ว → ไม่มี navigate → Layout ไม่ scroll
  // → ต้องเลื่อนขึ้นบนเองไม่งั้น "จิ้มแล้วนิ่ง" (ต่างหน้า = pathname เปลี่ยน → Layout จัดการเอง)
  const scrollIfSamePath = (path: string) => {
    if (location.pathname === path) scrollMainToTop()
  }

  return (
    <Fragment>
      <header className="relative z-50 bg-brand-surface border-b border-brand-border glass-surface">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
        {/* R55 (Owner 2026-11-02): "ถ้าเคยล็อกอินอยู่แล้ว กดหน้าแรกหรือกดโลโก้ให้ส่งไปที่/shop เลย
            ไม่ต้องไปแลนดิ้งโฮมใหม่" — guest คงไป / (landing) เดิม */}
        <Link to={customer ? '/shop' : '/'} className="flex items-center gap-2 min-w-0 shrink" data-testid="header-logo-link">
          <img src={brandLogoUrl} alt={brandName} width={40} height={40} className="rounded-lg object-cover shrink-0" />
          <span className="font-display font-bold text-brand-accent text-xl truncate">{brandName}</span>
        </Link>

        {!isAdminArea && (
          <nav className="hidden md:flex items-center gap-6">
            <Link to="/menu" onClick={() => scrollIfSamePath('/menu')} className="text-brand-accent hover:text-brand-primary transition-colors font-medium">เมนู</Link>
            <Link to="/promotions" onClick={() => scrollIfSamePath('/promotions')} className="text-brand-accent hover:text-brand-primary transition-colors font-medium">โปรโมชั่น</Link>
            <Link to="/vote" onClick={() => scrollIfSamePath('/vote')} className="text-brand-accent hover:text-brand-primary transition-colors font-medium">โหวตเมนู</Link>
            <Link to="/random-menu" onClick={() => scrollIfSamePath('/random-menu')} className="text-brand-accent hover:text-brand-primary transition-colors font-medium">สุ่มเมนู</Link>
          </nav>
        )}

        {/* UXSWEEP P0-1c: gap-3 เดิม + ปุ่ม 44px (P1-4) ดันคลัสเตอร์ขวาล้นจอ 6px ที่ 390px
            (โลโก้ถูกดันออกนอกจอซ้าย) → gap-2 คืน 24px ให้โลโก้แสดงได้โดยปุ่มยัง 44px ครบ */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCycleTheme}
            className="w-11 h-11 flex items-center justify-center shrink-0 rounded-lg border border-brand-border text-brand-muted hover:text-brand-primary hover:bg-brand-bg transition-colors text-sm"
            aria-label={`เปลี่ยนธีม (ปัจจุบัน: ${THEME_LABELS[theme]})`}
            title={`ธีมปัจจุบัน: ${THEME_LABELS[theme]} — คลิกเพื่อเปลี่ยน`}
            data-testid="theme-toggle"
          >
            <span className="sr-only">ธีม: {THEME_LABELS[theme]}</span>
            {theme === 'light' ? '☀️' : theme === 'graphite' ? '🎭' : '🌙'}
          </button>
          <AmbientMusicToggle />
          {customer ? (
        <div className="flex items-center gap-2 md:gap-3 shrink-0">
              <NotificationDropdown />
              {shouldShowAdminLink(role, customer.email) && (
                <Link to="/admin" className="text-brand-primary font-medium hover:underline inline-flex items-center min-h-[44px] px-1">Admin</Link>
              )}
              <div className="w-9 h-9 bg-brand-secondary rounded-full flex items-center justify-center text-brand-accent font-bold">
                {customer.name?.charAt(0) || 'U'}
              </div>
              <button onClick={handleLogout} className="text-brand-muted hover:text-brand-primary text-sm px-3">ออก</button>
            </div>
          ) : (
            <Link to="/login" className="text-brand-primary font-medium hover:underline inline-flex items-center min-h-[44px] px-1">เข้าสู่ระบบ</Link>
          )}

          <Link to="/cart" className="relative p-2 min-w-[44px] min-h-[44px] flex items-center justify-center" aria-label={`ตะกร้าสินค้า${cartCount > 0 ? ` ${cartCount} รายการ` : ''}`}>
            <svg className="w-6 h-6 text-brand-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-brand-primary text-white text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold">
                {cartCount}
              </span>
            )}
          </Link>

          {/* Mobile Hamburger Button */}
          {!isAdminArea && (
          <button
            type="button"
            className="md:hidden p-2 w-11 h-11 flex items-center justify-center rounded-lg text-brand-accent hover:bg-brand-bg transition-colors"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="เปิดเมนู"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-menu-drawer"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          )}
        </div>
      </div>
    </header>

      {/* Mobile Menu Drawer */}
      {(mobileMenuOpen && !isAdminArea) && (
        <div className="md:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="mobile-menu-title" id="mobile-menu-drawer">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 transition-opacity"
            onClick={closeMobileMenu}
            aria-hidden="true"
          />
          {/* Drawer Panel */}
          <div className="fixed top-0 right-0 bottom-0 w-full max-w-sm bg-brand-surface shadow-xl flex flex-col animate-slide-in-right">
            <div className="flex items-center justify-between px-4 py-3 border-b border-brand-border">
              <h2 id="mobile-menu-title" className="font-display font-bold text-brand-accent text-lg">เมนูหลัก</h2>
              <button
                type="button"
                className="p-2 w-11 h-11 flex items-center justify-center rounded-lg text-brand-muted hover:bg-brand-bg transition-colors"
                onClick={closeMobileMenu}
                aria-label="ปิดเมนู"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <nav className="flex-1 py-4 px-4 overflow-y-auto">
              <ul className="space-y-2" role="list">
                {MOBILE_NAV_LINKS.map((link) => (
                  <li key={link.path}>
                    <Link
                      to={link.path}
                      onClick={() => { closeMobileMenu(); scrollIfSamePath(link.path) }}
                      className={`flex items-center px-3 py-3 rounded-xl font-medium transition-colors ${
                        location.pathname === link.path
                          ? 'bg-brand-primary text-white'
                          : 'text-brand-accent hover:bg-brand-bg'
                      }`}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>

              {/* User Actions in Mobile Menu */}
              <div className="mt-6 pt-4 border-t border-brand-border space-y-2">
                {customer ? (
                  <>
                    {shouldShowAdminLink(role, customer.email) && (
                      <Link
                        to="/admin"
                        onClick={closeMobileMenu}
                        className="flex items-center px-3 py-3 rounded-xl font-medium text-brand-primary hover:bg-brand-bg transition-colors"
                      >
                        🛠️ Admin Dashboard
                      </Link>
                    )}
                    <Link
                      to="/orders"
                      onClick={closeMobileMenu}
                      className="flex items-center px-3 py-3 rounded-xl font-medium text-brand-accent hover:bg-brand-bg transition-colors"
                    >
                      📦 ออเดอร์ของฉัน
                    </Link>
                    {/* ADDENDUM: ทางเข้า Rider Portal — แสดงเฉพาะบัญชีที่แอดมินผูก
                        ไรเดอร์แล้ว (server-verified ผ่าน driver_login) ผู้ใช้ทั่วไปไม่เห็น */}
                    {riderIdentity.driver && (
                      <Link
                        to="/rider"
                        onClick={closeMobileMenu}
                        className="flex items-center px-3 py-3 rounded-xl font-medium text-brand-primary hover:bg-brand-bg transition-colors"
                        data-testid="nav-rider-entry"
                      >
                        🛵 งานจัดส่งของฉัน (ไรเดอร์)
                      </Link>
                    )}
                    <Link
                      to="/profile"
                      onClick={closeMobileMenu}
                      className="flex items-center px-3 py-3 rounded-xl font-medium text-brand-accent hover:bg-brand-bg transition-colors"
                    >
                      👤 บัญชีผู้ใช้
                    </Link>
                    <button
                      onClick={() => { closeMobileMenu(); void handleLogout() }}
                      className="flex items-center w-full px-3 py-3 rounded-xl font-medium text-brand-danger hover:bg-brand-danger-light transition-colors text-left"
                    >
                      🚪 ออกจากระบบ
                    </button>
                  </>
                ) : (
                  <Link
                    to="/login"
                    onClick={closeMobileMenu}
                    className="flex items-center px-3 py-3 rounded-xl font-medium text-brand-primary hover:bg-brand-bg transition-colors"
                  >
                    🔑 เข้าสู่ระบบ / สมัครสมาชิก
                  </Link>
                )}
              </div>
            </nav>

            {/* Cart Shortcut in Mobile Menu */}
            <Link
              to="/cart"
              onClick={closeMobileMenu}
              className="mx-4 mb-4 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-primary text-white font-bold hover:bg-brand-primary-dark transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <span>ตะกร้าสินค้า</span>
              {cartCount > 0 && (
                <span className="bg-white/20 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold">
                  {cartCount}
                </span>
              )}
            </Link>
          </div>
        </div>
      )}
      </Fragment>
  )
}
