import { filterListings, listings } from '../data/catalog'
import { calculateMarketAnalytics } from '../features/analytics/market'
import { sampleMarket } from '../features/analytics/market-sample'
import { calculatePlatformAnalytics } from '../features/analytics/platform'
import { createApplicationRepository } from '../features/applications/repository'
import { termsTotalRub, type ApplicationResult } from '../features/applications/workflow'
import { quoteDelivery } from '../features/delivery/delivery'

export const wheatScenario = {
  listingId: 'zd-001',
  buyerListingId: 'zd-006',
  destinationId: 'krasnodar',
  applicationId: 'wheat-200',
  requestedTonnes: 200,
  agreedPricePerTonne: 15_700,
  submittedAt: '2026-11-16T09:00:00.000Z',
  acceptedAt: '2026-11-16T09:10:00.000Z',
  proposedAt: '2026-11-16T09:15:00.000Z',
  agreedAt: '2026-11-16T09:20:00.000Z',
} as const

function unwrap(result: ApplicationResult) {
  if (!result.ok) throw new Error(`Сценарий заявки остановился: ${result.reason}`)
  return result.application
}

export function runWheatScenario() {
  const scenario = wheatScenario
  const listing = listings.find((item) => item.id === scenario.listingId)
  const buyerListing = listings.find((item) => item.id === scenario.buyerListingId)
  if (!listing || !buyerListing) throw new Error('В каталоге отсутствует объявление для сценария')

  const matching = filterListings(listings, {
    type: 'sell', crop: 'Пшеница', minVolume: scenario.requestedTonnes,
  })
  if (!matching.some((item) => item.id === listing.id)) throw new Error('Партия не попала в выдачу сценария')

  const delivery = quoteDelivery(listing.id, scenario.destinationId, scenario.requestedTonnes)
  if (!delivery.ok) throw new Error(`Сценарий доставки остановился: ${delivery.reason}`)

  const buyerId = buyerListing.participant.id
  const sellerId = listing.participant.id
  const repository = createApplicationRepository()
  const submitted = unwrap(repository.submit({
    id: scenario.applicationId,
    listingId: listing.id,
    buyerId,
    volumeTonnes: scenario.requestedTonnes,
    deliveryDestinationId: scenario.destinationId,
    at: scenario.submittedAt,
  }))
  const accepted = unwrap(repository.update(submitted.id, {
    type: 'accept', actorId: sellerId, at: scenario.acceptedAt,
  }))
  const offered = unwrap(repository.update(submitted.id, {
    type: 'proposeTerms', actorId: sellerId, at: scenario.proposedAt,
    terms: { volumeTonnes: scenario.requestedTonnes, pricePerTonne: scenario.agreedPricePerTonne },
  }))
  if (offered.status !== 'accepted' || !offered.offer) throw new Error('Продавец не предложил условия')

  const agreed = unwrap(repository.update(submitted.id, {
    type: 'confirmTerms', actorId: buyerId, at: scenario.agreedAt, expectedRevision: offered.offer.revision,
  }))
  if (agreed.status !== 'agreed') throw new Error('Покупатель не подтвердил условия')

  const filter = {
    crop: listing.crop,
    region: listing.region,
    grade: listing.grade ?? undefined,
    from: '2026-11-01',
    to: '2026-11-16',
  }

  return {
    listing,
    buyer: buyerListing.participant,
    buyerPosition: buyerListing.location,
    matchedListingIds: matching.map((item) => item.id),
    delivery: delivery.quote,
    stages: { submitted, accepted, offered, agreed },
    agreedGrainValueRub: termsTotalRub(agreed.offer),
    buyerInbox: repository.forParticipant(buyerId),
    sellerInbox: repository.forParticipant(sellerId),
    platform: calculatePlatformAnalytics(listings, repository.all(), filter),
    market: calculateMarketAnalytics(sampleMarket, filter),
  }
}
