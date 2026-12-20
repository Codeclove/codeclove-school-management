/**
 * Tab: Pages & Shortcodes — clean page provisioning, linking, and shortcode reference.
 */

import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  FileEdit,
  FilePlus2,
  FileText,
  LayoutDashboard,
  Link2,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Search,
  Send,
  Smartphone,
  Unlink,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  searchShortcodePages,
  useCreateShortcodePages,
  useShortcodePages,
  useUpdateShortcodePage,
  type CodeCloveSettings,
  type ShortcodePageItem,
  type ShortcodePageKey,
  type WpPageOption,
} from '@/api/settings'
import {
  Alert,
  Badge,
  Button,
  Card,
  Combobox,
  Dropdown,
  DropdownItem,
  DropdownSeparator,
  Input,
  Skeleton,
  Spinner,
  Tooltip,
} from '@/components/ui'
import { FormGroupHeader } from '../components/SettingsFormPrimitives'
import { useToast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { __, sprintf } from '@/lib/i18n'

const SECTIONS: Array<{
  id: 'portal' | 'mobile' | 'admissions' | 'careers'
  title: string
  description: string
  icon: LucideIcon
}> = [
  {
    id: 'portal',
    title: __( 'Student & Parent Portal', 'codeclove-school-management' ),
    description: __( 'Self-service portal page for students and guardians.', 'codeclove-school-management' ),
    icon: LayoutDashboard,
  },
  {
    id: 'mobile',
    title: __( 'Mobile App', 'codeclove-school-management' ),
    description: __( 'Public onboarding page with QR code, setup steps, and Copy URL button.', 'codeclove-school-management' ),
    icon: Smartphone,
  },
  {
    id: 'admissions',
    title: __( 'Student Admissions & Inquiries', 'codeclove-school-management' ),
    description: __( 'Public inquiry, admission application, and status lookup pages.', 'codeclove-school-management' ),
    icon: FileText,
  },
  {
    id: 'careers',
    title: __( 'Careers & Staff Recruitment', 'codeclove-school-management' ),
    description: __( 'Public staff application and candidate status lookup pages.', 'codeclove-school-management' ),
    icon: Briefcase,
  },
]

const STATUS_BADGES: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'default' }> = {
  publish: { label: __( 'Published', 'codeclove-school-management' ), variant: 'success' },
  draft:   { label: __( 'Draft', 'codeclove-school-management' ),     variant: 'warning' },
  pending: { label: __( 'Pending', 'codeclove-school-management' ),   variant: 'warning' },
  future:  { label: __( 'Scheduled', 'codeclove-school-management' ), variant: 'info' },
  private: { label: __( 'Private', 'codeclove-school-management' ),   variant: 'warning' },
  trash:   { label: __( 'Trashed', 'codeclove-school-management' ),   variant: 'danger' },
}

type UpdateAction = 'link' | 'unlink' | 'update_slug' | 'publish' | 'restore' | 'append_shortcode'

interface PageActionPayload {
  action: UpdateAction
  page_id?: number
  slug?: string
  status?: 'publish' | 'draft'
}

interface RowNotice {
  tone: 'danger' | 'warning' | 'info'
  message: string
  actionLabel?: string
  onAction?: () => void
}

export function ShortcodesTab(_props: { settings?: CodeCloveSettings }) {
  const toast = useToast()
  const { data: overview, isLoading, isError, refetch } = useShortcodePages()
  const createMutation = useCreateShortcodePages()
  const updateMutation = useUpdateShortcodePage()

  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [copiedValue, setCopiedValue] = useState<string | null>(null)
  const [extraPages, setExtraPages] = useState<WpPageOption[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [searching, setSearching] = useState(false)

  function copyText(value: string, feedback: string) {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopiedValue(value)
      toast.success(feedback)
      setTimeout(() => setCopiedValue((cur) => (cur === value ? null : cur)), 2000)
    })
  }

  async function runBusy<T>(
    key: string,
    fn: () => Promise<T>,
    fallbackError: string
  ): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
    setBusyKey(key)
    try {
      const data = await fn()
      return { ok: true, data }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : fallbackError
      toast.error(msg)
      return { ok: false, error: msg }
    } finally {
      setBusyKey(null)
    }
  }

  const pageOptions = useMemo(() => {
    const byId = new Map<number, WpPageOption>()
    for (const p of overview?.pages ?? []) byId.set(p.id, p)
    for (const p of extraPages) if (!byId.has(p.id)) byId.set(p.id, p)

    return Array.from(byId.values()).map((page) => ({
      value: String(page.id),
      label: page.title,
      description: `/${page.slug || ''}`,
      keywords: [page.slug, page.status, String(page.id)],
    }))
  }, [overview?.pages, extraPages])

  async function handleSearchPages() {
    const q = searchQuery.trim()
    if (!q) return
    setSearching(true)
    try {
      const results = await searchShortcodePages(q)
      setExtraPages((prev) => {
        const merged = new Map<number, WpPageOption>(prev.map((p) => [p.id, p]))
        for (const p of results) merged.set(p.id, p)
        return Array.from(merged.values())
      })
      if (results.length === 0) {
        toast.info(__( 'No matching WordPress pages found.', 'codeclove-school-management' ))
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : __( 'Failed to search pages.', 'codeclove-school-management' ))
    } finally {
      setSearching(false)
    }
  }

  async function handleCreateMissing() {
    const res = await runBusy(
      'all',
      () => createMutation.mutateAsync({ key: 'all', status: 'publish', adopt_existing: true }),
      __( 'Failed to create pages.', 'codeclove-school-management' )
    )
    if (!res.ok) return

    const created = res.data.created_count ?? 0
    const adopted = res.data.adopted_count ?? 0
    if (created === 0 && adopted === 0) {
      toast.info(__( 'All pages are already configured.', 'codeclove-school-management' ))
    } else {
      toast.success(
        sprintf( __( 'Ready: %1$d created, %2$d linked.', 'codeclove-school-management' ), created, adopted )
      )
    }
  }

  async function handleCreateSingle(key: ShortcodePageKey) {
    const res = await runBusy(
      key,
      () => createMutation.mutateAsync({ key, status: 'publish', adopt_existing: true }),
      __( 'Failed to create page.', 'codeclove-school-management' )
    )
    if (!res.ok) return

    if (res.data.action === 'adopted_existing') {
      toast.success(__( 'Linked existing page.', 'codeclove-school-management' ))
    } else if (res.data.slug_suffixed) {
      toast.info(__( 'Page created with an indexed slug due to an existing URL.', 'codeclove-school-management' ))
    } else {
      toast.success(__( 'Page created and published.', 'codeclove-school-management' ))
    }
  }

  async function handleUpdate(key: ShortcodePageKey, payload: PageActionPayload, successMessage: string) {
    const res = await runBusy(
      key,
      () => updateMutation.mutateAsync({ key, ...payload }),
      __( 'Failed to update page.', 'codeclove-school-management' )
    )
    if (res.ok) toast.success(successMessage)
    return res
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }

  if (isError || !overview) {
    return (
      <Alert variant="danger" title={__( 'Failed to load pages', 'codeclove-school-management' )}>
        <div className="flex items-center justify-between gap-3 mt-1">
          <span>{__( 'Could not retrieve WordPress page mappings.', 'codeclove-school-management' )}</span>
          <Button type="button" size="sm" variant="secondary" onClick={() => void refetch()}>
            {__( 'Retry', 'codeclove-school-management' )}
          </Button>
        </div>
      </Alert>
    )
  }

  const { summary, items, can_manage_pages, can_publish, can_edit_pages, has_more_pages } = overview
  const showTopBar = summary.missing > 0 || !can_manage_pages || has_more_pages

  return (
    <div className="space-y-6">
      {showTopBar && (
        <div className="space-y-3">
          {!can_manage_pages && (
            <Alert variant="info">
              {__( 'WordPress page editing permission is required to create or link pages.', 'codeclove-school-management' )}
            </Alert>
          )}

          {(summary.missing > 0 || has_more_pages) && (
            <Card className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm text-text">
                <span className="font-medium">
                  {sprintf( __( '%1$d of %2$d pages published', 'codeclove-school-management' ), summary.published, summary.total )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {has_more_pages && can_edit_pages && (
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void handleSearchPages()
                        }
                      }}
                      placeholder={__( 'Find older WP page…', 'codeclove-school-management' )}
                      className="w-44 text-xs"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      disabled={searching || !searchQuery.trim()}
                      onClick={() => void handleSearchPages()}
                      aria-label={__( 'Search WordPress pages', 'codeclove-school-management' )}
                    >
                      {searching ? <Spinner size="xs" /> : <Search size={14} />}
                    </Button>
                  </div>
                )}

                {can_manage_pages && summary.missing > 0 && (
                  <Button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleCreateMissing()}
                    className="gap-1.5 text-xs ps-2.5 pe-3.5"
                  >
                    {busyKey === 'all' ? <Spinner size="xs" /> : <FilePlus2 size={14} />}
                    {busyKey === 'all'
                      ? __( 'Creating…', 'codeclove-school-management' )
                      : sprintf( __( 'Create Missing Pages (%d)', 'codeclove-school-management' ), summary.missing )}
                  </Button>
                )}
              </div>
            </Card>
          )}
        </div>
      )}

      {SECTIONS.map((section) => {
        const sectionItems = items.filter((item) => item.section === section.id)
        if (sectionItems.length === 0) return null

        return (
          <Card key={section.id} className="p-6 space-y-4">
            <FormGroupHeader
              title={section.title}
              description={section.description}
              icon={section.icon}
            />

            <div className="divide-y divide-border pt-1">
              {sectionItems.map((item) => (
                <ShortcodeRow
                  key={item.key}
                  item={item}
                  pageOptions={pageOptions}
                  canPublish={can_publish}
                  canEditPages={can_edit_pages}
                  isBusy={busyKey !== null}
                  isRowBusy={busyKey === item.key || busyKey === 'all'}
                  isCodeCopied={copiedValue === item.code}
                  onCopyCode={() =>
                    copyText(item.code, sprintf( __( 'Copied %s.', 'codeclove-school-management' ), item.code ))
                  }
                  onCopyUrl={(url) => copyText(url, __( 'Page URL copied.', 'codeclove-school-management' ))}
                  onCreate={() => void handleCreateSingle(item.key)}
                  onUpdate={(payload, msg) => handleUpdate(item.key, payload, msg)}
                />
              ))}
            </div>
          </Card>
        )
      })}
    </div>
  )
}

// ─── Row ──────────────────────────────────────────────────────────────────────

interface ShortcodeRowProps {
  item: ShortcodePageItem
  pageOptions: Array<{ value: string; label: string; description?: string; keywords?: string[] }>
  canPublish: boolean
  canEditPages: boolean
  isBusy: boolean
  isRowBusy: boolean
  isCodeCopied: boolean
  onCopyCode: () => void
  onCopyUrl: (url: string) => void
  onCreate: () => void
  onUpdate: (payload: PageActionPayload, msg: string) => Promise<{ ok: boolean; error?: string }>
}

function ShortcodeRow({
  item,
  pageOptions,
  canPublish,
  canEditPages,
  isBusy,
  isRowBusy,
  isCodeCopied,
  onCopyCode,
  onCopyUrl,
  onCreate,
  onUpdate,
}: ShortcodeRowProps) {
  const navigate = useNavigate()
  const linked = item.linked_page
  const isTrashed = linked?.status === 'trash'
  const isActiveLinked = Boolean(linked && !isTrashed)
  const statusMeta = linked ? STATUS_BADGES[linked.status] : undefined

  const [editingSlug, setEditingSlug] = useState(false)
  const [slugDraft, setSlugDraft] = useState('')
  const [slugError, setSlugError] = useState<string | null>(null)

  async function saveSlug() {
    const clean = slugDraft.trim()
    if (!clean) {
      setSlugError(__( 'Enter a valid slug.', 'codeclove-school-management' ))
      return
    }
    setSlugError(null)
    const res = await onUpdate({ action: 'update_slug', slug: clean }, __( 'Slug updated.', 'codeclove-school-management' ))
    if (res.ok) setEditingSlug(false)
    else if (res.error) setSlugError(res.error)
  }

  // Surface at most one actionable notice per row to keep the layout quiet.
  const notice: RowNotice | null = (() => {
    if (item.trashed_page && (!linked || isTrashed)) {
      return {
        tone: 'danger',
        message: sprintf( __( '"%s" is in WordPress Trash.', 'codeclove-school-management' ), item.trashed_page.title ),
        actionLabel: canEditPages ? __( 'Restore', 'codeclove-school-management' ) : undefined,
        onAction: () =>
          void onUpdate(
            { action: 'restore', page_id: item.trashed_page?.id, status: 'publish' },
            __( 'Page restored.', 'codeclove-school-management' )
          ),
      }
    }
    if (!linked && item.discovered_page) {
      return {
        tone: 'info',
        message: sprintf( __( 'Found existing page "%s".', 'codeclove-school-management' ), item.discovered_page.title ),
        actionLabel: canEditPages ? __( 'Link Page', 'codeclove-school-management' ) : undefined,
        onAction: () =>
          void onUpdate({ action: 'link', page_id: item.discovered_page?.id }, __( 'Page linked.', 'codeclove-school-management' )),
      }
    }
    const primaryWarning = item.warnings.find((w) => w.code !== 'trashed' && w.code !== 'not_published')
    if (!primaryWarning) return null

    if (primaryWarning.code === 'missing_shortcode' && canEditPages) {
      return {
        tone: 'warning',
        message: primaryWarning.message,
        actionLabel: __( 'Insert Shortcode', 'codeclove-school-management' ),
        onAction: () => void onUpdate({ action: 'append_shortcode' }, __( 'Shortcode inserted.', 'codeclove-school-management' )),
      }
    }
    if (primaryWarning.code === 'feature_disabled' && primaryWarning.tab) {
      return {
        tone: 'warning',
        message: primaryWarning.message,
        actionLabel: __( 'Settings', 'codeclove-school-management' ),
        onAction: () => navigate(`/settings?tab=${primaryWarning.tab}`),
      }
    }
    return { tone: 'warning', message: primaryWarning.message }
  })()

  return (
    <div className="py-3.5 first:pt-1 last:pb-1 space-y-2">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Left: Title, status pill, inline clickable shortcode, 1-line description */}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold text-text leading-tight">
              {item.label}
            </h4>

            {statusMeta && (
              <Badge variant={statusMeta.variant} dot size="sm">
                {statusMeta.label}
              </Badge>
            )}

            {linked?.is_front_page && (
              <Badge variant="info" size="sm">
                {__( 'Homepage', 'codeclove-school-management' )}
              </Badge>
            )}

            <Tooltip content={isCodeCopied ? __( 'Copied', 'codeclove-school-management' ) : __( 'Copy shortcode', 'codeclove-school-management' )}>
              <button
                type="button"
                onClick={onCopyCode}
                aria-label={sprintf( __( 'Copy shortcode %s', 'codeclove-school-management' ), item.code )}
                className={cn(
                  'inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-mono transition-colors',
                  'bg-bg-surface border-border hover:border-border-strong',
                  isCodeCopied ? 'text-success border-success-border' : 'text-text-muted hover:text-text'
                )}
              >
                <span>{item.code}</span>
                {isCodeCopied ? <Check size={11} /> : <Copy size={11} className="text-text-subtle" />}
              </button>
            </Tooltip>
          </div>

          <p className="text-xs text-text-muted leading-relaxed">
            {item.description}
          </p>
        </div>

        {/* Right: Page Selector + Primary CTA + Overflow Menu */}
        <div className="flex items-center gap-2 shrink-0 self-start md:self-auto">
          <div className="w-56">
            <Combobox
              value={isActiveLinked && linked ? String(linked.id) : ''}
              onValueChange={(val) => {
                if (!val) {
                  if (isActiveLinked || isTrashed) {
                    void onUpdate({ action: 'unlink' }, __( 'Page unlinked.', 'codeclove-school-management' ))
                  }
                  return
                }
                const pageId = Number(val)
                if (pageId > 0 && pageId !== linked?.id) {
                  void onUpdate({ action: 'link', page_id: pageId }, __( 'Page linked.', 'codeclove-school-management' ))
                }
              }}
              options={pageOptions}
              placeholder={__( 'Select page…', 'codeclove-school-management' )}
              searchPlaceholder={__( 'Search pages…', 'codeclove-school-management' )}
              emptyText={__( 'No pages found.', 'codeclove-school-management' )}
              clearable={isActiveLinked || isTrashed}
              disabled={!canEditPages || isBusy}
              aria-label={sprintf( __( 'WordPress page for %s', 'codeclove-school-management' ), item.label )}
            />
          </div>

          {!isActiveLinked ? (
            <Button
              type="button"
              variant={item.discovered_page ? 'secondary' : 'default'}
              disabled={!canPublish || isBusy}
              onClick={onCreate}
              className="gap-1.5 text-xs ps-2.5 pe-3"
            >
              {isRowBusy ? <Spinner size="xs" /> : <FilePlus2 size={13} />}
              {__( 'Create Page', 'codeclove-school-management' )}
            </Button>
          ) : (
            linked && (
              <>
                {linked.status !== 'publish' && canPublish ? (
                  <Button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onUpdate({ action: 'publish' }, __( 'Page published.', 'codeclove-school-management' ))}
                    className="gap-1.5 text-xs ps-2.5 pe-3"
                  >
                    {isRowBusy ? <Spinner size="xs" /> : <Send size={13} />}
                    {__( 'Publish', 'codeclove-school-management' )}
                  </Button>
                ) : (
                  linked.permalink && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => window.open(linked.permalink, '_blank', 'noopener,noreferrer')}
                      className="gap-1.5 text-xs ps-2.5 pe-3"
                    >
                      <ExternalLink size={13} className="text-text-subtle" />
                      {__( 'View', 'codeclove-school-management' )}
                    </Button>
                  )
                )}

                <Dropdown
                  trigger={
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      disabled={isBusy}
                      aria-label={sprintf( __( 'More actions for %s', 'codeclove-school-management' ), item.label )}
                    >
                      <MoreHorizontal size={14} />
                    </Button>
                  }
                >
                  {linked.permalink && (
                    <DropdownItem
                      icon={ExternalLink}
                      label={__( 'View Page', 'codeclove-school-management' )}
                      onClick={() => window.open(linked.permalink, '_blank', 'noopener,noreferrer')}
                    />
                  )}
                  {linked.edit_url && (
                    <DropdownItem
                      icon={FileEdit}
                      label={__( 'Edit in WordPress', 'codeclove-school-management' )}
                      onClick={() => window.open(linked.edit_url, '_blank', 'noopener,noreferrer')}
                    />
                  )}
                  {linked.permalink && (
                    <DropdownItem
                      icon={Link2}
                      label={__( 'Copy Page URL', 'codeclove-school-management' )}
                      onClick={() => onCopyUrl(linked.permalink)}
                    />
                  )}
                  <DropdownItem
                    icon={Copy}
                    label={__( 'Copy Shortcode', 'codeclove-school-management' )}
                    onClick={onCopyCode}
                  />
                  {canEditPages && !linked.is_front_page && (
                    <DropdownItem
                      icon={Pencil}
                      label={__( 'Edit Slug', 'codeclove-school-management' )}
                      onClick={() => {
                        setSlugDraft(linked.slug)
                        setSlugError(null)
                        setEditingSlug(true)
                      }}
                    />
                  )}
                  {canEditPages && (
                    <>
                      <DropdownSeparator />
                      <DropdownItem
                        icon={Unlink}
                        label={__( 'Unlink Page', 'codeclove-school-management' )}
                        danger
                        onClick={() => void onUpdate({ action: 'unlink' }, __( 'Page unlinked.', 'codeclove-school-management' ))}
                      />
                    </>
                  )}
                </Dropdown>
              </>
            )
          )}
        </div>
      </div>

      {/* Inline Slug Editor (only visible while editing) */}
      {isActiveLinked && linked && editingSlug && (
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex flex-wrap items-center gap-2 max-w-lg">
            <div className="flex items-center flex-1 min-w-[200px]">
              <span className="inline-flex items-center h-8 px-2.5 rounded-s border border-e-0 border-border bg-bg-overlay text-xs font-mono text-text-subtle">
                /
              </span>
              <Input
                id={`slug-input-${item.key}`}
                value={slugDraft}
                onChange={(e) => {
                  setSlugDraft(e.target.value)
                  if (slugError) setSlugError(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void saveSlug()
                  } else if (e.key === 'Escape') {
                    setEditingSlug(false)
                  }
                }}
                aria-label={__( 'Page URL Slug', 'codeclove-school-management' )}
                aria-invalid={slugError ? true : undefined}
                aria-describedby={slugError ? `slug-error-${item.key}` : undefined}
                className="rounded-s-none font-mono text-xs"
                placeholder={item.default_slug}
              />
            </div>
            <Button type="button" size="sm" disabled={isBusy} onClick={() => void saveSlug()} className="gap-1 text-xs">
              {isRowBusy ? <Spinner size="xs" /> : <Check size={12} />}
              {__( 'Save', 'codeclove-school-management' )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isBusy}
              onClick={() => {
                setEditingSlug(false)
                setSlugError(null)
              }}
              className="gap-1 text-xs"
            >
              <X size={12} />
              {__( 'Cancel', 'codeclove-school-management' )}
            </Button>
          </div>
          {slugError && (
            <p id={`slug-error-${item.key}`} role="alert" className="text-xs text-danger">
              {slugError}
            </p>
          )}
        </div>
      )}

      {/* Single Compact Inline Notice (only shown when actionable/warning state exists) */}
      {notice && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-md border text-xs',
            notice.tone === 'danger' && 'border-danger-border bg-danger-dim text-danger',
            notice.tone === 'warning' && 'border-warning-border bg-warning-dim text-text',
            notice.tone === 'info' && 'border-info-border bg-info-dim text-text'
          )}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {notice.tone === 'danger' ? (
              <RotateCcw size={13} className="shrink-0" />
            ) : notice.tone === 'warning' ? (
              <AlertTriangle size={13} className="text-warning shrink-0" />
            ) : (
              <Wrench size={13} className="text-info shrink-0" />
            )}
            <span className="truncate">{notice.message}</span>
          </div>
          {notice.actionLabel && notice.onAction && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={isBusy}
              onClick={notice.onAction}
              className="h-6 px-2 text-[11px]"
            >
              {notice.actionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
