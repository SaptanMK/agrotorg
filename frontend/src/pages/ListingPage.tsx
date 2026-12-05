import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import mailIcon from '../assets/figma/mail.svg'
import rubleIcon from '../assets/figma/ruble.svg'
import quantityIcon from '../assets/figma/quantity.svg'
import gradeIcon from '../assets/figma/grade.svg'
import { ApplicationForm } from '../components/ApplicationForm'
import { usePlatform } from '../features/platform/Platform'
import { calculateRoute, companyDestination, quoteDelivery, type DeliveryQuote } from '../features/delivery/delivery'
import { CopyEmailButton } from '../components/CopyEmailButton'
import { FavoriteButton } from '../components/Favorites'
import { ListingTypeBadge, ParticipantIdentity } from '../components/ListingCard'
import { availableTonnes, formatDate, formatNumber, listingTitle, type Listing } from '../data/catalog'
import { grainQualityFields } from '../data/grainQuality'

const ListingLocationMap = lazy(() => import('../components/ListingLocationMap'))
const DeliveryCalculator = lazy(() => import('../components/DeliveryCalculator'))

export function NotFoundPage({ listing = false }: { listing?: boolean }) {
  return (
    <div className="page wide">
      <div className="empty-state">
        <h1>{listing ? 'Объявление не найдено' : 'Страница не найдена'}</h1>
        <Link to="/catalog" className="button button--primary">Перейти в каталог</Link>
      </div>
    </div>
  )
}

function ContactPanel({ listing, quote, delivery }: {
  listing: Listing; quote?: DeliveryQuote; delivery: { destination: string; volume: string }
}) {
  const participant = listing.participant
  const { recordContact } = usePlatform()
  const [showContacts, setShowContacts] = useState(false)

  return (
    <aside className="detail-panel contact-panel" aria-label={listing.type === 'sell' ? 'Продавец' : 'Покупатель'}>
      <div className="contact-heading">
        <h2>{listingTitle(listing)}</h2>
        <strong>{formatNumber(listing.pricePerTonne)} ₽/т</strong>
      </div>
      <ListingTypeBadge type={listing.type} />
      <Link to={`/companies/${participant.id}`}><ParticipantIdentity name={participant.name} /></Link>
      <p className="participant-contact">{participant.contactName}</p>
      {!showContacts && <button type="button" className="button button--green" onClick={() => {
        setShowContacts(true)
        recordContact(listing)
      }}>Показать контакты</button>}
      {showContacts && participant.phone && <p>{participant.phone}</p>}
      {showContacts && <p className="participant-email"><img src={mailIcon} alt="" />{participant.email}</p>}
      <div className="company-contact-actions">
        {showContacts && <CopyEmailButton email={participant.email} />}
        <FavoriteButton kind="listings" id={listing.id} name={listingTitle(listing)} />
      </div>
      <ApplicationForm key={listing.id} listing={listing} quote={quote} delivery={delivery} />
    </aside>
  )
}

export function ListingPage() {
  const { id } = useParams()
  const { publishedListings, listings } = usePlatform()
  const listing = publishedListings.find((item) => item.id === id)

  if (!listing) return <NotFoundPage listing />
  return <ListingDetails key={listing.id} listing={listing} listings={listings} />
}

function ListingDetails({ listing, listings }: { listing: Listing; listings: Listing[] }) {
  const { search, state } = useLocation()
  const { recordView, participant } = usePlatform()
  const endpoint = useMemo(() => participant && companyDestination(participant.id, participant.deliveryLocation), [participant])
  const selling = listing.type === 'sell'
  const route = useMemo(() => endpoint && (selling
    ? calculateRoute(listing.location, endpoint)
    : calculateRoute(endpoint, listing.location)), [listing.location, endpoint, selling])
  const seen = useRef(false)
  useEffect(() => {
    if (!seen.current) {
      seen.current = true
      recordView(listing)
    }
  }, [listing, recordView])
  const [volume, setVolume] = useState<string>(state?.delivery?.volume ?? '')
  const delivery = { destination: endpoint?.id ?? '', volume }
  const result = useMemo(() => endpoint && volume && listing.type === 'sell'
    ? quoteDelivery(listing.id, endpoint, Number(volume), [listing]) : null, [listing, endpoint, volume])
  const quote = result?.ok ? result.quote : undefined
  const title = listingTitle(listing)
  const qualityValues = grainQualityFields(listing.crop).flatMap(({ key, label, unit }) => {
    const value = listing.grainQuality?.[key]
    if (value === undefined) return []
    return [{ key, label, text: unit ? `${formatNumber(value)} ${unit}` : String(value) }]
  })
  const similar = listings.filter((item) => (
    item.id !== listing.id && item.type === listing.type && item.crop === listing.crop
  )).slice(0, 3)
  const catalog = { pathname: '/catalog', search }
  const onMap = listings.some((item) => item.id === listing.id)
  const { latitude, longitude } = listing.location
  const mapSearch = new URLSearchParams({ view: 'map' })
  if (onMap) {
    mapSearch.set('point', [latitude, longitude].join(','))
    mapSearch.set('listing', listing.id)
    mapSearch.set('lat', String(latitude))
    mapSearch.set('lng', String(longitude))
    mapSearch.set('zoom', '7')
  }

  return (
    <article className="page wide detail-page">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/">Главная</Link><span aria-hidden="true">–</span>
        {state?.companyId === listing.participant.id
          ? <Link to={{ pathname: `/companies/${listing.participant.id}`, search: state.companySearch, hash: 'company-listings' }} state={{ favoriteSearch: state.favoriteSearch }}>{listing.participant.name}</Link>
          : typeof state?.favoriteSearch === 'string'
            ? <Link to={{ pathname: '/favorites', search: state.favoriteSearch }}>Избранное</Link>
            : <Link to={catalog} aria-label="К каталогу">{new URLSearchParams(search).get('view') === 'map' ? 'Карта объявлений' : 'Каталог'}</Link>}
        <span aria-hidden="true">–</span>
        <span aria-current="page">{title}</span>
      </nav>
      <div className="detail-layout">
        <div className="detail-content">
          <header className="detail-heading">
            <h1>{title} · {listing.region}</h1>
            <p>Дата публикации: <time dateTime={listing.publishedOn}>{formatDate(listing.publishedOn)}</time></p>
            <ListingTypeBadge type={listing.type} />
          </header>
          <dl className="detail-values" aria-label="Характеристики объявления">
            <div>
              <dt><img src={rubleIcon} alt="" />Цена за тонну</dt>
              <dd>{formatNumber(listing.pricePerTonne)} ₽/т</dd>
            </div>
            <div>
              <dt><img src={quantityIcon} alt="" />{availableTonnes(listing) < listing.volumeTonnes ? 'Доступный объём' : 'Количество'}</dt>
              <dd>{formatNumber(availableTonnes(listing))} т</dd>
            </div>
            {listing.minimumTonnes !== undefined && <div>
              <dt>Минимальная партия</dt><dd>{formatNumber(listing.minimumTonnes)} т</dd>
            </div>}
            {listing.grade && (
              <div>
                <dt><img src={gradeIcon} alt="" />Класс</dt>
                <dd>{listing.grade} класс</dd>
              </div>
            )}
          </dl>
          {qualityValues.length > 0 && <section className="detail-section" aria-labelledby="grain-quality-title">
            <h2 id="grain-quality-title">Качество зерна</h2>
            <dl className="detail-values grain-quality-values">
              {qualityValues.map(({ key, label, text }) => <div key={key}>
                <dt>{label}</dt><dd>{text}</dd>
              </div>)}
            </dl>
          </section>}
          <section className="detail-section" aria-labelledby="location-title">
            <h2 id="location-title">{selling ? 'Адрес склада' : 'Адрес места приёмки'}</h2>
            <div className="detail-panel detail-location">
              <div>
                <p>{listing.location.address}</p>
                <Link className="map-text-link" to={{ pathname: '/catalog', search: mapSearch.toString() }}>{onMap ? 'Показать на общей карте' : 'К общей карте'}</Link>
              </div>
              {endpoint ? <div className="workflow-stack company-route-summary">
                <strong>{selling ? 'До адреса вашей компании' : 'От адреса вашей компании до места приемки'}</strong>
                <p>{participant?.name} · {endpoint.address}</p>
                <p>{route ? `${route.roadId ? 'По дороге' : 'Приблизительно'} · ${formatNumber(Math.max(0.1, Math.round(route.distanceKm * 10) / 10))} км · ${formatNumber(route.durationMinutes)} мин в пути`
                  : 'Адрес объявления и адрес вашей компании находятся в одной точке.'}</p>
              </div> : <Link className="map-text-link" to={`/account?tab=profile&listing=${listing.id}&purpose=delivery`}
                state={{ listingReturn: { search, delivery, origin: state } }}>Выбрать компанию для расчёта маршрута</Link>}
              <Suspense fallback={<div className="detail-map map-loading">Карта загружается…</div>}>
                <ListingLocationMap listing={listing} endpoint={endpoint} route={route} />
              </Suspense>
              {endpoint && route && <p className="route-legend">
                <span>А · {selling ? 'Адрес объявления' : 'Адрес вашей компании'}</span>
                <span>Б · {selling ? 'Адрес вашей компании' : 'Адрес места приемки'}</span>
              </p>}
            </div>
          </section>
          {selling && route && (
            <Suspense fallback={null}>
              <DeliveryCalculator listing={listing} volume={volume} changeVolume={setVolume} result={result} />
            </Suspense>
          )}
          {listing.description && <section className="detail-section">
            <h2>Описание</h2><p className="detail-panel listing-description">{listing.description}</p>
          </section>}
          {similar.length > 0 && (
            <section className="detail-section" aria-labelledby="similar-title">
              <h2 id="similar-title">Похожие объявления</h2>
              <table className="similar-listings">
                <thead><tr><th>Объявление</th><th>Цена</th><th>Количество</th><th>Регион</th></tr></thead>
                <tbody>
                  {similar.map((item) => (
                    <tr key={item.id}>
                      <td><Link to={{ pathname: `/listings/${item.id}`, search }}>{listingTitle(item)}</Link></td>
                      <td>{formatNumber(item.pricePerTonne)} ₽/т</td>
                      <td>{formatNumber(availableTonnes(item))} т</td>
                      <td>{item.region}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
        <ContactPanel listing={listing} quote={quote} delivery={delivery} />
      </div>
    </article>
  )
}
