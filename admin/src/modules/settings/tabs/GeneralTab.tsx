/**
 * Tab: General — institution identity, branding assets, and contact details.
 */

import { Settings as SettingsIcon, Mail } from 'lucide-react'
import type { UseFormRegister, Control, UseFormSetValue } from 'react-hook-form'
import type { CodeCloveSettings } from '@/api/settings'
import { FormGroup, FormInput, FormMediaUpload, FormTextarea } from '../components/SettingsFormPrimitives'
import { __ } from '@/lib/i18n'

type Register = UseFormRegister<CodeCloveSettings>

interface GeneralTabProps {
  register: Register
  control: Control<CodeCloveSettings>
  setValue: UseFormSetValue<CodeCloveSettings>
}

export function GeneralTab({ register, control, setValue }: GeneralTabProps) {
  return (
    <div className="space-y-6">
      <FormGroup
        title={__( 'Institution Profile', 'codeclove-school-management' )}
        description={__( 'School identity and branding.', 'codeclove-school-management' )}
        icon={SettingsIcon}
      >
        <FormInput
          label={__( 'School Name', 'codeclove-school-management' )}
          name="school.name"
          register={register}
        />
        <FormInput
          label={__( 'School Code', 'codeclove-school-management' )}
          name="school.code"
          register={register}
          placeholder={__( 'e.g. SCH-1002', 'codeclove-school-management' )}
        />

        <FormMediaUpload
          label={__( 'School Logo', 'codeclove-school-management' )}
          name="school.logo"
          control={control}
          setValue={setValue}
          placeholder={__( 'PNG, JPG, or SVG', 'codeclove-school-management' )}
        />

        <FormMediaUpload
          label={__( 'Authorized Signature', 'codeclove-school-management' )}
          name="school.signature"
          control={control}
          setValue={setValue}
          placeholder={__( 'Used on ID cards & receipts', 'codeclove-school-management' )}
        />
      </FormGroup>

      <FormGroup
        title={__( 'Contact Information', 'codeclove-school-management' )}
        description={__( 'Public contact details for parents and applicants.', 'codeclove-school-management' )}
        icon={Mail}
      >
        <div className="col-span-full grid grid-cols-1 md:grid-cols-3 gap-4">
          <FormInput
            label={__( 'Email Address', 'codeclove-school-management' )}
            name="school.email"
            register={register}
            type="email"
          />
          <FormInput
            label={__( 'Phone Number', 'codeclove-school-management' )}
            name="school.phone"
            register={register}
            placeholder={__( 'e.g. +91 99999 99999', 'codeclove-school-management' )}
          />
          <FormInput
            label={__( 'Website', 'codeclove-school-management' )}
            name="school.website"
            register={register}
            type="url"
          />
        </div>

        <FormTextarea
          label={__( 'Address', 'codeclove-school-management' )}
          name="school.address"
          register={register}
          rows={3}
        />
      </FormGroup>
    </div>
  )
}
