/**
 * Tab: Education — academic structure presets, cycle defaults, and terminology labels.
 */

import { useMemo } from 'react'
import type { UseFormRegister, UseFormWatch, Control, Path } from 'react-hook-form'
import type { CodeCloveSettings } from '@/api/settings'
import { FormGroup, FormSelect, StringListEditor } from '../components/SettingsFormPrimitives'
import { Badge, Button, Card, Input } from '@/components/ui'
import {
  BookOpen,
  Globe,
  Languages,
  Scale,
  GraduationCap,
  School,
  Landmark,
  type LucideIcon,
} from 'lucide-react'
import { ROUTES } from '@/lib/constants'
import { __, sprintf } from '@/lib/i18n'
import { cn } from '@/lib/utils'

type Register = UseFormRegister<CodeCloveSettings>

interface EducationTabProps {
  register: Register
  presets: Array<{ code: string; name: string }>
  selectedPreset: string
  setSelectedPreset: (code: string) => void
  onApplyPresetClick: () => void
  watch: UseFormWatch<CodeCloveSettings>
  control: Control<CodeCloveSettings>
}

interface PresetMeta {
  icon: LucideIcon
  title: string
  meta: string
  aliases: string[]
}

function getPresetCardClasses(isSelected: boolean, isActive: boolean): string {
  if (isSelected) return 'border-brand bg-brand-dim/30'
  if (isActive) return 'border-success-border bg-success-dim/30'
  return 'border-border bg-bg-surface hover:border-border-strong hover:bg-hover-bg'
}

export function EducationTab({
  register,
  presets,
  selectedPreset,
  setSelectedPreset,
  onApplyPresetClick,
  watch,
  control,
}: EducationTabProps) {
  const isPro = globalThis.window?.CodeCloveConfig?.isPro ?? false
  const activePresetName = watch('education_system.preset_name')
  const activePresetCode = watch('education_system.preset')
  const isCustomized = watch('education_system.customized')

  const months = useMemo(
    () => [
      { value: '1',  label: __( 'January', 'codeclove-school-management' ) },
      { value: '2',  label: __( 'February', 'codeclove-school-management' ) },
      { value: '3',  label: __( 'March', 'codeclove-school-management' ) },
      { value: '4',  label: __( 'April', 'codeclove-school-management' ) },
      { value: '5',  label: __( 'May', 'codeclove-school-management' ) },
      { value: '6',  label: __( 'June', 'codeclove-school-management' ) },
      { value: '7',  label: __( 'July', 'codeclove-school-management' ) },
      { value: '8',  label: __( 'August', 'codeclove-school-management' ) },
      { value: '9',  label: __( 'September', 'codeclove-school-management' ) },
      { value: '10', label: __( 'October', 'codeclove-school-management' ) },
      { value: '11', label: __( 'November', 'codeclove-school-management' ) },
      { value: '12', label: __( 'December', 'codeclove-school-management' ) },
    ],
    []
  )

  const gradingSchemes = useMemo(
    () => [
      { value: 'marks_percentage', label: __( 'Marks & Percentage (0–100%)', 'codeclove-school-management' ) },
      { value: 'letter_gpa',       label: __( 'Letter Grade & GPA (4.0)', 'codeclove-school-management' ) },
      { value: 'levels_marks',     label: __( 'Assessment Levels & Marks', 'codeclove-school-management' ) },
    ],
    []
  )

  const termOptions = useMemo(
    () => [
      { value: '1', label: __( '1 Term (Annual)', 'codeclove-school-management' ) },
      { value: '2', label: __( '2 Terms (Semesters)', 'codeclove-school-management' ) },
      { value: '3', label: __( '3 Terms (Trimesters)', 'codeclove-school-management' ) },
      { value: '4', label: __( '4 Terms (Quarters)', 'codeclove-school-management' ) },
      { value: '5', label: __( '5 Terms', 'codeclove-school-management' ) },
      { value: '6', label: __( '6 Terms (Bimesters)', 'codeclove-school-management' ) },
    ],
    []
  )

  const termKeys = useMemo<Array<{ key: string; label: string }>>(
    () => [
      { key: 'academic_session',      label: __( 'Academic Session', 'codeclove-school-management' ) },
      { key: 'academic_term',         label: __( 'Academic Term', 'codeclove-school-management' ) },
      { key: 'academic_unit',         label: __( 'Academic Unit', 'codeclove-school-management' ) },
      { key: 'academic_group',        label: __( 'Academic Group', 'codeclove-school-management' ) },
      { key: 'subject',               label: __( 'Subject', 'codeclove-school-management' ) },
      { key: 'assessment',            label: __( 'Assessment', 'codeclove-school-management' ) },
      { key: 'student',               label: __( 'Student', 'codeclove-school-management' ) },
      { key: 'staff_member',          label: __( 'Staff Member', 'codeclove-school-management' ) },
      { key: 'guardian',              label: __( 'Guardian', 'codeclove-school-management' ) },
      { key: 'admission_application', label: __( 'Admission Application', 'codeclove-school-management' ) },
      { key: 'staff_application',     label: __( 'Staff Application', 'codeclove-school-management' ) },
      { key: 'fee_type',              label: __( 'Fee Type', 'codeclove-school-management' ) },
      { key: 'invoice',               label: __( 'Invoice', 'codeclove-school-management' ) },
      { key: 'payment',               label: __( 'Payment', 'codeclove-school-management' ) },
      { key: 'attendance_record',     label: __( 'Attendance Record', 'codeclove-school-management' ) },
    ],
    []
  )

  const presetMetadata = useMemo<Record<string, PresetMeta>>(
    () => ({
      US: {
        icon: GraduationCap,
        title: __( 'Grade & Section (K-12)', 'codeclove-school-management' ),
        meta: __( 'GPA / Letter Grade · Aug – Jun', 'codeclove-school-management' ),
        aliases: ['United States', 'Grade & Section (K-12)'],
      },
      IN: {
        icon: School,
        title: __( 'Class & Section (Standard)', 'codeclove-school-management' ),
        meta: __( 'Marks & Percentage · Apr – Mar', 'codeclove-school-management' ),
        aliases: ['India', 'Class & Section (Standard)'],
      },
      GB: {
        icon: Landmark,
        title: __( 'Year & Form (British / Commonwealth)', 'codeclove-school-management' ),
        meta: __( 'Key Stages · Sep – Jul', 'codeclove-school-management' ),
        aliases: ['United Kingdom', 'Year & Form (British / Commonwealth)'],
      },
    }),
    []
  )

  const getPresetMeta = (preset: { code: string; name: string }): PresetMeta =>
    presetMetadata[preset.code.toUpperCase()] ?? {
      icon: Globe,
      title: preset.name,
      meta: __( 'Custom structure preset', 'codeclove-school-management' ),
      aliases: [preset.name],
    }

  const isPresetActive = (preset: { code: string; name: string }, meta: PresetMeta): boolean => {
    if (activePresetCode?.toUpperCase() === preset.code.toUpperCase()) return true
    if (!activePresetName) return false
    return activePresetName === preset.name || meta.aliases.includes(activePresetName)
  }

  const selectedMeta = presets.find((p) => p.code === selectedPreset)
  const selectedTitle = selectedMeta ? getPresetMeta(selectedMeta).title : ''

  return (
    <div className="space-y-6">
      {/* Cohort & Academic Structure */}
      <FormGroup
        title={__( 'Cohort & Academic Structure', 'codeclove-school-management' )}
        description={__( 'Select a structure preset to configure terminology, grading defaults, and session dates.', 'codeclove-school-management' )}
        icon={Globe}
        cols={1}
      >
        <div
          role="radiogroup"
          aria-label={__( 'Cohort & Academic Structure', 'codeclove-school-management' )}
          className="grid grid-cols-1 md:grid-cols-3 gap-3"
        >
          {presets.map((preset) => {
            const meta = getPresetMeta(preset)
            const Icon = meta.icon
            const isSelected = selectedPreset === preset.code
            const isActive = isPresetActive(preset, meta)

            return (
              <div
                key={preset.code}
                role="radio"
                aria-checked={isSelected}
                tabIndex={0}
                onClick={() => setSelectedPreset(preset.code)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setSelectedPreset(preset.code)
                  }
                }}
                className={cn(
                  'flex flex-col justify-between gap-3 p-3.5 rounded-lg border cursor-pointer select-none transition-colors duration-150',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring focus-visible:ring-offset-1 focus-visible:ring-offset-bg-base',
                  getPresetCardClasses(isSelected, isActive)
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={cn(
                      'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                      isSelected || isActive ? 'bg-brand-dim text-brand' : 'bg-bg-overlay text-text-muted'
                    )}
                  >
                    <Icon size={16} />
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isActive && (
                      <Badge variant="success" dot size="sm">
                        {__( 'Active', 'codeclove-school-management' )}
                      </Badge>
                    )}
                    {isActive && isCustomized && (
                      <Badge variant="warning" size="sm">
                        {__( 'Customized', 'codeclove-school-management' )}
                      </Badge>
                    )}
                    {!isActive && isSelected && (
                      <Badge variant="info" size="sm">
                        {__( 'Selected', 'codeclove-school-management' )}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <h4 className="text-sm font-semibold text-text leading-snug">
                    {meta.title}
                  </h4>
                  <p className="text-xs text-text-muted">
                    {meta.meta}
                  </p>
                </div>
              </div>
            )
          })}
        </div>

        {selectedPreset && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
            <span className="text-xs text-text-muted">
              {sprintf( __( 'Selected structure: %s', 'codeclove-school-management' ), selectedTitle )}
            </span>
            <Button type="button" size="sm" onClick={onApplyPresetClick} className="gap-1.5 text-xs">
              <Globe size={13} />
              {__( 'Preview & Apply', 'codeclove-school-management' )}
            </Button>
          </div>
        )}
      </FormGroup>

      {/* Academic Cycle Defaults */}
      <FormGroup
        title={__( 'Academic Cycle Defaults', 'codeclove-school-management' )}
        description={__( 'Defaults used when creating new academic sessions, terms, and classes.', 'codeclove-school-management' )}
        icon={BookOpen}
      >
        <FormSelect
          label={__( 'Session Start Month', 'codeclove-school-management' )}
          name="education_system.academic_year_start_month"
          register={register}
          options={months}
        />
        <FormSelect
          label={__( 'Session End Month', 'codeclove-school-management' )}
          name="education_system.academic_year_end_month"
          register={register}
          options={months}
        />
        <FormSelect
          label={__( 'Default Grading Scheme', 'codeclove-school-management' )}
          name="education_system.grading_default"
          register={register}
          options={gradingSchemes}
        />
        <FormSelect
          label={__( 'Default Terms Per Session', 'codeclove-school-management' )}
          name="education_system.default_number_terms"
          register={register}
          options={termOptions}
        />
        <FormSelect
          label={__( 'Class Seeding Strategy', 'codeclove-school-management' )}
          name="education_system.new_session_classes_creation"
          register={register}
          fullWidth
          options={[
            { value: 'clone',    label: __( 'Clone from previous session', 'codeclove-school-management' ) },
            { value: 'defaults', label: __( 'Create from settings defaults', 'codeclove-school-management' ) },
          ]}
        />

        <div className="col-span-full grid grid-cols-1 sm:grid-cols-2 gap-6 pt-3 border-t border-border">
          <StringListEditor
            embedded
            title={__( 'Default Academic Units', 'codeclove-school-management' )}
            name="education_system.default_academic_units"
            control={control}
            placeholder={__( 'e.g. Grade 1', 'codeclove-school-management' )}
            emptyText={__( 'No units defined.', 'codeclove-school-management' )}
          />
          <StringListEditor
            embedded
            title={__( 'Default Groups Per Unit', 'codeclove-school-management' )}
            name="education_system.default_groups_per_unit"
            control={control}
            placeholder={__( 'e.g. Section A', 'codeclove-school-management' )}
            emptyText={__( 'No groups defined.', 'codeclove-school-management' )}
          />
        </div>
      </FormGroup>

      {/* Evaluation & Grading Scales (Pro-only) */}
      {isPro && (
        <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-brand-dim flex items-center justify-center text-brand flex-shrink-0">
              <Scale size={16} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-text leading-tight">
                {__( 'Evaluation & Grading Scales', 'codeclove-school-management' )}
              </h3>
              <p className="text-sm text-text-muted mt-0.5 leading-normal">
                {__( 'Manage letter grades, GPA tiers, and attainment scales.', 'codeclove-school-management' )}
              </p>
            </div>
          </div>
          <a
            href={`#${ROUTES.EXAM_GRADING}`}
            className="inline-flex items-center justify-center gap-1.5 font-medium whitespace-nowrap rounded transition-colors duration-100 h-7 px-2.5 text-xs bg-bg-elevated text-text hover:bg-hover-bg border border-border shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring shrink-0 self-start sm:self-auto"
          >
            <Scale size={14} />
            <span>{__( 'Manage Grading Scales', 'codeclove-school-management' )}</span>
          </a>
        </Card>
      )}

      {/* Custom Terminology Overrides — compact matrix */}
      <FormGroup
        title={__( 'Custom Terminology Overrides', 'codeclove-school-management' )}
        description={__( 'Customize singular and plural terms used across the interface.', 'codeclove-school-management' )}
        icon={Languages}
        cols={1}
      >
        <div className="border border-border rounded-lg overflow-hidden bg-bg-surface divide-y divide-border">
          <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-4 py-2 bg-bg-overlay text-xs font-semibold text-text-muted">
            <div className="col-span-4">{__( 'Entity', 'codeclove-school-management' )}</div>
            <div className="col-span-4">{__( 'Singular', 'codeclove-school-management' )}</div>
            <div className="col-span-4">{__( 'Plural', 'codeclove-school-management' )}</div>
          </div>

          {termKeys.map(({ key, label }) => {
            const singularName = `labels.${key}.singular` as unknown as Path<CodeCloveSettings>
            const pluralName = `labels.${key}.plural` as unknown as Path<CodeCloveSettings>

            return (
              <div
                key={key}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 px-4 py-2.5 items-center hover:bg-hover-bg/40 transition-colors"
              >
                <span className="sm:col-span-4 text-sm font-medium text-text">
                  {label}
                </span>
                <div className="sm:col-span-4">
                  <Input
                    {...register(singularName)}
                    placeholder={__( 'Singular', 'codeclove-school-management' )}
                    aria-label={sprintf( __( '%s singular label', 'codeclove-school-management' ), label )}
                  />
                </div>
                <div className="sm:col-span-4">
                  <Input
                    {...register(pluralName)}
                    placeholder={__( 'Plural', 'codeclove-school-management' )}
                    aria-label={sprintf( __( '%s plural label', 'codeclove-school-management' ), label )}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </FormGroup>
    </div>
  )
}
