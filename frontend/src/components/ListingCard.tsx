import { Link } from 'react-router'
import { FavoriteButton } from './Favorites'
import companyLogo from '../assets/figma/company-mark.jpg'
import warehouseIcon from '../assets/figma/warehouse.svg'
import wheatIcon from '../assets/figma/wheat.svg'
import { availableTonnes, formatDate, formatNumber, listingTitle, listingTypeLabel, type Listing } from '../data/catalog'

export function ListingTypeBadge({ type }: { type: Listing['type'] }) {
  return <span className={`type-badge type-badge--${type}`}>{listingTypeLabel[type]}</span>
}

export function ParticipantIdentity({ name }: { name: string }) {
  return (
    <span className="participant-identity">
      <img src={companyLogo} alt="" width="42" height="42" loading="lazy" />
      <span>{name}</span>
    </span>
  )
}

export function ListingCard({ listing, search = '', origin }: { listing: Listing; search?: string; origin?: { favoriteSearch: string } }) {
  const title = listingTitle(listing)
  const href = { pathname: `/listings/${listing.id}`, search }

  return (
    <li>
      <article className="listing-card">
        <div className="listing-body">
          <div className="listing-head">
            <div className="listing-primary">
              <span className="listing-crop-icon"><img src={wheatIcon} alt="" /></span>
              <div>
                <h3><Link to={href} state={origin}>{title}</Link></h3>
                <strong>{formatNumber(listing.pricePerTonne)} ₽/т</strong>
              </div>
            </div>
            <time dateTime={listing.publishedOn}>{formatDate(listing.publishedOn)}</time>
            <ul className="listing-specs" aria-label="Параметры объявления">
              {listing.grade && <li>Класс продукта: {listing.grade}</li>}
              <li>Объём: {formatNumber(availableTonnes(listing))} т</li>
            </ul>
          </div>
          <div className="listing-participant">
            <Link to={`/companies/${listing.participant.id}`} state={origin}><ParticipantIdentity name={listing.participant.name} /></Link>
            <ListingTypeBadge type={listing.type} />
            <p className="listing-region"><img src={warehouseIcon} alt="" />{listing.region}</p>
          </div>
        </div>
        <div className="listing-actions">
          <details className="listing-extra">
            <summary><span className="expand-label">Показать детали</span><span className="collapse-label">Свернуть детали</span><span className="listing-chevron" aria-hidden="true">↓</span></summary>
            <p>{listing.location.address}</p>
          </details>
          <div className="listing-primary-actions">
            <Link
              className="button button--green"
              to={href}
              state={origin}
              aria-label={`Открыть объявление: ${listingTypeLabel[listing.type]}, ${title}, ${listing.region}, ${formatNumber(availableTonnes(listing))} т`}
            >
              Открыть объявление
            </Link>
            <FavoriteButton kind="listings" id={listing.id} name={title} />
          </div>
        </div>
      </article>
    </li>
  )
}
