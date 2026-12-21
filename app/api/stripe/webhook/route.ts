// app/api/stripe/webhook/route.ts
import Stripe from 'stripe'
import { NextResponse } from 'next/server'
import {
  markDisputeWon,
  markPurchaseDisputed,
  markPurchasePaid,
  markPurchaseRefunded,
  markPurchaseUnpaidState,
} from '@/lib/purchases'
import { getStripe } from '@/lib/stripe'
import { sendPurchaseEmail } from '@/lib/purchase-email'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const signature = request.headers.get('stripe-signature')
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  if (!webhookSecret) {
    return NextResponse.json({ error: 'Webhook verification is not configured.' }, { status: 503 })
  }
  if (!signature) {
    return NextResponse.json({ error: 'Missing Stripe signature.' }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    const rawBody = await request.text()
    event = getStripe().webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch {
    return NextResponse.json({ error: 'Invalid Stripe signature.' }, { status: 400 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as Stripe.Checkout.Session
        if (session.payment_status === 'paid' && await markPurchasePaid(session)) {
          // Throws on failure so this handler returns 500 and Stripe retries the event.
          await sendPurchaseEmail(session.metadata!.purchase_id!)
        }
        break
      }
      case 'checkout.session.async_payment_failed': {
        await markPurchaseUnpaidState(
          event.data.object as Stripe.Checkout.Session,
          'failed',
        )
        break
      }
      case 'checkout.session.expired': {
        await markPurchaseUnpaidState(
          event.data.object as Stripe.Checkout.Session,
          'expired',
        )
        break
      }
      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge
        const paymentIntentId = typeof charge.payment_intent === 'string'
          ? charge.payment_intent
          : charge.payment_intent?.id
        if (charge.refunded && paymentIntentId) {
          await markPurchaseRefunded(paymentIntentId)
        }
        break
      }
      case 'charge.dispute.created': {
        const dispute = event.data.object as Stripe.Dispute
        const paymentIntentId = typeof dispute.payment_intent === 'string'
          ? dispute.payment_intent
          : dispute.payment_intent?.id
        if (paymentIntentId) await markPurchaseDisputed(paymentIntentId)
        break
      }
      case 'charge.dispute.closed': {
        const dispute = event.data.object as Stripe.Dispute
        const paymentIntentId = typeof dispute.payment_intent === 'string'
          ? dispute.payment_intent
          : dispute.payment_intent?.id
        if (paymentIntentId && dispute.status === 'won') await markDisputeWon(paymentIntentId)
        break
      }
    }
  } catch (error) {
    console.error('[payments] Stripe webhook processing failed', error)
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}
