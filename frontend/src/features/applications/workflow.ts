import { availableTonnes, type Listing, type ListingType } from '../../data/catalog'

export const applicationStatusLabels = {
  submitted: 'Отправлена',
  accepted: 'Принята',
  agreed: 'Условия согласованы',
  declined: 'Отклонена',
  withdrawn: 'Отозвана',
} as const

export type ApplicationStatus = keyof typeof applicationStatusLabels

export interface ApplicationTerms {
  volumeTonnes: number
  pricePerTonne: number
}

export interface ApplicationOffer extends ApplicationTerms {
  revision: number
  proposedAt: string
}

export interface ApplicationDelivery {
  approximate?: boolean
  origin: string
  destination: string
  volumeTonnes: number
  distanceKm: number
  durationMinutes: number
  truckTrips: number
  estimatedCostRub: number
  calculatedAt: string
}

interface ApplicationBase {
  id: string
  buyerId: string
  listing: Pick<Listing, 'id' | 'crop' | 'grade' | 'region' | 'volumeTonnes' | 'pricePerTonne' | 'minimumTonnes'>
    & { sellerId: string; type?: ListingType; address?: string; availableAtSubmission?: number }
  requested: ApplicationTerms
  submittedAt: string
  delivery?: ApplicationDelivery
  previousOffers?: ApplicationOffer[]
}

export type Application = ApplicationBase & (
  | { status: 'submitted' }
  | { status: 'accepted'; acceptedAt: string; offer: ApplicationOffer | null }
  | { status: 'agreed'; acceptedAt: string; offer: ApplicationOffer; agreedAt: string; confirmations?: Record<string, string> }
  | { status: 'declined' | 'withdrawn'; closedAt: string; reason: string; acceptedAt?: string; offer?: ApplicationOffer | null }
)

interface SubmitFields {
  id: string
  listingId: string
  volumeTonnes: number
  at: string
  expectedPricePerTonne?: number
  deliveryDestinationId?: string
}

export type SubmitApplication = SubmitFields & (
  | { initiatorId: string; buyerId?: never }
  | { buyerId: string; initiatorId?: never }
)

export type ApplicationAction = { actorId: string; at: string } & (
  | { type: 'accept' }
  | { type: 'proposeTerms'; terms: ApplicationTerms }
  | { type: 'confirmTerms'; expectedRevision: number }
  | { type: 'decline' | 'withdraw'; reason: string }
  | { type: 'confirmCompletion' }
)

export type ApplicationFailure =
  | 'listing-not-found'
  | 'listing-is-not-for-sale'
  | 'invalid-participant'
  | 'invalid-id'
  | 'duplicate-id'
  | 'price-changed'
  | 'storage-unavailable'
  | 'wrong-participant'
  | 'invalid-status'
  | 'invalid-time'
  | 'invalid-terms'
  | 'offer-missing'
  | 'offer-changed'
  | 'application-not-found'
  | 'insufficient-volume'
  | 'reason-required'
  | 'delivery-unavailable'

export type ApplicationResult =
  | { ok: true; application: Application }
  | { ok: false; reason: ApplicationFailure }

export function termsTotalKopeks({ volumeTonnes, pricePerTonne }: ApplicationTerms) {
  const kilograms = Math.round(volumeTonnes * 1000)
  const kopeksPerTonne = Math.round(pricePerTonne * 100)
  if (!Number.isSafeInteger(kilograms) || !Number.isSafeInteger(kopeksPerTonne)
    || kilograms < 0 || kopeksPerTonne < 0) return Number.NaN
  return Number((BigInt(kilograms) * BigInt(kopeksPerTonne) + 500n) / 1000n)
}

export function termsTotalRub(terms: ApplicationTerms) {
  return termsTotalKopeks(terms) / 100
}

function validTerms(terms: ApplicationTerms, maxTonnes: number, minimum = 0) {
  return Number.isFinite(terms.volumeTonnes) && terms.volumeTonnes > 0
    && terms.volumeTonnes >= minimum && terms.volumeTonnes <= maxTonnes
    && Number.isFinite(terms.pricePerTonne) && terms.pricePerTonne > 0
    && Number.isSafeInteger(termsTotalKopeks(terms))
    && termsTotalKopeks(terms) > 0
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value
}

function timestamp(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)) {
    return Number.NaN
  }
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value.slice(0, 10)
    ? date.getTime() : Number.NaN
}

function happenedAfter(at: string, previousAt: string) {
  const instant = timestamp(at)
  return Number.isFinite(instant) && instant >= timestamp(previousAt)
}

export function listingOwnerId(application: Application) {
  return application.listing.type === 'buy' ? application.buyerId : application.listing.sellerId
}

export function initiatorId(application: Application) {
  return application.listing.type === 'buy' ? application.listing.sellerId : application.buyerId
}

export function isCompleted(application: Application) {
  return application.status === 'agreed' && !!application.confirmations?.[application.buyerId]
    && !!application.confirmations[application.listing.sellerId]
}

export function reservedTonnes(listingId: string, items: readonly Application[]) {
  const sum = items.reduce((volume, item) => {
    if (item.listing.id !== listingId) return volume
    if (item.status === 'accepted') return volume + item.requested.volumeTonnes
    return item.status === 'agreed' ? volume + item.offer.volumeTonnes : volume
  }, 0)
  return Number(sum.toFixed(9))
}

export function remainingTonnes(listing: Listing, items: readonly Application[]) {
  return Math.max(0, Number((listing.volumeTonnes - reservedTonnes(listing.id, items)).toFixed(9)))
}

export function submitApplication(listing: Listing | undefined, command: SubmitApplication): ApplicationResult {
  if (!listing || listing.id !== command.listingId) return { ok: false, reason: 'listing-not-found' }
  if (listing.type === 'buy' && command.initiatorId === undefined) return { ok: false, reason: 'listing-is-not-for-sale' }
  if (!validId(command.id)) return { ok: false, reason: 'invalid-id' }
  const sender = command.initiatorId ?? command.buyerId
  if (!validId(sender) || sender === listing.participant.id) return { ok: false, reason: 'invalid-participant' }
  if (!Number.isFinite(timestamp(command.at))) return { ok: false, reason: 'invalid-time' }

  if (command.expectedPricePerTonne !== undefined && command.expectedPricePerTonne !== listing.pricePerTonne) {
    return { ok: false, reason: 'price-changed' }
  }
  const requested = { volumeTonnes: command.volumeTonnes, pricePerTonne: listing.pricePerTonne }
  if (!validTerms(requested, listing.volumeTonnes, listing.minimumTonnes)) return { ok: false, reason: 'invalid-terms' }
  if (requested.volumeTonnes > availableTonnes(listing)) return { ok: false, reason: 'insufficient-volume' }

  return {
    ok: true,
    application: {
      id: command.id,
      buyerId: listing.type === 'sell' ? sender : listing.participant.id,
      listing: {
        id: listing.id,
        crop: listing.crop,
        grade: listing.grade,
        region: listing.region,
        sellerId: listing.type === 'sell' ? listing.participant.id : sender,
        type: listing.type,
        address: listing.location.address,
        minimumTonnes: listing.minimumTonnes,
        volumeTonnes: listing.volumeTonnes,
        availableAtSubmission: availableTonnes(listing),
        pricePerTonne: listing.pricePerTonne,
      },
      requested,
      submittedAt: command.at,
      status: 'submitted',
    },
  }
}

export function transitionApplication(application: Application, action: ApplicationAction): ApplicationResult {
  if (action.type === 'confirmCompletion') {
    if (application.status !== 'agreed') return { ok: false, reason: 'invalid-status' }
    if (action.actorId !== application.buyerId && action.actorId !== application.listing.sellerId) {
      return { ok: false, reason: 'wrong-participant' }
    }
    if (!happenedAfter(action.at, application.agreedAt)) return { ok: false, reason: 'invalid-time' }
    if (Object.hasOwn(application.confirmations ?? {}, action.actorId)) return { ok: true, application }
    return { ok: true, application: {
      ...application, confirmations: { ...application.confirmations, [action.actorId]: action.at },
    } }
  }

  const authorized = {
    accept: listingOwnerId(application),
    decline: listingOwnerId(application),
    withdraw: initiatorId(application),
    proposeTerms: application.listing.sellerId,
    confirmTerms: application.buyerId,
  }
  if (action.actorId !== authorized[action.type]) return { ok: false, reason: 'wrong-participant' }

  if (action.type === 'accept' || action.type === 'decline' || action.type === 'withdraw') {
    const mayCloseAccepted = action.type === 'withdraw' && application.status === 'accepted'
    if (application.status !== 'submitted' && !mayCloseAccepted) return { ok: false, reason: 'invalid-status' }
    const previousAt = application.status === 'accepted'
      ? (application.offer?.proposedAt ?? application.acceptedAt) : application.submittedAt
    if (!happenedAfter(action.at, previousAt)) return { ok: false, reason: 'invalid-time' }
    if (action.type === 'accept') {
      return { ok: true, application: { ...application, status: 'accepted', acceptedAt: action.at, offer: null } }
    }
    const reason = action.reason.trim()
    if (!reason || reason.length > 500) return { ok: false, reason: 'reason-required' }
    return { ok: true, application: {
      ...application, status: action.type === 'decline' ? 'declined' : 'withdrawn', closedAt: action.at, reason,
    } }
  }

  if (application.status !== 'accepted') return { ok: false, reason: 'invalid-status' }
  if (!happenedAfter(action.at, application.offer?.proposedAt ?? application.acceptedAt)) {
    return { ok: false, reason: 'invalid-time' }
  }

  if (action.type === 'proposeTerms') {
    if (!validTerms(action.terms, application.requested.volumeTonnes, application.listing.minimumTonnes)) {
      return { ok: false, reason: 'invalid-terms' }
    }
    const offer = {
      volumeTonnes: action.terms.volumeTonnes,
      pricePerTonne: action.terms.pricePerTonne,
      revision: (application.offer?.revision ?? 0) + 1,
      proposedAt: action.at,
    }
    const previousOffers = application.offer
      ? [...(application.previousOffers ?? []), application.offer] : application.previousOffers
    return { ok: true, application: { ...application, offer, previousOffers } }
  }

  if (!application.offer) return { ok: false, reason: 'offer-missing' }
  if (!('expectedRevision' in action) || action.expectedRevision !== application.offer.revision) {
    return { ok: false, reason: 'offer-changed' }
  }
  return {
    ok: true,
    application: { ...application, status: 'agreed', offer: application.offer, agreedAt: action.at },
  }
}

export function applicationsForParticipant(items: readonly Application[], participantId: string) {
  const ordered = [...items].sort((a, b) => timestamp(b.submittedAt) - timestamp(a.submittedAt))
  return {
    incoming: ordered.filter((application) => listingOwnerId(application) === participantId),
    outgoing: ordered.filter((application) => initiatorId(application) === participantId),
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

function isTerms(value: unknown, maxTonnes: number, minimum?: number): value is ApplicationTerms {
  return isObject(value) && typeof value.volumeTonnes === 'number' && typeof value.pricePerTonne === 'number'
    && validTerms({ volumeTonnes: value.volumeTonnes, pricePerTonne: value.pricePerTonne }, maxTonnes, minimum)
}

function isOffer(value: unknown, max: number, acceptedAt: string, minimum?: number): value is ApplicationOffer {
  return isObject(value) && typeof value.proposedAt === 'string'
    && typeof value.revision === 'number' && Number.isSafeInteger(value.revision) && value.revision >= 1
    && isTerms(value, max, minimum) && happenedAfter(value.proposedAt, acceptedAt)
}

function isDelivery(value: unknown, volume: number) {
  return isObject(value) && validId(value.origin) && validId(value.destination) && value.volumeTonnes === volume
    && Number.isFinite(timestamp(value.calculatedAt))
    && [value.distanceKm, value.durationMinutes, value.truckTrips, value.estimatedCostRub]
      .every((metric) => typeof metric === 'number' && Number.isFinite(metric) && metric > 0)
}

export function isApplication(value: unknown): value is Application {
  if (!isObject(value) || !validId(value.id) || !validId(value.buyerId) || !isObject(value.listing)
    || !validId(value.listing.id) || !validId(value.listing.sellerId) || value.buyerId === value.listing.sellerId
    || !validId(value.listing.crop) || !validId(value.listing.region)
    || (value.listing.grade !== null && !validId(value.listing.grade))
    || (value.listing.type !== undefined && value.listing.type !== 'buy' && value.listing.type !== 'sell')
    || !isTerms(value.listing, Number.MAX_SAFE_INTEGER)
    || typeof value.submittedAt !== 'string' || !Number.isFinite(timestamp(value.submittedAt))) {
    return false
  }
  const listing = value.listing as ApplicationBase['listing']
  const minimum = listing.minimumTonnes
  if (minimum !== undefined && (typeof minimum !== 'number' || !Number.isFinite(minimum) || minimum <= 0 || minimum > listing.volumeTonnes)) return false
  if (!isTerms(value.requested, listing.volumeTonnes, minimum) || value.requested.pricePerTonne !== listing.pricePerTonne
    || (value.delivery !== undefined && !isDelivery(value.delivery, value.requested.volumeTonnes))) return false
  if (listing.availableAtSubmission !== undefined && (typeof listing.availableAtSubmission !== 'number'
    || !Number.isFinite(listing.availableAtSubmission) || listing.availableAtSubmission > listing.volumeTonnes
    || listing.availableAtSubmission < value.requested.volumeTonnes)) return false
  if (listing.address !== undefined && typeof listing.address !== 'string') return false
  if (value.status === 'submitted') return value.previousOffers === undefined && value.offer === undefined
  const closed = value.status === 'declined' || value.status === 'withdrawn'
  if (closed && (!validId(value.reason) || typeof value.closedAt !== 'string'
    || !happenedAfter(value.closedAt, value.submittedAt))) return false
  if (closed && value.acceptedAt === undefined) return value.previousOffers === undefined && value.offer === undefined
  if (value.status === 'declined') return false
  if (!closed && value.status !== 'accepted' && value.status !== 'agreed') return false
  if (typeof value.acceptedAt !== 'string' || !happenedAfter(value.acceptedAt, value.submittedAt)) return false

  const { acceptedAt } = value
  const { volumeTonnes } = value.requested
  if (value.previousOffers !== undefined && (!Array.isArray(value.previousOffers)
    || !value.previousOffers.every((offer) => isOffer(offer, volumeTonnes, acceptedAt, minimum)))) return false
  if (value.status === 'withdrawn' && (typeof value.closedAt !== 'string' || !happenedAfter(value.closedAt, acceptedAt))) return false
  if (value.offer === null) return value.status === 'accepted' || value.status === 'withdrawn'
  if (!isOffer(value.offer, volumeTonnes, acceptedAt, minimum)) return false
  if (value.status !== 'agreed') return true
  const agreedAt = value.agreedAt
  return typeof agreedAt === 'string' && happenedAfter(agreedAt, value.offer.proposedAt)
    && (value.confirmations === undefined || (isObject(value.confirmations)
      && Object.entries(value.confirmations).every(([actor, at]) => (actor === value.buyerId || actor === listing.sellerId)
        && typeof at === 'string' && happenedAfter(at, agreedAt))))
}
