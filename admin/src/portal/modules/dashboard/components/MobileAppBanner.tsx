/**
 * Dismissible "Get the Mobile App" onboarding card for the Student & Guardian Web Portal.
 *
 * Displays the school's pairing QR code (vector SVG), a 1-tap Copy School URL
 * button (for parents reading on their phone), and optional store buttons.
 */

import React, { useEffect, useRef, useState } from 'react'
import { Check, Copy, Smartphone, X } from 'lucide-react'
import { __ } from '@/lib/i18n'
import { Button, Card, QRCode } from '@/components/ui'

export const MobileAppBanner: React.FC = () => {
  const mobileApp = window.CodeClovePortalConfig?.mobileApp
  const storageKey = `ccsm_portal_mobile_banner_dismissed:${mobileApp?.siteUrl || 'default'}`

  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(storageKey) === '1'
    } catch {
      return false
    }
  })
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  if (!mobileApp?.enabled || !mobileApp.siteUrl || dismissed) {
    return null
  }

  const handleDismiss = () => {
    setDismissed(true)
    try {
      window.localStorage.setItem(storageKey, '1')
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  }

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(mobileApp.siteUrl)
      setCopied(true)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false)
        timerRef.current = null
      }, 2000)
    } catch {
      // Ignore clipboard failures on non-secure contexts.
    }
  }

  return (
    <Card className="relative rounded-xl border border-brand/25 bg-bg-surface p-4 sm:p-5 shadow-card">
      <button
        type="button"
        onClick={handleDismiss}
        aria-label={__( 'Dismiss mobile app banner', 'codeclove-school-management' )}
        className="absolute top-3 end-3 p-1.5 rounded-lg text-text-muted hover:text-text hover:bg-hover-bg transition-colors"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>

      <div className="flex flex-col sm:flex-row sm:items-center gap-4 pe-8">
        <div className="hidden sm:flex bg-white p-2 rounded-lg border border-border shrink-0">
          <QRCode value={mobileApp.pairingPayload} size={76} />
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-2xs font-bold uppercase tracking-wider text-brand">
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{__( 'Mobile App', 'codeclove-school-management' )}</span>
          </div>
          <h3 className="text-sm sm:text-base font-bold text-text leading-snug">
            {__( 'Take your school portal on the go', 'codeclove-school-management' )}
          </h3>
          <p className="text-xs text-text-muted leading-relaxed">
            {__( 'Scan the QR code in the CodeClove School app or copy your school URL below to get instant attendance, exam, and fee alerts.', 'codeclove-school-management' )}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleCopyUrl()}
              className="gap-1.5 ps-2.5 pe-3"
            >
              {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>
                {copied
                  ? __( 'Copied URL', 'codeclove-school-management' )
                  : __( 'Copy School URL', 'codeclove-school-management' )}
              </span>
            </Button>

            {mobileApp.androidUrl && (
              <a
                href={mobileApp.androidUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-lg bg-text text-bg-surface px-3 h-8 text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                {__( 'Google Play', 'codeclove-school-management' )}
              </a>
            )}
            {mobileApp.iosUrl && (
              <a
                href={mobileApp.iosUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-lg border border-border bg-bg-surface text-text px-3 h-8 text-xs font-semibold hover:bg-hover-bg transition-colors"
              >
                {__( 'App Store', 'codeclove-school-management' )}
              </a>
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}
