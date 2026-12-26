import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import type { DashboardData, TimetableData } from '../types'

const mockTimetableData: { current: TimetableData | undefined } = { current: undefined }
const mockDashboardData: { current: DashboardData | undefined } = { current: undefined }

vi.mock('../lib/portal-context', () => ({
  usePortal: () => ({
    currentStudent: {
      id: 1,
      first_name: 'Ananya',
      last_name: 'Verma',
      full_name: 'Ananya Verma',
      unit_name: 'Grade 7',
      group_name: 'Section A',
    },
    localization: {
      week_start_day: 1,
      time_format: 'g:i A',
      date_format: 'M j, Y',
    },
    user: { id: 1, name: 'Ananya Verma', email: 'ananya@example.com' },
    role: 'student',
    students: [],
  }),
}))

vi.mock('../lib/labels', () => ({
  usePortalLabels: () => ({
    getLabel: (_key: string, _plural?: boolean, fallback?: string) => fallback ?? 'Class',
  }),
}))

vi.mock('../api/portal', () => ({
  useTimetable: () => ({
    data: mockTimetableData.current,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useDashboard: () => ({
    data: mockDashboardData.current,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))

import { TimetablePage } from '../modules/timetable/TimetablePage'
import { WeeklyScheduleMatrix } from '../modules/timetable/components/WeeklyScheduleMatrix'
import { DashboardPage } from '../modules/dashboard/DashboardPage'

const getTodayIsoDay = (): number => {
  const day = new Date().getDay()
  return day === 0 ? 7 : day
}

const buildSampleTimetable = (day: number): TimetableData => ({
  enrollment: {
    unit_name: 'Grade 7',
    group_name: 'Section A',
    term_name: 'Term 1',
  },
  days: {
    [day]: [
      {
        id: 101,
        period_name: 'Period 1',
        start_time: '08:00:00',
        end_time: '08:45:00',
        subject_name: 'Mathematics',
        staff_name: 'Priya Nair',
        room: 'Room 201',
        date: '2026-12-25',
        is_substitute: true,
        is_cancelled: false,
        original_teacher_name: 'Rahul Sharma',
        substitute_teacher_name: 'Priya Nair',
        substitute_reason: 'Medical leave',
      },
      {
        id: 102,
        period_name: 'Period 2',
        start_time: '09:00:00',
        end_time: '09:45:00',
        subject_name: 'Physics',
        staff_name: '',
        room: 'Lab 2',
        date: '2026-12-25',
        is_substitute: true,
        is_cancelled: true,
        original_teacher_name: 'Vikram Rao',
        substitute_teacher_name: '',
        substitute_reason: 'Annual assembly',
      },
      {
        id: 103,
        period_name: 'Period 3',
        start_time: '10:00:00',
        end_time: '10:45:00',
        subject_name: 'History',
        staff_name: 'Meera Iyer',
        room: 'Room 104',
        date: '2026-12-25',
      },
    ],
  },
})

describe('Portal Timetable Substitute & Free Period Rendering', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      CodeClovePortalConfig: { isPro: true },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('renders substitute badge, replacement teacher, reason, and cancelled state in TimetablePage day view', () => {
    // 2026-12-25 is a Friday (ISO day 5); pin time to 09:15 (during cancelled Period 2).
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 25, 9, 15, 0))
    const todayIso = getTodayIsoDay()
    mockTimetableData.current = buildSampleTimetable(todayIso)

    const html = renderToString(<TimetablePage />)

    // Substituted Period 1
    expect(html).toContain('Mathematics')
    expect(html).toContain('Substitute')
    expect(html).toContain('Priya Nair')
    expect(html).toContain('Replacing Rahul Sharma')
    expect(html).toContain('Medical leave')

    // Cancelled Period 2 (must NOT show Live Now even though clock is inside 09:00-09:45)
    expect(html).toContain('Physics')
    expect(html).toContain('Free Period')
    expect(html).toContain('Cancelled')
    expect(html).toContain('Annual assembly')
    expect(html).not.toContain('Live Now')

    // Regular Period 3
    expect(html).toContain('History')
    expect(html).toContain('Meera Iyer')

    // Polish items 1, 4, 5, 6
    expect(html).toContain('25 Dec 2026')
    expect(html).toContain('normal-case')
    expect(html).not.toContain('minutes)')
    expect(html).not.toContain('opacity-70')
    expect(html).not.toContain('opacity-65')
    expect(html).toContain('Starts in 45m')
    expect(html).toContain('align-middle')
  })

  it('shows remaining time and left accent border on a live period in TimetablePage', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 25, 10, 15, 0))
    const todayIso = getTodayIsoDay()
    mockTimetableData.current = buildSampleTimetable(todayIso)

    const html = renderToString(<TimetablePage />)

    expect(html).toContain('Live Now')
    expect(html).toContain('30m left')
    expect(html).toContain('border-l-4 border-l-brand')
  })

  it('renders Sub and Free badges and tooltips in WeeklyScheduleMatrix without marking cancelled slots Live', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 25, 9, 15, 0))
    const todayIso = getTodayIsoDay()
    const timetable = buildSampleTimetable(todayIso)

    const html = renderToString(<WeeklyScheduleMatrix timetable={timetable} />)

    expect(html).toContain('>Sub<')
    expect(html).toContain('Priya Nair')
    expect(html).toContain('title="Priya Nair (Replacing Rahul Sharma) — Medical leave"')

    expect(html).toContain('>Free<')
    expect(html).toContain('Cancelled')
    expect(html).toContain('title="Annual assembly"')
    expect(html).not.toContain('>Live<')

    expect(html).toContain('Meera Iyer')
  })

  it('renders substitute badge, replacement text, reason, and suppresses Live Now on cancelled slots in DashboardPage', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 25, 9, 15, 0))
    const todayIso = getTodayIsoDay()
    const sample = buildSampleTimetable(todayIso)

    mockDashboardData.current = {
      attendance: { present: 10, absent: 0, late: 0, total: 10, percentage: 100 },
      finance: {
        total_billed: 0,
        total_paid: 0,
        total_due: 0,
        overdue_count: 0,
        overdue_amount: 0,
        currency: 'INR',
      },
      today_timetable: sample.days[todayIso],
      next_timetable: null,
      recent_notifications: [],
    } as unknown as DashboardData

    const html = renderToString(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    )

    expect(html).toContain('Substitute')
    expect(html).toContain('Priya Nair')
    expect(html).toContain('Replacing Rahul Sharma')
    expect(html).toContain('Medical leave')

    expect(html).toContain('Free Period')
    expect(html).toContain('Cancelled')
    expect(html).toContain('Annual assembly')
    expect(html).not.toContain('Live Now')

    expect(html).toContain('Meera Iyer')
  })
})
