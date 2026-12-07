import { forwardRef } from 'react'
import { cn } from '@/lib/utils'
import { controlSurfaceClass, isControlInvalid } from './input-utils'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, ...props }, ref) => {
    const isError = isControlInvalid(error, props['aria-invalid'])

    return (
      <input
        ref={ref}
        aria-invalid={isError ? true : undefined}
        className={cn(
          'flex h-8 w-full rounded px-3 text-sm',
          'placeholder:text-text-subtle',
          controlSurfaceClass(isError),
          'disabled:opacity-50 disabled:cursor-not-allowed',
          className
        )}
        {...props}
      />
    )
  }
)
Input.displayName = 'Input'
