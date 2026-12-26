/**
 * Portal Timetable Page.
 *
 * Displays weekly schedule with day tabs (Mon-Sat), highlighting current day
 * and active periods, subject details, teacher, and room using shared CodeClove design system primitives.
 */

import React, { useMemo, useState } from 'react'
import { Calendar, Clock, Coffee, DoorClosed, User } from 'lucide-react'
import { usePortal } from '../../lib/portal-context'
import { usePortalLabels } from '../../lib/labels'
import { useTimetable } from '../../api/portal'
import { formatDate, formatTime } from '../../lib/formatter'
import { formatRoomName, getBreakBetweenSlots, getSlotStatus, parseTimeToMinutes } from '../../lib/schedule'
import type { TimetableSlot } from '../../types'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  PageHeader,
  Spinner,
} from '@/components/ui'
import { WeeklyScheduleMatrix } from './components/WeeklyScheduleMatrix'
import { SegmentedTabs } from '../../components/SegmentedTabs'
import { __, sprintf } from '@/lib/i18n'

interface DayTab {
  id: number
  label: string
  shortLabel: string
}

const getDays = (): DayTab[] => [
  { id: 1, label: __( 'Monday', 'codeclove-school-management' ), shortLabel: __( 'Mon', 'codeclove-school-management' ) },
  { id: 2, label: __( 'Tuesday', 'codeclove-school-management' ), shortLabel: __( 'Tue', 'codeclove-school-management' ) },
  { id: 3, label: __( 'Wednesday', 'codeclove-school-management' ), shortLabel: __( 'Wed', 'codeclove-school-management' ) },
  { id: 4, label: __( 'Thursday', 'codeclove-school-management' ), shortLabel: __( 'Thu', 'codeclove-school-management' ) },
  { id: 5, label: __( 'Friday', 'codeclove-school-management' ), shortLabel: __( 'Fri', 'codeclove-school-management' ) },
  { id: 6, label: __( 'Saturday', 'codeclove-school-management' ), shortLabel: __( 'Sat', 'codeclove-school-management' ) },
]

export const TimetablePage: React.FC = () => {
  const { currentStudent, localization } = usePortal()
  const { getLabel } = usePortalLabels()
  const { data: timetableData, isLoading, isError, refetch } = useTimetable(currentStudent?.id)
  const daysList = useMemo<DayTab[]>(() => {
    const baseDays = getDays()
    if (localization?.week_start_day === 0) {
      return [
        { id: 7, label: __( 'Sunday', 'codeclove-school-management' ), shortLabel: __( 'Sun', 'codeclove-school-management' ) },
        ...baseDays,
      ]
    }
    return baseDays
  }, [localization?.week_start_day])

  // Current day of week (1 = Mon, ... 7 = Sun)
  const todayDayOfWeek = useMemo(() => {
    const day = new Date().getDay()
    return day === 0 ? 7 : day
  }, [])

  // Default selected day tab to today (if in daysList) or first day
  const [selectedDay, setSelectedDay] = useState<number>(() => {
    const today = new Date().getDay()
    const isoDay = today === 0 ? 7 : today
    return isoDay <= 6 ? isoDay : (localization?.week_start_day === 0 ? 7 : 1)
  })
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day')

  const enrollment = timetableData?.enrollment

  // Get slots for the selected day tab (support numeric key or string key)
  const currentSlots = useMemo<TimetableSlot[]>(() => {
    const daysData = timetableData?.days ?? {}
    const slots = (daysData[selectedDay] ?? daysData[String(selectedDay)]) as
      | TimetableSlot[]
      | undefined
    return slots ?? []
  }, [timetableData?.days, selectedDay])

  const isSelectedDayToday = selectedDay === todayDayOfWeek
  const selectedDate = currentSlots[0]?.date
  const resolvedSlots = useMemo(() => {
    const now = new Date()
    const currentMin = now.getHours() * 60 + now.getMinutes()
    let shownNextCountdown = false

    const formatCountdown = (mins: number): string => {
      if (mins < 60) return sprintf( __( '%dm', 'codeclove-school-management' ), mins )
      const hrs = Math.floor( mins / 60 )
      const rem = mins % 60
      return rem > 0
        ? sprintf( __( '%1$dh %2$dm', 'codeclove-school-management' ), hrs, rem )
        : sprintf( __( '%dh', 'codeclove-school-management' ), hrs )
    }

    return currentSlots.map((slot, idx) => {
      const slotStatus = isSelectedDayToday ? getSlotStatus(slot.start_time, slot.end_time, now) : null
      const activeNow = !slot.is_cancelled && slotStatus === 'current'
      const isPast = slotStatus === 'past'
      const startMin = parseTimeToMinutes(slot.start_time)
      const endMin = parseTimeToMinutes(slot.end_time)

      let timeHint: string | null = null
      if (activeNow && endMin !== null) {
        const remaining = endMin - currentMin
        if (remaining > 0) {
          timeHint = sprintf( __( '%s left', 'codeclove-school-management' ), formatCountdown(remaining) )
        }
      } else if (isSelectedDayToday && !slot.is_cancelled && slotStatus === 'upcoming' && !shownNextCountdown && startMin !== null) {
        const until = startMin - currentMin
        if (until > 0) {
          shownNextCountdown = true
          timeHint = sprintf( __( 'Starts in %s', 'codeclove-school-management' ), formatCountdown(until) )
        }
      }

      const nextSlot = currentSlots[idx + 1]
      return {
        slot,
        activeNow,
        isPast,
        timeHint,
        teacher: slot.teacher_name || slot.staff_name,
        roomClean: formatRoomName(slot.room),
        gap: nextSlot ? getBreakBetweenSlots(slot.end_time, nextSlot.start_time) : null,
      }
    })
  }, [currentSlots, isSelectedDayToday])
  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title={sprintf(
          __( 'Weekly %s Timetable', 'codeclove-school-management' ),
          getLabel('academic_unit', false, __( 'Class', 'codeclove-school-management' ))
        )}
        description={
          [enrollment?.unit_name, enrollment?.group_name, enrollment?.term_name].filter(Boolean).join(' • ') ||
          [currentStudent?.unit_name, currentStudent?.group_name].filter(Boolean).join(' • ') ||
          sprintf(
            __( 'Enrolled %s Schedule', 'codeclove-school-management' ),
            getLabel('academic_unit', false, __( 'Class', 'codeclove-school-management' ))
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {/* View mode segmented switcher (Segmented Capsule Track) */}
            <SegmentedTabs<'day' | 'week'>
              size="sm"
              ariaLabel={__( 'Timetable view mode', 'codeclove-school-management' )}
              activeTab={viewMode}
              onChange={setViewMode}
              tabs={[
                { id: 'day', label: __( 'Day View', 'codeclove-school-management' ), icon: Clock },
                { id: 'week', label: __( 'Week View', 'codeclove-school-management' ), icon: Calendar },
              ]}
            />

          </div>
        }
      />

      {/* Day selector tabs (visible in Day View — Segmented Capsule Track) */}
      {viewMode === 'day' && (
        <SegmentedTabs<number>
          size="sm"
          ariaLabel={__( 'Day selection', 'codeclove-school-management' )}
          activeTab={selectedDay}
          onChange={setSelectedDay}
          tabs={daysList.map((day) => ({
            id: day.id,
            label: day.shortLabel,
            badge: day.id === todayDayOfWeek ? (
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  day.id === selectedDay ? 'bg-brand' : 'bg-border-strong'
                }`}
                title={__( 'Today', 'codeclove-school-management' )}
              />
            ) : undefined,
          }))}
        />
      )}

      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : isError ? (
        <Card className="rounded-xl p-8 text-center">
          <EmptyState
            icon={Clock}
            title={__( 'Unable to load timetable', 'codeclove-school-management' )}
            description={__( 'There was an issue fetching the schedule. Please try again.', 'codeclove-school-management' )}
            action={
              <Button size="sm" variant="secondary" onClick={() => refetch()}>
                {__( 'Retry', 'codeclove-school-management' )}
              </Button>
            }
          />
        </Card>
      ) : viewMode === 'week' ? (
        <WeeklyScheduleMatrix timetable={timetableData} />
      ) : (
        <Card className="rounded-xl">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Calendar className="w-4 h-4 text-brand shrink-0" />
              <h3 className="text-sm font-bold text-text">
                {sprintf(
                  __( '%s Schedule', 'codeclove-school-management' ),
                  daysList.find((d) => d.id === selectedDay)?.label ?? ''
                )}
              </h3>
              {selectedDate && (
                <span className="text-xs font-medium text-text-muted">
                  · {formatDate(selectedDate)}
                </span>
              )}
            </div>
            {selectedDay === todayDayOfWeek && (
              <Badge variant="current" size="sm">
                {__( 'Current Day', 'codeclove-school-management' )}
              </Badge>
            )}
          </CardHeader>

          <CardContent className="p-0">
            {currentSlots.length === 0 ? (
              <EmptyState
                icon={Clock}
                title={__( 'No scheduled periods', 'codeclove-school-management' )}
                description={__( 'No classes or activities are assigned for this day.', 'codeclove-school-management' )}
                className="py-12"
              />
            ) : (
              <>
                {/* Mobile / Small Screen Card View (No horizontal scrolling on phones) */}
            <div className="md:hidden divide-y divide-border">
              {resolvedSlots.map(({ slot, activeNow, isPast, timeHint, teacher, roomClean, gap }, idx) => {
                return (
                  <React.Fragment key={`mobile-${slot.period_name}-${idx}`}>
                    <div
                      className={`p-4 transition-colors ${
                        activeNow
                          ? 'bg-brand-dim/35 border-l-4 border-l-brand'
                          : isPast
                          ? 'bg-bg-surface/40'
                          : 'bg-bg-surface'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-bold text-text tabular-nums">
                          {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
                        </span>
                        {activeNow ? (
                          <div className="flex items-center gap-1.5">
                            <Badge variant="active" size="sm" className="gap-1 animate-pulse">
                              <span className="h-1.5 w-1.5 rounded-full bg-success" />
                              {__( 'Live Now', 'codeclove-school-management' )}
                            </Badge>
                            {timeHint && (
                              <span className="text-3xs font-medium text-text-muted tabular-nums">
                                {timeHint}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-3xs font-semibold uppercase text-text-subtle">
                            {slot.period_name}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className={`text-sm font-bold ${
                          slot.is_cancelled
                            ? 'line-through text-text-muted'
                            : isPast
                            ? 'text-text-muted'
                            : 'text-text'
                        }`}>
                          {slot.subject_name}
                        </h4>
                        {slot.is_cancelled ? (
                          <Badge variant="danger" size="sm">
                            {__( 'Free Period', 'codeclove-school-management' )}
                          </Badge>
                        ) : slot.is_substitute ? (
                          <Badge variant="warning" size="sm">
                            {__( 'Substitute', 'codeclove-school-management' )}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-3 mt-1.5 text-xs text-text-muted flex-wrap">
                        {slot.is_cancelled ? (
                          slot.original_teacher_name && (
                            <span className="inline-flex items-center gap-1 line-through text-text-subtle">
                              <User className="w-3.5 h-3.5 shrink-0" />
                              <span>{slot.original_teacher_name}</span>
                            </span>
                          )
                        ) : teacher ? (
                          <span className="inline-flex items-center gap-1">
                            <User className="w-3.5 h-3.5 text-text-subtle shrink-0" />
                            <span>{teacher}</span>
                          </span>
                        ) : null}
                        {slot.is_substitute && !slot.is_cancelled && slot.original_teacher_name && (
                          <span className="text-3xs text-text-subtle">
                            {sprintf( __( 'Replacing %s', 'codeclove-school-management' ), slot.original_teacher_name )}
                          </span>
                        )}
                        {roomClean && (
                          <span className="inline-flex items-center gap-1">
                            <DoorClosed className="w-3.5 h-3.5 text-text-subtle shrink-0" />
                            <span>{roomClean}</span>
                          </span>
                        )}
                      </div>
                      {slot.substitute_reason && (
                        <p className="mt-1 text-3xs text-text-subtle italic">
                          {slot.substitute_reason}
                        </p>
                      )}
                    </div>
                    {gap && (
                      <div className="flex items-center justify-between px-4 py-2 bg-bg-base/60 text-text-muted text-xs border-y border-dashed border-border">
                        <div className="flex items-center gap-2 font-medium">
                          <Coffee className="w-3.5 h-3.5 text-brand shrink-0" />
                          <span className="font-semibold text-text">{__( gap.label, 'codeclove-school-management' )}</span>
                          <span className="text-text-subtle text-3xs tabular-nums">
                            {formatTime(gap.startTime)} – {formatTime(gap.endTime)}
                          </span>
                        </div>
                        <span className="text-3xs font-semibold text-text-muted px-2 py-0.5 rounded-full bg-bg-surface border border-border">
                          {gap.durationMinutes}m
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                )
              })}
            </div>

            {/* Desktop Structured Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-bg-surface border-b border-border text-xs font-semibold text-text-subtle uppercase tracking-wider">
                    <tr>
                      <th scope="col" className="py-3 px-4 w-24">{__( 'Period', 'codeclove-school-management' )}</th>
                      <th scope="col" className="py-3 px-4 w-44">{__( 'Time', 'codeclove-school-management' )}</th>
                      <th scope="col" className="py-3 px-4">{__( 'Subject', 'codeclove-school-management' )}</th>
                      <th scope="col" className="py-3 px-4">{__( 'Teacher', 'codeclove-school-management' )}</th>
                      <th scope="col" className="py-3 px-4">{__( 'Room', 'codeclove-school-management' )}</th>
                      <th scope="col" className="py-3 px-4 text-right">{__( 'Status', 'codeclove-school-management' )}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {resolvedSlots.map(({ slot, activeNow, isPast, timeHint, teacher, roomClean, gap }, idx) => {
                      return (
                        <React.Fragment key={`${slot.period_name}-${idx}`}>
                          <tr
                            className={`transition-colors ${
                              activeNow
                                ? 'bg-brand-dim/35 font-medium'
                                : isPast
                                ? 'bg-bg-surface/40 hover:bg-hover-bg'
                                : 'hover:bg-hover-bg'
                            }`}
                          >
                            <td className={`py-3.5 px-4 align-middle font-bold text-text-subtle ${activeNow ? 'border-l-4 border-l-brand' : ''}`}>
                              {slot.period_name}
                            </td>
                            <td className="py-3.5 px-4 align-middle font-semibold text-text-muted tabular-nums whitespace-nowrap">
                              {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
                            </td>
                            <td className="py-3.5 px-4 align-middle">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`font-bold text-sm ${
                                  slot.is_cancelled
                                    ? 'line-through text-text-muted'
                                    : isPast
                                    ? 'text-text-muted'
                                    : 'text-text'
                                }`}>
                                  {slot.subject_name}
                                </span>
                                {slot.is_cancelled ? (
                                  <Badge variant="danger" size="sm">
                                    {__( 'Free Period', 'codeclove-school-management' )}
                                  </Badge>
                                ) : slot.is_substitute ? (
                                  <Badge variant="warning" size="sm">
                                    {__( 'Substitute', 'codeclove-school-management' )}
                                  </Badge>
                                ) : null}
                              </div>
                              {slot.substitute_reason && (
                                <p className="mt-0.5 text-3xs text-text-subtle italic">
                                  {slot.substitute_reason}
                                </p>
                              )}
                            </td>
                            <td className={`py-3.5 px-4 align-middle ${isPast ? 'text-text-muted' : 'text-text'}`}>
                              {slot.is_cancelled ? (
                                <span className="text-text-subtle italic">
                                  {__( 'Cancelled', 'codeclove-school-management' )}
                                </span>
                              ) : teacher ? (
                                <div className="space-y-0.5">
                                  <span className="inline-flex items-center gap-1.5 font-medium">
                                    <User className="w-3.5 h-3.5 text-text-subtle shrink-0" />
                                    <span>{teacher}</span>
                                  </span>
                                  {slot.is_substitute && slot.original_teacher_name && (
                                    <div className="text-3xs text-text-subtle">
                                      {sprintf( __( 'Replacing %s', 'codeclove-school-management' ), slot.original_teacher_name )}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-text-subtle">—</span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 align-middle text-text-muted">
                              {roomClean ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <DoorClosed className="w-3.5 h-3.5 text-text-subtle shrink-0" />
                                  <span>{roomClean}</span>
                                </span>
                              ) : (
                                <span className="text-text-subtle">—</span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 align-middle text-right whitespace-nowrap">
                              {slot.is_cancelled ? (
                                <Badge variant="danger" size="sm">
                                  {__( 'Cancelled', 'codeclove-school-management' )}
                                </Badge>
                              ) : activeNow ? (
                                <div className="inline-flex flex-col items-end gap-0.5">
                                  <Badge variant="active" size="sm" className="gap-1 animate-pulse">
                                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                                    {__( 'Live Now', 'codeclove-school-management' )}
                                  </Badge>
                                  {timeHint && (
                                    <span className="text-3xs font-medium text-text-muted tabular-nums">
                                      {timeHint}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="inline-flex flex-col items-end gap-0.5">
                                  <Badge variant="default" size="sm" className={isPast ? 'text-text-muted' : undefined}>
                                    {isPast ? __( 'Completed', 'codeclove-school-management' ) : isSelectedDayToday ? __( 'Upcoming', 'codeclove-school-management' ) : __( 'Scheduled', 'codeclove-school-management' )}
                                  </Badge>
                                  {timeHint && (
                                    <span className="text-3xs font-medium text-text-subtle tabular-nums">
                                      {timeHint}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>

                          {gap && (
                            <tr key={`break-${idx}`} className="bg-bg-surface border-y border-dashed border-border text-text-muted">
                              <td className="py-2.5 px-4 align-middle text-center">
                                <Coffee className="w-3.5 h-3.5 text-brand inline" />
                              </td>
                              <td className="py-2.5 px-4 align-middle font-semibold tabular-nums text-text-muted whitespace-nowrap">
                                {formatTime(gap.startTime)} – {formatTime(gap.endTime)}
                              </td>
                              <td colSpan={3} className="py-2.5 px-4 align-middle font-bold text-xs text-text">
                                {gap.label}
                              </td>
                              <td className="py-2.5 px-4 align-middle text-right">
                                <Badge variant="default" size="sm" className="text-3xs font-semibold normal-case">
                                  {gap.durationMinutes}m
                                </Badge>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      )
                    })}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
