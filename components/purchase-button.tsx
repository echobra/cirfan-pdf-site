'use client'

import { useRef, useState } from 'react'
import { ArrowRight, LoaderCircle } from 'lucide-react'

export function PurchaseButton() {
  const requestKey = useRef<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function beginCheckout() {
    if (isLoading) return

    requestKey.current ??= crypto.randomUUID()
    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: requestKey.current }),
      })
      const result = await response.json() as { url?: string; error?: string; code?: string }

      if (!response.ok || !result.url) {
        if (result.code === 'RESTART_PURCHASE') requestKey.current = null
        setError(result.error ?? 'Checkout could not be started. Please try again.')
        return
      }

      const checkoutUrl = new URL(result.url)
      if (checkoutUrl.protocol !== 'https:') {
        throw new Error('Secure checkout URL was invalid')
      }
      window.location.assign(checkoutUrl.href)
    } catch {
      setError('Secure checkout is temporarily unavailable. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="purchase-action">
      <button
        className="button-primary purchase-button"
        type="button"
        onClick={beginCheckout}
        disabled={isLoading}
        aria-busy={isLoading}
      >
        {isLoading ? (
          <>
            Opening secure checkout <LoaderCircle aria-hidden="true" size={17} className="animate-spin" />
          </>
        ) : (
          <>
            Continue to secure checkout <ArrowRight aria-hidden="true" size={17} />
          </>
        )}
      </button>
      <p className="purchase-error" aria-live="polite" role={error ? 'alert' : undefined}>
        {error ?? ''}
      </p>
    </div>
  )
}
