import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '@/lib/session-context'
import { __, sprintf } from '@/lib/i18n'
import {
  Plus, Pencil, Trash2, Printer, Upload, Download, Award, RotateCcw
} from 'lucide-react'
import {
  useStudents,
  fetchStudents,
  useBulkStudentsAction,
  type FullStudent,
  type FullStudent as Student,
} from '@/api/students'
import {
  useUnits,
  useGroups,
  useSessions,
} from '@/api/academics'
import { useExecutePromotion } from '@/api/promotion'
import { printElement } from '@/lib/print'
import { useToast } from '@/lib/toast'
import { useConfirm } from '@/lib/confirm'
import { useLabels } from '@/lib/labels'
import { useFormatter } from '@/lib/formatter'
import { useEntity } from '@/lib/useEntity'
import { useSettings } from '@/api/settings'
import {
  Button, Badge,
  FormField, Select, FilterBar,
  PageHeader, PersonAvatar, Modal, ModalFooter,
  DataTable, type DataTableColumn
} from '@/components/ui'
import { useTableState } from '@/lib/useTableState'
import { useDebounce } from '@/lib/useDebounce'
import { StudentIdCard } from './components/StudentIdCard'
import { exportToCSV } from '@/lib/csv'

// ─── Component ────────────────────────────────────────────────────────────────

export default function StudentDirectoryPage() {
  const navigate = useNavigate()
  const isPro = window.CodeCloveConfig?.isPro ?? false
  const { session } = useSession()
  const sessionId = session ? String(session.id) : ''
  const { data: settings } = useSettings()
  const { formatDate } = useFormatter()

  const toast = useToast()
  const confirm = useConfirm()
  const entity = useEntity('student')
  const studentLabelSingular = entity.singular
  const studentLabelPlural = entity.plural
  const { getLabel } = useLabels()
  const unitLabelSingular = getLabel('academic_unit', false, __( 'Class Level', 'codeclove-school-management' ))
  const unitLabelPlural = getLabel('academic_unit', true, __( 'Class Levels', 'codeclove-school-management' ))
  const groupLabelSingular = getLabel('academic_group', false, __( 'Section', 'codeclove-school-management' ))
  const groupLabelPlural = getLabel('academic_group', true, __( 'Sections', 'codeclove-school-management' ))
  const guardianLabelSingular = getLabel('guardian', false, __( 'Guardian', 'codeclove-school-management' ))

  const [unitId, setUnitId] = useState<string>('')
  const [groupId, setGroupId] = useState<string>('')
  const [status, setStatus] = useState<string>('')
  const [search, setSearch] = useState<string>('')
  const debouncedSearch = useDebounce(search, 350)

  const table = useTableState()
  const { selectedIds, setSelectedIds, clearSelection, resetPage } = table

  // Reset class level and section filters if the globally active session changes
  useEffect(() => {
    setUnitId('')
    setGroupId('')
    resetPage()
    clearSelection()
  }, [sessionId, resetPage, clearSelection])

  // Reset page and selection when filters change
  useEffect(() => {
    resetPage()
    clearSelection()
  }, [unitId, groupId, status, debouncedSearch, resetPage, clearSelection])

  const { data: unitData } = useUnits({ session_id: Number(sessionId), per_page: 200 })
  const { data: groupData } = useGroups({
    session_id: sessionId ? Number(sessionId) : undefined,
    academic_unit_id: unitId ? Number(unitId) : undefined,
    per_page: 200,
  })

  const { data: studentData, isLoading, isError, refetch } = useStudents({
    academic_session_id: sessionId ? Number(sessionId) : undefined,
    academic_unit_id: unitId ? Number(unitId) : undefined,
    academic_group_id: groupId ? Number(groupId) : undefined,
    status: status || undefined,
    search: debouncedSearch || undefined,
    ...table.params,
  })

  const bulkActionMutation = useBulkStudentsAction()

  const [promoteModalOpen, setPromoteModalOpen] = useState(false)
  const [promoTargetSessionId, setPromoTargetSessionId] = useState('')
  const [promoTargetUnitId, setPromoTargetUnitId] = useState('')
  const [promoTargetGroupId, setPromoTargetGroupId] = useState('')
  const [promoAction, setPromoAction] = useState<'promote' | 'detain' | 'graduate' | 'withdraw'>('promote')

  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const [assignTargetUnitId, setAssignTargetUnitId] = useState('')
  const [assignTargetGroupId, setAssignTargetGroupId] = useState('')

  const [printingStudents, setPrintingStudents] = useState<FullStudent[] | null>(null)
  const printRef = useRef<HTMLDivElement>(null)

  // Sessions
  const { data: promoSessionsData } = useSessions()
  const promoSessions = promoSessionsData?.data ?? []

  // Class Levels based on selected session for promotion
  const { data: promoUnitsData } = useUnits({
    session_id: promoTargetSessionId ? Number(promoTargetSessionId) : undefined,
    per_page: 200,
  })
  const promoUnits = promoUnitsData?.data ?? []

  // Sections based on class level for promotion
  const { data: promoGroupsData } = useGroups({
    academic_unit_id: promoTargetUnitId ? Number(promoTargetUnitId) : undefined,
    per_page: 200,
  })
  const promoGroups = promoGroupsData?.data ?? []

  // Class Levels for Section assignment
  const { data: assignUnitsData } = useUnits({
    session_id: Number(sessionId),
    per_page: 200,
  })
  const assignUnits = assignUnitsData?.data ?? []

  // Sections for Section assignment based on class level
  const { data: assignGroupsData } = useGroups({
    academic_unit_id: assignTargetUnitId ? Number(assignTargetUnitId) : undefined,
    per_page: 200,
  })
  const assignGroups = assignGroupsData?.data ?? []

  const executePromotionMutation = useExecutePromotion()

  // Reset selection on data change
  useEffect(() => {
    setSelectedIds([])
  }, [studentData, setSelectedIds])

  useEffect(() => {
    if (printingStudents && printRef.current) {
      printElement(printRef.current)
      setPrintingStudents(null)
    }
  }, [printingStudents])

  // Set default target session on promotion open
  useEffect(() => {
    if (promoteModalOpen && !promoTargetSessionId) {
      setPromoTargetSessionId(sessionId)
    }
  }, [promoteModalOpen, promoTargetSessionId, sessionId])

  const handleBulkPrintIdCards = () => {
    const selected = (studentData?.data || []).filter((s) => selectedIds.includes(s.id))
    setPrintingStudents(selected)
  }

  const handleBulkPromoteSubmit = () => {
    if (!promoTargetSessionId || (promoAction !== 'graduate' && promoAction !== 'withdraw' && !promoTargetUnitId)) {
      toast.error(sprintf(__( 'Academic Session and Target %s are required.', 'codeclove-school-management' ), unitLabelSingular))
      return
    }

    const promotions = selectedIds.map((id) => {
      const student = (studentData?.data || []).find((s) => s.id === id)
      return {
        student_id: id,
        action: promoAction,
        current_enrollment_id: student?.enrollment?.id || 0,
        target_unit_id: Number(promoTargetUnitId),
        target_group_id: promoTargetGroupId ? Number(promoTargetGroupId) : null,
      }
    })

    executePromotionMutation.mutate(
      {
        source_session_id: Number(sessionId),
        target_session_id: Number(promoTargetSessionId),
        promotions,
      },
      {
        onSuccess: () => {
          clearSelection()
          setPromoteModalOpen(false)
          setPromoTargetUnitId('')
          setPromoTargetGroupId('')
          toast.success(sprintf(__( 'Successfully promoted/detained selected %s!', 'codeclove-school-management' ), studentLabelPlural.toLowerCase()))
          refetch()
        },
        onError: (err) => {
          toast.error(err.message || __( 'Failed to execute bulk promotions.', 'codeclove-school-management' ))
        }
      }
    )
  }

  const handleBulkAssignSectionSubmit = () => {
    if (!assignTargetUnitId) {
      toast.error(__( 'Class Level is required.', 'codeclove-school-management' ))
      return
    }

    bulkActionMutation.mutate(
      {
        action: 'assign_section',
        ids: selectedIds,
        unit_id: Number(assignTargetUnitId),
        group_id: assignTargetGroupId ? Number(assignTargetGroupId) : undefined,
      },
      {
        onSuccess: (res) => {
          clearSelection()
          setAssignModalOpen(false)
          setAssignTargetUnitId('')
          setAssignTargetGroupId('')
          toast.success(sprintf(__( 'Successfully assigned sections to selected %s!', 'codeclove-school-management' ), studentLabelPlural.toLowerCase()))
          if (res.errors && res.errors.length > 0) {
            toast.error(sprintf(__( 'Some assignments failed: %s', 'codeclove-school-management' ), res.errors.join('; ')))
          }
          refetch()
        },
        onError: (err) => {
          toast.error(err.message || __( 'Failed to update section assignments.', 'codeclove-school-management' ))
        }
      }
    )
  }

  const handleBulkStatus = (newStatus: string) => {
    bulkActionMutation.mutate(
      { action: 'status', ids: selectedIds, status: newStatus },
      {
        onSuccess: () => {
          setSelectedIds([])
          toast.success(sprintf(__( 'Successfully updated status for selected %s!', 'codeclove-school-management' ), studentLabelPlural.toLowerCase()))
        },
        onError: (err) => {
          toast.error(err.message || __( 'Failed to perform bulk status update.', 'codeclove-school-management' ))
        }
      }
    )
  }

  const handleBulkDelete = async () => {
    const isConfirmed = await confirm({
      title: sprintf(__( 'Move %d %s to trash?', 'codeclove-school-management' ), selectedIds.length, studentLabelPlural.toLowerCase()),
      message: sprintf(__( 'Are you sure you want to move the %1$d selected %2$s to the trash? They can be restored later or permanently deleted.', 'codeclove-school-management' ), selectedIds.length, studentLabelPlural.toLowerCase()),
      variant: 'warning',
      confirmText: sprintf(__( 'Move %d to Trash', 'codeclove-school-management' ), selectedIds.length),
    })
    if (!isConfirmed) return

    bulkActionMutation.mutate(
      { action: 'delete', ids: selectedIds },
      {
        onSuccess: (res) => {
          setSelectedIds([])
          toast.success(sprintf(__( 'Successfully deleted %1$d %2$s!', 'codeclove-school-management' ), res.deleted_count, studentLabelPlural.toLowerCase()))
          if (res.errors && res.errors.length > 0) {
            toast.error(sprintf(__( 'Some %1$s could not be deleted: %2$s', 'codeclove-school-management' ), studentLabelPlural.toLowerCase(), res.errors.join('; ')))
          }
        },
        onError: (err) => {
          toast.error(err.message || sprintf(__( 'Failed to bulk delete %s.', 'codeclove-school-management' ), studentLabelPlural.toLowerCase()))
        }
      }
    )
  }

  const handleSingleDelete = useCallback(
    async (id: number, name: string) => {
      const isConfirmed = await confirm({
        title: sprintf(__( 'Move %s to trash?', 'codeclove-school-management' ), name || studentLabelSingular),
        message: sprintf(__( 'Are you sure you want to move %s to the trash? You can restore this student later or permanently delete them from the trash view.', 'codeclove-school-management' ), name || studentLabelSingular),
        variant: 'warning',
        confirmText: __( 'Move to Trash', 'codeclove-school-management' ),
      })
      if (!isConfirmed) return

      bulkActionMutation.mutate(
        { action: 'delete', ids: [id] },
        {
          onSuccess: (res) => {
            toast.success(sprintf(__( 'Successfully deleted student %s!', 'codeclove-school-management' ), name))
            if (res.errors && res.errors.length > 0) {
              toast.error(sprintf(__( 'Could not delete student: %s', 'codeclove-school-management' ), res.errors.join('; ')))
            }
          },
          onError: (err) => {
            toast.error(err.message || __( 'Failed to delete student.', 'codeclove-school-management' ))
          }
        }
      )
    },
    [confirm, studentLabelSingular, bulkActionMutation, toast]
  )

  const trashCount = (studentData?.meta?.trash_count as number) || 0

  const handleRestore = useCallback(
    (ids: number[], name?: string) => {
      bulkActionMutation.mutate(
        { action: 'restore', ids },
        {
          onSuccess: (res) => {
            if (ids.length > 1) setSelectedIds([])
            toast.success(
              name
                ? sprintf(__( 'Successfully restored student %s!', 'codeclove-school-management' ), name)
                : sprintf(__( 'Successfully restored %1$d %2$s!', 'codeclove-school-management' ), res.restored_count || ids.length, studentLabelPlural.toLowerCase())
            )
          },
          onError: (err) => {
            toast.error(err.message || __( 'Failed to restore student.', 'codeclove-school-management' ))
          }
        }
      )
    },
    [bulkActionMutation, studentLabelPlural, toast]
  )

  const handleForceDelete = useCallback(
    async (ids: number[], name?: string) => {
      const isConfirmed = await confirm({
        title: name
          ? sprintf(__( 'Permanently delete %s?', 'codeclove-school-management' ), name)
          : sprintf(__( 'Permanently delete %d %s?', 'codeclove-school-management' ), ids.length, studentLabelPlural.toLowerCase()),
        message: name
          ? __( 'Are you sure you want to permanently delete this student? This will erase all attendance, grades, and enrollments from the database. This action cannot be undone.', 'codeclove-school-management' )
          : sprintf(
            __( 'Are you sure you want to permanently delete the %1$d selected %2$s from the database? All related attendance, marks, and enrollments will be erased. This action cannot be undone.', 'codeclove-school-management' ),
            ids.length,
            studentLabelPlural.toLowerCase()
          ),
        variant: 'danger',
        confirmText: __( 'Delete Permanently', 'codeclove-school-management' ),
      })
      if (!isConfirmed) return

      bulkActionMutation.mutate(
        { action: 'force_delete', ids },
        {
          onSuccess: (res) => {
            if (ids.length > 1) setSelectedIds([])
            toast.success(
              name
                ? sprintf(__( 'Permanently deleted student %s!', 'codeclove-school-management' ), name)
                : sprintf(__( 'Permanently deleted %1$d %2$s!', 'codeclove-school-management' ), res.deleted_count, studentLabelPlural.toLowerCase())
            )
            if (res.errors && res.errors.length > 0) {
              toast.error(res.errors.join('; '))
            }
          },
          onError: (err) => {
            toast.error(err.message || __( 'Failed to permanently delete student.', 'codeclove-school-management' ))
          }
        }
      )
    },
    [confirm, studentLabelSingular, studentLabelPlural, bulkActionMutation, toast]
  )

  const units = unitData?.data ?? []
  const groups = groupData?.data ?? []
  const students = studentData?.data ?? []
  const total = studentData?.total ?? 0
  const [isExportingAll, setIsExportingAll] = useState(false)

  const exportStudentsToCSV = useCallback((listToExport: Student[]) => {
    if (!listToExport.length) {
      toast.error(sprintf(__( 'No %s available to export.', 'codeclove-school-management' ), studentLabelPlural.toLowerCase()))
      return
    }

    const headers = [
      __( 'Student No.', 'codeclove-school-management' ),
      __( 'Admission No.', 'codeclove-school-management' ),
      __( 'Roll No.', 'codeclove-school-management' ),
      __( 'First Name', 'codeclove-school-management' ),
      __( 'Last Name', 'codeclove-school-management' ),
      unitLabelSingular,
      groupLabelSingular,
      __( 'Guardian Name', 'codeclove-school-management' ),
      __( 'Guardian Phone', 'codeclove-school-management' ),
      __( 'Gender', 'codeclove-school-management' ),
      __( 'Date of Birth', 'codeclove-school-management' ),
      __( 'Status', 'codeclove-school-management' ),
      __( 'Admission Date', 'codeclove-school-management' ),
    ]

    const rows = listToExport.map((s) => {
      const g = s.primary_guardian || (s.guardians && s.guardians.length > 0 ? s.guardians[0] : null) || s.father || s.mother
      const gName = g ? `${g.first_name || ''} ${g.last_name || ''}`.trim() : ''
      const gPhone = g?.phone || ''
      return [
        s.student_number || '',
        s.admission_number || '',
        s.enrollment?.roll_number || '',
        s.first_name || '',
        s.last_name || '',
        s.enrollment?.unit_name || '',
        s.enrollment?.group_name || '',
        gName,
        gPhone,
        s.gender || '',
        s.date_of_birth || '',
        s.status || '',
        s.admission_date || '',
      ]
    })
    exportToCSV(`students_export_${Date.now()}`, headers, rows)
    toast.success(
      sprintf(
        __( 'Exported %d %s to CSV.', 'codeclove-school-management' ),
        listToExport.length,
        listToExport.length === 1 ? studentLabelSingular.toLowerCase() : studentLabelPlural.toLowerCase()
      )
    )
  }, [
    studentLabelSingular,
    studentLabelPlural,
    unitLabelSingular,
    groupLabelSingular,
    toast,
  ])

  // Exports the entire filtered directory across all pages
  const handleExportDirectoryCSV = useCallback(async () => {
    try {
      setIsExportingAll(true)
      const res = await fetchStudents({
        academic_session_id: sessionId ? Number(sessionId) : undefined,
        academic_unit_id: unitId ? Number(unitId) : undefined,
        academic_group_id: groupId ? Number(groupId) : undefined,
        status: status || undefined,
        search: debouncedSearch || undefined,
        per_page: -1,
      })
      exportStudentsToCSV(res.data)
    } catch {
      toast.error(__( 'Failed to export students.', 'codeclove-school-management' ))
    } finally {
      setIsExportingAll(false)
    }
  }, [
    sessionId,
    unitId,
    groupId,
    status,
    debouncedSearch,
    exportStudentsToCSV,
    toast,
  ])

  // Exports only the selected rows
  const handleExportSelectedCSV = useCallback(() => {
    const listToExport = students.filter((s) => selectedIds.includes(s.id))
    exportStudentsToCSV(listToExport)
  }, [students, selectedIds, exportStudentsToCSV])

  const columns: DataTableColumn<Student>[] = useMemo(
    () => [
      {
        key: 'first_name',
        header: studentLabelSingular,
        type: 'primary',
        sortable: true,
        sortKey: 'first_name',
        render: (student) => (
          <PersonAvatar
            name={`${student.first_name} ${student.last_name}`}
            subtitle={student.student_number || undefined}
            photoUrl={student.photo_url}
          />
        ),
      },
      {
        key: 'admission_number',
        header: __( 'Admission No.', 'codeclove-school-management' ),
        type: 'code',
        sortable: true,
        sortKey: 'admission_number',
        render: (student) => student.admission_number || '—',
      },
      {
        key: 'unit_name',
        header: unitLabelSingular,
        render: (student) => student.enrollment?.unit_name || '—',
      },
      {
        key: 'group_name',
        header: groupLabelSingular,
        render: (student) => student.enrollment?.group_name || '—',
      },
      {
        key: 'primary_guardian',
        header: sprintf(__( 'Primary %s', 'codeclove-school-management' ), guardianLabelSingular),
        render: (student) =>
          student.primary_guardian
            ? `${student.primary_guardian.first_name} ${student.primary_guardian.last_name}`.trim()
            : '—',
      },
      {
        key: 'status',
        header: __( 'Status', 'codeclove-school-management' ),
        type: 'badge',
        sortable: true,
        sortKey: 'status',
        render: (student) => {
          if (student.deleted_at || status === 'trash') {
            return <Badge variant="danger">{__( 'In Trash', 'codeclove-school-management' )}</Badge>
          }
          return <Badge variant={student.status}>{student.status}</Badge>
        },
      },
      {
        key: 'actions',
        header: __( 'Actions', 'codeclove-school-management' ),
        type: 'actions',
        render: (student) => {
          const studentName = `${student.first_name} ${student.last_name}`.trim()
          if (status === 'trash') {
            return (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleRestore([student.id], studentName)}
                  className="h-8 w-8 text-text-subtle hover:text-brand"
                  title={__( 'Restore Student', 'codeclove-school-management' )}
                >
                  <RotateCcw size={14} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleForceDelete([student.id], studentName)}
                  className="h-8 w-8 text-danger hover:bg-danger/10"
                  title={__( 'Delete Permanently', 'codeclove-school-management' )}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            )
          }

          return (
            <div className="flex items-center justify-end gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate(isPro ? `/academics/certificates/issue?student_id=${student.id}` : '/pro-upgrade?feature=certificates')}
                className="h-8 w-8 text-text-subtle hover:text-brand"
                title={isPro ? __( 'Issue Certificate', 'codeclove-school-management' ) : __( 'Issue Certificate (PRO)', 'codeclove-school-management' )}
              >
                <Award size={14} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate(`/students/${student.id}/edit`)}
                className="h-8 w-8 text-text-subtle hover:text-brand"
                title={__( 'Edit Profile', 'codeclove-school-management' )}
              >
                <Pencil size={14} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleSingleDelete(student.id, studentName)}
                className="h-8 w-8 text-text-subtle hover:text-danger"
                title={__( 'Delete Record', 'codeclove-school-management' )}
              >
                <Trash2 size={14} />
              </Button>
            </div>
          )
        },
      },
    ],
    [
      studentLabelSingular,
      unitLabelSingular,
      groupLabelSingular,
      guardianLabelSingular,
      navigate,
      handleSingleDelete,
      handleRestore,
      handleForceDelete,
      status,
      isPro,
    ]
  )

  return (
    <div className="space-y-4 w-full">
      <PageHeader
        title={sprintf(__( '%s Directory', 'codeclove-school-management' ), studentLabelSingular)}
        breadcrumbs={[{ label: studentLabelPlural }, { label: sprintf(__( '%s Directory', 'codeclove-school-management' ), studentLabelSingular) }]}
        badge={
          total > 0 ? (
            <Badge variant="neutral" className="tabular-nums font-mono text-xs font-normal">
              {sprintf(__( '%d total', 'codeclove-school-management' ), total)}
            </Badge>
          ) : undefined
        }
        description={sprintf(
          __( 'Manage registered %1$s records, %2$s placements, and guardian contacts.', 'codeclove-school-management' ),
          studentLabelSingular.toLowerCase(),
          unitLabelSingular.toLowerCase()
        )}
        actions={
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={handleExportDirectoryCSV}
              disabled={isExportingAll || total === 0}
              className="gap-1.5"
              title={total > 0
                ? sprintf(__( 'Export all %d %s to CSV', 'codeclove-school-management' ), total, studentLabelPlural.toLowerCase())
                : __( 'Export CSV', 'codeclove-school-management' )
              }
            >
              <Download size={14} className={isExportingAll ? 'animate-bounce' : ''} />
              {isExportingAll ? __( 'Exporting...', 'codeclove-school-management' ) : __( 'Export CSV', 'codeclove-school-management' )}
            </Button>
            <Button variant="secondary" onClick={() => navigate('/students/import')} className="gap-1.5">
              <Upload size={14} />
              {__( 'Bulk Import', 'codeclove-school-management' )}
            </Button>
            <Button onClick={() => navigate('/students/new')} className="gap-1.5">
              <Plus size={14} />
              {sprintf(__( 'Admit %s', 'codeclove-school-management' ), studentLabelSingular)}
            </Button>
          </div>
        }
      />

      {/* Students Data Table */}
      <DataTable<Student>
        data={students}
        columns={columns}
        table={table}
        total={total}
        isLoading={isLoading}
        isError={isError}
        errorMessage={sprintf(__( 'Could not load %s list', 'codeclove-school-management' ), studentLabelSingular.toLowerCase())}
        onRetry={() => refetch()}
        selectable
        onRowClick={(student) => (status !== 'trash' ? navigate(`/students/${student.id}`) : undefined)}
        toolbar={
          <FilterBar
            cardWrapper={false}
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={__( 'Search by name, ID number...', 'codeclove-school-management' )}
            activeFilterCount={(unitId ? 1 : 0) + (groupId ? 1 : 0) + (status ? 1 : 0)}
            onClearAll={() => {
              setUnitId('')
              setGroupId('')
              setStatus('')
              setSearch('')
              table.resetPage()
              clearSelection()
            }}
          >
            <div className="w-full sm:w-40 lg:w-48 shrink-0">
              <Select
                aria-label={unitLabelSingular}
                value={unitId}
                onValueChange={(val) => {
                  setUnitId(val)
                  setGroupId('')
                }}
                placeholder={sprintf(__( 'All %s', 'codeclove-school-management' ), unitLabelPlural.toLowerCase())}
                options={[
                  { value: '', label: sprintf(__( 'All %s', 'codeclove-school-management' ), unitLabelPlural.toLowerCase()) },
                  ...units.map((u) => ({ value: String(u.id), label: u.name })),
                ]}
              />
            </div>

            <div className="w-full sm:w-36 lg:w-40 shrink-0">
              <Select
                aria-label={groupLabelSingular}
                value={groupId}
                onValueChange={(val) => setGroupId(val)}
                placeholder={sprintf(__( 'All %s', 'codeclove-school-management' ), groupLabelPlural.toLowerCase())}
                disabled={!unitId}
                options={[
                  { value: '', label: sprintf(__( 'All %s', 'codeclove-school-management' ), groupLabelPlural.toLowerCase()) },
                  ...groups.map((g) => ({ value: String(g.id), label: g.name })),
                ]}
              />
            </div>

            <div className="w-full sm:w-36 shrink-0">
              <Select
                aria-label={__( 'Status', 'codeclove-school-management' )}
                value={status}
                onValueChange={(val) => setStatus(val)}
                placeholder={__( 'All statuses', 'codeclove-school-management' )}
                options={[
                  { value: '', label: __( 'All statuses', 'codeclove-school-management' ) },
                  { value: 'active', label: __( 'Active', 'codeclove-school-management' ) },
                  { value: 'inactive', label: __( 'Inactive', 'codeclove-school-management' ) },
                  { value: 'graduated', label: __( 'Graduated', 'codeclove-school-management' ) },
                  { value: 'suspended', label: __( 'Suspended', 'codeclove-school-management' ) },
                  { value: 'withdrawn', label: __( 'Withdrawn', 'codeclove-school-management' ) },
                  {
                    value: 'trash',
                    label: trashCount > 0
                      ? sprintf( __( 'Trash (%d)', 'codeclove-school-management' ), trashCount )
                      : __( 'Trash', 'codeclove-school-management' ),
                  },
                ]}
              />
            </div>
          </FilterBar>
        }
        bulkActions={
          status === 'trash' ? (
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleRestore(selectedIds)}
                disabled={selectedIds.length === 0 || bulkActionMutation.isPending}
                className="h-7 text-xs flex items-center gap-1.5"
              >
                <RotateCcw size={12} /> {sprintf( __( 'Restore Selected (%d)', 'codeclove-school-management' ), selectedIds.length )}
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleForceDelete(selectedIds)}
                disabled={selectedIds.length === 0 || bulkActionMutation.isPending}
                className="h-7 text-xs flex items-center gap-1.5"
              >
                <Trash2 size={12} /> {sprintf( __( 'Delete Permanently (%d)', 'codeclove-school-management' ), selectedIds.length )}
              </Button>
            </div>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleBulkPrintIdCards}
                className="h-7 text-xs flex items-center gap-1"
              >
                <Printer size={12} /> {__( 'Print ID Cards', 'codeclove-school-management' )}
              </Button>
              <Select
                value=""
                onValueChange={(val) => {
                  if (val === 'delete') {
                    handleBulkDelete()
                  } else if (val === 'export') {
                    handleExportSelectedCSV()
                  } else if (val === 'promote') {
                    setPromoteModalOpen(true)
                  } else if (val === 'assign_section') {
                    setAssignModalOpen(true)
                  } else if (val.startsWith('status:')) {
                    handleBulkStatus(val.replace('status:', ''))
                  }
                }}
                placeholder={__( 'Bulk Actions', 'codeclove-school-management' )}
                options={[
                  { value: '', label: __( 'Bulk Actions', 'codeclove-school-management' ) },
                  { value: 'export', label: sprintf( __( 'Export Selected to CSV (%d)', 'codeclove-school-management' ), selectedIds.length ) },
                  { value: 'status:active', label: __( 'Mark Active', 'codeclove-school-management' ) },
                  { value: 'status:inactive', label: __( 'Mark Inactive', 'codeclove-school-management' ) },
                  { value: 'status:graduated', label: __( 'Mark Graduated', 'codeclove-school-management' ) },
                  { value: 'status:withdrawn', label: __( 'Mark Withdrawn', 'codeclove-school-management' ) },
                  { value: 'promote', label: __( 'Promote Selected', 'codeclove-school-management' ) },
                  { value: 'assign_section', label: __( 'Assign Class & Section', 'codeclove-school-management' ) },
                  { value: 'delete', label: __( 'Delete Selected', 'codeclove-school-management' ) },
                ]}
                className="h-7 text-xs w-full sm:w-48 bg-bg-surface"
              />
            </>
          )
        }
        emptyState={{
          icon: entity.icon,
          message:
            debouncedSearch || status || unitId || groupId
              ? __( 'No Students Match Filters', 'codeclove-school-management' )
              : sprintf(__( 'No %s Found', 'codeclove-school-management' ), studentLabelPlural),
          description:
            debouncedSearch || status || unitId || groupId
              ? __( 'Try adjusting your search query, class level, or section filter.', 'codeclove-school-management' )
              : sprintf(__( 'Admit your first %s to configure their academic record.', 'codeclove-school-management' ), studentLabelSingular.toLowerCase()),
          action:
            !debouncedSearch && !status && !unitId && !groupId ? (
              <Button size="sm" onClick={() => navigate('/students/new')}>
                {sprintf(__( 'Admit %s', 'codeclove-school-management' ), studentLabelSingular)}
              </Button>
            ) : undefined,
        }}
      />

      {/* Bulk Promotion Modal */}
      <Modal
        open={promoteModalOpen}
        onOpenChange={setPromoteModalOpen}
        title={__( 'Promote Selected Students', 'codeclove-school-management' )}
      >
        <div className="space-y-4 py-2">
          <p className="text-xs text-text-muted">
            {sprintf(
              __( 'Execute batch promotions or status roll-overs for the %d selected students.', 'codeclove-school-management' ),
              selectedIds.length
            )}
          </p>

          <FormField label={__( 'Target Academic Session', 'codeclove-school-management' )} required>
            <Select
              value={promoTargetSessionId}
              onValueChange={setPromoTargetSessionId}
              options={promoSessions.map((s) => ({ value: String(s.id), label: s.name }))}
              placeholder={__( 'Select target session', 'codeclove-school-management' )}
            />
          </FormField>

          <FormField label={__( 'Action', 'codeclove-school-management' )}>
            <Select
              value={promoAction}
              onValueChange={(val) => setPromoAction(val as 'promote' | 'detain' | 'graduate' | 'withdraw')}
              options={[
                { value: 'promote', label: __( 'Promote to Class Level', 'codeclove-school-management' ) },
                { value: 'detain', label: __( 'Detain in Class Level', 'codeclove-school-management' ) },
                { value: 'graduate', label: __( 'Graduate Students', 'codeclove-school-management' ) },
                { value: 'withdraw', label: __( 'Withdraw Students', 'codeclove-school-management' ) },
              ]}
              placeholder={__( 'Select action', 'codeclove-school-management' )}
            />
          </FormField>

          {(promoAction === 'promote' || promoAction === 'detain') && (
            <>
              <FormField label={sprintf(__( 'Target %s', 'codeclove-school-management' ), unitLabelSingular)} required>
                <Select
                  value={promoTargetUnitId}
                  onValueChange={setPromoTargetUnitId}
                  options={promoUnits.map((u) => ({ value: String(u.id), label: u.name }))}
                  placeholder={sprintf(__( 'Select target %s', 'codeclove-school-management' ), unitLabelSingular.toLowerCase())}
                  disabled={!promoTargetSessionId}
                />
              </FormField>

              <FormField label={sprintf(__( 'Target %s (Optional)', 'codeclove-school-management' ), groupLabelSingular)}>
                <Select
                  value={promoTargetGroupId}
                  onValueChange={setPromoTargetGroupId}
                  options={promoGroups.map((g) => ({ value: String(g.id), label: g.name }))}
                  placeholder={sprintf(__( 'Select target %s', 'codeclove-school-management' ), groupLabelSingular.toLowerCase())}
                  disabled={!promoTargetUnitId}
                />
              </FormField>
            </>
          )}
        </div>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setPromoteModalOpen(false)}>
            {__( 'Cancel', 'codeclove-school-management' )}
          </Button>
          <Button onClick={handleBulkPromoteSubmit} disabled={executePromotionMutation.isPending}>
            {__( 'Execute Rollover', 'codeclove-school-management' )}
          </Button>
        </ModalFooter>
      </Modal>

      {/* Bulk Section Assignment Modal */}
      <Modal
        open={assignModalOpen}
        onOpenChange={setAssignModalOpen}
        title={sprintf(__( 'Assign %1$s & %2$s', 'codeclove-school-management' ), unitLabelSingular, groupLabelSingular)}
      >
        <div className="space-y-4 py-2">
          <p className="text-xs text-text-muted">
            {sprintf(
              __( 'Batch assign the %1$d selected students to a %2$s and %3$s. This will update their active enrollment records for the current session.', 'codeclove-school-management' ),
              selectedIds.length,
              unitLabelSingular.toLowerCase(),
              groupLabelSingular.toLowerCase()
            )}
          </p>

          <FormField label={unitLabelSingular} required>
            <Select
              value={assignTargetUnitId}
              onValueChange={val => {
                setAssignTargetUnitId(val)
                setAssignTargetGroupId('')
              }}
              options={assignUnits.map((u) => ({ value: String(u.id), label: u.name }))}
              placeholder={sprintf(__( 'Select %s', 'codeclove-school-management' ), unitLabelSingular.toLowerCase())}
            />
          </FormField>

          <FormField label={sprintf(__( '%s (Optional)', 'codeclove-school-management' ), groupLabelSingular)}>
            <Select
              value={assignTargetGroupId}
              onValueChange={setAssignTargetGroupId}
              options={assignGroups.map((g) => ({ value: String(g.id), label: g.name }))}
              placeholder={sprintf(__( 'Select %s', 'codeclove-school-management' ), groupLabelSingular.toLowerCase())}
              disabled={!assignTargetUnitId}
            />
          </FormField>
        </div>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setAssignModalOpen(false)}>
            {__( 'Cancel', 'codeclove-school-management' )}
          </Button>
          <Button onClick={handleBulkAssignSectionSubmit} disabled={bulkActionMutation.isPending}>
            {__( 'Assign Section', 'codeclove-school-management' )}
          </Button>
        </ModalFooter>
      </Modal>

      {/* Hidden print container for Student ID Cards */}
      {printingStudents && (
        <div style={{ visibility: 'hidden', position: 'fixed', top: 0, left: 0, pointerEvents: 'none' }}>
          <div ref={printRef} className="bg-white text-black font-sans">
            {Array.from({ length: Math.ceil(printingStudents.length / 2) }, (_, pageIdx) => {
              const pageStudents = printingStudents.slice(pageIdx * 2, pageIdx * 2 + 2)
              const isLastPage = pageIdx === Math.ceil(printingStudents.length / 2) - 1
              return (
                <div
                  key={pageIdx}
                  className={!isLastPage ? 'print-page-break' : ''}
                >
                  <div className="flex flex-col gap-5 w-full max-w-[180mm] mx-auto py-2">
                    {pageStudents.map((student) => (
                      <StudentIdCard
                        key={student.id}
                        student={student}
                        unitName={student.enrollment?.unit_name}
                        groupName={student.enrollment?.group_name}
                        rollNumber={student.enrollment?.roll_number}
                        school={settings?.school}
                        sessionLabel={session?.label}
                        formatDate={formatDate}
                      />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
