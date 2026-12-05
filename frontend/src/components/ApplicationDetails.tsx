import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { formatMoscowDateTime, formatNumber, listingTypeLabel } from '../data/catalog'
import {
  applicationStatusLabels, initiatorId, isCompleted, listingOwnerId, termsTotalRub,
  type Application, type ApplicationTerms,
} from '../features/applications/workflow'
import { usePlatform } from '../features/platform/Platform'
import { applicationErrors } from './ApplicationForm'

export function applicationLabel(application: Application) {
  return isCompleted(application) ? 'Сделка состоялась' : applicationStatusLabels[application.status]
}

function Terms({ terms }: { terms: ApplicationTerms }) {
  return <span>{formatNumber(terms.volumeTonnes)} т · {formatNumber(terms.pricePerTonne)} ₽/т · {formatNumber(termsTotalRub(terms))} ₽</span>
}

export function ApplicationDetails({ application }: { application: Application }) {
  const { participant, participants, publishedListings, update } = usePlatform()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [closeAction, setCloseAction] = useState<'decline' | 'withdraw'>()
  const actor = participant?.id
  const originator = initiatorId(application)
  const owner = listingOwnerId(application)
  const seller = application.listing.sellerId
  const buyer = application.buyerId
  const offer = 'offer' in application ? application.offer : undefined
  const title = [application.listing.crop, application.listing.grade && `${application.listing.grade} класс`].filter(Boolean).join(' · ')
  const live = publishedListings.some((item) => item.id === application.listing.id)
  const companyName = (id: string) => participants.find((entry) => entry.id === id)?.name ?? 'Компания'
  const canAccept = application.status === 'submitted' && actor === owner
  const canWithdraw = actor === originator && (application.status === 'submitted' || application.status === 'accepted')
  const canPropose = application.status === 'accepted' && actor === seller
  const canConfirm = application.status === 'accepted' && actor === buyer && !!offer
  const completed = isCompleted(application)
  const ownCompletion = application.status === 'agreed' && actor && Object.hasOwn(application.confirmations ?? {}, actor)
  const offers = [...(application.previousOffers ?? []), ...(offer ? [offer] : [])]

  async function act(action: Parameters<typeof update>[1]) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const result = await update(application.id, action)
      if (result.ok) setCloseAction(undefined)
      else setError(applicationErrors[result.reason])
    } finally {
      setPending(false)
    }
  }

  function propose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    void act({ type: 'proposeTerms', terms: {
      volumeTonnes: Number(values.get('volume')),
      pricePerTonne: Number(values.get('price')),
    } })
  }

  return <section className="workflow-panel workflow-stack" aria-label="Детали заявки">
    <div className="workflow-heading">
      <h2>{live ? <Link to={`/listings/${application.listing.id}`}>{title}</Link> : title}</h2>
      <span className="workflow-status">{applicationLabel(application)}</span>
    </div>
    <p className="workflow-muted">{listingTypeLabel[application.listing.type ?? 'sell']} · {application.listing.address ?? application.listing.region} · {formatMoscowDateTime(application.submittedAt)}</p>
    <dl className="workflow-definition">
      <div><dt>Покупатель</dt><dd>{companyName(buyer)}</dd></div>
      <div><dt>Продавец</dt><dd>{companyName(seller)}</dd></div>
      {application.listing.availableAtSubmission !== undefined && <div><dt>Доступно при подаче</dt>
        <dd>{formatNumber(application.listing.availableAtSubmission)} т</dd></div>}
      <div><dt>Исходный запрос</dt><dd><Terms terms={application.requested} /></dd></div>
      {offer && <div><dt>{application.status === 'agreed' ? 'Согласованные условия' : 'Последнее предложение'}</dt><dd><Terms terms={offer} /></dd></div>}
      {'reason' in application && <div><dt>Причина</dt><dd>{application.reason}</dd></div>}
    </dl>
    {application.delivery && <details>
      <summary>Расчёт доставки</summary>
      <div className="workflow-stack workflow-inset">
        {application.delivery.approximate && <p>Приблизительный маршрут</p>}
        <p>Откуда — {application.delivery.origin}</p>
        <p>Куда — {application.delivery.destination}</p>
        <p>{formatNumber(application.delivery.volumeTonnes)} т · {formatNumber(application.delivery.distanceKm)} км · {formatNumber(application.delivery.durationMinutes)} мин за рейс · {formatNumber(application.delivery.truckTrips)} рейс(ов)</p>
        <p>Оценка стоимости {formatNumber(application.delivery.estimatedCostRub)} ₽</p>
        <small>{formatMoscowDateTime(application.delivery.calculatedAt)}</small>
      </div>
    </details>}
    {offers.length > 0 && <details>
      <summary>История условий ({offers.length})</summary>
      <ol className="workflow-history">
        {offers.map((entry) => <li key={entry.revision}>Версия {entry.revision} · {formatMoscowDateTime(entry.proposedAt)} · <Terms terms={entry} /></li>)}
      </ol>
    </details>}
    {canPropose && <form key={offer?.revision ?? 0} className="workflow-stack" onSubmit={propose}>
      <h3>Условия продавца</h3>
      <fieldset className="workflow-fields" disabled={pending}>
        <label className="workflow-field">Объём, т
          <input name="volume" type="number" step="0.001" min={application.listing.minimumTonnes ?? 0.001}
            max={application.requested.volumeTonnes} defaultValue={(offer ?? application.requested).volumeTonnes} required />
        </label>
        <label className="workflow-field">Цена, ₽/т
          <input name="price" type="number" step="0.01" min="0.01" defaultValue={(offer ?? application.requested).pricePerTonne} required />
        </label>
      </fieldset>
      <button className="button button--primary" type="submit" disabled={pending}>{offer ? 'Обновить условия' : 'Предложить условия'}</button>
    </form>}
    {application.status === 'submitted' && !live && <p role="status">Объявление снято с публикации. Одобрить заявку сейчас нельзя.</p>}
    <div className="workflow-actions">
      {canAccept && live && <button className="button button--primary" type="button" disabled={pending}
        onClick={() => void act({ type: 'accept' })}>Одобрить заявку</button>}
      {canAccept && <button className="button button--secondary" type="button" disabled={pending}
        onClick={() => setCloseAction('decline')}>Отклонить</button>}
      {canWithdraw && <button className="button button--secondary" type="button" disabled={pending}
        onClick={() => setCloseAction('withdraw')}>Отозвать заявку</button>}
      {canConfirm && <button className="button button--primary" type="button" disabled={pending}
        onClick={() => void act({ type: 'confirmTerms', expectedRevision: offer.revision })}>Подтвердить условия</button>}
      {application.status === 'agreed' && !completed && !ownCompletion &&
        <button className="button button--primary" type="button" disabled={pending}
          onClick={() => void act({ type: 'confirmCompletion' })}>Отметить состоявшуюся сделку</button>}
    </div>
    {ownCompletion && !completed && <p role="status">Ваша отметка сохранена. Ожидается отметка контрагента.</p>}
    {application.status === 'accepted' && !offer && actor === buyer && <p>Ожидаются условия продавца.</p>}
    {application.status === 'accepted' && offer && actor === seller && <p>Ожидается подтверждение покупателя.</p>}
    {closeAction && <form className="workflow-stack" onSubmit={(event) => {
      event.preventDefault()
      void act({ type: closeAction, reason: String(new FormData(event.currentTarget).get('reason') ?? '') })
    }}>
      <label className="workflow-field">Причина {closeAction === 'decline' ? 'отклонения' : 'отзыва'}
        <textarea name="reason" rows={3} maxLength={500} required />
      </label>
      <div className="workflow-actions">
        <button className="button button--primary" type="submit" disabled={pending}>{closeAction === 'decline' ? 'Отклонить заявку' : 'Подтвердить отзыв'}</button>
        <button className="button button--secondary" type="button" onClick={() => setCloseAction(undefined)}>Отмена</button>
      </div>
    </form>}
    {error && <p className="workflow-error" role="alert">{error}</p>}
  </section>
}
