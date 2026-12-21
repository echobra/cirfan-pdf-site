import 'server-only'

import type Stripe from 'stripe'
import { PDF_PRODUCT } from '@/lib/products'
import { getStripe } from '@/lib/stripe'
import { getSupabaseAdmin } from '@/lib/supabase-admin'

export type PdfPurchase = {
  id: string
  idempotency_key: string
  product_id: string
  amount_total: number
  currency: string
  payment_status: 'pending' | 'paid' | 'expired' | 'failed' | 'refunded'
  stripe_checkout_session_id: string | null
  stripe_payment_intent_id: string | null
  created_at: string
  paid_at: string | null
}

const PURCHASE_COLUMNS =
  'id,idempotency_key,product_id,amount_total,currency,payment_status,stripe_checkout_session_id,stripe_payment_intent_id,created_at,paid_at'

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

export function isStripeSessionId(value: unknown): value is string {
  return typeof value === 'string' && /^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(value)
}

export async function createOrGetPurchase(idempotencyKey: string): Promise<PdfPurchase> {
  const supabase = getSupabaseAdmin()
  const { error: insertError } = await supabase.from('pdf_purchases').insert({
    idempotency_key: idempotencyKey,
    product_id: PDF_PRODUCT.id,
    amount_total: PDF_PRODUCT.priceInCents,
    currency: PDF_PRODUCT.currency,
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
  const { data, error } = await getSupabaseAdmin()
    .from('pdf_purchases')
    .update({
      stripe_checkout_session_id: session.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', purchase.id)
    .eq('payment_status', 'pending')
    .or(`stripe_checkout_session_id.is.null,stripe_checkout_session_id.eq.${session.id}`)
    .select('id')
    .maybeSingle()

  if (error || !data) throw error ?? new Error('Checkout session could not be attached to purchase')
}

function isMatchingPaidSession(session: Stripe.Checkout.Session, purchaseId: string) {
  return session.mode === 'payment' &&
    session.status === 'complete' &&
    session.payment_status === 'paid' &&
    session.amount_total === PDF_PRODUCT.priceInCents &&
    session.currency === PDF_PRODUCT.currency &&
    session.client_reference_id === purchaseId &&
    session.metadata?.purchase_id === purchaseId &&
    session.metadata?.product_id === PDF_PRODUCT.id
}

async function hasVerifiedPaidIntent(session: Stripe.Checkout.Session) {
  const paymentIntentId = typeof session.payment_intent === 'string'
    ? session.payment_intent
    : session.payment_intent?.id
  if (!paymentIntentId) return false

  const stripe = getStripe()
  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId, {
    expand: ['latest_charge'],
  })
  if (
    paymentIntent.status !== 'succeeded' ||
    paymentIntent.amount_received !== PDF_PRODUCT.priceInCents ||
    paymentIntent.currency !== PDF_PRODUCT.currency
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

  return true
}

export async function markPurchasePaid(session: Stripe.Checkout.Session) {
  const purchaseId = session.metadata?.purchase_id
  if (!purchaseId || !isMatchingPaidSession(session, purchaseId)) return false

  const paymentIntentId = typeof session.payment_intent === 'string'
    ? session.payment_intent
    : session.payment_intent?.id ?? null
  const customerEmail = session.customer_details?.email ?? session.customer_email ?? null
  const now = new Date().toISOString()
  const { data, error } = await getSupabaseAdmin()
    .from('pdf_purchases')
    .update({
      payment_status: 'paid',
      stripe_payment_intent_id: paymentIntentId,
      customer_email: customerEmail,
      paid_at: now,
      updated_at: now,
    })
    .eq('id', purchaseId)
    .eq('stripe_checkout_session_id', session.id)
    .eq('product_id', PDF_PRODUCT.id)
    .eq('amount_total', PDF_PRODUCT.priceInCents)
    .eq('currency', PDF_PRODUCT.currency)
    .in('payment_status', ['pending', 'paid'])
    .select('id')
    .maybeSingle()

  if (error) throw error
  return Boolean(data)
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
    .eq('payment_status', 'paid')

  if (error) throw error
}

export async function verifyPaidPurchase(sessionId: string): Promise<PdfPurchase | null> {
  const supabase = getSupabaseAdmin()
  const { data: purchase, error } = await supabase
    .from('pdf_purchases')
    .select(PURCHASE_COLUMNS)
    .eq('stripe_checkout_session_id', sessionId)
    .maybeSingle()

  if (error) throw error
  if (!purchase || !['pending', 'paid'].includes(purchase.payment_status)) return null

  const session = await getStripe().checkout.sessions.retrieve(sessionId)
  if (!isMatchingPaidSession(session, purchase.id)) return null
  if (!await hasVerifiedPaidIntent(session)) return null

  if (purchase.payment_status === 'pending') {
    const markedPaid = await markPurchasePaid(session)
    if (!markedPaid) return null
  }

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
