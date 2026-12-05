import { moscowDate, type Listing } from '../../data/catalog'
import { listingOwnerId, termsTotalKopeks, type Application, type ApplicationTerms } from '../applications/workflow'
import { matchesAnalyticsScope, validateAnalyticsFilter, type AnalyticsFilter } from './scope'

export interface PlatformAnalyticsFilter extends AnalyticsFilter {
  participantId?: string
}

export const platformMethods = {
  listings: 'События публикации за период, включая повторные размещения. Объём и цена фиксируются при публикации. Снятие или изменение объявления не меняет прежние показатели.',
  listedValue: 'Сумма произведений заявленного объёма на заявленную цену. Единица — ₽.',
  applications: 'Заявки, отправленные в периоде, с накопительным подсчётом пройденных этапов.',
  agreed: 'Условия, зафиксированные покупателем и продавцом по заявкам этой выборки. Объём выражен в тоннах, сумма — в рублях.',
} as const

function sumTermsRub(terms: readonly ApplicationTerms[]) {
  return terms.reduce((kopeks, item) => kopeks + termsTotalKopeks(item), 0) / 100
}

function listingSummary(items: Listing[]) {
  return {
    count: items.length,
    volumeTonnes: items.reduce((sum, item) => sum + item.volumeTonnes, 0),
    valuationAtAskingPriceRub: sumTermsRub(items),
  }
}

export function calculatePlatformAnalytics(
  catalog: readonly Listing[],
  applications: readonly Application[],
  filter: PlatformAnalyticsFilter = {},
) {
  validateAnalyticsFilter(filter)
  const selectedListings = catalog.filter((listing) => (
    (!filter.participantId || listing.participant.id === filter.participantId)
    && matchesAnalyticsScope({ ...listing, date: listing.publishedOn }, filter)
  ))
  const selectedApplications = applications.filter((application) => (
    (!filter.participantId || listingOwnerId(application) === filter.participantId)
    && matchesAnalyticsScope({ ...application.listing, date: moscowDate(application.submittedAt) }, filter)
  ))
  const accepted = selectedApplications.filter((application) => 'acceptedAt' in application && !!application.acceptedAt)
  const agreed = selectedApplications.filter((application) => application.status === 'agreed')

  return {
    filter: { ...filter },
    listings: {
      sell: listingSummary(selectedListings.filter((item) => item.type === 'sell')),
      buy: listingSummary(selectedListings.filter((item) => item.type === 'buy')),
    },
    applications: {
      submitted: selectedApplications.length,
      accepted: accepted.length,
      agreed: agreed.length,
      agreedVolumeTonnes: agreed.reduce((sum, item) => sum + item.offer.volumeTonnes, 0),
      agreedValueRub: sumTermsRub(agreed.map((item) => item.offer)),
    },
  }
}
