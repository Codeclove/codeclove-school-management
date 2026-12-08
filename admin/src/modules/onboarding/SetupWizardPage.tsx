/**
 * SetupWizardPage — Distraction-free, 4-step initial onboarding wizard (#/setup).
 *
 * Designed for low cognitive load: one focused decision per step, concrete
 * previews, preset-scoped class selection, and idempotent commit-on-finish so
 * navigating Back or skipping never leaves partial or duplicate records.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, GraduationCap, Sparkles } from 'lucide-react'
import { Alert, Button, Card, Skeleton, Spinner } from '@/components/ui'
import {
  useApplyPreset,
  useCreateShortcodePages,
  useSettings,
  useShortcodePages,
  useUpdateSettings,
} from '@/api/settings'
import { useCreateSession, useSessions } from '@/api/academics'
import { clearDemoData, importDemoData, useDemoDataStatus } from '@/api/demo-data'
import { queryKeys } from '@/api/query-keys'
import { calculateTermSplits } from '@/modules/academics/academic-utils'
import { CURRENCIES } from '@/lib/currencies'
import { api } from '@/lib/api-client'
import { usePermissions } from '@/lib/permissions'
import { useFormatter } from '@/lib/formatter'
import { PERMISSIONS, ROUTES } from '@/lib/constants'
import { useToast } from '@/lib/toast'
import { __, sprintf } from '@/lib/i18n'
import {
  StepSchoolProfile,
  StepSchoolYear,
  StepStructure,
  StepWebsitePages,
  WizardProgressRail,
} from './WizardSteps'
import {
  DRAFT_STORAGE_KEY,
  PRESET_BLUEPRINTS,
  buildInitialDraft,
  buildSessionDraftPatch,
  clearStoredDraft,
  executeWizardCommit,
  getSelectedShortcodeKeys,
  normalizePresetCode,
  readStoredDraft,
  resolveGroupsForScope,
  resolveUnitsForScope,
  validateWizardStep1,
  validateWizardStep3,
  writeSetupWelcome,
  type ClassScope,
  type PresetSelection,
  type WizardCommitState,
  type WizardDraft,
  type WizardStep,
} from './wizard-utils'

export default function SetupWizardPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const { formatDate } = useFormatter()
  const config = typeof window !== 'undefined' ? window.CodeCloveConfig : undefined
  const isAdmin = Boolean(config?.currentUser?.isAdmin)
  const canOnboard = isAdmin || (can(PERMISSIONS.SETTINGS_MANAGE) && can(PERMISSIONS.SESSIONS_ADD))

  const { data: settings, isLoading: settingsLoading } = useSettings()
  const { data: sessionsPage, isLoading: sessionsLoading } = useSessions({ per_page: 20 })
  const { data: pagesOverview } = useShortcodePages()
  const { data: demoStatus } = useDemoDataStatus({ enabled: canOnboard })

  const updateSettings = useUpdateSettings()
  const applyPreset = useApplyPreset()
  const createSession = useCreateSession()
  const createShortcodePages = useCreateShortcodePages()

  const detectedPreset = normalizePresetCode(settings?.education_system?.preset ?? config?.preset)
  const canPublishPages = pagesOverview ? pagesOverview.can_publish : isAdmin

  const [initialized, setInitialized] = useState(false)
  const [draft, setDraft] = useState<WizardDraft>(() => {
    const base = buildInitialDraft(
      detectedPreset,
      config?.school?.name || '',
      config?.currentUser?.email || '',
      config?.school?.logo || '',
      (config?.localization?.currency as string) || ''
    )
    const stored = readStoredDraft()
    return stored ? { ...base, ...stored } : base
  })

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isUploadingLogo, setIsUploadingLogo] = useState(false)
  const [isImportingDemo, setIsImportingDemo] = useState(false)
  const [isClearingDemo, setIsClearingDemo] = useState(false)
  const [isSkipping, setIsSkipping] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Track idempotent completion progress so retries never create duplicate sessions/pages.
  const commitStateRef = useRef<WizardCommitState>({
    presetApplied: false,
    settingsSaved: false,
    createdSessionId: null,
    pagesCreated: false,
  })

  const headingRef = useRef<HTMLHeadingElement | null>(null)
  const schoolNameRef = useRef<HTMLInputElement | null>(null)
  const schoolEmailRef = useRef<HTMLInputElement | null>(null)
  const logoInputRef = useRef<HTMLInputElement | null>(null)
  const sessionNameRef = useRef<HTMLInputElement | null>(null)
  const previousStepRef = useRef<WizardStep | null>(null)

  const existingSessions = sessionsPage?.data ?? []
  const hasExistingSessions = existingSessions.length > 0
  const latestExistingSession = existingSessions[0] ?? null

  // Hydrate initial draft once settings & sessions finish loading, merging any buffered sessionStorage choices.
  useEffect(() => {
    if (initialized || settingsLoading || sessionsLoading) return

    const preset = settings?.education_system?.preset
      ? normalizePresetCode(settings.education_system.preset)
      : settings?.education_system?.preset === null
      ? 'CUSTOM'
      : detectedPreset

    const base = buildInitialDraft(
      preset,
      settings?.school?.name || config?.school?.name || '',
      settings?.school?.email || config?.currentUser?.email || '',
      settings?.school?.logo || config?.school?.logo || '',
      settings?.localization?.currency || '',
      latestExistingSession
    )

    const stored = readStoredDraft()
    const merged: WizardDraft = stored ? { ...base, ...stored } : base
    if (hasExistingSessions && !stored?.sessionMode) {
      merged.sessionMode = 'existing'
    }

    setDraft(merged)
    setInitialized(true)
  }, [
    initialized,
    settingsLoading,
    sessionsLoading,
    settings,
    config,
    detectedPreset,
    hasExistingSessions,
    latestExistingSession,
  ])

  // Persist draft across browser refreshes until completion/skip.
  useEffect(() => {
    if (!initialized) return
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft))
    } catch {
      // ignore storage errors
    }
  }, [draft, initialized])

  // Move focus to the step heading only when transitioning between steps (skip initial load).
  useEffect(() => {
    if (!initialized) return
    if (previousStepRef.current !== null && previousStepRef.current !== draft.step) {
      headingRef.current?.focus({ preventScroll: true })
    }
    previousStepRef.current = draft.step
  }, [draft.step, initialized])

  const currencyOptions = useMemo(
    () => CURRENCIES.map((c) => ({ value: c.value, label: c.label })),
    []
  )

  const activeUnits = useMemo(
    () => resolveUnitsForScope(draft.presetCode, draft.classScope, draft.customUnits),
    [draft.presetCode, draft.classScope, draft.customUnits]
  )

  const activeGroups = useMemo(
    () => resolveGroupsForScope(draft.presetCode, draft.classScope, draft.customGroups),
    [draft.presetCode, draft.classScope, draft.customGroups]
  )

  const effectiveTermsCount =
    draft.presetCode === 'CUSTOM'
      ? draft.customTermsCount
      : PRESET_BLUEPRINTS[draft.presetCode].termsCount

  const effectiveTermLabel =
    draft.presetCode === 'CUSTOM'
      ? __( 'Term', 'codeclove-school-management' )
      : PRESET_BLUEPRINTS[draft.presetCode].termLabel

  const effectiveUnitLabelSingular =
    draft.presetCode === 'CUSTOM'
      ? __( 'Class', 'codeclove-school-management' )
      : PRESET_BLUEPRINTS[draft.presetCode].unitLabelSingular

  const effectiveUnitLabelPlural =
    draft.presetCode === 'CUSTOM'
      ? __( 'Classes', 'codeclove-school-management' )
      : PRESET_BLUEPRINTS[draft.presetCode].unitLabelPlural

  const effectiveGroupLabelPlural =
    draft.presetCode === 'CUSTOM'
      ? __( 'Sections', 'codeclove-school-management' )
      : PRESET_BLUEPRINTS[draft.presetCode].groupLabelPlural

  const effectiveDateFormat =
    !draft.preserveSiteLocale && draft.presetCode !== 'CUSTOM'
      ? PRESET_BLUEPRINTS[draft.presetCode].dateFormat
      : undefined

  const previewTerms = useMemo(() => {
    if (
      !draft.sessionStartDate ||
      !draft.sessionEndDate ||
      draft.sessionStartDate >= draft.sessionEndDate ||
      effectiveTermsCount <= 0
    ) {
      return []
    }
    return calculateTermSplits(
      draft.sessionStartDate,
      draft.sessionEndDate,
      effectiveTermsCount,
      effectiveTermLabel
    )
  }, [draft.sessionStartDate, draft.sessionEndDate, effectiveTermsCount, effectiveTermLabel])

  if (!canOnboard) {
    return <Navigate to={ROUTES.DASHBOARD} replace />
  }

  const updateDraft = (patch: Partial<WizardDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }))
    setSubmitError(null)
  }

  const clearError = (field: string) => {
    setErrors((prev) => ({ ...prev, [field]: '' }))
  }

  const handleSelectPreset = (nextCode: PresetSelection) => {
    if (nextCode === 'CUSTOM') {
      const sessionPatch = draft.sessionCustomized
        ? {}
        : buildSessionDraftPatch(draft.customStartMonth, draft.customEndMonth, latestExistingSession)
      updateDraft({
        presetCode: 'CUSTOM',
        classScope: 'custom',
        customUnits: [],
        customGroups: [],
        ...sessionPatch,
      })
      return
    }

    const bp = PRESET_BLUEPRINTS[nextCode]
    const sessionPatch = draft.sessionCustomized
      ? {}
      : buildSessionDraftPatch(bp.startMonth, bp.endMonth, latestExistingSession)

    updateDraft({
      presetCode: nextCode,
      currency: bp.currency,
      classScope: draft.classScope === 'custom' ? 'all' : draft.classScope,
      customUnits: [...bp.allUnits],
      customGroups: [...bp.defaultGroups],
      ...sessionPatch,
    })
  }

  const handleSelectClassScope = (scope: ClassScope) => {
    if (draft.presetCode !== 'CUSTOM' && scope === 'custom') {
      const bp = PRESET_BLUEPRINTS[draft.presetCode]
      updateDraft({
        classScope: 'custom',
        customUnits: draft.customUnits.length > 0 ? draft.customUnits : [...bp.allUnits],
        customGroups: draft.customGroups.length > 0 ? draft.customGroups : [...bp.defaultGroups],
      })
      return
    }
    updateDraft({ classScope: scope })
  }

  const handleCustomScheduleChange = (patch: {
    customStartMonth?: number
    customEndMonth?: number
    customTermsCount?: number
  }) => {
    const startMonth = patch.customStartMonth ?? draft.customStartMonth
    const endMonth = patch.customEndMonth ?? draft.customEndMonth
    const sessionPatch =
      !draft.sessionCustomized && (patch.customStartMonth !== undefined || patch.customEndMonth !== undefined)
        ? buildSessionDraftPatch(startMonth, endMonth, latestExistingSession)
        : {}

    updateDraft({ ...patch, ...sessionPatch })
  }

  const uploadLogoFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error(__( 'Choose a PNG, JPG, SVG, or WebP image file.', 'codeclove-school-management' ))
      return
    }

    setIsUploadingLogo(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await api.post<{ id: number; url: string }>('media/upload', formData)
      if (res.success && res.data.url) {
        updateDraft({ schoolLogo: res.data.url })
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : __( 'Failed to upload logo.', 'codeclove-school-management' ))
    } finally {
      setIsUploadingLogo(false)
      if (logoInputRef.current) logoInputRef.current.value = ''
    }
  }

  const handleImportDemo = async () => {
    setIsImportingDemo(true)
    try {
      const targetCountry = draft.presetCode === 'CUSTOM' ? detectedPreset : draft.presetCode
      const res = await importDemoData(targetCountry === 'CUSTOM' ? 'IN' : targetCountry)
      if (res.success) {
        clearStoredDraft()
        if (window.CodeCloveConfig?.onboarding) {
          window.CodeCloveConfig.onboarding.needsSetup = false
        }
        await queryClient.invalidateQueries({ queryKey: ['codeclove'] })
        toast.success(res.message || __( 'Sample school records loaded!', 'codeclove-school-management' ))
        navigate(ROUTES.DASHBOARD, { replace: true })
      } else {
        toast.error(res.message || __( 'Failed to import sample data.', 'codeclove-school-management' ))
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : __( 'Failed to import sample data.', 'codeclove-school-management' ))
    } finally {
      setIsImportingDemo(false)
    }
  }

  const handleClearDemoFirst = async () => {
    setIsClearingDemo(true)
    try {
      const res = await clearDemoData()
      if (res.success) {
        await queryClient.invalidateQueries({ queryKey: ['codeclove'] })
        toast.success(__( 'Sample data cleared. You can now configure your real school.', 'codeclove-school-management' ))
      } else {
        toast.error(res.message || __( 'Failed to clear sample data.', 'codeclove-school-management' ))
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : __( 'Failed to clear sample data.', 'codeclove-school-management' ))
    } finally {
      setIsClearingDemo(false)
    }
  }

  const handleSkip = async () => {
    setIsSkipping(true)
    try {
      await updateSettings.mutateAsync({
        onboarding: {
          status: 'skipped',
          completed_at: null,
        },
      })
      if (window.CodeCloveConfig) {
        window.CodeCloveConfig.onboarding = {
          status: 'skipped',
          needsSetup: false,
        }
      }
      clearStoredDraft()
      await queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
      toast.info(__( 'Setup skipped. You can resume anytime from the Dashboard or Settings.', 'codeclove-school-management' ))
      navigate(ROUTES.DASHBOARD, { replace: true })
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : __( 'Could not skip setup right now.', 'codeclove-school-management' ))
    } finally {
      setIsSkipping(false)
    }
  }

  const handleExitReconfigure = () => {
    clearStoredDraft()
    navigate(ROUTES.DASHBOARD, { replace: true })
  }

  const validateStep1 = (): boolean => {
    const nextErrors = validateWizardStep1(draft)
    setErrors(nextErrors)
    if (nextErrors.schoolName) {
      schoolNameRef.current?.focus()
      return false
    }
    if (nextErrors.schoolEmail) {
      schoolEmailRef.current?.focus()
      return false
    }
    return true
  }

  const validateStep3 = (): boolean => {
    const nextErrors = validateWizardStep3(draft, hasExistingSessions)
    setErrors(nextErrors)
    if (nextErrors.sessionName) {
      sessionNameRef.current?.focus()
      return false
    }
    return Object.keys(nextErrors).length === 0
  }

  const handleStepSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (draft.step === 1) {
      if (validateStep1()) updateDraft({ step: 2 })
      return
    }
    if (draft.step === 2) {
      setErrors({})
      updateDraft({ step: 3 })
      return
    }
    if (draft.step === 3) {
      if (validateStep3()) updateDraft({ step: 4 })
      return
    }
    void handleFinish()
  }

  const handleFinish = async () => {
    setIsSubmitting(true)
    setSubmitError(null)

    try {
      const saved = await executeWizardCommit({
        draft,
        existingSchool: settings?.school,
        activeUnits,
        activeGroups,
        effectiveTermsCount,
        canPublishPages,
        commit: commitStateRef.current,
        deps: {
          applyPreset: (args) => applyPreset.mutateAsync(args),
          updateSettings: (payload) => updateSettings.mutateAsync(payload),
          createSession: (payload) => createSession.mutateAsync(payload),
          createShortcodePages: (params) => createShortcodePages.mutateAsync(params),
        },
      })

      if (typeof window !== 'undefined' && window.CodeCloveConfig) {
        window.CodeCloveConfig.onboarding = {
          status: 'completed',
          needsSetup: false,
        }
        if (saved?.education_system) {
          window.CodeCloveConfig.preset = saved.education_system.preset ?? undefined
          window.CodeCloveConfig.presetName = saved.education_system.preset_name ?? undefined
          window.CodeCloveConfig.localization = saved.localization as unknown as Record<string, unknown>
        }
      }

      clearStoredDraft()
      writeSetupWelcome({
        schoolName: draft.schoolName.trim(),
        sessionLabel:
          draft.sessionMode === 'create'
            ? draft.sessionName.trim()
            : latestExistingSession?.name || '',
        unitsCount: activeUnits.length,
        pagesCount: canPublishPages ? getSelectedShortcodeKeys(draft).length : 0,
      })
      await queryClient.invalidateQueries({ queryKey: ['codeclove'] })

      toast.success(__( 'Your school is ready! Welcome to CodeClove.', 'codeclove-school-management' ))

      // If regional WP locale/timezone changed via preset apply, reload so PHP re-hydrates CodeCloveConfig & i18n cleanly.
      if (!draft.preserveSiteLocale && draft.presetCode !== 'CUSTOM' && window.CodeCloveConfig?.adminUrl) {
        window.location.assign(`${window.CodeCloveConfig.adminUrl}#${ROUTES.DASHBOARD}`)
        return
      }

      navigate(ROUTES.DASHBOARD, { replace: true })
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : __( 'Something went wrong while completing setup. Please try again.', 'codeclove-school-management' )
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const stepsMeta = [
    {
      num: 1 as const,
      label: __( 'School', 'codeclove-school-management' ),
      subtitle: __( 'Name, contact email, and crest', 'codeclove-school-management' ),
    },
    {
      num: 2 as const,
      label: __( 'Structure', 'codeclove-school-management' ),
      subtitle: __( 'Classes, schedule, and currency', 'codeclove-school-management' ),
    },
    {
      num: 3 as const,
      label: __( 'School Year', 'codeclove-school-management' ),
      subtitle: __( 'Active dates and terms', 'codeclove-school-management' ),
    },
    {
      num: 4 as const,
      label: __( 'Website Pages', 'codeclove-school-management' ),
      subtitle: __( 'Portal and admission forms', 'codeclove-school-management' ),
    },
  ]

  const isBusy = isSubmitting || isSkipping || isImportingDemo || isClearingDemo
  const isInitialLoading = settingsLoading || sessionsLoading
  const isReconfiguring = hasExistingSessions || settings?.onboarding?.status === 'completed'
  const isPro = Boolean(config?.isPro)
  const productTitle = isPro
    ? __( 'CodeClove School Management Pro', 'codeclove-school-management' )
    : __( 'CodeClove School Management', 'codeclove-school-management' )

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-bg-base text-text flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-border bg-bg-elevated shrink-0">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-brand-dim border border-brand-border text-brand flex items-center justify-center shrink-0">
              <GraduationCap size={17} />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold text-text truncate">
                {productTitle}
              </span>
              <span className="hidden sm:inline text-xs text-text-muted shrink-0">
                · {__( 'Setup', 'codeclove-school-management' )}
              </span>
            </div>
          </div>

          {isReconfiguring ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBusy}
              onClick={handleExitReconfigure}
              className="text-xs text-text-muted hover:text-text"
            >
              {__( 'Exit to Dashboard', 'codeclove-school-management' )}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBusy}
              onClick={handleSkip}
              className="text-xs text-text-muted hover:text-text"
            >
              {isSkipping ? <Spinner size="xs" /> : null}
              {__( 'Skip setup for now', 'codeclove-school-management' )}
            </Button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-10 space-y-4">
        {/* Demo Data Conflict Guard */}
        {demoStatus?.imported && (
          <Alert
            variant="warning"
            title={__( 'Sample school data is currently active', 'codeclove-school-management' )}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-1">
              <p className="text-xs text-text-muted">
                {__( 'Clear sample data before setting up your real school so demo records and settings are cleanly removed.', 'codeclove-school-management' )}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={isBusy}
                  onClick={handleClearDemoFirst}
                  className="gap-1.5 text-xs"
                >
                  {isClearingDemo ? <Spinner size="xs" /> : null}
                  {__( 'Clear Sample Data', 'codeclove-school-management' )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isBusy}
                  onClick={handleExitReconfigure}
                  className="text-xs"
                >
                  {__( 'Go to Dashboard', 'codeclove-school-management' )}
                </Button>
              </div>
            </div>
          </Alert>
        )}

        {/* Step 0 Sample Escape Hatch (Shown on Step 1 when no sessions & no demo active) */}
        {!isInitialLoading && draft.step === 1 && !hasExistingSessions && !demoStatus?.imported && (
          <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-text">
                <Sparkles size={14} className="text-brand shrink-0" />
                <span>{__( 'Want to test-drive CodeClove first?', 'codeclove-school-management' )}</span>
              </div>
              <p className="text-xs text-text-muted">
                {__( 'Load a sample school with 10 students, classes, attendance, and invoices—removable in 1 click.', 'codeclove-school-management' )}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isBusy}
              onClick={handleImportDemo}
              className="gap-1.5 text-xs shrink-0 self-start sm:self-auto"
            >
              {isImportingDemo ? <Spinner size="xs" /> : <Sparkles size={13} />}
              {isImportingDemo
                ? __( 'Loading sample...', 'codeclove-school-management' )
                : __( 'Explore with Sample Data', 'codeclove-school-management' )}
            </Button>
          </Card>
        )}

        {/* Unified Left-Rail Wizard Frame */}
        {isInitialLoading ? (
          <Card className="p-6 sm:p-8 space-y-4">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-80" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </Card>
        ) : (
          <Card className="shadow-card-md">
            <div className="flex flex-col md:flex-row md:min-h-[580px]">
              <WizardProgressRail
                stepsMeta={stepsMeta}
                currentStep={draft.step}
                isBusy={isBusy}
                onSelectStep={(step) => updateDraft({ step })}
              />

              {/* Right Focused Form Pane */}
              <div className="flex-1 min-w-0 flex flex-col">
                <div className="h-0.5 w-full bg-border-subtle shrink-0" aria-hidden="true">
                  <div
                    className="h-full bg-brand transition-[width] duration-200 ease-out"
                    style={{ width: `${(draft.step / 4) * 100}%` }}
                  />
                </div>

                <form
                  onSubmit={handleStepSubmit}
                  noValidate
                  className="flex flex-col flex-1 justify-between gap-6 p-6 sm:p-8"
                >
                  <div className="space-y-5">
                    {submitError && (
                      <Alert variant="danger" title={__( 'Could not complete setup', 'codeclove-school-management' )}>
                        <p className="text-xs mt-0.5">{submitError}</p>
                      </Alert>
                    )}

                    {draft.step === 1 && (
                      <StepSchoolProfile
                        draft={draft}
                        errors={errors}
                        isUploadingLogo={isUploadingLogo}
                        headingRef={headingRef}
                        schoolNameRef={schoolNameRef}
                        schoolEmailRef={schoolEmailRef}
                        logoInputRef={logoInputRef}
                        onUpdateDraft={updateDraft}
                        onClearError={clearError}
                        onUploadLogo={uploadLogoFile}
                      />
                    )}

                    {draft.step === 2 && (
                      <StepStructure
                        draft={draft}
                        detectedPreset={detectedPreset}
                        currencyOptions={currencyOptions}
                        activeUnits={activeUnits}
                        activeGroups={activeGroups}
                        effectiveTermsCount={effectiveTermsCount}
                        effectiveTermLabel={effectiveTermLabel}
                        effectiveUnitLabelSingular={effectiveUnitLabelSingular}
                        effectiveUnitLabelPlural={effectiveUnitLabelPlural}
                        effectiveGroupLabelPlural={effectiveGroupLabelPlural}
                        hasExistingSessions={hasExistingSessions}
                        headingRef={headingRef}
                        onSelectPreset={handleSelectPreset}
                        onSelectClassScope={handleSelectClassScope}
                        onCustomScheduleChange={handleCustomScheduleChange}
                        onUpdateDraft={updateDraft}
                      />
                    )}

                    {draft.step === 3 && (
                      <StepSchoolYear
                        draft={draft}
                        errors={errors}
                        existingSessions={existingSessions}
                        previewTerms={previewTerms}
                        activeUnits={activeUnits}
                        activeGroups={activeGroups}
                        effectiveUnitLabelPlural={effectiveUnitLabelPlural}
                        effectiveGroupLabelPlural={effectiveGroupLabelPlural}
                        effectiveDateFormat={effectiveDateFormat}
                        formatDate={formatDate}
                        headingRef={headingRef}
                        sessionNameRef={sessionNameRef}
                        onUpdateDraft={updateDraft}
                        onClearError={clearError}
                      />
                    )}

                    {draft.step === 4 && (
                      <StepWebsitePages
                        draft={draft}
                        canPublishPages={canPublishPages}
                        pageItems={pagesOverview?.items ?? []}
                        headingRef={headingRef}
                        onUpdateDraft={updateDraft}
                      />
                    )}
                  </div>

                  {/* Footer Navigation */}
                  <div className="flex items-center justify-between gap-3 pt-5 border-t border-border">
                    <div className="flex items-center gap-3 min-w-0">
                      {draft.step > 1 && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => updateDraft({ step: (draft.step - 1) as WizardStep })}
                          className="gap-1.5 ps-2.5 pe-3.5 shrink-0"
                        >
                          <ArrowLeft size={14} className="rtl:rotate-180" />
                          {__( 'Back', 'codeclove-school-management' )}
                        </Button>
                      )}
                      <span className="text-xs text-text-muted whitespace-nowrap">
                        {sprintf( __( 'Step %d of 4', 'codeclove-school-management' ), draft.step )}
                      </span>
                    </div>

                    <Button type="submit" disabled={isBusy} className="gap-1.5 ps-3.5 pe-3 shrink-0">
                      {isSubmitting ? <Spinner size="xs" /> : null}
                      {draft.step < 4 ? (
                        <>
                          <span>{__( 'Continue', 'codeclove-school-management' )}</span>
                          <ArrowRight size={14} className="rtl:rotate-180" />
                        </>
                      ) : isSubmitting ? (
                        <span>{__( 'Setting up school…', 'codeclove-school-management' )}</span>
                      ) : (
                        <>
                          <Check size={14} />
                          <span>{__( 'Finish Setup', 'codeclove-school-management' )}</span>
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          </Card>
        )}
      </main>
    </div>
  )
}
