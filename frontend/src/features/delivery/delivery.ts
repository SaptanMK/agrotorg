import type { LineString } from 'geojson'
import { availableTonnes, listings, type Listing } from '../../data/catalog'
import snapshot from './road-routes.json'

export const deliverySource = snapshot.source
export const roadAttribution = `<a href="${deliverySource.attributionUrl}" target="_blank" rel="noreferrer">${deliverySource.attribution}</a>`

export const deliveryAssumptions = {
  truckCapacityTonnes: 25,
  rateRubPerTruckKm: 105,
  averageSpeedLimitKmh: 55,
} as const

export interface DeliveryDestination {
  id: string
  address: string
  latitude: number
  longitude: number
}

export interface DeliveryQuote {
  routeId: string
  listingId: string
  origin: { address: string; latitude: number; longitude: number }
  destination: DeliveryDestination
  line: LineString
  volumeTonnes: number
  distanceKm: number
  durationMinutes: number
  truckTrips: number
  estimatedCostRub: number
  assumptions: typeof deliveryAssumptions
  source: typeof deliverySource | null
}

export type DeliveryResult =
  | { ok: true; quote: DeliveryQuote }
  | { ok: false; reason: 'listing-not-found' | 'listing-is-not-for-sale' | 'destination-unavailable' | 'invalid-volume' }

const destinations = new Map(snapshot.destinations.map((destination) => [destination.id, destination]))

function readyRoutes(listing: Listing) {
  return snapshot.routes.filter((route) => (
    route.origin.latitude === listing.location.latitude
    && route.origin.longitude === listing.location.longitude
  ))
}

export function deliveryOptionsForListing(listingId: string, catalog: readonly Listing[] = listings): DeliveryDestination[] {
  const listing = catalog.find((item) => item.id === listingId)
  if (!listing || listing.type !== 'sell') return []

  return readyRoutes(listing).flatMap((route) => {
    const destination = destinations.get(route.destinationId)
    return destination ? [{ ...destination }] : []
  })
}

export type RoutePoint = Pick<DeliveryDestination, 'latitude' | 'longitude'>

export function validPoint(point: RoutePoint) {
  return Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 85
    && Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180
}

export function pointDestination(point: RoutePoint): DeliveryDestination {
  const latitude = Number(point.latitude.toFixed(5))
  const longitude = Number(point.longitude.toFixed(5))
  return { latitude, longitude, id: `point:${latitude},${longitude}`, address: `Точка выгрузки (${latitude}, ${longitude})` }
}

export function getDestination(id: string) {
  const named = destinations.get(id)
  if (named) return named
  const match = /^point:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(id)
  if (!match) return undefined
  const point = { latitude: Number(match[1]), longitude: Number(match[2]) }
  return validPoint(point) ? pointDestination(point) : undefined
}

export function calculateRoute(origin: RoutePoint, end: RoutePoint) {
  if (!validPoint(origin) || !validPoint(end)) return null
  const rad = Math.PI / 180
  const difference = end.longitude - origin.longitude
  const endLongitude = difference > 180 ? end.longitude - 360 : difference < -180 ? end.longitude + 360 : end.longitude
  const deltaLng = endLongitude - origin.longitude
  const hav = Math.sin((end.latitude - origin.latitude) * rad / 2) ** 2
    + Math.cos(origin.latitude * rad) * Math.cos(end.latitude * rad) * Math.sin(deltaLng * rad / 2) ** 2
  if (hav === 0) return null
  const destination = snapshot.destinations.find((d) => d.latitude === end.latitude && d.longitude === end.longitude)
  const road = snapshot.routes.find((r) => r.origin.latitude === origin.latitude && r.origin.longitude === origin.longitude
    && r.destinationId === destination?.id)
  const distanceKm = road ? road.distanceMeters / 1000 : 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, hav))) * 1.3
  const durationMinutes = Math.ceil(Math.max((road?.roadDurationSeconds ?? 0) / 60, distanceKm * 60 / deliveryAssumptions.averageSpeedLimitKmh))
  const line: LineString = { type: 'LineString', coordinates: road?.coordinates
    ?? [[origin.longitude, origin.latitude], [endLongitude, end.latitude]] }
  return { line, distanceKm, durationMinutes, roadId: road?.id }
}

export function companyDestination(id: string, location?: Listing['location']): DeliveryDestination | undefined {
  return location && { ...location, id: JSON.stringify([id, location.address, location.latitude, location.longitude]) }
}

export function quoteDelivery(
  listingId: string, destinationId: string | DeliveryDestination, volumeTonnes: number, catalog: readonly Listing[] = listings,
): DeliveryResult {
  const listing = catalog.find((item) => item.id === listingId)
  if (!listing) return { ok: false, reason: 'listing-not-found' }
  if (listing.type !== 'sell') return { ok: false, reason: 'listing-is-not-for-sale' }
  if (!Number.isFinite(volumeTonnes) || volumeTonnes <= 0 || volumeTonnes > availableTonnes(listing)) {
    return { ok: false, reason: 'invalid-volume' }
  }

  const destination = typeof destinationId === 'string' ? getDestination(destinationId) : destinationId
  const route = destination && calculateRoute(listing.location, destination)
  if (!route || !destination) return { ok: false, reason: 'destination-unavailable' }
  const truckTrips = Math.ceil(volumeTonnes / deliveryAssumptions.truckCapacityTonnes)
  const { distanceKm, durationMinutes } = route

  return {
    ok: true,
    quote: {
      routeId: route.roadId ?? `estimate:${listing.id}:${destination.id}`,
      listingId,
      origin: { ...listing.location },
      destination: { ...destination },
      line: route.line,
      volumeTonnes,
      distanceKm: Math.max(0.1, Math.round(distanceKm * 10) / 10),
      durationMinutes,
      truckTrips,
      estimatedCostRub: Math.round(distanceKm * truckTrips * deliveryAssumptions.rateRubPerTruckKm),
      assumptions: deliveryAssumptions,
      source: route.roadId ? deliverySource : null,
    },
  }
}
