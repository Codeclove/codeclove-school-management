import { describe, expect, it } from 'vitest'
import type { AcademicTerm } from '@/api/academics'
import {
  getIsoDayOfWeek,
  getLocalTodayIso,
  pickTermForDate,
} from '@/pro/modules/timetable/term-utils'

const makeTerm = (overrides: Partial<AcademicTerm> & Pick<AcademicTerm, 'id' | 'name' | 'start_date' | 'end_date'>): AcademicTerm => ({
  session_id: 10,
  code: `T${overrides.id}`,
  sort_order: overrides.id,
  status: 'active',
  created_at: '2026-04-01 00:00:00',
  ...overrides,
})

const terms: AcademicTerm[] = [
  makeTerm({ id: 24, name: 'Term 1', start_date: '2026-04-01', end_date: '2026-07-31', sort_order: 1 }),
  makeTerm({ id: 25, name: 'Term 2', start_date: '2026-08-01', end_date: '2026-11-30', sort_order: 2 }),
  makeTerm({ id: 26, name: 'Term 3', start_date: '2026-12-01', end_date: '2027-03-31', sort_order: 3 }),
]

describe('Timetable term & date utilities', () => {
  describe('getLocalTodayIso', () => {
    it('formats local calendar date with zero-padding instead of UTC', () => {
      // Construct a local Date right after midnight (00:30 local).
      // In UTC+ timezones, toISOString() would return the previous day.
      const localAfterMidnight = new Date(2026, 11, 25, 0, 30, 0)
      expect(getLocalTodayIso(localAfterMidnight)).toBe('2026-12-25')

      const singleDigitDate = new Date(2026, 0, 5, 23, 59, 59)
      expect(getLocalTodayIso(singleDigitDate)).toBe('2026-01-05')
    })
  })

  describe('getIsoDayOfWeek', () => {
    it('maps Monday-Saturday to 1-6 and Sunday to ISO 7 (never 0)', () => {
      expect(getIsoDayOfWeek('2026-12-21')).toBe(1) // Monday
      expect(getIsoDayOfWeek('2026-12-22')).toBe(2) // Tuesday
      expect(getIsoDayOfWeek('2026-12-23')).toBe(3) // Wednesday
      expect(getIsoDayOfWeek('2026-12-24')).toBe(4) // Thursday
      expect(getIsoDayOfWeek('2026-12-25')).toBe(5) // Friday
      expect(getIsoDayOfWeek('2026-12-26')).toBe(6) // Saturday
      expect(getIsoDayOfWeek('2026-12-27')).toBe(7) // Sunday
    })

    it('falls back to 1 for empty or malformed dates', () => {
      expect(getIsoDayOfWeek('')).toBe(1)
      expect(getIsoDayOfWeek('invalid')).toBe(1)
    })
  })

  describe('pickTermForDate', () => {
    it('picks the term whose date range contains the target date even when all terms are active', () => {
      expect(pickTermForDate(terms, '2026-04-01')?.id).toBe(24)
      expect(pickTermForDate(terms, '2026-06-15')?.id).toBe(24)
      expect(pickTermForDate(terms, '2026-10-12')?.id).toBe(25)
      expect(pickTermForDate(terms, '2026-12-25')?.id).toBe(26)
      expect(pickTermForDate(terms, '2027-03-31')?.id).toBe(26)
    })

    it('ignores archived terms', () => {
      const withArchived: AcademicTerm[] = [
        makeTerm({ id: 1, name: 'Archived Term', start_date: '2026-12-01', end_date: '2027-03-31', sort_order: 0, status: 'archived' }),
        ...terms,
      ]
      expect(pickTermForDate(withArchived, '2026-12-25')?.id).toBe(26)
    })

    it('picks the most recently ended term during a break between terms', () => {
      const withGap: AcademicTerm[] = [
        makeTerm({ id: 1, name: 'Term 1', start_date: '2026-04-01', end_date: '2026-06-30', sort_order: 1 }),
        makeTerm({ id: 2, name: 'Term 2', start_date: '2026-08-01', end_date: '2026-11-30', sort_order: 2 }),
      ]
      expect(pickTermForDate(withGap, '2026-07-15')?.id).toBe(1)
      expect(pickTermForDate(withGap, '2027-01-10')?.id).toBe(2)
    })

    it('picks the earliest upcoming term when targetDate precedes all terms', () => {
      expect(pickTermForDate(terms, '2026-02-01')?.id).toBe(24)
    })

    it('falls back to first term if all terms are archived, and undefined if empty', () => {
      const archivedOnly = terms.map((t) => ({ ...t, status: 'archived' as const }))
      expect(pickTermForDate(archivedOnly, '2026-12-25')?.id).toBe(24)
      expect(pickTermForDate([], '2026-12-25')).toBeUndefined()
    })
  })
})
