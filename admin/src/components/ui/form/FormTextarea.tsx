import * as React from 'react'
import {
  type UseFormRegister,
  type UseFormWatch,
  type FieldValues,
  type FieldPath,
} from 'react-hook-form'
import { Textarea, type TextareaProps } from '@/components/ui/Textarea'
import { cn } from '@/lib/utils'
import { FormControlShell } from './FormControlShell'
import { getFieldA11y, useRegisteredField } from './form-utils'

export interface FormTextareaProps<TFieldValues extends FieldValues = FieldValues>
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'name'> {
  /** Form field key path */
  name: FieldPath<TFieldValues> | string
  /** Visible label text */
  label?: React.ReactNode
  /** Mark field as required */
  required?: boolean
  /** Explanatory hint text below textarea */
  hint?: React.ReactNode
  /** Explanatory description below textarea (alias for hint) */
  description?: React.ReactNode
  /** Manual error override */
  error?: string
  /** Whether to render character counter */
  showCharCount?: boolean
  /** Expand across full grid width (defaults to true for textareas) */
  fullWidth?: boolean
  /** Outer container class */
  className?: string
  /** Inner <textarea> element class */
  textareaClassName?: string
  /** Label class */
  labelClassName?: string
  /** Optional register function passed explicitly */
  register?: UseFormRegister<TFieldValues> | ((name: string, options?: unknown) => Record<string, unknown>) | ((...args: unknown[]) => unknown)
  /** Optional watch function passed explicitly when used outside FormProvider */
  watch?: UseFormWatch<TFieldValues> | ((name: string) => unknown)
}

/**
 * Tier 2 FormTextarea — Accessible multiline textarea bound to react-hook-form context or direct register prop.
 * Complies with WCAG AA form accessibility: deterministic IDs, explicit label linkage,
 * aria-invalid, character counter, and aria-describedby for error/hint narration.
 */
export function FormTextarea<TFieldValues extends FieldValues = FieldValues>({
  name,
  label,
  register: propRegister,
  watch: propWatch,
  required = false,
  hint,
  description,
  error,
  maxLength,
  showCharCount = false,
  fullWidth = true,
  rows = 3,
  placeholder,
  disabled,
  className,
  textareaClassName,
  labelClassName,
  id,
  ...props
}: FormTextareaProps<TFieldValues>) {
  const { formContext, errorMessage, registeredProps } = useRegisteredField(name, propRegister, disabled, error)
  const watch = (propWatch ?? formContext?.watch) as ((name: FieldPath<TFieldValues>) => unknown) | undefined
  const hintContent = description ?? hint

  const { id: textareaId, errorId, hintId, describedBy } = getFieldA11y(
    'textarea',
    name,
    id,
    Boolean(errorMessage),
    Boolean(hintContent)
  )

  const hasCharCounter = showCharCount || maxLength !== undefined
  const rawWatchedValue: unknown =
    hasCharCounter && watch
      ? watch(name as unknown as FieldPath<TFieldValues>)
      : undefined
  const currentLength =
    typeof rawWatchedValue === 'string'
      ? rawWatchedValue.length
      : typeof rawWatchedValue === 'number'
      ? String(rawWatchedValue).length
      : 0

  return (
    <FormControlShell
      id={textareaId}
      label={label}
      required={required}
      errorMessage={errorMessage}
      errorId={errorId}
      hintContent={hintContent}
      hintId={hintId}
      fullWidth={fullWidth}
      className={className}
      labelClassName={labelClassName}
      footerRight={
        hasCharCounter ? (
          <span
            className={cn(
              'text-2xs tabular-nums transition-colors shrink-0',
              maxLength && currentLength >= maxLength
                ? 'text-danger font-semibold'
                : 'text-text-subtle'
            )}
          >
            {currentLength}
            {maxLength !== undefined && ` / ${maxLength}`}
          </span>
        ) : undefined
      }
    >
      <Textarea
        id={textareaId}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        error={!!errorMessage}
        aria-invalid={!!errorMessage}
        aria-describedby={describedBy}
        aria-required={required ? true : undefined}
        className={textareaClassName}
        {...registeredProps}
        {...(props as TextareaProps)}
      />
    </FormControlShell>
  )
}
