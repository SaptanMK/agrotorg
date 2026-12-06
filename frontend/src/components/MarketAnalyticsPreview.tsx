import { Link } from 'react-router'
import { formatNumber } from '../data/catalog'
import { calculateMarketAnalytics } from '../features/analytics/market'
import { sampleMarket } from '../features/analytics/market-sample'
import { MarketPriceTrend } from './MarketPriceTrend'

const overview = calculateMarketAnalytics(sampleMarket)
const wheatOffer = overview.prices.byCrop.find((item) => item.crop === 'Пшеница' && item.type === 'sell')
const wheatPrices = overview.prices.byMonth.filter((item) => item.crop === 'Пшеница')

function Metric({ label, value, unit, context }: { label: string; value: number | null; unit: string; context: string }) {
  return <div className="market-overview-metric">
    <dt>{label}</dt>
    <dd>{value === null ? '—' : formatNumber(value)}{unit && <span> {unit}</span>}</dd>
    <small>{context}</small>
  </div>
}

export function MarketAnalyticsPreview() {
  return <section className="home-width market-overview" aria-labelledby="market-overview-title">
    <header className="market-overview-heading">
      <div>
        <p className="market-overview-kicker">Рынок зерна</p>
        <h2 id="market-overview-title">Рыночная аналитика</h2>
        <p>{sampleMarket.tradeSource.coverage}</p>
      </div>
      <Link className="button button--secondary" to="/analytics">Открыть полную аналитику</Link>
    </header>
    <div className="market-overview-content">
      <dl className="market-overview-metrics">
        <Metric label="Пшеница · предложение" value={wheatOffer?.averagePricePerTonne ?? null} unit="₽/т" context="Среднее за период" />
        <Metric label="Объём торгов" value={overview.trade.total.volumeTonnes} unit="т" context="По всем культурам" />
        <Metric label="Ценовых наблюдений" value={overview.prices.totalObservations} unit="" context="По всем культурам" />
      </dl>
      <MarketPriceTrend rows={wheatPrices} compact />
    </div>
  </section>
}
