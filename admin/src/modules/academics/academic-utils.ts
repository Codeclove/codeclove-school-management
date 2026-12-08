/**
 * academic-utils.ts — Shared calculation & display helpers for academics.
 */

import { __ } from '@/lib/i18n'

export function getAcademicMonthOptions() {
  return [
    { value: '1', label: __( 'January', 'codeclove-school-management' ) },
    { value: '2', label: __( 'February', 'codeclove-school-management' ) },
    { value: '3', label: __( 'March', 'codeclove-school-management' ) },
    { value: '4', label: __( 'April', 'codeclove-school-management' ) },
    { value: '5', label: __( 'May', 'codeclove-school-management' ) },
    { value: '6', label: __( 'June', 'codeclove-school-management' ) },
    { value: '7', label: __( 'July', 'codeclove-school-management' ) },
    { value: '8', label: __( 'August', 'codeclove-school-management' ) },
    { value: '9', label: __( 'September', 'codeclove-school-management' ) },
    { value: '10', label: __( 'October', 'codeclove-school-management' ) },
    { value: '11', label: __( 'November', 'codeclove-school-management' ) },
    { value: '12', label: __( 'December', 'codeclove-school-management' ) },
  ]
}

export interface DefaultSessionOptions {
  startMonth?: number | null
  endMonth?: number | null
  latestSession?: { start_date: string; end_date: string } | null
  now?: Date
  status?: 'draft' | 'active'
}

export function getDefaultSessionValues({
  startMonth,
  endMonth,
  latestSession,
  now = new Date(),
  status = 'draft',
}: DefaultSessionOptions = {}) {
  const sMonth = startMonth && startMonth >= 1 && startMonth <= 12 ? Math.trunc(startMonth) : 1
  const eMonth = endMonth && endMonth >= 1 && endMonth <= 12 ? Math.trunc(endMonth) : 12

  let startYear: number

  if (latestSession?.end_date && /^\d{4}-\d{2}-\d{2}/.test(latestSession.end_date)) {
    const endY = Number(latestSession.end_date.slice(0, 4))
    const endM = Number(latestSession.end_date.slice(5, 7))
    startYear = endM < sMonth ? endY : endY + 1
  } else {
    const nowY = now.getFullYear()
    const nowM = now.getMonth() + 1
    startYear = eMonth < sMonth && nowM <= eMonth ? nowY - 1 : nowY
  }

  const endYear = eMonth <= sMonth ? startYear + 1 : startYear
  const lastDay = new Date(endYear, eMonth, 0).getDate()
  const pad = (n: number) => String(n).padStart(2, '0')

  return {
    name: endYear > startYear ? `${startYear}–${endYear}` : String(startYear),
    start_date: `${startYear}-${pad(sMonth)}-01`,
    end_date: `${endYear}-${pad(eMonth)}-${pad(lastDay)}`,
    status,
  }
}

export function calculateTermSplits(startStr: string, endStr: string, count: number, label: string) {
  const start = new Date(startStr + 'T00:00:00')
  const end = new Date(endStr + 'T00:00:00')
  const totalDays = Math.round((end.getTime() - start.getTime()) / 864e5) + 1
  const daysPerTerm = Math.floor(totalDays / count)
  const prefix =
    count === 2
      ? __( 'Semester', 'codeclove-school-management' )
      : count === 4
      ? __( 'Quarter', 'codeclove-school-management' )
      : label
  const code = count === 2 ? 'S' : count === 4 ? 'Q' : 'T'

  // ponytail: en-CA locale formats natively as YYYY-MM-DD
  const toYMD = (d: Date) => d.toLocaleDateString('en-CA')

  return Array.from({ length: count }, (_, i) => {
    const s = new Date(start)
    s.setDate(s.getDate() + i * daysPerTerm)
    const e = i === count - 1 ? end : new Date(start)
    if (i !== count - 1) {
      e.setDate(e.getDate() + (i + 1) * daysPerTerm - 1)
    }
    const finalEnd = e > end ? end : e
    return {
      name: `${prefix} ${i + 1}`,
      code: `${code}${i + 1}`,
      start_date: toYMD(s),
      end_date: toYMD(finalEnd),
    }
  })
}
