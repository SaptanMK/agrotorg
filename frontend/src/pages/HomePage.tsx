import { usePlatform } from '../features/platform/Platform'
import { useState } from 'react'
import { Link } from 'react-router'
import { HeroCarousel, HomeExtras } from '../components/HomeExtras'
import { ListingCard } from '../components/ListingCard'
import { MarketAnalyticsPreview } from '../components/MarketAnalyticsPreview'
import { MarketSwitch } from '../components/MarketSwitch'
import { crops, newestFirst, regions, type ListingType } from '../data/catalog'

export function HomePage() {
  const { listings } = usePlatform()
  const [type, setType] = useState<ListingType | ''>('sell')
  const [crop, setCrop] = useState('')
  const [region, setRegion] = useState('')
  const query = new URLSearchParams()
  if (type) query.set('type', type)
  if (crop) query.set('crop', crop)
  if (region) query.set('region', region)
  const catalogSearch = query.toString()
  const mapSearch = new URLSearchParams(query)
  mapSearch.set('view', 'map')
  const preview = listings.filter((listing) => (
    (!type || listing.type === type)
    && (!crop || listing.crop === crop)
    && (!region || listing.region === region)
  )).sort(newestFirst).slice(0, 3)

  return (
    <>
      <HeroCarousel />
      <section className="home-width home-listings home-listings--with-analytics" aria-labelledby="home-listings-title">
        <h2 id="home-listings-title">Последние объявления</h2>
        <div className="home-listings-toolbar">
          <MarketSwitch value={type} onChange={setType} />
          <div className="home-map-controls">
            <Link className="map-text-link" to={{ pathname: '/catalog', search: mapSearch.toString() }}>Показать на карте</Link>
            <select aria-label="Регион" className="region-select" value={region} onChange={(event) => setRegion(event.target.value)}>
              <option value="">Любой регион</option>
              {regions.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
        </div>
        <div className="crop-links" role="group" aria-label="Культуры">
          <button type="button" aria-pressed={!crop} onClick={() => setCrop('')}>Все культуры</button>
          {crops.map((name) => (
            <button type="button" key={name} aria-pressed={crop === name} onClick={() => setCrop(name)}>{name}</button>
          ))}
        </div>
        {preview.length > 0 ? (
          <ul className="listing-list">
            {preview.map((listing) => <ListingCard key={listing.id} listing={listing} search={catalogSearch} />)}
          </ul>
        ) : (
          <div className="empty-state">
            <h3>Объявлений по этим условиям нет</h3>
            <button type="button" className="button button--secondary" onClick={() => { setRegion(''); setCrop('') }}>Все культуры и регионы</button>
          </div>
        )}
        {preview.length > 0 && <div className="home-show-all">
          <Link className="button button--secondary" to={{ pathname: '/catalog', search: catalogSearch }}>Показать все объявления</Link>
        </div>}
      </section>
      <MarketAnalyticsPreview />
      <HomeExtras />
    </>
  )
}
