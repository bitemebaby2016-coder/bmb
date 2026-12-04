// BMB video-compose-worker — standalone poller (container mode).
// Use this instead of the HTTP handler when running the worker as a long-lived
// container on an ffmpeg host (VPS). It polls video_compose_jobs for pending rows
// and composes each one via the shared core in ./compose.ts.
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, FFMPEG_PATH, FFPROBE_PATH,
//      THAI_FONT_PATH, FFPROBE_SCENE_THRESHOLD (opt), POLL_INTERVAL_MS (opt).
import { makeAdmin, processJob } from './compose.ts'

const INTERVAL = Number(Deno.env.get('POLL_INTERVAL_MS') || '5000')
const BATCH = Number(Deno.env.get('POLL_BATCH') || '1')

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

async function tick(admin: ReturnType<typeof makeAdmin>): Promise<number> {
  const { data, error } = await admin
    .from('video_compose_jobs')
    .select('id')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(BATCH)
  if (error) {
    console.error('[poll] query failed:', error.message)
    return 0
  }
  const jobs = (data ?? []) as Array<{ id: string }>
  for (const job of jobs) {
    // Atomic claim: only proceed if we flipped pending -> running.
    const { data: claimed } = await admin
      .from('video_compose_jobs')
      .update({ status: 'running', updated_at: new Date().toISOString() })
      .eq('id', job.id)
      .eq('status', 'pending')
      .select('id')
    if (!claimed || claimed.length === 0) continue
    const { status, body } = await processJob(admin, job.id)
    console.log(`[poll] job ${job.id} -> ${status}`, JSON.stringify(body))
  }
  return jobs.length
}

async function main(): Promise<void> {
  const admin = makeAdmin()
  console.log(`[poll] started; interval=${INTERVAL}ms batch=${BATCH}`)
  while (true) {
    try {
      await tick(admin)
    } catch (e) {
      console.error('[poll] tick error:', String((e as Error)?.message || e))
    }
    await sleep(INTERVAL)
  }
}

main()