/**
 * Tab: Localization — WordPress locale sync, RTL layout, date/time, and currency formats.
 */

import { useMemo } from 'react'
import { Globe, Calendar, DollarSign, ExternalLink, Clock, Languages } from 'lucide-react'
import type { UseFormRegister, Control } from 'react-hook-form'
import type { CodeCloveSettings } from '@/api/settings'
import {
  FormGroup,
  FormSelect,
  FormCheckbox,
} from '../components/SettingsFormPrimitives'
import { Badge } from '@/components/ui'
import { __, sprintf } from '@/lib/i18n'
import { CURRENCIES } from '@/lib/currencies'

type Register = UseFormRegister<CodeCloveSettings>

interface LocalizationTabProps {
  register: Register
  control: Control<CodeCloveSettings>
}

export function LocalizationTab({ register, control }: LocalizationTabProps) {
  const wpSettings = window.CodeCloveConfig?.wpSettings
  const wpTimezone = wpSettings?.timezone || 'UTC'
  const wpCurrentTime = wpSettings?.currentTime || ''
  const wpLocale = wpSettings?.locale || 'en_US'
  const wpLocaleName = wpSettings?.localeName || ('en_US' === wpLocale ? 'English (United States)' : wpLocale)
  const wpStartOfWeek = wpSettings?.startOfWeek ?? 1
  const wpDateFormat = wpSettings?.dateFormat || 'd/m/Y'
  const wpTimeFormat = wpSettings?.timeFormat || 'H:i'
  const wpGeneralUrl = wpSettings?.generalSettingsUrl || '/wp-admin/options-general.php'

  const currencyPositions = useMemo(() => [
    { value: 'left',        label: __( 'Left ($100)', 'codeclove-school-management' ) },
    { value: 'right',       label: __( 'Right (100$)', 'codeclove-school-management' ) },
    { value: 'left_space',  label: __( 'Left with space ($ 100)', 'codeclove-school-management' ) },
    { value: 'right_space', label: __( 'Right with space (100 $)', 'codeclove-school-management' ) },
  ], [])

  const decimalPrecisions = useMemo(() => [
    { value: '0', label: __( '0 decimals ($100)', 'codeclove-school-management' ) },
    { value: '2', label: __( '2 decimals ($100.00)', 'codeclove-school-management' ) },
  ], [])

  const numberFormats = useMemo(() => [
    { value: 'standard', label: __( 'Standard (1,234.56)', 'codeclove-school-management' ) },
    { value: 'european', label: __( 'European (1.234,56)', 'codeclove-school-management' ) },
    { value: 'indian',   label: __( 'Indian / Lakhs (1,23,456.78)', 'codeclove-school-management' ) },
  ], [])

  const defaultSuffix = __( 'Default', 'codeclove-school-management' )

  const weekDays = useMemo(() => [
    { value: '0', label: `${__( 'Sunday', 'codeclove-school-management' )}${wpStartOfWeek === 0 ? ` (${defaultSuffix})` : ''}` },
    { value: '1', label: `${__( 'Monday', 'codeclove-school-management' )}${wpStartOfWeek === 1 ? ` (${defaultSuffix})` : ''}` },
    { value: '2', label: `${__( 'Tuesday', 'codeclove-school-management' )}${wpStartOfWeek === 2 ? ` (${defaultSuffix})` : ''}` },
    { value: '3', label: `${__( 'Wednesday', 'codeclove-school-management' )}${wpStartOfWeek === 3 ? ` (${defaultSuffix})` : ''}` },
    { value: '4', label: `${__( 'Thursday', 'codeclove-school-management' )}${wpStartOfWeek === 4 ? ` (${defaultSuffix})` : ''}` },
    { value: '5', label: `${__( 'Friday', 'codeclove-school-management' )}${wpStartOfWeek === 5 ? ` (${defaultSuffix})` : ''}` },
    { value: '6', label: `${__( 'Saturday', 'codeclove-school-management' )}${wpStartOfWeek === 6 ? ` (${defaultSuffix})` : ''}` },
  ], [wpStartOfWeek, defaultSuffix])

  const weekendOptions = useMemo(() => [
    { value: 'saturday_sunday', label: __( 'Saturday & Sunday (5-day week)', 'codeclove-school-management' ) },
    { value: 'sunday_only',     label: __( 'Sunday Only (6-day week)', 'codeclove-school-management' ) },
    { value: 'friday_saturday', label: __( 'Friday & Saturday (Middle East)', 'codeclove-school-management' ) },
    { value: 'friday_only',     label: __( 'Friday Only', 'codeclove-school-management' ) },
  ], [])

  const dateFormats = useMemo(() => [
    { value: 'd/m/Y',     label: `DD/MM/YYYY (19/06/2026)${wpDateFormat === 'd/m/Y' ? ` (${defaultSuffix})` : ''}` },
    { value: 'm/d/Y',     label: `MM/DD/YYYY (06/19/2026)${wpDateFormat === 'm/d/Y' ? ` (${defaultSuffix})` : ''}` },
    { value: 'Y-m-d',     label: `YYYY-MM-DD (2026-06-19)${wpDateFormat === 'Y-m-d' ? ` (${defaultSuffix})` : ''}` },
    { value: 'd-m-Y',     label: `DD-MM-YYYY (19-06-2026)${wpDateFormat === 'd-m-Y' ? ` (${defaultSuffix})` : ''}` },
    { value: 'm-d-Y',     label: `MM-DD-YYYY (06-19-2026)${wpDateFormat === 'm-d-Y' ? ` (${defaultSuffix})` : ''}` },
    { value: 'F j, Y',    label: `${__( 'Month DD, YYYY (June 19, 2026)', 'codeclove-school-management' )}${wpDateFormat === 'F j, Y' ? ` (${defaultSuffix})` : ''}` },
    { value: 'j F Y',     label: `${__( 'DD Month YYYY (19 June 2026)', 'codeclove-school-management' )}${wpDateFormat === 'j F Y' ? ` (${defaultSuffix})` : ''}` },
    { value: 'D, M j, Y', label: `${__( 'Day, Month DD, YYYY (Fri, Jun 19, 2026)', 'codeclove-school-management' )}${wpDateFormat === 'D, M j, Y' ? ` (${defaultSuffix})` : ''}` },
  ], [wpDateFormat, defaultSuffix])

  const timeFormats = useMemo(() => [
    { value: 'H:i',   label: `${__( '24-hour (14:30)', 'codeclove-school-management' )}${wpTimeFormat === 'H:i' ? ` (${defaultSuffix})` : ''}` },
    { value: 'H:i:s', label: `${__( '24-hour with seconds (14:30:00)', 'codeclove-school-management' )}${wpTimeFormat === 'H:i:s' ? ` (${defaultSuffix})` : ''}` },
    { value: 'g:i A', label: `${__( '12-hour uppercase (2:30 PM)', 'codeclove-school-management' )}${wpTimeFormat === 'g:i A' ? ` (${defaultSuffix})` : ''}` },
    { value: 'h:i A', label: `${__( '12-hour zero-padded uppercase (02:30 PM)', 'codeclove-school-management' )}${wpTimeFormat === 'h:i A' ? ` (${defaultSuffix})` : ''}` },
    { value: 'h:i a', label: `${__( '12-hour lowercase (02:30 pm)', 'codeclove-school-management' )}${wpTimeFormat === 'h:i a' ? ` (${defaultSuffix})` : ''}` },
    { value: 'h:i:s A', label: `${__( '12-hour with seconds (02:30:00 PM)', 'codeclove-school-management' )}${wpTimeFormat === 'h:i:s A' ? ` (${defaultSuffix})` : ''}` },
  ], [wpTimeFormat, defaultSuffix])

  return (
    <div className="space-y-6">
      <FormGroup
        title={__( 'Language & Timezone', 'codeclove-school-management' )}
        description={__( 'Synced from WordPress General Settings.', 'codeclove-school-management' )}
        icon={Globe}
      >
        <div className="col-span-full space-y-4">
          <div className="border border-border rounded-lg overflow-hidden bg-bg-surface grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border">
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-brand-dim text-brand flex items-center justify-center shrink-0">
                  <Languages size={15} />
                </div>
                <div className="min-w-0">
                  <span className="text-xs text-text-muted block">{__( 'Site Language', 'codeclove-school-management' )}</span>
                  <span className="text-sm font-semibold text-text truncate block">{wpLocaleName}</span>
                </div>
              </div>
              <Badge variant="default" size="sm" className="font-mono shrink-0">{wpLocale}</Badge>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-brand-dim text-brand flex items-center justify-center shrink-0">
                  <Clock size={15} />
                </div>
                <div className="min-w-0">
                  <span className="text-xs text-text-muted block">{__( 'Timezone', 'codeclove-school-management' )}</span>
                  <span className="text-sm font-semibold text-text truncate block">{wpTimezone}</span>
                </div>
              </div>
              {wpCurrentTime && (
                <span className="text-xs font-mono tabular-nums text-text-muted shrink-0">
                  {sprintf( __( '%s local', 'codeclove-school-management' ), wpCurrentTime )}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pt-1">
            <FormCheckbox
              label={__( 'Right-to-Left (RTL) Layout', 'codeclove-school-management' )}
              name="localization.rtl"
              control={control}
              description={__( 'Enable RTL text direction for Arabic, Hebrew, Urdu, or Persian scripts.', 'codeclove-school-management' )}
            />
            <a
              href={wpGeneralUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:text-brand-strong hover:underline shrink-0 pt-1"
            >
              <span>{__( 'WordPress General Settings', 'codeclove-school-management' )}</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>
      </FormGroup>

      <FormGroup
        title={__( 'Datetime & Calendar', 'codeclove-school-management' )}
        description={__( 'Date, time, and weekly schedule display formats.', 'codeclove-school-management' )}
        icon={Calendar}
      >
        <FormSelect
          label={__( 'Week Start Day', 'codeclove-school-management' )}
          name="localization.week_start_day"
          register={register}
          options={weekDays}
        />
        <FormSelect
          label={__( 'Weekend / Off Days', 'codeclove-school-management' )}
          name="localization.weekend_days"
          register={register}
          options={weekendOptions}
        />
        <FormSelect
          label={__( 'Date Format', 'codeclove-school-management' )}
          name="localization.date_format"
          register={register}
          options={dateFormats}
        />
        <FormSelect
          label={__( 'Time Format', 'codeclove-school-management' )}
          name="localization.time_format"
          register={register}
          options={timeFormats}
        />
      </FormGroup>

      <FormGroup
        title={__( 'Currency & Numbers', 'codeclove-school-management' )}
        description={__( 'Formatting rules for invoices, receipts, and reports.', 'codeclove-school-management' )}
        icon={DollarSign}
      >
        <FormSelect
          label={__( 'Default Currency', 'codeclove-school-management' )}
          name="localization.currency"
          register={register}
          options={CURRENCIES}
        />
        <FormSelect
          label={__( 'Currency Position', 'codeclove-school-management' )}
          name="localization.currency_position"
          register={register}
          options={currencyPositions}
        />
        <FormSelect
          label={__( 'Decimal Precision', 'codeclove-school-management' )}
          name="localization.decimal_precision"
          register={register}
          options={decimalPrecisions}
        />
        <FormSelect
          label={__( 'Number Format', 'codeclove-school-management' )}
          name="localization.number_format"
          register={register}
          options={numberFormats}
        />
      </FormGroup>
    </div>
  )
}
