import type { MarketDatasets, PriceObservation, TradedVolume } from './market'

const months = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
const territories = [
  'Краснодарский край', 'Ростовская область', 'Ставропольский край',
  'Воронежская область', 'Саратовская область', 'Алтайский край',
]
const markets = [
  { crop: 'Пшеница', grade: '3', basePrice: 15_500, baseTrade: 4_800 },
  { crop: 'Пшеница', grade: '4', basePrice: 14_750, baseTrade: 3_900 },
  { crop: 'Пшеница', grade: '5', basePrice: 13_600, baseTrade: 2_700 },
  { crop: 'Ячмень', grade: '2', basePrice: 12_250, baseTrade: 2_550 },
  { crop: 'Кукуруза', grade: null, basePrice: 13_800, baseTrade: 3_200 },
  { crop: 'Овёс', grade: null, basePrice: 11_350, baseTrade: 1_220 },
  { crop: 'Рожь', grade: null, basePrice: 10_900, baseTrade: 1_550 },
  { crop: 'Гречиха', grade: null, basePrice: 24_900, baseTrade: 810 },
]
const season = [0, -800, -650, -250, 150, 410]

const priceObservations: PriceObservation[] = []
const trades: TradedVolume[] = []

for (const [monthIndex, month] of months.entries()) {
  for (const [regionIndex, region] of territories.entries()) {
    for (const [marketIndex, { crop, grade, basePrice, baseTrade }] of markets.entries()) {
      const slice = { crop, grade, region }
      const reference = `${month}-${regionIndex}-${marketIndex}`
      const regionalOffset = regionIndex * 105 - 240
      const average = basePrice + season[monthIndex] + regionalOffset
        + ((marketIndex * 37 + monthIndex * 53) % 190 - 90)
      for (const [observation, day] of ['05', '14'].entries()) {
        const date = `${month}-${day}`
        const quoteOffset = observation === 0 ? -130 : 130
        priceObservations.push(
          { ...slice, id: `quote-${reference}-${day}-sell`, date, type: 'sell', pricePerTonne: average + 160 + quoteOffset },
          { ...slice, id: `quote-${reference}-${day}-buy`, date, type: 'buy', pricePerTonne: average - 230 + quoteOffset },
        )
      }

      const volumeTonnes = Math.round(baseTrade * (0.9 + monthIndex * 0.08 + regionIndex * 0.045))
      trades.push({
        ...slice,
        id: `turnover-${reference}`,
        date: `${month}-12`,
        volumeTonnes,
        turnoverRub: volumeTonnes * (basePrice + season[monthIndex] + regionalOffset - 70),
      })
    }
  }
}

export const sampleMarket: MarketDatasets = {
  priceObservations,
  trades,
  priceSource: {
    label: 'Синтетическая выборка заявленных цен',
    provenance: 'synthetic',
    coverage: 'Шесть регионов, июнь — ноябрь 2026 года',
  },
  tradeSource: {
    label: 'Синтетический набор объёмов и оборота совершённых сделок',
    provenance: 'synthetic',
    coverage: 'Шесть регионов, июнь — ноябрь 2026 года',
  },
}
