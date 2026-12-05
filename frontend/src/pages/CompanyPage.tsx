import { usePlatform } from '../features/platform/Platform'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { CompanyContacts } from '../components/CompanyCard'
import { CompanyFactsDialog, ReviewDialog, Stars } from '../components/CompanyDialogs'
import { CompanyReviews, useCompanyReviews } from '../components/CompanyReviews'
import { CopyEmailButton } from '../components/CopyEmailButton'
import { FavoriteButton } from '../components/Favorites'
import { ParticipantIdentity } from '../components/ListingCard'
import { MarketSwitch } from '../components/MarketSwitch'
import { availableTonnes, formatNumber, listingTitle, type ListingType } from '../data/catalog'
import { groupCompanies, companyListings, listingValues, type Company } from '../data/companies'
import { NotFoundPage } from './ListingPage'

const sections = [
  { id: 'company-description', label: 'Описание' },
  { id: 'company-details', label: 'Реквизиты' },
  { id: 'company-listings', label: 'Объявления' },
  { id: 'company-reviews', label: 'Отзывы' },
]

function CompanyProfile({ company }: { company: Company }) {
  const { participant } = company
  const { participant: viewer } = usePlatform()
  const { reviews, rating, addReview } = useCompanyReviews(participant.id)
  const { hash, search, state } = useLocation()
  const navigate = useNavigate()
  const side = new URLSearchParams(search).get('type')
  const type = side === 'buy' || side === 'sell' ? side : company.listings[0]?.type ?? 'sell'
  function setType(value: ListingType | '') {
    navigate({ search: value ? '?type=' + value : '', hash }, { replace: true, state })
  }
  const [dialog, setDialog] = useState<'review' | 'facts' | null>(null)
  const section = hash.slice(1) || sections[0].id
  const visibleListings = companyListings(company, type, '', '')

  return (
    <article className="page wide company-page">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/">Главная</Link><span aria-hidden="true">–</span>
        {typeof state?.favoriteSearch === 'string'
          ? <Link to={{ pathname: '/favorites', search: state.favoriteSearch }}>Избранное</Link> : <Link to="/companies">Компании</Link>}
        <span aria-hidden="true">–</span><span aria-current="page">{participant.name}</span>
      </nav>
      <div className="detail-layout company-profile-layout">
        <div className="detail-content">
          <header className="company-profile-head">
            <h1><ParticipantIdentity name={participant.name} /></h1>
            {reviews.length > 0 && <div className="company-rating-inline">
              <span>{rating.toFixed(1).replace('.', ',')}</span><Stars rating={rating} /><a href="#company-reviews">Отзывы</a>
            </div>}
          </header>
          <nav className="company-tabs" aria-label="Разделы компании">
            {sections.map(({ id, label }) => (
              <Link to={{ search, hash: id }} state={state} aria-current={section === id ? 'location' : undefined} key={id}>{label}</Link>
            ))}
          </nav>
          <section id="company-description" className="detail-panel company-description">
            <h2>О компании</h2>
            <p>{participant.description || (company.listings.length
              ? `${participant.name} размещает объявления по культурам: ${listingValues(company.listings, 'crop')}.`
              : 'У компании пока нет опубликованных объявлений.')}</p>
          </section>
          <section id="company-details" className="detail-section">
            <h2>Реквизиты</h2>
            <dl className="detail-panel company-requisites">
              <div><dt>Название</dt><dd>{participant.name}</dd></div>
              <div><dt>Регионы объявлений</dt><dd>{listingValues(company.listings, 'region') || '—'}</dd></div>
            </dl>
          </section>
          <section id="company-listings" className="detail-section">
            <h2>Объявления компании</h2>
            <MarketSwitch value={type} onChange={setType} />
            {visibleListings.length > 0 ? (
              <table className="similar-listings company-listings">
                <thead><tr><th>Объявление</th><th>Цена</th><th>Количество</th><th>Регион</th></tr></thead>
                <tbody>{visibleListings.map((listing) => (
                  <tr key={listing.id}>
                    <td><Link to={`/listings/${listing.id}`} state={{ companyId: participant.id, companySearch: search, favoriteSearch: state?.favoriteSearch }}>{listingTitle(listing)}</Link></td>
                    <td>{formatNumber(listing.pricePerTonne)} ₽/т</td>
                    <td>{formatNumber(availableTonnes(listing))} т</td>
                    <td>{listing.region}</td>
                  </tr>
                ))}</tbody>
              </table>
            ) : <div className="empty-state company-listings">Объявлений этого типа пока нет</div>}
          </section>
          <CompanyReviews reviews={reviews} rating={rating} onReview={viewer?.id === participant.id ? undefined : () => {
            if (viewer) setDialog('review')
            else navigate('/account?review=' + encodeURIComponent(participant.id))
          }} />
        </div>
        <aside className="company-side">
          <section className="detail-panel contact-panel" aria-label="Контакты компании">
            <h2>Контакты</h2>
            <CompanyContacts company={company} />
            <div className="company-contact-actions">
              <CopyEmailButton email={participant.email} />
              <FavoriteButton kind="companies" id={participant.id} name={participant.name} />
            </div>
          </section>
          <section className="detail-panel company-facts-summary">
            <h2>Деловая информация</h2>
            <button type="button" className="button button--secondary" onClick={() => setDialog('facts')}>Посмотреть сведения</button>
          </section>
        </aside>
      </div>
      {viewer && viewer.id !== participant.id && dialog === 'review' && <ReviewDialog close={() => setDialog(null)} onSubmit={addReview} />}
      {dialog === 'facts' && <CompanyFactsDialog close={() => setDialog(null)} />}
    </article>
  )
}

export function CompanyPage() {
  const { publishedListings: listings, participants } = usePlatform()
  const companies = groupCompanies(listings, participants)
  const { id } = useParams()
  const company = companies.find((item) => item.participant.id === id)
  return company ? <CompanyProfile key={company.participant.id} company={company} /> : <NotFoundPage />
}
