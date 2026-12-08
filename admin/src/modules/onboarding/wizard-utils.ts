/**
 * Pure state helpers, preset blueprints, validation, and commit orchestration
 * for SetupWizardPage.
 */

import { GraduationCap, Landmark, School } from 'lucide-react'
import type { CodeCloveSettings, ShortcodePageKey } from '@/api/settings'
import { getDefaultSessionValues } from '@/modules/academics/academic-utils'
import { __ } from '@/lib/i18n'

export type WizardStep = 1 | 2 | 3 | 4
export type PresetSelection = 'IN' | 'US' | 'GB' | 'CUSTOM'
export type ClassScope = 'all' | 'primary' | 'secondary' | 'none' | 'custom'

export interface WizardDraft {
  step: WizardStep
  schoolName: string
  schoolEmail: string
  schoolLogo: string
  presetCode: PresetSelection
  currency: string
  preserveSiteLocale: boolean
  classScope: ClassScope
  customUnits: string[]
  customGroups: string[]
  customStartMonth: number
  customEndMonth: number
  customTermsCount: number
  sessionMode: 'create' | 'existing'
  sessionName: string
  sessionStartDate: string
  sessionEndDate: string
  setAsCurrent: boolean
  sessionCustomized?: boolean
  bundlePortal: boolean
  bundleAdmissions: boolean
  bundleCareers: boolean
  pageStatus: 'publish' | 'draft'
}

export interface PresetBlueprint {
  code: 'IN' | 'US' | 'GB'
  title: string
  preview: string
  cycleLabel: string
  currency: string
  dateFormat: string
  startMonth: number
  endMonth: number
  termsCount: number
  termLabel: string
  unitLabelSingular: string
  unitLabelPlural: string
  groupLabelPlural: string
  allUnits: string[]
  primaryUnits: string[]
  secondaryUnits: string[]
  defaultGroups: string[]
  icon: typeof School
}

export const DRAFT_STORAGE_KEY = 'codeclove_setup_draft'
export const WELCOME_STORAGE_KEY = 'codeclove_setup_welcome'

export interface SetupWelcomeSummary {
  schoolName: string
  sessionLabel: string
  unitsCount: number
  pagesCount: number
}

export const PRESET_BLUEPRINTS: Record<'IN' | 'US' | 'GB', PresetBlueprint> = {
  IN: {
    code: 'IN',
    title: __( 'Class & Section (Standard)', 'codeclove-school-management' ),
    preview: __( 'Nursery–Class 12 · Section A–D · Apr – Mar · ₹ INR', 'codeclove-school-management' ),
    cycleLabel: __( 'Apr – Mar · 3 Terms', 'codeclove-school-management' ),
    currency: 'INR',
    dateFormat: 'd/m/Y',
    startMonth: 4,
    endMonth: 3,
    termsCount: 3,
    termLabel: __( 'Term', 'codeclove-school-management' ),
    unitLabelSingular: __( 'Class', 'codeclove-school-management' ),
    unitLabelPlural: __( 'Classes', 'codeclove-school-management' ),
    groupLabelPlural: __( 'Sections', 'codeclove-school-management' ),
    allUnits: [
      'Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4',
      'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10',
      'Class 11', 'Class 12',
    ],
    primaryUnits: ['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'],
    secondaryUnits: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    defaultGroups: ['A', 'B', 'C', 'D'],
    icon: School,
  },
  US: {
    code: 'US',
    title: __( 'Grade & Section (K-12)', 'codeclove-school-management' ),
    preview: __( 'Pre-K–Grade 12 · Homeroom A–B · Sep – Jun · $ USD', 'codeclove-school-management' ),
    cycleLabel: __( 'Sep – Jun · 2 Semesters', 'codeclove-school-management' ),
    currency: 'USD',
    dateFormat: 'm/d/Y',
    startMonth: 9,
    endMonth: 6,
    termsCount: 2,
    termLabel: __( 'Semester', 'codeclove-school-management' ),
    unitLabelSingular: __( 'Grade', 'codeclove-school-management' ),
    unitLabelPlural: __( 'Grades', 'codeclove-school-management' ),
    groupLabelPlural: __( 'Homerooms', 'codeclove-school-management' ),
    allUnits: [
      'Pre-K', 'Kindergarten', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4',
      'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10',
      'Grade 11', 'Grade 12',
    ],
    primaryUnits: ['Pre-K', 'Kindergarten', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5'],
    secondaryUnits: ['Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
    defaultGroups: ['Homeroom A', 'Homeroom B'],
    icon: GraduationCap,
  },
  GB: {
    code: 'GB',
    title: __( 'Year & Form (British / Commonwealth)', 'codeclove-school-management' ),
    preview: __( 'Reception–Year 13 · Form A–B · Sep – Jul · £ GBP', 'codeclove-school-management' ),
    cycleLabel: __( 'Sep – Jul · 3 Terms', 'codeclove-school-management' ),
    currency: 'GBP',
    dateFormat: 'd/m/Y',
    startMonth: 9,
    endMonth: 7,
    termsCount: 3,
    termLabel: __( 'Term', 'codeclove-school-management' ),
    unitLabelSingular: __( 'Year', 'codeclove-school-management' ),
    unitLabelPlural: __( 'Years', 'codeclove-school-management' ),
    groupLabelPlural: __( 'Forms', 'codeclove-school-management' ),
    allUnits: [
      'Reception', 'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5',
      'Year 6', 'Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11',
      'Year 12', 'Year 13',
    ],
    primaryUnits: ['Reception', 'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6'],
    secondaryUnits: ['Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Year 13'],
    defaultGroups: ['Form A', 'Form B'],
    icon: Landmark,
  },
}

export function normalizePresetCode(raw?: string | null): PresetSelection {
  const upper = (raw || '').toUpperCase()
  if (upper === 'IN' || upper === 'US' || upper === 'GB') return upper
  return 'US'
}

export function resolveUnitsForScope(presetCode: PresetSelection, scope: ClassScope, customUnits: string[]): string[] {
  if (presetCode === 'CUSTOM') return scope === 'none' ? [] : customUnits
  const bp = PRESET_BLUEPRINTS[presetCode]
  switch (scope) {
    case 'primary':
      return bp.primaryUnits
    case 'secondary':
      return bp.secondaryUnits
    case 'none':
      return []
    case 'custom':
      return customUnits
    case 'all':
    default:
      return bp.allUnits
  }
}

export function resolveGroupsForScope(presetCode: PresetSelection, scope: ClassScope, customGroups: string[]): string[] {
  if (scope === 'none') return []
  if (presetCode === 'CUSTOM' || scope === 'custom') return customGroups
  return PRESET_BLUEPRINTS[presetCode].defaultGroups
}

export function buildSessionDraftPatch(
  startMonth: number,
  endMonth: number,
  latestSession?: { start_date: string; end_date: string } | null
): Pick<WizardDraft, 'sessionName' | 'sessionStartDate' | 'sessionEndDate'> {
  const defaults = getDefaultSessionValues({
    startMonth,
    endMonth,
    latestSession,
    status: 'active',
  })
  return {
    sessionName: defaults.name,
    sessionStartDate: defaults.start_date,
    sessionEndDate: defaults.end_date,
  }
}

export function buildInitialDraft(
  detectedPreset: PresetSelection,
  defaultName: string,
  defaultEmail: string,
  defaultLogo: string,
  defaultCurrency: string,
  latestSession?: { start_date: string; end_date: string } | null
): WizardDraft {
  const bp = detectedPreset === 'CUSTOM' ? PRESET_BLUEPRINTS.US : PRESET_BLUEPRINTS[detectedPreset]
  const sessionPatch = buildSessionDraftPatch(bp.startMonth, bp.endMonth, latestSession)

  return {
    step: 1,
    schoolName: defaultName,
    schoolEmail: defaultEmail,
    schoolLogo: defaultLogo,
    presetCode: detectedPreset,
    currency: defaultCurrency || bp.currency,
    preserveSiteLocale: true,
    classScope: 'all',
    customUnits: [...bp.allUnits],
    customGroups: [...bp.defaultGroups],
    customStartMonth: bp.startMonth,
    customEndMonth: bp.endMonth,
    customTermsCount: bp.termsCount,
    sessionMode: 'create',
    ...sessionPatch,
    setAsCurrent: true,
    sessionCustomized: false,
    bundlePortal: true,
    bundleAdmissions: true,
    bundleCareers: false,
    pageStatus: 'publish',
  }
}

export function readStoredDraft(): Partial<WizardDraft> | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Partial<WizardDraft>) : null
  } catch {
    return null
  }
}

export function clearStoredDraft() {
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY)
  } catch {
    // ignore storage restriction
  }
}

export function writeSetupWelcome(summary: SetupWelcomeSummary) {
  try {
    sessionStorage.setItem(WELCOME_STORAGE_KEY, JSON.stringify(summary))
  } catch {
    // ignore storage restriction
  }
}

export function readSetupWelcome(): SetupWelcomeSummary | null {
  try {
    const raw = sessionStorage.getItem(WELCOME_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as SetupWelcomeSummary) : null
  } catch {
    return null
  }
}

export function clearSetupWelcome() {
  try {
    sessionStorage.removeItem(WELCOME_STORAGE_KEY)
  } catch {
    // ignore storage restriction
  }
}

export function getSelectedShortcodeKeys(
  draft: Pick<WizardDraft, 'bundlePortal' | 'bundleAdmissions' | 'bundleCareers'>
): ShortcodePageKey[] {
  const selectedKeys: ShortcodePageKey[] = []
  if (draft.bundlePortal) selectedKeys.push('portal')
  if (draft.bundleAdmissions) {
    selectedKeys.push('inquiry_form', 'admission_form', 'application_status')
  }
  if (draft.bundleCareers) {
    selectedKeys.push('staff_application_form', 'staff_application_status')
  }
  return selectedKeys
}

export function validateWizardStep1(
  draft: Pick<WizardDraft, 'schoolName' | 'schoolEmail'>
): Record<string, string> {
  const nextErrors: Record<string, string> = {}
  if (!draft.schoolName.trim()) {
    nextErrors.schoolName = __( 'Enter your school or institution name.', 'codeclove-school-management' )
  }
  const email = draft.schoolEmail.trim()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    nextErrors.schoolEmail = __( 'Enter a valid contact email address.', 'codeclove-school-management' )
  }
  return nextErrors
}

export function validateWizardStep3(
  draft: Pick<WizardDraft, 'sessionMode' | 'sessionName' | 'sessionStartDate' | 'sessionEndDate'>,
  hasExistingSessions: boolean
): Record<string, string> {
  if (draft.sessionMode === 'existing' && hasExistingSessions) {
    return {}
  }
  const nextErrors: Record<string, string> = {}
  if (draft.sessionName.trim().length < 2) {
    nextErrors.sessionName = __( 'Enter an academic year name (at least 2 characters).', 'codeclove-school-management' )
  }
  if (!draft.sessionStartDate) {
    nextErrors.sessionStartDate = __( 'Select a start date.', 'codeclove-school-management' )
  }
  if (!draft.sessionEndDate) {
    nextErrors.sessionEndDate = __( 'Select an end date.', 'codeclove-school-management' )
  } else if (draft.sessionStartDate && draft.sessionEndDate <= draft.sessionStartDate) {
    nextErrors.sessionEndDate = __( 'End date must be after start date.', 'codeclove-school-management' )
  }
  return nextErrors
}

export interface WizardCommitState {
  presetApplied: boolean
  settingsSaved: boolean
  createdSessionId: number | null
  pagesCreated: boolean
}

export interface WizardCommitDeps {
  applyPreset: (args: { code: 'IN' | 'US' | 'GB'; mode: 'replace_defaults'; preserve_locale: boolean }) => Promise<unknown>
  updateSettings: (payload: Partial<CodeCloveSettings>) => Promise<CodeCloveSettings | undefined>
  createSession: (payload: {
    name: string
    start_date: string
    end_date: string
    status: 'active'
    is_current: boolean
    use_default_units?: boolean
  }) => Promise<{ id: number; name: string }>
  createShortcodePages: (params: { keys: ShortcodePageKey[]; status: 'publish' | 'draft' }) => Promise<unknown>
}

export async function executeWizardCommit(params: {
  draft: WizardDraft
  existingSchool?: Partial<CodeCloveSettings['school']>
  activeUnits: string[]
  activeGroups: string[]
  effectiveTermsCount: number
  canPublishPages: boolean
  commit: WizardCommitState
  deps: WizardCommitDeps
}): Promise<CodeCloveSettings | undefined> {
  const { draft, existingSchool, activeUnits, activeGroups, effectiveTermsCount, canPublishPages, commit, deps } = params

  const fallbackStartMonth =
    draft.presetCode === 'CUSTOM' ? draft.customStartMonth : PRESET_BLUEPRINTS[draft.presetCode].startMonth
  const fallbackEndMonth =
    draft.presetCode === 'CUSTOM' ? draft.customEndMonth : PRESET_BLUEPRINTS[draft.presetCode].endMonth

  const startMonth =
    draft.sessionMode === 'create' && draft.sessionStartDate
      ? Number(draft.sessionStartDate.slice(5, 7))
      : fallbackStartMonth
  const endMonth =
    draft.sessionMode === 'create' && draft.sessionEndDate
      ? Number(draft.sessionEndDate.slice(5, 7))
      : fallbackEndMonth

  if (draft.presetCode !== 'CUSTOM' && !commit.presetApplied) {
    await deps.applyPreset({
      code: draft.presetCode,
      mode: 'replace_defaults',
      preserve_locale: draft.preserveSiteLocale,
    })
    commit.presetApplied = true
  }

  let savedSettings: CodeCloveSettings | undefined
  if (!commit.settingsSaved) {
    const eduPatch: Record<string, unknown> = {
      default_academic_units: activeUnits,
      default_groups_per_unit: activeGroups,
      default_number_terms: effectiveTermsCount,
      academic_year_start_month: startMonth,
      academic_year_end_month: endMonth,
    }
    if (draft.presetCode === 'CUSTOM') {
      eduPatch.preset = null
      eduPatch.preset_name = __( 'Custom Structure', 'codeclove-school-management' )
    }

    const currencyOverridden =
      draft.presetCode === 'CUSTOM' || draft.currency !== PRESET_BLUEPRINTS[draft.presetCode].currency
    const localizationPatch: Record<string, unknown> = { currency: draft.currency }
    if (currencyOverridden && draft.currency !== 'INR') {
      localizationPatch.number_format = 'standard'
    }

    savedSettings = await deps.updateSettings({
      school: {
        ...(existingSchool ?? {}),
        name: draft.schoolName.trim(),
        email: draft.schoolEmail.trim(),
        logo: draft.schoolLogo || existingSchool?.logo || '',
      } as CodeCloveSettings['school'],
      education_system: eduPatch as unknown as CodeCloveSettings['education_system'],
      localization: localizationPatch as unknown as CodeCloveSettings['localization'],
      onboarding: {
        status: 'completed',
        completed_at: new Date().toISOString(),
      },
    })
    commit.settingsSaved = true
  }

  if (draft.sessionMode === 'create' && !commit.createdSessionId) {
    const created = await deps.createSession({
      name: draft.sessionName.trim(),
      start_date: draft.sessionStartDate,
      end_date: draft.sessionEndDate,
      status: 'active',
      is_current: draft.setAsCurrent,
      use_default_units: true,
    })
    commit.createdSessionId = created.id

    const sessionInfo = {
      id: created.id,
      label: created.name,
      status: 'active' as const,
    }
    try {
      localStorage.setItem('codeclove_selected_session', JSON.stringify(sessionInfo))
    } catch {
      // ignore storage errors
    }
    if (typeof window !== 'undefined' && window.CodeCloveConfig) {
      window.CodeCloveConfig.currentSession = sessionInfo
    }
  }

  const selectedKeys = getSelectedShortcodeKeys(draft)
  if (selectedKeys.length > 0 && canPublishPages && !commit.pagesCreated) {
    await deps.createShortcodePages({
      keys: selectedKeys,
      status: draft.pageStatus,
    })
    commit.pagesCreated = true
  }

  return savedSettings
}
