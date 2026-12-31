import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HashRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { Component, type ReactNode } from 'react'
import { ThemeProvider, useTheme } from './lib/theme'
import { FeedbackProvider, useFeedbackModal } from './lib/feedback-context'
import FeedbackModal from './components/feedback/FeedbackModal'
import { __ } from './lib/i18n'
import AppShell from './layouts/AppShell'
import DashboardPage   from './modules/dashboard/DashboardPage'
import SettingsPage    from './modules/settings/SettingsPage'
import SetupWizardPage from './modules/onboarding/SetupWizardPage'
import SessionsPage    from './modules/academics/SessionsPage'
import UnitsPage       from './modules/academics/UnitsPage'
import GroupsPage      from './modules/academics/GroupsPage'
 import SubjectsPage    from './modules/academics/SubjectsPage'
import CertificatesPage from './modules/academics/certificates/CertificatesPage'
import CertificateDesignerPage from './modules/academics/certificates/CertificateDesignerPage'
import IssueCertificatePage from './modules/academics/certificates/IssueCertificatePage'
import PromotionPage from './modules/students/PromotionPage'
 import { proRoutes } from './pro'
import StudentDirectoryPage from './modules/students/StudentDirectoryPage'
import StudentAdmitPage from './modules/students/StudentAdmitPage'
import StudentImportPage from './modules/students/StudentImportPage'
import StudentProfilePage from './modules/students/StudentProfilePage'
import StudentEditPage    from './modules/students/StudentEditPage'
import AdmissionsPage       from './modules/students/AdmissionsPage'
import AdmissionDetailPage  from './modules/students/AdmissionDetailPage'
import AdmissionEditPage    from './modules/students/AdmissionEditPage'
import AdmissionConvertPage from './modules/students/AdmissionConvertPage'
import RolesPage from './modules/staff/RolesPage'
import StaffDirectoryPage from './modules/staff/StaffDirectoryPage'
import StaffApplicationsPage from './modules/staff/StaffApplicationsPage'
import StaffApplicationDetailPage from './modules/staff/StaffApplicationDetailPage'
import StaffApplicationEditPage from './modules/staff/StaffApplicationEditPage'
import StaffFormPage from './modules/staff/StaffFormPage'
import StaffImportPage from './modules/staff/StaffImportPage'
import StaffProfilePage from './modules/staff/StaffProfilePage'
import StudentAttendanceLayout from './modules/attendance/StudentAttendanceLayout'
import StudentDailyAttendance from './modules/attendance/StudentDailyAttendance'
import StudentMonthlyAttendance from './modules/attendance/StudentMonthlyAttendance'
import StaffAttendanceLayout from './modules/attendance/StaffAttendanceLayout'
import StaffDailyAttendance from './modules/attendance/StaffDailyAttendance'
import StaffMonthlyAttendance from './modules/attendance/StaffMonthlyAttendance'
import FinanceDashboard from './modules/finance/FinanceDashboard'
import FeeTypesPage from './modules/finance/FeeTypesPage'
import FeeTypePage  from './modules/finance/FeeTypePage'
import InvoicesPage        from './modules/finance/InvoicesPage'
import CreateInvoicePage   from './modules/finance/CreateInvoicePage'
import InvoiceDetailPage   from './modules/finance/InvoiceDetailPage'
import RecordPaymentPage   from './modules/finance/RecordPaymentPage'
import PaymentsPage        from './modules/finance/PaymentsPage'
import DefaultersReportPage from './modules/finance/DefaultersReportPage'
import MyProfilePage from './modules/account/MyProfilePage'
import NoticeboardPage from './modules/announcements/NoticeboardPage'
import NoticeComposerPage from './modules/announcements/NoticeComposerPage'
import ProUpgradePage from './modules/upgrade/ProUpgradePage'
import ExamsListPage from './modules/exams/pages/ExamsListPage'
import ExamFormPage from './modules/exams/pages/ExamFormPage'
import ExamWorkspacePage from './modules/exams/pages/ExamWorkspacePage'
import GradingScalesPage from './modules/exams/pages/GradingScalesPage'
import { useExams } from './api/exams'
import { ToastProvider } from './lib/toast'
import { ConfirmProvider } from './lib/confirm'
import { ROUTES } from './lib/constants'
import { useSettings } from './api/settings'
import { useEffect } from 'react'
import { GraduationCap, Users, UserCog, AlertTriangle } from 'lucide-react'

function LegacyExamRedirect({ defaultTab }: { defaultTab: 'timetable' | 'marks' | 'reports' | 'admit-cards' }) {
  const [searchParams] = useSearchParams()
  const examId = searchParams.get('exam_id')
  const { data: exams = [], isLoading } = useExams()
  if (examId) {
    const params = new URLSearchParams(searchParams)
    params.delete('exam_id')
    const qs = params.toString() ? `?${params.toString()}` : ''
    return <Navigate to={`/exams/${examId}/${defaultTab}${qs}`} replace />
  }

  if (isLoading) {
    return null
  }

  if (exams.length > 0) {
    const targetExam = exams.find((e) => (e.subjects_count ?? 0) > 0) || exams[0]
    if (targetExam) {
      const qs = searchParams.toString() ? `?${searchParams.toString()}` : ''
      return <Navigate to={`/exams/${targetExam.id}/${defaultTab}${qs}`} replace />
    }
  }
  return <Navigate to={ROUTES.EXAMS} replace />
}
// ─── Query Client ─────────────────────────────────────────────────────────────

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime:            30 * 1000,
      gcTime:               5 * 60 * 1000,
      retry:                1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      onError: (error) => console.error('[CodeClove] Mutation error:', error),
    },
  },
})

// ─── Appearance Sync ─────────────────────────────────────────────────────────

function AppearanceSync() {
  const { setTheme } = useTheme()
  const { data: settings } = useSettings()

  // Apply localStorage settings immediately on mount to prevent flash of unstyled layout
  useEffect(() => {
    const localLayout = localStorage.getItem('codeclove:layout') || 'boxed'
    const localSidebarDensity = localStorage.getItem('codeclove:sidebar-density') || 'comfortable'
    const localTableDensity = localStorage.getItem('codeclove:table-density') || 'comfortable'
    const localThemeColor = localStorage.getItem('codeclove:theme-color') || 'classic_indigo'
    const localScale = localStorage.getItem('codeclove:ui-scale') || '100%'

    const doc = document.documentElement
    doc.setAttribute('data-layout-density', localLayout)
    doc.setAttribute('data-sidebar-density', localSidebarDensity)
    doc.setAttribute('data-table-density', localTableDensity)
    doc.setAttribute('data-theme-color', localThemeColor)
    doc.style.setProperty('--codeclove-view-scale', localScale)
  }, [])

  useEffect(() => {
    const localLayout = localStorage.getItem('codeclove:layout') || settings?.appearance?.layout || 'boxed'
    const localSidebarDensity = localStorage.getItem('codeclove:sidebar-density') || settings?.appearance?.sidebar_density || 'comfortable'
    const localTableDensity = localStorage.getItem('codeclove:table-density') || settings?.appearance?.table_density || 'comfortable'
    const localThemeColor = localStorage.getItem('codeclove:theme-color') || settings?.appearance?.theme_color || 'classic_indigo'
    const localScale = localStorage.getItem('codeclove:ui-scale') || settings?.appearance?.ui_scale || '100%'

    const doc = document.documentElement
    doc.setAttribute('data-layout-density', localLayout)
    doc.setAttribute('data-sidebar-density', localSidebarDensity)
    doc.setAttribute('data-table-density', localTableDensity)
    doc.setAttribute('data-theme-color', localThemeColor)
    doc.style.setProperty('--codeclove-view-scale', localScale)

    // Only apply global theme mode from settings if there is no user-specific theme preference saved
    if (settings?.appearance?.mode && !localStorage.getItem('codeclove:theme')) {
      setTheme(settings.appearance.mode)
    }
  }, [settings?.appearance, setTheme])

  return null
}

function BrandSync() {
  const { data: settings } = useSettings()

  useEffect(() => {
    const name = settings?.school?.name || window.CodeCloveConfig?.school?.name
    if (name) document.title = `${name} — ${__( 'School Management', 'codeclove-school-management' )}`
    const logo = settings?.school?.logo || window.CodeCloveConfig?.school?.logo
    const icon = document.querySelector<HTMLLinkElement>("link[rel*='icon']")
    if (logo && icon) icon.href = logo
  }, [settings?.school?.name, settings?.school?.logo])

  return null
}

// ─── App ─────────────────────────────────────────────────────────────────────
export default function App() {
  const isPro = window.CodeCloveConfig?.isPro ?? false

  return (
    // ThemeProvider must wrap everything so the dark class is applied before
    // any component renders, preventing a flash of wrong theme.
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <ConfirmProvider>
            <FeedbackProvider>
              <AppearanceSync />
              <BrandSync />
            <HashRouter>
              <ErrorBoundary>
                <Routes>
            <Route path="/" element={<Navigate to={ROUTES.DASHBOARD} replace />} />
            <Route path={ROUTES.SETUP} element={<SetupWizardPage />} />

            <Route element={<AppShell />}>
              <Route path={ROUTES.DASHBOARD}  element={<DashboardPage />} />

              {/* ── Academics ─────────────────────────────────────────── */}
              <Route path={ROUTES.SESSIONS}   element={<SessionsPage />} />
              <Route path={ROUTES.UNITS}      element={<UnitsPage />} />
              <Route path={ROUTES.GROUPS}     element={<GroupsPage />} />
              <Route path={ROUTES.SUBJECTS}   element={<SubjectsPage />} />
              {isPro && proRoutes.map((route) => (
                <Route key={route.path} path={route.path} element={route.element} />
              ))}
              {/* ── Certificates (Pro only) ─────────────────────────── */}
              {isPro ? (
                <>
                  <Route path={ROUTES.CERTIFICATES} element={<CertificatesPage />} />
                  <Route path={ROUTES.CERTIFICATE_TEMPLATES_NEW} element={<CertificateDesignerPage />} />
                  <Route path={ROUTES.CERTIFICATE_TEMPLATE_EDIT} element={<CertificateDesignerPage />} />
                  <Route path={ROUTES.CERTIFICATE_ISSUE} element={<IssueCertificatePage />} />
                </>
              ) : (
                <>
                  <Route path={ROUTES.CERTIFICATES} element={<Navigate to="/pro-upgrade?feature=certificates" replace />} />
                  <Route path="/academics/certificates/*" element={<Navigate to="/pro-upgrade?feature=certificates" replace />} />
                </>
              )}

              {/* ── Examinations (Pro only) ─────────────────────────── */}
              {isPro ? (
                <>
                  <Route path={ROUTES.EXAM_OVERVIEW} element={<Navigate to={ROUTES.EXAMS} replace />} />
                  <Route path={ROUTES.EXAMS} element={<ExamsListPage />} />
                  <Route path={ROUTES.EXAM_NEW} element={<ExamFormPage />} />
                  <Route path="/exams/:id/edit" element={<ExamFormPage />} />
                  <Route path="/exams/:id" element={<ExamWorkspacePage />} />
                  <Route path="/exams/:id/:tab" element={<ExamWorkspacePage />} />
                  <Route path={ROUTES.EXAM_TIMETABLE} element={<LegacyExamRedirect defaultTab="timetable" />} />
                  <Route path={ROUTES.EXAM_ADMIT_CARDS} element={<LegacyExamRedirect defaultTab="admit-cards" />} />
                  <Route path={ROUTES.EXAM_MARKS} element={<LegacyExamRedirect defaultTab="marks" />} />
                  <Route path={ROUTES.EXAM_REPORTS} element={<LegacyExamRedirect defaultTab="reports" />} />
                  <Route path={ROUTES.EXAM_GRADING} element={<GradingScalesPage />} />
                </>
              ) : (
                <>
                  <Route path={ROUTES.EXAMS} element={<Navigate to="/pro-upgrade?feature=examinations" replace />} />
                  <Route path="/exams/*" element={<Navigate to="/pro-upgrade?feature=examinations" replace />} />
                </>
              )}
              {/* ── Students ──────────────────────────────────────────── */}
              <Route path={ROUTES.STUDENT_DIRECTORY} element={<StudentDirectoryPage />} />
              <Route path="/students/new" element={<StudentAdmitPage />} />
              <Route path="/students/import" element={<StudentImportPage />} />
              <Route path="/students/:id" element={<StudentProfilePage />} />
              <Route path="/students/:id/edit" element={<StudentEditPage />} />
              <Route path={ROUTES.ADMISSIONS}        element={<AdmissionsPage />} />
              <Route path="/students/admissions/:id" element={<AdmissionDetailPage />} />
              <Route path="/students/admissions/:id/edit" element={<AdmissionEditPage />} />
              <Route path="/students/admissions/:id/convert" element={<AdmissionConvertPage />} />
              <Route path={ROUTES.ATTENDANCE} element={<StudentAttendanceLayout />}>
                <Route index element={<StudentDailyAttendance />} />
                <Route path="monthly" element={<StudentMonthlyAttendance />} />
              </Route>
              {isPro ? (
                <Route path={ROUTES.PROMOTION_ROLLOVER} element={<PromotionPage />} />
              ) : (
                <Route path={ROUTES.PROMOTION_ROLLOVER} element={<ComingSoon module={__( 'Promotion & Rollover', 'codeclove-school-management' )} icon={Users} color="text-brand" bg="bg-brand-dim" proOnly />} />
              )}
              <Route path="/students/*"       element={<ComingSoon module="Students"             icon={Users}         color="text-brand"    bg="bg-brand-dim" />} />

              {/* ── Staff & HR ────────────────────────────────────────── */}
              <Route path={ROUTES.STAFF_DIRECTORY}   element={<StaffDirectoryPage />} />
              <Route path={ROUTES.STAFF_APPLICATIONS} element={<StaffApplicationsPage />} />
              <Route path="/staff/applications/:id" element={<StaffApplicationDetailPage />} />
              <Route path="/staff/applications/:id/edit" element={<StaffApplicationEditPage />} />
              <Route path="/staff/new"     element={<StaffFormPage />} />
              <Route path="/staff/import"  element={<StaffImportPage />} />
              <Route path="/staff/:id"     element={<StaffProfilePage />} />
              <Route path="/staff/:id/edit" element={<StaffFormPage />} />
              <Route path="/staff/attendance" element={<StaffAttendanceLayout />}>
                <Route index element={<StaffDailyAttendance />} />
                <Route path="monthly" element={<StaffMonthlyAttendance />} />
              </Route>
              <Route path={ROUTES.ROLES_PERMISSIONS} element={<RolesPage />} />
              <Route path="/staff/*"          element={<ComingSoon module="Staff & HR"           icon={UserCog}       color="text-warning"  bg="bg-warning/10" />} />

              {/* ── Finance ───────────────────────────────────────────── */}
              {isPro ? (
                <Route path="/finance" element={<FinanceDashboard />} />
              ) : (
                <Route path="/finance" element={<Navigate to="/finance/invoices" replace />} />
              )}
              <Route path="/finance/fee-types"          element={<FeeTypesPage />} />
              <Route path="/finance/fee-types/new"       element={<FeeTypePage />} />
              <Route path="/finance/fee-types/:id/edit"  element={<FeeTypePage />} />
              <Route path="/finance/invoices"             element={<InvoicesPage />} />
              <Route path="/finance/invoices/new"         element={<CreateInvoicePage />} />
              <Route path="/finance/invoices/:id"         element={<InvoiceDetailPage />} />
              <Route path="/finance/invoices/:id/record-payment" element={<RecordPaymentPage />} />
              <Route path="/finance/payments"             element={<PaymentsPage />} />
              <Route path="/finance/reports/defaulters" element={<DefaultersReportPage />} />

              {/* ── Communication & Noticeboard ─────────────────────── */}
              {/* ── Communication & Noticeboard (Pro only) ───────────── */}
              {isPro && (
                <>
                  <Route path={ROUTES.ANNOUNCEMENTS} element={<NoticeboardPage />} />
                  <Route path={ROUTES.ANNOUNCEMENT_NEW} element={<NoticeComposerPage />} />
                  <Route path={ROUTES.ANNOUNCEMENT_EDIT} element={<NoticeComposerPage />} />
                </>
              )}

              {/* ── Settings ──────────────────────────────────────────── */}
              <Route path={ROUTES.SETTINGS}   element={<SettingsPage />} />
              {isPro ? (
                <Route path="/activity" element={<Navigate to="/settings?tab=activity_log" replace />} />
              ) : (
                <Route path="/activity" element={<Navigate to="/settings" replace />} />
              )}
              <Route path={ROUTES.MY_ACCOUNT} element={<MyProfilePage />} />
              <Route path="/my-account" element={<Navigate to={ROUTES.MY_ACCOUNT} replace />} />
              {!isPro && <Route path="/pro-upgrade" element={<ProUpgradePage />} />}
            </Route>


            <Route path="*" element={<Navigate to={ROUTES.DASHBOARD} replace />} />
                </Routes>
                <FeedbackModal />
              </ErrorBoundary>
            </HashRouter>
            </FeedbackProvider>
          </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  </ThemeProvider>
)
}

// ─── Coming Soon Placeholder ──────────────────────────────────────────────────

function ComingSoon({
  module,
  icon: Icon,
  color,
  bg,
  proOnly = false,
}: {
  module: string
  icon: typeof GraduationCap
  color: string
  bg: string
  proOnly?: boolean
}) {
  return (
    <div className="flex h-full items-center justify-center min-h-[400px]">
      <div className="text-center space-y-4 max-w-sm">
        <div className={`w-14 h-14 rounded-xl ${bg} flex items-center justify-center mx-auto`}>
          <Icon size={24} className={color} />
        </div>
        <div className="space-y-1.5">
          <p className="text-base font-semibold text-text">{module}</p>
          {proOnly ? (
            <p className="text-sm text-text-muted leading-relaxed">
              {__( 'This feature is available in CodeClove School Management Pro.', 'codeclove-school-management' )}
            </p>
          ) : (
            <p className="text-sm text-text-muted leading-relaxed">
              This module is coming in the next phase. The{' '}
              <span className="font-medium text-text">Academic Sessions</span> module
              is live — start there to set up your first academic year.
            </p>
          )}
        </div>
        {proOnly ? (
          <a
            href={window.CodeCloveConfig?.proUrl ?? '#'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-amber-500 font-semibold bg-amber-500/15 border border-amber-500/25 px-3 py-1.5 rounded-full hover:bg-amber-500/25 transition-colors"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            {__( 'Available in Pro', 'codeclove-school-management' )}
          </a>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-xs text-brand font-medium bg-brand-dim px-3 py-1.5 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-brand" />
            Scheduled for next sprint
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Error Boundary ───────────────────────────────────────────────────────────

interface ErrorBoundaryState { hasError: boolean; error?: Error }

export class ErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="flex h-screen items-center justify-center bg-bg-base">
        <div className="text-center space-y-3 max-w-md px-6">
          <div className="w-12 h-12 rounded-xl bg-danger/10 flex items-center justify-center mx-auto">
            <AlertTriangle size={20} className="text-danger" />
          </div>
          <p className="text-base font-semibold text-text">Something went wrong</p>
          <p className="text-sm text-text-muted">
            {this.state.error?.message ?? 'An unexpected error occurred.'}
          </p>
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={() => this.setState({ hasError: false })}
              className="text-sm text-brand hover:text-brand-strong"
            >
              Try again
            </button>
            <ReportCrashButton error={this.state.error} />
          </div>
        </div>
      </div>
    )
  }
}

 function ReportCrashButton({ error }: { error?: Error }) {
 	const { openFeedback } = useFeedbackModal()
	const isDemo = window.CodeCloveConfig?.isDemo ?? false
	if (isDemo) {
		return null
	}
 	return (
    <button
      type="button"
      onClick={() =>
        openFeedback({
          type: 'bug',
          priority: 'p0',
          initialTitle: error?.message ? `Fatal Crash: ${error.message}` : 'Application Crash',
          initialDescription: `The application crashed with the following error:

${error?.message || 'Unknown error'}

Stack:
${error?.stack || 'N/A'}`,
          errorStack: error?.stack,
          area: 'General',
        })
      }
      className="text-sm text-text-muted hover:text-text-primary underline underline-offset-2"
    >
      {__( 'Report this issue', 'codeclove-school-management' )}
    </button>
  )
}
