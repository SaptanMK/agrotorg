import { useEffect, useRef } from 'react'
import { divIcon, geoJSON, latLngBounds, marker, type Map as LeafletMap } from 'leaflet'
import type { Listing } from '../data/catalog'
import { type calculateRoute, roadAttribution, type DeliveryDestination } from '../features/delivery/delivery'
import { createGeographicMap, listingCoordinates } from './geographicMap'

export default function ListingLocationMap({ listing, endpoint, route }: { listing: Listing; endpoint?: DeliveryDestination; route?: ReturnType<typeof calculateRoute> }) {
  const container = useRef<HTMLDivElement>(null)
  const currentMap = useRef<LeafletMap | null>(null)
  const { location } = listing
  const inbound = listing.type === 'buy' && !!route

  useEffect(() => {
    if (!container.current) return

    const coordinates = listingCoordinates(listing)
    if (inbound && !route?.roadId && route) coordinates[1] = route.line.coordinates[1][0]
    const { map, dispose } = createGeographicMap(container.current, coordinates, 7.25)
    currentMap.current = map
    marker(coordinates, {
      title: location.address,
      interactive: false,
      keyboard: false,
      icon: divIcon({
        className: 'delivery-pin', html: inbound ? 'Б' : 'А', iconSize: [22, 22], iconAnchor: [11, 11],
      }),
    }).addTo(map)

    return () => { currentMap.current = null; dispose() }
  }, [listing, location, inbound, route])

  useEffect(() => {
    const map = currentMap.current
    if (!map) return
    if (!endpoint || !route) {
      map.setView(listingCoordinates(listing), 7.25, { animate: false })
      return
    }
    const approximate = !route.roadId
    const longitude = approximate ? route.line.coordinates[inbound ? 0 : 1][0] : endpoint.longitude
    const point = marker([endpoint.latitude, longitude], {
      title: endpoint.address, interactive: false, keyboard: false,
      icon: divIcon({ className: 'delivery-pin listing-pin--destination', html: inbound ? 'А' : 'Б', iconSize: [20, 20], iconAnchor: [10, 10] }),
    }).addTo(map)
    const bounds = latLngBounds([point.getLatLng()])
    const path = geoJSON(route.line, { style: { color: '#0f582d', weight: 4, opacity: 0.86, dashArray: approximate ? '8 7' : undefined }, interactive: false }).addTo(map)
    bounds.extend(path.getBounds())
    const attribution = route.roadId && roadAttribution
    if (attribution) map.attributionControl.addAttribution(attribution)
    map.fitBounds(bounds, { padding: [32, 32], maxZoom: 7.5, animate: false })
    return () => {
      path.remove()
      point.remove()
      if (attribution) map.attributionControl.removeAttribution(attribution)
    }
  }, [listing, endpoint, route, inbound])

  return <div ref={container} className="map-canvas detail-map" role="region"
    aria-label={endpoint ? `Маршрут доставки до ${inbound ? location.address : endpoint.address}` : 'Карта места объявления'} />
}
