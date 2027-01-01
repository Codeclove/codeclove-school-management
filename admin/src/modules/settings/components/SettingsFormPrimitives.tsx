/**
 * Settings form primitives — shared across all settings tabs.
 *
 * Uses Tier 2 form suite components (@/components/ui/form) where possible,
 * with settings-module specific composites and adaptors.
 */
import { useEffect, useId, useRef, useState } from 'react'
import {
  Controller,
  useController,
  useWatch,
  useFormContext,
  type Control,
  type FieldValues,
  type FieldPath,
  type UseFormRegister,
  type UseFormSetValue,
} from 'react-hook-form'
import { Plus, Trash2, Image, Upload, RotateCcw, ChevronDown, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button, Card, Spinner, Input } from '@/components/ui'
import { controlSurfaceClass } from '@/components/ui/input-utils'
import { FormSelect as Tier2FormSelect } from '@/components/ui/form/FormSelect'
import { api } from '@/lib/api-client'
import { useToast } from '@/lib/toast'
import { __, sprintf } from '@/lib/i18n'

// ─── Re-exports from Tier 2 Form Suite ─────────────────────────────────────────
export { FormInput, type FormInputProps } from '@/components/ui/form/FormInput'
export { FormTextarea, type FormTextareaProps } from '@/components/ui/form/FormTextarea'
export { FormCheckbox, type FormCheckboxProps } from '@/components/ui/form/FormCheckbox'

// ─── FormGroupHeader ─────────────────────────────────────────────────────────
// Just the header without a Card wrapper — for use inside custom Card layouts.

export interface FormGroupHeaderProps {
  title: string
  description?: string
  icon?: LucideIcon
}

export function FormGroupHeader({
  title,
  description,
  icon: Icon,
}: FormGroupHeaderProps) {
  return (
    <div className="flex items-start gap-3 border-b border-border pb-4">
      {Icon && (
        <div className="w-8 h-8 rounded-lg bg-brand-dim flex items-center justify-center text-brand flex-shrink-0">
          <Icon size={16} />
        </div>
      )}
      <div>
        <h3 className="text-base font-semibold text-text leading-tight">{title}</h3>
        {description && (
          <p className="text-sm text-text-muted mt-0.5 leading-normal">{description}</p>
        )}
      </div>
    </div>
  )
}

// ─── FormGroup ───────────────────────────────────────────────────────────────
// A Card with an icon header and a grid body — wraps a group of fields.

export interface FormGroupProps {
  title: string
  description?: string
  icon?: LucideIcon
  children: React.ReactNode
  cols?: 1 | 2 | 3
}

export function FormGroup({
  title,
  description,
  icon,
  children,
  cols = 2,
}: FormGroupProps) {
  const colClass =
    cols === 1 ? 'grid-cols-1' : cols === 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'
  return (
    <Card className="p-6 space-y-4">
      <FormGroupHeader title={title} description={description} icon={icon} />
      <div className={cn('grid gap-4 pt-1', colClass)}>{children}</div>
    </Card>
  )
}

// ─── FormSelect ───────────────────────────────────────────────────────────────

export interface FormSelectOption {
  value: string | number
  label: string
  disabled?: boolean
}

export interface FormSelectProps<TFieldValues extends FieldValues = FieldValues> {
  label: React.ReactNode
  name: FieldPath<TFieldValues> | string
  options: FormSelectOption[]
  register?: UseFormRegister<TFieldValues> | ((name: string, options?: unknown) => Record<string, unknown>) | ((...args: unknown[]) => unknown)
  control?: Control<TFieldValues>
  className?: string
  description?: React.ReactNode
  error?: string
  required?: boolean
  fullWidth?: boolean
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void
}

function FormSelectField<TFieldValues extends FieldValues = FieldValues>({
  fieldProps,
  fieldError,
  ...props
}: FormSelectProps<TFieldValues> & {
  fieldProps?: Record<string, unknown>
  fieldError?: string
}) {
  const {
    label,
    name,
    options,
    className,
    description,
    error,
    required = false,
    fullWidth = false,
    onChange,
  } = props

  const selectId = `form-select-${name.replace(/[.[\]]/g, '-')}`
  const errorId = `${selectId}-error`
  const hintId = `${selectId}-hint`
  const errorMessage = error ?? fieldError
  const describedBy = errorMessage ? errorId : description ? hintId : undefined

  return (
    <div className={cn('space-y-1 min-w-0', fullWidth && 'col-span-full')}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-text leading-tight"
        >
          {label}
          {required && (
            <span className="text-danger ms-0.5" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={!!errorMessage}
          aria-describedby={describedBy}
          aria-required={required ? true : undefined}
          {...(fieldProps as React.SelectHTMLAttributes<HTMLSelectElement>)}
          onChange={(e) => {
            const reg = fieldProps as { onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void } | undefined
            reg?.onChange?.(e)
            onChange?.(e)
          }}
          className={cn(
            'w-full h-8 ps-3 pe-8 rounded text-sm truncate appearance-none',
            controlSurfaceClass(Boolean(errorMessage)),
            'disabled:opacity-50 disabled:cursor-not-allowed',
            className
          )}
        >
          {options.map((opt) => (
            <option
              key={opt.value}
              value={opt.value}
              className="bg-bg-surface text-text"
              disabled={opt.disabled}
            >
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={14}
          className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-text-subtle"
          aria-hidden="true"
        />
      </div>
      {errorMessage && (
        <p id={errorId} role="alert" className="text-2xs text-danger leading-tight mt-1">
          {errorMessage}
        </p>
      )}
      {!errorMessage && description && (
        <p id={hintId} className="text-2xs text-text-muted leading-normal mt-1">
          {description}
        </p>
      )}
    </div>
  )
}

export function FormSelect<TFieldValues extends FieldValues = FieldValues>(
  props: FormSelectProps<TFieldValues>
) {
  const formContext = useFormContext<TFieldValues>()
  const resolvedRegister = props.register ?? formContext?.register
  const effectiveControl = props.control ?? (!resolvedRegister ? formContext?.control : undefined)

  if (resolvedRegister) {
    const reg = (resolvedRegister as (name: string) => Record<string, unknown>)(props.name)
    return <FormSelectField {...props} fieldProps={reg} />
  }

  const hasNumericOption = props.options.some((opt) => typeof opt.value === 'number')

  if (effectiveControl && !props.onChange && !hasNumericOption) {
    return (
      <Tier2FormSelect
        control={effectiveControl}
        name={props.name}
        label={props.label}
        options={props.options.map((opt) => ({ value: String(opt.value), label: opt.label }))}
        hint={props.description}
        error={props.error}
        required={props.required}
        fullWidth={props.fullWidth}
        className={props.className}
      />
    )
  }

  if (effectiveControl) {
    return (
      <Controller
        name={props.name as unknown as FieldPath<TFieldValues>}
        control={effectiveControl}
        render={({ field, fieldState }) => (
          <FormSelectField
            {...props}
            fieldProps={field as unknown as Record<string, unknown>}
            fieldError={fieldState.error?.message}
          />
        )}
      />
    )
  }

  return <FormSelectField {...props} fieldProps={{ name: props.name }} />
}

// ─── StringListEditor ─────────────────────────────────────────────────────────

export interface StringListEditorProps<TFieldValues extends FieldValues = FieldValues> {
  control: Control<TFieldValues>
  name: FieldPath<TFieldValues> | string
  title: string
  description?: string
  placeholder: string
  emptyText: string
  embedded?: boolean
}

export function StringListEditor<TFieldValues extends FieldValues = FieldValues>({
  control,
  name,
  title,
  description,
  placeholder,
  emptyText,
  embedded = false,
}: StringListEditorProps<TFieldValues>) {
  const { field } = useController({
    control,
    name: name as unknown as FieldPath<TFieldValues>,
  })
  const values = Array.isArray(field.value)
    ? (field.value as unknown[]).filter((v): v is string => typeof v === 'string')
    : []
  const [newValue, setNewValue] = useState('')
  const inputId = useId()

  const addValue = () => {
    const v = newValue.trim()
    if (!v || values.includes(v)) return
    field.onChange([...values, v])
    setNewValue('')
  }

  const removeValue = (i: number) => {
    field.onChange(values.filter((_, idx) => idx !== i))
  }

  const body = (
    <>
      <div className={cn(!embedded && 'border-b border-border pb-4')}>
        <label
          htmlFor={inputId}
          className={cn('block leading-tight text-text', embedded ? 'text-sm font-medium' : 'text-sm font-semibold')}
        >
          {title}
        </label>
        {description && (
          <p className="text-2xs text-text-muted mt-1 leading-normal">{description}</p>
        )}
      </div>
      <div className={cn('space-y-2.5', !embedded && 'pt-1')}>
        <div className="flex gap-2">
          <Input
            id={inputId}
            type="text"
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addValue()
              }
            }}
            placeholder={placeholder}
            className="flex-1"
          />
          <Button type="button" onClick={addValue} size="default" variant="secondary">
            <Plus size={14} />
            {__( 'Add', 'codeclove-school-management' )}
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {values.map((v, i) => (
            <div
              key={`${v}-${i}`}
              className="flex items-center gap-1.5 bg-brand-dim text-brand text-xs font-medium px-2.5 py-1 rounded-md border border-brand/15"
            >
              <span>{v}</span>
              <button
                type="button"
                onClick={() => removeValue(i)}
                className="hover:text-brand-strong transition-colors p-0.5 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-ring"
                aria-label={sprintf( __( 'Remove %s', 'codeclove-school-management' ), v )}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          {values.length === 0 && (
            <p className="text-xs text-text-muted italic">{emptyText}</p>
          )}
        </div>
      </div>
    </>
  )

  if (embedded) {
    return <div className="space-y-2.5">{body}</div>
  }

  return <Card className="p-6 space-y-4">{body}</Card>
}

// ─── FormMediaUpload ──────────────────────────────────────────────────────────

export interface FormMediaUploadProps<TFieldValues extends FieldValues = FieldValues> {
  label: string
  name: FieldPath<TFieldValues> | string
  control: Control<TFieldValues>
  setValue: UseFormSetValue<TFieldValues>
  placeholder?: string
}

export function FormMediaUpload<TFieldValues extends FieldValues = FieldValues>({
  label,
  name,
  control,
  setValue,
  placeholder,
}: FormMediaUploadProps<TFieldValues>) {
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const value = useWatch({
    control,
    name: name as unknown as FieldPath<TFieldValues>,
  }) as string | undefined
  const [isUploading, setIsUploading] = useState(false)
  const [imgError, setImgError] = useState(false)

  const pluginUrl = (window as unknown as { CodeCloveConfig?: { pluginUrl?: string } }).CodeCloveConfig?.pluginUrl || ''
  let defaultPreviewUrl = ''
  if (name === 'school.logo') {
    defaultPreviewUrl = `${pluginUrl}assets/defaults/logo.svg`
  } else if (name === 'school.signature') {
    defaultPreviewUrl = `${pluginUrl}assets/defaults/signature.svg`
  }

  const previewUrl = value || defaultPreviewUrl
  useEffect(() => {
    setImgError(false)
  }, [previewUrl])
  const isDefaultAsset =
    !value ||
    (Boolean(defaultPreviewUrl) && value === defaultPreviewUrl) ||
    value.includes('/assets/defaults/')

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await api.post<{ id: number; url: string }>('media/upload', formData)
      if (res.success && res.data.url) {
        setValue(
          name as unknown as FieldPath<TFieldValues>,
          res.data.url as unknown as TFieldValues[FieldPath<TFieldValues>],
          { shouldDirty: true, shouldValidate: true }
        )
      }
    } catch (err: unknown) {
      let message = __( 'Failed to upload image.', 'codeclove-school-management' )
      if (err instanceof Error) {
        message = err.message
      } else if (typeof err === 'object' && err !== null && 'message' in err && typeof err.message === 'string') {
        message = err.message
      }
      toast.error(message)
    } finally {
      setIsUploading(false)
      if (inputRef.current) {
        inputRef.current.value = ''
      }
    }
  }

  const handleResetMedia = () => {
    setValue(
      name as unknown as FieldPath<TFieldValues>,
      (defaultPreviewUrl || '') as unknown as TFieldValues[FieldPath<TFieldValues>],
      { shouldDirty: true, shouldValidate: true }
    )
  }

  const renderPreview = () => {
    if (isUploading) {
      return (
        <div className="w-14 h-14 rounded-lg border border-border bg-bg-surface flex items-center justify-center flex-shrink-0">
          <Spinner size="sm" />
        </div>
      )
    }
    if (previewUrl && !imgError) {
      return (
        <div className="w-14 h-14 rounded-lg border border-border bg-bg-surface overflow-hidden flex items-center justify-center flex-shrink-0 p-1.5">
          <img
            src={previewUrl}
            alt={label}
            onError={() => setImgError(true)}
            className="w-full h-full object-contain"
          />
        </div>
      )
    }
    return (
      <div className="w-14 h-14 rounded-lg border border-dashed border-border bg-bg-surface flex items-center justify-center text-text-subtle flex-shrink-0">
        <Image size={20} />
      </div>
    )
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor={`file-input-${name}`} className="block text-sm font-medium text-text leading-tight">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          id={`file-input-${name}`}
          className="hidden"
          onChange={handleFileChange}
          disabled={isUploading}
        />
        {renderPreview()}

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              onClick={() => inputRef.current?.click()}
              size="sm"
              variant="secondary"
              disabled={isUploading}
              className="gap-1.5 text-xs"
            >
              <Upload size={12} />
              {isDefaultAsset
                ? __( 'Upload', 'codeclove-school-management' )
                : __( 'Change', 'codeclove-school-management' )}
            </Button>

            {!isDefaultAsset && (
              <Button
                type="button"
                onClick={handleResetMedia}
                size="sm"
                variant="ghost"
                disabled={isUploading}
                className="gap-1 text-xs text-text-muted hover:text-text"
              >
                <RotateCcw size={12} />
                {__( 'Reset', 'codeclove-school-management' )}
              </Button>
            )}
          </div>
          <p className="text-xs text-text-muted truncate">
            {placeholder || __( 'PNG, JPG, or SVG.', 'codeclove-school-management' )}
          </p>
        </div>
      </div>
    </div>
  )
}

// ─── FormSwitch ───────────────────────────────────────────────────────────────

export interface FormSwitchProps<TFieldValues extends FieldValues = FieldValues> {
  control: Control<TFieldValues>
  name: FieldPath<TFieldValues> | string
  label: string
}

export function FormSwitch<TFieldValues extends FieldValues = FieldValues>({
  control,
  name,
  label,
}: FormSwitchProps<TFieldValues>) {
  const { field } = useController({
    name: name as unknown as FieldPath<TFieldValues>,
    control,
  })
  const isChecked = Boolean(field.value)

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isChecked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        field.onChange(!isChecked)
      }}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base',
        isChecked
          ? 'bg-brand'
          : 'bg-border-strong hover:bg-text-subtle/50'
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 mt-1 ms-1',
          isChecked ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
        )}
      />
    </button>
  )
}

// ─── ExpandableSettingItem ────────────────────────────────────────────────────

export interface ExpandableSettingItemProps<TFieldValues extends FieldValues = FieldValues> {
  title: React.ReactNode
  description: React.ReactNode
  isExpanded: boolean
  isEnabled?: boolean
  onToggleExpand: () => void
  control: Control<TFieldValues>
  switchName: FieldPath<TFieldValues> | string
  switchLabel: string
  expandLabel: string
  collapseLabel: string
  headerLeading?: React.ReactNode
  headerMeta?: React.ReactNode
  headerActions?: React.ReactNode
  className?: string
  wrapperProps?: React.HTMLAttributes<HTMLDivElement>
  bodyClassName?: string
  panelRef?: React.Ref<HTMLDivElement>
  children: React.ReactNode
}

export function ExpandableSettingItem<TFieldValues extends FieldValues = FieldValues>({
  title,
  description,
  isExpanded,
  isEnabled = true,
  onToggleExpand,
  control,
  switchName,
  switchLabel,
  expandLabel,
  collapseLabel,
  headerLeading,
  headerMeta,
  headerActions,
  className,
  wrapperProps,
  bodyClassName,
  panelRef,
  children,
}: ExpandableSettingItemProps<TFieldValues>) {
  return (
    <div
      {...wrapperProps}
      className={cn(
        'rounded-lg bg-bg-elevated border overflow-hidden transition-colors duration-150',
        'has-[[data-expand-trigger]:focus-visible]:ring-2 has-[[data-expand-trigger]:focus-visible]:ring-brand-ring has-[[data-expand-trigger]:focus-visible]:border-brand-border',
        isExpanded
          ? 'border-brand-border shadow-card-md'
          : 'border-border shadow-xs',
        className
      )}
    >
      <div
        className={cn(
          'flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-3 sm:py-3.5 transition-colors min-w-0',
          isExpanded ? 'bg-brand-dim border-b border-border' : 'hover:bg-hover-bg'
        )}
      >
        <div className="flex items-start sm:items-center gap-2 sm:gap-3 min-w-0 basis-full sm:basis-auto sm:flex-1">
          {headerLeading}
          <button
            type="button"
            data-expand-trigger=""
            aria-expanded={isExpanded}
            onClick={onToggleExpand}
            className="flex-1 min-w-0 flex items-center justify-between gap-2 text-start py-0.5 cursor-pointer focus:outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
          >
            <span className={cn('min-w-0 flex-1 space-y-0.5 transition-opacity', !isEnabled && !isExpanded && 'opacity-70')}>
              <span className="block font-semibold text-sm text-text leading-tight break-words">{title}</span>
              <span className="block text-xs text-text-muted leading-normal sm:truncate break-words">{description}</span>
            </span>
            {headerMeta}
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 ms-auto sm:ms-0">
          {headerActions}
          <FormSwitch control={control} name={switchName} label={switchLabel} />
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-label={isExpanded ? collapseLabel : expandLabel}
            onClick={onToggleExpand}
            className={cn(
              'p-1 rounded transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring',
              isExpanded
                ? 'text-brand hover:bg-bg-surface'
                : 'text-text-subtle hover:text-text hover:bg-bg-elevated'
            )}
          >
            <ChevronDown
              size={16}
              className={cn('transition-transform duration-150', isExpanded && 'rotate-180')}
            />
          </button>
        </div>
      </div>

      {isExpanded && (
        <div ref={panelRef} className={cn('p-3.5 sm:p-5 bg-bg-elevated space-y-4 min-w-0', bodyClassName)}>
          {children}
        </div>
      )}
    </div>
  )
}
