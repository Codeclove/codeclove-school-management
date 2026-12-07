import { forwardRef } from 'react'
import { cn } from '@/lib/utils'
import { controlSurfaceClass, isControlInvalid } from './input-utils'

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, error, ...props }, ref) => {
    const isError = isControlInvalid(error, props['aria-invalid'])

    return (
      <textarea
        ref={ref}
        aria-invalid={isError ? true : undefined}
        className={cn(
          'flex min-h-[80px] w-full rounded px-3 py-2 text-sm leading-relaxed',
          'placeholder:text-text-subtle',
          controlSurfaceClass(isError),
          'resize-y',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          className
        )}
        {...props}
      />
    )
  }
)
Textarea.displayName = 'Textarea'
