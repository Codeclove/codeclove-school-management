/**
 * finance-utils.ts — Shared display helpers for the finance module.
 */
import { resolveBadgeVariant } from '@/components/ui'

export const getStatusVariant = resolveBadgeVariant

const METHOD_LABELS: Record<string, string> = {
  cash: 'Cash', bank_transfer: 'Bank Transfer', cheque: 'Cheque',
  upi: 'UPI / QR', card: 'Card', razorpay: 'Razorpay',
  stripe: 'Stripe', paypal: 'PayPal', other: 'Other',
}
export const getMethodLabel = (m: string): string => METHOD_LABELS[m] || m
