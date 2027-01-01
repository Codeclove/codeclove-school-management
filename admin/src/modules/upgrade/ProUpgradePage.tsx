import { Fragment, useMemo, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  ExternalLink,
  ShieldCheck,
  CreditCard,
  Clock,
  Smartphone,
  Layers,
  ArrowRight,
  HelpCircle,
  Award,
  TrendingUp,
  History,
  FileCheck,
  QrCode,
} from 'lucide-react'
import { __, sprintf } from '@/lib/i18n'

interface ComparisonRow {
  label: string
  free: boolean
  pro: boolean
  featureKey?: string
}

interface ComparisonGroup {
  title: string
  rows: ComparisonRow[]
}

const COMPARISON_GROUPS: ComparisonGroup[] = [
  {
    title: __( 'Core School Management', 'codeclove-school-management' ),
    rows: [
      { label: __( 'Unlimited Student Records & Profiles', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Staff & Faculty Management', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Academic Sessions, Terms & Subjects', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Daily Student Attendance Marking & Logs', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Multi-Country Presets (IN, US, GB)', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Bulk CSV Spreadsheet Import (Students & Staff)', 'codeclove-school-management' ), free: true, pro: true },
    ],
  },
  {
    title: __( 'Web Portal & Public Pages', 'codeclove-school-management' ),
    rows: [
      { label: __( 'Student & Guardian Web Portal (Attendance, Fees & Academics)', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Online Admissions & Public Inquiry/Application Forms', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Careers & Staff Recruitment Forms & Status Lookup', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Pages & Shortcodes Provisioning Manager', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Portal Class Timetables & Schedules Viewer', 'codeclove-school-management' ), free: false, pro: true },
    ],
  },
  {
    title: __( 'Mobile Companion App (Android & iOS — Coming Soon)', 'codeclove-school-management' ),
    rows: [
      { label: __( 'Mobile Companion App Access (Student, Guardian & Staff — Coming Soon)', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'mobile_app' },
      { label: __( 'Teacher Mode (Today’s Schedule, Attendance Register & Notices)', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'mobile_app' },
      { label: __( 'QR Pairing Poster & Built-In Mobile API Health Check', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'mobile_app' },
      { label: __( 'Public Onboarding Page ([codeclove_mobile_app]) & Web Portal Banner', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'mobile_app' },
      { label: __( 'Real-Time Push Notifications (No Firebase Setup Needed)', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'mobile_app' },
      { label: __( 'Managed Multi-School Push Relay & Device Token Cleanup', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'mobile_app' },
    ],
  },
  {
    title: __( 'Academics & Examinations', 'codeclove-school-management' ),
    rows: [
      { label: __( 'Examinations, Marks Entry & Report Cards', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'examinations' },
      { label: __( 'Weekly Timetable Matrix & Teacher Substitutions', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'timetable' },
      { label: __( 'Custom Certificate Studio & QR Public Verification', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'certificates' },
      { label: __( 'Automated Batch Student Promotion Rollover', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'promotion' },
    ],
  },
  {
    title: __( 'Finance & Payments', 'codeclove-school-management' ),
    rows: [
      { label: __( 'Fee Types, Invoicing & Manual Receipts', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Online Payment Gateways (Stripe, PayPal & Razorpay)', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'payment_gateways' },
      { label: __( 'Financial Analytics & Revenue Breakdown Charts', 'codeclove-school-management' ), free: false, pro: true },
      { label: __( 'Fee Defaulters Reports & Overdue Auditing', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'defaulters' },
      { label: __( 'Automated Overdue Recalculation Cron', 'codeclove-school-management' ), free: false, pro: true },
    ],
  },
  {
    title: __( 'Alerts & Messaging', 'codeclove-school-management' ),
    rows: [
      { label: __( 'Email Alerts & Fee Reminder Templates', 'codeclove-school-management' ), free: true, pro: true },
      { label: __( 'Multi-Gateway SMS Notifications (Twilio, Vonage, MSG91, Fast2SMS)', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'sms' },
      { label: __( 'WhatsApp Alerts (Meta Cloud API, Twilio, MSG91, Fast2SMS, Vonage)', 'codeclove-school-management' ), free: false, pro: true },
      { label: __( 'Digital Noticeboard & Announcements Broadcast', 'codeclove-school-management' ), free: false, pro: true },
      { label: __( 'Portal In-App Alerts', 'codeclove-school-management' ), free: false, pro: true },
    ],
  },
  {
    title: __( 'Security, Admin & Support', 'codeclove-school-management' ),
    rows: [
      { label: __( 'System Activity Log & Full Audit Trail', 'codeclove-school-management' ), free: false, pro: true, featureKey: 'audit_log' },
      { label: __( 'Granular Custom Role & Permission Matrix', 'codeclove-school-management' ), free: false, pro: true },
      { label: __( 'One-Click In-Dashboard Automatic Updates', 'codeclove-school-management' ), free: false, pro: true },
      { label: __( 'Direct Email & Helpdesk Support', 'codeclove-school-management' ), free: false, pro: true },
    ],
  },
]

const TOTAL_COMPARISON_FEATURES = COMPARISON_GROUPS.reduce((sum, group) => sum + group.rows.length, 0)


export default function ProUpgradePage() {
  const [searchParams] = useSearchParams()
  const highlightedFeature = searchParams.get('feature') || ''
  const proUrl = window.CodeCloveConfig?.proUrl || 'https://codeclove.com/plugins/codeclove-school-management-pro/?utm_source=wp_plugin&utm_medium=pro_page&utm_campaign=upgrade'

  useEffect(() => {
    if (highlightedFeature) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`feature-${highlightedFeature}`)
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      }, 150)
      return () => clearTimeout(timer)
    }
  }, [highlightedFeature])
  const features = useMemo(() => [
    {
      id: 'certificates',
      title: __( 'Custom Certificates & Anti-Forgery Verification', 'codeclove-school-management' ),
      description: __( 'Design visual transfer, merit, and conduct certificates with custom branding. Online public verification confirms authentic credentials.', 'codeclove-school-management' ),
      icon: Award,
      badge: __( 'Certificates', 'codeclove-school-management' ),
      perks: [
        __( 'Visual drag-and-drop studio for Transfer, Merit, and Conduct certificates', 'codeclove-school-management' ),
        __( 'Dynamic tokens for pupil details, grades, roll numbers, and dates', 'codeclove-school-management' ),
        __( 'Anti-forgery QR verification codes and tamper-evident serial barcodes', 'codeclove-school-management' ),
      ],
    },
    {
      id: 'payment_gateways',
      title: __( 'Online Payment Gateways', 'codeclove-school-management' ),
      description: __( 'Accept tuition fee payments online with Stripe, PayPal & Razorpay. Webhook callbacks automatically mark invoices paid and generate digital payment receipts. Offline cash, cheque, bank transfer, and UPI/QR receipt tracking remain built in.', 'codeclove-school-management' ),
      icon: CreditCard,
      badge: __( 'Payment Gateways', 'codeclove-school-management' ),
      perks: [
        __( 'Stripe Checkout for global cards and supported digital wallets', 'codeclove-school-management' ),
        __( 'PayPal Checkout (Orders v2) across 24 supported currencies', 'codeclove-school-management' ),
        __( 'Razorpay Payment Links for UPI, cards, and NetBanking with webhook verification (requires your own Razorpay account)', 'codeclove-school-management' ),
      ],
    },
    {
      id: 'timetable',
      title: __( 'Clash-Free Timetables & Substitutes', 'codeclove-school-management' ),
      description: __( 'Build weekly schedules without teacher or room collisions. Reassign absent staff in two clicks with complete substitution logs.', 'codeclove-school-management' ),
      icon: Clock,
      badge: __( 'Scheduling', 'codeclove-school-management' ),
      perks: [
        __( 'Real-time clash detection for teachers, rooms, and sections', 'codeclove-school-management' ),
        __( 'Daily substitute assignment with audit trail', 'codeclove-school-management' ),
        __( 'Live schedules sync directly to student and guardian portal', 'codeclove-school-management' ),
      ],
    },
    {
      id: 'defaulters',
      title: __( 'Fee Defaulters & Revenue Reports', 'codeclove-school-management' ),
      description: __( 'Spot unpaid tuition before it becomes bad debt. Filter defaulters by grade and export actionable collection lists.', 'codeclove-school-management' ),
      icon: TrendingUp,
      badge: __( 'Cash Flow', 'codeclove-school-management' ),
      perks: [
        __( 'Filter overdue balances by class, session, and days late', 'codeclove-school-management' ),
        __( 'Collection breakdown by cash, bank transfer, and online', 'codeclove-school-management' ),
        __( 'One-click CSV export for payment reminders and board reports', 'codeclove-school-management' ),
      ],
    },
    {
      id: 'sms',
      title: __( 'Automated SMS & Parent Alerts', 'codeclove-school-management' ),
      description: __( 'Alert parents immediately when a student is absent or fees are due. Uses your own provider at direct wholesale carrier rates.', 'codeclove-school-management' ),
      icon: Smartphone,
      badge: __( 'Instant Delivery', 'codeclove-school-management' ),
      perks: [
        __( 'Built-in drivers for Twilio, MSG91, Fast2SMS, and Vonage', 'codeclove-school-management' ),
        __( 'Instant absence alerts triggered during morning roll call', 'codeclove-school-management' ),
        __( 'Custom message templates with dynamic student and fee tags', 'codeclove-school-management' ),
      ],
    },
    {
      id: 'promotion',
      title: __( 'Batch Student Promotion', 'codeclove-school-management' ),
      description: __( 'Roll your entire school over to the next academic session in minutes without re-entering student records.', 'codeclove-school-management' ),
      icon: Layers,
      badge: __( 'Session Rollover', 'codeclove-school-management' ),
      perks: [
        __( 'One-click clone of classes, sections, and subject structures', 'codeclove-school-management' ),
        __( 'Batch promote, retain, or graduate with individual overrides', 'codeclove-school-management' ),
        __( 'Preserves past session grades, enrollments, and balances', 'codeclove-school-management' ),
      ],
    },
    {
      id: 'audit_log',
      title: __( 'Audit Trail & Activity Log', 'codeclove-school-management' ),
      description: __( 'Track administrative actions across the system to resolve fee disputes, grade edits, and staff permission changes.', 'codeclove-school-management' ),
      icon: History,
      badge: __( 'Security & Audit', 'codeclove-school-management' ),
      perks: [
        __( 'Event tracking across finance, admissions, staff, and attendance', 'codeclove-school-management' ),
        __( 'Captures user ID, timestamp, IP address, and change payload', 'codeclove-school-management' ),
        __( 'Filterable timeline to investigate any record modification', 'codeclove-school-management' ),
      ],
    },
    {
      id: 'examinations',
      title: __( 'Examinations, Grading & Report Cards', 'codeclove-school-management' ),
      description: __( 'Manage term examinations, publish clash-free date sheets, record student marks, and generate formal printable report cards.', 'codeclove-school-management' ),
      icon: FileCheck,
      badge: __( 'Examinations', 'codeclove-school-management' ),
      perks: [
        __( 'Official international grading scales (CBSE 8-pt/9-pt, US 4.0 GPA, GCSE 9-1)', 'codeclove-school-management' ),
        __( 'Scheduled subject paper timetables with room and invigilator tracking', 'codeclove-school-management' ),
        __( 'Fast batch marks entry with attendance and pass/fail thresholds', 'codeclove-school-management' ),
        __( 'Printable student report cards and comprehensive class tabulation ledgers', 'codeclove-school-management' ),
      ],
    },
    {
      id: 'mobile_app',
      title: __( 'Mobile Companion App (Android & iOS — Coming Soon)', 'codeclove-school-management' ),
      description: __( 'Coming soon: give teachers, students, and guardians instant mobile access with zero-typing QR pairing, a ready-made onboarding page, and real-time push alerts — no Firebase setup needed.', 'codeclove-school-management' ),
      icon: QrCode,
      badge: __( 'Mobile App · Coming Soon', 'codeclove-school-management' ),
      perks: [
        __( 'Public [codeclove_mobile_app] onboarding page, printable QR poster & Web Portal banner', 'codeclove-school-management' ),
        __( 'Real-time push alerts for absences, announcements, invoices, fee reminders, and exams', 'codeclove-school-management' ),
        __( 'Teacher Mode with today’s timetable, attendance register, and notice publishing', 'codeclove-school-management' ),
        __( 'Built-in Mobile API Health Check & rate-limited multi-school push relay', 'codeclove-school-management' ),
      ],
    },
  ], [])

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto space-y-8 animate-fade-in">
      {/* ─── Hero Header: Clean & Professional Card with Fun Background ─────────── */}
      <div
        className="relative overflow-hidden rounded-xl text-white border border-white/20 p-6 sm:p-8 md:p-10 shadow-2xl space-y-7"
        style={{
          background: `
            radial-gradient(ellipse 70% 60% at 8% 10%, rgba(255, 42, 133, 0.45) 0%, transparent 65%),
            radial-gradient(ellipse 65% 55% at 92% 15%, rgba(121, 40, 202, 0.50) 0%, transparent 65%),
            radial-gradient(ellipse 80% 60% at 50% 100%, rgba(14, 116, 244, 0.28) 0%, transparent 70%),
            radial-gradient(ellipse 50% 45% at 90% 85%, rgba(236, 72, 153, 0.25) 0%, transparent 65%),
            #0b0e1b
          `,
        }}
      >
        <div className="relative z-10 space-y-7">
          {/* Row 1: Header Badge */}
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-white/15 text-white border border-white/20 backdrop-blur-md">
              <Sparkles size={14} className="text-amber-300" />
              <span>{__( 'School Management Pro Edition', 'codeclove-school-management' )}</span>
            </span>
          </div>

          {/* Row 2: Wider Headline (Balances the visual width, eliminating the void) */}
          <div className="space-y-2.5 max-w-3xl lg:max-w-4xl">
            <h2 className="text-2xl sm:text-3xl lg:text-[2rem] font-extrabold text-white tracking-tight leading-snug">
              {__( 'Automate fee collection, parent SMS alerts, and real-time timetables', 'codeclove-school-management' )}
            </h2>
            <p className="text-sm sm:text-base text-white/80 leading-relaxed font-normal max-w-3xl">
              {__( 'Install Pro directly onto your WordPress site. Collect tuition with Stripe, PayPal & Razorpay, alert parents by SMS or WhatsApp instantly, and sync conflict-free schedules in real time.', 'codeclove-school-management' )}
            </p>
          </div>

          {/* Row 3: Simple, Clean 4-Point Capability Grid (Single top divider) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3.5 pt-4 border-t border-white/15">
            <div className="flex items-start gap-2.5 text-xs text-white/90">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <span><strong className="font-bold text-white">{__( 'Online Fee Gateways:', 'codeclove-school-management' )}</strong> <span className="text-white/80">{__( 'Stripe, PayPal & Razorpay online checkouts', 'codeclove-school-management' )}</span></span>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-white/90">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <span><strong className="font-bold text-white">{__( 'SMS & WhatsApp Alerts:', 'codeclove-school-management' )}</strong> <span className="text-white/80">{__( 'Meta Cloud API & SMS morning roll-call alerts', 'codeclove-school-management' )}</span></span>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-white/90">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <span><strong className="font-bold text-white">{__( 'Real-Time Timetables:', 'codeclove-school-management' )}</strong> <span className="text-white/80">{__( 'Live clash detection & portal sync', 'codeclove-school-management' )}</span></span>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-white/90">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <span><strong className="font-bold text-white">{__( '100% Data Preserved:', 'codeclove-school-management' )}</strong> <span className="text-white/80">{__( 'Instant upgrade, zero data loss', 'codeclove-school-management' )}</span></span>
            </div>
          </div>

          {/* Row 4: Professional High-Contrast Action Bar (Whitespace separation) */}
          <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={proUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-extrabold bg-white text-slate-950 hover:bg-slate-100 transition-all duration-150 shadow-lg hover:shadow-xl active:scale-95"
              >
                <span>{__( 'Upgrade to Pro Now', 'codeclove-school-management' )}</span>
                <ExternalLink size={15} className="text-slate-700" />
              </a>

              <a
                href="#comparison-matrix"
                onClick={(e) => {
                  e.preventDefault()
                  document.getElementById('comparison-matrix')?.scrollIntoView({ behavior: 'smooth' })
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white/80 hover:text-white transition-colors"
              >
                <span>{sprintf( __( 'Compare all %d features', 'codeclove-school-management' ), TOTAL_COMPARISON_FEATURES )}</span>
                <ArrowRight size={14} />
              </a>
            </div>

            {/* Trust Reassurance */}
            <div className="flex items-center gap-2 text-xs text-white/85">
              <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
              <span>{__( '14-day technical-issue refund policy (48 business hours to fix; change of mind excluded) · $0 Free Core & Demo', 'codeclove-school-management' )}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Highlights Cards ─────────────────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-3">
          <div>
            <h2 className="text-xl font-bold text-text">
              {__( 'Pro Modules at a Glance', 'codeclove-school-management' )}
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              {__( 'Automate fee collection, class scheduling, parent communication, and session rollovers.', 'codeclove-school-management' )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map((feat) => {
            const Icon = feat.icon
            const isTargeted = highlightedFeature === feat.id

            return (
              <div
                key={feat.id}
                id={`feature-${feat.id}`}
                className={`relative flex flex-col justify-between p-4 sm:p-5 rounded-xl border transition-all duration-300 bg-bg-elevated ${
                  isTargeted
                    ? 'border-brand ring-2 ring-brand/30 shadow-xl shadow-brand/10 -translate-y-1'
                    : 'border-border hover:border-brand/40 hover:shadow-sm'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="w-8 h-8 rounded-lg bg-brand/10 text-brand flex items-center justify-center">
                      <Icon size={18} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isTargeted && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-extrabold uppercase tracking-wider bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 animate-pulse">
                          <Sparkles size={11} className="text-amber-500 fill-amber-500" />
                          {__( 'Requested', 'codeclove-school-management' )}
                        </span>
                      )}
                      <span className="text-2xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand/10 text-brand">
                        {feat.badge}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-text leading-snug">{feat.title}</h3>
                    <p className="text-xs text-text-muted mt-1 leading-relaxed">{feat.description}</p>
                  </div>

                  <ul className="space-y-1.5 pt-2.5 border-t border-border/60">
                    {feat.perks.map((perk, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-text-subtle">
                        <CheckCircle2 size={13} className="text-emerald-500 shrink-0 mt-0.5" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 mt-3 border-t border-border/50">
                  <a
                    href={`${proUrl}&feature=${feat.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 text-xs font-bold transition-all ${
                      isTargeted
                        ? 'px-3 py-1.5 rounded-lg bg-brand text-white hover:bg-brand-strong shadow-sm'
                        : 'text-brand hover:text-brand-strong'
                    }`}
                  >
                    <span>{isTargeted ? __( 'Unlock This Feature Now', 'codeclove-school-management' ) : __( 'Unlock in Pro', 'codeclove-school-management' )}</span>
                    <ArrowRight size={13} />
                  </a>
                </div>
              </div>
            )
          })}
        </div>

        {/* Priority Updates & Direct Support Full-Width Trust Card */}
        <div
          id="feature-priority_updates"
          className={`p-4 sm:p-5 rounded-xl border transition-all duration-200 bg-bg-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            highlightedFeature === 'priority_updates'
              ? 'border-brand ring-2 ring-brand/20 shadow-md'
              : 'border-border hover:border-brand/40 hover:shadow-sm'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-text">
                  {__( 'Priority Updates & Direct Helpdesk Support', 'codeclove-school-management' )}
                </h3>
                <span className="text-2xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  {__( 'Official License', 'codeclove-school-management' )}
                </span>
              </div>
              <p className="text-xs text-text-muted mt-1 leading-relaxed">
                {__( 'One-click in-dashboard updates, direct email support from core developers, and 14-day technical-issue refund policy (48 business hours to fix; change of mind excluded). Try Free Core or the live demo at $0 first.', 'codeclove-school-management' )}
              </p>
            </div>
          </div>

          <a
            href={`${proUrl}&feature=priority_updates`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:text-brand-strong transition-colors shrink-0 self-start sm:self-center"
          >
            <span>{__( 'Unlock in Pro', 'codeclove-school-management' )}</span>
            <ArrowRight size={13} />
          </a>
        </div>
      </div>

      {/* ─── Comparison Matrix ─────────────────────────────────────────────────── */}
      <div id="comparison-matrix" className="space-y-4 pt-4">
        <div className="text-center max-w-xl mx-auto space-y-1">
          <h2 className="text-xl font-bold text-text">
            {__( 'Compare Free vs Pro Editions', 'codeclove-school-management' )}
          </h2>
          <p className="text-xs text-text-muted">
            {__( 'See exactly what is included in each version.', 'codeclove-school-management' )}
          </p>
        </div>

        <div className="border border-border rounded-xl overflow-hidden bg-bg-elevated shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-bg-surface border-b border-border">
                  <th className="py-3 px-4 font-bold text-text">{__( 'Core Feature', 'codeclove-school-management' )}</th>
                  <th className="py-3 px-4 font-bold text-text w-36 text-center">{__( 'Free Edition', 'codeclove-school-management' )}</th>
                  <th className="py-3 px-4 font-bold text-brand w-36 text-center bg-brand/5">{__( 'Pro Edition', 'codeclove-school-management' )}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {COMPARISON_GROUPS.map((group) => (
                  <Fragment key={group.title}>
                    <tr className="bg-bg-surface/70">
                      <td
                        colSpan={3}
                        className="py-2 px-4 text-2xs font-bold uppercase tracking-wider text-text-muted"
                      >
                        {group.title}
                      </td>
                    </tr>
                    {group.rows.map(({ label, free, pro, featureKey }) => {
                      const isRowTargeted = Boolean(featureKey && featureKey === highlightedFeature)

                      return (
                        <tr
                          key={label}
                          className={`transition-colors ${
                            isRowTargeted
                              ? 'bg-amber-500/10 font-bold border-l-4 border-l-amber-500'
                              : ''
                          }`}
                        >
                          <td className="py-3 px-4 font-medium text-text">
                            <div className="flex items-center gap-2">
                              <span>{label}</span>
                              {isRowTargeted && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-extrabold uppercase tracking-wider bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                                  <Sparkles size={10} className="text-amber-500 fill-amber-500" />
                                  <span>{__( 'Requested Feature', 'codeclove-school-management' )}</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {free ? <CheckCircle2 size={16} className="text-emerald-500 mx-auto" /> : <XCircle size={16} className="text-text-muted/40 mx-auto" />}
                          </td>
                          <td className={`py-3 px-4 text-center ${isRowTargeted ? 'bg-amber-500/15' : 'bg-brand/5'}`}>
                            {pro ? <CheckCircle2 size={16} className="text-emerald-500 mx-auto" /> : <XCircle size={16} className="text-text-muted/40 mx-auto" />}
                          </td>
                        </tr>
                      )
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ─── Upgrade Call to Action ───────────────────────────────────────────── */}
      <div className="bg-bg-elevated border border-border rounded-xl p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
        <div className="space-y-2 text-center md:text-left">
          <div className="flex items-center justify-center md:justify-start gap-2">
            <Award className="text-amber-500" size={20} />
            <h3 className="text-lg font-bold text-text">{__( 'Ready to upgrade to Pro?', 'codeclove-school-management' )}</h3>
          </div>
          <p className="text-xs text-text-muted max-w-lg">
            {__( 'Install Pro directly onto your WordPress site. All your current students, sessions, staff, and attendance logs are automatically preserved with 100% compatibility.', 'codeclove-school-management' )}
          </p>
          <p className="text-xs text-text-muted max-w-lg">
            {__( 'Founder LTD terms: first 25 founder LTDs · 1 yr priority support · future cloud push/SMS/WhatsApp billed separately.', 'codeclove-school-management' )}
          </p>
        </div>

        <a
          href={proUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold bg-brand text-white hover:bg-brand-strong transition-all duration-150 shadow-md hover:shadow-lg active:scale-95 flex-shrink-0"
        >
          <span>{__( 'Get Pro Now', 'codeclove-school-management' )}</span>
          <ExternalLink size={15} className="text-white" />
        </a>
      </div>

      {/* ─── Frequently Asked Questions ───────────────────────────────────────── */}
      <div className="space-y-4 pt-4">
        <div className="flex items-center gap-2">
          <HelpCircle size={18} className="text-brand" />
          <h3 className="text-base font-bold text-text">{__( 'Upgrade FAQ', 'codeclove-school-management' )}</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-border bg-bg-elevated space-y-1.5">
            <h4 className="text-xs font-bold text-text">{__( 'Will I lose any existing data when upgrading to Pro?', 'codeclove-school-management' )}</h4>
            <p className="text-xs text-text-muted leading-relaxed">
              {__( 'No. Pro uses the exact same database tables. When you activate Pro, all your students, classes, invoices, and attendance logs carry over automatically with zero data migration needed.', 'codeclove-school-management' )}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-border bg-bg-elevated space-y-1.5">
            <h4 className="text-xs font-bold text-text">{__( 'How do I activate Pro after purchasing?', 'codeclove-school-management' )}</h4>
            <p className="text-xs text-text-muted leading-relaxed">
              {__( 'After purchase on CodeClove, download the Pro plugin zip from your account, upload it in Plugins → Add New, activate it, and enter your license key.', 'codeclove-school-management' )}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
