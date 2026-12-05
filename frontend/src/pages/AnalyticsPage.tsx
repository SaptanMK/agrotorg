import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { MarketPriceTrend } from '../components/MarketPriceTrend'
import { formatNumber, moscowDate } from '../data/catalog'
import { isCompleted } from '../features/applications/workflow'
import { calculateMarketAnalytics, marketMethods } from '../features/analytics/market'
import { sampleMarket } from '../features/analytics/market-sample'
import { calculatePlatformAnalytics, platformMethods } from '../features/analytics/platform'
import { matchesAnalyticsScope, validateAnalyticsFilter, type AnalyticsFilter } from '../features/analytics/scope'
import { usePlatform } from '../features/platform/Platform'

function ReportTable({ title, headings, rows }: { title: string; headings: string[]; rows: ReactNode[][] }) {
  return <section className="workflow-panel workflow-stack">
    <h2>{title}</h2>
    {rows.length ? <div className={`workflow-table-wrap${rows.length > 12 ? ' analytics-table-scroll' : ''}`}><table className="workflow-table">
      <thead><tr>{headings.map((heading) => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, col) => <td key={col}>{cell}</td>)}</tr>)}</tbody>
    </table></div> : <p>За выбранный период по этим условиям данных нет.</p>}
  </section>
}

function Amount({ amount, unit }: { amount: number | null; unit: string }) {
  return amount === null ? '—' : `${formatNumber(amount)} ${unit}`
}

const sideLabels = { sell: 'Предложение', buy: 'Спрос' }

function MarketReport({ filter }: { filter: AnalyticsFilter }) {
  const { prices, trade } = calculateMarketAnalytics(sampleMarket, filter)
  const totals = [
    { label: 'Торговый объём', amount: trade.total.volumeTonnes, unit: 'т' },
    { label: 'Денежный оборот', amount: trade.total.turnoverRub, unit: '₽' },
  ]
  const tradeTotals = (row: { volumeTonnes: number | null; turnoverRub: number | null }) =>
    [<Amount amount={row.volumeTonnes} unit="т" />, <Amount amount={row.turnoverRub} unit="₽" />]

  return <>
    <p className="workflow-muted">Модельная выборка · {sampleMarket.tradeSource.coverage}</p>
    <dl className="analytics-metrics">
      {totals.map(({ label, amount, unit }) => <div key={label} className="workflow-panel">
        <dt>{label}</dt><dd><Amount amount={amount} unit={unit} /></dd>
      </div>)}
    </dl>
    <MarketPriceTrend rows={prices.byMonth} />
    <ReportTable title="Средние заявленные цены" headings={['Культура', 'Сторона рынка', 'Цена, ₽/т', 'Наблюдения']}
      rows={prices.byCrop.map((row) => [row.crop, sideLabels[row.type], formatNumber(row.averagePricePerTonne), row.observations])} />
    <div className="analytics-split">
      <ReportTable title="Торговля по культурам" headings={['Культура', 'Объём', 'Оборот']}
        rows={trade.byCrop.map((row) => [row.crop, ...tradeTotals(row)])} />
      <ReportTable title="Торговля по регионам" headings={['Регион', 'Объём', 'Оборот']}
        rows={trade.byRegion.map((row) => [row.region, ...tradeTotals(row)])} />
    </div>
    <ReportTable title="Цены по регионам" headings={['Регион', 'Культура', 'Сторона рынка', 'Средняя цена, ₽/т']}
      rows={prices.byRegion.map((row) => [row.region, row.crop, sideLabels[row.type], formatNumber(row.averagePricePerTonne)])} />
    <details className="workflow-panel"><summary>Как считаются показатели</summary>
      <ul className="workflow-inset">{Object.values(marketMethods).map((method) => <li key={method}>{method}</li>)}</ul>
    </details>
  </>
}

function PlatformReport({ filter }: { filter: AnalyticsFilter }) {
  const { publications, applications } = usePlatform()
  const { listings, applications: funnel } = calculatePlatformAnalytics(publications, applications, filter)
  const completed = applications.filter((item) => {
    const date = moscowDate(item.submittedAt)
    return isCompleted(item) && matchesAnalyticsScope({ ...item.listing, date }, filter)
  }).length

  return <>
    <dl className="analytics-metrics">
      <div className="workflow-panel"><dt>Согласованный объём</dt><dd><Amount amount={funnel.agreedVolumeTonnes} unit="т" /></dd></div>
      <div className="workflow-panel"><dt>Согласованная сумма</dt><dd><Amount amount={funnel.agreedValueRub} unit="₽" /></dd></div>
    </dl>
    <ReportTable title="Публикации объявлений" headings={['Сторона рынка', 'Публикации', 'Заявленный объём', 'Оценка по заявленным ценам']}
      rows={(['sell', 'buy'] as const).map((type) => [sideLabels[type], formatNumber(listings[type].count),
        <Amount amount={listings[type].volumeTonnes} unit="т" />, <Amount amount={listings[type].valuationAtAskingPriceRub} unit="₽" />])} />
    <ReportTable title="Воронка заявок" headings={['Этап', 'Количество']}
      rows={Object.entries({
        'Отправлены': funnel.submitted, 'Одобрены': funnel.accepted,
        'Условия согласованы': funnel.agreed, 'Сделки отмечены обеими сторонами': completed,
      }).map(([label, count]) => [label, formatNumber(count)])} />
    <details className="workflow-panel"><summary>Как считаются показатели</summary>
      <ul className="workflow-inset">{Object.values(platformMethods).map((method) => <li key={method}>{method}</li>)}</ul>
    </details>
  </>
}

const marketRecords = [...sampleMarket.priceObservations, ...sampleMarket.trades]
const marketDates = marketRecords.map((item) => item.date).sort()
const initialMarketFilter = { from: marketDates[0], to: marketDates.at(-1) ?? '' }

function AnalyticsReport({ platform }: { platform: boolean }) {
  const { publications, applications } = usePlatform()
  const records = platform ? [...publications, ...applications.map((item) => item.listing)] : marketRecords
  const [filter, setFilter] = useState<AnalyticsFilter>(platform ? {} : initialMarketFilter)
  const cultures = [...new Set(records.map((record) => record.crop))].sort()
  const regions = [...new Set(records.map((record) => record.region))].sort()
  const grades = [...new Set(records.filter((record) => !filter.crop || record.crop === filter.crop)
    .map((record) => record.grade).filter((grade): grade is string => grade !== null))].sort()
  let periodError = ''
  try {
    validateAnalyticsFilter(filter)
  } catch {
    periodError = filter.from && filter.to && filter.from > filter.to
      ? 'Начало периода должно быть раньше окончания или совпадать с ним.'
      : 'Укажите действительные даты периода.'
  }

  return <>
    <section className="workflow-panel workflow-stack" aria-label="Фильтры аналитики">
      <div className="analytics-filters">
        <label className="workflow-field">Культура
          <select value={filter.crop ?? ''} onChange={(event) => setFilter({ ...filter, crop: event.target.value, grade: '' })}>
            <option value="">Все культуры</option>{cultures.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="workflow-field">Регион
          <select value={filter.region ?? ''} onChange={(event) => setFilter({ ...filter, region: event.target.value })}>
            <option value="">Все регионы</option>{regions.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        {grades.length > 0 && <label className="workflow-field">Класс
          <select value={filter.grade ?? ''} onChange={(event) => setFilter({ ...filter, grade: event.target.value })}>
            <option value="">Все классы</option>{grades.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>}
        <label className="workflow-field">Начало периода
          <input type="date" value={filter.from ?? ''} onChange={(event) => setFilter({ ...filter, from: event.target.value || undefined })} />
        </label>
        <label className="workflow-field">Конец периода
          <input type="date" value={filter.to ?? ''} onChange={(event) => setFilter({ ...filter, to: event.target.value || undefined })} />
        </label>
      </div>
      <button className="reset-button" type="button" onClick={() => setFilter(platform ? {} : initialMarketFilter)}>Сбросить фильтры</button>
      {periodError && <p role="alert" className="workflow-error">{periodError}</p>}
    </section>
    {!periodError && (platform ? <PlatformReport filter={filter} /> : <MarketReport filter={filter} />)}
  </>
}

export function AnalyticsPage() {
  const [params] = useSearchParams()
  const platform = params.get('view') === 'platform'
  return <div className="page wide workflow-page">
    <nav className="breadcrumbs" aria-label="Хлебные крошки"><Link to="/">Главная</Link><span aria-hidden="true">–</span>
      <span aria-current="page">Аналитика</span></nav>
    <h1 className="catalog-title">Аналитика</h1>
    <nav className="company-tabs workflow-tabs" aria-label="Разделы аналитики">
      <Link to="/analytics" aria-current={platform ? undefined : 'page'}>Рынок зерна</Link>
      <Link to="/analytics?view=platform" aria-current={platform ? 'page' : undefined}>Площадка Агроторг</Link>
    </nav>
    <AnalyticsReport key={String(platform)} platform={platform} />
  </div>
}
