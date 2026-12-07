/**
 * Tab: Email Alerts — outgoing mail driver, SMTP relay, test delivery, and templates.
 */

import { useMemo, useState } from 'react'
import { Bell, Mail } from 'lucide-react'
import type {
  Control,
  UseFormRegister,
  UseFormSetValue,
  UseFormWatch,
} from 'react-hook-form'
import type { CodeCloveSettings } from '@/api/settings'
import { useSendTestEmail } from '@/api/settings'
import {
  FormCheckbox,
  FormGroupHeader,
  FormInput,
  FormSelect,
} from '../components/SettingsFormPrimitives'
import { Card, Input } from '@/components/ui'
import {
  NotificationTemplatesCard,
  NotificationTestSection,
  type NotificationTestResult,
} from '../components/NotificationShared'
import { getNotificationTemplates } from '../components/notification-helpers'
import { __ } from '@/lib/i18n'

type Register = UseFormRegister<CodeCloveSettings>

interface NotificationsTabProps {
  register: Register
  control: Control<CodeCloveSettings>
  watch: UseFormWatch<CodeCloveSettings>
  setValue?: UseFormSetValue<CodeCloveSettings>
}

export function NotificationsTab({ register, control, watch, setValue }: NotificationsTabProps) {
  const mailDriver = watch('notifications.mail_driver') as 'wp_mail' | 'smtp' | undefined

  const driverOptions = useMemo(() => [
    { value: 'wp_mail', label: __( 'WordPress Mail (wp_mail)', 'codeclove-school-management' ) },
    { value: 'smtp',    label: __( 'Custom SMTP Server', 'codeclove-school-management' ) },
  ], [])

  const secureOptions = useMemo(() => [
    { value: 'none', label: __( 'None', 'codeclove-school-management' ) },
    { value: 'ssl',  label: __( 'SSL', 'codeclove-school-management' ) },
    { value: 'tls',  label: __( 'TLS', 'codeclove-school-management' ) },
  ], [])

  const templates = useMemo(() => getNotificationTemplates(), [])

  const [testEmail, setTestEmail] = useState('')
  const [testResult, setTestResult] = useState<NotificationTestResult | null>(null)
  const sendTestEmail = useSendTestEmail()

  async function handleSendTest() {
    const email = testEmail.trim()
    if (!email) {
      setTestResult({
        success: false,
        title: __( 'Invalid Address', 'codeclove-school-management' ),
        message: __( 'Enter a valid recipient email address.', 'codeclove-school-management' ),
      })
      return
    }

    setTestResult(null)
    try {
      const success = await sendTestEmail.mutateAsync({ email })
      setTestResult(
        success
          ? {
              success: true,
              title: __( 'Test Email Sent', 'codeclove-school-management' ),
              message: __( 'Check the recipient inbox to confirm delivery.', 'codeclove-school-management' ),
            }
          : {
              success: false,
              title: __( 'Delivery Failed', 'codeclove-school-management' ),
              message: __( 'Mail server rejected or failed to send the message.', 'codeclove-school-management' ),
            }
      )
    } catch (err: unknown) {
      setTestResult({
        success: false,
        title: __( 'Delivery Failed', 'codeclove-school-management' ),
        message: err instanceof Error ? err.message : __( 'Failed to send test email.', 'codeclove-school-management' ),
      })
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-5">
        <FormGroupHeader
          title={__( 'Email Delivery', 'codeclove-school-management' )}
          description={__( 'Outgoing mail transport, sender identity, and delivery check.', 'codeclove-school-management' )}
          icon={Mail}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormSelect
            label={__( 'Mail Driver', 'codeclove-school-management' )}
            name="notifications.mail_driver"
            control={control}
            options={driverOptions}
          />
          <div className="hidden md:flex items-center h-8 self-end text-xs text-text-muted">
            {mailDriver === 'smtp'
              ? __( 'Routes outgoing mail through your custom SMTP relay.', 'codeclove-school-management' )
              : __( 'Uses WordPress default wp_mail() transport.', 'codeclove-school-management' )}
          </div>
          <FormInput
            label={__( 'Sender Name', 'codeclove-school-management' )}
            name="notifications.sender_name"
            register={register}
            placeholder={__( 'e.g. Oakridge Academy', 'codeclove-school-management' )}
          />
          <FormInput
            label={__( 'Sender Email', 'codeclove-school-management' )}
            name="notifications.sender_email"
            register={register}
            type="email"
            placeholder={__( 'e.g. notifications@oakridge.edu', 'codeclove-school-management' )}
          />
        </div>

        {mailDriver === 'smtp' && (
          <div className="pt-5 border-t border-border space-y-4">
            <div>
              <h4 className="text-sm font-semibold text-text leading-tight">
                {__( 'SMTP Relay Credentials', 'codeclove-school-management' )}
              </h4>
              <p className="text-xs text-text-muted mt-0.5 leading-normal">
                {__( 'Server host, encryption, and authentication details.', 'codeclove-school-management' )}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormInput
                label={__( 'SMTP Host', 'codeclove-school-management' )}
                name="notifications.smtp_host"
                register={register}
                placeholder="smtp.mailgun.org"
                autoComplete="off"
                inputClassName="font-mono"
              />
              <div className="space-y-1 min-w-0">
                <label htmlFor="notifications-smtp-port" className="block text-sm font-medium text-text leading-tight">
                  {__( 'SMTP Port', 'codeclove-school-management' )}
                </label>
                <Input
                  id="notifications-smtp-port"
                  type="number"
                  min={1}
                  max={65535}
                  placeholder="587"
                  {...register('notifications.smtp_port', {
                    setValueAs: (v: unknown) => (v === '' || Number.isNaN(Number(v)) ? undefined : Number(v)),
                  })}
                  className="font-mono tabular-nums"
                />
              </div>
              <FormSelect
                label={__( 'Encryption', 'codeclove-school-management' )}
                name="notifications.smtp_secure"
                control={control}
                options={secureOptions}
              />
              <div className="space-y-1 min-w-0">
                <span className="block text-sm font-medium text-text leading-tight">
                  {__( 'Authentication', 'codeclove-school-management' )}
                </span>
                <div className="h-8 flex items-center">
                  <FormCheckbox
                    label={__( 'Require username and password', 'codeclove-school-management' )}
                    name="notifications.smtp_auth"
                    control={control}
                  />
                </div>
              </div>
              <FormInput
                label={__( 'SMTP Username', 'codeclove-school-management' )}
                name="notifications.smtp_username"
                register={register}
                placeholder={__( 'Username or email', 'codeclove-school-management' )}
                autoComplete="off"
                inputClassName="font-mono"
              />
              <FormInput
                label={__( 'SMTP Password', 'codeclove-school-management' )}
                name="notifications.smtp_password"
                register={register}
                type="password"
                autoComplete="new-password"
                placeholder={__( 'SMTP password', 'codeclove-school-management' )}
              />
            </div>
          </div>
        )}

        <NotificationTestSection
          title={__( 'Send Test Email', 'codeclove-school-management' )}
          description={__( 'Sends using your last saved delivery settings.', 'codeclove-school-management' )}
          inputLabel={__( 'Recipient Email', 'codeclove-school-management' )}
          inputType="email"
          inputPlaceholder="recipient@example.com"
          buttonLabel={__( 'Send Test', 'codeclove-school-management' )}
          value={testEmail}
          onChange={setTestEmail}
          onSend={() => void handleSendTest()}
          isPending={sendTestEmail.isPending}
          result={testResult}
        />
      </Card>

      <NotificationTemplatesCard
        title={__( 'Email Templates', 'codeclove-school-management' )}
        description={__( 'Toggle alerts, adjust recipients, or customize subjects and body copy.', 'codeclove-school-management' )}
        icon={Bell}
        templates={templates}
        fieldPrefix="notifications.templates"
        register={register}
        control={control}
        watch={watch}
        setValue={setValue}
        showSubject
        staffRecipientEvents={['admission_received']}
        bodyRows={8}
        bodyLabel={__( 'Message Body', 'codeclove-school-management' )}
        bodyPlaceholder={__( 'Write email message…', 'codeclove-school-management' )}
      />
    </div>
  )
}
