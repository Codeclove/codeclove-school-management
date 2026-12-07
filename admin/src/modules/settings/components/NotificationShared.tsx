/**
 * Shared notification settings primitives — inline delivery test strip and template accordion.
 */

import { useState, useCallback, useId, useRef } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Send,
  type LucideIcon,
} from 'lucide-react'
import type {
  Control,
  Path,
  UseFormRegister,
  UseFormSetValue,
  UseFormWatch,
} from 'react-hook-form'
import type { CodeCloveSettings } from '@/api/settings'
import {
  ExpandableSettingItem,
  FormCheckbox,
  FormGroupHeader,
  FormInput,
  FormTextarea,
} from './SettingsFormPrimitives'
import { Badge, Button, Card, Input, Spinner } from '@/components/ui'
import { cn } from '@/lib/utils'
import { __, sprintf } from '@/lib/i18n'
import type { NotificationTemplateDef } from './notification-helpers'

// ─── NotificationTestSection ──────────────────────────────────────────────────

export interface NotificationTestResult {
  success: boolean
  title: string
  message: string
}

interface NotificationTestSectionProps {
  title: string
  description: string
  inputLabel: string
  inputType: 'email' | 'tel'
  inputPlaceholder: string
  buttonLabel: string
  value: string
  onChange: (value: string) => void
  onSend: () => void
  isPending: boolean
  result: NotificationTestResult | null
  helperText?: React.ReactNode
  customResult?: React.ReactNode
  monoInput?: boolean
}

export function NotificationTestSection({
  title,
  description,
  inputLabel,
  inputType,
  inputPlaceholder,
  buttonLabel,
  value,
  onChange,
  onSend,
  isPending,
  result,
  helperText,
  customResult,
  monoInput = false,
}: NotificationTestSectionProps) {
  const inputId = useId()

  return (
    <div className="pt-5 border-t border-border space-y-3">
      <div className="flex items-start gap-2.5">
        <Send size={15} className="text-brand mt-0.5 shrink-0" />
        <div>
          <h4 className="text-sm font-semibold text-text leading-tight">{title}</h4>
          <p className="text-xs text-text-muted mt-0.5 leading-normal">{description}</p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <label htmlFor={inputId} className="block text-sm font-medium text-text leading-tight">
            {inputLabel}
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Input
              id={inputId}
              type={inputType}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={inputPlaceholder}
              autoComplete={inputType === 'email' ? 'email' : 'tel'}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className={cn('w-full sm:flex-1', monoInput && 'font-mono')}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onSend}
              disabled={isPending}
              className="h-8 px-4 shrink-0 gap-1.5"
            >
              {isPending ? <Spinner size="xs" /> : <Send size={13} />}
              {isPending ? __( 'Sending…', 'codeclove-school-management' ) : buttonLabel}
            </Button>
          </div>
        </div>

        {helperText && (
          <p className="text-xs text-text-muted leading-normal">{helperText}</p>
        )}

        {customResult}

        {!customResult && result && (
          <div
            className={cn(
              'flex items-start gap-2.5 p-3 rounded-lg border text-xs leading-normal',
              result.success
                ? 'bg-success-dim border-success-border text-success'
                : 'bg-danger-dim border-danger-border text-danger'
            )}
          >
            {result.success ? (
              <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
            ) : (
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
            )}
            <div className="space-y-0.5">
              <span className="font-semibold block">{result.title}</span>
              <p className="text-text-muted">{result.message}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── NotificationTemplatesCard ────────────────────────────────────────────────

interface NotificationTemplatesCardProps {
  title: string
  description: string
  icon: LucideIcon
  templates: NotificationTemplateDef[]
  fieldPrefix: string
  register: UseFormRegister<CodeCloveSettings>
  control: Control<CodeCloveSettings>
  watch: UseFormWatch<CodeCloveSettings>
  setValue?: UseFormSetValue<CodeCloveSettings>
  showSubject?: boolean
  staffRecipientEvents?: readonly string[]
  renderExtraFields?: (tpl: NotificationTemplateDef) => React.ReactNode
  bodyLabel: string
  bodyPlaceholder: string
  bodyRows?: number
  bodyMaxLength?: number
  renderBodyFooter?: (bodyValue: string) => React.ReactNode
}

export function NotificationTemplatesCard({
  title,
  description,
  icon,
  templates,
  fieldPrefix,
  register,
  control,
  watch,
  setValue,
  showSubject = false,
  staffRecipientEvents = [],
  renderExtraFields,
  bodyLabel,
  bodyPlaceholder,
  bodyRows = 3,
  bodyMaxLength,
  renderBodyFooter,
}: NotificationTemplatesCardProps) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [chipFeedback, setChipFeedback] = useState<{ ph: string; mode: 'inserted' | 'copied' } | null>(null)
  const activeFieldRef = useRef<'subject' | 'body'>('body')
  const panelRef = useRef<HTMLDivElement | null>(null)

  const handleVariableClick = useCallback(
    (tplKey: string, ph: string) => {
      const showFeedback = (mode: 'inserted' | 'copied') => {
        setChipFeedback({ ph, mode })
        setTimeout(() => setChipFeedback((cur) => (cur?.ph === ph ? null : cur)), 1400)
      }

      const targetKey = showSubject && activeFieldRef.current === 'subject' ? 'subject' : 'body'
      const targetName = `${fieldPrefix}.${tplKey}.${targetKey}` as Path<CodeCloveSettings>
      const inputEl = panelRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        `[name="${CSS.escape(targetName)}"]`
      )

      if (setValue && inputEl) {
        const currentVal = inputEl.value ?? ''
        const start = inputEl.selectionStart ?? currentVal.length
        const end = inputEl.selectionEnd ?? currentVal.length
        const nextVal = currentVal.slice(0, start) + ph + currentVal.slice(end)
        const exceedsMax = targetKey === 'body' && bodyMaxLength !== undefined && nextVal.length > bodyMaxLength

        if (!exceedsMax) {
          setValue(targetName, nextVal, { shouldDirty: true, shouldTouch: true })
          void navigator.clipboard?.writeText(ph).catch(() => {})
          showFeedback('inserted')
          requestAnimationFrame(() => {
            inputEl.focus()
            const pos = start + ph.length
            inputEl.setSelectionRange(pos, pos)
          })
          return
        }
      }

      void navigator.clipboard?.writeText(ph).then(() => showFeedback('copied')).catch(() => {})
    },
    [bodyMaxLength, fieldPrefix, setValue, showSubject]
  )

  return (
    <Card className="p-6 space-y-4">
      <FormGroupHeader
        title={title}
        description={description}
        icon={icon}
      />

      <div className="space-y-2.5">
        {templates.map((tpl) => {
          const isOpen = openKey === tpl.key
          const isEnabled = Boolean(watch(`${fieldPrefix}.${tpl.key}.enabled` as Path<CodeCloveSettings>))
          const isStudentEnabled = Boolean(watch(`${fieldPrefix}.${tpl.key}.send_to_student` as Path<CodeCloveSettings>))
          const isGuardianEnabled = Boolean(watch(`${fieldPrefix}.${tpl.key}.send_to_guardian` as Path<CodeCloveSettings>))
          const hasStaff = staffRecipientEvents.includes(tpl.key)
          const hasAnyRecipient = hasStaff || isStudentEnabled || isGuardianEnabled
          const bodyVal = (watch(`${fieldPrefix}.${tpl.key}.body` as Path<CodeCloveSettings>) as string | undefined) || ''
          const recipientSummary = [
            hasStaff ? __( 'Admissions Team', 'codeclove-school-management' ) : null,
            isGuardianEnabled ? __( 'Guardian', 'codeclove-school-management' ) : null,
            isStudentEnabled ? __( 'Student', 'codeclove-school-management' ) : null,
          ]
            .filter(Boolean)
            .join(', ')

          return (
            <ExpandableSettingItem
              key={tpl.key}
              title={tpl.title}
              description={tpl.desc}
              isExpanded={isOpen}
              isEnabled={isEnabled}
              onToggleExpand={() => {
                activeFieldRef.current = 'body'
                setOpenKey(isOpen ? null : tpl.key)
              }}
              control={control}
              switchName={`${fieldPrefix}.${tpl.key}.enabled`}
              switchLabel={sprintf( __( 'Enable %s', 'codeclove-school-management' ), tpl.title )}
              expandLabel={sprintf( __( 'Expand %s', 'codeclove-school-management' ), tpl.title )}
              collapseLabel={sprintf( __( 'Collapse %s', 'codeclove-school-management' ), tpl.title )}
              panelRef={panelRef}
              headerMeta={
                <span className="hidden sm:flex items-center gap-1.5 shrink-0">
                  {hasAnyRecipient ? (
                    <span
                      className={cn(
                        'text-xs font-medium',
                        isEnabled ? 'text-text-muted' : 'text-text-subtle'
                      )}
                    >
                      {recipientSummary}
                    </span>
                  ) : (
                    <Badge variant={isEnabled ? 'warning' : 'default'} size="sm">
                      {__( 'No Recipients', 'codeclove-school-management' )}
                    </Badge>
                  )}
                </span>
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <span className="text-xs font-medium text-text-muted">
                    {__( 'Recipients', 'codeclove-school-management' )}
                  </span>
                  <FormCheckbox
                    label={__( 'Guardian', 'codeclove-school-management' )}
                    name={`${fieldPrefix}.${tpl.key}.send_to_guardian` as Path<CodeCloveSettings>}
                    control={control}
                  />
                  <FormCheckbox
                    label={__( 'Student', 'codeclove-school-management' )}
                    name={`${fieldPrefix}.${tpl.key}.send_to_student` as Path<CodeCloveSettings>}
                    control={control}
                  />
                </div>
                {hasStaff && (
                  <span className="text-xs text-text-muted">
                    {__( 'Also sent to Admissions team recipients.', 'codeclove-school-management' )}
                  </span>
                )}
              </div>

              {showSubject && (
                <FormInput
                  label={__( 'Subject', 'codeclove-school-management' )}
                  name={`${fieldPrefix}.${tpl.key}.subject` as Path<CodeCloveSettings>}
                  register={register}
                  placeholder={__( 'Enter subject line', 'codeclove-school-management' )}
                  onFocus={() => {
                    activeFieldRef.current = 'subject'
                  }}
                  fullWidth
                />
              )}

              {renderExtraFields?.(tpl)}

              <div className="space-y-1">
                <FormTextarea
                  label={bodyLabel}
                  name={`${fieldPrefix}.${tpl.key}.body` as Path<CodeCloveSettings>}
                  register={register}
                  watch={watch}
                  placeholder={bodyPlaceholder}
                  maxLength={bodyMaxLength}
                  rows={bodyRows}
                  onFocus={() => {
                    activeFieldRef.current = 'body'
                  }}
                />
                {renderBodyFooter?.(bodyVal)}
              </div>

              <div className="space-y-1.5 pt-0.5">
                <span className="block text-xs text-text-muted">
                  {setValue
                    ? __( 'Insert variable', 'codeclove-school-management' )
                    : __( 'Copy variable', 'codeclove-school-management' )}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {tpl.placeholders.map((ph) => {
                    const isActive = chipFeedback?.ph === ph
                    const feedbackLabel = chipFeedback?.mode === 'inserted'
                      ? __( 'Inserted', 'codeclove-school-management' )
                      : __( 'Copied', 'codeclove-school-management' )
                    return (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => handleVariableClick(tpl.key, ph)}
                        title={setValue ? __( 'Insert variable at cursor', 'codeclove-school-management' ) : __( 'Copy variable', 'codeclove-school-management' )}
                        className={cn(
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-xs cursor-pointer shadow-2xs transition-colors duration-100 focus:outline-none focus-visible:ring-1 focus-visible:ring-brand-ring',
                          isActive
                            ? 'border-success-border bg-success-dim text-success'
                            : 'border-border bg-bg-overlay dark:bg-bg-surface text-text-muted hover:border-brand-border hover:text-brand hover:bg-brand-dim'
                        )}
                      >
                        {isActive && <Check size={10} strokeWidth={2.5} />}
                        {isActive ? feedbackLabel : ph}
                      </button>
                    )
                  })}
                </div>
              </div>
            </ExpandableSettingItem>
          )
        })}
      </div>
    </Card>
  )
}
