import { usePlatform } from '../features/platform/Platform'
import { lazy, Suspense, useId, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { CategoryPicker } from '../components/CategoryPicker'
import { ListingCard } from '../components/ListingCard'
import { MarketSwitch } from '../components/MarketSwitch'
import { PaginatedResults, type PageRange } from '../components/PaginatedResults'
import type { MapSelection, MapViewport } from '../components/CatalogMap'
import { availableTonnes, crops, filterListings, grades, gradesForCrop, newestFirst, regions, type Listing } from '../data/catalog'

const CatalogMap = lazy(() => import('../components/CatalogMap'))

const filterKeys = ['type', 'crop', 'region', 'grade', 'minVolume', 'maxVolume', 'minPrice', 'maxPrice', 'q'] as const
const viewportKeys = ['lat', 'lng', 'zoom'] as const
const paginationKeys = ['page', 'pageCount'] as const
type CatalogParam = typeof filterKeys[number] | 'view' | 'sort'

const resultPlural = new Intl.PluralRules('ru-RU')
const resultLabels: Partial<Record<Intl.LDMLPluralRule, string>> = {
  one: 'объявление',
  few: 'объявления',
  many: 'объявлений',
}

const orderings: Record<string, (first: Listing, second: Listing) => number> = {
  newest: newestFirst,
  cheapest: (first, second) => first.pricePerTonne - second.pricePerTonne,
  expensive: (first, second) => second.pricePerTonne - first.pricePerTonne,
  largest: (first, second) => availableTonnes(second) - availableTonnes(first),
}

function numericParam(params: URLSearchParams, key: CatalogParam) {
  const value = params.get(key) ?? ''
  return /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value) && Number.isFinite(Number(value)) ? value : ''
}

function positiveInteger(value: string | null) {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : 1
}

function boundedNumber(value: string | null, min = -Infinity, max = Infinity) {
  const number = Number(value?.trim() || NaN)
  return Number.isFinite(number) && number >= min && number <= max ? number : undefined
}

function readViewport(params: URLSearchParams): MapViewport | undefined {
  const latitude = boundedNumber(params.get('lat'), -90, 90)
  const longitude = boundedNumber(params.get('lng'))
  const zoom = boundedNumber(params.get('zoom'), 2.5, 8)
  if (latitude !== undefined && longitude !== undefined && zoom !== undefined) {
    return { latitude, longitude, zoom }
  }
}

function viewportParams({ latitude, longitude, zoom }: MapViewport) {
  return { lat: String(latitude), lng: String(longitude), zoom: String(zoom) }
}

function reversedRange(min: string, max: string) {
  return min !== '' && max !== '' && Number(min) > Number(max)
}

function NumberRange({
  title, unit, min, max, onMinChange, onMaxChange,
}: {
  title: string
  unit: string
  min: string
  max: string
  onMinChange: (value: string) => void
  onMaxChange: (value: string) => void
}) {
  const errorId = useId()
  const invalid = reversedRange(min, max)
  const fields = [
    { label: 'Минимум', value: min, onChange: onMinChange },
    { label: 'Максимум', value: max, onChange: onMaxChange },
  ]

  return (
    <fieldset className="filter-set">
      <legend>{title}</legend>
      <div className="range-fields">
        {fields.map(({ label, value, onChange }) => (
          <label key={label} className="range-field">
            <span>{label}</span>
            <div>
              <input
                aria-label={`${title}, ${label.toLowerCase()}`}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? errorId : undefined}
                type="number"
                min="0"
                step="any"
                placeholder="—"
                value={value}
                onChange={(event) => {
                  if (event.target.validity.valid) onChange(event.target.value)
                }}
              />
              <span aria-hidden="true">{unit}</span>
            </div>
          </label>
        ))}
      </div>
      {invalid && <p id={errorId} className="range-error">Минимум больше максимума. Исправьте одно из значений.</p>}
    </fieldset>
  )
}

export function CatalogPage() {
  const { listings, views } = usePlatform()
  const { pathname, search } = useLocation()
  const [params, setParams] = useSearchParams()
  const [mapFiltersOpen, setMapFiltersOpen] = useState<boolean>()
  const mapView = params.get('view') === 'map'
  const requestedType = params.get('type')
  const type = requestedType === 'sell' || requestedType === 'buy' ? requestedType : ''
  const requestedCrop = params.get('crop') ?? ''
  const crop = crops.includes(requestedCrop) ? requestedCrop : ''
  const requestedRegion = params.get('region') ?? ''
  const region = regions.includes(requestedRegion) ? requestedRegion : ''
  const requestedGrade = params.get('grade') ?? ''
  const cropGrades = crop ? gradesForCrop(crop) : grades
  const grade = cropGrades.includes(requestedGrade) ? requestedGrade : ''
  const requestedSort = params.get('sort') ?? ''
  const sort = requestedSort === 'popular' || Object.hasOwn(orderings, requestedSort) ? requestedSort : 'newest'
  const minVolume = numericParam(params, 'minVolume')
  const maxVolume = numericParam(params, 'maxVolume')
  const minPrice = numericParam(params, 'minPrice')
  const maxPrice = numericParam(params, 'maxPrice')
  const rangeError = reversedRange(minVolume, maxVolume) || reversedRange(minPrice, maxPrice)
  const query = params.get('q')?.trim() ?? ''
  const hasFilters = Boolean(type || crop || region || grade || minVolume || maxVolume || minPrice || maxPrice || query)

  const viewTotals = useMemo(() => Object.fromEntries(Object.entries(views).map(([id, days]) =>
    [id, Object.values(days).reduce((sum, count) => sum + count, 0)])), [views])
  const results = useMemo(() => filterListings(listings, {
    type, crop, region, grade, query,
    minVolume: minVolume === '' ? undefined : Number(minVolume),
    maxVolume: maxVolume === '' ? undefined : Number(maxVolume),
    minPrice: minPrice === '' ? undefined : Number(minPrice),
    maxPrice: maxPrice === '' ? undefined : Number(maxPrice),
  }).sort(sort === 'popular' ? (a, b) => (viewTotals[b.id] ?? 0) - (viewTotals[a.id] ?? 0) || newestFirst(a, b) : orderings[sort]), [viewTotals, listings, type, crop, region, grade, minVolume, maxVolume, minPrice, maxPrice, query, sort])

  function updateSearch(values: Record<string, string | null>, keysToDelete: readonly string[] = []) {
    if (window.location.pathname !== pathname) return
    // Leaflet can report movement and selection in the same browser event.
    const nextParams = new URLSearchParams(window.location.search)
    const previous = nextParams.toString()
    for (const key of keysToDelete) nextParams.delete(key)
    for (const [key, value] of Object.entries(values)) {
      if (value) nextParams.set(key, value)
      else nextParams.delete(key)
    }
    if (nextParams.toString() !== previous) setParams(nextParams, { replace: true })
  }

  function updateParam(key: CatalogParam, value: string) {
    if ((params.get(key) ?? '') === value) return
    const keysToDelete = key === 'view' ? [] : key === 'sort' ? paginationKeys : [...paginationKeys, ...viewportKeys]
    const clearGrade = key === 'crop' && value && !gradesForCrop(value).includes(requestedGrade)
    updateSearch({ [key]: value, ...(clearGrade ? { grade: null } : {}) }, keysToDelete)
  }

  function resetFilters() {
    updateSearch({}, [...filterKeys, ...paginationKeys, ...viewportKeys])
  }

  function changePage({ first, count }: PageRange) {
    updateSearch({ page: first > 1 ? String(first) : null, pageCount: count > 1 ? String(count) : null })
  }

  function changeSelection({ pointId, listingId }: MapSelection, viewport?: MapViewport) {
    updateSearch({ ...(viewport && viewportParams(viewport)), point: pointId, listing: listingId })
  }

  const regionFilter = (
    <select aria-label="Регион" className="region-select" value={region} onChange={(event) => updateParam('region', event.target.value)}>
      <option value="">Любой регион</option>
      {regions.map((name) => <option key={name} value={name}>{name}</option>)}
    </select>
  )
  const rangeFilters = <>
    <NumberRange title="Доступный объем" unit="т" min={minVolume} max={maxVolume}
      onMinChange={(value) => updateParam('minVolume', value)}
      onMaxChange={(value) => updateParam('maxVolume', value)}
    />
    <NumberRange title="Цена за тонну" unit="₽" min={minPrice} max={maxPrice}
      onMinChange={(value) => updateParam('minPrice', value)}
      onMaxChange={(value) => updateParam('maxPrice', value)}
    />
  </>
  const gradeFilter = (
    <select id="catalog-grade" aria-label="Класс" disabled={!cropGrades.length} value={grade} onChange={(event) => updateParam('grade', event.target.value)}>
      <option value="">Все классы</option>
      {cropGrades.map((name) => <option key={name} value={name}>{name} класс</option>)}
    </select>
  )
  const switchView = (
    <button className="map-text-link" type="button" aria-controls="catalog-results" onClick={() => updateParam('view', mapView ? '' : 'map')}>
      {mapView ? 'Показать списком' : 'Показать на карте'}
    </button>
  )
  const status = <p className="result-count" role="status">{results.length} {resultLabels[resultPlural.select(results.length)]}</p>
  const reset = <button type="button" className="reset-button" disabled={!hasFilters} onClick={resetFilters}>Сбросить фильтры <span aria-hidden="true">×</span></button>
  const marketSwitch = <MarketSwitch value={type} onChange={(value) => updateParam('type', value)} allowAll />
  const expanded = mapFiltersOpen ?? Boolean(minVolume || maxVolume || minPrice || maxPrice || region)
  const breadcrumbs = (
    <nav className="breadcrumbs" aria-label="Хлебные крошки">
      <Link to="/">Главная</Link><span aria-hidden="true">–</span><span aria-current="page">{mapView ? 'Поиск по карте' : 'Каталог'}</span>
    </nav>
  )

  if (mapView) return (
    <div className="page wide map-page">
      {breadcrumbs}
      <div className="map-page-heading">
        <h1 className="catalog-title">Карта объявлений</h1>
        {switchView}
      </div>
      <section id="catalog-results" aria-label="Результаты поиска">
        <Suspense fallback={<div className="empty-state" role="status">Карта загружается…</div>}>
          <CatalogMap
            listings={results} search={search} status={status}
            rangeError={rangeError}
            viewport={readViewport(params)}
            selection={{ pointId: params.get('point'), listingId: params.get('listing') }}
            onViewportChange={(viewport) => updateSearch(viewportParams(viewport))}
            onSelectionChange={changeSelection}
            toolbar={
              <div className="map-filters">
                <div className="map-filter-bar" aria-label="Фильтры карты">
                  <button className="button button--secondary map-filter-toggle" type="button" aria-label="Фильтры карты"
                    aria-expanded={expanded} aria-controls="map-advanced-filters" onClick={() => setMapFiltersOpen(!expanded)}>
                    <span className="map-filter-icon" aria-hidden="true"><i /><i /><i /></span>
                  </button>
                  {marketSwitch}
                  <select aria-label="Культура" value={crop} onChange={(event) => updateParam('crop', event.target.value)}>
                    <option value="">Зерновые культуры</option>
                    {crops.map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                  {gradeFilter}
                </div>
                <div className="map-advanced-filters" id="map-advanced-filters" hidden={!expanded}>
                  {rangeFilters}
                  {regionFilter}
                  {reset}
                  {query && <span>Поиск: {params.get('q')}</span>}
                </div>
              </div>
            }
          />
        </Suspense>
      </section>
    </div>
  )

  return (
    <div className="page wide">
      {breadcrumbs}
      <h1 className="catalog-title">Каталог объявлений</h1>
      <div className="catalog-layout">
        <div className="catalog-type">
          {marketSwitch}
        </div>
        <div className="catalog-toolbar">
          <select aria-label="Сортировка" className="sort-select" value={sort} onChange={(event) => updateParam('sort', event.target.value)}>
            <option value="newest">Сначала новые</option>
            <option value="cheapest">Сначала дешевле</option>
            <option value="expensive">Сначала дороже</option>
            <option value="popular">По популярности (просмотры)</option>
            <option value="largest">Сначала больший объём</option>
          </select>
          <div className="home-map-controls">
            {switchView}
            {regionFilter}
          </div>
        </div>
        <aside className="filter-panel" aria-label="Фильтры каталога">
          <CategoryPicker value={crop} onChange={(value) => updateParam('crop', value)} />
          {rangeFilters}
          <div className="grade-filter">
            <label htmlFor="catalog-grade">Класс</label>
            {gradeFilter}
          </div>
        </aside>
        <section id="catalog-results" className="catalog-results" aria-label="Результаты поиска">
          <div className="results-summary">
            {status}
            {query && <span>Поиск: {params.get('q')}</span>}
            {reset}
          </div>
          {results.length === 0 ? (
            <div className="empty-state">
              <h2>{rangeError ? 'Проверьте диапазон фильтра' : 'Объявлений по этим фильтрам нет'}</h2>
              <p>{rangeError ? 'Минимальное значение должно быть меньше максимального или совпадать с ним.' : 'Измените условия поиска или сбросьте фильтры.'}</p>
              <button className="button button--secondary" type="button" onClick={resetFilters}>
                Сбросить фильтры
              </button>
            </div>
          ) : (
            <PaginatedResults listClass="listing-list"
              pagination={{
                range: { first: positiveInteger(params.get('page')), count: positiveInteger(params.get('pageCount')) },
                onChange: changePage,
              }}
              items={results.map((listing) => <ListingCard key={listing.id} listing={listing} search={search} />)} />
          )}
        </section>
      </div>
    </div>
  )
}
