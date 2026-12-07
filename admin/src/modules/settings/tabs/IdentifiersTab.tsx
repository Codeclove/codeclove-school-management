/**
 * Tab: Identifiers — auto-generated ID formats, numbering sequences, and live previews.
 */

import { useMemo } from 'react'
import { Hash } from 'lucide-react'
import type { UseFormRegister, Control, Path } from 'react-hook-form'
import { useWatch } from 'react-hook-form'
import type { CodeCloveSettings, IdentifierSettings } from '@/api/settings'
import { FormGroupHeader, FormInput, FormSelect } from '../components/SettingsFormPrimitives'
import { Card } from '@/components/ui'
import { __, sprintf } from '@/lib/i18n'

type Register = UseFormRegister<CodeCloveSettings>

interface IdentifiersTabProps {
  register: Register
  control: Control<CodeCloveSettings>
}

export function IdentifiersTab({ register, control }: IdentifiersTabProps) {
  const resetOptions = useMemo(() => [
    { value: 'none',   label: __( 'Continuous', 'codeclove-school-management' ) },
    { value: 'yearly', label: __( 'Yearly', 'codeclove-school-management' ) },
  ], [])

  const separatorOptions = useMemo(() => [
    { value: '',  label: __( 'None', 'codeclove-school-management' ) },
    { value: '-', label: __( 'Hyphen (-)', 'codeclove-school-management' ) },
    { value: '/', label: __( 'Slash (/)', 'codeclove-school-management' ) },
    { value: '_', label: __( 'Underscore (_)', 'codeclove-school-management' ) },
    { value: '.', label: __( 'Dot (.)', 'codeclove-school-management' ) },
  ], [])

  // Keys must match the IdentifierSettings interface in api/settings.ts
  const idTypes = useMemo<Array<{ key: keyof IdentifierSettings; label: string; prefixPlaceholder: string }>>(() => [
    { key: 'student_number',        label: __( 'Student Number', 'codeclove-school-management' ),        prefixPlaceholder: 'STU' },
    { key: 'staff_member',          label: __( 'Staff Member ID', 'codeclove-school-management' ),       prefixPlaceholder: 'EMP' },
    { key: 'admission_number',      label: __( 'Admission Number', 'codeclove-school-management' ),      prefixPlaceholder: 'ADM' },
    { key: 'admission_application', label: __( 'Admission Application', 'codeclove-school-management' ), prefixPlaceholder: 'APP' },
    { key: 'staff_application',     label: __( 'Staff Application', 'codeclove-school-management' ),     prefixPlaceholder: 'STFAPP' },
    { key: 'roll_number',           label: __( 'Roll Number', 'codeclove-school-management' ),           prefixPlaceholder: __( 'Optional', 'codeclove-school-management' ) },
    { key: 'invoice_number',        label: __( 'Invoice Number', 'codeclove-school-management' ),        prefixPlaceholder: 'INV' },
    { key: 'payment_number',        label: __( 'Payment Number', 'codeclove-school-management' ),        prefixPlaceholder: 'PAY' },
  ], [])

  const formValues = useWatch({
    control,
    name: 'identifiers',
  })

  const year = new Date().getFullYear()

  const getPreview = (key: keyof IdentifierSettings) => {
    const config = formValues?.[key]
    if (!config) return '—'

    const parsedNext = Number(config.next_number)
    const nextNum = Number.isFinite(parsedNext) && parsedNext >= 1 ? Math.trunc(parsedNext) : 1
    const parsedPadding = Number(config.sequence_padding)
    const padding =
      Number.isFinite(parsedPadding) && parsedPadding >= 1
        ? Math.min(10, Math.trunc(parsedPadding))
        : 4

    const yearStr = (config.year_token ?? '')
      .replace(/\{YYYY\}/g, String(year))
      .replace(/\{YY\}/g, String(year).slice(-2))
    const numStr = String(nextNum).padStart(padding, '0')

    return [config.prefix ?? '', yearStr, numStr]
      .filter(Boolean)
      .join(config.separator ?? '')
  }

  return (
    <div className="space-y-6 w-full">
      <Card className="p-6 space-y-4">
        <FormGroupHeader
          title={__( 'Identifier Formats', 'codeclove-school-management' )}
          description={__( 'Configure prefixes, separators, {YYYY}/{YY} year tokens, numbering, and reset rules.', 'codeclove-school-management' )}
          icon={Hash}
        />

        <div className="border border-border rounded-lg overflow-hidden bg-bg-surface divide-y divide-border">
          {idTypes.map(({ key, label, prefixPlaceholder }) => {
            const preview = getPreview(key)
            return (
              <div
                key={key}
                className="px-4 py-3.5 space-y-2.5 hover:bg-hover-bg/40 transition-colors duration-100"
              >
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-text leading-tight">
                    {label}
                  </h4>
                  <span
                    className="font-mono text-xs font-medium text-brand bg-brand-dim px-2 py-0.5 rounded border border-brand/15 tabular-nums shrink-0"
                    title={__( 'Next generated ID preview', 'codeclove-school-management' )}
                    aria-label={sprintf( __( '%1$s preview: %2$s', 'codeclove-school-management' ), label, preview )}
                  >
                    {preview}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <FormInput
                    label={__( 'Prefix', 'codeclove-school-management' )}
                    name={`identifiers.${key}.prefix` as Path<CodeCloveSettings>}
                    register={register}
                    placeholder={prefixPlaceholder}
                    inputClassName="font-mono"
                  />
                  <FormSelect
                    label={__( 'Separator', 'codeclove-school-management' )}
                    name={`identifiers.${key}.separator` as Path<CodeCloveSettings>}
                    register={register}
                    options={separatorOptions}
                  />
                  <FormInput
                    label={__( 'Year Token', 'codeclove-school-management' )}
                    name={`identifiers.${key}.year_token` as Path<CodeCloveSettings>}
                    register={register}
                    placeholder="{YYYY}"
                    inputClassName="font-mono"
                  />
                  <FormInput
                    label={__( 'Next Number', 'codeclove-school-management' )}
                    name={`identifiers.${key}.next_number` as Path<CodeCloveSettings>}
                    register={register}
                    type="number"
                    min={1}
                    placeholder="1"
                    inputClassName="font-mono tabular-nums"
                  />
                  <FormInput
                    label={__( 'Digits', 'codeclove-school-management' )}
                    name={`identifiers.${key}.sequence_padding` as Path<CodeCloveSettings>}
                    register={register}
                    type="number"
                    min={1}
                    max={10}
                    placeholder="4"
                    inputClassName="font-mono tabular-nums"
                  />
                  <FormSelect
                    label={__( 'Reset Rule', 'codeclove-school-management' )}
                    name={`identifiers.${key}.reset_rule` as Path<CodeCloveSettings>}
                    register={register}
                    options={resetOptions}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}
