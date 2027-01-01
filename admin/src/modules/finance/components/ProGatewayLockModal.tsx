import { useNavigate } from 'react-router-dom'
import {
  CreditCard,
  Lock,
  Sparkles,
  Zap,
  CheckCircle2,
  Receipt,
  RefreshCw,
  Globe,
} from 'lucide-react'
import { Button, Modal, ModalFooter } from '@/components/ui'
import { __ } from '@/lib/i18n'

export interface ProGatewayLockModalProps {
  isOpen?: boolean
  open?: boolean
  onClose: () => void
}

export function ProGatewayLockModal({ isOpen, open, onClose }: ProGatewayLockModalProps) {
  const navigate = useNavigate()
  const isVisible = isOpen ?? open ?? false

  const handleUpgrade = () => {
    onClose()
    navigate('/pro-upgrade?feature=payment_gateways')
  }

  return (
    <Modal
      open={isVisible}
      onOpenChange={(val) => !val && onClose()}
      size="xl"
      className="max-h-[92vh]"
      title={
        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-500 shrink-0">
            <Lock size={15} />
          </div>
          <span className="font-bold text-text text-sm sm:text-base leading-snug">
            {__('Automated Online Payment Gateways', 'codeclove-school-management')}
          </span>
          <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-amber-500/15 text-amber-500 border border-amber-500/25">
            PRO
          </span>
        </div>
      }
      description={
        <span className="text-xs sm:text-sm leading-snug block">
          {__(
            'Accept online fee payments via Stripe, PayPal & Razorpay with automated invoice reconciliation. Offline cash, cheque, bank transfer, and UPI/QR receipt tracking stay available.',
            'codeclove-school-management'
          )}
        </span>
      }
    >
      <div className="space-y-4 sm:space-y-5">
        {/* Gateway options grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-3.5">
          {/* Stripe (Global & Cards) */}
          <div className="rounded-xl border border-border bg-bg-surface p-3.5 sm:p-4 flex flex-col justify-between gap-3 shadow-2xs min-w-0">
            <div className="space-y-2">
              <div className="flex flex-col items-start gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 shrink-0">
                    <Globe size={16} />
                  </div>
                  <h4 className="font-semibold text-sm text-text leading-tight">Stripe</h4>
                </div>
                <span className="inline-flex items-center whitespace-nowrap text-[11px] font-medium px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  {__('Global / Worldwide', 'codeclove-school-management')}
                </span>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                {__(
                  'Hosted Stripe Checkout sessions for major cards and supported digital wallets with webhook reconciliation.',
                  'codeclove-school-management'
                )}
              </p>
            </div>
            <ul className="text-2xs text-text-muted space-y-1 pt-2 border-t border-border/60">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                <span>{__('International cards & supported wallets', 'codeclove-school-management')}</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                <span>{__('Automatic webhook reconciliation', 'codeclove-school-management')}</span>
              </li>
            </ul>
          </div>

          {/* PayPal (Orders v2) */}
          <div className="rounded-xl border border-border bg-bg-surface p-3.5 sm:p-4 flex flex-col justify-between gap-3 shadow-2xs min-w-0">
            <div className="space-y-2">
              <div className="flex flex-col items-start gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-500 border border-blue-500/20 shrink-0">
                    <CreditCard size={16} />
                  </div>
                  <h4 className="font-semibold text-sm text-text leading-tight">PayPal</h4>
                </div>
                <span className="inline-flex items-center whitespace-nowrap text-[11px] font-medium px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                  {__('24 Currencies', 'codeclove-school-management')}
                </span>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                {__(
                  'Hosted PayPal Checkout (Orders v2) for student and guardian fee payments with instant order capture.',
                  'codeclove-school-management'
                )}
              </p>
            </div>
            <ul className="text-2xs text-text-muted space-y-1 pt-2 border-t border-border/60">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                <span>{__('OAuth2-secured hosted approval flow', 'codeclove-school-management')}</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                <span>{__('Idempotent webhook verification', 'codeclove-school-management')}</span>
              </li>
            </ul>
          </div>

          {/* Razorpay (Payment Links v1) */}
          <div className="rounded-xl border border-border bg-bg-surface p-3.5 sm:p-4 flex flex-col justify-between gap-3 shadow-2xs min-w-0">
            <div className="space-y-2">
              <div className="flex flex-col items-start gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-500 border border-sky-500/20 shrink-0">
                    <CreditCard size={16} />
                  </div>
                  <h4 className="font-semibold text-sm text-text leading-tight">Razorpay</h4>
                </div>
                <span className="inline-flex items-center whitespace-nowrap text-[11px] font-medium px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                  {__('UPI / Cards / NetBanking', 'codeclove-school-management')}
                </span>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                {__(
                  'Hosted Razorpay Payment Links for UPI, cards, and NetBanking with server-side payment verification.',
                  'codeclove-school-management'
                )}
              </p>
            </div>
            <ul className="text-2xs text-text-muted space-y-1 pt-2 border-t border-border/60">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                <span>{__('Exact-amount hosted checkout links', 'codeclove-school-management')}</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                <span>{__('HMAC-SHA256 webhook verification', 'codeclove-school-management')}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Benefits breakdown */}
        <div className="rounded-xl border border-border bg-bg-surface p-3.5 sm:p-4 space-y-3">
          <h4 className="text-xs font-semibold text-text uppercase tracking-wider flex items-center gap-1.5">
            <Zap size={14} className="text-amber-500 shrink-0" />
            <span>{__('Key Automation Benefits', 'codeclove-school-management')}</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <div className="text-xs font-medium text-text flex items-center gap-1.5">
                <Receipt size={13} className="text-brand" />
                <span>{__('Zero Manual Entry', 'codeclove-school-management')}</span>
              </div>
              <p className="text-2xs text-text-muted leading-relaxed">
                {__('No manual bank slip uploads or cashier ledger typing needed.', 'codeclove-school-management')}
              </p>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-medium text-text flex items-center gap-1.5">
                <RefreshCw size={13} className="text-brand" />
                <span>{__('Automatic Marking', 'codeclove-school-management')}</span>
              </div>
              <p className="text-2xs text-text-muted leading-relaxed">
                {__('Invoices instantly update to Paid when online webhook triggers.', 'codeclove-school-management')}
              </p>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-medium text-text flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-brand" />
                <span>{__('Instant Receipts', 'codeclove-school-management')}</span>
              </div>
              <p className="text-2xs text-text-muted leading-relaxed">
                {__('Digital PDF payment receipts generated and emailed automatically.', 'codeclove-school-management')}
              </p>
            </div>
          </div>
        </div>
      </div>

      <ModalFooter className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-4">
        <Button variant="secondary" onClick={onClose} className="w-full sm:w-auto">
          {__('Close', 'codeclove-school-management')}
        </Button>
        <Button
          variant="default"
          onClick={handleUpgrade}
          className="w-full sm:w-auto gap-1.5 shadow-xs"
        >
          <Sparkles size={14} />
          <span>{__('Upgrade to CodeClove School Management Pro', 'codeclove-school-management')}</span>
        </Button>
      </ModalFooter>
    </Modal>
  )
}
export default ProGatewayLockModal
