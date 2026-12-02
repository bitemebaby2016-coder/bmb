// ============================================
// Bite Me Baby — Cross-Tab Reload Channel (R150)
// ============================================
// BroadcastChannel API for admin → customer tab communication.
// When admin updates data (products, schedule, portfolio), broadcast a reload signal.
// Customer pages (HomePage, FoodTheater) listen and refetch immediately.
//
// Usage:
//   // Admin side:
//   const channel = new ReloadChannel('bmb-reload')
//   channel.postMessage({ type: 'reload' })
//
//   // Customer side:
//   const channel = new ReloadChannel('bmb-reload')
//   channel.onmessage = (e) => { if (e.data?.type === 'reload') refetch() }
// ============================================

export class ReloadChannel {
  private channel: BroadcastChannel | null = null

  constructor(name: string = 'bmb-reload') {
    // Use window.BroadcastChannel (native API) not this class (infinite recursion)
    if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
      try {
        this.channel = new window.BroadcastChannel(name)
      } catch {
        // BroadcastChannel not supported (e.g., jsdom test environment)
        this.channel = null
      }
    }
  }

  postMessage(data: { type: string }): void {
    this.channel?.postMessage(data)
  }

  onmessage: ((event: MessageEvent) => void) | null = null

  addEventListener(event: string, handler: (event: MessageEvent) => void): void {
    this.channel?.addEventListener(event, handler as EventListener)
  }

  removeEventListener(event: string, handler: (event: MessageEvent) => void): void {
    this.channel?.removeEventListener(event, handler as EventListener)
  }

  close(): void {
    this.channel?.close()
  }
}
