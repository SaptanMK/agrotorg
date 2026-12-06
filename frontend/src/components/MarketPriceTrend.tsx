import { useState } from 'react'
import { formatNumber, type ListingType } from '../data/catalog'

type PriceRow = { month: string; crop: string; type: ListingType; averagePricePerTonne: number }
type MonthlyPrices = { month: string; sell?: number; buy?: number }
const sides = ['sell', 'buy'] as const
const labels = { sell: 'Предложение', buy: 'Спрос' }
const monthFormat = new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', month: 'short', year: 'numeric' })

function monthNumber(month: string) {
  const [year, number] = month.split('-').map(Number)
  return year * 12 + number - 1
}

export function MarketPriceTrend({ rows, compact = false }: { rows: PriceRow[]; compact?: boolean }) {
  const [selection, setSelection] = useState('Пшеница')
  const crops = [...new Set(rows.map((row) => row.crop))].sort()
  const crop = crops.includes(selection) ? selection : crops[0]
  const prices = rows.filter((row) => row.crop === crop)
  const grouped = new Map<string, MonthlyPrices>()
  for (const row of prices) {
    const current = grouped.get(row.month) ?? { month: row.month }
    current[row.type] = row.averagePricePerTonne
    grouped.set(row.month, current)
  }
  const months = [...grouped.values()].sort((a, b) => a.month.localeCompare(b.month))
  if (!months.length) return <section className="workflow-panel workflow-stack">
    <h2>Динамика цен по месяцам</h2><p>За выбранный период по этим условиям данных нет.</p>
  </section>

  const values = prices.map((row) => row.averagePricePerTonne)
  const bottom = Math.floor(Math.min(...values) / 500) * 500
  const top = Math.max(bottom + 500, Math.ceil(Math.max(...values) / 500) * 500)
  const start = monthNumber(months[0].month)
  const span = monthNumber(months[months.length - 1].month) - start
  const x = (month: string) => span ? 72 + (monthNumber(month) - start) / span * 556 : 350
  const y = (value: number) => 157 - (value - bottom) / (top - bottom) * 132
  const date = (month: string) => monthFormat.format(new Date(month + '-01T00:00:00Z')).replace(/\s*г\.$/, '')

  const Wrapper = compact ? 'div' : 'section'

  return <Wrapper className={`${compact ? '' : 'workflow-panel workflow-stack'} price-trend${compact ? ' price-trend--compact' : ''}`}>
    <div className="workflow-heading"><div>
      <h2>Динамика цен по месяцам</h2>
      <p className="workflow-muted">Средняя заявленная цена за тонну, ₽ · {crop}</p>
    </div>
      {crops.length > 1 && <label className="workflow-field">Культура на графике
        <select value={crop} onChange={(event) => setSelection(event.target.value)}>
          {crops.map((name) => <option key={name}>{name}</option>)}
        </select>
      </label>}
    </div>
    <div className="price-trend-body">
      <div aria-hidden={!compact}>
        <div className="price-key">{sides.map((side) => <span key={side} className={'price-' + side}>{labels[side]}</span>)}</div>
        <svg viewBox="0 0 675 193" className="price-chart" role={compact ? 'img' : undefined}
          aria-label={compact ? `Динамика цен на ${crop}: предложение и спрос, рублей за тонну` : undefined}>
          {[top, (top + bottom) / 2, bottom].map((tick) => <g key={tick}>
            <line className="price-grid" x1="62" x2="641" y1={y(tick)} y2={y(tick)} />
            <text x="53" y={y(tick) + 4} textAnchor="end">{formatNumber(tick)}</text>
          </g>)}
          {months.map(({ month }) => <text key={month} x={x(month)} y="183" textAnchor="middle">{date(month)}</text>)}
          {sides.map((side) => <g key={side} className={'price-' + side}>
            {months.map((row, i) => {
              const value = row[side]
              if (value === undefined) return null
              const prev = months[i - 1]
              const previousValue = prev?.[side]
              const consecutive = prev && monthNumber(prev.month) + 1 === monthNumber(row.month)
              return <g key={row.month}>
                {consecutive && previousValue !== undefined && <line x1={x(prev.month)} y1={y(previousValue)} x2={x(row.month)} y2={y(value)} />}
                <circle cx={x(row.month)} cy={y(value)} r="3.5" />
              </g>
            })}
          </g>)}
        </svg>
      </div>
      {!compact && <div className="workflow-table-wrap"><table className="workflow-table" aria-label={`Средние цены за тонну в рублях, ${crop}`}>
        <thead><tr><th scope="col">Месяц</th><th scope="col">Предложение</th><th scope="col">Спрос</th></tr></thead>
        <tbody>{months.map((row) => <tr key={row.month}><th scope="row">{date(row.month)}</th>
          {sides.map((side) => <td key={side}>{row[side] === undefined ? '—' : formatNumber(row[side])}</td>)}
        </tr>)}</tbody>
      </table></div>}
    </div>
  </Wrapper>
}
