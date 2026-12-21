// app/api/pdf-download/route.ts
import { NextResponse } from 'next/server'
import { claimDownload, getDownloadAccess, loadPdfFile } from '@/lib/downloads'
import { isStripeSessionId, verifyPaidPurchase } from '@/lib/purchases'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'private, no-store, max-age=0' }

function deny(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE })
}

export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get('session_id')
  if (!isStripeSessionId(sessionId)) return deny('A verified purchase is required.', 404)

  try {
    const purchase = await verifyPaidPurchase(sessionId)
    if (!purchase) return deny('A verified purchase is required.', 404)

    const access = getDownloadAccess(purchase)
    if (access.state === 'expired') return deny('This download link has expired.', 410)
    if (access.state === 'limit_reached') return deny('The download limit for this purchase was reached.', 410)

    // Load the file before consuming a download, so a storage error never costs the buyer an attempt.
    const pdf = await loadPdfFile()

    // Atomic re-check + increment; protects against parallel requests exceeding the limit.
    const claim = await claimDownload(sessionId)
    if (!claim) return deny('This download link is no longer available.', 410)

    return new Response(new Uint8Array(pdf), {
      headers: {
        ...NO_STORE,
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="Build-a-PDF-Business-With-AI.pdf"',
        'Content-Length': String(pdf.byteLength),
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    })
  } catch (error) {
    console.error('[payments] Could not serve verified PDF', error)
    return deny('The download is temporarily unavailable.', 503)
  }
}
