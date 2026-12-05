import type { ListingType } from '../../data/catalog'
import { matchesAnalyticsScope, validateAnalyticsFilter, type AnalyticsFilter } from './scope'

export interface MarketSource {
  label: string
  provenance: 'synthetic' | 'observed' | 'official'
  coverage: string
}

interface MarketRecord {
  id: string
  date: string
  crop: string
  region: string
  grade: string | null
}

export interface PriceObservation extends MarketRecord {
  type: ListingType
  pricePerTonne: number
}

export interface TradedVolume extends MarketRecord {
  volumeTonnes: number
  turnoverRub: number
}

export interface MarketDatasets {
  priceObservations: readonly PriceObservation[]
  trades: readonly TradedVolume[]
  priceSource: MarketSource
  tradeSource: MarketSource
}

export const marketMethods = {
  averagePrice: 'Арифметическая средняя заявленных цен одной культуры и одного типа объявления. Единица — ₽/т.',
  priceTrend: 'Та же средняя по календарным месяцам. Месяц учитывает только даты внутри выбранного периода.',
  tradedVolume: 'Сумма тонн из отдельных записей о состоявшейся купле-продаже. Каждая запись учитывается один раз.',
  turnover: 'Сумма стоимости состоявшихся сделок из того же набора. Единица — ₽.',
} as const

function uniqueById<T extends MarketRecord>(items: readonly T[]): T[] {
  const unique = new Map<string, T>()
  for (const item of items) {
    if (!unique.has(item.id)) unique.set(item.id, item)
  }
  return [...unique.values()]
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key) ?? []
    group.push(item)
    groups.set(key, group)
  }
  return [...groups.values()]
}

function priceSummary(items: PriceObservation[]) {
  const priceSum = items.reduce((sum, item) => sum + item.pricePerTonne, 0)
  return {
    crop: items[0].crop,
    type: items[0].type,
    observations: items.length,
    averagePricePerTonne: Math.round(priceSum / items.length * 100) / 100,
  }
}

function tradeSummary(items: TradedVolume[]) {
  return {
    records: items.length,
    volumeTonnes: items.length ? items.reduce((sum, item) => sum + item.volumeTonnes, 0) : null,
    turnoverRub: items.length ? items.reduce((sum, item) => sum + item.turnoverRub, 0) : null,
  }
}

export function calculateMarketAnalytics(data: MarketDatasets, filter: AnalyticsFilter = {}) {
  validateAnalyticsFilter(filter)
  const prices = uniqueById(data.priceObservations).filter((item) => matchesAnalyticsScope(item, filter))
  const trades = uniqueById(data.trades).filter((item) => matchesAnalyticsScope(item, filter))
  const month = (item: MarketRecord) => item.date.slice(0, 7)

  return {
    filter: { ...filter },
    prices: {
      source: data.priceSource,
      totalObservations: prices.length,
      byCrop: groupBy(prices, (item) => JSON.stringify([item.crop, item.type])).map(priceSummary),
      byRegion: groupBy(prices, (item) => JSON.stringify([item.region, item.crop, item.type]))
        .map((items) => ({ region: items[0].region, ...priceSummary(items) })),
      byMonth: groupBy(prices, (item) => JSON.stringify([month(item), item.crop, item.type]))
        .map((items) => ({ month: month(items[0]), ...priceSummary(items) }))
        .sort((a, b) => a.month.localeCompare(b.month)),
    },
    trade: {
      source: data.tradeSource,
      total: tradeSummary(trades),
      byCrop: groupBy(trades, (item) => item.crop)
        .map((items) => ({ crop: items[0].crop, ...tradeSummary(items) })),
      byRegion: groupBy(trades, (item) => item.region)
        .map((items) => ({ region: items[0].region, ...tradeSummary(items) })),
      byMonth: groupBy(trades, month)
        .map((items) => ({ month: month(items[0]), ...tradeSummary(items) }))
        .sort((a, b) => a.month.localeCompare(b.month)),
    },
  }
}
