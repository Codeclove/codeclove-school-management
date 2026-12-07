/**
 * Tab: Admissions — public intake toggles, workflow defaults, alerts, and checklists.
 */

import { useMemo } from 'react'
import { Users, Sliders } from 'lucide-react'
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

interface AdmissionsTabProps {
  register: Register
  control: Control<CodeCloveSettings>
}

export function AdmissionsTab({ register, control }: AdmissionsTabProps) {
  const admissionStatusOptions = useMemo(() => [
    { value: 'inquiry',             label: __( 'Inquiry', 'codeclove-school-management' ) },
    { value: 'submitted',           label: __( 'Submitted', 'codeclove-school-management' ) },
    { value: 'under_review',        label: __( 'Under Review', 'codeclove-school-management' ) },
    { value: 'more_info_needed',    label: __( 'More Info Needed', 'codeclove-school-management' ) },
    { value: 'interview_scheduled', label: __( 'Interview Scheduled', 'codeclove-school-management' ) },
    { value: 'accepted',            label: __( 'Accepted', 'codeclove-school-management' ) },
    { value: 'waitlisted',          label: __( 'Waitlisted', 'codeclove-school-management' ) },
    { value: 'rejected',            label: __( 'Rejected', 'codeclove-school-management' ) },
    { value: 'admitted',            label: __( 'Admitted', 'codeclove-school-management' ) },
    { value: 'withdrawn',           label: __( 'Withdrawn', 'codeclove-school-management' ) },
  ], [])

  return (
    <div className="space-y-6">
      <FormGroup
        title={__( 'Public Portal & Enrollment', 'codeclove-school-management' )}
        description={__( 'Public admissions forms and automatic enrollment.', 'codeclove-school-management' )}
        icon={Users}
        cols={1}
      >
        <div className="col-span-full divide-y divide-border">
          <div className="pb-2.5">
            <FormCheckbox
              label={__( 'Public Admission Form', 'codeclove-school-management' )}
              name="admissions.enable_public_form"
              control={control}
              description={__( 'Allow prospective families to submit applications online.', 'codeclove-school-management' )}
            />
          </div>
          <div className="py-2.5">
            <FormCheckbox
              label={__( 'Public Status Lookup', 'codeclove-school-management' )}
              name="admissions.enable_status_lookup"
              control={control}
              description={__( 'Allow applicants to check review progress using their reference number.', 'codeclove-school-management' )}
            />
          </div>
          <div className="pt-2.5">
            <FormCheckbox
              label={__( 'Auto-Convert Accepted Applications', 'codeclove-school-management' )}
              name="admissions.auto_convert"
              control={control}
              description={__( 'Automatically create a student record when an application is marked Accepted.', 'codeclove-school-management' )}
            />
          </div>
        </div>
      </FormGroup>

      <FormGroup
        title={__( 'Workflow & Notifications', 'codeclove-school-management' )}
        description={__( 'Default intake status, alert emails, and application requirements.', 'codeclove-school-management' )}
        icon={Sliders}
      >
        <FormSelect
          label={__( 'Default Status', 'codeclove-school-management' )}
          name="admissions.default_status"
          register={register}
          options={admissionStatusOptions}
        />
        <FormInput
          label={__( 'Notification Recipients', 'codeclove-school-management' )}
          name="admissions.notification_recipients"
          register={register}
          placeholder={__( 'e.g. admissions@school.edu, admin@school.edu', 'codeclove-school-management' )}
        />

        <div className="col-span-full pt-4 border-t border-border">
          <StringListEditor
            embedded
            title={__( 'Required Documents', 'codeclove-school-management' )}
            name="admissions.required_documents"
            control={control}
            placeholder={__( 'e.g. Birth Certificate', 'codeclove-school-management' )}
            emptyText={__( 'No required documents defined.', 'codeclove-school-management' )}
          />
        </div>

        <div className="col-span-full grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-border">
          <StringListEditor
            embedded
            title={__( 'Allowed Statuses', 'codeclove-school-management' )}
            name="admissions.allowed_statuses"
            control={control}
            placeholder={__( 'e.g. waitlisted', 'codeclove-school-management' )}
            emptyText={__( 'No statuses defined.', 'codeclove-school-management' )}
          />
          <StringListEditor
            embedded
            title={__( 'Verification Fields', 'codeclove-school-management' )}
            name="admissions.verification_fields"
            control={control}
            placeholder={__( 'e.g. student_date_of_birth', 'codeclove-school-management' )}
            emptyText={__( 'No verification fields defined.', 'codeclove-school-management' )}
          />
        </div>
      </FormGroup>
    </div>
  )
}
