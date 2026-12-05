import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { availableTonnes, formatNumber, type Listing } from '../data/catalog'
import { type ApplicationFailure, termsTotalRub } from '../features/applications/workflow'
import type { DeliveryQuote } from '../features/delivery/delivery'
import { usePlatform } from '../features/platform/Platform'

export const applicationErrors: Record<ApplicationFailure, string> = {
  'listing-not-found': 'Объявление снято с публикации.',
  'listing-is-not-for-sale': 'Расчёт для объявления о закупке недоступен.',
  'invalid-participant': 'Выберите другую компанию или откройте объявление контрагента.',
  'invalid-id': 'Повторите отправку заявки.',
  'duplicate-id': 'Заявка уже отправлена.',
  'price-changed': 'Цена изменилась. Проверьте новую цену и сумму, затем подтвердите отправку.',
  'storage-unavailable': 'Не удалось сохранить изменения. Проверьте настройки хранилища браузера и повторите действие.',
  'wrong-participant': 'Действие доступно другой стороне заявки.',
  'invalid-status': 'Состояние заявки изменилось. Проверьте доступные действия.',
  'invalid-time': 'Проверьте дату и время на устройстве.',
  'invalid-terms': 'Проверьте цену и допустимый объём.',
  'offer-missing': 'Продавец ещё не предложил условия.',
  'offer-changed': 'Продавец обновил условия. Проверьте новую версию перед подтверждением.',
  'application-not-found': 'Заявка не найдена.',
  'insufficient-volume': 'Доступного объёма уже недостаточно.',
  'reason-required': 'Укажите причину длиной до 500 символов.',
  'delivery-unavailable': 'Расчёт доставки для этого объёма и адреса недоступен.',
}

interface DeliveryFields {
  destination: string
  volume: string
}

export function ApplicationForm({ listing, quote, delivery }: { listing: Listing; quote?: DeliveryQuote; delivery: DeliveryFields }) {
  const { participant, submit } = usePlatform()
  const { search, state } = useLocation()
  const [previousPrice, setPreviousPrice] = useState<number>()
  const [volume, setVolume] = useState('')
  const [includeDelivery, setIncludeDelivery] = useState(true)
  const [pending, setPending] = useState(false)
  const [outcome, setOutcome] = useState<{ id: string } | { error: string }>()
  const remaining = availableTonnes(listing)
  const volumeTonnes = Number(volume)
  const currentPrice = listing.pricePerTonne
  const matchesQuote = quote && quote.volumeTonnes === volumeTonnes

  function closeForm() {
    setPreviousPrice(undefined)
    setOutcome(undefined)
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    try {
      const result = await submit({
        listingId: listing.id,
        volumeTonnes,
        expectedPricePerTonne: currentPrice,
        deliveryDestinationId: includeDelivery && matchesQuote ? quote.destination.id : undefined,
      })
      if (!result.ok && result.reason === 'price-changed') setPreviousPrice(currentPrice)
      setOutcome(result.ok ? { id: result.application.id } : { error: applicationErrors[result.reason] })
    } finally {
      setPending(false)
    }
  }

  if (outcome && 'id' in outcome) {
    return <div className="workflow-stack">
      <p role="status">Заявка отправлена.</p>
      <Link className="button button--secondary" to={`/account?tab=outgoing&application=${outcome.id}`}>Открыть заявку</Link>
      <button className="reset-button" type="button" onClick={closeForm}>Отправить ещё заявку</button>
    </div>
  }

  if (participant?.id === listing.participant.id) {
    return <Link className="button button--secondary" to="/account?tab=listings">Мои объявления</Link>
  }
  if (remaining <= 0 || remaining < (listing.minimumTonnes ?? 0)) return <p>Объём для заявки недоступен.</p>
  if (!participant) {
    return <Link className="button button--primary" to={`/account?listing=${encodeURIComponent(listing.id)}`}
      state={{ listingReturn: { search, delivery, origin: {
        companyId: state?.companyId, companySearch: state?.companySearch, favoriteSearch: state?.favoriteSearch,
      } } }}>
      Выбрать компанию для заявки
    </Link>
  }

  if (previousPrice === undefined) return <button className="button button--primary" type="button" onClick={() => {
    setVolume(quote ? String(quote.volumeTonnes) : '')
    setPreviousPrice(currentPrice)
  }}>Отправить заявку</button>

  const priceChanged = previousPrice !== currentPrice
  const failed = outcome && 'error' in outcome ? outcome.error : undefined
  const total = (pricePerTonne: number) => formatNumber(termsTotalRub({ volumeTonnes, pricePerTonne }))

  return (
    <form className="workflow-stack" onSubmit={send}>
      <label className="workflow-field">Объём заявки, т
        <input type="number" required step="0.001" min={listing.minimumTonnes ?? 0.001} max={remaining} disabled={pending}
          value={volume} onChange={(event) => setVolume(event.target.value)} />
      </label>
      {listing.minimumTonnes && <small>Минимум {formatNumber(listing.minimumTonnes)} т</small>}
      {priceChanged ? <div className="workflow-stack" role="status">
        <strong>Цена объявления изменилась</strong>
        <p>Прежняя цена {formatNumber(previousPrice)} ₽/т{volumeTonnes > 0 && ` · сумма ${total(previousPrice)} ₽`}</p>
        <p>Текущая цена {formatNumber(currentPrice)} ₽/т{volumeTonnes > 0 && ` · сумма ${total(currentPrice)} ₽`}</p>
      </div> : volumeTonnes > 0 && <p>Стоимость зерна {total(currentPrice)} ₽</p>}
      {matchesQuote && <label className="workflow-check"><input type="checkbox" checked={includeDelivery}
        onChange={(event) => setIncludeDelivery(event.target.checked)} /> Приложить расчёт доставки</label>}
      {quote && !matchesQuote && <small>Для расчёта доставки и заявки укажите одинаковый объём.</small>}
      {failed && !(priceChanged && failed === applicationErrors['price-changed']) && <p className="workflow-error" role="alert">{failed}</p>}
      <button className="button button--primary" disabled={pending} type="submit">{priceChanged ? 'Подать заявку по новой цене' : 'Подать заявку'}</button>
      <button className="reset-button" type="button" disabled={pending} onClick={closeForm}>Закрыть форму</button>
    </form>
  )
}
