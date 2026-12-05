import { Link } from 'react-router'
import mailIcon from '../assets/figma/mail.svg'
import warehouseIcon from '../assets/figma/warehouse.svg'
import userIcon from '../assets/figma/user.svg'
import { listingValues, type Company } from '../data/companies'
import { FavoriteButton } from './Favorites'
import { ParticipantIdentity } from './ListingCard'

export function CompanyContacts({ company }: { company: Company }) {
  return (
    <ul className="company-contacts">
      <li className="participant-email"><img src={mailIcon} alt="" />{company.participant.email}</li>
      {company.participant.phone && <li>{company.participant.phone}</li>}
      {company.listings.length > 0 && <li><img src={warehouseIcon} alt="" />{listingValues(company.listings, 'region')}</li>}
      <li><img src={userIcon} alt="" />{company.participant.contactName}</li>
    </ul>
  )
}

export function CompanyCard({ company, origin }: { company: Company; origin?: { favoriteSearch: string } }) {
  const { participant } = company
  return (
    <li>
      <article className="company-card">
        <h3>
          <Link to={`/companies/${participant.id}`} state={origin}><ParticipantIdentity name={participant.name} /></Link>
        </h3>
        <div>
          <h4>Описание</h4>
          <p>{company.listings.length ? `Объявления по культурам: ${listingValues(company.listings, 'crop')}.` : 'Нет доступных объявлений.'}</p>
        </div>
        <div>
          <h4>Контакты</h4>
          <CompanyContacts company={company} />
        </div>
        <FavoriteButton kind="companies" id={participant.id} name={participant.name} />
      </article>
    </li>
  )
}
