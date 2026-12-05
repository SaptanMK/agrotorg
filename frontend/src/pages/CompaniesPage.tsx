import { usePlatform } from '../features/platform/Platform'
import { useState } from 'react'
import { Link } from 'react-router'
import { MarketSwitch } from '../components/MarketSwitch'
import { CategoryPicker } from '../components/CategoryPicker'
import { CompanyCard } from '../components/CompanyCard'
import { PaginatedResults } from '../components/PaginatedResults'
import { companyListings, groupCompanies } from '../data/companies'
import { regions, type ListingType } from '../data/catalog'

export function CompaniesPage() {
  const { listings, participants } = usePlatform()
  const companies = groupCompanies(listings, participants)
  const [type, setType] = useState<ListingType | ''>('')
  const [crop, setCrop] = useState('')
  const [region, setRegion] = useState('')
  const [sort, setSort] = useState('newest')

  const results = companies.filter((company) => !(type || crop || region) || companyListings(company, type, crop, region).length > 0)
    .sort((a, b) => sort === 'name'
      ? a.participant.name.localeCompare(b.participant.name, 'ru')
      : b.newestOn.localeCompare(a.newestOn) || a.participant.name.localeCompare(b.participant.name, 'ru'))

  function reset() {
    setType('')
    setCrop('')
    setRegion('')
  }

  return (
    <div className="page wide">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/">Главная</Link><span aria-hidden="true">–</span><span aria-current="page">Компании</span>
      </nav>
      <h1 className="catalog-title">Компании</h1>
      <div className="catalog-layout directory-layout">
        <div className="catalog-type"><MarketSwitch value={type} onChange={setType} allowAll /></div>
        <div className="catalog-toolbar">
          <select aria-label="Сортировка компаний" className="sort-select" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">По дате последнего объявления</option>
            <option value="name">По названию</option>
          </select>
          <select aria-label="Регион" className="region-select" value={region} onChange={(event) => setRegion(event.target.value)}>
            <option value="">Любой регион</option>
            {regions.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
        <aside className="filter-panel" aria-label="Фильтры компаний">
          <CategoryPicker value={crop} onChange={setCrop} />
        </aside>
        <section className="catalog-results" aria-label="Результаты поиска компаний">
          <div className="results-summary">
            <p role="status">Найдено компаний: {results.length}</p>
            <button className="reset-button" type="button" disabled={!(crop || region || type)} onClick={reset}>
              Сбросить фильтры <span aria-hidden="true">×</span>
            </button>
          </div>
          {results.length ? (
            <PaginatedResults key={`${type}:${crop}:${region}:${sort}`} listClass="company-grid"
              items={results.map((company) => <CompanyCard key={company.participant.id} company={company} />)} />
          ) : <div className="empty-state">Компаний по этим условиям нет</div>}
        </section>
      </div>
    </div>
  )
}
