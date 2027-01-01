/**
 * TanStack Query hooks for the Settings and Presets API.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api-client'
import { queryKeys } from '@/api/query-keys'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SchoolSettings {
  name: string
  code: string
  logo: string
  signature: string
  email: string
  phone: string
  website: string
  address: string
}

export interface EducationSystemSettings {
  preset: string | null
  preset_name: string | null
  preset_version: string | null
  customized: boolean
  academic_year_start_month: number
  academic_year_end_month: number
  default_number_terms: number
  grading_default: string
  default_academic_units: string[]
  default_groups_per_unit: string[]
  new_session_classes_creation?: string
}

export interface TerminologyLabel {
  singular: string
  plural: string
}

export interface TerminologyLabels {
  academic_session: TerminologyLabel
  academic_term: TerminologyLabel
  academic_unit: TerminologyLabel
  academic_group: TerminologyLabel
  subject: TerminologyLabel
  assessment: TerminologyLabel
  guardian: TerminologyLabel
  student_guardian: TerminologyLabel
  admission_application: TerminologyLabel
  admission_status: TerminologyLabel
  staff_application: TerminologyLabel
  staff_application_status: TerminologyLabel
  student: TerminologyLabel
  staff_member: TerminologyLabel
  fee_type: TerminologyLabel
  invoice_line_item: TerminologyLabel
  invoice: TerminologyLabel
  payment: TerminologyLabel
  attendance_record: TerminologyLabel
}

export interface AdmissionSettings {
  enable_public_form: boolean
  enable_status_lookup: boolean
  require_approval: boolean
  default_status: string
  allowed_statuses: string[]
  required_documents: string[]
  notification_recipients: string
  verification_fields: string[]
  auto_convert: boolean
}

export interface StaffOnboardingSettings {
  enable_form: boolean
  enable_status_lookup: boolean
  require_approval: boolean
  default_status: string
  allowed_statuses: string[]
  required_documents: string[]
  notification_recipients: string
  verification_fields: string[]
  login_creation_behavior: 'immediate' | 'invite' | 'profile_only'
  default_role: string
}

export interface IdentifierFormat {
  prefix: string
  year_token: string
  sequence_padding: number
  next_number: number
  reset_rule: string
  separator: string
  scope?: 'global' | 'class' | 'section' | 'unit' | 'group'
}

export interface IdentifierSettings {
  admission_application: IdentifierFormat
  staff_application: IdentifierFormat
  admission_number: IdentifierFormat
  student_number: IdentifierFormat
  staff_member: IdentifierFormat
  roll_number: IdentifierFormat
  invoice_number: IdentifierFormat
  payment_number: IdentifierFormat
}

export interface LocalizationSettings {
  language: string
  date_format: string
  time_format: string
  week_start_day: number
  weekend_days?: 'saturday_sunday' | 'sunday_only' | 'friday_saturday' | 'friday_only'
  timezone: string
  currency: string
  currency_position: 'left' | 'right' | 'left_space' | 'right_space'
  decimal_precision: number
  number_format: string
  rtl: boolean
}

export interface AppearanceSettings {
  mode: 'light' | 'dark' | 'system'
  layout: 'fluid' | 'boxed'
  sidebar_density: 'comfortable' | 'compact'
  table_density: 'comfortable' | 'compact'
  theme_color: 'classic_indigo' | 'sky_blue' | 'sunset_orange' | 'sunny_gold' | 'fresh_mint' | 'playful_violet' | 'fun_pink'
  ui_scale?: '80%' | '90%' | '100%' | '110%' | '125%' | '150%'
}

export interface SystemSettings {
  debug_logging: boolean
  log_retention_days: number
}

export interface NotificationTemplate {
  enabled: boolean
  subject: string
  body: string
  send_to_student?: boolean
  send_to_guardian?: boolean
}

export interface WhatsAppNotificationTemplate extends Omit<NotificationTemplate, 'subject'> {
  template_name?: string
}
export interface NotificationSettings {
  in_app_events: {
    notify_admission_received: boolean
    notify_admission_status: boolean
    notify_invoice_issued: boolean
    notify_payment_recorded: boolean
    notify_invoice_overdue: boolean
    notify_attendance_taken: boolean
  }
  mail_driver: 'wp_mail' | 'smtp'
  sender_name: string
  sender_email: string
  smtp_host: string
  smtp_port: number
  smtp_secure: 'none' | 'ssl' | 'tls'
  smtp_auth: boolean
  smtp_username: string
  smtp_password?: string
  templates: {
    admission_received: NotificationTemplate
    admission_status_changed: NotificationTemplate
    payment_recorded: NotificationTemplate
    attendance_alert: NotificationTemplate
    fee_reminder: NotificationTemplate
    invoice_issued: NotificationTemplate
    invoice_overdue: NotificationTemplate
    payment_reversed: NotificationTemplate
  }
  sms_enabled: boolean
  sms_provider: 'none' | 'twilio' | 'msg91' | 'fast2sms' | 'vonage'
  twilio_account_sid: string
  twilio_auth_token?: string
  twilio_from_number: string
  msg91_auth_key?: string
  msg91_sender_id: string
  fast2sms_api_key?: string
  vonage_api_key: string
  vonage_api_secret?: string
  vonage_from: string
  sms_templates: {
    admission_received: Omit<NotificationTemplate, 'subject'>
    admission_status_changed: Omit<NotificationTemplate, 'subject'>
    payment_recorded: Omit<NotificationTemplate, 'subject'>
    attendance_alert: Omit<NotificationTemplate, 'subject'>
    fee_reminder: Omit<NotificationTemplate, 'subject'>
    invoice_issued: Omit<NotificationTemplate, 'subject'>
    invoice_overdue: Omit<NotificationTemplate, 'subject'>
    payment_reversed: Omit<NotificationTemplate, 'subject'>
  }
  whatsapp_enabled?: boolean
  whatsapp_provider?: 'none' | 'same_as_sms' | 'twilio' | 'msg91' | 'fast2sms' | 'vonage' | 'meta_cloud'
  whatsapp_from_number?: string
  whatsapp_meta_token?: string
  whatsapp_meta_phone_id?: string
  whatsapp_meta_business_account_id?: string
  whatsapp_templates?: {
    admission_received: WhatsAppNotificationTemplate
    admission_status_changed: WhatsAppNotificationTemplate
    payment_recorded: WhatsAppNotificationTemplate
    attendance_alert: WhatsAppNotificationTemplate
    fee_reminder: WhatsAppNotificationTemplate
    invoice_issued: WhatsAppNotificationTemplate
    invoice_overdue: WhatsAppNotificationTemplate
    payment_reversed: WhatsAppNotificationTemplate
  }
}

export interface OfflinePaymentSettings {
  enabled: boolean
  title?: string
}

export interface StripeGatewaySettings {
  enabled: boolean
  title?: string
  test_mode: boolean
  publishable_key: string
  secret_key: string
  webhook_secret: string
}

export interface PayPalGatewaySettings {
  enabled: boolean
  title?: string
  test_mode: boolean
  client_id: string
  client_secret: string
  webhook_id: string
}

export interface RazorpayGatewaySettings {
  enabled: boolean
  title?: string
  test_mode: boolean
  key_id: string
  key_secret: string
  webhook_secret: string
}

export interface CounterPaymentMethodsSettings {
  cash: boolean
  bank_transfer: boolean
  cheque: boolean
  card: boolean
  upi: boolean
  other: boolean
}

export interface PaymentGatewaysSettings {
  gateway_order?: string[]
  offline?: OfflinePaymentSettings
  stripe: StripeGatewaySettings
  paypal?: PayPalGatewaySettings
  razorpay?: RazorpayGatewaySettings
}

export interface FinanceSettings {
  allow_partial_payments: boolean
  min_partial_amount: number
}

export type ShortcodePageKey =
  | 'portal'
  | 'inquiry_form'
  | 'admission_form'
  | 'application_status'
  | 'staff_application_form'
  | 'staff_application_status'
  | 'mobile_app'

export type PageSettings = Record<ShortcodePageKey, number>

export interface OnboardingSettings {
  status: 'pending' | 'completed' | 'skipped'
  completed_at?: string | null
}

export interface CodeCloveSettings {
  schema_version: string
  plugin_version: string
  school: SchoolSettings
  education_system: EducationSystemSettings
  labels: TerminologyLabels
  admissions: AdmissionSettings
  staff_onboarding: StaffOnboardingSettings
  identifiers: IdentifierSettings
  localization: LocalizationSettings
  appearance: AppearanceSettings
  system: SystemSettings
  notifications: NotificationSettings
  payment_gateways?: PaymentGatewaysSettings
  payment_methods?: CounterPaymentMethodsSettings
  finance?: FinanceSettings
  pages?: PageSettings
  onboarding?: OnboardingSettings
}

export interface CountryPreset {
  code: string
  name: string
}

export interface DiagnosticData {
  generated_at: string
  plugin_version: string
  schema_version: string
  wordpress_version: string
  php_version: string
  site_url: string
  rest_url: string
  debug_logging: boolean
  active_preset: string | null
  active_preset_name: string | null
}

export interface PreviewData {
  current: {
    education_system: EducationSystemSettings
    labels: Partial<TerminologyLabels>
    localization: Partial<LocalizationSettings>
    identifiers?: Record<string, unknown>
  }
  preset: {
    education_system: EducationSystemSettings
    labels: Partial<TerminologyLabels>
    localization: Partial<LocalizationSettings>
    identifiers?: Record<string, unknown>
  }
}

// ─── Hooks ────────────────────────────────────────────────────────────────────

/**
 * Hook to retrieve active CodeClove settings.
 */
export function useSettings() {
  return useQuery<CodeCloveSettings>({
    queryKey: queryKeys.settings.detail(),
    queryFn: async () => {
      const response = await api.get<CodeCloveSettings>('settings')
      return response.data
    },
  })
}

/**
 * Hook to update settings.
 */
export function useUpdateSettings() {
  const queryClient = useQueryClient()

  return useMutation<CodeCloveSettings, Error, Partial<CodeCloveSettings>>({
    mutationFn: async (settings) => {
      const response = await api.patch<CodeCloveSettings>('settings', settings)
      return response.data
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.settings.detail(), data)
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all })
      if (globalThis.window?.CodeCloveConfig) {
        if (data.school) {
          globalThis.window.CodeCloveConfig.school = {
            ...globalThis.window.CodeCloveConfig.school,
            name: data.school.name,
            code: data.school.code,
            logo: data.school.logo,
          }
        }
        if (data.education_system?.preset) {
          globalThis.window.CodeCloveConfig.preset = data.education_system.preset
          globalThis.window.CodeCloveConfig.presetName = data.education_system.preset_name ?? undefined
        }
        if (data.onboarding) {
          const currentNeedsSetup = globalThis.window.CodeCloveConfig.onboarding?.needsSetup ?? false
          globalThis.window.CodeCloveConfig.onboarding = {
            status: data.onboarding.status,
            needsSetup: data.onboarding.status === 'pending' ? currentNeedsSetup : false,
          }
        }
      }
    },
  })
}

/**
 * Hook to retrieve available country presets.
 */
export function usePresets() {
  return useQuery<CountryPreset[]>({
    queryKey: queryKeys.presets.list(),
    queryFn: async () => {
      const response = await api.get<CountryPreset[]>('presets')
      return response.data
    },
  })
}

/**
 * Hook to apply a country preset (in replace, missing, or preview mode).
 */
export function useApplyPreset() {
  const queryClient = useQueryClient()

  return useMutation<
    CodeCloveSettings | PreviewData,
    Error,
    { code: string; mode: 'replace_defaults' | 'missing_only' | 'preview'; preserve_locale?: boolean }
  >({
    mutationFn: async ({ code, mode, preserve_locale }) => {
      const response = await api.post<CodeCloveSettings | PreviewData>(`presets/${code}/apply`, {
        mode,
        ...(preserve_locale !== undefined ? { preserve_locale } : {}),
      })
      return response.data
    },
    onSuccess: (data, variables) => {
      if (variables.mode !== 'preview') {
        const applied = data as CodeCloveSettings
        queryClient.setQueryData(queryKeys.settings.detail(), applied)
        queryClient.invalidateQueries({ queryKey: queryKeys.settings.all })
        if (globalThis.window?.CodeCloveConfig && applied?.education_system) {
          globalThis.window.CodeCloveConfig.preset = applied.education_system.preset ?? undefined
          globalThis.window.CodeCloveConfig.presetName = applied.education_system.preset_name ?? undefined
          globalThis.window.CodeCloveConfig.localization = applied.localization as unknown as Record<string, unknown>
        }
      }
    },
  })
}

/**
 * Clears the WordPress option cache used by settings.
 */
export async function clearSettingsCache(): Promise<string> {
  const response = await api.post<{ message: string }>('settings/clear-cache')
  return response.data.message
}

/**
 * Downloads a privacy-safe settings diagnostic snapshot.
 */
export async function getSettingsDiagnostics(): Promise<DiagnosticData> {
  const response = await api.get<DiagnosticData>('settings/diagnostics')
  return response.data
}

/**
 * Truncates and seeds all database tables with rich mock data.
 */
export async function resetAndSeedDatabase(): Promise<string> {
  const response = await api.post<{ message: string }>('dev/reset-and-seed')
  return response.data.message
}

/**
 * Hook to send a diagnostic test email.
 */
export function useSendTestEmail() {
  return useMutation<boolean, Error, { email: string }>({
    mutationFn: async ({ email }) => {
      const response = await api.post<{ sent: boolean }>('settings/notifications/test', { email })
      return response.data.sent
    },
  })
}

/**
 * Hook to send a diagnostic test SMS.
 */
export function useSendTestSms() {
  return useMutation<boolean, Error, { phone: string }>({
    mutationFn: async ({ phone }) => {
      const response = await api.post<{ sent: boolean }>('settings/notifications/test-sms', { phone })
      return response.data.sent
    },
  })
}

export interface TestWhatsAppResult {
  sent: boolean
  simulated?: boolean
  preview?: {
    recipient: string
    message: string
    timestamp_ui?: string
    event?: string
  }
}

/**
 * Hook to send a diagnostic test WhatsApp message.
 */
export function useSendTestWhatsApp() {
  return useMutation<TestWhatsAppResult, Error, { phone: string }>({
    mutationFn: async ({ phone }) => {
      const response = await api.post<TestWhatsAppResult>('settings/notifications/test-whatsapp', { phone })
      return response.data
    },
  })
}

export interface SystemHealth {
  status: string
  db_connected: boolean
  php_version: string
  php_memory_limit: string
  max_upload_size: string
  mail_driver: string
  active_preset: string
  active_preset_name: string
  server_time: string
}

export function useApiHealth() {
  return useQuery<SystemHealth, Error>({
    queryKey: queryKeys.settings.health(),
    queryFn: async () => {
      const response = await api.get<SystemHealth>('settings/health')
      return response.data
    },
    staleTime: 30000,
    retry: 1,
  })
}

export interface GatewayTestConnectionResult {
  success: boolean
  account_id?: string
  business_name?: string
  country?: string
  default_currency?: string
  charges_enabled?: boolean
  mode?: string
  mode_mismatch?: boolean
  warning?: string
  app_id?: string
  client_id?: string
  key_id?: string
  error?: string
}

export interface GatewayTestConnectionParams {
  gateway: string
  secret_key?: string
  client_id?: string
  client_secret?: string
  key_id?: string
  key_secret?: string
  test_mode?: boolean
}

export function useTestGatewayConnection() {
  return useMutation({
    mutationFn: async (data: GatewayTestConnectionParams): Promise<GatewayTestConnectionResult> => {
      const res = await api.post<GatewayTestConnectionResult>('finance/gateways/test-connection', data)
      return res.data
    },
  })
}

export interface TrashStats {
  students: number
  staff: number
  invoices: number
  apps: number
  total: number
}

export interface PurgeTrashResult {
  purged_students: number
  purged_staff: number
  purged_invoices: number
  purged_apps: number
  total_purged: number
  message: string
}

export function useTrashStats() {
  return useQuery<TrashStats, Error>({
    queryKey: queryKeys.settings.trashStats(),
    queryFn: async () => {
      const res = await api.get<TrashStats>('settings/trash-stats')
      return res.data
    },
  })
}

export function usePurgeTrash() {
  const queryClient = useQueryClient()
  return useMutation<PurgeTrashResult, Error>({
    mutationFn: async () => {
      const res = await api.post<PurgeTrashResult>('settings/purge-trash')
      return res.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.trashStats() })
      queryClient.invalidateQueries({ queryKey: queryKeys.students.all })
    },
  })
}

// ─── Shortcode Pages ──────────────────────────────────────────────────────────

export interface WpPageOption {
  id: number
  title: string
  slug: string
  status: string
  permalink: string
}

export interface ShortcodePageSummary {
  id: number
  title: string
  slug: string
  status: string
  permalink: string
}

export interface LinkedShortcodePage extends ShortcodePageSummary {
  parent_id: number
  edit_url: string
  has_shortcode: boolean
  using_page_builder: boolean
  is_front_page: boolean
  is_posts_page: boolean
  is_password_protected: boolean
}

export interface ShortcodePageWarning {
  code: string
  message: string
  tab?: string
}

export interface ShortcodePageItem {
  key: ShortcodePageKey
  section: 'portal' | 'admissions' | 'careers' | 'mobile'
  shortcode: string
  code: string
  label: string
  description: string
  default_title: string
  default_slug: string
  feature_enabled: boolean
  linked_page: LinkedShortcodePage | null
  discovered_page: ShortcodePageSummary | null
  trashed_page: ShortcodePageSummary | null
  warnings: ShortcodePageWarning[]
}

export interface ShortcodePagesOverview {
  items: ShortcodePageItem[]
  pages: WpPageOption[]
  total_wp_pages: number
  has_more_pages: boolean
  pages_map: PageSettings
  portal_url: string
  can_publish: boolean
  can_edit_pages: boolean
  can_manage_pages: boolean
  summary: {
    total: number
    configured: number
    published: number
    missing: number
  }
}

export interface CreateShortcodePagesParams {
  key?: ShortcodePageKey | 'all'
  keys?: ShortcodePageKey[]
  status?: 'publish' | 'draft'
  title?: string
  slug?: string
  adopt_existing?: boolean
  force_new?: boolean
}

export interface CreateShortcodePagesResult {
  action?: 'created' | 'adopted_existing' | 'already_linked'
  page_id?: number
  slug_suffixed?: boolean
  created_count?: number
  adopted_count?: number
  skipped_count?: number
  results?: Record<string, { action: string; page_id: number; slug_suffixed: boolean }>
  overview: ShortcodePagesOverview
}

export interface UpdateShortcodePageParams {
  key: ShortcodePageKey
  action: 'link' | 'unlink' | 'update_slug' | 'publish' | 'restore' | 'append_shortcode'
  page_id?: number
  slug?: string
  title?: string
  status?: 'publish' | 'draft'
}

export interface UpdateShortcodePageResult {
  action: string
  overview: ShortcodePagesOverview
}

function syncShortcodePagesOverviewCache(
  queryClient: ReturnType<typeof useQueryClient>,
  overview: ShortcodePagesOverview
) {
  queryClient.setQueryData(queryKeys.settings.pages(), overview)
  queryClient.setQueryData<CodeCloveSettings | undefined>(queryKeys.settings.detail(), (prev) =>
    prev ? { ...prev, pages: overview.pages_map } : prev
  )
  if (globalThis.window?.CodeCloveConfig && overview.portal_url) {
    globalThis.window.CodeCloveConfig.portalUrl = overview.portal_url
  }
}

export function useShortcodePages() {
  return useQuery<ShortcodePagesOverview, Error>({
    queryKey: queryKeys.settings.pages(),
    queryFn: async () => {
      const res = await api.get<ShortcodePagesOverview>('settings/pages')
      return res.data
    },
  })
}

export async function searchShortcodePages(search: string): Promise<WpPageOption[]> {
  const query = encodeURIComponent(search.trim())
  const res = await api.get<{ pages: WpPageOption[] }>(`settings/pages/search?search=${query}`)
  return res.data.pages
}

export function useCreateShortcodePages() {
  const queryClient = useQueryClient()
  return useMutation<CreateShortcodePagesResult, Error, CreateShortcodePagesParams>({
    mutationFn: async (params) => {
      const res = await api.post<CreateShortcodePagesResult>('settings/pages/create', params)
      return res.data
    },
    onSuccess: (data) => {
      syncShortcodePagesOverviewCache(queryClient, data.overview)
    },
  })
}

export function useUpdateShortcodePage() {
  const queryClient = useQueryClient()
  return useMutation<UpdateShortcodePageResult, Error, UpdateShortcodePageParams>({
    mutationFn: async ({ key, ...body }) => {
      const res = await api.patch<UpdateShortcodePageResult>(`settings/pages/${key}`, body)
      return res.data
    },
    onSuccess: (data) => {
      syncShortcodePagesOverviewCache(queryClient, data.overview)
    },
  })
}
