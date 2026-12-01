import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore, fetchProfileRole, describeLoginError, restoreProfileAddress } from '@/store/authStore'
import { showToast } from '@/components/ui/ToastContainer'
import { sendPasswordReset } from '@/lib/authRecovery'
// P3 — Facebook Login
import { signInWithFacebook, signInWithSocial, consumeSocialCallbackError, describeSocialError, readSocialNext } from '@/lib/socialLogin'
// P4 — Passkey / WebAuthn
import { signInWithPasskey, describePasskeyError, isPasskeySupported } from '@/lib/passkeyLogin'
import { writeAuditLog } from '@/lib/auditLog'
import { MascotBadge } from '@/components/MascotBadge'
import { supabase } from '@/lib/supabase'

// R132 — อ่าน error code จริงจาก FunctionsHttpError (supabase-js ไม่วาง body ไว้ใน data)
//   ไม่แสดง error code ดิบให้ลูกค้าเห็น — แปลงเป็นข้อความไทย + เหตุผลที่เข้าใจได้
async function readFunctionErrorCode(fnError: unknown): Promise<string> {
  const ctx = (fnError as { context?: Response } | null)?.context
  if (ctx && typeof ctx.json === 'function') {
    try {
      const j = await ctx.json()
      return String((j as { error?: string; message?: string })?.error || (j as { message?: string })?.message || '')
    } catch { /* body ไม่ใช่ JSON */ }
  }
  return ''
}

function describeOtpSendError(code: string): string {
  if (code === 'ERR_RATE_LIMITED') return 'ขอรหัสบ่อยเกินไป — กรุณารอสักครู่แล้วกด "ส่งรหัสใหม่"'
  if (code === 'ERR_SMS_SEND_FAILED') return 'ส่ง SMS ไม่สำเร็จ — กด "ส่งรหัสใหม่" ได้เลย (ถ้าไม่ถึงให้ลองอีกครั้ง)'
  if (code === 'ERR_OTP_STORE_FAILED') return 'ระบบยังไม่พร้อมสร้างรหัส — กรุณากด "ส่งรหัสใหม่"'
  if (code === 'ERR_INVALID_PHONE') return 'เบอร์โทรไม่ถูกต้อง — กรุณากรอก 0XXXXXXXXX'
  if (code === 'ERR_NOT_CONFIGURED') return 'ระบบส่ง SMS ยังไม่พร้อม — กรุณาแจ้งผู้ดูแล'
  if (code === 'ERR_INVALID_PURPOSE') return 'ระบบยังไม่รองรับการส่งรหัสนี้ — กรุณาแจ้งผู้ดูแล'
  return 'ส่งรหัส OTP ไม่สำเร็จ — กรุณากด "ส่งรหัสใหม่" หรือลองอีกครั้ง'
}

function describeOtpVerifyError(code: string): string {
  if (code === 'ERR_OTP_INVALID') return 'รหัส OTP ไม่ถูกต้อง — กรุณากรอกรหัส 6 หลักที่ได้รับทาง SMS'
  if (code === 'ERR_OTP_EXPIRED') return 'รหัส OTP หมดอายุแล้ว — กรุณากด "ส่งรหัสใหม่"'
  if (code === 'ERR_OTP_ALREADY_USED') return 'รหัสนี้ถูกใช้ไปแล้ว — กรุณากด "ส่งรหัสใหม่"'
  if (code === 'ERR_OTP_TOO_MANY_TRIES') return 'กรอกรหัสผิดบ่อยเกินไป — กรุณารอสักครู่แล้วขอรหัสใหม่'
  if (code === 'ERR_OTP_NOT_FOUND') return 'ไม่พบรหัสที่ขอไว้ — กรุณากด "ส่งรหัสใหม่"'
  if (code === 'ERR_RATE_LIMITED') return 'พยายามมากเกินไป — กรุณารอสักครู่'
  return 'ยืนยัน OTP ไม่สำเร็จ — กรุณาลองใหม่อีกครั้ง'
}

export function LoginPage() {
  const navigate = useNavigate()
  const routerLocation = useLocation()
  // Launch-closure (case B/D): กลับไปหน้าที่ผู้ใช้ตั้งใจ (ProtectedRoute/Checkout ส่งมา)
  // ไม่ถือ '/' ว่าเป็นปลายทางที่ตั้งใจ — ให้ fallback ไป /shop แทน
  const rawReturnTo =
    (routerLocation.state as { from?: string } | null)?.from ||
    readSocialNext() ||
    null
  const returnTo = rawReturnTo && rawReturnTo !== '/' ? rawReturnTo : null
  const login = useAuthStore((s) => s.login)
  const loginByPhone = useAuthStore((s) => s.loginByPhone)
  const loginByLocation = useAuthStore((s) => s.loginByLocation)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const isInitializing = useAuthStore((s) => s.isInitializing)
  // R54 (Owner 2026-11-20): เพิ่ม 'phone' = เบอร์โทร + รหัสผ่าน (ของเก่า authStore.loginByPhone)
  const [mode, setMode] = useState<'email' | 'phone'>('email')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // เบอร์สำหรับแท็บเบอร์โทร/รหัสผ่าน (แยกจาก qPhone ของเข้าสู่ระบบด่วน)
  const [pPhone, setPPhone] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [error, setError] = useState('')
  // R130 — OTP สำหรับเบอร์โทร + รหัสผ่าน
  const [phoneOtpSent, setPhoneOtpSent] = useState(false)
  const [phoneOtpCode, setPhoneOtpCode] = useState('')
  const [isSendingPhoneOtp, setIsSendingPhoneOtp] = useState(false)
  const [phoneOtpMasked, setPhoneOtpMasked] = useState('')
  // R132 — ปุ่มส่งซ้ำ + ตัวนับ 30 วินาที (กัน rate limit 3 ครั้ง/10 นาที)
  const [phoneOtpResendAt, setPhoneOtpResendAt] = useState(0)
  const [phoneOtpNow, setPhoneOtpNow] = useState(() => Date.now())
  useEffect(() => {
    if (!phoneOtpResendAt) return
    const t = setInterval(() => setPhoneOtpNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [phoneOtpResendAt])
  const phoneOtpResendSec = Math.max(0, Math.ceil((phoneOtpResendAt - phoneOtpNow) / 1000))

  // P1 / SF-04 — ลืมรหัสผ่าน (ไม่มีในระบบมาก่อน 2026-10-12)
  const [isForgot, setIsForgot] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [isSendingReset, setIsSendingReset] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  // Launch-closure (case A): มี session อยู่แล้ว → ไม่ต้องเห็นฟอร์ม login ซ้ำ
  // (รอ isInitializing เสร็จก่อนกัน redirect ผิดจังหวะตอน restore session)
  useEffect(() => {
    if (!isInitializing && isAuthenticated) {
      // R25 (Owner): เคยล็อกอินแล้ว → เข้า /shop เลย (เดิมไป '/' = หน้า TalkToBite)
      navigate(returnTo || '/shop', { replace: true })
    }
  }, [isInitializing, isAuthenticated, returnTo, navigate])

  // P3 — จับ error จาก OAuth callback (Facebook) แล้วแปลเป็นภาษาไทย
  // (เกิดขึ้นตอน user กด "ยกเลิก" หรือ Facebook ปฏิเสธสิทธิ์)
  useEffect(() => {
    const code = consumeSocialCallbackError()
    if (code) setError(describeSocialError(code))
  }, [])

  // Redirect after login based on DB role + กลับหน้าที่ผู้ใช้ตั้งใจ (case B/D)
  async function finishLogin(userLabel: string) {
    const role = await fetchProfileRole()
    // case D: คืนข้อความที่อยู่ที่บันทึกไว้ในโปรไฟล์ (best-effort, ไม่บล็อก login)
    void restoreProfileAddress()
    writeAuditLog({
      action: 'user_login',
      entity_type: 'user',
      entity_id: userLabel,
      description: userLabel + ' - login success',
    })
    showToast('เข้าสู่ระบบสำเร็จ!', 'success')
    // A3 (R21): returnTo (case B/D — deep-link ที่ถูกเด้งมา login) มาก่อนเสมอ
    // เดิมบังคับ admin ไป /admin เสมอจน deep-link ของแอดมินเช่น /admin/orders?tab=x หาย
    navigate(returnTo || (role === 'admin' ? '/admin' : '/shop'), { replace: true })
  }

  // P1 / SF-04 — ส่งลิงก์ตั้งรหัสผ่านใหม่ (กัน enumeration: ตอบสำเร็จเสมอถ้าอีเมลไม่มีในระบบ)
  async function handleSendReset(e: React.FormEvent) {
    e.preventDefault()
    if (isSendingReset) return
    setIsSendingReset(true)
    setError('')
    const res = await sendPasswordReset(forgotEmail)
    setIsSendingReset(false)
    if (!res.ok) {
      setError('ส่งลิงก์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง')
      return
    }
    setResetSent(true)
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setIsLoading(true)
    setError('')

    try {
      // P0-2: login through Supabase Auth (not localStorage users)
      const ok = await login(email, password)
      if (!ok) {
        // Show the REAL reason (email not confirmed / wrong password / rate limit)
        // instead of a blanket "Invalid email or password".
        setError(describeLoginError(useAuthStore.getState().lastLoginError))
        setIsLoading(false)
        return
      }
      await finishLogin(email)
    } catch (err) {
      console.error('Login error:', err)
      setError('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง')
    } finally {
      setIsLoading(false)
    }
  }

  // R54 — เข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน (authStore.loginByPhone — ของเก่าที่เปิดใช้จริง)
  // หมายเหตุ: loginByPhone ไม่ตั้ง lastLoginError → แสดงข้อความสงวนของหน้าเอง (ครอบ wrong password
  // /ยังไม่มีบัญชี-ยังไม่เคยตั้งรหัสผ่าน)
  async function handlePhoneLogin(e: React.FormEvent) {
    e.preventDefault()
    setIsLoading(true)
    setError('')
    try {
      const ok = await loginByPhone(pPhone.trim(), password)
      if (!ok) {
        setError('เบอร์โทรศัพท์หรือรหัสผ่านไม่ถูกต้อง — หรือเบอร์นี้ยังไม่มีรหัสผ่าน (สมัครผ่านเข้าสู่ระบบด่วน)')
        setIsLoading(false)
        return
      }
      await finishLogin('phone:' + pPhone.trim())
    } catch (err) {
      console.error('Phone login error:', err)
      setError('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง')
    } finally {
      setIsLoading(false)
    }
  }

  // R130 — ส่ง OTP สำหรับเบอร์โทร (ใช้ otp-send EF เหมือนกับ quick login)
  // R132 — อ่าน error code จริงจาก response (ไม่กลืนเป็น generic) + ตั้งตัวนับส่งซ้ำ 30 วินาที
  async function handleSendPhoneOtp(e: React.FormEvent) {
    e.preventDefault()
    if (isSendingPhoneOtp) return
    setError('')
    setIsSendingPhoneOtp(true)
    try {
      const { data, error: fnError } = await supabase.functions.invoke('otp-send', {
        body: { phone: pPhone, purpose: 'phone_login' },
      })
      setIsSendingPhoneOtp(false)
      if (fnError) {
        const code = await readFunctionErrorCode(fnError)
        setError(describeOtpSendError(code))
        return
      }
      if (data?.error) {
        setError(describeOtpSendError(String(data.error)))
        return
      }
      setPhoneOtpSent(true)
      setPhoneOtpMasked(data?.masked_phone || '')
      setPhoneOtpResendAt(Date.now() + 30_000)
      setPhoneOtpNow(Date.now())
      showToast('ส่งรหัสยืนยันทาง SMS แล้ว', 'success')
    } catch {
      setIsSendingPhoneOtp(false)
      setError('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง')
    }
  }

  // R130 — ยืนยัน OTP สำหรับเบอร์โทร
  async function handleVerifyPhoneOtp(e: React.FormEvent) {
    e.preventDefault()
    if (!phoneOtpCode.trim() || phoneOtpCode.length !== 6) {
      setError('กรุณากรอกรหัส OTP 6 หลัก')
      return
    }
    setIsLoading(true)
    setError('')
    try {
      // ตรวจ OTP ผ่าน otp-verify EF
      const { data, error: fnError } = await supabase.functions.invoke('otp-verify', {
        body: { phone: pPhone, code: phoneOtpCode, purpose: 'phone_login' },
      })
      if (fnError || !data?.ok) {
        const code = fnError ? await readFunctionErrorCode(fnError) : String(data?.error || '')
        setError(describeOtpVerifyError(code))
        setIsLoading(false)
        return
      }
      // OTP ผ่านแล้ว → ล็อกอินด้วย loginByPhone
      const ok = await loginByPhone(pPhone.trim(), password)
      if (!ok) {
        setError('เบอร์โทรศัพท์หรือรหัสผ่านไม่ถูกต้อง')
        setIsLoading(false)
        return
      }
      await finishLogin('phone:' + pPhone.trim())
    } catch (err) {
      console.error('Phone OTP verify error:', err)
      setError('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง')
    } finally {
      setIsLoading(false)
    }
  }

return (
    <div className="min-h-screen bg-brand-bg flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="mb-4 flex justify-center">
            <MascotBadge pose="greeting" size="lg" alt="น้อง Bite ต้อนรับ" loading="eager" />
          </div>
          <h1 className="text-4xl font-bold text-brand-accent font-display">Bite Me Baby</h1>
          <p className="text-brand-muted mt-2">More than just delicious food</p>
        </div>

        {/* Mode switch: email login or phone login */}
        <div className="card bg-brand-surface">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-brand-surface mb-4">
            <button
              type="button"
              onClick={() => { setMode('email'); setError('') }}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg ${mode === 'email' ? 'bg-brand-primary text-white' : 'bg-white/60 text-brand-accent'}`}
            >
              📧 อีเมล
            </button>
            <button
              type="button"
              onClick={() => { setMode('phone'); setError('') }}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg ${mode === 'phone' ? 'bg-brand-primary text-white' : 'bg-white/60 text-brand-accent'}`}
            >
              📱 เบอร์โทร
            </button>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4">
              {error}
            </div>
          )}

          {mode === 'email' && isForgot ? (
            <form onSubmit={handleSendReset} className="space-y-4">
              <div className="text-sm font-semibold text-brand-accent">ลืมรหัสผ่าน</div>
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                  {error}
                </div>
              )}
              {resetSent ? (
                <>
                  <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg text-sm">
                    ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลของคุณแล้ว (ถ้าอีเมลมีบัญชีอยู่ในระบบ)
                    กรุณาตรวจสอบกล่องจดหมาย — ลิงก์มีอายุจำกัด
                  </div>
                  <button
                    type="button"
                    onClick={() => { setIsForgot(false); setResetSent(false); setError('') }}
                    className="btn btn-outline w-full"
                  >
                    กลับไปเข้าสู่ระบบ
                  </button>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-medium text-brand-accent mb-2">อีเมล</label>
                    <input
                      type="email"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      className="input"
                      placeholder="your@email.com"
                      required
                      autoFocus
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSendingReset}
                    className={`btn btn-primary w-full ${isSendingReset ? 'btn-disabled' : ''}`}
                  >
                    {isSendingReset ? 'กำลังส่ง…' : 'ส่งลิงก์ตั้งรหัสผ่านใหม่'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsForgot(false); setError('') }}
                    className="btn btn-outline w-full"
                  >
                    กลับไปเข้าสู่ระบบ
                  </button>
                </>
              )}
            </form>
          ) : mode === 'email' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-brand-accent mb-2">อีเมล</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input"
                  placeholder="your@email.com"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-brand-accent mb-2">รหัสผ่าน</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input"
                  placeholder="••••••••"
                  required
                />
                <div className="text-right mt-2">
                  <button
                    type="button"
                    onClick={() => { setIsForgot(true); setError('') }}
                    className="text-sm text-brand-primary hover:underline"
                  >
                    ลืมรหัสผ่าน?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className={`btn btn-primary w-full ${isLoading ? 'btn-disabled' : ''}`}
              >
                {isLoading ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
              </button>
            </form>
          ) : (
            <form onSubmit={phoneOtpSent ? handleVerifyPhoneOtp : handlePhoneLogin} className="space-y-4">
              <div className="rounded-lg bg-brand-bg border border-brand-border p-3 text-xs text-brand-muted">
                เข้าสู่ระบบด้วยเบอร์โทร + รหัสผ่าน — สำหรับเบอร์ที่เคยตั้งรหัสผ่านไว้ในระบบ
                {!phoneOtpSent && ' (ต้องยืนยันเบอร์ด้วย OTP ก่อน)'}
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-accent mb-2">เบอร์โทรศัพท์</label>
                <input
                  type="tel"
                  value={pPhone}
                  onChange={(e) => setPPhone(e.target.value)}
                  className="input"
                  placeholder="เช่น 0812345678"
                  required
                  autoFocus
                  disabled={phoneOtpSent}
                />
              </div>
              {!phoneOtpSent && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-brand-accent mb-2">รหัสผ่าน</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="input"
                      placeholder="••••••••"
                      required
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={(e) => void handleSendPhoneOtp(e)}
                      disabled={isSendingPhoneOtp || pPhone.trim().length < 9 || !password}
                      className={`btn btn-outline btn-sm ${isSendingPhoneOtp ? 'btn-disabled' : ''}`}
                    >
                      {isSendingPhoneOtp ? 'กำลังส่ง…' : 'ส่งรหัส OTP'}
                    </button>
                  </div>
                </>
              )}
              {phoneOtpSent && (
                <>
                  <div className="rounded-lg bg-green-50 border border-green-200 p-3 text-xs text-green-700">
                    <div>ส่งรหัสยืนยันไปที่ {phoneOtpMasked || 'เบอร์ของคุณ'} แล้ว — กรุณากรอกรหัส 6 หลัก</div>
                    {/* R132 — ปุ่มส่งซ้ำ + ตัวนับ (กัน rate limit) */}
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={(e) => void handleSendPhoneOtp(e)}
                        disabled={isSendingPhoneOtp || phoneOtpResendSec > 0}
                        className={`btn btn-outline btn-sm ${isSendingPhoneOtp || phoneOtpResendSec > 0 ? 'btn-disabled' : ''}`}
                        data-testid="phone-otp-resend"
                      >
                        {isSendingPhoneOtp
                          ? 'กำลังส่ง…'
                          : phoneOtpResendSec > 0
                            ? `ส่งรหัสใหม่ (${phoneOtpResendSec})`
                            : 'ส่งรหัสใหม่'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneOtpSent(false)
                          setPhoneOtpCode('')
                          setPhoneOtpResendAt(0)
                          setError('')
                        }}
                        className="btn btn-outline btn-sm"
                      >
                        เปลี่ยนเบอร์
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-brand-accent mb-2">รหัส OTP</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={phoneOtpCode}
                      onChange={(e) => setPhoneOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="input tracking-[0.4em]"
                      placeholder="000000"
                      maxLength={6}
                      required
                      autoFocus
                      data-testid="phone-otp-input"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className={`btn btn-primary w-full ${isLoading ? 'btn-disabled' : ''}`}
                  >
                    {isLoading ? 'กำลังยืนยัน…' : 'ยืนยันและเข้าสู่ระบบ'}
                  </button>
                </>
              )}
            </form>
          )}

          <div className="mt-6 text-center">
            <p className="text-brand-muted text-sm">
              ยังไม่มีบัญชี?{' '}
              {/* Login context restoration (PRE-OPENING): ส่งต่อ returnTo ไปหน้าสมัครด้วย —
                  ไม่งั้น register → login จะลืมหน้าที่ผู้ใช้ตั้งใจ (ตก Landing ไม่จำเป็น) */}
              <Link
                to="/register"
                state={returnTo ? { from: returnTo } : undefined}
                className="text-brand-primary font-medium hover:underline"
              >
                สมัครสมาชิก
              </Link>
            </p>
          </div>

          {/* P3 — Facebook Login
              ข้อจำกัดด้านความปลอดภัย (Owner): การยืนยันผ่าน Facebook "ไม่มีทาง" เข้าถึง
              บัญชี Quick Login/Guest Checkout ได้ เพราะบัญชีเหล่านั้นใช้ synthetic email
              `<phone>@phone.bmb.local` ซึ่ง Facebook ไม่มีทางคืนมา
              และระบบ "ไม่รวมบัญชีอัตโนมัติ" ระหว่าง Facebook กับบัญชีอีเมล/รหัสผ่านเดิม */}
          <div className="mt-5 pt-5 border-t border-brand-border">
            {/* R25 (Owner): Google — built-in Supabase (ต้องใส่ Client ID/Secret ใน Dashboard ก่อนใช้จริง) */}
            <button
              type="button"
              onClick={() => { setError(''); void signInWithSocial('google', returnTo || readSocialNext()).then((r) => { if (!r.ok) setError(describeSocialError(r.code, 'Google')) }) }}
              className="w-full flex items-center justify-center gap-2 border border-brand-border rounded-lg bg-white text-[#4285F4] font-medium py-2.5 hover:bg-gray-50 transition-colors mb-2"
            >
              <span className="w-5 h-5 rounded-full bg-white text-[13px] font-bold flex items-center justify-center" style={{ color: '#4285F4' }} aria-hidden="true">G</span>
              เข้าสู่ระบบด้วย Google
            </button>
            {/* R25 (Owner): LINE — Supabase ยังไม่มี built-in → ต้องลงทะเบียน Custom OIDC (LINE) ใน Dashboard
                ถ้ายังไม่ได้ตั้งค่า ปุ่มจะแจ้งสถานะกลับมาเป็นข้อความไทย (ไม่เงียบ/ไม่พัง) */}
            <button
              type="button"
              onClick={() => { setError(''); void signInWithSocial('line', returnTo || readSocialNext()).then((r) => { if (!r.ok) setError(describeSocialError(r.code, 'LINE')) }) }}
              className="w-full flex items-center justify-center gap-2 border border-brand-border rounded-lg bg-[#06C755] text-white font-medium py-2.5 hover:opacity-90 transition-colors mb-2"
            >
              <span className="w-5 h-5 rounded-full bg-white text-[#06C755] text-[11px] font-bold flex items-center justify-center" aria-hidden="true">L</span>
              เข้าสู่ระบบด้วย LINE
            </button>
            <button
              type="button"
              onClick={() => void signInWithFacebook(returnTo || readSocialNext())}
              className="w-full flex items-center justify-center gap-2 border border-brand-border rounded-lg bg-white text-[#1877F2] font-medium py-2.5 hover:bg-gray-50 transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden="true">
                <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.414c0-3.025 1.792-4.697 4.533-4.697 1.313 0 2.686.236 2.686.236v2.97h-1.513c-1.49 0-1.956.93-1.956 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z" />
              </svg>
              เข้าสู่ระบบด้วย Facebook
            </button>
            <p className="text-[11px] text-brand-muted text-center mt-2">
              การยืนยันผ่าน Facebook เป็นการยืนยันตัวตนเท่านั้น ไม่เกี่ยวข้องกับการชำระเงิน
            </p>
          </div>

          {/* P4 — Passkey / WebAuthn
              แสดงเฉพาะเมื่อเบราว์เซอร์รองรับจริง และ "ยังไม่มี session"
              (ถ้ามี session อยู่แล้ว effect ด้านบนจะพาไปหน้าแรกทันที) */}
          {isPasskeySupported() && !isAuthenticated && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  setError('')
                  setIsLoading(true)
                  void signInWithPasskey().then((r) => {
                    setIsLoading(false)
                    if (!r.ok) setError(describePasskeyError(r.code))
                  })
                }}
                disabled={isLoading}
                className={`w-full flex items-center justify-center gap-2 border border-brand-border rounded-lg bg-brand-bg text-brand-accent font-medium py-2.5 hover:bg-brand-surface transition-colors ${isLoading ? 'btn-disabled' : ''}`}
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 2a5 5 0 0 1 5 5v3a5 5 0 0 1-10 0V7a5 5 0 0 1 5-5z" />
                  <path d="M3 21v-2a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v2" />
                </svg>
                {isLoading ? 'กำลังยืนยันตัวตน…' : 'เข้าสู่ระบบด้วย Passkey'}
              </button>
              <p className="text-[11px] text-brand-muted text-center mt-2">
                ใช้ Face / Touch ID / ล็อกหน้าจอของเครื่องคุณ — ไม่ต้องจำรหัสผ่าน
              </p>
            </div>
          )}
        </div>

        <div className="text-center mt-6">
          <Link to="/" className="text-brand-primary hover:underline">
            ← กลับหน้าแรก
          </Link>
        </div>
      </div>
    </div>
  )
}