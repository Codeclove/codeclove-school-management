import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import type { CodeCloveSettings, ShortcodePagesOverview } from '@/api/settings'
import type { DemoDataStatus } from '@/api/demo-data'
import type { DashboardStats } from '@/api/dashboard'

let mockSettings: Partial<CodeCloveSettings> = {
  school: {
    name: 'Oakridge Academy',
    email: 'office@oakridge.edu',
    phone: '',
    address: '',
    logo: '',
    code: '',
    signature: '',
    website: '',
  },
  education_system: {
    preset: 'US',
    preset_name: 'United States (K–12)',
    academic_year_start_month: 9,
    academic_year_end_month: 6,
    default_academic_units: ['Pre-K', 'Kindergarten', 'Grade 1'],
    default_groups_per_unit: ['Homeroom A', 'Homeroom B'],
    default_number_terms: 2,
    auto_create_terms: true,
    weekends: [0, 6],
  } as unknown as CodeCloveSettings['education_system'],
  localization: {
    language: 'site_default',
    currency: 'USD',
    currency_symbol: '$',
    currency_position: 'before',
    decimal_separator: '.',
    thousand_separator: ',',
    decimals: 2,
    date_format: 'M j, Y',
    time_format: 'g:i a',
    week_start_day: 0,
    timezone: 'America/New_York',
    rtl: false,
  } as unknown as CodeCloveSettings['localization'],
  onboarding: {
    status: 'pending',
    completed_at: null,
  },
}

let mockPagesOverview: ShortcodePagesOverview | undefined = {
  items: [],
  can_publish: true,
} as unknown as ShortcodePagesOverview

let mockDemoStatus: DemoDataStatus = {
  imported: false,
  prompt_dismissed: false,
  student_count: 0,
  session_count: 0,
  should_show_prompt: false,
  has_demo_data: false,
}

let mockDashboardStats: Partial<DashboardStats> = {
  total_students: 0,
  user_role: 'Administrator',
  setup_checklist: {
    preset: true,
    session: true,
    units: false,
    roles: false,
    admission: false,
  },
  recent_events: [],
}

let mockPermissions = {
  isAdmin: true,
  can: (_perm: string) => true,
}

let mockSessions: Array<{
  id: number
  name: string
  start_date?: string
  end_date?: string
  is_current?: boolean
  terms_count?: number
}> = []

const mockUpdateSettingsAsync = vi.fn()
const mockApplyPresetAsync = vi.fn()
const mockCreateSessionAsync = vi.fn()
const mockCreatePagesAsync = vi.fn()

vi.mock('@/api/settings', () => ({
  useSettings: () => ({ data: mockSettings, isLoading: false }),
  usePresets: () => ({ data: {}, isLoading: false }),
  useShortcodePages: () => ({ data: mockPagesOverview, isLoading: false }),
  useUpdateSettings: () => ({ mutateAsync: mockUpdateSettingsAsync, isPending: false }),
  useApplyPreset: () => ({ mutateAsync: mockApplyPresetAsync, isPending: false }),
  useCreateShortcodePages: () => ({ mutateAsync: mockCreatePagesAsync, isPending: false }),
  useApiHealth: () => ({ data: null, isLoading: false, refetch: vi.fn() }),
  useTrashStats: () => ({ data: { total: 0, counts: {} }, isLoading: false }),
  usePurgeTrash: () => ({ mutateAsync: vi.fn(), isPending: false }),
  clearSettingsCache: vi.fn(),
  resetAndSeedDatabase: vi.fn(),
}))

vi.mock('@/api/academics', () => ({
  useSessions: () => ({ data: { data: mockSessions }, isLoading: false }),
  useCreateSession: () => ({ mutateAsync: mockCreateSessionAsync, isPending: false }),
}))

vi.mock('@/api/demo-data', () => ({
  useDemoDataStatus: () => ({ data: mockDemoStatus, isLoading: false }),
  importDemoData: vi.fn(),
  clearDemoData: vi.fn(),
  dismissDemoDataPrompt: vi.fn(),
}))

vi.mock('@/api/dashboard', () => ({
  useDashboardStats: () => ({
    data: mockDashboardStats,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))

vi.mock('@/lib/permissions', () => ({
  usePermissions: () => mockPermissions,
}))

vi.mock('@/lib/session-context', () => ({
  useSession: () => ({ session: { id: 1, label: '2026–2027', status: 'active' } }),
}))

vi.mock('@/lib/labels', () => ({
  useLabels: () => ({
    getLabel: (_key: string, plural?: boolean, fallback?: string) =>
      fallback || (plural ? 'Items' : 'Item'),
  }),
}))

vi.mock('@/lib/formatter', () => ({
  useFormatter: () => ({
    formatDate: () => 'Dec 8, 2026',
    formatCurrency: (v: number) => `$${v}`,
    formatNumber: (v: number) => String(v),
  }),
}))

vi.mock('@/lib/toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

vi.mock('@/lib/confirm', () => ({
  useConfirm: () => vi.fn(async () => true),
}))

vi.mock('@/lib/feedback-context', () => ({
  useFeedbackModal: () => ({ openFeedback: vi.fn() }),
}))

import SetupWizardPage from '@/modules/onboarding/SetupWizardPage'
import {
  DRAFT_STORAGE_KEY,
  PRESET_BLUEPRINTS,
  buildInitialDraft,
  clearStoredDraft,
  executeWizardCommit,
  getSelectedShortcodeKeys,
  readStoredDraft,
  resolveGroupsForScope,
  resolveUnitsForScope,
  validateWizardStep1,
  validateWizardStep3,
  writeSetupWelcome,
  type WizardCommitState,
} from '@/modules/onboarding/wizard-utils'
import DashboardPage from '@/modules/dashboard/DashboardPage'
import { SystemTab } from '@/modules/settings/tabs/SystemTab'

function createStorageMock() {
  const store = new Map<string, string>()
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v))
    },
    removeItem: (k: string) => {
      store.delete(k)
    },
    clear: () => store.clear(),
  }
}

function SystemTabWrapper({ settings }: { settings: CodeCloveSettings }) {
  const { control, register } = useForm<CodeCloveSettings>({ defaultValues: settings })
  return <SystemTab settings={settings} control={control} register={register} />
}

describe('Setup Wizard & Onboarding States', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    vi.clearAllMocks()
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    const sessionStore = createStorageMock()
    const localStore = createStorageMock()
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: sessionStore,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStore,
      configurable: true,
      writable: true,
    })

    mockPermissions = {
      isAdmin: true,
      can: () => true,
    }
    mockSessions = []
    mockDemoStatus = {
      imported: false,
      prompt_dismissed: false,
      student_count: 0,
      session_count: 0,
      should_show_prompt: false,
      has_demo_data: false,
    }
    mockPagesOverview = {
      items: [],
      can_publish: true,
    } as unknown as ShortcodePagesOverview
    mockSettings = {
      ...mockSettings,
      onboarding: { status: 'pending', completed_at: null },
    }
    mockDashboardStats = {
      total_students: 0,
      user_role: 'Administrator',
      setup_checklist: {
        preset: true,
        session: true,
        units: false,
        roles: false,
        admission: false,
      },
      recent_events: [],
    }

    globalThis.window = {
      CodeCloveConfig: {
        isPro: false,
        isPaid: false,
        isDemo: false,
        adminUrl: 'http://example.com/wp-admin/admin.php?page=codeclove',
        preset: 'US',
        currentUser: { id: 1, name: 'Admin', email: 'admin@school.edu', avatar: '', isAdmin: true },
        permissions: ['*'],
        school: { name: 'Oakridge Academy', logo: '' },
        localization: { currency: 'USD' },
        onboarding: { status: 'pending', needsSetup: true },
      },
    } as unknown as Window & typeof globalThis
  })

  describe('Preset Blueprints & Class Scope Resolution', () => {
    it('aligns IN, US, and GB academic cycles and currencies accurately', () => {
      expect(PRESET_BLUEPRINTS.IN.startMonth).toBe(4)
      expect(PRESET_BLUEPRINTS.IN.endMonth).toBe(3)
      expect(PRESET_BLUEPRINTS.IN.currency).toBe('INR')

      expect(PRESET_BLUEPRINTS.US.startMonth).toBe(9)
      expect(PRESET_BLUEPRINTS.US.endMonth).toBe(6)
      expect(PRESET_BLUEPRINTS.US.currency).toBe('USD')

      expect(PRESET_BLUEPRINTS.GB.startMonth).toBe(9)
      expect(PRESET_BLUEPRINTS.GB.endMonth).toBe(7)
      expect(PRESET_BLUEPRINTS.GB.currency).toBe('GBP')
    })

    it('resolves all, primary, secondary, and none class-scope subsets cleanly', () => {
      expect(resolveUnitsForScope('IN', 'all', [])).toEqual(PRESET_BLUEPRINTS.IN.allUnits)
      expect(resolveUnitsForScope('IN', 'primary', [])).toEqual([
        'Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5',
      ])
      expect(resolveUnitsForScope('IN', 'secondary', [])).toEqual([
        'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12',
      ])
      expect(resolveUnitsForScope('IN', 'none', [])).toEqual([])
      expect(resolveGroupsForScope('IN', 'none', ['A', 'B'])).toEqual([])
      expect(resolveGroupsForScope('US', 'all', [])).toEqual(['Homeroom A', 'Homeroom B'])
      expect(resolveUnitsForScope('CUSTOM', 'custom', ['Foundation', 'Honors'])).toEqual(['Foundation', 'Honors'])
      expect(resolveUnitsForScope('CUSTOM', 'none', ['Foundation', 'Honors'])).toEqual([])
    })
  })

  describe('Validation, Shortcode Defaults, and Draft Persistence', () => {
    it('validates Step 1 school identity and Step 3 academic year bounds', () => {
      const s1Err = validateWizardStep1({ schoolName: '  ', schoolEmail: 'not-an-email' })
      expect(s1Err.schoolName).toBeTruthy()
      expect(s1Err.schoolEmail).toBeTruthy()
      expect(validateWizardStep1({ schoolName: 'Riverdale High', schoolEmail: 'info@riverdale.edu' })).toEqual({})

      const s3Err = validateWizardStep3(
        {
          sessionMode: 'create',
          sessionName: 'A',
          sessionStartDate: '2026-09-01',
          sessionEndDate: '2026-08-15',
        },
        false
      )
      expect(s3Err.sessionName).toBeTruthy()
      expect(s3Err.sessionEndDate).toBeTruthy()

      expect(
        validateWizardStep3(
          {
            sessionMode: 'existing',
            sessionName: '',
            sessionStartDate: '',
            sessionEndDate: '',
          },
          true
        )
      ).toEqual({})
    })

    it('defaults Portal + Admissions ON, Careers OFF, and derives selected shortcode keys', () => {
      const initial = buildInitialDraft('US', 'Oakridge', 'admin@oakridge.edu', '', 'USD')
      expect(initial.bundlePortal).toBe(true)
      expect(initial.bundleAdmissions).toBe(true)
      expect(initial.bundleCareers).toBe(false)
      expect(initial.pageStatus).toBe('publish')
      expect(initial.preserveSiteLocale).toBe(true)

      expect(getSelectedShortcodeKeys(initial)).toEqual([
        'portal',
        'inquiry_form',
        'admission_form',
        'application_status',
      ])
      expect(
        getSelectedShortcodeKeys({ bundlePortal: false, bundleAdmissions: false, bundleCareers: true })
      ).toEqual(['staff_application_form', 'staff_application_status'])

      const nextCycle = buildInitialDraft('IN', 'Lotus', 'info@lotus.edu', '', 'INR', {
        start_date: '2026-04-01',
        end_date: '2027-03-31',
      })
      expect(nextCycle.sessionName).toBe('2027–2028')
      expect(nextCycle.sessionStartDate).toBe('2027-04-01')
      expect(nextCycle.sessionEndDate).toBe('2028-03-31')
    })

    it('buffers and restores wizard progress in sessionStorage across refreshes', () => {
      sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ step: 3, schoolName: 'Buffered School', presetCode: 'GB', classScope: 'primary' })
      )

      const restored = readStoredDraft()
      expect(restored?.step).toBe(3)
      expect(restored?.schoolName).toBe('Buffered School')
      expect(restored?.presetCode).toBe('GB')
      expect(restored?.classScope).toBe('primary')

      clearStoredDraft()
      expect(readStoredDraft()).toBeNull()
    })
  })

  describe('Wizard Commit Orchestration & Guards', () => {
    it('commits preset (preserve_locale), currency-only localization, current session, and pages idempotently', async () => {
      const draft = buildInitialDraft('IN', 'Lotus Public School', 'principal@lotus.edu', '', 'INR')
      const commit: WizardCommitState = {
        presetApplied: false,
        settingsSaved: false,
        createdSessionId: null,
        pagesCreated: false,
      }

      const applyPreset = vi.fn(async () => ({}))
      const updateSettings = vi.fn(async () => mockSettings as CodeCloveSettings)
      const createSession = vi.fn(async () => ({ id: 42, name: draft.sessionName }))
      const createShortcodePages = vi.fn(async () => ({}))

      await executeWizardCommit({
        draft,
        existingSchool: mockSettings.school,
        activeUnits: PRESET_BLUEPRINTS.IN.primaryUnits,
        activeGroups: PRESET_BLUEPRINTS.IN.defaultGroups,
        effectiveTermsCount: 3,
        canPublishPages: true,
        commit,
        deps: { applyPreset, updateSettings, createSession, createShortcodePages },
      })

      expect(applyPreset).toHaveBeenCalledWith({
        code: 'IN',
        mode: 'replace_defaults',
        preserve_locale: true,
      })
      expect(updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          localization: { currency: 'INR' },
          onboarding: expect.objectContaining({ status: 'completed' }),
        })
      )
      expect(createSession).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'active',
          is_current: true,
          use_default_units: true,
        })
      )
      expect(createShortcodePages).toHaveBeenCalledWith({
        keys: ['portal', 'inquiry_form', 'admission_form', 'application_status'],
        status: 'publish',
      })
    })

    it('skips page creation when publish_pages capability is absent and retries failed steps idempotently', async () => {
      const draft = buildInitialDraft('US', 'Summit Prep', 'hello@summit.edu', '', 'USD')
      const commit: WizardCommitState = {
        presetApplied: false,
        settingsSaved: false,
        createdSessionId: null,
        pagesCreated: false,
      }

      const applyPreset = vi.fn(async () => ({}))
      const updateSettings = vi.fn(async () => mockSettings as CodeCloveSettings)
      const createSession = vi
        .fn()
        .mockRejectedValueOnce(new Error('Temporary network timeout'))
        .mockResolvedValueOnce({ id: 77, name: draft.sessionName })
      const createShortcodePages = vi.fn(async () => ({}))

      await expect(
        executeWizardCommit({
          draft,
          existingSchool: mockSettings.school,
          activeUnits: [],
          activeGroups: [],
          effectiveTermsCount: 2,
          canPublishPages: false,
          commit,
          deps: { applyPreset, updateSettings, createSession, createShortcodePages },
        })
      ).rejects.toThrow('Temporary network timeout')

      expect(commit.presetApplied).toBe(true)
      expect(commit.settingsSaved).toBe(true)
      expect(commit.createdSessionId).toBeNull()

      // Retry should not re-apply preset or re-save settings, and must still respect canPublishPages: false.
      await executeWizardCommit({
        draft,
        existingSchool: mockSettings.school,
        activeUnits: [],
        activeGroups: [],
        effectiveTermsCount: 2,
        canPublishPages: false,
        commit,
        deps: { applyPreset, updateSettings, createSession, createShortcodePages },
      })

      expect(applyPreset).toHaveBeenCalledTimes(1)
      expect(updateSettings).toHaveBeenCalledTimes(1)
      expect(createSession).toHaveBeenCalledTimes(2)
      expect(createShortcodePages).not.toHaveBeenCalled()
    })

    it('resets indian number_format when currency overrides away from INR and preserves preset months when keeping existing session', async () => {
      const draft = buildInitialDraft('IN', 'Global Intl', 'hi@global.edu', '', 'USD')
      draft.sessionMode = 'existing'
      draft.sessionStartDate = '2026-01-01'
      draft.sessionEndDate = '2026-12-31'

      const commit: WizardCommitState = {
        presetApplied: false,
        settingsSaved: false,
        createdSessionId: null,
        pagesCreated: false,
      }

      const applyPreset = vi.fn(async () => ({}))
      const updateSettings = vi.fn(async () => mockSettings as CodeCloveSettings)
      const createSession = vi.fn(async () => ({ id: 99, name: 'unused' }))
      const createShortcodePages = vi.fn(async () => ({}))

      await executeWizardCommit({
        draft,
        existingSchool: mockSettings.school,
        activeUnits: PRESET_BLUEPRINTS.IN.primaryUnits,
        activeGroups: PRESET_BLUEPRINTS.IN.defaultGroups,
        effectiveTermsCount: 3,
        canPublishPages: true,
        commit,
        deps: { applyPreset, updateSettings, createSession, createShortcodePages },
      })

      expect(updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          education_system: expect.objectContaining({
            academic_year_start_month: 4,
            academic_year_end_month: 3,
          }),
          localization: { currency: 'USD', number_format: 'standard' },
        })
      )
      expect(createSession).not.toHaveBeenCalled()
    })
  })

  describe('Wizard & Dashboard SSR Rendering', () => {
    it('renders Step 1 with Skip action, Demo Data escape hatch, and active step indicator', () => {
      const html = renderToString(
        <MemoryRouter initialEntries={['/setup']}>
          <QueryClientProvider client={queryClient}>
            <SetupWizardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(html).toContain('overflow-y-auto')
      expect(html).toContain('CodeClove School Management')
      expect(html).not.toContain('CodeClove Setup')
      expect(html).not.toContain('my-auto')
      expect(html).toContain('md:min-h-[580px]')
      expect(html).toContain('bg-brand-dim')
      expect(html).toContain('bg-bg-surface')
      expect(html).not.toContain('bg-bg-overlay')
      expect(html).not.toContain('bg-text')
      expect(html).not.toContain('border-text')
      expect(html).toContain('aria-current="step"')
      expect(html).toContain('Skip setup for now')
      expect(html).toContain('Explore with Sample Data')
      expect(html).toContain('Name, contact email, and crest')
      expect(html).toContain('Step 1 of 4')
      expect(html).toContain('>Continue<')
      expect(html).not.toContain('Updates live')
      expect(html).not.toContain('INV-2026-0142')
      expect(html).not.toContain('Save &amp; Continue')
      expect(html).not.toContain('>Back<')
    })

    it('restores buffered Step 2 UI from sessionStorage and shows Back + Keep WP Locale', () => {
      sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ step: 2, presetCode: 'US', classScope: 'primary' })
      )

      const html = renderToString(
        <MemoryRouter initialEntries={['/setup']}>
          <QueryClientProvider client={queryClient}>
            <SetupWizardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(html).toContain('Choose how your school is organized')
      expect(html).toContain('Classes, schedule, and currency')
      expect(html).toContain('border-brand bg-brand-dim')
      expect(html).not.toContain('bg-bg-overlay')
      expect(html).not.toContain('border-text')
      expect(html).toContain('Next step will prepare 7 grades')
      expect(html).toContain('All grades (14)')
      expect(html).toContain('Keep my WordPress site timezone, language, and date format unchanged')
      expect(html).toContain('Back')
    })

    it('renders existing session summary on Step 3 and linked page badge on Step 4', () => {
      mockSessions = [
        {
          id: 1,
          name: '2026–2027',
          start_date: '2026-04-01',
          end_date: '2027-03-31',
          is_current: true,
          terms_count: 3,
        },
      ]
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ step: 3, sessionMode: 'existing' }))

      const step3ExistingHtml = renderToString(
        <MemoryRouter initialEntries={['/setup']}>
          <QueryClientProvider client={queryClient}>
            <SetupWizardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )
      expect(step3ExistingHtml).toContain('Current Active Year')
      expect(step3ExistingHtml).toContain('3 terms configured')

      mockPagesOverview = {
        can_publish: true,
        items: [
          {
            key: 'portal',
            section: 'portal',
            linked_page: { id: 12, title: 'Portal', slug: 'student-portal', status: 'publish', permalink: '' },
          },
        ],
      } as unknown as ShortcodePagesOverview
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ step: 4 }))

      const step4Html = renderToString(
        <MemoryRouter initialEntries={['/setup']}>
          <QueryClientProvider client={queryClient}>
            <SetupWizardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )
      expect(step4Html).toContain('Linked (/student-portal/)')
      expect(step4Html).toContain('normal-case')
    })

    it('renders CUSTOM preset options on Step 2 and pluralizes Step 3 existing sessions', () => {
      sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ step: 2, presetCode: 'CUSTOM', customStartMonth: 9, customEndMonth: 6, customTermsCount: 2 })
      )

      const customHtml = renderToString(
        <MemoryRouter initialEntries={['/setup']}>
          <QueryClientProvider client={queryClient}>
            <SetupWizardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(customHtml).toContain('Year Start Month')
      expect(customHtml).toContain('Terms Per Year')

      mockSessions = [
        { id: 1, name: '2026–2027' },
        { id: 2, name: '2025–2026' },
      ]
      sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ step: 3, sessionMode: 'create', sessionStartDate: '2026-04-01', sessionEndDate: '2027-03-31' })
      )

      const step3Html = renderToString(
        <MemoryRouter initialEntries={['/setup']}>
          <QueryClientProvider client={queryClient}>
            <SetupWizardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(step3Html).toContain('Found 2 existing sessions (current: 2026–2027).')
      expect(step3Html).toContain('What will be created automatically')
      expect(step3Html).toContain('Dec 8, 2026 → Dec 8, 2026')
    })

    it('shows WordPress permission alert on Step 4 when publish_pages capability is false', () => {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ step: 4 }))
      mockPagesOverview = { items: [], can_publish: false } as unknown as ShortcodePagesOverview

      const html = renderToString(
        <MemoryRouter initialEntries={['/setup']}>
          <QueryClientProvider client={queryClient}>
            <SetupWizardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(html).toContain('WordPress page publishing permission required')
      expect(html).toContain('Portal and admission forms')
      expect(html).not.toContain('Online Admissions &amp; Status Tracker')
      expect(html).toContain('Finish Setup')
    })

    it('renders Exit to Dashboard instead of Skip setup when reconfiguring completed onboarding', () => {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ step: 4, bundlePortal: true }))
      mockSettings = {
        ...mockSettings,
        onboarding: { status: 'completed', completed_at: '2026-12-08T10:00:00Z' },
      }

      const html = renderToString(
        <MemoryRouter initialEntries={['/setup']}>
          <QueryClientProvider client={queryClient}>
            <SetupWizardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(html).toContain('Exit to Dashboard')
      expect(html).not.toContain('Skip setup for now')
      expect(html).toContain('Publish immediately')
    })

    it('renders Clear Sample Data guard inside wizard when demo data is already active', () => {
      mockDemoStatus = { ...mockDemoStatus, imported: true, student_count: 10, session_count: 1 }

      const html = renderToString(
        <MemoryRouter initialEntries={['/setup']}>
          <QueryClientProvider client={queryClient}>
            <SetupWizardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(html).toContain('Sample school data is currently active')
      expect(html).toContain('Clear Sample Data')
    })

    it('renders Dashboard Outcome A cleanly (completed onboarding, 0 students)', () => {
      mockSettings = {
        ...mockSettings,
        onboarding: { status: 'completed', completed_at: '2026-12-08T10:00:00Z' },
      }
      window.CodeCloveConfig!.onboarding = { status: 'completed', needsSetup: false }
      mockDashboardStats = {
        ...mockDashboardStats,
        admissions_trend: [{ label: '2026-12-08', count: 0 }],
        finance_trend: [{ label: '2026-12-08', billed: 0, collected: 0 }],
      }
      writeSetupWelcome({
        schoolName: 'Oakridge Academy',
        sessionLabel: '2026–2027',
        unitsCount: 15,
        pagesCount: 4,
      })

      const html = renderToString(
        <MemoryRouter initialEntries={['/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <DashboardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(html).toContain('Setup complete — your school is ready')
      expect(html).toContain('Oakridge Academy is configured for 2026–2027 with 15')
      expect(html).toContain('and 4 public pages')
      expect(html).toContain('Ready for Enrollment')
      expect(html).not.toContain('Live Operations')
      expect(html).not.toContain('Fee Collection')
      expect(html).not.toContain('Admission Applications Trend')
      expect(html).toContain('Your school workspace is ready')
      expect(html).toContain('Enroll First Student')
      expect(html).toContain('Import Students from CSV')
      expect(html).toContain('Set up Fee Types')
      expect(html).toContain('Configure Staff &amp; Roles')
      expect(html).not.toContain('Explore CodeClove with Sample Data')
      expect(html).not.toContain('Import Demo Data')
      expect(html).not.toContain('setup steps complete')
      expect(html).not.toContain('80%')
      expect(html).not.toContain("Today&#x27;s Attendance")
    })

    it('renders Live Operations plus post-setup confirmation when students already exist', () => {
      mockSettings = {
        ...mockSettings,
        onboarding: { status: 'completed', completed_at: '2026-12-08T10:00:00Z' },
      }
      window.CodeCloveConfig!.onboarding = { status: 'completed', needsSetup: false }
      mockDashboardStats = {
        ...mockDashboardStats,
        total_students: 12,
        has_any_students: true,
        admissions_trend: [{ label: '2026-12-08', count: 2 }],
        finance_trend: [{ label: '2026-12-08', billed: 1000, collected: 500 }],
      }
      writeSetupWelcome({
        schoolName: 'Oakridge Academy',
        sessionLabel: '2026–2027',
        unitsCount: 15,
        pagesCount: 4,
      })

      const html = renderToString(
        <MemoryRouter initialEntries={['/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <DashboardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(html).toContain('Setup complete — your school is ready')
      expect(html).toContain('Live Operations')
      expect(html).not.toContain('Ready for Enrollment')
      expect(html).not.toContain('Your school workspace is ready')
      expect(html).toContain('Enrolled Students')
      expect(html).toContain("Today&#x27;s Attendance")
      expect(html).toContain('Fee Collection')
    })

    it('offers Roll Over Existing Students when new session is empty but prior students exist', () => {
      mockSettings = {
        ...mockSettings,
        onboarding: { status: 'completed', completed_at: '2026-12-08T10:00:00Z' },
      }
      window.CodeCloveConfig!.onboarding = { status: 'completed', needsSetup: false }
      window.CodeCloveConfig!.isPro = true
      mockDashboardStats = {
        ...mockDashboardStats,
        total_students: 0,
        has_any_students: true,
      }

      const html = renderToString(
        <MemoryRouter initialEntries={['/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <DashboardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(html).toContain('Your school workspace is ready')
      expect(html).toContain('Roll Over Existing Students')
      expect(html).toContain('Enroll Student')
      expect(html).toContain('Import Students from CSV')
      expect(html).not.toContain('Enroll First Student')
    })

    it('uses Free branding in SetupWizardPage and hides Pro Rollover on Free Dashboard', () => {
      window.CodeCloveConfig!.isPro = false
      const wizardHtml = renderToString(
        <MemoryRouter initialEntries={['/setup']}>
          <QueryClientProvider client={queryClient}>
            <SetupWizardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )
      expect(wizardHtml).toContain('CodeClove School Management')
      expect(wizardHtml).not.toContain('CodeClove School Management Pro')

      mockSettings = {
        ...mockSettings,
        onboarding: { status: 'completed', completed_at: '2026-12-08T10:00:00Z' },
      }
      window.CodeCloveConfig!.onboarding = { status: 'completed', needsSetup: false }
      mockDashboardStats = {
        ...mockDashboardStats,
        total_students: 0,
        has_any_students: true,
      }

      const dashHtml = renderToString(
        <MemoryRouter initialEntries={['/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <DashboardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )
      expect(dashHtml).toContain('Enroll Student')
      expect(dashHtml).toContain('Import Students from CSV')
      expect(dashHtml).not.toContain('Roll Over Existing Students')
    })

    it('renders Dashboard Outcome B with one unified Launchpad Card when skipped and no session', () => {
      mockSettings = {
        ...mockSettings,
        onboarding: { status: 'skipped', completed_at: null },
      }
      window.CodeCloveConfig!.onboarding = { status: 'skipped', needsSetup: false }
      mockDashboardStats = {
        ...mockDashboardStats,
        total_students: 0,
        setup_checklist: {
          preset: false,
          session: false,
          units: false,
          roles: false,
          admission: false,
        },
      }

      const html = renderToString(
        <MemoryRouter initialEntries={['/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <DashboardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(html).toContain('Finish setting up your school')
      expect(html).toContain('Resume Setup Wizard')
      expect(html).toContain('Explore with Sample Data')
      expect(html).not.toContain('setup steps complete')
    })

    it('renders Dashboard Outcome C (demo data active) without setup banner or demo hero', () => {
      mockDemoStatus = { ...mockDemoStatus, imported: true, prompt_dismissed: false }
      window.CodeCloveConfig!.onboarding = { status: 'pending', needsSetup: false }

      const html = renderToString(
        <MemoryRouter initialEntries={['/dashboard']}>
          <QueryClientProvider client={queryClient}>
            <DashboardPage />
          </QueryClientProvider>
        </MemoryRouter>
      )

      expect(html).toContain('Sample School Records Active')
      expect(html).not.toContain('setup steps complete')
      expect(html).not.toContain('Explore CodeClove with Sample Data')
    })

    it('renders Launch Setup Wizard button in SystemTab only for authorized settings managers', () => {
      const adminHtml = renderToString(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <SystemTabWrapper settings={mockSettings as CodeCloveSettings} />
          </QueryClientProvider>
        </MemoryRouter>
      )
      expect(adminHtml).toContain('Launch Setup Wizard')

      mockPermissions = { isAdmin: false, can: () => false }
      const limitedHtml = renderToString(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <SystemTabWrapper settings={mockSettings as CodeCloveSettings} />
          </QueryClientProvider>
        </MemoryRouter>
      )
      expect(limitedHtml).not.toContain('Launch Setup Wizard')
    })
  })
})
