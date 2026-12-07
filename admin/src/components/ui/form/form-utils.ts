import {
  useFormContext,
  type FieldPath,
  type FieldValues,
  type UseFormRegister,
} from 'react-hook-form'

/** Safely resolves a string validation error from a nested react-hook-form errors object. */
export function getNestedErrorMessage(errors: unknown, path: string): string | undefined {
  let current = errors
  for (const part of path.split('.')) {
    if (current == null || typeof current !== 'object' || !(part in current)) {
      return undefined
    }
    current = (current as Record<string, unknown>)[part]
  }
  if (typeof current === 'string') return current
  if (current && typeof current === 'object' && 'message' in current) {
    const msg = (current as { message?: unknown }).message
    return typeof msg === 'string' ? msg : undefined
  }
  return undefined
}

/** Builds deterministic accessible element IDs and aria-describedby linkage for form controls. */
export function getFieldA11y(
  prefix: string,
  name: string,
  customId?: string,
  hasError = false,
  hasHint = false
) {
  const id = customId || `form-${prefix}-${name.replace(/[.[\]]/g, '-')}`
  const labelId = `${id}-label`
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedBy = hasError ? errorId : hasHint ? hintId : undefined
  return { id, labelId, errorId, hintId, describedBy }
}

/** Resolves react-hook-form registration props and field error from context or explicit register prop. */
export function useRegisteredField<TFieldValues extends FieldValues = FieldValues>(
  name: FieldPath<TFieldValues> | string,
  propRegister?:
    | UseFormRegister<TFieldValues>
    | ((name: string, options?: unknown) => Record<string, unknown>)
    | ((...args: unknown[]) => unknown),
  disabled?: boolean,
  manualError?: string
) {
  const formContext = useFormContext<TFieldValues>()
  const register = propRegister ?? formContext?.register
  const formState = formContext?.formState
  const fieldState = formContext?.getFieldState
    ? formContext.getFieldState(name as unknown as FieldPath<TFieldValues>, formState)
    : undefined

  const errorMessage =
    manualError ??
    fieldState?.error?.message ??
    getNestedErrorMessage(formState?.errors, name)

  const registeredProps =
    typeof register === 'function'
      ? (register as (n: string, opts?: unknown) => Record<string, unknown>)(name, { disabled })
      : {}

  return { formContext, errorMessage, registeredProps }
}
