import { useEffect, useEffectEvent, useMemo, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  divIcon, latLngBounds, layerGroup, marker,
  type LatLngTuple, type LayerGroup, type LeafletKeyboardEvent, type Map as LeafletMap, type Marker,
} from 'leaflet'
import { availableTonnes, formatNumber, listingTitle, listingTypeLabel, type Listing } from '../data/catalog'
import { createGeographicMap, listingCoordinates } from './geographicMap'
import { ListingTypeBadge, ParticipantIdentity } from './ListingCard'
import { FavoriteButton } from './Favorites'
import warehouseIcon from '../assets/figma/warehouse.svg'
import wheatIcon from '../assets/figma/wheat.svg'

export type MapViewport = { latitude: number; longitude: number; zoom: number }
export type MapSelection = { pointId: string | null; listingId: string | null }

type ListingPoint = { id: string; coordinates: LatLngTuple; listings: Listing[] }

const plural = new Intl.PluralRules('ru-RU')

function pointTitle(count: number) {
  const form = plural.select(count)
  const label = form === 'one' ? 'объявление' : form === 'few' ? 'объявления' : 'объявлений'
  return `${count} ${label} в точке`
}

function groupPoints(listings: Listing[]) {
  const points = new Map<string, ListingPoint>()
  for (const listing of listings) {
    const coordinates = listingCoordinates(listing)
    const id = coordinates.join(',')
    const point = points.get(id)
    if (point) point.listings.push(listing)
    else points.set(id, { id, coordinates, listings: [listing] })
  }
  return points
}

function fitResults(map: LeafletMap, points: Map<string, ListingPoint>) {
  if (!points.size) return
  map.fitBounds(latLngBounds(Array.from(points.values(), (point) => point.coordinates)), {
    animate: false,
    padding: [34, 34],
    maxZoom: points.size === 1 ? 7.25 : 7.75,
  })
}

function readViewport(map: LeafletMap): MapViewport {
  const { lat, lng } = map.getCenter()
  return { latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)), zoom: map.getZoom() }
}

export default function CatalogMap({
  listings, search, viewport, selection, onViewportChange, onSelectionChange, toolbar, status, rangeError,
}: {
  listings: Listing[]
  search: string
  viewport?: MapViewport
  selection: MapSelection
  onViewportChange: (viewport: MapViewport) => void
  onSelectionChange: (selection: MapSelection, viewport?: MapViewport) => void
  toolbar: ReactNode
  status: ReactNode
  rangeError: boolean
}) {
  const mapElement = useRef<HTMLDivElement>(null)
  const mapRef = useRef<LeafletMap>(null)
  const markerLayer = useRef<LayerGroup>(null)
  const markers = useRef(new Map<string, Marker>())
  const restoringViewport = useRef(false)
  const resultList = useRef<HTMLUListElement>(null)
  const points = useMemo(() => groupPoints(listings), [listings])
  const selectedPoint = selection.pointId ? points.get(selection.pointId) : undefined
  const visibleListings = selectedPoint?.listings ?? listings
  const selected = visibleListings.find((item) => item.id === selection.listingId)
  const highlightedPointId = selectedPoint?.id ?? (selected && listingCoordinates(selected).join(','))
  const { latitude, longitude, zoom } = viewport ?? {}

  const handleMoveEnd = useEffectEvent((map: LeafletMap) => {
    if (!restoringViewport.current) onViewportChange(readViewport(map))
  })

  const handleMarkerClick = useEffectEvent((point: ListingPoint, map: LeafletMap) => {
    onSelectionChange({
      pointId: point.id,
      listingId: point.listings.length === 1 ? point.listings[0].id : null,
    }, readViewport(map))
  })

  useEffect(() => {
    if (!mapElement.current) return

    const { map, dispose } = createGeographicMap(mapElement.current, [53, 53], 4)
    mapRef.current = map
    markerLayer.current = layerGroup().addTo(map)
    const saveViewport = () => handleMoveEnd(map)
    map.on('moveend', saveViewport)

    return () => {
      map.off('moveend', saveViewport)
      dispose()
      mapRef.current = null
      markerLayer.current = null
      markers.current.clear()
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const layer = markerLayer.current
    if (!map || !layer) return

    layer.clearLayers()
    markers.current.clear()

    for (const point of points.values()) {
      const [listing] = point.listings
      const count = point.listings.length
      const grouped = count > 1
      const style = point.listings.every((item) => item.type === listing.type) ? listing.type : 'mixed'
      const title = grouped
        ? `${pointTitle(count)}, ${listing.region}`
        : `${listingTypeLabel[listing.type]}: ${listingTitle(listing)}, ${listing.region}, ${formatNumber(availableTonnes(listing))} т`
      const size = grouped ? 32 : 22
      const pin = marker(point.coordinates, {
        title,
        icon: divIcon({
          className: `listing-pin listing-pin--${style}${grouped ? ' listing-pin--group' : ''}`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          html: grouped ? String(count) : '',
        }),
      })
        .on('click', () => handleMarkerClick(point, map))
        .on('keydown', ({ originalEvent }: LeafletKeyboardEvent) => {
          if (originalEvent.key === 'Enter' || originalEvent.key === ' ') {
            originalEvent.preventDefault()
            handleMarkerClick(point, map)
          }
        })
        .addTo(layer)
      const element = pin.getElement()
      if (element) {
        element.setAttribute('aria-label', title)
        element.dataset.point = point.id
      }
      markers.current.set(point.id, pin)
    }
  }, [points])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    restoringViewport.current = true
    try {
      if (latitude === undefined || longitude === undefined || zoom === undefined) {
        fitResults(map, points)
      } else {
        const current = readViewport(map)
        if (current.latitude !== latitude || current.longitude !== longitude || current.zoom !== zoom) {
          map.setView([latitude, longitude], zoom, { animate: false })
        }
      }
    } finally {
      restoringViewport.current = false
    }
  }, [latitude, longitude, zoom, points])

  useEffect(() => {
    for (const [id, pin] of markers.current) {
      const isSelected = id === highlightedPointId
      const icon = pin.getElement()
      icon?.classList.toggle('listing-pin--selected', isSelected)
      icon?.setAttribute('aria-pressed', String(isSelected))
      pin.setZIndexOffset(isSelected ? 1000 : 0)
    }
  }, [points, highlightedPointId])

  useEffect(() => {
    const list = resultList.current
    if (!selected) {
      if (list) list.scrollTop = 0
      return
    }
    const row = list?.querySelector('[data-selected="true"]')
    if (!list || !row) return

    const listBounds = list.getBoundingClientRect()
    const rowBounds = row.getBoundingClientRect()
    if (rowBounds.top < listBounds.top) {
      list.scrollTop += rowBounds.top - listBounds.top
    } else if (rowBounds.bottom > listBounds.bottom) {
      list.scrollTop += rowBounds.bottom - listBounds.bottom
    }
  }, [visibleListings, selected])

  function selectListing(listing: Listing) {
    const map = mapRef.current
    map?.panInside(listingCoordinates(listing), { padding: [54, 54], animate: false })
    onSelectionChange(
      { pointId: selectedPoint?.id ?? null, listingId: listing.id },
      map ? readViewport(map) : undefined,
    )
  }

  return (
    <div className="catalog-map">
      <div className="map-stage">
        <div ref={mapElement} role="region" aria-label="Интерактивная карта объявлений" className="map-canvas" />
        {toolbar}
        {selected && (
          <div className="map-preview">
            <span className="listing-crop-icon"><img src={wheatIcon} alt="" /></span>
            <div>
              <Link to={{ pathname: `/listings/${selected.id}`, search }}>{listingTitle(selected)}</Link>
              <strong>{formatNumber(selected.pricePerTonne)} ₽/т</strong>
              <small>{formatNumber(availableTonnes(selected))} т · {selected.location.address}</small>
            </div>
          </div>
        )}
        <button
          className="map-fit-button"
          type="button"
          disabled={points.size === 0}
          onClick={() => {
            const map = mapRef.current
            if (!map) return
            fitResults(map, points)
            onSelectionChange({ pointId: null, listingId: null }, readViewport(map))
          }}
        >
          Показать все точки
        </button>
      </div>
      <section className="map-results" aria-labelledby="map-results-title">
        <div className="map-results-heading">
          <h2 id="map-results-title">{selectedPoint ? pointTitle(visibleListings.length) : 'Все объявления'}</h2>
          {selectedPoint && (
            <button type="button" className="map-text-link"
              onClick={() => onSelectionChange({ pointId: null, listingId: null })}>Все объявления</button>
          )}
          {status}
        </div>
        <ul ref={resultList} className="map-results-list">
          {visibleListings.map((listing) => {
            const isSelected = listing.id === selected?.id
            const title = listingTitle(listing)
            return (
              <li key={listing.id} data-selected={isSelected}>
                <button className="map-result-select" type="button" aria-pressed={isSelected} onClick={() => selectListing(listing)}>
                  <span className="listing-crop-icon"><img src={wheatIcon} alt="" /></span>
                  <span className="map-result-title">
                    <span>{title}</span>
                    <strong>{formatNumber(listing.pricePerTonne)} ₽/т</strong>
                  </span>
                  <span className="listing-specs">
                    {listing.grade && <span>Класс продукта: {listing.grade}</span>}
                    <span>Объём: {formatNumber(availableTonnes(listing))} т</span>
                  </span>
                </button>
                <div className="map-result-company">
                  <Link to={`/companies/${listing.participant.id}`}><ParticipantIdentity name={listing.participant.name} /></Link>
                  <ListingTypeBadge type={listing.type} />
                  <p className="listing-region"><img src={warehouseIcon} alt="" />{listing.region}</p>
                </div>
                <div className="map-result-actions">
                  <Link className="button button--green" to={{ pathname: `/listings/${listing.id}`, search }}>Открыть объявление</Link>
                  <FavoriteButton kind="listings" id={listing.id} name={title} />
                </div>
              </li>
            )
          })}
        </ul>
        {visibleListings.length === 0 && <p className="map-empty">{rangeError ? 'Проверьте минимум и максимум в фильтрах карты.' : 'Объявлений по этим фильтрам нет. Попробуйте изменить условия поиска.'}</p>}
        <div className="map-legend" aria-label="Обозначения на карте">
          <span><i className="map-legend-dot map-legend-dot--sell" aria-hidden="true" />Продам</span>
          <span><i className="map-legend-dot map-legend-dot--buy" aria-hidden="true" />Куплю</span>
          {Array.from(points.values()).some((point) => point.listings.some((item) => item.type !== point.listings[0].type)) &&
            <span><i className="map-legend-dot map-legend-dot--mixed" aria-hidden="true" />Продажа и покупка</span>}
        </div>
      </section>
    </div>
  )
}
