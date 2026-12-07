/**
 * Shared notification template definitions.
 */

import { __ } from '@/lib/i18n'

export interface NotificationTemplateDef {
  key: string
  title: string
  desc: string
  placeholders: string[]
}

const BASE_NOTIFICATION_TEMPLATES: NotificationTemplateDef[] = [
  {
    key: 'admission_received',
    title: __( 'New Admission Received', 'codeclove-school-management' ),
    desc: __( 'When an online admission application is submitted.', 'codeclove-school-management' ),
    placeholders: ['{school_name}', '{school_email}', '{student_name}', '{reference_number}', '{guardian_name}', '{guardian_email}'],
  },
  {
    key: 'admission_status_changed',
    title: __( 'Admission Status Changed', 'codeclove-school-management' ),
    desc: __( 'When an application status is updated.', 'codeclove-school-management' ),
    placeholders: ['{school_name}', '{school_email}', '{student_name}', '{guardian_name}', '{reference_number}', '{status}'],
  },
  {
    key: 'payment_recorded',
    title: __( 'Payment Receipt', 'codeclove-school-management' ),
    desc: __( 'When a fee payment is recorded.', 'codeclove-school-management' ),
    placeholders: ['{school_name}', '{school_email}', '{invoice_number}', '{amount}', '{payment_date}', '{payment_method}', '{payment_reference}', '{balance}', '{guardian_name}'],
  },
  {
    key: 'attendance_alert',
    title: __( 'Attendance Alert', 'codeclove-school-management' ),
    desc: __( 'When a student is marked absent or late.', 'codeclove-school-management' ),
    placeholders: ['{school_name}', '{school_email}', '{student_name}', '{guardian_name}', '{status}', '{date}'],
  },
  {
    key: 'fee_reminder',
    title: __( 'Fee Payment Reminder', 'codeclove-school-management' ),
    desc: __( 'Reminder before an invoice due date.', 'codeclove-school-management' ),
    placeholders: ['{school_name}', '{school_email}', '{invoice_number}', '{amount}', '{due_date}', '{balance}', '{guardian_name}'],
  },
  {
    key: 'invoice_issued',
    title: __( 'Invoice Issued', 'codeclove-school-management' ),
    desc: __( 'When a new fee invoice is issued.', 'codeclove-school-management' ),
    placeholders: ['{school_name}', '{school_email}', '{invoice_number}', '{amount}', '{due_date}', '{guardian_name}'],
  },
  {
    key: 'invoice_overdue',
    title: __( 'Overdue Fee Notice', 'codeclove-school-management' ),
    desc: __( 'When an invoice passes its due date.', 'codeclove-school-management' ),
    placeholders: ['{school_name}', '{school_email}', '{invoice_number}', '{balance}', '{due_date}', '{guardian_name}'],
  },
  {
    key: 'payment_reversed',
    title: __( 'Payment Reversed', 'codeclove-school-management' ),
    desc: __( 'When a payment is cancelled or refunded.', 'codeclove-school-management' ),
    placeholders: ['{school_name}', '{school_email}', '{payment_number}', '{amount}', '{invoice_number}', '{guardian_name}'],
  },
]

export const OMITTED_SHORT_PLACEHOLDERS = [
  '{guardian_email}',
  '{payment_date}',
  '{payment_method}',
  '{payment_reference}',
] as const

export function getNotificationTemplates(omitPlaceholders: readonly string[] = []): NotificationTemplateDef[] {
  if (omitPlaceholders.length === 0) {
    return BASE_NOTIFICATION_TEMPLATES
  }

  return BASE_NOTIFICATION_TEMPLATES.map((tpl) => ({
    ...tpl,
    placeholders: tpl.placeholders.filter((ph) => !omitPlaceholders.includes(ph)),
  }))
}
