import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { formatDate, formatNumber, moscowDate } from '../data/catalog'
import { isRecord, readLocal, withStorageWrite, writeLocal } from '../data/browserStorage'
import mapArt from '../assets/figma/tariff-map.png'
import expertArt from '../assets/figma/tariff-expert.png'

const plans = [
  { id: 'start', name: 'Начальный', limit: 2, price: 0, art: mapArt },
  { id: 'standard', name: 'Стандарт', limit: 10, price: 2490, art: mapArt },
  { id: 'expert', name: 'Эксперт', limit: 20, price: 3490, art: expertArt },
] as const

type Plan = typeof plans[number]
interface Subscription { planId: Plan['id']; until: string | null; renewal: boolean }

function readSubscription(key: string): Subscription | null {
  const value = readLocal(key)
  if (!isRecord(value) || typeof value.renewal !== 'boolean') return null
  const plan = plans.find(item => item.id === value.planId)
  if (!plan) return null
  if (!plan.price) return { planId: plan.id, until: null, renewal: false }
  if (typeof value.until !== 'string' || !Number.isFinite(Date.parse(value.until)) || Date.parse(value.until) <= Date.now()) return null
  return { planId: plan.id, until: value.until, renewal: value.renewal }
}

function nextMonth() {
  const date = new Date()
  const day = date.getDate()
  date.setDate(1)
  date.setMonth(date.getMonth() + 1)
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  date.setDate(Math.min(day, lastDay))
  return date.toISOString()
}

function PlanCard({ plan, choose, current }: { plan: Plan; choose?: () => void; current?: boolean }) {
  return <article className={'tariff-card' + (plan.price ? '' : ' tariff-card--start')}>
    <div className="tariff-art"><img src={plan.art} alt="" /></div>
    <div className="tariff-summary">
      <h3>{plan.name}</h3>
      <dl>
        <div><dt>Количество объявлений</dt><dd>{plan.limit}</dd></div>
        <div><dt>Срок действия</dt><dd>{plan.price ? '1 месяц' : 'Бессрочно'}</dd></div>
        <div><dt>Стоимость</dt><dd>{plan.price ? formatNumber(plan.price) + ' ₽' : 'Бесплатно'}</dd></div>
      </dl>
      {choose && <button className="button tariff-choose" disabled={current} onClick={choose} type="button">
        {current ? 'Текущий тариф' : 'Выбрать тариф'}
      </button>}
    </div>
  </article>
}

export function AccountSubscription({ companyId, billing }: { companyId: string; billing: boolean }) {
  const [params, setParams] = useSearchParams()
  const key = 'agrotorg:subscription:' + companyId
  const [active, setActive] = useState(() => readSubscription(key))
  const [renewal, setRenewal] = useState(false)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const selected = plans.find(item => item.id === params.get('plan'))
  const current = plans.find(item => item.id === active?.planId)

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === null || event.key === key) setActive(readSubscription(key))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  async function save(plan: Plan) {
    setPending(true)
    try {
      const next = { planId: plan.id, until: plan.price ? nextMonth() : null, renewal: Boolean(plan.price && renewal) }
      if (!await withStorageWrite(key, () => writeLocal(key, next))) {
        setMessage('Не удалось сохранить тариф. Проверьте доступ к хранилищу браузера.')
        return
      }
      setActive(next)
      setMessage('Подключен тариф «' + plan.name + '».')
      setParams({ tab: 'subscription' })
    } finally { setPending(false) }
  }

  async function disableRenewal() {
    const updated = await withStorageWrite(key, () => {
      const latest = readSubscription(key)
      if (!latest?.renewal) return latest
      const next = { ...latest, renewal: false }
      return writeLocal(key, next) ? next : undefined
    })
    if (updated === undefined) setMessage('Не удалось сохранить настройки автоплатежа.')
    else { setActive(updated); setMessage('') }
  }

  if (billing) return <section className="account-section billing-settings">
    <h2>Автоплатежи</h2>
    {message && <p role="status">{message}</p>}
    {active && current ? <>
      <div className="billing-record">
        <div><h3>{current.name}</h3><p>{active.until ? 'Активен до ' + formatDate(moscowDate(active.until)) : 'Бессрочно'}</p>
          <strong>{current.price ? formatNumber(current.price) + ' ₽' : 'Бесплатно'}</strong></div>
        <div><p>Автоплатеж {active.renewal ? 'включен' : 'отключен'}</p><Link to="/account?tab=subscription">Посмотреть тарифы</Link></div>
      </div>
      {active.renewal && <button type="button" className="button account-outline" onClick={disableRenewal}>Отключить автоплатеж</button>}
    </> : <div className="detail-panel account-empty"><p>Подключенных тарифов и автоплатежей пока нет.</p>
      <Link className="button account-outline" to="/account?tab=subscription">Посмотреть тарифы</Link></div>}
  </section>

  if (selected) return <div className="plan-checkout">
    <section className="account-section"><h2>Подключение тарифа</h2><PlanCard plan={selected} /></section>
    <form className="account-section" onSubmit={event => { event.preventDefault(); if (!pending) void save(selected) }}>
      <h2>Условия подключения</h2>
      {message && <p role="alert">{message}</p>}
      <p className="billing-record">Подключение без списания средств</p>
      {selected.price > 0 && <fieldset className="renewal-options"><legend>Автоплатеж</legend>
        <label><input type="radio" name="renewal" checked={renewal} onChange={() => setRenewal(true)} /> Включен</label>
        <label><input type="radio" name="renewal" checked={!renewal} onChange={() => setRenewal(false)} /> Отключен</label>
      </fieldset>}
      <button type="submit" disabled={pending} className="button button--green">Подключить тариф</button>
      <Link className="cancel-plan" to="/account?tab=subscription">Отмена</Link>
    </form>
  </div>

  return <section className="account-section">
    <h2>Тарифы</h2>
    {message && <p role="status">{message}</p>}
    <div className="tariff-grid">{plans.map(plan => <PlanCard key={plan.id} plan={plan} current={active?.planId === plan.id}
      choose={() => { setMessage(''); setRenewal(false); setParams({ tab: 'subscription', plan: plan.id }) }} />)}</div>
  </section>
}
