import type { AriaAttributes } from 'react'
import { cn } from '@/lib/utils'

/** Returns true when a form control is invalid via prop or ARIA state. */
export function isControlInvalid(
  error?: boolean,
  ariaInvalid?: AriaAttributes['aria-invalid']
): boolean {
  return Boolean(error || ariaInvalid === true || ariaInvalid === 'true')
}

/**
 * Shared recessed surface, border, and focus classes for form controls
 * (inputs, textareas, selects, comboboxes) so controls contrast cleanly
 * against elevated cards in both light and dark themes.
 */
export function controlSurfaceClass(isError = false, isOpen = false): string {
  return cn(
    'border shadow-xs text-text transition-colors duration-100 outline-none focus:outline-none',
    isOpen
      ? 'bg-bg-surface border-brand ring-2 ring-brand-dim'
      : cn(
          'bg-bg-surface disabled:bg-bg-base',
          isError
            ? 'border-danger focus:ring-danger focus-visible:ring-1 focus-visible:ring-danger'
            : 'border-border hover:border-slate-400 dark:hover:border-border-strong focus:border-brand focus:ring-2 focus:ring-brand-dim'
        )
  )
}
