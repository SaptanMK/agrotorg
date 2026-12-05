import { availableTonnes, formatNumber, type Listing } from '../data/catalog'
import { type DeliveryResult } from '../features/delivery/delivery'

export default function DeliveryCalculator({ listing, volume, changeVolume, result }: {
  listing: Listing
  volume: string
  changeVolume: (value: string) => void
  result: DeliveryResult | null
}) {
  const remaining = availableTonnes(listing)
  const quote = result?.ok ? result.quote : undefined
  const invalidVolume = result?.ok === false && result.reason === 'invalid-volume'

  return (
    <section className="detail-section" aria-labelledby="delivery-title">
      <h2 id="delivery-title">Расчёт доставки</h2>
      <div className="detail-panel">
        <div className="delivery-fields">
          <div className="delivery-field">
            <label htmlFor="delivery-volume">Объём, т</label>
            <input
              id="delivery-volume"
              type="number"
              step="any"
              max={remaining}
              value={volume}
              onChange={(event) => changeVolume(event.target.value)}
              aria-invalid={invalidVolume || undefined}
              aria-describedby={invalidVolume ? 'delivery-volume-error' : 'delivery-volume-limit'}
            />
            <small id="delivery-volume-limit">До {formatNumber(remaining)} т</small>
          </div>
        </div>
        <div role="status">
          {quote && !quote.source && <p>Приблизительный маршрут · расстояние и время рассчитаны с поправкой на дороги.</p>}
          {quote && (
            <dl className="delivery-results">
              <div>
                <dt>Расстояние в одну сторону</dt>
                <dd>{formatNumber(quote.distanceKm)} км</dd>
              </div>
              <div>
                <dt>Время в пути за рейс</dt>
                <dd>{formatNumber(quote.durationMinutes)} мин</dd>
              </div>
              <div>
                <dt>Количество рейсов</dt>
                <dd>{formatNumber(quote.truckTrips)}</dd>
              </div>
              <div>
                <dt>Ориентировочная стоимость</dt>
                <dd>{formatNumber(quote.estimatedCostRub)} ₽</dd>
              </div>
            </dl>
          )}
          {invalidVolume && (
            <p id="delivery-volume-error" className="delivery-error">
              Укажите объём больше 0 и не больше {formatNumber(remaining)} т.
            </p>
          )}
          {result?.ok === false && !invalidVolume && (
            <p className="delivery-error">Расчёт для этого адреса недоступен.</p>
          )}
        </div>
      </div>
    </section>
  )
}
