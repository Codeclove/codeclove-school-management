/**
 * Tab: Staff — public recruitment toggles, account provisioning, workflow, and checklists.
 */

import { useMemo } from 'react'
import { Briefcase, Settings as SettingsIcon } from 'lucide-react'
import type { UseFormRegister, Control } from 'react-hook-form'
import type { CodeCloveSettings } from '@/api/settings'
import {
  FormGroup,
  FormInput,
  FormSelect,
  FormCheckbox,
  StringListEditor,
} from '../components/SettingsFormPrimitives'
import { __ } from '@/lib/i18n'

type Register = UseFormRegister<CodeCloveSettings>

interface StaffTabProps {
  register: Register
  control: Control<CodeCloveSettings>
}

export function StaffTab({ register, control }: StaffTabProps) {
  const behaviorOptions = useMemo(() => [
    { value: 'invite',       label: __( 'Email Invite Login Link (Recommended)', 'codeclove-school-management' ) },
    { value: 'immediate',    label: __( 'Create Account Instantly', 'codeclove-school-management' ) },
    { value: 'profile_only', label: __( 'Create Directory Record Only', 'codeclove-school-management' ) },
  ], [])

  const staffStatusOptions = useMemo(() => [
    { value: 'submitted',           label: __( 'Submitted', 'codeclove-school-management' ) },
    { value: 'under_review',        label: __( 'Under Review', 'codeclove-school-management' ) },
    { value: 'more_info_needed',    label: __( 'More Info Needed', 'codeclove-school-management' ) },
    { value: 'interview_scheduled', label: __( 'Interview Scheduled', 'codeclove-school-management' ) },
    { value: 'offer_sent',          label: __( 'Offer Sent', 'codeclove-school-management' ) },
    { value: 'accepted',            label: __( 'Accepted', 'codeclove-school-management' ) },
    { value: 'rejected',            label: __( 'Rejected', 'codeclove-school-management' ) },
    { value: 'hired',               label: __( 'Hired', 'codeclove-school-management' ) },
    { value: 'withdrawn',           label: __( 'Withdrawn', 'codeclove-school-management' ) },
  ], [])

  return (
    <div className="space-y-6">
      <FormGroup
        title={__( 'Public Recruitment Portal', 'codeclove-school-management' )}
        description={__( 'Public staff application forms and status tracking.', 'codeclove-school-management' )}
        icon={Briefcase}
        cols={1}
      >
        <div className="col-span-full divide-y divide-border">
          <div className="pb-2.5">
            <FormCheckbox
              label={__( 'Public Application Form', 'codeclove-school-management' )}
              name="staff_onboarding.enable_form"
              control={control}
              description={__( 'Allow candidates to submit job applications online.', 'codeclove-school-management' )}
            />
          </div>
          <div className="pt-2.5">
            <FormCheckbox
              label={__( 'Application Status Lookup', 'codeclove-school-management' )}
              name="staff_onboarding.enable_status_lookup"
              control={control}
              description={__( 'Allow candidates to track review progress using their reference number.', 'codeclove-school-management' )}
            />
          </div>
        </div>
      </FormGroup>

      <FormGroup
        title={__( 'Onboarding & Workflow', 'codeclove-school-management' )}
        description={__( 'Account provisioning, workflow defaults, alerts, and checklists.', 'codeclove-school-management' )}
        icon={SettingsIcon}
      >
        <FormSelect
          label={__( 'Login Creation Flow', 'codeclove-school-management' )}
          name="staff_onboarding.login_creation_behavior"
          register={register}
          options={behaviorOptions}
        />
        <FormInput
          label={__( 'Default Role', 'codeclove-school-management' )}
          name="staff_onboarding.default_role"
          register={register}
          placeholder={__( 'e.g. teacher', 'codeclove-school-management' )}
        />
        <FormSelect
          label={__( 'Default Status', 'codeclove-school-management' )}
          name="staff_onboarding.default_status"
          register={register}
          options={staffStatusOptions}
        />
        <FormInput
          label={__( 'Notification Recipients', 'codeclove-school-management' )}
          name="staff_onboarding.notification_recipients"
          register={register}
          placeholder={__( 'e.g. hr@school.edu, principal@school.edu', 'codeclove-school-management' )}
        />

        <div className="col-span-full pt-4 border-t border-border">
          <StringListEditor
            embedded
            title={__( 'Required Documents', 'codeclove-school-management' )}
            name="staff_onboarding.required_documents"
            control={control}
            placeholder={__( 'e.g. Resume or CV', 'codeclove-school-management' )}
            emptyText={__( 'No required documents defined.', 'codeclove-school-management' )}
          />
        </div>

        <div className="col-span-full grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-border">
          <StringListEditor
            embedded
            title={__( 'Allowed Statuses', 'codeclove-school-management' )}
            name="staff_onboarding.allowed_statuses"
            control={control}
            placeholder={__( 'e.g. interview_scheduled', 'codeclove-school-management' )}
            emptyText={__( 'No statuses defined.', 'codeclove-school-management' )}
          />
          <StringListEditor
            embedded
            title={__( 'Verification Fields', 'codeclove-school-management' )}
            name="staff_onboarding.verification_fields"
            control={control}
            placeholder={__( 'e.g. email', 'codeclove-school-management' )}
            emptyText={__( 'No verification fields defined.', 'codeclove-school-management' )}
          />
        </div>
      </FormGroup>
    </div>
  )
}
