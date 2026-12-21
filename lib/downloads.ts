// lib/downloads.ts
import 'server-only'

import { getSupabaseAdmin } from '@/lib/supabase-admin'

const DEFAULT_WINDOW_DAYS = 7
const DEFAULT_LIMIT = 5

function readInt(name: string, fallback: number, min: number, max: number) {
  const raw = process.env[name]
  if (!raw) return fallback
  const value = Number.parseInt(raw, 10)
  if (!Number.isInteger(value) || value < min || value > max) return fallback
  return value
}

/** Access policy applied when a purchase becomes paid. */
export function getDownloadPolicy() {
  return {
    windowDays: readInt('PDF_DOWNLOAD_WINDOW_DAYS', DEFAULT_WINDOW_DAYS, 1, 365),
    limit: readInt('PDF_DOWNLOAD_LIMIT', DEFAULT_LIMIT, 1, 100),
  }
}

export type DownloadAccess =
  | { state: 'available'; remaining: number; expiresAt: Date; hasDownloaded: boolean }
  | { state: 'expired'; expiresAt: Date }
  | { state: 'limit_reached'; expiresAt: Date }

export function getDownloadAccess(purchase: {
  download_count: number
  download_limit: number
  download_expires_at: string | null
}): DownloadAccess {
  const expiresAt = new Date(purchase.download_expires_at ?? 0)
  if (!purchase.download_expires_at || expiresAt.getTime() <= Date.now()) {
    return { state: 'expired', expiresAt }
  }
  const remaining = purchase.download_limit - purchase.download_count
  if (remaining <= 0) return { state: 'limit_reached', expiresAt }
  return { state: 'available', remaining, expiresAt, hasDownloaded: purchase.download_count > 0 }
}

/**
 * Atomically consumes one download. Returns null when the purchase is not paid,
 * outside its window, or out of downloads.
 */
export async function claimDownload(sessionId: string) {
  const { data, error } = await getSupabaseAdmin()
    .rpc('claim_pdf_download', { p_session_id: sessionId })
  if (error) throw error
  const row = Array.isArray(data) ? data[0] : data
  return row as
    | { purchase_id: string; downloads_used: number; downloads_allowed: number; expires_at: string }
    | null
    | undefined
}

/** Loads the PDF from a private Supabase Storage bucket and checks it really is a PDF. */
export async function loadPdfFile(): Promise<Uint8Array> {
  const bucket = process.env.PDF_STORAGE_BUCKET
  const path = process.env.PDF_STORAGE_PATH
  if (!bucket || !path) throw new Error('PDF storage is not configured')

  const { data, error } = await getSupabaseAdmin().storage.from(bucket).download(path)
  if (error || !data) throw error ?? new Error('PDF could not be loaded')

  const bytes = new Uint8Array(await data.arrayBuffer())
  const header = new TextDecoder().decode(bytes.subarray(0, 5))
  if (header !== '%PDF-') throw new Error('Stored file is not a valid PDF')
  return bytes
}

export function formatExpiry(date: Date) {
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(date) + ' UTC'
}
