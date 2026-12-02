// ============================================
// Bite Me Baby — Unified Media Ingestion Layer (R173)
// ============================================
// Single entry point for bringing image files from ANY source into the
// canonical `bmb-images` bucket, organized by category folder, and
// registered in `media_assets` — so products / theater / schedule all
// reference one canonical URL.
//
// Canonical bmb-images layout (Owner 2026-12-02):
//   bmb-images/
//     products/      ← product menu images (category = 'products')
//     marketing/     ← marketing / promo / social posts
//     ai-generated/  ← AI studio output (menu|promo|festival|studio)
//     uploads/       ← generic / legacy uploads
//
// Sources that can be ingested:
//   - another Supabase storage bucket (download → normalize → store)
//   - a File / Blob (e.g. from an <input type=file>)
//   - an external/absolute image URL (fetch → normalize → store)
//
// No hardcoded menu names. Idempotent-ish: each call produces a new
// canonical asset; callers update products.image_url to the returned URL.
// ============================================

import { supabase } from './supabase'
import {
  MEDIA_BUCKET,
  compressToWebLimits,
  validateMediaFile,
  getCallerTenantId,
} from './bmbAdminApi_media'

/** The 4 canonical category folders inside bmb-images. */
export type IngestCategory = 'products' | 'marketing' | 'ai-generated' | 'uploads'

export interface IngestResult {
  ok: boolean
  url?: string
  path?: string
  assetId?: string
  error?: string
}

function sanitizeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)
}

function extForType(type: string): string {
  if (type === 'image/png') return 'png'
  if (type === 'image/gif') return 'gif'
  if (type === 'image/webp') return 'webp'
  if (type === 'image/jpeg') return 'jpg'
  return 'jpg'
}

async function blobToFile(blob: Blob, name: string): Promise<File> {
  return new File([blob], name, { type: blob.type || 'image/jpeg', lastModified: Date.now() })
}

/**
 * Core: take a File/Blob, normalize (compress to web limits), store under
 * bmb-images/<category>/, and register a media_assets row. Returns the
 * canonical public URL to write into products.image_url.
 */
export async function ingestFile(
  file: File,
  category: IngestCategory,
  alt = '',
): Promise<IngestResult> {
  const sized = await compressToWebLimits(file)
  const v = validateMediaFile(sized)
  if (!v.ok) return { ok: false, error: v.error }

  const ext = extForType(sized.type)
  const id = `ingest-${Date.now()}-${Math.floor(Math.random() * 10000)}`
  const path = `${category}/${id}.${ext}`

  const { data: up, error: upErr } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, sized, { cacheControl: '3600', upsert: false })
  if (upErr || !up) return { ok: false, error: `ERR_UPLOAD (${upErr?.message || 'no data'})` }

  const { data: urlData } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path)
  const callerTenant = await getCallerTenantId()
  const { data: user } = await supabase.auth.getUser()

  const row = {
    id: `media-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    url: urlData.publicUrl,
    alt: alt || file.name,
    kind: 'image' as const,
    created_by: user?.user?.id ?? null,
    tenant_id: callerTenant,
    category,
  }
  const { error: insErr } = await supabase.from('media_assets').insert(row)
  if (insErr) {
    await supabase.storage.from(MEDIA_BUCKET).remove([path]) // rollback stored file
    return { ok: false, error: `ERR_REGISTER (${insErr.message})` }
  }
  return { ok: true, url: urlData.publicUrl, path, assetId: row.id }
}

/**
 * Ingest a file that currently lives in ANOTHER storage bucket.
 * Downloads it, then runs the standard ingest pipeline into bmb-images.
 */
export async function ingestFromBucket(
  sourceBucket: string,
  sourcePath: string,
  category: IngestCategory,
  alt = '',
): Promise<IngestResult> {
  if (sourceBucket === MEDIA_BUCKET) {
    // Already canonical — just return the public URL (no copy needed).
    const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(sourcePath)
    return { ok: true, url: data.publicUrl, path: sourcePath }
  }
  const { data: blob, error: dlErr } = await supabase.storage.from(sourceBucket).download(sourcePath)
  if (dlErr || !blob) return { ok: false, error: `ERR_DOWNLOAD (${dlErr?.message || 'no blob'})` }
  const fileName = sourcePath.split('/').pop() || 'file'
  const file = await blobToFile(blob, fileName)
  return ingestFile(file, category, alt)
}

/**
 * Ingest an external/absolute image URL (e.g. a hotlinked or CDN image).
 * Fetches it, then runs the standard ingest pipeline into bmb-images.
 */
export async function ingestFromUrl(
  url: string,
  category: IngestCategory,
  alt = '',
): Promise<IngestResult> {
  try {
    const res = await fetch(url)
    if (!res.ok) return { ok: false, error: `ERR_FETCH (${res.status})` }
    const blob = await res.blob()
    const name = decodeURIComponent(url.split('/').pop() || 'image').split('?')[0]
    const file = await blobToFile(blob, name || 'image')
    return ingestFile(file, category, alt)
  } catch (e) {
    return { ok: false, error: `ERR_FETCH (${String(e)})` }
  }
}

/**
 * Resolve the canonical bucket/path from a stored image_url, if it points at
 * bmb-images. Returns null for external / other-bucket URLs (those need
 * ingestFromBucket / ingestFromUrl to normalize).
 */
export function canonicalPathFromUrl(imageUrl: string | null | undefined): string | null {
  if (!imageUrl) return null
  const marker = `/storage/v1/object/public/${MEDIA_BUCKET}/`
  const i = imageUrl.indexOf(marker)
  if (i < 0) return null
  return decodeURIComponent(imageUrl.slice(i + marker.length))
}