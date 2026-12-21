import { NextResponse } from 'next/server'
import { PDF_PRODUCT } from '@/lib/products'
import {
  createOrGetPurchase,
  isUuid,
  markPurchaseUnpaidState,
  saveCheckoutSession,
} from '@/lib/purchases'
import { getStripe } from '@/lib/stripe'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const idempotencyKey =
    typeof body === 'object' && body !== null && 'idempotencyKey' in body
      ? body.idempotencyKey
      : undefined

  if (!isUuid(idempotencyKey)) {
    return NextResponse.json({ error: 'A valid purchase request is required.' }, { status: 400 })
  }

  try {
    const origin = process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : new URL(request.url).origin
    const purchase = await createOrGetPurchase(idempotencyKey)

    if (purchase.payment_status === 'refunded') {
      return NextResponse.json({ error: 'This purchase is no longer available.' }, { status: 409 })
    }

    if (purchase.payment_status === 'expired' || purchase.payment_status === 'failed') {
      return NextResponse.json(
        { error: 'This checkout attempt has ended. Please try again.', code: 'RESTART_PURCHASE' },
        { status: 409 },
      )
    }

    if (purchase.stripe_checkout_session_id) {
      const existingSession = await getStripe().checkout.sessions.retrieve(
        purchase.stripe_checkout_session_id,
      )

      if (existingSession.status === 'expired') {
        await markPurchaseUnpaidState(existingSession, 'expired')
        return NextResponse.json(
          { error: 'This checkout session expired. Please try again.', code: 'RESTART_PURCHASE' },
          { status: 409 },
        )
      }

      if (purchase.payment_status === 'paid') {
        return NextResponse.json({
          url: `${origin}/purchase/success?session_id=${encodeURIComponent(existingSession.id)}`,
        })
      }

      if (existingSession.status === 'complete' && existingSession.payment_status === 'paid') {
        return NextResponse.json({
          url: `${origin}/purchase/success?session_id=${encodeURIComponent(existingSession.id)}`,
        })
      }

      if (existingSession.url) return NextResponse.json({ url: existingSession.url })
      return NextResponse.json({ error: 'Checkout is unavailable. Please try again.' }, { status: 503 })
    }

    const session = await getStripe().checkout.sessions.create(
      {
        mode: 'payment',
        ui_mode: 'hosted_page',
        adaptive_pricing: { enabled: false },
        client_reference_id: purchase.id,
        metadata: {
          purchase_id: purchase.id,
          product_id: PDF_PRODUCT.id,
        },
        line_items: [
          {
            price_data: {
              currency: PDF_PRODUCT.currency,
              product_data: {
                name: PDF_PRODUCT.name,
                description: PDF_PRODUCT.description,
              },
              unit_amount: PDF_PRODUCT.priceInCents,
            },
            quantity: 1,
          },
        ],
        success_url: `${origin}/purchase/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/purchase?cancelled=1`,
      },
      { idempotencyKey: `pdf-checkout-${purchase.id}` },
    )

    if (!session.url) throw new Error('Stripe did not return a checkout URL')
    await saveCheckoutSession(purchase, session)

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('[payments] Could not start PDF checkout', error)
    return NextResponse.json(
      { error: 'Secure checkout is temporarily unavailable. Please try again.' },
      { status: 503 },
    )
  }
}
