// ============================================
// BMB — client for the local worker bridge (scripts/worker-bridge.mjs).
// Lets the Admin UI start/stop the ffmpeg worker container without CLI.
// Returns null-ish status when the bridge is not running (offline).
// ============================================

const BRIDGE_URL = (import.meta as { env?: Record<string, string> }).env?.VITE_WORKER_BRIDGE_URL || 'http://127.0.0.1:8787'

export interface WorkerStatus {
  running: boolean
  container?: string
}

async function call(path: string, method: 'GET' | 'POST'): Promise<WorkerStatus> {
  const res = await fetch(`${BRIDGE_URL}${path}`, { method })
  if (!res.ok) throw new Error(`bridge-${res.status}`)
  return await res.json() as WorkerStatus
}

/** Returns null when the bridge is unreachable (offline / not running). */
export async function getWorkerStatus(): Promise<WorkerStatus | null> {
  try {
    return await call('/status', 'GET')
  } catch {
    return null
  }
}

export async function startWorker(): Promise<WorkerStatus> {
  return await call('/start', 'POST')
}

export async function stopWorker(): Promise<WorkerStatus> {
  return await call('/stop', 'POST')
}