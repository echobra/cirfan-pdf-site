// app/purchase/page.tsx
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, Check, LockKeyhole, ShieldCheck } from 'lucide-react'
import { PurchaseButton } from '@/components/purchase-button'
import { getDownloadPolicy } from '@/lib/downloads'
import { PDF_PRODUCT } from '@/lib/products'
import { getPriceLabel } from '@/lib/stripe-price'

export const revalidate = 300

export async function generateMetadata(): Promise<Metadata> {
  const priceLabel = await getPriceLabel()
  return {
    title: 'Get the PDF Business Kit | Cirfan',
    description: `Get Cirfan’s Build a PDF Business With AI workbook. One-time purchase${priceLabel ? `, ${priceLabel}` : ''}.`,
  }
}

type PurchasePageProps = {
  searchParams: Promise<{ cancelled?: string }>
}

const contents = [
  '15-page fillable workbook with eight guided parts',
  'Prompts for shaping, writing, and designing your PDF',
  'A practical 60-day organic video playbook and tracker',
  'A clear launch checklist, without income promises',
]

export default async function PurchasePage({ searchParams }: PurchasePageProps) {
  const { cancelled } = await searchParams
  const { windowDays, limit } = getDownloadPolicy()
  const priceLabel = await getPriceLabel()

  return (
    <main className="purchase-page">
      <header className="site-header purchase-header">
        <Link className="wordmark" href="/" aria-label="Cirfan home">
          <span className="wordmark-mark">C</span>
          <span>CIRFAN</span>
        </Link>
        <Link className="header-link" href="/">
          <ArrowLeft aria-hidden="true" size={15} /> Back to the guide
        </Link>
      </header>

      <div className="purchase-main">
        <div className="purchase-columns">
          <section className="purchase-intro" aria-labelledby="purchase-title">
            <p className="eyebrow">A PRACTICAL STARTING POINT</p>
            <h1 id="purchase-title">Make your know-how <span>useful.</span></h1>
            <p className="purchase-lede">
              A guided workbook to help you turn a skill you already have into a clear, useful PDF—and make a thoughtful plan to share it.
            </p>
            <ul className="purchase-inclusions">
              {contents.map((item) => (
                <li key={item}>
                  <Check aria-hidden="true" size={17} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <aside className="purchase-card" aria-label="Order summary">
            <p className="eyebrow">YOUR DIGITAL DOWNLOAD</p>
            <h2>{PDF_PRODUCT.name}</h2>
            <p className="purchase-description">{PDF_PRODUCT.description}</p>
            <div className="purchase-divider" />
            <div className="purchase-price-row">
              <span>One-time purchase</span>
              <strong>{priceLabel ?? 'Shown at checkout'}</strong>
            </div>
            {cancelled === '1' && (
              <p className="purchase-cancelled" role="status">
                Checkout was cancelled. Your cart is still here whenever you&apos;re ready.
              </p>
            )}
            <PurchaseButton />
            <div className="purchase-security">
              <LockKeyhole aria-hidden="true" size={16} />
              <span>Secure payment processed by Stripe. Your card details never touch this site.</span>
            </div>
            <p className="purchase-disclaimer">
              This is a digital PDF download. Your download link stays active for {windowDays} days
              and up to {limit} downloads after payment, so save your copy. No income or business
              results are promised or implied.
            </p>
          </aside>
        </div>
      </div>

      <footer className="site-footer purchase-footer">
        <Link className="wordmark" href="/">
          <span className="wordmark-mark">C</span>
          <span>CIRFAN</span>
        </Link>
        <p><ShieldCheck aria-hidden="true" size={14} /> One-time payment · Instant digital access after payment</p>
        <span>© {new Date().getFullYear()} Cirfan</span>
      </footer>
    </main>
  )
}
