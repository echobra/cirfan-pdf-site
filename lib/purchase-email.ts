// lib/purchase-email.ts
import 'server-only'

import { loadPdfFile } from '@/lib/downloads'
import { PDF_PRODUCT } from '@/lib/products'
import { getSupabaseAdmin } from '@/lib/supabase-admin'

const ATTACHMENT_NAME = 'Build-a-PDF-Business-With-AI.pdf'

/** Thrown when Stripe should retry the webhook later. */
export class RetryableEmailError extends Error {}

type ResendResult =
  | { ok: true; id: string }
  | { ok: false; status: number; message: string }

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function buildEmail() {
  const support = process.env.SUPPORT_EMAIL
  const address = process.env.EMAIL_MAILING_ADDRESS

  const text = [
    'Thanks for your purchase.',
    '',
    `Your copy of "${PDF_PRODUCT.name}" is attached to this email as a PDF.`,
    '',
    'How to start:',
    '1. Open the PDF in Adobe Acrobat, Preview or Chrome.',
    '2. Fill in as much as you can. Blank fields are fine, the AI will ask about them.',
    '3. Save a copy with Ctrl+S (Cmd+S on Mac).',
    '4. Upload your filled-in workbook to your AI chat and follow Part 5.',
    '',
    'No income or business results are promised or implied.',
    support ? `\nQuestions? Reply to this email or write to ${support}.` : '',
    '',
    '---',
    `You are receiving this because you bought ${PDF_PRODUCT.name} from Cirfan.`,
    address ? `Cirfan, ${address}` : 'Cirfan',
  ].join('\n')

  const supportHtml = support
    ? `<p style="margin:0 0 16px">Questions? Reply to this email or write to <a href="mailto:${escapeHtml(support)}">${escapeHtml(support)}</a>.</p>`
    : ''

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f7f4eb;font-family:Arial,Helvetica,sans-serif;color:#1d1d1b">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
<p style="margin:0 0 8px;font-size:12px;letter-spacing:.08em;color:#6b6b66">CIRFAN</p>
<h1 style="margin:0 0 16px;font-size:22px">Your workbook is attached.</h1>
<p style="margin:0 0 16px">Thanks for your purchase. Your copy of <strong>${escapeHtml(PDF_PRODUCT.name)}</strong> is attached to this email as a PDF.</p>
<p style="margin:0 0 8px"><strong>How to start</strong></p>
<ol style="margin:0 0 16px;padding-left:20px">
<li>Open the PDF in Adobe Acrobat, Preview or Chrome.</li>
<li>Fill in as much as you can. Blank fields are fine, the AI will ask about them.</li>
<li>Save a copy with Ctrl+S (Cmd+S on Mac).</li>
<li>Upload your filled-in workbook to your AI chat and follow Part 5.</li>
</ol>
<p style="margin:0 0 16px;color:#6b6b66;font-size:13px">No income or business results are promised or implied.</p>
${supportHtml}
</div>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;color:#6b6b66">You are receiving this because you bought ${escapeHtml(PDF_PRODUCT.name)} from Cirfan.<br>${escapeHtml(address ? `Cirfan, ${address}` : 'Cirfan')}</p>
</body></html>`

  return { text, html }
}

async function sendWithResend(to: string, pdf: Uint8Array, idempotencyKey: string): Promise<ResendResult> {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  if (!apiKey || !from) throw new RetryableEmailError('RESEND_API_KEY or EMAIL_FROM is not set')

  const { text, html } = buildEmail()
  const replyTo = process.env.EMAIL_REPLY_TO ?? process.env.SUPPORT_EMAIL

  let response: Response
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [to],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject: `Your PDF: ${PDF_PRODUCT.name}`,
        text,
        html,
        attachments: [{ filename: ATTACHMENT_NAME, content: Buffer.from(pdf).toString('base64') }],
        tags: [{ name: 'type', value: 'pdf_purchase' }],
      }),
      signal: AbortSignal.timeout(15_000),
    })
  } catch (error) {
    // Network error or timeout: Resend may or may not have sent it, so keep the same key.
    throw new RetryableEmailError(`Resend request failed: ${String(error)}`)
  }

  const body = await response.json().catch(() => ({})) as { id?: string; message?: string; name?: string }
  if (response.ok && body.id) return { ok: true, id: body.id }
  return { ok: false, status: response.status, message: `${body.name ?? 'error'}: ${body.message ?? 'unknown'}` }
}

async function recordFailure(purchaseId: string, message: string, newKey: boolean, keyVersion: number) {
  await getSupabaseAdmin()
    .from('pdf_purchases')
    .update({
      purchase_email_status: 'failed',
      purchase_email_last_error: message.slice(0, 500),
      ...(newKey ? { purchase_email_key_version: keyVersion + 1 } : {}),
    })
    .eq('id', purchaseId)
    .eq('purchase_email_status', 'sending')
}

/**
 * Sends the purchase email with the PDF attached, once per purchase, and records the
 * result in pdf_purchases. Throws RetryableEmailError when the webhook should return
 * 500 so Stripe retries (Stripe retries for up to 3 days).
 */
export async function sendPurchaseEmail(purchaseId: string) {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.rpc('claim_purchase_email', { p_purchase_id: purchaseId })
  if (error) throw error
  const claim = (Array.isArray(data) ? data[0] : data) as
    | { purchase_id: string; customer_email: string; attempt: number; key_version: number }
    | null
    | undefined

  if (!claim) {
    const { data: row, error: rowError } = await supabase
      .from('pdf_purchases')
      .select('purchase_email_status,customer_email,purchase_email_attempts')
      .eq('id', purchaseId)
      .maybeSingle()
    if (rowError) throw rowError
    if (row?.purchase_email_status === 'sending') {
      throw new RetryableEmailError('Another delivery is sending this email right now')
    }
    if (row && row.purchase_email_status !== 'sent') {
      console.error('[email] Purchase email not sent and will not be retried', {
        purchaseId,
        hasEmail: Boolean(row.customer_email),
        attempts: row.purchase_email_attempts,
      })
    }
    return
  }

  // Resend skips a repeat send with the same key for 24 hours. The key only changes after
  // Resend clearly rejected a request, so a retry after a timeout can never send twice.
  const idempotencyKey = `pdf-purchase-email/${claim.purchase_id}/${claim.key_version}`

  let pdf: Uint8Array
  try {
    pdf = await loadPdfFile()
  } catch (loadError) {
    await recordFailure(claim.purchase_id, `PDF load failed: ${String(loadError)}`, false, claim.key_version)
    throw new RetryableEmailError('PDF could not be loaded for the email')
  }

  let result: ResendResult
  try {
    result = await sendWithResend(claim.customer_email, pdf, idempotencyKey)
  } catch (sendError) {
    await recordFailure(claim.purchase_id, String(sendError), false, claim.key_version)
    throw sendError
  }

  if (!result.ok) {
    // 4xx (except 409 "still in progress" and 429 rate limit) means Resend rejected it and sent nothing.
    const rejected = result.status >= 400 && result.status < 500 && result.status !== 409 && result.status !== 429
    await recordFailure(claim.purchase_id, `Resend ${result.status} ${result.message}`, rejected, claim.key_version)
    throw new RetryableEmailError(`Resend ${result.status} ${result.message}`)
  }

  const { error: updateError } = await supabase
    .from('pdf_purchases')
    .update({
      purchase_email_status: 'sent',
      purchase_email_sent_at: new Date().toISOString(),
      purchase_email_provider_id: result.id,
      purchase_email_last_error: null,
    })
    .eq('id', claim.purchase_id)

  if (updateError) {
    // Email went out; a retry reuses the same key, so Resend will not send it again.
    throw new RetryableEmailError(`Email sent (${result.id}) but could not be recorded`)
  }
}
