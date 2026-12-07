import * as React from 'react'
import { cn } from '@/lib/utils'

export interface FormControlShellProps {
  id: string
  labelId?: string
  label?: React.ReactNode
  required?: boolean
  errorMessage?: string
  errorId: string
  hintContent?: React.ReactNode
  hintId: string
  fullWidth?: boolean
  className?: string
  labelClassName?: string
  footerRight?: React.ReactNode
  children: React.ReactNode
}

/** Shared label + control slot + accessible error/hint footer for Tier 2 form fields. */
export function FormControlShell({
  id,
  labelId,
  label,
  required = false,
  errorMessage,
  errorId,
  hintContent,
  hintId,
  fullWidth = false,
  className,
  labelClassName,
  footerRight,
  children,
}: FormControlShellProps) {
  const messageNode = errorMessage ? (
    <p id={errorId} role="alert" className={cn('text-2xs text-danger leading-tight', !footerRight && 'mt-1')}>
      {errorMessage}
    </p>
  ) : hintContent ? (
    <p id={hintId} className={cn('text-2xs text-text-muted leading-normal', !footerRight && 'mt-1')}>
      {hintContent}
    </p>
  ) : null

  return (
    <div className={cn('space-y-1 min-w-0', fullWidth && 'col-span-full', className)}>
      {label && (
        <label
          id={labelId}
          htmlFor={id}
          className={cn('block text-sm font-medium text-text leading-tight', labelClassName)}
        >
          {label}
          {required && (
            <span className="text-danger ms-0.5" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      {children}

      {footerRight ? (
        <div className="flex items-start justify-between gap-2 mt-1 min-h-[1.25rem]">
          <div className="min-w-0 flex-1">{messageNode}</div>
          {footerRight}
        </div>
      ) : (
        messageNode
      )}
    </div>
  )
}
