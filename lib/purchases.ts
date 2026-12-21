// lib/purchases.ts
import 'server-only'

import type Stripe from 'stripe'
import { getDownloadPolicy } from '@/lib/downloads'
import { PDF_PRODUCT } from '@/lib/products'
import { getStripe } from '@/lib/stripe'
import type { PdfPrice } from '@/lib/stripe-price'
import { getSupabaseAdmin } from '@/lib/supabase-admin'

export type PdfPurchase = {
  id: string
  idempotency_key: string
  product_id: string
  amount_total: number
  currency: string
  payment_status: 'pending' | 'paid' | 'expired' | 'failed' | 'refunded' | 'disputed'
  stripe_checkout_session_id: string | null
  stripe_payment_intent_id: string | null
  created_at: string
  paid_at: string | null
  download_count: number
  download_limit: number
  download_expires_at: string | null
  first_downloaded_at: string | null
  last_downloaded_at: string | null
}

const PURCHASE_COLUMNS =
  'id,idempotency_key,product_id,amount_total,currency,payment_status,stripe_checkout_session_id,stripe_payment_intent_id,created_at,paid_at,download_count,download_limit,download_expires_at,first_downloaded_at,last_downloaded_at'

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

export function isStripeSessionId(value: unknown): value is string {
  return typeof value === 'string' && /^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(value)
}

function getPaymentIntentId(value: string | { id: string } | null | undefined) {
  return typeof value === 'string' ? value : value?.id ?? null
}

export async function createOrGetPurchase(idempotencyKey: string, price: PdfPrice): Promise<PdfPurchase> {
  const supabase = getSupabaseAdmin()
  const { error: insertError } = await supabase.from('pdf_purchases').insert({
    idempotency_key: idempotencyKey,
    product_id: PDF_PRODUCT.id,
    amount_total: price.unitAmount,
    currency: price.currency,
  })

  if (insertError && insertError.code !== '23505') throw insertError

  const { data, error } = await supabase
    .from('pdf_purchases')
    .select(PURCHASE_COLUMNS)
    .eq('idempotency_key', idempotencyKey)
    .single()

  if (error || !data) throw error ?? new Error('Purchase could not be created')
  return data as PdfPurchase
}

export async function saveCheckoutSession(purchase: PdfPurchase, session: Stripe.Checkout.Session) {
  if (typeof session.amount_total !== 'number' || session.amount_total <= 0 || !session.currency) {
    throw new Error('Stripe session has no amount')
  }
  // Store exactly what Stripe will charge, so the paid check can't drift from it.
  const { data, error } = await getSupabaseAdmin()
    .from('pdf_purchases')
    .update({
      stripe_checkout_session_id: session.id,
      amount_total: session.amount_total,
      currency: session.currency,
      updated_at: new Date().toISOString(),
    })
    .eq('id', purchase.id)
    .eq('payment_status', 'pending')
    .or(`stripe_checkout_session_id.is.null,stripe_checkout_session_id.eq.${session.id}`)
    .select('id')
    .maybeSingle()

  if (error || !data) throw error ?? new Error('Checkout session could not be attached to purchase')
}

// Amount and currency are checked against the stored purchase row (not the current
// product price), so changing the price never locks out earlier buyers.
function isMatchingPaidSession(session: Stripe.Checkout.Session, purchaseId: string) {
  return session.mode === 'payment' &&
    session.status === 'complete' &&
    session.payment_status === 'paid' &&
    typeof session.amount_total === 'number' &&
    typeof session.currency === 'string' &&
    session.client_reference_id === purchaseId &&
    session.metadata?.purchase_id === purchaseId &&
    session.metadata?.product_id === PDF_PRODUCT.id
}

async function hasVerifiedPaidIntent(session: Stripe.Checkout.Session) {
  const paymentIntentId = getPaymentIntentId(session.payment_intent)
  if (!paymentIntentId) return false

  const stripe = getStripe()
  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId, {
    expand: ['latest_charge'],
  })
  if (
    paymentIntent.status !== 'succeeded' ||
    paymentIntent.amount_received !== session.amount_total ||
    paymentIntent.currency !== session.currency
  ) {
    return false
  }

  const latestCharge = typeof paymentIntent.latest_charge === 'string'
    ? await stripe.charges.retrieve(paymentIntent.latest_charge)
    : paymentIntent.latest_charge
  if (!latestCharge) return false

  if (latestCharge.refunded || latestCharge.amount_refunded > 0) {
    await markPurchaseRefunded(paymentIntent.id)
    return false
  }
  if (latestCharge.disputed) {
    await markPurchaseDisputed(paymentIntent.id)
    return false
  }

  return true
}

/**
 * Moves a purchase from pending to paid exactly once and starts its download window.
 * Duplicate webhook deliveries return true without resetting paid_at or the window.
 */
export async function markPurchasePaid(session: Stripe.Checkout.Session) {
  const purchaseId = session.metadata?.purchase_id
  if (!purchaseId || !isMatchingPaidSession(session, purchaseId)) return false

  const supabase = getSupabaseAdmin()
  const { windowDays, limit } = getDownloadPolicy()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + windowDays * 24 * 60 * 60 * 1000)

  const { data, error } = await supabase
    .from('pdf_purchases')
    .update({
      payment_status: 'paid',
      stripe_payment_intent_id: getPaymentIntentId(session.payment_intent),
      customer_email: session.customer_details?.email ?? session.customer_email ?? null,
      paid_at: now.toISOString(),
      download_expires_at: expiresAt.toISOString(),
      download_limit: limit,
      updated_at: now.toISOString(),
    })
    .eq('id', purchaseId)
    .eq('stripe_checkout_session_id', session.id)
    .eq('product_id', PDF_PRODUCT.id)
    .eq('amount_total', session.amount_total!)
    .eq('currency', session.currency!)
    .eq('payment_status', 'pending')
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (data) return true

  const { data: alreadyPaid, error: lookupError } = await supabase
    .from('pdf_purchases')
    .select('id')
    .eq('id', purchaseId)
    .eq('stripe_checkout_session_id', session.id)
    .eq('payment_status', 'paid')
    .maybeSingle()

  if (lookupError) throw lookupError
  return Boolean(alreadyPaid)
}

export async function markPurchaseUnpaidState(
  session: Stripe.Checkout.Session,
  state: 'expired' | 'failed',
) {
  const purchaseId = session.metadata?.purchase_id
  if (!purchaseId || session.metadata?.product_id !== PDF_PRODUCT.id) return

  const { error } = await getSupabaseAdmin()
    .from('pdf_purchases')
    .update({ payment_status: state, updated_at: new Date().toISOString() })
    .eq('id', purchaseId)
    .eq('stripe_checkout_session_id', session.id)
    .eq('payment_status', 'pending')

  if (error) throw error
}

export async function markPurchaseRefunded(paymentIntentId: string) {
  const { error } = await getSupabaseAdmin()
    .from('pdf_purchases')
    .update({ payment_status: 'refunded', updated_at: new Date().toISOString() })
    .eq('stripe_payment_intent_id', paymentIntentId)
    .in('payment_status', ['paid', 'disputed'])

  if (error) throw error
}

export async function markPurchaseDisputed(paymentIntentId: string) {
  const { error } = await getSupabaseAdmin()
    .from('pdf_purchases')
    .update({ payment_status: 'disputed', updated_at: new Date().toISOString() })
    .eq('stripe_payment_intent_id', paymentIntentId)
    .eq('payment_status', 'paid')

  if (error) throw error
}

/** Restores access when a dispute is closed in your favour. */
export async function markDisputeWon(paymentIntentId: string) {
  const { error } = await getSupabaseAdmin()
    .from('pdf_purchases')
    .update({ payment_status: 'paid', updated_at: new Date().toISOString() })
    .eq('stripe_payment_intent_id', paymentIntentId)
    .eq('payment_status', 'disputed')

  if (error) throw error
}

/**
 * Returns the paid purchase for a Checkout Session, or null.
 * Rows already marked paid (by the signed webhook) are trusted, so normal downloads
 * make no Stripe calls. Stripe is only queried while the row is still pending,
 * which covers buyers who land on the success page before the webhook arrives.
 */
export async function verifyPaidPurchase(sessionId: string): Promise<PdfPurchase | null> {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('pdf_purchases')
    .select(PURCHASE_COLUMNS)
    .eq('stripe_checkout_session_id', sessionId)
    .maybeSingle()

  if (error) throw error
  const purchase = data as PdfPurchase | null
  if (!purchase) return null
  if (purchase.payment_status === 'paid') return purchase
  if (purchase.payment_status !== 'pending') return null

  const session = await getStripe().checkout.sessions.retrieve(sessionId)
  if (!isMatchingPaidSession(session, purchase.id)) return null
  if (!await hasVerifiedPaidIntent(session)) return null
  if (!await markPurchasePaid(session)) return null

  const { data: verified, error: verifyError } = await supabase
    .from('pdf_purchases')
    .select(PURCHASE_COLUMNS)
    .eq('id', purchase.id)
    .eq('stripe_checkout_session_id', session.id)
    .eq('payment_status', 'paid')
    .maybeSingle()

  if (verifyError) throw verifyError
  return verified as PdfPurchase | null
}
