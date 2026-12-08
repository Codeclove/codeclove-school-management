/**
 * Focused step views and progress rail for SetupWizardPage.
 */

import { useEffect, useState, type RefObject } from 'react'
import {
  AlertTriangle,
  Calendar,
  Check,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Combobox,
  DatePicker,
  FormField,
  Input,
  Select,
  Spinner,
} from '@/components/ui'
import type { ShortcodePageItem, ShortcodePageKey } from '@/api/settings'
import type { AcademicSession } from '@/api/academics'
import { getAcademicMonthOptions } from '@/modules/academics/academic-utils'
import { __, sprintf } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import {
  PRESET_BLUEPRINTS,
  type ClassScope,
  type PresetSelection,
  type WizardDraft,
  type WizardStep,
} from './wizard-utils'

const STEP_HEADING_CLASS =
  'text-xl sm:text-2xl font-bold tracking-tight text-text leading-tight outline-none focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0'

const SEGMENT_OPTION_ACTIVE =
  'border-brand bg-brand-dim text-brand font-semibold shadow-2xs'

const SEGMENT_OPTION_IDLE =
  'border-border bg-bg-elevated text-text-muted hover:text-text hover:border-border-strong'

function getStructureCardClasses(isSelected: boolean): string {
  return cn(
    'text-start flex flex-col justify-start gap-2.5 p-3 rounded-lg border transition-colors duration-150 cursor-pointer',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring focus-visible:ring-offset-1 focus-visible:ring-offset-bg-base',
    isSelected
      ? 'border-brand bg-brand-dim shadow-2xs'
      : 'border-border bg-bg-surface hover:border-border-strong hover:bg-hover-bg'
  )
}

function getPageBundleCardClasses(isEnabled: boolean): string {
  return cn(
    'p-3.5 rounded-lg border transition-colors duration-150',
    isEnabled ? 'border-brand-border bg-brand-dim' : 'border-border bg-bg-surface hover:border-border-strong'
  )
}

export interface StepMetaItem {
  num: WizardStep
  label: string
  subtitle: string
}

export function WizardProgressRail({
  stepsMeta,
  currentStep,
  isBusy,
  onSelectStep,
}: {
  stepsMeta: StepMetaItem[]
  currentStep: WizardStep
  isBusy: boolean
  onSelectStep: (step: WizardStep) => void
}) {
  return (
    <aside className="md:w-64 shrink-0 border-b md:border-b-0 md:border-e border-border bg-bg-surface p-4 sm:p-6 flex flex-col justify-between gap-6">
      <nav aria-label={__( 'Setup progress', 'codeclove-school-management' )}>
        <ol className="flex items-center justify-between md:flex-col md:items-stretch gap-2 md:gap-1.5">
          {stepsMeta.map((item) => {
            const isCurrent = currentStep === item.num
            const isDone = currentStep > item.num
            const content = (
              <div className="flex items-start gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className={cn(
                    'w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5 transition-colors',
                    isCurrent
                      ? 'bg-brand-dim border border-brand-border text-brand'
                      : isDone
                      ? 'bg-success-dim border border-success-border text-success'
                      : 'bg-bg-elevated border border-border text-text-muted'
                  )}
                >
                  {isDone ? <Check size={12} /> : item.num}
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div
                    className={cn(
                      'text-sm leading-tight',
                      isCurrent
                        ? 'font-semibold text-brand'
                        : isDone
                        ? 'sr-only md:not-sr-only md:block font-medium text-text'
                        : 'sr-only md:not-sr-only md:block font-medium text-text-muted'
                    )}
                  >
                    {item.label}
                  </div>
                  <div className="sr-only md:not-sr-only md:block text-xs text-text-muted leading-snug">
                    {item.subtitle}
                  </div>
                </div>
              </div>
            )

            return (
              <li
                key={item.num}
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'flex items-center min-w-0',
                  isCurrent ? 'flex-1 md:flex-none' : 'shrink-0 md:w-full'
                )}
              >
                {isDone ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onSelectStep(item.num)}
                    aria-label={`${item.num}. ${item.label} — ${item.subtitle}`}
                    className="w-full text-start md:px-3 md:py-2 rounded-lg transition-colors hover:bg-hover-bg cursor-pointer"
                  >
                    {content}
                  </button>
                ) : (
                  <div
                    className={cn(
                      'w-full md:px-3 md:py-2 rounded-lg transition-colors',
                      isCurrent && 'md:bg-brand-dim md:border md:border-brand-border md:shadow-2xs'
                    )}
                  >
                    {content}
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      </nav>

      <p className="hidden md:block text-xs text-text-muted leading-relaxed pt-4 border-t border-border">
        {__( 'Changes take effect only when you click Finish Setup. Every setting stays editable later in Settings.', 'codeclove-school-management' )}
      </p>
    </aside>
  )
}

function WizardTagListEditor({
  label,
  values,
  onChange,
  placeholder,
}: {
  label: string
  values: string[]
  onChange: (next: string[]) => void
  placeholder: string
}) {
  const [draftValue, setDraftValue] = useState('')

  const handleAdd = () => {
    const trimmed = draftValue.trim()
    if (!trimmed || values.includes(trimmed)) {
      setDraftValue('')
      return
    }
    onChange([...values, trimmed])
    setDraftValue('')
  }

  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-text">{label}</div>
      <div className="flex gap-1.5">
        <Input
          value={draftValue}
          onChange={(e) => setDraftValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleAdd()
            }
          }}
          placeholder={placeholder}
        />
        <Button type="button" variant="secondary" size="sm" onClick={handleAdd} aria-label={__( 'Add item', 'codeclove-school-management' )}>
          <Plus size={14} />
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto py-0.5 pr-0.5">
        {values.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-bg-elevated px-2 py-0.5 text-xs text-text"
          >
            <span>{item}</span>
            <button
              type="button"
              onClick={() => onChange(values.filter((v) => v !== item))}
              className="text-text-muted hover:text-text hover:bg-hover-bg rounded p-0.5 transition-colors cursor-pointer"
              aria-label={sprintf( __( 'Remove %s', 'codeclove-school-management' ), item )}
            >
              <X size={12} />
            </button>
          </span>
        ))}
      </div>
    </div>
  )
}

export function StepSchoolProfile({
  draft,
  errors,
  isUploadingLogo,
  headingRef,
  schoolNameRef,
  schoolEmailRef,
  logoInputRef,
  onUpdateDraft,
  onClearError,
  onUploadLogo,
}: {
  draft: WizardDraft
  errors: Record<string, string>
  isUploadingLogo: boolean
  headingRef: RefObject<HTMLHeadingElement>
  schoolNameRef: RefObject<HTMLInputElement>
  schoolEmailRef: RefObject<HTMLInputElement>
  logoInputRef: RefObject<HTMLInputElement>
  onUpdateDraft: (patch: Partial<WizardDraft>) => void
  onClearError: (field: string) => void
  onUploadLogo: (file: File) => Promise<void>
}) {
  const [isLogoDragActive, setIsLogoDragActive] = useState(false)
  const [logoStatus, setLogoStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>(
    draft.schoolLogo ? 'loading' : 'idle'
  )

  useEffect(() => {
    setLogoStatus(draft.schoolLogo ? 'loading' : 'idle')
  }, [draft.schoolLogo])

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) await onUploadLogo(file)
  }

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsLogoDragActive(false)
    if (isUploadingLogo) return
    const file = e.dataTransfer.files?.[0]
    if (file) await onUploadLogo(file)
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 ref={headingRef} tabIndex={-1} className={STEP_HEADING_CLASS}>
          {__( 'Tell us about your school', 'codeclove-school-management' )}
        </h1>
        <p className="text-sm text-text-muted">
          {__( 'Shown on your student portal, admission forms, and fee receipts.', 'codeclove-school-management' )}
        </p>
      </div>

      <div className="space-y-4">
        <FormField
          label={__( 'School Name', 'codeclove-school-management' )}
          inputId="setup-school-name"
          required
          error={errors.schoolName}
        >
          <Input
            ref={schoolNameRef}
            id="setup-school-name"
            name="school_name"
            autoComplete="organization"
            enterKeyHint="next"
            required
            value={draft.schoolName}
            onChange={(e) => {
              onUpdateDraft({ schoolName: e.target.value })
              if (errors.schoolName) onClearError('schoolName')
            }}
            placeholder={__( 'e.g. Oakridge Academy', 'codeclove-school-management' )}
          />
        </FormField>

        <FormField
          label={__( 'School Contact Email', 'codeclove-school-management' )}
          inputId="setup-school-email"
          required
          hint={__( 'Receives admission inquiries and appears on fee receipts.', 'codeclove-school-management' )}
          error={errors.schoolEmail}
        >
          <Input
            ref={schoolEmailRef}
            id="setup-school-email"
            name="school_email"
            type="email"
            autoComplete="email"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="done"
            required
            value={draft.schoolEmail}
            onChange={(e) => {
              onUpdateDraft({ schoolEmail: e.target.value })
              if (errors.schoolEmail) onClearError('schoolEmail')
            }}
            placeholder="admissions@school.edu"
          />
        </FormField>

        {/* Optional School Logo Dropzone */}
        <div className="space-y-1.5">
          <span id="setup-school-logo-label" className="block text-sm font-medium text-text leading-tight">
            {__( 'School Logo (Optional)', 'codeclove-school-management' )}
          </span>
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsLogoDragActive(true)
            }}
            onDragLeave={() => setIsLogoDragActive(false)}
            onDrop={handleDrop}
            className={cn(
              'rounded-xl border border-dashed p-3.5 bg-bg-surface transition-colors flex flex-col sm:flex-row sm:items-center gap-3.5',
              isLogoDragActive ? 'border-brand bg-brand-dim' : 'border-border'
            )}
          >
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              tabIndex={-1}
              aria-hidden="true"
              onChange={handleFileChange}
              disabled={isUploadingLogo}
            />
            <div className="relative w-14 h-14 rounded-lg border border-border bg-bg-elevated overflow-hidden flex items-center justify-center shrink-0 p-1.5">
              {isUploadingLogo ? (
                <Spinner size="sm" />
              ) : (
                <>
                  {(!draft.schoolLogo || logoStatus !== 'loaded') && (
                    <ImageIcon size={20} className="text-text-subtle" />
                  )}
                  {draft.schoolLogo && logoStatus !== 'error' && (
                    <img
                      src={draft.schoolLogo}
                      alt={draft.schoolName || __( 'School logo preview', 'codeclove-school-management' )}
                      onLoad={() => setLogoStatus('loaded')}
                      onError={() => setLogoStatus('error')}
                      className={cn(
                        'w-full h-full object-contain',
                        logoStatus === 'loaded' ? 'block' : 'opacity-0 pointer-events-none absolute inset-0'
                      )}
                    />
                  )}
                </>
              )}
            </div>
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isUploadingLogo}
                  aria-describedby="setup-school-logo-label"
                  onClick={() => logoInputRef.current?.click()}
                  className="gap-1.5 text-xs ps-2.5 pe-3"
                >
                  <Upload size={12} />
                  {draft.schoolLogo
                    ? logoStatus === 'error'
                      ? __( 'Upload New Logo', 'codeclove-school-management' )
                      : __( 'Change Logo', 'codeclove-school-management' )
                    : __( 'Upload Logo', 'codeclove-school-management' )}
                </Button>
                {draft.schoolLogo && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onUpdateDraft({ schoolLogo: '' })}
                    className="gap-1 text-xs text-text-muted"
                  >
                    <RotateCcw size={12} />
                    {__( 'Remove', 'codeclove-school-management' )}
                  </Button>
                )}
              </div>
              {draft.schoolLogo && logoStatus === 'error' ? (
                <p className="text-xs text-warning flex items-center gap-1.5">
                  <AlertTriangle size={12} className="shrink-0" />
                  <span>
                    {__( 'Saved logo file could not be loaded. Upload a new logo or remove it.', 'codeclove-school-management' )}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-text-muted">
                  {__( 'Drop a school crest here, or upload PNG, JPG, or SVG.', 'codeclove-school-management' )}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function StepStructure({
  draft,
  detectedPreset,
  currencyOptions,
  activeUnits,
  activeGroups,
  effectiveTermsCount,
  effectiveTermLabel,
  effectiveUnitLabelSingular,
  effectiveUnitLabelPlural,
  effectiveGroupLabelPlural,
  hasExistingSessions,
  headingRef,
  onSelectPreset,
  onSelectClassScope,
  onCustomScheduleChange,
  onUpdateDraft,
}: {
  draft: WizardDraft
  detectedPreset: PresetSelection
  currencyOptions: Array<{ value: string; label: string }>
  activeUnits: string[]
  activeGroups: string[]
  effectiveTermsCount: number
  effectiveTermLabel: string
  effectiveUnitLabelSingular: string
  effectiveUnitLabelPlural: string
  effectiveGroupLabelPlural: string
  hasExistingSessions: boolean
  headingRef: RefObject<HTMLHeadingElement>
  onSelectPreset: (code: PresetSelection) => void
  onSelectClassScope: (scope: ClassScope) => void
  onCustomScheduleChange: (patch: { customStartMonth?: number; customEndMonth?: number; customTermsCount?: number }) => void
  onUpdateDraft: (patch: Partial<WizardDraft>) => void
}) {
  const monthOptions = getAcademicMonthOptions()
  const isKeepingExistingSession = hasExistingSessions && draft.sessionMode === 'existing'
  const termWord = effectiveTermLabel.toLowerCase() + (effectiveTermsCount === 1 ? '' : 's')

  const scopeOptions =
    draft.presetCode === 'CUSTOM'
      ? []
      : ([
          {
            id: 'all',
            label: sprintf(
              __( 'All %1$s (%2$d)', 'codeclove-school-management' ),
              effectiveUnitLabelPlural.toLowerCase(),
              PRESET_BLUEPRINTS[draft.presetCode].allUnits.length
            ),
          },
          { id: 'primary', label: __( 'Primary only', 'codeclove-school-management' ) },
          { id: 'secondary', label: __( 'Secondary only', 'codeclove-school-management' ) },
          { id: 'none', label: __( 'None (add later)', 'codeclove-school-management' ) },
          { id: 'custom', label: __( 'Customize list…', 'codeclove-school-management' ) },
        ] as const)

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 ref={headingRef} tabIndex={-1} className={STEP_HEADING_CLASS}>
          {__( 'Choose how your school is organized', 'codeclove-school-management' )}
        </h1>
        <p className="text-sm text-text-muted">
          {__( 'Sets class names, calendar cycle, and currency. Every label can be customized later.', 'codeclove-school-management' )}
        </p>
      </div>

      {/* 4 Structure Cards */}
      <div
        role="radiogroup"
        aria-label={__( 'School structure', 'codeclove-school-management' )}
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        {(['IN', 'US', 'GB'] as const).map((code) => {
          const bp = PRESET_BLUEPRINTS[code]
          const Icon = bp.icon
          const isSelected = draft.presetCode === code
          const isSuggested = detectedPreset === code
          return (
            <button
              key={code}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectPreset(code)}
              className={getStructureCardClasses(isSelected)}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <div
                  className={cn(
                    'w-7 h-7 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                    isSelected
                      ? 'bg-bg-elevated border-brand-border text-brand'
                      : 'bg-bg-elevated border-border text-text-muted'
                  )}
                >
                  <Icon size={15} />
                </div>
                <div className="flex items-center gap-1.5">
                  {isSuggested && (
                    <Badge variant="default" size="sm">
                      {__( 'Suggested', 'codeclove-school-management' )}
                    </Badge>
                  )}
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded-full bg-brand text-text-inverted flex items-center justify-center"
                    >
                      <Check size={10} strokeWidth={2.5} />
                    </span>
                  )}
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-text">{bp.title}</div>
                <div className="text-xs text-text-muted">{bp.preview}</div>
              </div>
            </button>
          )
        })}

        <button
          type="button"
          role="radio"
          aria-checked={draft.presetCode === 'CUSTOM'}
          onClick={() => onSelectPreset('CUSTOM')}
          className={getStructureCardClasses(draft.presetCode === 'CUSTOM')}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <div
              className={cn(
                'w-7 h-7 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                draft.presetCode === 'CUSTOM'
                  ? 'bg-bg-elevated border-brand-border text-brand'
                  : 'bg-bg-elevated border-border text-text-muted'
              )}
            >
              <SlidersHorizontal size={15} />
            </div>
            {draft.presetCode === 'CUSTOM' && (
              <span
                aria-hidden="true"
                className="w-4 h-4 rounded-full bg-brand text-text-inverted flex items-center justify-center"
              >
                <Check size={10} strokeWidth={2.5} />
              </span>
            )}
          </div>
          <div className="space-y-0.5">
            <div className="text-sm font-semibold text-text">
              {__( 'Custom / Start Blank', 'codeclove-school-management' )}
            </div>
            <div className="text-xs text-text-muted">
              {__( 'Define your own schedule and add classes manually later', 'codeclove-school-management' )}
            </div>
          </div>
        </button>
      </div>

      {/* Fine-tuning panel */}
      <div className="p-4 rounded-lg border border-border bg-bg-surface space-y-3.5">
        <FormField label={__( 'Fee Currency', 'codeclove-school-management' )} inputId="setup-currency">
          <Combobox
            id="setup-currency"
            value={draft.currency}
            onValueChange={(val) => {
              if (val) onUpdateDraft({ currency: val })
            }}
            options={currencyOptions}
            placeholder={__( 'Select currency…', 'codeclove-school-management' )}
            searchPlaceholder={__( 'Search currency (e.g. USD, INR, AED)…', 'codeclove-school-management' )}
            emptyText={__( 'No matching currency.', 'codeclove-school-management' )}
            aria-label={__( 'Fee Currency', 'codeclove-school-management' )}
          />
        </FormField>

        {draft.presetCode !== 'CUSTOM' ? (
          <div className="space-y-2">
            <span className="block text-sm font-medium text-text">
              {sprintf( __( 'Which %s should we prepare?', 'codeclove-school-management' ), effectiveUnitLabelPlural.toLowerCase() )}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {scopeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={draft.classScope === opt.id}
                  onClick={() => onSelectClassScope(opt.id)}
                  className={cn(
                    'px-2.5 py-1 rounded-md border text-xs transition-colors duration-150 cursor-pointer',
                    draft.classScope === opt.id ? SEGMENT_OPTION_ACTIVE : SEGMENT_OPTION_IDLE
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField
              label={__( 'Year Start Month', 'codeclove-school-management' )}
              inputId="custom-start-month"
              labelClassName="text-xs"
            >
              <Select
                id="custom-start-month"
                aria-label={__( 'Year Start Month', 'codeclove-school-management' )}
                value={String(draft.customStartMonth)}
                onValueChange={(value) => onCustomScheduleChange({ customStartMonth: Number(value) })}
                options={monthOptions}
              />
            </FormField>
            <FormField
              label={__( 'Year End Month', 'codeclove-school-management' )}
              inputId="custom-end-month"
              labelClassName="text-xs"
            >
              <Select
                id="custom-end-month"
                aria-label={__( 'Year End Month', 'codeclove-school-management' )}
                value={String(draft.customEndMonth)}
                onValueChange={(value) => onCustomScheduleChange({ customEndMonth: Number(value) })}
                options={monthOptions}
              />
            </FormField>
            <FormField
              label={__( 'Terms Per Year', 'codeclove-school-management' )}
              inputId="custom-terms-count"
              labelClassName="text-xs"
            >
              <Select
                id="custom-terms-count"
                aria-label={__( 'Terms Per Year', 'codeclove-school-management' )}
                value={String(draft.customTermsCount)}
                onValueChange={(value) => onCustomScheduleChange({ customTermsCount: Number(value) })}
                options={[
                  { value: '1', label: __( '1 Term (Annual)', 'codeclove-school-management' ) },
                  { value: '2', label: __( '2 Semesters', 'codeclove-school-management' ) },
                  { value: '3', label: __( '3 Terms', 'codeclove-school-management' ) },
                  { value: '4', label: __( '4 Quarters', 'codeclove-school-management' ) },
                ]}
              />
            </FormField>
          </div>
        )}

        {(draft.classScope === 'custom' || draft.presetCode === 'CUSTOM') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
            <WizardTagListEditor
              label={effectiveUnitLabelPlural}
              values={draft.customUnits}
              onChange={(next) => onUpdateDraft({ customUnits: next })}
              placeholder={sprintf( __( 'e.g. %s 1', 'codeclove-school-management' ), effectiveUnitLabelSingular )}
            />
            <WizardTagListEditor
              label={effectiveGroupLabelPlural}
              values={draft.customGroups}
              onChange={(next) => onUpdateDraft({ customGroups: next })}
              placeholder={sprintf(
                __( 'e.g. %s', 'codeclove-school-management' ),
                activeGroups[0] || __( 'Section A', 'codeclove-school-management' )
              )}
            />
          </div>
        )}

        {/* Consequence Preview */}
        <p className="text-xs text-text-muted pt-2 border-t border-border">
          {isKeepingExistingSession
            ? sprintf(
                __( 'Saves %1$d default %2$s for future school years; your active session remains unchanged.', 'codeclove-school-management' ),
                activeUnits.length,
                effectiveUnitLabelPlural.toLowerCase()
              )
            : activeUnits.length > 0
            ? sprintf(
                __( 'Next step will prepare %1$d %2$s (%3$s) and %4$d %5$s.', 'codeclove-school-management' ),
                activeUnits.length,
                effectiveUnitLabelPlural.toLowerCase(),
                activeGroups.length > 0
                  ? `${activeGroups.join(', ')}`
                  : __( 'no sections', 'codeclove-school-management' ),
                effectiveTermsCount,
                termWord
              )
            : sprintf(
                __( 'Next step will create your school year with %1$d %2$s and an empty class list.', 'codeclove-school-management' ),
                effectiveTermsCount,
                termWord
              )}
        </p>

        {draft.presetCode !== 'CUSTOM' && (
          <div className="space-y-2">
            <Checkbox
              checked={draft.preserveSiteLocale}
              onChange={(e) => onUpdateDraft({ preserveSiteLocale: e.target.checked })}
              label={__( 'Keep my WordPress site timezone, language, and date format unchanged', 'codeclove-school-management' )}
            />
            {!draft.preserveSiteLocale && (
              <div className="flex items-start gap-2 rounded-md border border-warning-border bg-warning-dim px-3 py-2 text-xs text-text">
                <AlertTriangle size={14} className="text-warning shrink-0 mt-0.5" />
                <span>
                  {__( 'Applying regional timezone & date formats will reload the dashboard after setup completes.', 'codeclove-school-management' )}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export function StepSchoolYear({
  draft,
  errors,
  existingSessions,
  previewTerms,
  activeUnits,
  activeGroups,
  effectiveUnitLabelPlural,
  effectiveGroupLabelPlural,
  effectiveDateFormat,
  formatDate,
  headingRef,
  sessionNameRef,
  onUpdateDraft,
  onClearError,
}: {
  draft: WizardDraft
  errors: Record<string, string>
  existingSessions: AcademicSession[]
  previewTerms: Array<{ name: string; code: string; start_date: string; end_date: string }>
  activeUnits: string[]
  activeGroups: string[]
  effectiveUnitLabelPlural: string
  effectiveGroupLabelPlural: string
  effectiveDateFormat?: string
  formatDate: (d: string | Date) => string
  headingRef: RefObject<HTMLHeadingElement>
  sessionNameRef: RefObject<HTMLInputElement>
  onUpdateDraft: (patch: Partial<WizardDraft>) => void
  onClearError: (field: string) => void
}) {
  const hasExistingSessions = existingSessions.length > 0
  const primaryExisting = existingSessions.find((s) => s.is_current) ?? existingSessions[0]

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 ref={headingRef} tabIndex={-1} className={STEP_HEADING_CLASS}>
          {__( 'Set up your current school year', 'codeclove-school-management' )}
        </h1>
        <p className="text-sm text-text-muted">
          {__( 'Students, attendance, and fee invoices are organized inside an active year.', 'codeclove-school-management' )}
        </p>
      </div>

      {hasExistingSessions && (
        <div className="p-3.5 rounded-lg border border-border bg-bg-surface space-y-2.5">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-text">
              {existingSessions.length === 1
                ? sprintf(
                    __( 'Found 1 existing session (%s).', 'codeclove-school-management' ),
                    primaryExisting?.name ?? ''
                  )
                : sprintf(
                    __( 'Found %1$d existing sessions (current: %2$s).', 'codeclove-school-management' ),
                    existingSessions.length,
                    primaryExisting?.name ?? ''
                  )}
            </p>
            <p className="text-xs text-text-muted">
              {__( 'Keep your existing session cleanly or add a separate school year below.', 'codeclove-school-management' )}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={draft.sessionMode === 'existing'}
              onClick={() => onUpdateDraft({ sessionMode: 'existing' })}
              className={cn(
                'px-3 py-1.5 rounded-md border text-xs transition-colors duration-150 cursor-pointer',
                draft.sessionMode === 'existing' ? SEGMENT_OPTION_ACTIVE : SEGMENT_OPTION_IDLE
              )}
            >
              {__( 'Keep existing session', 'codeclove-school-management' )}
            </button>
            <button
              type="button"
              aria-pressed={draft.sessionMode === 'create'}
              onClick={() => onUpdateDraft({ sessionMode: 'create' })}
              className={cn(
                'px-3 py-1.5 rounded-md border text-xs transition-colors duration-150 cursor-pointer',
                draft.sessionMode === 'create' ? SEGMENT_OPTION_ACTIVE : SEGMENT_OPTION_IDLE
              )}
            >
              {__( 'Create a new session', 'codeclove-school-management' )}
            </button>
          </div>
        </div>
      )}

      {hasExistingSessions && draft.sessionMode === 'existing' && primaryExisting && (
        <div className="p-4 rounded-lg border border-border bg-bg-surface space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-text">
              <Calendar size={14} className="text-brand shrink-0" />
              <span>{primaryExisting.name}</span>
            </div>
            <Badge variant={primaryExisting.is_current ? 'active' : 'default'} size="sm">
              {primaryExisting.is_current
                ? __( 'Current Active Year', 'codeclove-school-management' )
                : __( 'Existing Session', 'codeclove-school-management' )}
            </Badge>
          </div>
          <p className="text-xs text-text-muted">
            {sprintf(
              __( '%1$s → %2$s · %3$d terms configured. Existing classes and enrollments will stay untouched.', 'codeclove-school-management' ),
              formatDate(primaryExisting.start_date),
              formatDate(primaryExisting.end_date),
              primaryExisting.terms_count ?? 0
            )}
          </p>
        </div>
      )}

      {draft.sessionMode === 'create' && (
        <div className="space-y-4">
          <FormField
            label={__( 'Academic Year Name', 'codeclove-school-management' )}
            inputId="setup-session-name"
            required
            error={errors.sessionName}
          >
            <Input
              ref={sessionNameRef}
              id="setup-session-name"
              name="session_name"
              enterKeyHint="next"
              required
              value={draft.sessionName}
              onChange={(e) => {
                onUpdateDraft({ sessionName: e.target.value, sessionCustomized: true })
                if (errors.sessionName) onClearError('sessionName')
              }}
              placeholder="2026–2027"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label={__( 'Start Date', 'codeclove-school-management' )}
              inputId="setup-session-start"
              required
              error={errors.sessionStartDate}
            >
              <DatePicker
                id="setup-session-start"
                value={draft.sessionStartDate}
                dateFormat={effectiveDateFormat}
                onChange={(val) => onUpdateDraft({ sessionStartDate: val, sessionCustomized: true })}
                clearable={false}
                error={Boolean(errors.sessionStartDate)}
              />
            </FormField>

            <FormField
              label={__( 'End Date', 'codeclove-school-management' )}
              inputId="setup-session-end"
              required
              error={errors.sessionEndDate}
            >
              <DatePicker
                id="setup-session-end"
                value={draft.sessionEndDate}
                dateFormat={effectiveDateFormat}
                onChange={(val) => onUpdateDraft({ sessionEndDate: val, sessionCustomized: true })}
                clearable={false}
                error={Boolean(errors.sessionEndDate)}
              />
            </FormField>
          </div>

          <Checkbox
            checked={draft.setAsCurrent}
            onChange={(e) => onUpdateDraft({ setAsCurrent: e.target.checked })}
            label={__( 'Set as the active school year right away', 'codeclove-school-management' )}
          />

          {/* Live Creation Preview */}
          <div className="p-4 rounded-lg border border-border bg-bg-surface space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-text">
              <Calendar size={14} className="text-brand shrink-0" />
              <span>{__( 'What will be created automatically', 'codeclove-school-management' )}</span>
            </div>
            {previewTerms.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-0.5">
                {previewTerms.map((term) => (
                  <Badge key={term.code} variant="default" size="sm">
                    {`${term.name} (${formatDate(term.start_date)} → ${formatDate(term.end_date)})`}
                  </Badge>
                ))}
              </div>
            )}
            <p className="text-xs text-text-muted">
              {activeUnits.length > 0
                ? sprintf(
                    __( '%1$d %2$s (%3$s … %4$s) with %5$d %6$s.', 'codeclove-school-management' ),
                    activeUnits.length,
                    effectiveUnitLabelPlural.toLowerCase(),
                    activeUnits[0],
                    activeUnits[activeUnits.length - 1],
                    activeGroups.length,
                    effectiveGroupLabelPlural.toLowerCase()
                  )
                : __( 'Empty class list — you can add classes individually under Academics.', 'codeclove-school-management' )}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

function getBundleStatusLabel(
  keys: ShortcodePageKey[],
  pageItems: ShortcodePageItem[]
): string | null {
  if (pageItems.length === 0) return null
  const matching = pageItems.filter((item) => keys.includes(item.key))
  if (matching.length === 0) return null

  const linked = matching.filter((item) => item.linked_page && item.linked_page.status !== 'trash')
  if (linked.length === matching.length) {
    if (linked.length === 1 && linked[0]?.linked_page?.slug) {
      return sprintf( __( 'Linked (/%s/)', 'codeclove-school-management' ), linked[0].linked_page.slug )
    }
    return __( 'Already linked', 'codeclove-school-management' )
  }
  return null
}

export function StepWebsitePages({
  draft,
  canPublishPages,
  pageItems,
  headingRef,
  onUpdateDraft,
}: {
  draft: WizardDraft
  canPublishPages: boolean
  pageItems: ShortcodePageItem[]
  headingRef: RefObject<HTMLHeadingElement>
  onUpdateDraft: (patch: Partial<WizardDraft>) => void
}) {
  const bundles: Array<{
    key: 'bundlePortal' | 'bundleAdmissions' | 'bundleCareers'
    checked: boolean
    label: string
    description: string
    pageKeys: ShortcodePageKey[]
  }> = [
    {
      key: 'bundlePortal',
      checked: draft.bundlePortal,
      label: __( 'Student & Parent Portal', 'codeclove-school-management' ),
      description: __( 'Self-service sign-in hub for families to view attendance, schedules, and fee receipts (/student-portal/).', 'codeclove-school-management' ),
      pageKeys: ['portal'],
    },
    {
      key: 'bundleAdmissions',
      checked: draft.bundleAdmissions,
      label: __( 'Online Admissions & Status Tracker', 'codeclove-school-management' ),
      description: __( 'Public inquiry and admission application forms plus an application status lookup page.', 'codeclove-school-management' ),
      pageKeys: ['inquiry_form', 'admission_form', 'application_status'],
    },
    {
      key: 'bundleCareers',
      checked: draft.bundleCareers,
      label: __( 'Staff Recruitment & Careers Page', 'codeclove-school-management' ),
      description: __( 'Optional public teacher/staff application form and candidate status lookup.', 'codeclove-school-management' ),
      pageKeys: ['staff_application_form', 'staff_application_status'],
    },
  ]

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 ref={headingRef} tabIndex={-1} className={STEP_HEADING_CLASS}>
          {__( 'Choose your public WordPress pages', 'codeclove-school-management' )}
        </h1>
        <p className="text-sm text-text-muted">
          {__( 'CodeClove sets up ready-to-use pages on your website. Existing matching pages are linked automatically.', 'codeclove-school-management' )}
        </p>
      </div>

      {!canPublishPages ? (
        <Alert
          variant="info"
          title={__( 'WordPress page publishing permission required', 'codeclove-school-management' )}
        >
          <p className="text-xs mt-0.5">
            {__( 'Your WordPress account cannot publish pages. Ask an administrator to create public pages later in Settings > Pages & Shortcodes.', 'codeclove-school-management' )}
          </p>
        </Alert>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2.5">
            {bundles.map((bundle) => {
              const statusLabel = getBundleStatusLabel(bundle.pageKeys, pageItems)
              return (
                <div key={bundle.key} className={getPageBundleCardClasses(bundle.checked)}>
                  <div className="flex items-start justify-between gap-2">
                    <Checkbox
                      checked={bundle.checked}
                      onChange={(e) => onUpdateDraft({ [bundle.key]: e.target.checked })}
                      label={bundle.label}
                      description={bundle.description}
                    />
                    {statusLabel && (
                      <Badge variant="default" size="sm" className="shrink-0 normal-case">
                        {statusLabel}
                      </Badge>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {(draft.bundlePortal || draft.bundleAdmissions || draft.bundleCareers) && (
            <div className="p-3.5 rounded-lg border border-border bg-bg-surface space-y-2">
              <div className="text-xs font-semibold text-text">
                {__( 'Page Visibility', 'codeclove-school-management' )}
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2 text-sm text-text cursor-pointer">
                  <input
                    type="radio"
                    name="page_status"
                    checked={draft.pageStatus === 'publish'}
                    onChange={() => onUpdateDraft({ pageStatus: 'publish' })}
                    className="accent-brand"
                  />
                  <span>{__( 'Publish immediately', 'codeclove-school-management' )}</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-text cursor-pointer">
                  <input
                    type="radio"
                    name="page_status"
                    checked={draft.pageStatus === 'draft'}
                    onChange={() => onUpdateDraft({ pageStatus: 'draft' })}
                    className="accent-brand"
                  />
                  <span>{__( 'Save as Drafts first', 'codeclove-school-management' )}</span>
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
