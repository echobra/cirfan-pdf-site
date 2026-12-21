import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ArrowRight } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Page not found | Cirfan',
  description: 'This page could not be found. Return to the Cirfan guide or explore the PDF business kit.',
  robots: { index: false, follow: true },
}

export default function NotFound() {
  return (
    <main className="not-found-page">
      <header className="site-header">
        <Link className="wordmark" href="/" aria-label="CIRFAN home">
          <span className="wordmark-mark">C</span>
          <span>CIRFAN</span>
        </Link>
        <Link className="header-link" href="/">
          <ArrowLeft aria-hidden="true" size={15} /> Back to the guide
        </Link>
      </header>

      <section className="not-found-content" aria-labelledby="not-found-title">
        <p className="eyebrow">A WRONG TURN, NOT A DEAD END</p>
        <p className="not-found-code" aria-hidden="true">404</p>
        <h1 id="not-found-title">This page isn&apos;t in the guide.</h1>
        <p className="not-found-copy">
          The link may have moved, or the address may have a typo. Let&apos;s get you back to something useful.
        </p>
        <nav className="not-found-actions" aria-label="Helpful links">
          <Link className="button-primary" href="/">
            Return to the guide <ArrowRight aria-hidden="true" size={17} />
          </Link>
          <Link className="not-found-secondary" href="/purchase">
            Explore the PDF business kit
          </Link>
        </nav>
      </section>

      <footer className="site-footer not-found-footer">
        <Link className="wordmark" href="/" aria-label="CIRFAN home">
          <span className="wordmark-mark">C</span>
          <span>CIRFAN</span>
        </Link>
        <p>Useful knowledge deserves a good format.</p>
        <span>© {new Date().getFullYear()} Cirfan</span>
      </footer>
    </main>
  )
}
