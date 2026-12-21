// app/purchase/success/page.tsx
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { AutoDownload } from '@/components/auto-download'
import { formatExpiry, getDownloadAccess, type DownloadAccess } from '@/lib/downloads'
import { isStripeSessionId, verifyPaidPurchase } from '@/lib/purchases'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Your PDF Business Kit | Cirfan',
  robots: { index: false, follow: false },
}

type SuccessPageProps = {
  searchParams: Promise<{ session_id?: string }>
}

export default async function PurchaseSuccessPage({ searchParams }: SuccessPageProps) {
  const { session_id: sessionId } = await searchParams
  let access: DownloadAccess | null = null

  if (isStripeSessionId(sessionId)) {
    try {
      const purchase = await verifyPaidPurchase(sessionId)
      if (purchase) access = getDownloadAccess(purchase)
    } catch (error) {
      console.error('[payments] Could not verify return from checkout', error)
    }
  }

  const supportEmail = process.env.SUPPORT_EMAIL
  const supportLine = supportEmail ? (
    <p className="confirmation-copy">
      Need help? Email <a href={`mailto:${supportEmail}`}>{supportEmail}</a> with the email you paid with.
    </p>
  ) : null

  return (
    <main className="purchase-page confirmation-page">
      <header className="site-header purchase-header">
        <Link className="wordmark" href="/" aria-label="Cirfan home">
          <span className="wordmark-mark">C</span>
          <span>CIRFAN</span>
        </Link>
        <Link className="header-link" href="/"><ArrowLeft aria-hidden="true" size={15} /> Back to the guide</Link>
      </header>

      <section className="confirmation-card" aria-live="polite">
        {access && access.state !== 'available' ? (
          <>
            <p className="eyebrow">DOWNLOAD UNAVAILABLE</p>
            <h1>
              {access.state === 'expired' ? 'This download link has expired.' : 'All downloads for this purchase were used.'}
            </h1>
            <p className="confirmation-copy">
              {access.state === 'expired'
                ? `Access ended on ${formatExpiry(access.expiresAt)}.`
                : 'Each purchase includes a limited number of downloads.'}
            </p>
            {supportLine}
          </>
        ) : access ? (
          <>
            <span className="confirmation-mark"><Check aria-hidden="true" size={25} /></span>
            <p className="eyebrow">PAYMENT CONFIRMED</p>
            <h1>Your next step is ready.</h1>
            <p className="confirmation-copy">
              You&apos;re in. We&apos;re also emailing a copy to the address you used at checkout. Save the workbook somewhere safe, then follow the steps below to turn it into something you can share with the world.
            </p>
            <AutoDownload
              href={`/api/pdf-download?session_id=${encodeURIComponent(sessionId!)}`}
              autoStart={!access.hasDownloaded}
              note={`This link works until ${formatExpiry(access.expiresAt)} with ${access.remaining} download${access.remaining === 1 ? '' : 's'} left.`}
            />

            <section className="success-next-steps" aria-labelledby="next-steps-title">
              <div className="success-steps-heading">
                <p className="eyebrow">YOUR FIRST FIVE MOVES</p>
                <h2 id="next-steps-title">Open it. Fill it in. Make it yours.</h2>
                <p>Follow the workbook at your own pace. Keep your downloaded copy: this page stops working when the link expires.</p>
              </div>
              <ol className="success-steps-list">
                <li>
                  <span className="success-step-number" aria-hidden="true">1</span>
                  <div><h3>Open your PDF</h3><p>Use Adobe Acrobat or open it in your browser, then fill out as much as you can.</p></div>
                </li>
                <li>
                  <span className="success-step-number" aria-hidden="true">2</span>
                  <div><h3>Save a fresh copy</h3><p>Press <kbd>Ctrl</kbd> + <kbd>S</kbd> (or <kbd>⌘</kbd> + <kbd>S</kbd> on Mac) and save your progress as a new file.</p></div>
                </li>
                <li>
                  <span className="success-step-number" aria-hidden="true">3</span>
                  <div><h3>Bring in your AI co-creator</h3><p>Upload your completed workbook to your favourite AI chat platform and answer its control questions.</p></div>
                </li>
                <li>
                  <span className="success-step-number" aria-hidden="true">4</span>
                  <div><h3>Build, then start creating</h3><p>Let your AI help shape the PDF, suggest video angles, and turn your plan into your first pieces of content.</p></div>
                </li>
                <li>
                  <span className="success-step-number" aria-hidden="true">5</span>
                  <div><h3>Make money with what you made</h3><p>Share your useful work, learn from real feedback, and work toward your first sale. Results depend on your product, audience, and effort.</p></div>
                </li>
              </ol>
            </section>
          </>
        ) : (
          <>
            <p className="eyebrow">PAYMENT STATUS</p>
            <h1>We&apos;re checking your payment.</h1>
            <p className="confirmation-copy">
              Your download unlocks once Stripe confirms the payment. Refresh this page in a moment, or return to the kit if you haven&apos;t checked out yet.
            </p>
            <Link className="button-primary" href="/purchase">
              Return to the kit <ArrowRight aria-hidden="true" size={17} />
            </Link>
          </>
        )}
      </section>

      <footer className="site-footer purchase-footer">
        <Link className="wordmark" href="/" aria-label="Cirfan home"><span className="wordmark-mark">C</span><span>CIRFAN</span></Link>
        <p>Useful knowledge deserves a good format.</p>
        <span>© {new Date().getFullYear()} Cirfan</span>
      </footer>
    </main>
  )
}
