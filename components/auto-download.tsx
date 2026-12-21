// components/auto-download.tsx
'use client'

import { useEffect, useRef } from 'react'
import { Download } from 'lucide-react'

type AutoDownloadProps = {
  href: string
  /** Only true on the first visit, so refreshing the page doesn't burn downloads. */
  autoStart: boolean
  note: string
}

export function AutoDownload({ href, autoStart, note }: AutoDownloadProps) {
  const hasStarted = useRef(false)

  useEffect(() => {
    if (!autoStart || hasStarted.current) return

    const timeoutId = window.setTimeout(() => {
      hasStarted.current = true
      const link = document.createElement('a')
      link.href = href
      link.download = 'Build-a-PDF-Business-With-AI.pdf'
      link.rel = 'noreferrer'
      document.body.append(link)
      link.click()
      link.remove()
    }, 150)

    return () => window.clearTimeout(timeoutId)
  }, [href, autoStart])

  return (
    <div className="download-action">
      <a className="button-primary" href={href} download="Build-a-PDF-Business-With-AI.pdf">
        Download your PDF <Download aria-hidden="true" size={17} />
      </a>
      <p className="confirmation-note" role="status">
        {autoStart
          ? `Your download should start automatically. If it doesn't, use the button above. ${note}`
          : note}
      </p>
    </div>
  )
}
