import * as React from 'react'
import {
  useController,
  type Control,
  type FieldPath,
  type FieldValues,
} from 'react-hook-form'
import {
  Select,
  type SelectOption,
  type SelectGroup,
} from '@/components/ui/Select'
import { FormControlShell } from './FormControlShell'
import { getFieldA11y } from './form-utils'

export interface FormSelectProps<TFieldValues extends FieldValues = FieldValues> {
  /** Form field key path */
  name: FieldPath<TFieldValues> | string
  /** Optional react-hook-form control (defaults to context from FormProvider) */
  control?: Control<TFieldValues>
  /** Visible label text */
  label?: React.ReactNode
  /** Flat list of selectable options */
  options?: SelectOption[]
  /** Grouped options */
  groups?: SelectGroup[]
  /** Placeholder when nothing is selected */
  placeholder?: string
  /** Mark field as required */
  required?: boolean
  /** Explanatory hint text */
  hint?: React.ReactNode
  /** Disabled state */
  disabled?: boolean
  /** Manual error override */
  error?: string
  /** Wrapper container class */
  className?: string
  /** Inner select trigger class */
  selectClassName?: string
  /** Label class */
  labelClassName?: string
  /** Expand across full grid width */
  fullWidth?: boolean
  /** Custom ID for element and accessibility linkages */
  id?: string
  /** Optional portal container for select dropdown */
  container?: HTMLElement | null
  /** Optional secondary change callback */
  onValueChange?: (value: string) => void
  /** Enable real-time search filtering via Combobox */
  searchable?: boolean
  /** Threshold for auto-enabling search */
  autoSearchThreshold?: number
  /** Search input placeholder */
  searchPlaceholder?: string
  /** Text to show when no search results match */
  emptyText?: string
}
/**
 * Tier 2 FormSelect — Accessible select dropdown bound to react-hook-form via useController.
 * Bridges value and onValueChange cleanly with Radix Select primitive while enforcing
 * WCAG AA label and error accessibility.
 */
export function FormSelect<TFieldValues extends FieldValues = FieldValues>({
  name,
  control,
  label,
  options = [],
  groups,
  placeholder,
  required = false,
  hint,
  disabled = false,
  error,
  className,
  selectClassName,
  labelClassName,
  fullWidth = false,
  id,
  container,
  onValueChange,
  searchable,
  autoSearchThreshold,
  searchPlaceholder,
  emptyText,
}: FormSelectProps<TFieldValues>) {
  const {
    field,
    fieldState: { error: fieldError },
  } = useController({
    name: name as unknown as FieldPath<TFieldValues>,
    control,
  })

  const errorMessage = error ?? fieldError?.message

  const { id: selectId, labelId, errorId, hintId, describedBy } = getFieldA11y(
    'select',
    name,
    id,
    Boolean(errorMessage),
    Boolean(hint)
  )

  // Bridge string/number/null value to Radix Select's expected string | undefined
  const selectValue =
    field.value !== undefined && field.value !== null && field.value !== ''
      ? String(field.value)
      : undefined

  const handleValueChange = (val: string) => {
    field.onChange(val)
    onValueChange?.(val)
  }

  return (
    <FormControlShell
      id={selectId}
      labelId={labelId}
      label={label}
      required={required}
      errorMessage={errorMessage}
      errorId={errorId}
      hintContent={hint}
      hintId={hintId}
      fullWidth={fullWidth}
      className={className}
      labelClassName={labelClassName}
    >
      <Select
        id={selectId}
        name={field.name}
        value={selectValue}
        onValueChange={handleValueChange}
        options={options}
        groups={groups}
        placeholder={placeholder}
        disabled={disabled || field.disabled}
        error={!!errorMessage}
        className={selectClassName}
        container={container}
        searchable={searchable}
        autoSearchThreshold={autoSearchThreshold}
        searchPlaceholder={searchPlaceholder}
        emptyText={emptyText}
        aria-invalid={!!errorMessage}
        aria-describedby={describedBy}
        aria-labelledby={label ? labelId : undefined}
      />
    </FormControlShell>
  )
}
