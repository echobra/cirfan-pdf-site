// app/page.tsx
import { BusinessKitLanding } from '@/components/business-kit-landing'
import { getPriceLabel } from '@/lib/stripe-price'

// Re-render at most every 5 minutes so a price change in Stripe shows up without a redeploy.
export const revalidate = 300

export default async function Page() {
  return <BusinessKitLanding priceLabel={await getPriceLabel()} />
}
