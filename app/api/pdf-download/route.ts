import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NextResponse } from 'next/server'
import { isStripeSessionId, verifyPaidPurchase } from '@/lib/purchases'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get('session_id')
  if (!isStripeSessionId(sessionId)) {
    return NextResponse.json({ error: 'A verified purchase is required.' }, { status: 404 })
  }

  try {
    const purchase = await verifyPaidPurchase(sessionId)
    if (!purchase) {
      return NextResponse.json({ error: 'A verified purchase is required.' }, { status: 404 })
    }

    const pdf = await readFile(join(process.cwd(), 'ai-pdf-business-kit.pdf'))
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="Build-a-PDF-Business-With-AI.pdf"',
        'Content-Length': String(pdf.byteLength),
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('[payments] Could not serve verified PDF', error)
    return NextResponse.json({ error: 'The download is temporarily unavailable.' }, { status: 503 })
  }
}
