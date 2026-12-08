/**
 * Tab: System — environment info, maintenance & sample data actions, retention, and dev tools.
 */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Server, Sliders, RefreshCw, AlertTriangle, LifeBuoy, FileText, Sparkles, Trash2 } from 'lucide-react'
import { useFeedbackModal } from '@/lib/feedback-context'
import type { Control, UseFormRegister } from 'react-hook-form'
import type { CodeCloveSettings } from '@/api/settings'
import { clearSettingsCache, resetAndSeedDatabase, useApiHealth, useTrashStats, usePurgeTrash } from '@/api/settings'
import { importDemoData, clearDemoData, useDemoDataStatus, type DemoDataResult } from '@/api/demo-data'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/lib/toast'
import { Badge, Button, Card, Input, Skeleton, Spinner } from '@/components/ui'
import { FormGroupHeader, FormCheckbox } from '../components/SettingsFormPrimitives'
import { useConfirm } from '@/lib/confirm'
import { __, sprintf } from '@/lib/i18n'
import { ROUTES, PERMISSIONS } from '@/lib/constants'
import { usePermissions } from '@/lib/permissions'

interface SystemTabProps {
  settings: CodeCloveSettings
  control: Control<CodeCloveSettings>
  register: UseFormRegister<CodeCloveSettings>
}

export function SystemTab({ settings, control, register }: SystemTabProps) {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const canLaunchSetup = can(PERMISSIONS.SETTINGS_MANAGE)
  const confirm = useConfirm()
  const { openFeedback } = useFeedbackModal()
  const queryClient = useQueryClient()
  const toast = useToast()

  const isPro = window.CodeCloveConfig?.isPro ?? false
  const isPaid = window.CodeCloveConfig?.isPaid ?? false
  const isDemo = window.CodeCloveConfig?.isDemo ?? false
  const devMode = Boolean(window.CodeCloveConfig?.devMode)

  const { data: demoStatus } = useDemoDataStatus()
  const { data: trashStats } = useTrashStats()
  const { data: health } = useApiHealth()
  const purgeTrashMutation = usePurgeTrash()

  const [clearingCache, setClearingCache] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [importingDemo, setImportingDemo] = useState(false)
  const [clearingDemo, setClearingDemo] = useState(false)

  async function runSampleAction(
    action: () => Promise<DemoDataResult>,
    setPending: (pending: boolean) => void,
    defaultSuccess: string,
    defaultError: string
  ) {
    setPending(true)
    try {
      const res = await action()
      const text = res.message || defaultSuccess
      if (res.success) {
        toast.success(text)
        await queryClient.invalidateQueries({ queryKey: ['codeclove'] })
      } else {
        toast.error(text)
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : defaultError)
    } finally {
      setPending(false)
    }
  }

  function handleImportDemoData() {
    void runSampleAction(
      importDemoData,
      setImportingDemo,
      __( 'Sample data imported successfully.', 'codeclove-school-management' ),
      __( 'Failed to import sample data.', 'codeclove-school-management' )
    )
  }

  async function handleClearDemoData() {
    const isConfirmed = await confirm({
      title: __( 'Clear sample data?', 'codeclove-school-management' ),
      message: __( 'This will remove all generated sample records while keeping your school configuration intact.', 'codeclove-school-management' ),
      variant: 'danger',
      confirmText: __( 'Clear Sample Data', 'codeclove-school-management' ),
    })
    if (!isConfirmed) return

    await runSampleAction(
      clearDemoData,
      setClearingDemo,
      __( 'Sample data cleared successfully.', 'codeclove-school-management' ),
      __( 'Failed to clear sample data.', 'codeclove-school-management' )
    )
  }

  async function handleClearCache() {
    setClearingCache(true)
    try {
      const result = await clearSettingsCache()
      toast.success(result || __( 'Settings cache cleared.', 'codeclove-school-management' ))
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : __( 'Failed to clear cache.', 'codeclove-school-management' ))
    } finally {
      setClearingCache(false)
    }
  }

  async function handlePurgeTrash() {
    const count = trashStats?.total || 0
    const isConfirmed = await confirm({
      title: __( 'Purge trashed records?', 'codeclove-school-management' ),
      message: sprintf(
        __( 'Permanently delete %d trashed records? This action cannot be undone.', 'codeclove-school-management' ),
        count
      ),
      variant: 'danger',
      confirmText: __( 'Purge Trash', 'codeclove-school-management' ),
    })
    if (!isConfirmed) return

    purgeTrashMutation.mutate(undefined, {
      onSuccess: (res) => {
        toast.success(res.message || __( 'Trashed records deleted.', 'codeclove-school-management' ))
      },
      onError: (err) => {
        toast.error(err.message || __( 'Failed to purge trashed records.', 'codeclove-school-management' ))
      },
    })
  }

  async function handleResetAndSeed() {
    const isConfirmed = await confirm({
      title: __( 'Reset and seed database?', 'codeclove-school-management' ),
      message: __( 'This will delete all live school records and populate the database with fresh test data. This action cannot be undone.', 'codeclove-school-management' ),
      variant: 'danger',
      confirmText: __( 'Reset & Seed', 'codeclove-school-management' ),
    })
    if (!isConfirmed) return

    setSeeding(true)
    try {
      const result = await resetAndSeedDatabase()
      toast.success(result || __( 'Database reset and seeded.', 'codeclove-school-management' ))
      await queryClient.invalidateQueries({ queryKey: ['codeclove'] })
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : __( 'Failed to reset and seed database.', 'codeclove-school-management' ))
    } finally {
      setSeeding(false)
    }
  }

  const demoBusy = importingDemo || clearingDemo
  const trashTotal = trashStats?.total ?? 0

  function renderTrashDescription() {
    if (!trashStats) {
      return <Skeleton className="h-4 w-52 mt-1" />
    }
    if (trashTotal === 0) {
      return (
        <p className="text-xs text-text-muted leading-normal">
          {__( 'No trashed records in database.', 'codeclove-school-management' )}
        </p>
      )
    }
    return (
      <p className="text-xs text-text-muted leading-normal tabular-nums">
        {sprintf(
          __( '%1$d students · %2$d staff · %3$d invoices awaiting permanent deletion.', 'codeclove-school-management' ),
          trashStats.students || 0,
          trashStats.staff || 0,
          trashStats.invoices || 0
        )}
      </p>
    )
  }

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-4">
        <FormGroupHeader
          title={__( 'Environment', 'codeclove-school-management' )}
          description={__( 'Installed versions and server limits.', 'codeclove-school-management' )}
          icon={Server}
        />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <SystemInfoCell label={__( 'Database Schema', 'codeclove-school-management' )} value={`v${settings.schema_version}`} />
          <SystemInfoCell label={__( 'Plugin Version', 'codeclove-school-management' )} value={`v${settings.plugin_version}`} />
          <SystemInfoCell
            label={__( 'PHP Runtime', 'codeclove-school-management' )}
            value={health ? `${health.php_version} (${health.php_memory_limit})` : undefined}
          />
          <SystemInfoCell
            label={__( 'Max Upload', 'codeclove-school-management' )}
            value={health?.max_upload_size}
          />
        </div>
      </Card>

      <Card className="p-6 space-y-4">
        <FormGroupHeader
          title={__( 'Maintenance & Data', 'codeclove-school-management' )}
          description={__( 'Cache cleanup, deleted records, and sample data tools.', 'codeclove-school-management' )}
          icon={Sliders}
        />

        <div className="divide-y divide-border">
          {canLaunchSetup && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3 first:pt-1">
              <div className="space-y-0.5">
                <div className="text-sm font-medium text-text">
                  {__( 'Setup Wizard', 'codeclove-school-management' )}
                </div>
                <p className="text-xs text-text-muted leading-normal">
                  {__( 'Re-open the guided setup wizard to review school profile, structure, school year, or website pages.', 'codeclove-school-management' )}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => navigate(ROUTES.SETUP)}
                className="gap-1.5 shrink-0"
              >
                <Sparkles size={13} />
                {__( 'Launch Setup Wizard', 'codeclove-school-management' )}
              </Button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3 first:pt-1">
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-text">
                {__( 'Cache & Diagnostics', 'codeclove-school-management' )}
              </div>
              <p className="text-xs text-text-muted leading-normal">
                {__( 'Clear cached settings or open system support.', 'codeclove-school-management' )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleClearCache()}
                disabled={clearingCache}
                className="gap-1.5"
              >
                {clearingCache ? <Spinner size="xs" /> : <RefreshCw size={13} />}
                {clearingCache ? __( 'Clearing…', 'codeclove-school-management' ) : __( 'Clear Cache', 'codeclove-school-management' )}
              </Button>
              {!isDemo && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openFeedback({ area: 'Settings' })}
                  className="gap-1.5"
                >
                  <LifeBuoy size={13} />
                  {isPaid ? __( 'Diagnostics & Feedback', 'codeclove-school-management' ) : __( 'Help & Support', 'codeclove-school-management' )}
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-text">
                  {__( 'Trashed Records', 'codeclove-school-management' )}
                </span>
                {trashStats && trashTotal > 0 && (
                  <Badge variant="default" size="sm" className="tabular-nums">
                    {trashTotal}
                  </Badge>
                )}
              </div>
              {renderTrashDescription()}
            </div>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => void handlePurgeTrash()}
              disabled={trashTotal === 0 || purgeTrashMutation.isPending}
              className="gap-1.5 shrink-0 self-start sm:self-auto"
            >
              {purgeTrashMutation.isPending ? <Spinner size="xs" /> : <Trash2 size={13} />}
              {purgeTrashMutation.isPending ? __( 'Purging…', 'codeclove-school-management' ) : __( 'Purge Trash', 'codeclove-school-management' )}
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3 last:pb-1">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-text">
                  {__( 'Sample Data', 'codeclove-school-management' )}
                </span>
                {demoStatus?.imported && (
                  <Badge variant="success" size="sm" dot>
                    {__( 'Active', 'codeclove-school-management' )}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-text-muted leading-normal">
                {__( 'Populate sample classes, students, staff, and invoices for testing.', 'codeclove-school-management' )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={handleImportDemoData}
                disabled={demoBusy}
                className="gap-1.5"
              >
                {importingDemo ? <Spinner size="xs" /> : <Sparkles size={13} />}
                {importingDemo ? __( 'Importing…', 'codeclove-school-management' ) : __( 'Import Sample Data', 'codeclove-school-management' )}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleClearDemoData()}
                disabled={demoBusy}
                className="gap-1.5"
              >
                {clearingDemo ? <Spinner size="xs" /> : <Trash2 size={13} />}
                {clearingDemo ? __( 'Clearing…', 'codeclove-school-management' ) : __( 'Clear Sample Data', 'codeclove-school-management' )}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {isPro && (
        <Card className="p-6 space-y-4">
          <FormGroupHeader
            title={__( 'Logging & Data Retention', 'codeclove-school-management' )}
            description={__( 'Execution logs and automated activity log retention.', 'codeclove-school-management' )}
            icon={FileText}
          />

          <div className="divide-y divide-border">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3 first:pt-1">
              <div className="space-y-0.5 pe-4">
                <label htmlFor="system-debug-logging" className="text-sm font-medium text-text cursor-pointer">
                  {__( 'Debug Execution Logging', 'codeclove-school-management' )}
                </label>
                <p className="text-xs text-text-muted leading-normal">
                  {__( 'Write detailed API and database logs for troubleshooting. Keep off in production.', 'codeclove-school-management' )}
                </p>
              </div>
              <div className="shrink-0">
                <FormCheckbox
                  id="system-debug-logging"
                  label=""
                  name="system.debug_logging"
                  control={control}
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3 last:pb-1">
              <div className="space-y-0.5 pe-4">
                <label htmlFor="system-log-retention" className="text-sm font-medium text-text">
                  {__( 'Activity Log Retention', 'codeclove-school-management' )}
                </label>
                <p className="text-xs text-text-muted leading-normal">
                  {__( 'Automatically prune activity logs older than specified days (0 keeps forever).', 'codeclove-school-management' )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Input
                  id="system-log-retention"
                  type="number"
                  min={0}
                  placeholder="0"
                  {...register('system.log_retention_days', {
                    setValueAs: (v: unknown) => (v === '' || Number.isNaN(Number(v)) ? 0 : Number(v)),
                  })}
                  className="w-20 font-mono tabular-nums text-center"
                />
                <span className="text-xs text-text-muted font-medium select-none">
                  {__( 'days', 'codeclove-school-management' )}
                </span>
              </div>
            </div>
          </div>
        </Card>
      )}

      {devMode && (
        <Card className="p-6 space-y-4 border-danger/30">
          <FormGroupHeader
            title={__( 'Developer Utilities', 'codeclove-school-management' )}
            description={__( 'Delete all live records and re-seed fresh test data.', 'codeclove-school-management' )}
            icon={AlertTriangle}
          />
          <div>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => void handleResetAndSeed()}
              disabled={seeding}
              className="gap-1.5"
            >
              {seeding ? <Spinner size="xs" /> : <RefreshCw size={13} />}
              {seeding ? __( 'Resetting Database…', 'codeclove-school-management' ) : __( 'Reset & Seed Test Data', 'codeclove-school-management' )}
            </Button>
          </div>
        </Card>
      )}
    </div>
  )
}

function SystemInfoCell({ label, value }: { label: string; value?: string | number }) {
  return (
    <div className="border border-border p-3 rounded-lg bg-bg-surface space-y-1">
      <span className="text-xs text-text-muted block">{label}</span>
      {value !== undefined ? (
        <p className="text-sm font-semibold font-mono tabular-nums text-text truncate">{value}</p>
      ) : (
        <Skeleton className="h-5 w-24" />
      )}
    </div>
  )
}

