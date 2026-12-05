import { filterListings, newestFirst, type Listing, type ListingType } from './catalog'

export interface Company {
  participant: Listing['participant']
  listings: Listing[]
  newestOn: string
}

export function groupCompanies(listings: readonly Listing[], participants: readonly Listing['participant'][] = []) {
  const grouped = new Map(participants.map((participant): [string, Company] => [
    participant.id, { participant, listings: [], newestOn: '' },
  ]))
  for (const listing of listings) {
    const company = grouped.get(listing.participant.id) ?? { participant: listing.participant, listings: [], newestOn: '' }
    company.listings.push(listing)
    grouped.set(listing.participant.id, company)
  }

  return [...grouped.values()].map((company) => {
    company.listings.sort(newestFirst)
    return { ...company, newestOn: company.listings[0]?.publishedOn ?? '' }
  })
}

export function companyListings(company: Company, type: ListingType | '', crop: string, region: string) {
  return filterListings(company.listings, { type, crop, region })
}

export function listingValues(listings: Listing[], field: 'crop' | 'region') {
  return [...new Set(listings.map((listing) => listing[field]))].join(', ')
}
