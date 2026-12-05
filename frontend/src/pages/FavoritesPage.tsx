import { usePlatform } from '../features/platform/Platform'
import { Link, useSearchParams } from 'react-router'
import { CategoryPicker } from '../components/CategoryPicker'
import { CompanyCard } from '../components/CompanyCard'
import { ListingCard } from '../components/ListingCard'
import { MarketSwitch } from '../components/MarketSwitch'
import { PaginatedResults } from '../components/PaginatedResults'
import { useFavorites } from '../components/Favorites'
import { companyListings, groupCompanies } from '../data/companies'
import { crops, newestFirst } from '../data/catalog'

export function FavoritesPage() {
  const { publishedListings: listings, participants } = usePlatform()
  const companies = groupCompanies(listings, participants)
  const { items } = useFavorites()
  const [params, setParams] = useSearchParams()
  const section = params.get('section') === 'companies' ? 'companies' : 'listings'
  const side = params.get('type')
  const type = side === 'sell' || side === 'buy' ? side : ''
  const crop = crops.find((name) => name === params.get('crop')) ?? ''
  const sort = params.get('sort') ?? 'newest'
  const origin = { favoriteSearch: params.toString() }
  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }
  const savedListings = listings.filter((entry) => items.listings.includes(entry.id))
  const savedCompanies = companies.filter((entry) => items.companies.includes(entry.participant.id))
  const showingListings = section === 'listings'
  const visibleListings = savedListings.filter((item) => (!type || type === item.type) && (!crop || crop === item.crop))
    .sort((a, b) => sort === 'cheapest' ? a.pricePerTonne - b.pricePerTonne : newestFirst(a, b))
  const visibleCompanies = savedCompanies.filter((item) => (!type && !crop) || companyListings(item, type, crop, '').length > 0)
    .sort((a, b) => sort === 'name'
      ? a.participant.name.localeCompare(b.participant.name, 'ru') : b.newestOn.localeCompare(a.newestOn))
  const results = showingListings
    ? visibleListings.map((listing) => <ListingCard key={listing.id} listing={listing} origin={origin} />)
    : visibleCompanies.map((company) => <CompanyCard key={company.participant.id} company={company} origin={origin} />)
  const total = showingListings ? savedListings.length : savedCompanies.length

  function reset() {
    update({ type: '', crop: '' })
  }

  return (
    <div className="page wide">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/">Главная</Link><span aria-hidden="true">–</span><span aria-current="page">Избранное</span>
      </nav>
      <h1 className="catalog-title">Избранное</h1>
      <div className="favorite-tabs" role="group" aria-label="Раздел избранного">
        <button type="button" aria-pressed={showingListings} onClick={() => update({ section: '', sort: '' })}>
          Объявления <span>{savedListings.length}</span>
        </button>
        <button type="button" aria-pressed={!showingListings} onClick={() => update({ section: 'companies', sort: '' })}>
          Компании <span>{savedCompanies.length}</span>
        </button>
      </div>
      {total === 0 ? (
        <section className="empty-state">
          <h2>{showingListings ? 'В избранном пока нет объявлений' : 'В избранном пока нет компаний'}</h2>
          <p>Нажмите на сердечко в карточке {showingListings ? 'объявления' : 'компании'}, чтобы сохранить её здесь.</p>
          <Link className="button button--green" to={showingListings ? '/catalog' : '/companies'}>
            {showingListings ? 'Перейти к объявлениям' : 'Перейти к компаниям'}
          </Link>
        </section>
      ) : <div className="catalog-layout">
        <div className="catalog-type"><MarketSwitch value={type} onChange={(type) => update({ type })} allowAll /></div>
        <div className="catalog-toolbar">
          <select aria-label="Сортировка" className="sort-select" value={sort} onChange={(event) => update({ sort: event.target.value })}>
            <option value="newest">Сначала новые</option>
            {showingListings ? <option value="cheapest">Сначала дешевле</option> : <option value="name">По названию</option>}
          </select>
        </div>
        <aside className="filter-panel" aria-label="Фильтры избранного">
          <CategoryPicker value={crop} onChange={(crop) => update({ crop })} />
        </aside>
        <section className="catalog-results" aria-label="Избранные результаты">
          <div className="results-summary">
            <p role="status">Найдено {showingListings ? 'объявлений' : 'компаний'}: {results.length}</p>
            <button className="reset-button" type="button" disabled={!(type || crop)} onClick={reset}>
              Сбросить фильтры <span aria-hidden="true">×</span>
            </button>
          </div>
          {results.length ? (
            <PaginatedResults key={`${section}:${type}:${crop}:${sort}`}
              items={results} listClass={showingListings ? 'listing-list' : 'company-grid'} />
          ) : (
            <div className="empty-state">
              <h2>По этим условиям ничего не найдено</h2>
              <button className="button button--secondary" type="button" onClick={reset}>Сбросить фильтры</button>
            </div>
          )}
        </section>
      </div>}
    </div>
  )
}
