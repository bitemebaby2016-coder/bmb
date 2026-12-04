// ============================================
// Bite Me Baby — WP4 ffmpeg composition command builder (client re-export)
// Canonical pure implementation lives in
// supabase/functions/_shared/videoCompose.ts so the client and the compose
// worker share one source of truth. Re-exported here for src consumers/tests.
// ============================================
export * from '../../supabase/functions/_shared/videoCompose'