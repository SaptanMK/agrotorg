export interface AnalyticsFilter {
  from?: string
  to?: string
  crop?: string
  region?: string
  grade?: string
}

interface AnalyticsSlice {
  date: string
  crop: string
  region: string
  grade: string | null
}

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validateAnalyticsFilter(filter: AnalyticsFilter) {
  if ((filter.from && !isCalendarDate(filter.from)) || (filter.to && !isCalendarDate(filter.to))) {
    throw new RangeError('Период задаётся календарными датами ГГГГ-ММ-ДД')
  }
  if (filter.from && filter.to && filter.from > filter.to) {
    throw new RangeError('Начало периода позже окончания')
  }
}

export function matchesAnalyticsScope(item: AnalyticsSlice, filter: AnalyticsFilter) {
  return (!filter.from || item.date >= filter.from)
    && (!filter.to || item.date <= filter.to)
    && (!filter.crop || item.crop === filter.crop)
    && (!filter.region || item.region === filter.region)
    && (!filter.grade || item.grade === filter.grade)
}
