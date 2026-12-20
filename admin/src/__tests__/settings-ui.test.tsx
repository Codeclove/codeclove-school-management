import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
// @ts-expect-error node built-in without @types/node
import fs from 'node:fs'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { PrintLetterhead } from '../components/ui/PrintLetterhead'
import { EducationTab } from '../modules/settings/tabs/EducationTab'
import { proRoutes, proSettingsTabs } from '../pro'
import { ToastProvider } from '../lib/toast'
import { ROUTES } from '../lib/constants'
import type { CodeCloveSettings } from '../api/settings'

const isProSource = Boolean(fs.existsSync(new URL('../pro/tabs/PaymentGatewaysTab.tsx', import.meta.url)))

describe('Settings & Letterhead UI Components', () => {
  describe('PrintLetterhead', () => {
    it('renders school name correctly without code badge when school.code is absent', () => {
      const html = renderToString(
        <PrintLetterhead
          school={{
            name: 'Oakridge International Academy',
            address: '100 Academic Way, Boston, MA',
          }}
          documentType="Official Transcript"
        />
      )

      expect(html).toContain('Oakridge International Academy')
      expect(html).toContain('Official Transcript')
      expect(html).not.toContain('text-3xs font-mono font-semibold')
    })

    it('renders school.code badge next to the school name when provided', () => {
      const html = renderToString(
        <PrintLetterhead
          school={{
            name: 'Oakridge International Academy',
            code: 'SCH-MA-8842',
            address: '100 Academic Way, Boston, MA',
          }}
          documentType="Official Transcript"
        />
      )

      expect(html).toContain('Oakridge International Academy')
      expect(html).toContain('SCH-MA-8842')
      expect(html).toContain('border-gray-200')
    })

    it('does not render code badge when school.code is empty string', () => {
      const html = renderToString(
        <PrintLetterhead
          school={{
            name: 'Oakridge International Academy',
            code: '',
            address: '100 Academic Way, Boston, MA',
          }}
          documentType="Official Transcript"
        />
      )

      expect(html).toContain('Oakridge International Academy')
      expect(html).not.toContain('text-3xs font-mono font-semibold')
    })

    it('formats documentNumber cleanly without prepending hash to labeled titles', () => {
      const htmlLabeled = renderToString(
        <PrintLetterhead
          documentType="Weekly Timetable"
          documentNumber="Class: Class 1 - Section A"
        />
      )
      expect(htmlLabeled).toContain('Class: Class 1 - Section A')
      expect(htmlLabeled).not.toContain('#Class:')

      const htmlCode = renderToString(
        <PrintLetterhead
          documentType="Fee Invoice"
          documentNumber="INV-2026-001"
        />
      )
      expect(htmlCode).toContain('#INV-2026-001')
    })

    it('renders phone and email bullet separator with visible print contrast', () => {
      const html = renderToString(
        <PrintLetterhead
          school={{
            name: 'Oakridge',
            phone: '+1 555 1234',
            email: 'admin@oakridge.edu',
          }}
          documentType="Receipt"
        />
      )
      expect(html).toContain('print:text-gray-600')
      expect(html).toContain('•')
    })
  })

  describe('EducationTab Form Elements', () => {
    function TestForm() {
      const { register, control, watch } = useForm<CodeCloveSettings>({
        defaultValues: {
          education_system: {
            preset: 'IN',
            preset_name: 'India (CBSE / ICSE / State)',
            preset_version: '1.0.0',
            customized: false,
            academic_year_start_month: 4,
            academic_year_end_month: 3,
            default_number_terms: 3,
            grading_default: 'marks_percentage',
            default_academic_units: ['Class 1', 'Class 2'],
            default_groups_per_unit: ['A', 'B'],
            new_session_classes_creation: 'clone',
          },
          labels: {
            fee_type: { singular: 'Fee Type', plural: 'Fee Types' },
            admission_application: { singular: 'Admission Application', plural: 'Admission Applications' },
            staff_application: { singular: 'Staff Application', plural: 'Staff Applications' },
          } as any,
        },
      })

      return (
        <EducationTab
          register={register}
          control={control}
          watch={watch}
          presets={[{ code: 'IN', name: 'India' }]}
          selectedPreset="IN"
          setSelectedPreset={vi.fn()}
          onApplyPresetClick={vi.fn()}
        />
      )
    }

    it('renders the default_number_terms dropdown selector with all term options', () => {
      const html = renderToString(<TestForm />)

      expect(html).toContain('Default Terms Per Session')
      expect(html).toContain('education_system.default_number_terms')
      expect(html).toContain('1 Term (Annual)')
      expect(html).toContain('2 Terms (Semesters)')
      expect(html).toContain('3 Terms (Trimesters)')
      expect(html).toContain('4 Terms (Quarters)')
      expect(html).toContain('6 Terms (Bimesters)')
    })

    it('renders structural preset cards and displays active status', () => {
      function MultiPresetForm() {
        const { register, control, watch } = useForm<CodeCloveSettings>({
          defaultValues: {
            education_system: {
              preset: 'IN',
              preset_name: 'Class & Section (Standard)',
              customized: false,
            } as any,
          },
        })

        return (
          <EducationTab
            register={register}
            control={control}
            watch={watch}
            presets={[
              { code: 'IN', name: 'Class & Section (Standard)' },
              { code: 'US', name: 'Grade & Section (K-12)' },
              { code: 'GB', name: 'Year & Form (British / Commonwealth)' },
            ]}
            selectedPreset="IN"
            setSelectedPreset={vi.fn()}
            onApplyPresetClick={vi.fn()}
          />
        )
      }

      const html = renderToString(<MultiPresetForm />)

      // Section header and active badge
      expect(html).toContain('Cohort &amp; Academic Structure')
      expect(html).toContain('Class &amp; Section (Standard)')
      expect(html).toContain('Active')

      // Structural cards
      expect(html).toContain('Grade &amp; Section (K-12)')
      expect(html).toContain('Year &amp; Form (British / Commonwealth)')
    })

    it('renders terminology configuration fields for fee_type, admission_application, and staff_application', () => {
      const html = renderToString(<TestForm />)

      // Fee Type
      expect(html).toContain('labels.fee_type.singular')
      expect(html).toContain('labels.fee_type.plural')

      // Admission Application
      expect(html).toContain('labels.admission_application.singular')
      expect(html).toContain('labels.admission_application.plural')

      // Staff Application
      expect(html).toContain('labels.staff_application.singular')
      expect(html).toContain('labels.staff_application.plural')
    })
  })

  describe('Pro Settings Tabs & Routes', () => {
    it('exports Pro settings tabs and Pro timetable routes in Pro, or empty stubs in Free', () => {
      if (!isProSource) {
        expect(Object.keys(proSettingsTabs)).toEqual([])
        expect(proRoutes).toEqual([])
        return
      }

      expect(Object.keys(proSettingsTabs).sort()).toEqual([
        'activity_log',
        'gateways',
        'in_app_notifications',
        'mobile_app',
        'sms_notifications',
        'whatsapp_notifications',
      ])

      const routePaths = proRoutes.map((route) => route.path)
      expect(routePaths).toContain(ROUTES.TIMETABLE)
      expect(routePaths).toContain('/academics/timetable/substitutes')
    })

    it.runIf(isProSource).each([
      ['gateways', 'Checkout Rules'],
      ['sms_notifications', 'SMS Delivery'],
      ['whatsapp_notifications', 'WhatsApp Delivery'],
      ['in_app_notifications', 'In-App Notifications'],
      ['mobile_app', 'Loading mobile app settings'],
      ['activity_log', 'Search actor or event'],
    ] as const)('renders Pro settings tab "%s" cleanly', (tabId, expectedMarker) => {
      const TabComponent = proSettingsTabs[tabId]
      expect(TabComponent).toBeDefined()
      if (!TabComponent) {
        throw new Error(`Missing Pro settings tab: ${tabId}`)
      }
      const ResolvedTab = TabComponent

      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      })

      function TabHarness() {
        const { control, register, watch, setValue } = useForm<CodeCloveSettings>({
          defaultValues: {
            notifications: {} as CodeCloveSettings['notifications'],
            payment_gateways: {
              gateway_order: ['stripe', 'paypal'],
            } as NonNullable<CodeCloveSettings['payment_gateways']>,
            finance: {
              allow_partial_payments: false,
            } as NonNullable<CodeCloveSettings['finance']>,
          },
        })
        return (
          <ResolvedTab
            control={control}
            register={register}
            watch={watch}
            setValue={setValue}
          />
        )
      }

      const originalWindow = (globalThis as { window?: unknown }).window
      ;(globalThis as { window?: unknown }).window = {
        CodeCloveConfig: {
          restUrl: 'https://example.test/wp-json/codeclove/v1',
          localization: { currency: 'USD' },
        },
        location: { origin: 'https://example.test' },
      }

      try {
        const html = renderToString(
          <QueryClientProvider client={queryClient}>
            <MemoryRouter>
              <ToastProvider>
                <TabHarness />
              </ToastProvider>
            </MemoryRouter>
          </QueryClientProvider>
        )

        expect(html.length).toBeGreaterThan(0)
        expect(html).toContain(expectedMarker)
      } finally {
        if (originalWindow === undefined) {
          delete (globalThis as { window?: unknown }).window
        } else {
          ;(globalThis as { window?: unknown }).window = originalWindow
        }
      }
    })
  })
})
