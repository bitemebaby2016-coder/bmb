// ============================================
// Bite Me Baby — Cross-Tab Reload Channel (R150)
// ============================================
// BroadcastChannel API for admin → customer tab communication.
// When admin updates data (products, schedule, portfolio), broadcast a reload signal.
// Customer pages (HomePage, FoodTheater) listen and refetch immediately.
//
// Usage:
//   // Admin side:
//   const channel = new BroadcastChannel('bmb-reload')
//   channel.postMessage({ type: 'reload' })
//
//   // Customer side:
//   const channel = new BroadcastChannel('bmb-reload')
//   channel.onmessage = (e) => { if (e.data?.type === 'reload') refetch() }
// ============================================

export class BroadcastChannel {
  private channel: BroadcastChannel | null = null

  constructor(name: string = 'bmb-reload') {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(name)
    }
  }

  postMessage(data: { type: string }): void {
    this.channel?.postMessage(data)
  }

  onmessage: ((event: MessageEvent) => void) | null = null

  addEventListener(event: string, handler: (event: MessageEvent) => void): void {
    if (this.channel) {
      this.channel.addEventListener(event, handler)
    }
  }

  removeEventListener(event: string, handler: (event: MessageEvent) => void): void {
    if (this.channel) {
      this.channel.removeEventListener(event, handler)
    }
  }

  close(): void {
    this.channel?.close()
  }
}
