/**
 * Dashboard: CodeClove Admin landing view.
 *
 * Layout:
 *   1. Page header: greeting, date, current term.
 *   2. Setup banner: onboarding checklist (dismissible).
 *   3. Operational strip: today's attendance + items needing attention.
 *   4. Core metrics: 4 standard cards (students, admissions, staff, fees).
 *   5. Analytics: fee collection and admissions trends.
 *   6. Recent activity: chronological event stream with relative timestamps.
 *
 * Designed for low cognitive load:
 *   - Unified action queue (no scattered alert badges).
 *   - Linear progress bars over radial dials.
 *   - Plain numbers with factual subtext (no ambiguous percentage badges).
 *   - Symmetrical 4-card grid across standard viewports.
 */
import {
  Users,
  ClipboardList,
  Briefcase,
  Wallet,
  Plus,
  ArrowRight,
  Sparkles,
  Upload,
  CalendarCheck,
  AlertCircle,
  Bell,
  Shield,
  BookOpen,
  X,
  Zap,
  FileText,
  Receipt,
  Sliders,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from 'recharts'
import {
  StatCard,
  Card,
  CardHeader,
  CardContent,
  EmptyState,
  Button,
  Alert,
  Skeleton,
  Spinner,
} from '@/components/ui'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/lib/toast'
import { queryKeys } from '@/api/query-keys'
import { importDemoData, dismissDemoDataPrompt, useDemoDataStatus } from '@/api/demo-data'
import { __, sprintf } from '@/lib/i18n'
import { ROUTES, PERMISSIONS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { useSession } from '@/lib/session-context'
import { usePermissions } from '@/lib/permissions'
import { useFormatter } from '@/lib/formatter'
import { useLabels } from '@/lib/labels'
import { useSettings, type TerminologyLabels } from '@/api/settings'
import { useDashboardStats } from '@/api/dashboard'
import type { DashboardStats, TrendPoint, DashboardRange } from '@/api/dashboard'
import { useEffect, useState } from 'react'
import { ReviewPromptBanner } from './components/ReviewPromptBanner'
import { DemoDataActiveBanner } from './components/DemoDataActiveBanner'
import { clearSetupWelcome, readSetupWelcome, type SetupWelcomeSummary } from '@/modules/onboarding/wizard-utils'
// ─── Main Component ───────────────────────────────────────────────────────────

export default function DashboardPage() {
  const navigate     = useNavigate()
  const user         = window.CodeCloveConfig?.currentUser
  const { session }  = useSession()
  const { getLabel } = useLabels()
  const { can } = usePermissions()
  const isAdmin = Boolean(user?.isAdmin)
  const canManageSettings = isAdmin || can(PERMISSIONS.SETTINGS_MANAGE)
  const canOnboard = isAdmin || (can(PERMISSIONS.SETTINGS_MANAGE) && can(PERMISSIONS.SESSIONS_ADD))
  const canAddStudents = isAdmin || can(PERMISSIONS.STUDENTS_ADD)
  const canPromoteStudents = Boolean(window.CodeCloveConfig?.isPro) && (isAdmin || can(PERMISSIONS.STUDENTS_PROMOTE))
  const canManageFeeTypes = isAdmin || can(PERMISSIONS.FEE_TYPES_VIEW)
  const canManageRoles = isAdmin || can(PERMISSIONS.ROLES_MANAGE)
  // ponytail: default to 'term' (school-native, not SaaS-generic '30days')
  const [range, setRange] = useState<DashboardRange>('term')
  const [isImporting, setIsImporting] = useState(false)
  const [demoPromptDismissedLocally, setDemoPromptDismissedLocally] = useState(false)
  const [welcomeSummary, setWelcomeSummary] = useState<SetupWelcomeSummary | null>(() => readSetupWelcome())
  const { data: demoStatus } = useDemoDataStatus({ enabled: canManageSettings })
  const { data: settings } = useSettings()
  const queryClient = useQueryClient()
  const toast       = useToast()

  const { data: stats, isLoading, isError, refetch } = useDashboardStats(session?.id, range)

  const handleImportDemo = async () => {
    setIsImporting(true)
    try {
      const res = await importDemoData()
      if (res.success) {
        if (window.CodeCloveConfig?.onboarding) {
          window.CodeCloveConfig.onboarding.needsSetup = false
        }
        toast.success(res.message || __( 'Demo data imported successfully! Welcome to CodeClove.', 'codeclove-school-management' ))
        await queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
        await queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all })
        await queryClient.invalidateQueries({ queryKey: queryKeys.students.all })
        await queryClient.invalidateQueries({ queryKey: queryKeys.units.all })
        await queryClient.invalidateQueries({ queryKey: queryKeys.finance.all })
        await queryClient.invalidateQueries({ queryKey: queryKeys.demoData.all })
        await refetch()
      } else {
        toast.error(res.message || __( 'Failed to import demo data.', 'codeclove-school-management' ))
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : __( 'Failed to import demo data.', 'codeclove-school-management' )
      toast.error(message)
    } finally {
      setIsImporting(false)
    }
  }

  const handleDismissDemoPrompt = async () => {
    setDemoPromptDismissedLocally(true)
    try {
      await dismissDemoDataPrompt()
      await queryClient.invalidateQueries({ queryKey: queryKeys.demoData.all })
      toast.info(__( 'Sample data quick start dismissed. You can always import demo data later from Settings > System.', 'codeclove-school-management' ))
    } catch {
      // already suppressed locally
    }
  }

  const isDemoImported = Boolean(demoStatus?.imported)
  const onboardingStatus = settings?.onboarding?.status ?? window.CodeCloveConfig?.onboarding?.status ?? 'pending'
  const isReadyEmpty = !isLoading && !isError && stats?.total_students === 0
  const hasZeroStudentsOrSessions =
    !isLoading &&
    !isError &&
    ( (stats?.total_students !== undefined && stats.total_students === 0) || stats?.setup_checklist?.session === false )
  const showSkippedLaunchpad =
    !isLoading &&
    !isError &&
    !isDemoImported &&
    canOnboard &&
    onboardingStatus === 'skipped' &&
    stats?.setup_checklist?.session === false
  const showDemoHeroPrompt =
    !showSkippedLaunchpad &&
    onboardingStatus !== 'completed' &&
    canManageSettings &&
    hasZeroStudentsOrSessions &&
    !isDemoImported &&
    !demoStatus?.prompt_dismissed &&
    !demoPromptDismissedLocally
  const showCompletedEmptyState =
    onboardingStatus === 'completed' &&
    isReadyEmpty &&
    !isDemoImported
  const hasPriorStudents = Boolean(stats?.has_any_students)
  const canOfferRollover = hasPriorStudents && canPromoteStudents
  const portalUrl = window.CodeCloveConfig?.portalUrl
  const needsWizardRedirect =
    canOnboard &&
    !isDemoImported &&
    !stats?.setup_checklist?.session &&
    (Boolean(window.CodeCloveConfig?.onboarding?.needsSetup) ||
      (!isLoading &&
        !isError &&
        settings?.onboarding?.status === 'pending' &&
        stats?.setup_checklist?.session === false))

  useEffect(() => {
    if (needsWizardRedirect) {
      navigate(ROUTES.SETUP, { replace: true })
    }
  }, [needsWizardRedirect, navigate])

  const termLabel    = getLabel('academic_term', false, 'Term')
  const sessionLabel = getLabel('academic_session', false, 'Session')
  const RANGES: { key: DashboardRange; label: string }[] = [
    { key: 'term',    label: sprintf( __( 'This %s', 'codeclove-school-management' ), termLabel ) },
    { key: 'session', label: sprintf( __( 'This %s', 'codeclove-school-management' ), sessionLabel ) },
    { key: '30days',  label: __( 'Last 30 days', 'codeclove-school-management' ) },
  ]

  const hasNonZeroChartData = Boolean(
    stats?.admissions_trend?.some((d) => (d.count ?? 0) > 0) ||
      stats?.finance_trend?.some((d) => (d.billed ?? 0) > 0 || (d.collected ?? 0) > 0)
  )
  const showAnalyticsSection = showCompletedEmptyState
    ? hasNonZeroChartData
    : Boolean(stats?.admissions_trend?.length || stats?.finance_trend?.length || isLoading)

  return (
    <div className="space-y-4 w-full">
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <DashboardGreetingHeader
        user={user}
        roleName={stats?.user_role ?? null}
        isAdmin={!!user?.isAdmin}
        termName={stats?.current_term?.name}
        isReadyEmpty={isReadyEmpty}
      />

      {/* ── Post-Setup Welcome Confirmation (one-time dismissible banner) ────── */}
      {welcomeSummary && !isDemoImported && (
        <Alert
          variant="success"
          title={__( 'Setup complete — your school is ready', 'codeclove-school-management' )}
          className="relative pe-10"
        >
          <p className="text-xs text-text-muted">
            {welcomeSummary.sessionLabel
              ? sprintf(
                  __( '%1$s is configured for %2$s with %3$d %4$s%5$s.', 'codeclove-school-management' ),
                  welcomeSummary.schoolName || __( 'Your school', 'codeclove-school-management' ),
                  welcomeSummary.sessionLabel,
                  welcomeSummary.unitsCount,
                  getLabel('academic_unit', welcomeSummary.unitsCount !== 1, 'classes').toLowerCase(),
                  welcomeSummary.pagesCount > 0
                    ? sprintf( __( ' and %d public pages', 'codeclove-school-management' ), welcomeSummary.pagesCount )
                    : ''
                )
              : sprintf(
                  __( '%s is configured and ready for enrollment.', 'codeclove-school-management' ),
                  welcomeSummary.schoolName || __( 'Your school', 'codeclove-school-management' )
                )}
          </p>
          <button
            type="button"
            onClick={() => {
              clearSetupWelcome()
              setWelcomeSummary(null)
            }}
            className="absolute top-3 end-3 text-text-muted hover:text-text rounded p-1 transition-colors cursor-pointer"
            aria-label={__( 'Dismiss setup complete banner', 'codeclove-school-management' )}
          >
            <X size={14} />
          </button>
        </Alert>
      )}

      {/* ── Outcome B: Skipped Wizard & No Session Launchpad ─────────────────── */}
      {showSkippedLaunchpad && (
        <Card className="p-5 sm:p-6 border border-border bg-bg-elevated shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h2 className="text-lg font-bold tracking-tight text-text">
                {__( 'Finish setting up your school', 'codeclove-school-management' )}
              </h2>
              <p className="text-sm text-text-muted leading-relaxed">
                {__( 'Complete the guided setup wizard to configure your structure and first school year, or explore with sample data first.', 'codeclove-school-management' )}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <Button
                type="button"
                variant="default"
                onClick={() => navigate(ROUTES.SETUP)}
                className="gap-2 font-semibold shadow-sm"
              >
                <ArrowRight size={15} className="rtl:rotate-180" />
                {__( 'Resume Setup Wizard', 'codeclove-school-management' )}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleImportDemo}
                disabled={isImporting}
                className="gap-2 font-medium"
              >
                {isImporting ? <Spinner size="sm" /> : <Sparkles size={15} />}
                {isImporting ? __( 'Importing…', 'codeclove-school-management' ) : __( 'Explore with Sample Data', 'codeclove-school-management' )}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* ── Empty State Demo Prompt (only when onboarding is not completed & launchpad not shown) */}
      {showDemoHeroPrompt && (
        <Card className="p-5 sm:p-6 border border-brand/25 bg-bg-elevated relative overflow-hidden shadow-sm">
          {/* Ambient subtle glow accents */}
          <div className="absolute -top-16 -left-16 w-56 h-56 bg-brand/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -right-16 w-56 h-56 bg-brand/5 rounded-full blur-3xl pointer-events-none" />

          {/* Dismiss button */}
          <button
            type="button"
            onClick={handleDismissDemoPrompt}
            className="absolute top-3.5 right-3.5 text-text-muted hover:text-text hover:bg-bg-surface/80 rounded-lg p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring border border-transparent hover:border-border z-10"
            aria-label={__( 'Dismiss sample data quick start', 'codeclove-school-management' )}
          >
            <X size={15} />
          </button>

          <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 pe-8">
            <div className="space-y-2.5 max-w-3xl">
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-brand-dim text-brand border border-brand/20">
                  <Sparkles size={12} className="text-brand" />
                  <span>{__( 'Quick Start', 'codeclove-school-management' )}</span>
                </div>
              </div>

              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-text">
                  {__( 'Explore CodeClove with Sample Data', 'codeclove-school-management' )}
                </h2>
                <p className="text-sm text-text-muted leading-relaxed mt-0.5">
                  {__( 'Import realistic sample records to explore classes, student profiles, invoices, and attendance before setting up real data.', 'codeclove-school-management' )}
                </p>
              </div>

              {/* Feature value chips to inform the user and fill widescreen void */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-text-muted">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-bg-surface border border-border font-medium">
                  <Users size={12} className="text-brand" />
                  <span>{__( '10 Sample Students', 'codeclove-school-management' )}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-bg-surface border border-border font-medium">
                  <BookOpen size={12} className="text-brand" />
                  <span>{__( '3 Classes & Subjects', 'codeclove-school-management' )}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-bg-surface border border-border font-medium">
                  <Receipt size={12} className="text-brand" />
                  <span>{__( 'Sample Invoices', 'codeclove-school-management' )}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-bg-surface border border-border font-medium">
                  <CalendarCheck size={12} className="text-brand" />
                  <span>{__( 'Attendance Records', 'codeclove-school-management' )}</span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap pt-2 lg:pt-0">
              <Button
                variant="default"
                size="default"
                onClick={handleImportDemo}
                disabled={isImporting}
                className="gap-2 font-semibold shadow-sm"
              >
                {isImporting ? <Spinner size="sm" /> : <Sparkles size={15} />}
                {isImporting ? __( 'Importing...', 'codeclove-school-management' ) : __( 'Import Demo Data', 'codeclove-school-management' )}
              </Button>
              <Button
                variant="secondary"
                size="default"
                onClick={handleDismissDemoPrompt}
                className="font-medium text-text border border-border hover:bg-bg-subtle"
              >
                {__( 'Set up manually', 'codeclove-school-management' )}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* ── Demo Data Active Banner ────────────────────────────────────────── */}
      <DemoDataActiveBanner
        onCleared={() => {
          if (window.CodeCloveConfig) {
            const currentStatus = settings?.onboarding?.status ?? 'pending'
            window.CodeCloveConfig.onboarding = {
              status: currentStatus,
              needsSetup: currentStatus === 'pending',
            }
          }
        }}
      />

      {/* ── Review Prompt Banner (milestone-triggered) ────────────────────────── */}
      <ReviewPromptBanner />

      {/* ── Setup Banner (onboarding only, dismissible; hidden once onboarding completed, during demo & launchpad) */}
      {!isDemoImported && !showSkippedLaunchpad && onboardingStatus !== 'completed' && stats?.setup_checklist && (
        <SetupBanner
          checklist={stats.setup_checklist as unknown as Record<string, boolean>}
          sessionLabel={sessionLabel}
          getLabel={getLabel}
          onImportDemo={canManageSettings && !showDemoHeroPrompt ? handleImportDemo : undefined}
          isImporting={isImporting}
        />
      )}

      {showCompletedEmptyState ? (
        <EmptyState
          variant="dashed"
          icon={Users}
          title={__( 'Your school workspace is ready', 'codeclove-school-management' )}
          description={
            canOfferRollover
              ? __( 'Roll over existing students into this session, or enroll new students manually or via CSV.', 'codeclove-school-management' )
              : hasPriorStudents
              ? __( 'Enroll students into this session manually or import a roster from a CSV file.', 'codeclove-school-management' )
              : __( 'Enroll your first student manually or import an existing roster from a CSV file.', 'codeclove-school-management' )
          }
          action={
            canAddStudents || canOfferRollover ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {canOfferRollover && (
                    <Button
                      type="button"
                      onClick={() => navigate(ROUTES.PROMOTION_ROLLOVER)}
                      className="gap-1.5"
                    >
                      <ArrowRight size={15} className="rtl:rotate-180" />
                      {__( 'Roll Over Existing Students', 'codeclove-school-management' )}
                    </Button>
                  )}
                  {canAddStudents && (
                    <>
                      <Button
                        type="button"
                        variant={canOfferRollover ? 'secondary' : 'default'}
                        onClick={() => navigate(ROUTES.STUDENT_NEW)}
                        className="gap-1.5"
                      >
                        <Plus size={15} />
                        {hasPriorStudents
                          ? __( 'Enroll Student', 'codeclove-school-management' )
                          : __( 'Enroll First Student', 'codeclove-school-management' )}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => navigate('/students/import')}
                        className="gap-1.5"
                      >
                        <Upload size={15} />
                        {__( 'Import Students from CSV', 'codeclove-school-management' )}
                      </Button>
                    </>
                  )}
                </div>
                {(portalUrl || canManageFeeTypes || canManageRoles) && (
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-text-muted pt-1">
                    {portalUrl && (
                      <a
                        href={portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-brand transition-colors"
                      >
                        {__( 'Open Student Portal ↗', 'codeclove-school-management' )}
                      </a>
                    )}
                    {canManageFeeTypes && (
                      <button
                        type="button"
                        onClick={() => navigate(ROUTES.FEE_TYPES)}
                        className="hover:text-brand transition-colors cursor-pointer"
                      >
                        {__( 'Set up Fee Types', 'codeclove-school-management' )}
                      </button>
                    )}
                    {canManageRoles && (
                      <button
                        type="button"
                        onClick={() => navigate(ROUTES.ROLES_PERMISSIONS)}
                        className="hover:text-brand transition-colors cursor-pointer"
                      >
                        {__( 'Configure Staff & Roles', 'codeclove-school-management' )}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* ── Operational Strip (Attendance & Action Queue) ───────────────────── */}
          <TodayStrip stats={stats} isLoading={isLoading} />

          {/* ── Error State ──────────────────────────────────────────────────────── */}
          {isError && (
            <Alert variant="danger" title={__( 'Failed to load dashboard statistics', 'codeclove-school-management' )}>
              <div className="flex items-center justify-between gap-4 mt-1">
                <span>{__( 'An error occurred while communicating with the database.', 'codeclove-school-management' )}</span>
                <Button type="button" size="sm" variant="secondary" onClick={() => refetch()}>
                  {__( 'Retry', 'codeclove-school-management' )}
                </Button>
              </div>
            </Alert>
          )}

          {/* ── Core KPI Metrics ────────────────────────────────────────────────── */}
          <StatsRow stats={stats} isLoading={isLoading} />
        </>
      )}

      {/* ── Analytics Section ───────────────────────────────────────────────── */}
      {showAnalyticsSection && (
        <section>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3.5">
            <h2 className="text-lg font-semibold text-text">{__( 'Analytics', 'codeclove-school-management' )}</h2>
            <div className="flex items-center gap-0.5 bg-bg-elevated border border-border rounded-lg p-0.5">
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  onClick={() => setRange(r.key)}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-150 whitespace-nowrap',
                    range === r.key
                      ? 'bg-brand text-text-inverted shadow-sm'
                      : 'text-text-muted hover:text-text hover:bg-hover-bg'
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <ChartsRow stats={stats} isLoading={isLoading} />
        </section>
      )}

      {/* ── Recent Activity ─────────────────────────────────────────────────── */}
      <RecentActivity events={stats?.recent_events} isLoading={isLoading} />

    </div>
  )
}

// ─── Page Header ─────────────────────────────────────────────────────────────

function DashboardGreetingHeader({
  user,
  roleName,
  isAdmin,
  termName,
  isReadyEmpty = false,
}: {
  user?: { name?: string; isAdmin?: boolean }
  roleName: string | null
  isAdmin: boolean
  termName?: string
  isReadyEmpty?: boolean
}) {
  const { formatDate } = useFormatter()
  const greeting = getGreeting()
  const appLocale = (window.CodeCloveConfig?.locale || 'en_US').replace('_', '-')
  const weekday = new Date().toLocaleDateString(appLocale, { weekday: 'long' })
  const dateStr = `${weekday}, ${formatDate(new Date())}`

  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-text">
            {greeting}, {(user?.name ?? __( 'Admin', 'codeclove-school-management' )).split(' ')[0]}
          </h1>
          {!isAdmin && roleName && (
            <span className="inline-flex items-center gap-1 bg-brand-dim border border-brand/20 rounded-full px-2.5 py-0.5">
              <Shield size={12} className="text-brand" />
              <span className="text-xs font-medium text-brand">{roleName}</span>
            </span>
          )}
        </div>
        <p className="text-sm text-text-muted mt-1">{dateStr}</p>
      </div>

      <div className="hidden sm:flex items-center gap-2">
        <div className="flex items-center gap-1.5 bg-bg-elevated border border-border rounded-lg px-2.5 py-1 text-xs font-medium text-text shadow-sm">
          <span
            className={cn(
              'w-2 h-2 rounded-full',
              isReadyEmpty ? 'bg-brand' : 'bg-emerald-500 animate-pulse'
            )}
          />
          <span>
            {isReadyEmpty
              ? __( 'Ready for Enrollment', 'codeclove-school-management' )
              : __( 'Live Operations', 'codeclove-school-management' )}
          </span>
        </div>
        {termName && (
          <div className="flex items-center gap-1.5 bg-bg-elevated border border-border rounded-lg px-3 py-1.5 text-sm text-text-muted shadow-sm">
            <BookOpen size={14} className="text-brand flex-shrink-0" />
            <span className="font-medium text-text">{termName}</span>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Setup Banner ─────────────────────────────────────────────────────────────

function SetupBanner({
  checklist,
  sessionLabel,
  getLabel,
  onImportDemo,
  isImporting,
}: {
  checklist: Record<string, boolean>
  sessionLabel: string
  getLabel: (key: keyof TerminologyLabels, plural?: boolean, defaultValue?: string) => string
  onImportDemo?: () => void
  isImporting?: boolean
}) {
  const navigate = useNavigate()
  // ponytail: localStorage dismiss, no API call
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem('codeclove-setup-banner') === '1'
  )

  const steps: Array<{ key: string; label: string; to: string }> = [
    { key: 'preset',    label: __( 'Choose an education system preset', 'codeclove-school-management' ),                          to: ROUTES.SETTINGS },
    { key: 'session',   label: sprintf( __( 'Create your first %s', 'codeclove-school-management' ), sessionLabel.toLowerCase() ),            to: ROUTES.SESSIONS },
    { key: 'units',     label: sprintf( __( 'Set up %s', 'codeclove-school-management' ), getLabel('academic_unit', true, 'classes').toLowerCase() ), to: ROUTES.UNITS },
    { key: 'roles',     label: __( 'Configure staff roles and permissions', 'codeclove-school-management' ),                      to: ROUTES.ROLES_PERMISSIONS },
    { key: 'admission', label: __( 'Open admissions for enrollment', 'codeclove-school-management' ),                              to: ROUTES.ADMISSIONS },
  ]

  const completed = steps.filter((s) => checklist[s.key]).length
  const total     = steps.length
  const progress  = Math.round((completed / total) * 100)
  const nextStep  = steps.find((s) => !checklist[s.key])

  if (completed === total || dismissed) return null

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3 rounded-lg bg-brand-dim border border-brand/20">
      <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0 w-full sm:w-auto">
        <Zap size={15} className="text-brand flex-shrink-0 mt-0.5 sm:mt-0" />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="text-sm font-medium text-text">
              {sprintf( __( '%1$d of %2$d setup steps complete', 'codeclove-school-management' ), completed, total )}
            </span>
            <div className="flex-1 h-1.5 bg-brand/20 rounded-full overflow-hidden min-w-[60px] max-w-[120px]">
              <div
                className="h-full bg-brand rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="text-xs font-bold text-brand">{progress}%</span>
          </div>
          {nextStep && (
            <p className="text-xs text-text-muted mt-0.5 truncate">
              {sprintf( __( 'Next: %s', 'codeclove-school-management' ), nextStep.label )}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 self-end sm:self-auto flex-shrink-0">
        {onImportDemo && (
          <Button
            variant="secondary"
            size="sm"
            className="text-xs flex-shrink-0 gap-1.5"
            onClick={onImportDemo}
            disabled={isImporting}
          >
            {isImporting ? <Spinner size="xs" /> : <Sparkles size={12} />}
            {isImporting ? __( 'Importing…', 'codeclove-school-management' ) : __( 'Import Demo Data', 'codeclove-school-management' )}
          </Button>
        )}
        {nextStep && (
          <Button
            variant="secondary"
            size="sm"
            className="text-xs flex-shrink-0"
            onClick={() => navigate(nextStep.to)}
          >
            {__( 'Continue setup', 'codeclove-school-management' )}
          </Button>
        )}
        <button
          type="button"
          onClick={() => {
            localStorage.setItem('codeclove-setup-banner', '1')
            setDismissed(true)
          }}
          className="text-text-subtle hover:text-text transition-colors flex-shrink-0"
          aria-label={__( 'Dismiss setup banner', 'codeclove-school-management' )}
        >
          <X size={14} />
        </button>
      </div>
    </div>
  )
}

// ─── Today Strip (Attendance & Action Items) ──────────────────────────────────

function TodayStrip({ stats, isLoading }: { stats?: DashboardStats; isLoading: boolean }) {
  const navigate = useNavigate()
  const s = stats?.today_summary
  const p = stats?.pending_approvals
  const staff = stats?.staff_attendance_today

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Skeleton className="h-[76px] rounded-xl" />
        <Skeleton className="h-[76px] rounded-xl" />
      </div>
    )
  }

  const studentPct = s?.attendance_pct !== null && s?.attendance_pct !== undefined
    ? `${s.attendance_pct}%`
    : '—'
  const staffPct = staff?.pct !== null && staff?.pct !== undefined
    ? `${staff.pct}%`
    : '—'

  const pendingAdmissions = p?.admissions ?? 0
  const pendingStaff = p?.staff_apps ?? 0
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* ── Today's Attendance ────────────────────────────────────────────── */}
      <div
        onClick={() => navigate(ROUTES.ATTENDANCE)}
        className="rounded-xl bg-bg-elevated border border-border p-4 sm:p-5 flex items-center gap-4 transition-all duration-150 hover:border-border-strong hover:shadow-card cursor-pointer group"
      >
        <div className="w-11 h-11 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center flex-shrink-0">
          <CalendarCheck size={19} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs sm:text-sm font-medium text-text-muted">
            {__( "Today's Attendance", 'codeclove-school-management' )}
          </p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs sm:text-sm text-text-muted mt-0.5 font-normal">
            <span>{__( 'Students:', 'codeclove-school-management' )} <span className="font-bold text-text tabular-nums">{studentPct}</span></span>
            <span className="hidden sm:inline text-border-strong">·</span>
            <span>{__( 'Staff:', 'codeclove-school-management' )} <span className="font-bold text-text tabular-nums">{staffPct}</span></span>
          </p>
        </div>
      </div>

      {/* ── Action Items Pending ─────────────────────────────────────────── */}
      <div
        onClick={() => navigate(ROUTES.ADMISSIONS)}
        className="rounded-xl bg-bg-elevated border border-border p-4 sm:p-5 flex items-center gap-4 transition-all duration-150 hover:border-border-strong hover:shadow-card cursor-pointer group"
      >
        <div className="w-11 h-11 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
          <Bell size={19} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs sm:text-sm font-medium text-text-muted">
            {__( 'Action Items Pending', 'codeclove-school-management' )}
          </p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs sm:text-sm text-text-muted mt-0.5 font-normal">
            <span>{__( 'Admissions:', 'codeclove-school-management' )} <span className="font-bold text-text tabular-nums">{sprintf( __( '%d Reviews', 'codeclove-school-management' ), pendingAdmissions )}</span></span>
            <span className="hidden sm:inline text-border-strong">·</span>
            <span>{__( 'Staff:', 'codeclove-school-management' )} <span className="font-bold text-text tabular-nums">{sprintf( __( '%d Profiles', 'codeclove-school-management' ), pendingStaff )}</span></span>
          </p>
        </div>
      </div>
    </div>
  )
}

const pill = (text: string, color: string) => (
  <span className={cn('px-2 py-0.5 text-xs font-semibold rounded-full tabular-nums', color)}>
    {text}
  </span>
)

// ─── Stats Row (5-Card Row) ───────────────────────────────────────────────────

function StatsRow({ stats, isLoading }: { stats?: DashboardStats; isLoading: boolean }) {
  const navigate = useNavigate()
  const { formatCurrency, formatNumber } = useFormatter()

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <StatCard key={i} label="" value="" icon={Users} loading />
        ))}
      </div>
    )
  }

  // Calculate fee collection rate if available
  const financeTrend = stats?.finance_trend
  let collectionRateStr: string | undefined
  if (financeTrend && financeTrend.length > 0) {
    const totalBilled = financeTrend.reduce((s, d) => s + (d.billed ?? 0), 0)
    const totalCollected = financeTrend.reduce((s, d) => s + (d.collected ?? 0), 0)
    if (totalBilled > 0) {
      const rate = (totalCollected / totalBilled) * 100
      collectionRateStr = `${rate % 1 === 0 ? rate.toFixed(0) : rate.toFixed(1)}%`
    }
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
      {/* 1. Enrolled Students */}
      <StatCard
        label={__( 'Enrolled Students', 'codeclove-school-management' )}
        value={stats?.total_students !== undefined ? formatNumber(stats.total_students) : '—'}
        icon={Users}
        iconColor="text-indigo-600 dark:text-indigo-400"
        iconBg="bg-indigo-50 dark:bg-indigo-950/50"
        badge={stats?.student_delta ? pill(stats.student_delta, 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300') : undefined}
        clickable
        onClick={() => navigate(ROUTES.STUDENT_DIRECTORY)}
      />

      {/* 2. Open Applications */}
      <StatCard
        label={__( 'Open Applications', 'codeclove-school-management' )}
        value={stats?.open_admissions !== undefined ? formatNumber(stats.open_admissions) : '—'}
        icon={ClipboardList}
        iconColor="text-sky-600 dark:text-sky-400"
        iconBg="bg-sky-50 dark:bg-sky-950/50"
        badge={stats?.admissions_delta ? pill(stats.admissions_delta, 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300') : undefined}
        clickable
        onClick={() => navigate(ROUTES.ADMISSIONS)}
      />

      {/* 3. Active Staff */}
      <StatCard
        label={__( 'Active Staff', 'codeclove-school-management' )}
        value={stats?.total_staff !== undefined ? formatNumber(stats.total_staff) : '—'}
        icon={Briefcase}
        iconColor="text-amber-600 dark:text-amber-400"
        iconBg="bg-amber-50 dark:bg-amber-950/50"
        badge={stats?.staff_delta ? pill(stats.staff_delta, 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300') : undefined}
        clickable
        onClick={() => navigate(ROUTES.STAFF_DIRECTORY)}
      />

      {/* 4. Outstanding Fees */}
      <StatCard
        label={__( 'Outstanding Fees', 'codeclove-school-management' )}
        value={stats?.outstanding_fees_minor !== undefined ? formatCurrency(stats.outstanding_fees_minor) : '—'}
        icon={Wallet}
        iconColor="text-emerald-600 dark:text-emerald-400"
        iconBg="bg-emerald-50 dark:bg-emerald-950/50"
        badge={
          collectionRateStr
            ? pill(collectionRateStr, 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300')
            : stats?.fees_delta_minor && stats.fees_delta_minor > 0
            ? pill(`+${formatCurrency(stats.fees_delta_minor)}`, 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300')
            : undefined
        }
        clickable
        onClick={() => navigate(ROUTES.INVOICES)}
      />

      {/* 5. Overdue Invoices */}
      <StatCard
        label={__( 'Overdue Invoices', 'codeclove-school-management' )}
        value={stats?.overdue_invoices !== undefined ? formatNumber(stats.overdue_invoices) : '—'}
        icon={AlertCircle}
        iconColor="text-rose-600 dark:text-rose-400"
        iconBg="bg-rose-50 dark:bg-rose-950/50"
        badge={stats?.overdue_invoices && stats.overdue_invoices > 0 ? pill(__( 'Action', 'codeclove-school-management' ), 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300') : undefined}
        clickable
        onClick={() => navigate(ROUTES.INVOICES)}
      />
    </div>
  )
}

// ─── Charts Row ───────────────────────────────────────────────────────────────

function ChartsRow({ stats, isLoading }: { stats?: DashboardStats; isLoading: boolean }) {
  const { getLabel } = useLabels()

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {[0, 1].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-20" />
            </CardHeader>
            <CardContent className="pt-0">
              <Skeleton className="h-[200px] w-full rounded-lg" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  const charts: React.ReactNode[] = []

  if (stats?.finance_trend?.length) {
    charts.push(<FinanceChart key="fin" data={stats.finance_trend} />)
  }

  if (stats?.admissions_trend?.length) {
    charts.push(
      <AdmissionsChart
        key="adm"
        data={stats.admissions_trend}
        label={getLabel('admission_application', true, 'Admissions')}
      />
    )
  }

  if (!charts.length) return null

  return (
    <div className={cn(
      'grid gap-5',
      charts.length === 1 ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'
    )}>
      {charts}
    </div>
  )
}

// ─── Chart shared style ───────────────────────────────────────────────────────

const axisStyle = { fontSize: 11, fill: 'var(--text-muted)' }

function formatChartDate(value: string) {
  if (!value) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value)
    if (isNaN(date.getTime())) return value
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }
  if (/^\d{4}-\d{2}$/.test(value)) {
    const parts = value.split('-')
    const date = new Date(parseInt(parts[0] || '2026'), parseInt(parts[1] || '01') - 1, 1)
    if (isNaN(date.getTime())) return value
    return date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
  }
  return value
}

const tooltipStyle = {
  background: 'var(--bg-elevated)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  fontSize: 12,
  color: 'var(--text)',
  boxShadow: 'var(--shadow-card)',
}

// ─── Individual Charts ────────────────────────────────────────────────────────

function FinanceChart({ data }: { data: TrendPoint[] }) {
  const { formatCurrency, localization } = useFormatter()

  const totalBilled    = data.reduce((s, d) => s + (d.billed    ?? 0), 0)
  const totalCollected = data.reduce((s, d) => s + (d.collected ?? 0), 0)
  const rate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : null
  const isIndianFormat = localization?.number_format === 'indian'
  return (
    <Card>
      <CardHeader>
        <div>
          <h3 className="text-base font-semibold text-text">{__( 'Fee Collection', 'codeclove-school-management' )}</h3>
          <p className="text-xs text-text-muted mt-0.5">
            {sprintf(
              __( '%1$s collected of %2$s billed', 'codeclove-school-management' ),
              formatCurrency(totalCollected),
              formatCurrency(totalBilled)
            )}
          </p>
        </div>
        {rate !== null && (
          <span className={cn(
            'text-xs font-bold px-2 py-0.5 rounded tabular-nums',
            rate >= 90 ? 'text-success bg-success/10' :
            rate >= 70 ? 'text-warning bg-warning/10' :
                         'text-danger bg-danger/10'
          )}>
            {sprintf( __( '%d%% collected', 'codeclove-school-management' ), rate )}
          </span>
        )}
      </CardHeader>
      <CardContent className="pt-2 pb-4">
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={formatChartDate} interval="preserveStartEnd" />
            <YAxis
              tick={axisStyle}
              axisLine={false}
              tickLine={false}
              width={28}
              tickFormatter={(v: number) => {
                if (isIndianFormat) {
                  return v >= 10000000 ? `${(v / 10000000).toFixed(1)}Cr`
                    : v >= 100000 ? `${(v / 100000).toFixed(1)}L`
                    : v >= 1000   ? `${(v / 1000).toFixed(0)}K`
                    : String(v)
                }
                return v >= 1000000 ? `${(v / 1000000).toFixed(1)}M`
                  : v >= 1000 ? `${(v / 1000).toFixed(0)}K`
                  : String(v)
              }}
            />
            <RechartsTooltip
              formatter={(v) => formatCurrency(Number(v))}
              contentStyle={tooltipStyle}
            />
            <Legend
              iconSize={8}
              iconType="circle"
              wrapperStyle={{ fontSize: 11, color: 'var(--text-muted)', paddingTop: 8 }}
            />
            <Bar dataKey="billed"    name={__( 'Billed', 'codeclove-school-management' )}    fill="var(--brand)"   radius={[3,3,0,0]} maxBarSize={28} opacity={0.6} />
            <Bar dataKey="collected" name={__( 'Collected', 'codeclove-school-management' )} fill="var(--success)" radius={[3,3,0,0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}

function AdmissionsChart({ data, label }: { data: TrendPoint[]; label: string }) {
  const totalApplications = data.reduce((s, d) => s + (d.count ?? 0), 0)

  return (
    <Card>
      <CardHeader>
        <div>
          <h3 className="text-base font-semibold text-text">
            {sprintf( __( '%s Trend', 'codeclove-school-management' ), label )}
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            {sprintf( __( '%d total applications in selected period', 'codeclove-school-management' ), totalApplications )}
          </p>
        </div>
      </CardHeader>
      <CardContent className="pt-2 pb-4">
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
            <defs>
              <linearGradient id="dsh-adm-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="var(--brand)" stopOpacity={0.18} />
                <stop offset="95%" stopColor="var(--brand)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={formatChartDate} interval="preserveStartEnd" />
            <YAxis tick={axisStyle} axisLine={false} tickLine={false} allowDecimals={false} width={28} />
            <RechartsTooltip contentStyle={tooltipStyle} />
            <Area
              type="monotone"
              dataKey="count"
              name={__( 'Applications', 'codeclove-school-management' )}
              stroke="var(--brand)"
              strokeWidth={totalApplications > 0 ? 2 : 0}
              fill="url(#dsh-adm-grad)"
              dot={false}
              activeDot={{ r: 4, fill: 'var(--brand)', strokeWidth: 0 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}

// ─── Recent Activity ──────────────────────────────────────────────────────────

// ponytail: direct icon lookup map, zero abstraction
const EVENT_ICON: Record<string, typeof FileText> = {
  admission_created: FileText,
  admission_status_changed: FileText,
  status_change: FileText,
  'admissions_application.status_changed': FileText,
  'admissions_application.updated': FileText,
  payment_recorded: Receipt,
  'payment.recorded': Receipt,
  invoice_issued: Receipt,
  'invoice.issued': Receipt,
  attendance_taken: CalendarCheck,
  'attendance.staff_saved': CalendarCheck,
  'attendance.student_saved': CalendarCheck,
  settings_updated: Sliders,
  'settings.updated': Sliders,
  student_created: Users,
  'student.admitted': Users,
  staff_member_created: Briefcase,
}

function RecentActivity({
  events,
  isLoading,
}: {
  events?: DashboardStats['recent_events']
  isLoading: boolean
}) {
  const navigate = useNavigate()
  const { can }  = usePermissions()
  const { formatDate, formatTime } = useFormatter()

  // ponytail: format activity timestamp using configured date_format and time_format
  const formatActivityTimestamp = (dateStr: string): string => {
    if (!dateStr) return ''
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr

    const today = new Date()
    const isToday = d.toDateString() === today.toDateString()
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    const isYesterday = d.toDateString() === yesterday.toDateString()

    const timeStr = formatTime(d)
    if (isToday) return sprintf( __( 'Today, %s', 'codeclove-school-management' ), timeStr )
    if (isYesterday) return sprintf( __( 'Yesterday, %s', 'codeclove-school-management' ), timeStr )

    return `${formatDate(d)}, ${timeStr}`
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-4 w-32" />
        </CardHeader>
        <div className="divide-y divide-border">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="px-5 py-2.5 flex items-center gap-3">
              <Skeleton className="w-6 h-6 rounded-md flex-shrink-0" />
              <Skeleton className="h-3.5 w-48" />
              <Skeleton className="h-3 w-28 ms-auto" />
            </div>
          ))}
        </div>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <h2 className="text-base font-semibold text-text">{__( 'Recent Activity', 'codeclove-school-management' )}</h2>
        {can(PERMISSIONS.SETTINGS_MANAGE) ? (
          <Button
            variant="ghost"
            size="sm"
            className="text-xs gap-1 text-brand hover:text-brand-strong p-0 h-auto font-medium"
            onClick={() => navigate(ROUTES.ACTIVITY_LOG)}
          >
            {__( 'View all', 'codeclove-school-management' )} <ArrowRight size={12} className="rtl:rotate-180" />
          </Button>
        ) : (
          events && events.length > 0 && (
            <span className="text-xs text-text-muted">
              {sprintf( __( '%d events', 'codeclove-school-management' ), events.length )}
            </span>
          )
        )}
      </CardHeader>
      {!events?.length ? (
        <CardContent className="px-5 py-4">
          <EmptyState
            title={__( 'No activity yet', 'codeclove-school-management' )}
            description={__( 'Admissions, attendance records, payments, and staff events will appear here.', 'codeclove-school-management' )}
            icon={Sparkles}
            action={
              <Button
                variant="secondary"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => navigate(ROUTES.ADMISSIONS)}
              >
                <Plus size={12} /> {__( 'Create first admission', 'codeclove-school-management' )}
              </Button>
            }
          />
        </CardContent>
      ) : (
        <div className="divide-y divide-border">
          {events.map((ev) => {
            const EventIcon = EVENT_ICON[ev.event_type] ?? FileText

            let prefix = ev.prefix
            let detail = ev.detail
            if (!prefix) {
              const label = ev.label ?? ev.event_type.replace(/[_.]/g, ' ')
              const colonIdx = label.indexOf(':')
              if (colonIdx !== -1) {
                prefix = label.slice(0, colonIdx + 1)
                detail = label.slice(colonIdx + 1).trim()
              } else {
                prefix = label
                detail = ''
              }
            }

            return (
              <div
                key={ev.id}
                className="px-5 py-3.5 flex items-center gap-3.5 hover:bg-hover-bg transition-colors overflow-hidden"
              >
                <EventIcon size={16} className="text-text-muted flex-shrink-0" />

                <p className="text-xs text-text flex-1 min-w-0 truncate">
                  <span className="font-semibold text-text">{prefix} </span>
                  <span className="text-text-muted truncate inline-block max-w-[calc(100%-80px)] align-bottom">{detail}</span>
                </p>

                <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded text-xs font-medium bg-bg-surface border border-border text-text-subtle flex-shrink-0">
                  {ev.actor_name || __( 'Administrator', 'codeclove-school-management' )}
                </span>

                <span className="text-xs text-text-muted flex-shrink-0 tabular-nums min-w-[85px] text-end">
                  {formatActivityTimestamp(ev.created_at)}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getGreeting(): string {
  const h = new Date().getHours()
  if (h < 12) return __( 'Good morning', 'codeclove-school-management' )
  if (h < 17) return __( 'Good afternoon', 'codeclove-school-management' )
  return __( 'Good evening', 'codeclove-school-management' )
}
