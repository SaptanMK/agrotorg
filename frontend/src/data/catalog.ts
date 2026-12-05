import records from './listings.json'
import type { GrainQuality } from './grainQuality'

export type ListingType = 'sell' | 'buy'

export interface Listing {
  id: string
  type: ListingType
  crop: string
  grade: string | null
  grainQuality?: GrainQuality
  volumeTonnes: number
  availableTonnes?: number
  minimumTonnes?: number
  description?: string
  pricePerTonne: number
  publishedOn: string
  region: string
  location: {
    address: string
    latitude: number
    longitude: number
  }
  participant: {
    id: string
    name: string
    deliveryLocation?: Listing['location']
    phone?: string
    description?: string
    contactName: string
    email: string
  }
}

export const listings = records.map((record): Listing => {
  if (record.type !== 'sell' && record.type !== 'buy') {
    throw new Error(`Неизвестный тип объявления ${record.id}`)
  }

  return { ...record, type: record.type }
})

export const listingTypeLabel: Record<ListingType, string> = {
  sell: 'Продам',
  buy: 'Куплю',
}

export const crops = [...new Set(listings.map((listing) => listing.crop))]
  .sort((first, second) => first.localeCompare(second, 'ru'))

export const regions = [...new Set(listings.map((listing) => listing.region))]
  .sort((first, second) => first.localeCompare(second, 'ru'))

export const grades = [...new Set(listings.map((listing) => listing.grade))]
  .filter((grade) => grade !== null)
  .sort((first, second) => Number(first) - Number(second))

export function gradesForCrop(crop: string) {
  return [...new Set(listings.filter((listing) => listing.crop === crop)
    .map((listing) => listing.grade).filter((grade): grade is string => grade !== null))].sort((a, b) => Number(a) - Number(b))
}

export interface ListingFilters {
  type?: ListingType | ''
  crop?: string
  region?: string
  grade?: string
  minVolume?: number
  maxVolume?: number
  minPrice?: number
  maxPrice?: number
  query?: string
}

function searchText(value: string) {
  return value.trim().toLocaleLowerCase('ru-RU').replaceAll('ё', 'е')
}

export function filterListings(items: readonly Listing[], filters: ListingFilters): Listing[] {
  const query = searchText(filters.query ?? '')
  return items.filter((item) => (
    (!filters.type || item.type === filters.type)
    && (!filters.crop || item.crop === filters.crop)
    && (!filters.region || item.region === filters.region)
    && (!filters.grade || item.grade === filters.grade)
    && (filters.minVolume === undefined || availableTonnes(item) >= filters.minVolume)
    && (filters.maxVolume === undefined || availableTonnes(item) <= filters.maxVolume)
    && (filters.minPrice === undefined || item.pricePerTonne >= filters.minPrice)
    && (filters.maxPrice === undefined || item.pricePerTonne <= filters.maxPrice)
    && (!query || [item.crop, item.region, item.participant.name, item.description ?? ''].some((value) => searchText(value).includes(query)))
  ))
}

const numberFormat = new Intl.NumberFormat('ru-RU')
const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric',
})

export function newestFirst(first: Listing, second: Listing) {
  return second.publishedOn.localeCompare(first.publishedOn)
}

export function formatDate(value: string) {
  return dateFormat.format(new Date(value))
}

const moscowDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' })
const moscowDateTime = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Moscow',
})

export function moscowDate(value: string | Date) {
  return moscowDay.format(typeof value === 'string' ? new Date(value) : value)
}

export function formatMoscowDateTime(value: string) {
  return moscowDateTime.format(new Date(value))
}

export function formatNumber(value: number) {
  return numberFormat.format(value)
}

export function listingTitle(listing: Listing) {
  return listing.grade ? `${listing.crop} · ${listing.grade} класс` : listing.crop
}

export function availableTonnes(listing: Listing) {
  return listing.availableTonnes ?? listing.volumeTonnes
}
