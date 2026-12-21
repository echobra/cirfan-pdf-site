// lib/products.ts
// The price lives in Stripe (STRIPE_PRICE_ID), not here. See lib/stripe-price.ts.
export const PDF_PRODUCT = {
  id: 'ai-pdf-business-kit',
  name: 'Build a PDF Business With AI',
  description: 'The practical 15-page workbook for shaping and preparing your first digital PDF product.',
} as const
