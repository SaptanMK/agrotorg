import { withStorageWrite } from '../../data/browserStorage'
import { listings, type Listing } from '../../data/catalog'
import { quoteDelivery, type DeliveryDestination } from '../delivery/delivery'
import {
  applicationsForParticipant, initiatorId, isApplication, remainingTonnes, submitApplication, transitionApplication,
  type Application, type ApplicationAction, type ApplicationResult, type SubmitApplication,
} from './workflow'

const storageKey = 'agrotorg:applications'

type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>

function parseApplications(raw: string | null): Application[] | undefined {
  if (raw === null) return []
  try {
    const decoded: unknown = JSON.parse(raw)
    if (!decoded || typeof decoded !== 'object' || !('version' in decoded) || decoded.version !== 1
      || !('items' in decoded) || !Array.isArray(decoded.items)) return undefined
    const unique = new Map<string, Application>()
    for (const value of decoded.items) {
      if (isApplication(value) && !unique.has(value.id)) unique.set(value.id, value)
    }
    return [...unique.values()]
  } catch {
    return undefined
  }
}

export function createApplicationRepository(
  storage?: StorageAccess, source: readonly Listing[] | (() => readonly Listing[]) = listings,
  companyAddress?: (id: string) => DeliveryDestination | undefined,
) {
  let items: Application[] = []
  let readable = true
  const catalog = () => typeof source === 'function' ? source() : source

  function read(): Application[] {
    if (!storage) return items
    try {
      const current = parseApplications(storage.getItem(storageKey))
      readable = current !== undefined
      if (current) items = current
    } catch {
      readable = false
    }
    return items
  }

  function save(updated: Application[]) {
    try {
      storage?.setItem(storageKey, JSON.stringify({ version: 1, items: updated }))
      items = updated
      return true
    } catch {
      return false
    }
  }

  return {
    all(): Application[] {
      return structuredClone(read())
    },
    forParticipant(id: string) {
      return applicationsForParticipant(structuredClone(read()), id)
    },
    submit(command: SubmitApplication): ApplicationResult {
      const current = read()
      if (!readable) return { ok: false, reason: 'storage-unavailable' }
      if (current.some((application) => application.id === command.id)) return { ok: false, reason: 'duplicate-id' }
      const raw = catalog().find((listing) => listing.id === command.listingId)
      const listing = raw && { ...raw, availableTonnes: remainingTonnes(raw, current) }
      const result = submitApplication(listing, command)
      if (!result.ok) return result
      if (command.deliveryDestinationId && listing) {
        const endpoint = companyAddress?.(initiatorId(result.application))
        if (companyAddress && endpoint?.id !== command.deliveryDestinationId) return { ok: false, reason: 'delivery-unavailable' }
        const delivery = quoteDelivery(listing.id, endpoint ?? command.deliveryDestinationId, command.volumeTonnes, [listing])
        if (!delivery.ok) return { ok: false, reason: 'delivery-unavailable' }
        const { origin, destination, volumeTonnes, distanceKm, durationMinutes, truckTrips, estimatedCostRub } = delivery.quote
        result.application.delivery = {
          origin: origin.address, destination: destination.address, volumeTonnes, distanceKm, durationMinutes,
          truckTrips, estimatedCostRub, approximate: !delivery.quote.source, calculatedAt: command.at,
        }
      }
      if (!save([...current, structuredClone(result.application)])) return { ok: false, reason: 'storage-unavailable' }
      return result
    },
    update(id: string, action: ApplicationAction): ApplicationResult {
      const current = read()
      if (!readable) return { ok: false, reason: 'storage-unavailable' }
      const application = current.find((item) => item.id === id)
      if (!application) return { ok: false, reason: 'application-not-found' }
      const result = transitionApplication(application, action)
      if (result.ok && action.type === 'accept') {
        const listing = catalog().find((item) => item.id === application.listing.id)
        if (!listing) return { ok: false, reason: 'listing-not-found' }
        if (remainingTonnes(listing, current) < application.requested.volumeTonnes) {
          return { ok: false, reason: 'insufficient-volume' }
        }
      }
      if (result.ok && !save(current.map((item) => item.id === id ? structuredClone(result.application) : item))) {
        return { ok: false, reason: 'storage-unavailable' }
      }
      return result
    },
  }
}

export function withPlatformWrite<T>(operation: () => T): Promise<T> {
  return withStorageWrite(storageKey, operation)
}

export function createBrowserApplicationRepository(source?: () => readonly Listing[], companyAddress?: (id: string) => DeliveryDestination | undefined) {
  const storage: StorageAccess = {
    getItem: (key) => globalThis.localStorage.getItem(key),
    setItem: (key, value) => globalThis.localStorage.setItem(key, value),
  }
  const repository = createApplicationRepository(storage, source, companyAddress)

  return {
    all: repository.all,
    forParticipant: repository.forParticipant,
    submit: (command: SubmitApplication) => withPlatformWrite(() => repository.submit(command)),
    update: (id: string, action: ApplicationAction) => withPlatformWrite(() => repository.update(id, action)),
  }
}
