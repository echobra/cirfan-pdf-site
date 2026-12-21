// lib/stripe-price.ts
import 'server-only'

import { getStripe } from '@/lib/stripe'

export type PdfPrice = {
  id: string
  unitAmount: number
  currency: string
}

const CACHE_MS = 60_000
let cached: { price: PdfPrice; at: number } | undefined

/**
 * The single source of truth for what the kit costs: the Stripe Price in STRIPE_PRICE_ID.
 * Throws if the Price is missing, archived, recurring or has no fixed amount.
 */
export async function getPdfPrice(): Promise<PdfPrice> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.price

  const priceId = process.env.STRIPE_PRICE_ID
  if (!priceId || !/^price_[A-Za-z0-9]+$/.test(priceId)) {
    throw new Error('STRIPE_PRICE_ID is not configured')
  }

  const price = await getStripe().prices.retrieve(priceId)
  if (
    !price.active ||
    price.type !== 'one_time' ||
    typeof price.unit_amount !== 'number' ||
    price.unit_amount <= 0
  ) {
    throw new Error(`Stripe price ${priceId} is not an active one-time fixed price`)
  }

  const result = { id: price.id, unitAmount: price.unit_amount, currency: price.currency }
  cached = { price: result, at: Date.now() }
  return result
}

/** "$49 USD". Assumes a two-decimal currency (USD, CAD, EUR). */
export function formatPrice(price: PdfPrice) {
  const amount = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: price.currency.toUpperCase(),
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: price.unitAmount % 100 === 0 ? 0 : 2,
  }).format(price.unitAmount / 100)
  return `${amount} ${price.currency.toUpperCase()}`
}

/** Price label for display; null if Stripe can't be reached, so pages never show a stale number. */
export async function getPriceLabel(): Promise<string | null> {
  try {
    return formatPrice(await getPdfPrice())
  } catch (error) {
    console.error('[payments] Could not load the Stripe price for display', error)
    return null
  }
}
