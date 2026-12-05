import type { FeatureCollection, Geometry } from 'geojson'
import {
  control, divIcon, geoJSON, layerGroup, map as createMap, marker,
  type LatLngTuple, type Map as LeafletMap, type PathOptions,
} from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Listing } from '../data/catalog'
import mapData from '../data/map-geography.json'
import './catalog-map.css'

const geographyStyles = {
  land: { color: '#9caea2', weight: 0.8, fillColor: '#f1f4e9', fillOpacity: 1 },
  border: { color: '#8fa89c', weight: 0.95, opacity: 0.82 },
  region: { color: '#99ab98', weight: 0.65, opacity: 0.6 },
  river: { color: '#94bdc1', weight: 0.85, opacity: 0.85 },
  lake: { color: '#a3c5c9', weight: 0.55, fillColor: '#d9ebed', fillOpacity: 1 },
} satisfies Record<string, PathOptions>

type GeographicFeature = { kind: keyof typeof geographyStyles }

export function listingCoordinates(listing: Listing): LatLngTuple {
  return [listing.location.latitude, listing.location.longitude]
}

function addGeography(map: LeafletMap) {
  geoJSON<GeographicFeature>(mapData.geography as FeatureCollection<Geometry, GeographicFeature>, {
    interactive: false,
    style: (feature) => feature ? geographyStyles[feature.properties.kind] : {},
  }).addTo(map)

  const pane = map.createPane('placeLabels')
  pane.style.zIndex = '450'
  pane.style.pointerEvents = 'none'
  const labels = layerGroup().addTo(map)
  const places = mapData.places.map(({ name, latitude, longitude, minZoom }) => {
    const label = document.createElement('span')
    label.textContent = name
    return {
      minZoom,
      layer: marker([latitude, longitude], {
        interactive: false,
        keyboard: false,
        pane: 'placeLabels',
        icon: divIcon({ className: 'map-place-label', iconSize: [0, 0], html: label }),
      }),
    }
  })

  function updateLabels() {
    labels.clearLayers()
    const zoom = map.getZoom()
    for (const place of places) {
      if (zoom >= place.minZoom) labels.addLayer(place.layer)
    }
  }

  map.on('zoomend', updateLabels)
  updateLabels()
}

export function createGeographicMap(container: HTMLElement, center: LatLngTuple, zoom: number) {
  const map = createMap(container, {
    minZoom: 2.5,
    maxZoom: 8,
    zoomSnap: 0.25,
    zoomDelta: 0.75,
    scrollWheelZoom: false,
    zoomControl: false,
  }).setView(center, zoom)

  addGeography(map)
  control.zoom({
    position: 'topright',
    zoomInTitle: 'Приблизить карту',
    zoomOutTitle: 'Отдалить карту',
  }).addTo(map)
  control.scale({ position: 'bottomleft', imperial: false }).addTo(map)
  map.attributionControl.setPrefix(false)
  map.attributionControl.addAttribution(
    '<a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>',
  )
  const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }))
  resize.observe(container)

  return {
    map,
    dispose() {
      resize.disconnect()
      map.remove()
    },
  }
}
