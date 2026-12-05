import { useState } from 'react'
import { formatDate, formatNumber, listingTitle, listingTypeLabel, moscowDate } from '../data/catalog'
import { listingOwnerId } from '../features/applications/workflow'
import { usePlatform } from '../features/platform/Platform'

export function ListingStatistics() {
  const { participant, applications, views, contacts, ownedListings } = usePlatform()
  const [primary, setPrimary] = useState('')
  const [comparison, setComparison] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const invalidPeriod = Boolean(from && to && from > to)
  const inPeriod = (day: string) => (!from || from <= day) && (!to || day <= to)
  const total = (days: Record<string, number>) => Object.entries(days)
    .reduce((sum, [day, count]) => sum + (inPeriod(day) ? count : 0), 0)
  const incoming = applications.filter(entry => listingOwnerId(entry) === participant?.id && inPeriod(moscowDate(entry.submittedAt)))
  const rows = ownedListings.map(listing => ({
    listing,
    label: listingTitle(listing) + ' · ' + listingTypeLabel[listing.type] + ' · ' + listing.location.address + ' · ' + listing.id,
    days: views[listing.id] ?? {},
    views: total(views[listing.id] ?? {}),
    contacts: total(contacts[listing.id] ?? {}),
    applications: incoming.filter(entry => entry.listing.id === listing.id).length,
  })).sort((a, b) => b.views - a.views || b.applications - a.applications)
  const selected = rows.filter(row => !primary || row.listing.id === primary || row.listing.id === comparison)
  const dates = [...new Set(selected.flatMap(row => Object.keys(row.days).filter(inPeriod)))].sort()
  const series = primary ? selected : [{
    label: 'Все объявления',
    days: Object.fromEntries(dates.map(day => [day, selected.reduce((sum, row) => sum + (row.days[day] ?? 0), 0)])),
  }]
  const maximum = dates.reduce((highest, day) => Math.max(highest, ...series.map(row => row.days[day] ?? 0)), 1)

  return <section className="workflow-panel workflow-stack">
    <h2>Статистика объявлений</h2>
    {rows.length ? <>
      <div className="workflow-fields">
        <label className="workflow-field">Начало периода<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
        <label className="workflow-field">Конец периода<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
        <label className="workflow-field">Объявление<select value={primary} onChange={event => { setPrimary(event.target.value); setComparison('') }}>
          <option value="">Все объявления</option>
          {rows.map(row => <option key={row.listing.id} value={row.listing.id}>{row.label}</option>)}
        </select></label>
        {primary && <label className="workflow-field">Сравнить с объявлением<select value={comparison} onChange={event => setComparison(event.target.value)}>
          <option value="">Без сравнения</option>
          {rows.filter(row => row.listing.id !== primary).map(row => <option key={row.listing.id} value={row.listing.id}>{row.label}</option>)}
        </select></label>}
      </div>
      {invalidPeriod ? <p role="alert">Начало периода позже окончания.</p> : <>
        <p className="workflow-muted">Повторное открытие карточки или контактов учитывается как новое событие. Входящие заявки считаются отдельно.</p>
        <div className="workflow-table-wrap"><table className="workflow-table">
          <thead><tr><th>Объявление</th><th>Открытия карточки</th><th>Открытия контактов</th><th>Заявки</th></tr></thead>
          <tbody>{selected.map(row => <tr key={row.listing.id}>
            <td>{listingTitle(row.listing)} · {listingTypeLabel[row.listing.type]}<small>{row.listing.location.address}</small></td>
            <td>{formatNumber(row.views)}</td><td>{formatNumber(row.contacts)}</td><td>{formatNumber(row.applications)}</td>
          </tr>)}</tbody>
        </table></div>
        <h3>Динамика просмотров</h3>
        {dates.length ? <div className="workflow-table-wrap"><table className="workflow-table" aria-label="Динамика просмотров по дням">
          <thead><tr><th>Дата</th>{series.map(row => <th key={row.label}>{row.label}</th>)}</tr></thead>
          <tbody>{dates.map(day => <tr key={day}><td>{formatDate(day)}</td>{series.map(row => <td key={row.label}>
            <span className="analytics-bar"><meter min={0} max={maximum} value={row.days[day] ?? 0} aria-hidden="true" />{formatNumber(row.days[day] ?? 0)}</span>
          </td>)}</tr>)}</tbody>
        </table></div> : <p>За выбранный период просмотров нет.</p>}
      </>}
    </> : <p>У компании пока нет объявлений.</p>}
  </section>
}
