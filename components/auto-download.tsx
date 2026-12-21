'use client'

import { useEffect, useRef } from 'react'
import { Download } from 'lucide-react'

type AutoDownloadProps = {
  href: string
}

export function AutoDownload({ href }: AutoDownloadProps) {
  const hasStarted = useRef(false)

  useEffect(() => {
    if (hasStarted.current) return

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
  }, [href])

  return (
    <div className="download-action">
      <a className="button-primary" href={href} download="Build-a-PDF-Business-With-AI.pdf">
        Download your PDF <Download aria-hidden="true" size={17} />
      </a>
      <p className="confirmation-note" role="status">
        Your download should start automatically. If it doesn&apos;t, use the button above.
      </p>
    </div>
  )
}
