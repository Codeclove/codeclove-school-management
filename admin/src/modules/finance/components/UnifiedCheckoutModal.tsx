/**
 * Unified Payment Checkout Modal Component.
 *
 * Provides a unified modal to initiate payment checkout sessions for an invoice
 * supporting multiple payment gateways (Stripe, PayPal, and Razorpay).
 */
import { useState, useEffect } from 'react'
import {
  CreditCard,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Wallet,
  Check,
} from 'lucide-react'
import { Button, Modal, ModalFooter, Input, Spinner } from '@/components/ui'
import { useGatewaysConfig, useCreateCheckoutSession, type GatewayClientConfig } from '@/api/gateways'
import { useFormatter } from '@/lib/formatter'
import { useToast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { __, sprintf } from '@/lib/i18n'

export interface UnifiedCheckoutModalProps {
  open: boolean
  onClose: () => void
  invoice: {
    id: number
    invoice_number: string
    currency: string
    balance_minor: number
    total_minor: number
    student_name?: string
    guardian_email?: string
  }
  defaultGateway?: 'stripe' | 'paypal' | 'razorpay'
  onPaymentSuccess?: () => void
}

export function UnifiedCheckoutModal({
  open,
  onClose,
  invoice,
  defaultGateway,
  onPaymentSuccess,
}: UnifiedCheckoutModalProps) {
  const toast = useToast()
  const { formatCurrency } = useFormatter()
  const isPro = typeof window === 'undefined' || window.CodeCloveConfig?.isPro !== false

  const { data: configData, isLoading: isLoadingConfig } = useGatewaysConfig({ enabled: isPro })
  const checkoutMutation = useCreateCheckoutSession()

  const [amountMinor, setAmountMinor] = useState<number>(invoice.balance_minor)
  const [payerEmail, setPayerEmail] = useState<string>(invoice.guardian_email || '')
  const [sessionUrl, setSessionUrl] = useState<string | null>(null)
  const [selectedGateway, setSelectedGateway] = useState<'stripe' | 'paypal' | 'razorpay'>('stripe')

  // Get active gateways list
  const activeGateways = configData?.gateways
    ? (Object.values(configData.gateways) as GatewayClientConfig[]).filter((cfg) => cfg.enabled)
    : []

  const isStripeAvailable = Boolean(configData?.gateways?.stripe?.enabled)
  const isPaypalAvailable = Boolean(configData?.gateways?.paypal?.enabled)
  const isRazorpayAvailable = Boolean(configData?.gateways?.razorpay?.enabled)

  // Auto-select preferred gateway when configuration loads
  useEffect(() => {
    if (defaultGateway && configData?.gateways?.[defaultGateway]?.enabled) {
      setSelectedGateway(defaultGateway)
    } else if (isStripeAvailable) {
      setSelectedGateway('stripe')
    } else if (isPaypalAvailable) {
      setSelectedGateway('paypal')
    } else if (isRazorpayAvailable) {
      setSelectedGateway('razorpay')
    }
  }, [defaultGateway, isStripeAvailable, isPaypalAvailable, isRazorpayAvailable, configData])

  // Reset inputs when modal opens with new invoice
  useEffect(() => {
    if (open) {
      setAmountMinor(invoice.balance_minor)
      setPayerEmail(invoice.guardian_email || '')
      setSessionUrl(null)
    }
  }, [open, invoice.balance_minor, invoice.guardian_email])

  const handleStartCheckout = async () => {
    try {
      const currentUrl = window.location.href
      const baseUrl = currentUrl.split('?')[0]

      const successUrl =
        selectedGateway === 'stripe'
          ? `${baseUrl}?payment_status=success&session_id={CHECKOUT_SESSION_ID}&gateway=stripe`
          : selectedGateway === 'paypal'
            ? `${baseUrl}?payment_status=success&gateway=paypal`
            : `${baseUrl}?payment_status=success&gateway=razorpay&invoice_id=${invoice.id}`

      const cancelUrl = `${baseUrl}?payment_status=cancelled&gateway=${selectedGateway}`

      const res = await checkoutMutation.mutateAsync({
        invoice_id: invoice.id,
        gateway: selectedGateway,
        amount_minor: amountMinor,
        customer_email: payerEmail || undefined,
        success_url: successUrl,
        cancel_url: cancelUrl,
      })

      if (res.url) {
        setSessionUrl(res.url)
        // Automatically open checkout URL in new tab / window
        window.open(res.url, '_blank', 'noopener,noreferrer')
        toast.success(
          sprintf(
            /* translators: %s: gateway name */
            __('%s checkout session initiated.', 'codeclove-school-management'),
            selectedGateway === 'paypal' ? 'PayPal' : selectedGateway === 'razorpay' ? 'Razorpay' : 'Stripe'
          )
        )
      }
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } }; message?: string }
      const msg =
        errorObj?.response?.data?.message ||
        errorObj?.message ||
        __('Failed to initialize payment checkout.', 'codeclove-school-management')
      toast.error(msg)
    }
  }

  const handleReset = () => {
    setSessionUrl(null)
    onClose()
  }

  const selectedGatewayConfig = configData?.gateways?.[selectedGateway]
  const isSelectedTestMode = selectedGatewayConfig?.test_mode ?? false

  return (
    <Modal
      open={open}
      onOpenChange={(val) => !val && handleReset()}
      title={sprintf(
        /* translators: %s: invoice number */
        __('Pay Invoice #%s Online', 'codeclove-school-management'),
        invoice.invoice_number
      )}
      size="lg"
    >
      <div className="space-y-4 py-2">
        {sessionUrl ? (
          <div className="p-5 rounded-xl border bg-success-dim border-success/30 text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-success mx-auto animate-in zoom-in-50 duration-200" />
            <div className="space-y-1">
              <h4 className="font-semibold text-text text-sm">
                {selectedGateway === 'paypal'
                  ? __('PayPal Checkout Session Created', 'codeclove-school-management')
                  : selectedGateway === 'razorpay'
                    ? __('Razorpay Payment Link Created', 'codeclove-school-management')
                    : __('Stripe Checkout Session Created', 'codeclove-school-management')}
              </h4>
              <p className="text-xs text-text-muted max-w-sm mx-auto">
                {selectedGateway === 'paypal'
                  ? __(
                      'A secure PayPal window has been opened. Log in to your PayPal account or pay with card to complete payment.',
                      'codeclove-school-management'
                    )
                  : selectedGateway === 'razorpay'
                    ? __(
                        'A secure Razorpay payment link has been opened. Pay via UPI, card, or NetBanking to complete payment.',
                        'codeclove-school-management'
                      )
                    : __(
                        'A secure Stripe Checkout window has been opened. Complete your payment card details there.',
                        'codeclove-school-management'
                      )}
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
              <a
                href={sessionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-brand text-text-inverted hover:bg-brand-strong transition-colors shadow-sm w-full sm:w-auto"
              >
                <span>
                  {selectedGateway === 'paypal'
                    ? __('Continue to PayPal', 'codeclove-school-management')
                    : selectedGateway === 'razorpay'
                      ? __('Continue to Razorpay', 'codeclove-school-management')
                      : __('Resume Stripe Checkout', 'codeclove-school-management')}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSessionUrl(null)
                  onPaymentSuccess?.()
                }}
                className="text-xs w-full sm:w-auto"
              >
                {__('I Have Completed Payment', 'codeclove-school-management')}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* Invoice Overview Card */}
            <div className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-bg-surface">
              <div>
                <p className="text-xs text-text-muted font-medium">
                  {__('Remaining Balance Due', 'codeclove-school-management')}
                </p>
                <p className="text-xl font-bold text-text tabular-nums">
                  {formatCurrency(invoice.balance_minor)}
                </p>
                {invoice.student_name && (
                  <p className="text-[11px] text-text-muted mt-0.5">
                    {sprintf(
                      /* translators: %s: student name */
                      __('Student: %s', 'codeclove-school-management'),
                      invoice.student_name
                    )}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-text-muted font-medium">
                  {__('Invoice Total', 'codeclove-school-management')}
                </p>
                <p className="text-sm font-semibold text-text-muted tabular-nums">
                  {formatCurrency(invoice.total_minor)}
                </p>
                <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-mono uppercase border border-border text-text-muted mt-1">
                  {invoice.currency}
                </span>
              </div>
            </div>

            {/* Gateway Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-text flex items-center justify-between">
                <span>{__('Select Payment Method', 'codeclove-school-management')}</span>
                {isSelectedTestMode && (
                  <span className="text-[10px] font-normal text-warning bg-warning-dim px-2 py-0.5 rounded-full border border-warning/30">
                    {__('Sandbox Active', 'codeclove-school-management')}
                  </span>
                )}
              </label>

              {isLoadingConfig ? (
                <div className="flex items-center justify-center py-6 border border-border rounded-xl bg-bg-surface">
                  <Spinner className="w-5 h-5 text-brand" />
                  <span className="text-xs text-text-muted ml-2">
                    {__('Loading payment options...', 'codeclove-school-management')}
                  </span>
                </div>
              ) : activeGateways.length === 0 ? (
                <div className="p-4 rounded-xl border border-danger/30 bg-danger-dim text-center space-y-1">
                  <AlertCircle className="w-6 h-6 text-danger mx-auto" />
                  <p className="text-xs font-semibold text-danger">
                    {__('No Payment Gateways Configured', 'codeclove-school-management')}
                  </p>
                  <p className="text-[11px] text-text-muted">
                    {isPro
                      ? __(
                          'Please configure and enable Stripe, PayPal, or Razorpay in Settings → Payment Gateways to accept online payments.',
                          'codeclove-school-management'
                        )
                      : __(
                          'Online payment gateways are available in CodeClove School Management Pro.',
                          'codeclove-school-management'
                        )}
                  </p>
                </div>
              ) : (
                <div
                  className={cn(
                    'grid grid-cols-1 gap-2.5',
                    activeGateways.length === 3
                      ? 'sm:grid-cols-3'
                      : activeGateways.length === 2
                        ? 'sm:grid-cols-2'
                        : 'sm:grid-cols-1'
                  )}
                >
                  {[
                    {
                      id: 'stripe' as const,
                      available: isStripeAvailable,
                      icon: CreditCard,
                      title: __('Credit / Debit Card', 'codeclove-school-management'),
                      desc: __('Cards, Apple & Google Pay', 'codeclove-school-management'),
                    },
                    {
                      id: 'paypal' as const,
                      available: isPaypalAvailable,
                      icon: Wallet,
                      title: __('PayPal & Pay Later', 'codeclove-school-management'),
                      desc: __('Wallet, Pay in 4 & Venmo', 'codeclove-school-management'),
                    },
                    {
                      id: 'razorpay' as const,
                      available: isRazorpayAvailable,
                      icon: Wallet,
                      title: __('Razorpay', 'codeclove-school-management'),
                      desc: __('UPI, Cards & NetBanking', 'codeclove-school-management'),
                    },
                  ]
                    .filter((g) => g.available)
                    .map((g) => {
                      const isSelected = selectedGateway === g.id
                      const Icon = g.icon
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setSelectedGateway(g.id)}
                          className={cn(
                            'relative flex flex-col p-3 rounded-xl border text-left transition-all duration-150 min-w-0',
                            isSelected
                              ? 'border-brand ring-2 ring-brand/20 bg-brand-dim shadow-xs'
                              : 'border-border hover:border-border-strong hover:bg-hover-bg'
                          )}
                        >
                          <div className="flex items-center justify-between mb-2 w-full">
                            <div className="w-8 h-8 rounded-lg bg-brand-dim text-brand flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div
                              className={cn(
                                'w-4 h-4 rounded-full border flex items-center justify-center transition-colors shrink-0',
                                isSelected
                                  ? 'border-brand bg-brand text-text-inverted'
                                  : 'border-border-strong'
                              )}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-text leading-tight">{g.title}</span>
                          <span className="text-[11px] text-text-subtle mt-0.5 leading-snug">{g.desc}</span>
                        </button>
                      )
                    })}
                </div>
              )}
            </div>

            {/* Inputs: Amount and Payer Email */}
            <div className="space-y-3 pt-1">
              <div>
                <label className="text-xs font-medium text-text block mb-1">
                  {__('Payment Amount', 'codeclove-school-management')}
                </label>
                <div className="relative">
                  <Input
                    type="number"
                    step="0.01"
                    min="1"
                    max={(invoice.balance_minor / 100).toString()}
                    value={(amountMinor / 100).toString()}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0
                      setAmountMinor(Math.round(val * 100))
                    }}
                    className="pr-14 text-sm font-semibold font-mono tabular-nums"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-text-subtle uppercase font-bold">
                    {invoice.currency}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1 text-[11px] text-text-subtle">
                  <span>{__('Partial payments accepted.', 'codeclove-school-management')}</span>
                  {amountMinor !== invoice.balance_minor && (
                    <button
                      type="button"
                      onClick={() => setAmountMinor(invoice.balance_minor)}
                      className="text-brand hover:underline font-medium"
                    >
                      {__('Reset to full balance', 'codeclove-school-management')}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-text block mb-1">
                  {__('Receipt / Confirmation Email', 'codeclove-school-management')}
                </label>
                <Input
                  type="email"
                  value={payerEmail}
                  onChange={(e) => setPayerEmail(e.target.value)}
                  placeholder="parent@example.com"
                  className="text-sm"
                />
              </div>
            </div>

            {/* Security Notice */}
            <div className="p-3 rounded-xl border border-border bg-bg-surface flex items-start gap-2.5 text-xs text-text-muted">
              <ShieldCheck className="w-4 h-4 text-brand shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                {selectedGateway === 'paypal'
                  ? __(
                      'Encrypted checkout via PayPal REST API. You will be redirected to PayPal to authorize the payment securely.',
                      'codeclove-school-management'
                    )
                  : selectedGateway === 'razorpay'
                    ? __(
                        'Encrypted checkout via Razorpay Payment Links. You will be redirected to Razorpay to pay via UPI, card, or NetBanking.',
                        'codeclove-school-management'
                      )
                    : __(
                        '256-bit encrypted checkout via Stripe. Cardholder credentials are tokenized directly with Stripe and never touch our servers.',
                        'codeclove-school-management'
                      )}
              </div>
            </div>
          </>
        )}
      </div>

      <ModalFooter>
        <Button variant="secondary" size="sm" onClick={handleReset}>
          {sessionUrl ? __('Close', 'codeclove-school-management') : __('Cancel', 'codeclove-school-management')}
        </Button>

        {!sessionUrl && (
          <Button
            size="sm"
            onClick={handleStartCheckout}
            disabled={
              checkoutMutation.isPending ||
              amountMinor <= 0 ||
              activeGateways.length === 0 ||
              isLoadingConfig
            }
            className="gap-2"
          >
            {checkoutMutation.isPending ? (
              <Spinner className="w-4 h-4" />
            ) : selectedGateway === 'paypal' || selectedGateway === 'razorpay' ? (
              <Wallet className="w-4 h-4" />
            ) : (
              <CreditCard className="w-4 h-4" />
            )}
            {sprintf(
              /* translators: 1: formatted amount, 2: gateway name */
              __('Pay %1$s via %2$s', 'codeclove-school-management'),
              formatCurrency(amountMinor),
              selectedGateway === 'paypal' ? 'PayPal' : selectedGateway === 'razorpay' ? 'Razorpay' : 'Stripe'
            )}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  )
}
