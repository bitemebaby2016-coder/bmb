// BMB — local worker bridge (runs on the ffmpeg host PC).
// The browser cannot start/stop Docker Desktop directly, so this tiny localhost
// server exposes start/stop/status for the `bmb-video` container. The Admin
// VideoTemplatePanel toggle calls it. No deps; Node 18+.
//
// Run:  node scripts/worker-bridge.mjs
// Env:  BMB_WORKER_CONTAINER (default bmb-video), BMB_BRIDGE_PORT (default 8787)
import http from 'node:http'
import { spawnSync } from 'node:child_process'

const CONTAINER = process.env.BMB_WORKER_CONTAINER || 'bmb-video'
const PORT = Number(process.env.BMB_BRIDGE_PORT || '8787')

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
}

function docker(args) {
  const r = spawnSync('docker', args, { encoding: 'utf8' })
  return { code: r.status ?? 1, out: (r.stdout || '') + (r.stderr || '') }
}

function isRunning() {
  const r = docker(['inspect', '-f', '{{.State.Running}}', CONTAINER])
  return r.code === 0 && r.out.trim() === 'true'
}

function send(res, status, body) {
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return }
  const url = req.url || '/'

  if (req.method === 'GET' && url === '/status') {
    const running = isRunning()
    return send(res, 200, { running, container: CONTAINER })
  }
  if (req.method === 'POST' && url === '/start') {
    const r = isRunning() ? { code: 0, out: 'already running' } : docker(['start', CONTAINER])
    return send(res, r.code === 0 ? 200 : 500, { running: isRunning(), detail: r.out.trim().slice(0, 300) })
  }
  if (req.method === 'POST' && url === '/stop') {
    const r = docker(['stop', CONTAINER])
    return send(res, r.code === 0 ? 200 : 500, { running: isRunning(), detail: r.out.trim().slice(0, 300) })
  }
  send(res, 404, { error: 'not found' })
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[bridge] listening on http://127.0.0.1:${PORT} (container=${CONTAINER})`)
})