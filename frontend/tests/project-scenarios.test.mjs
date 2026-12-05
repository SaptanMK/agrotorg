import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createSiteModuleLoader } from '../scripts/site-modules.mjs'

let vite
let catalog
let delivery
let application
let repository
let market
let platform
let marketFixture
let scenario

before(async () => {
  vite = await createSiteModuleLoader()
  catalog = await vite.ssrLoadModule('/src/data/catalog.ts')
  delivery = await vite.ssrLoadModule('/src/features/delivery/delivery.ts')
  application = await vite.ssrLoadModule('/src/features/applications/workflow.ts')
  repository = await vite.ssrLoadModule('/src/features/applications/repository.ts')
  market = await vite.ssrLoadModule('/src/features/analytics/market.ts')
  platform = await vite.ssrLoadModule('/src/features/analytics/platform.ts')
  marketFixture = await vite.ssrLoadModule('/src/features/analytics/market-sample.ts')
  scenario = await vite.ssrLoadModule('/src/scenarios/wheat.ts')
})

after(async () => {
  await vite?.close()
})

function only(id) {
  const entry = catalog.listings.find((item) => item.id === id)
  assert.ok(entry, id)
  return entry
}

function succeeded(result) {
  assert.equal(result.ok, true, result.reason)
  return result.application
}

function savedStorage() {
  const entries = new Map()
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  }
}

function applicationInput() {
  const wheat = scenario.wheatScenario
  return {
    id: wheat.applicationId, listingId: wheat.listingId,
    buyerId: only(wheat.buyerListingId).participant.id,
    volumeTonnes: wheat.requestedTonnes, at: wheat.submittedAt,
  }
}

test('общий каталог содержит 180 записей, предложения и спрос, стабильные ссылки и разные склады', () => {
  const { listings, crops, regions } = catalog
  assert.equal(listings.length, 180)
  assert.equal(new Set(listings.map(({ id }) => id)).size, 180)
  assert.equal(listings.filter((item) => item.type === 'sell').length, 107)
  assert.equal(listings.filter((item) => item.type === 'buy').length, 73)
  assert.equal(regions.length, 15)
  assert.equal(crops.length, 6)
  assert.ok(listings.every((item) =>
    item.participant.email.endsWith('@example.invalid')
    && Math.abs(item.location.latitude) <= 90 && Math.abs(item.location.longitude) <= 180
    && Number.isFinite(item.pricePerTonne) && item.pricePerTonne > 0 && item.volumeTonnes > 0
  ))
  const kuban = listings.filter((item) => item.participant.id === 'kuban-kolos' && item.type === 'sell')
  assert.ok(new Set(kuban.map((item) => item.location.address)).size >= 2)
  assert.equal(only('zd-001').volumeTonnes, 450)
  assert.equal(only('zd-001').pricePerTonne, 15_800)
})

test('фильтры каталога учитывают границу 199/200 тонн, класс, регион, цену и текст', () => {
  const wheat = { type: 'sell', crop: 'Пшеница', region: 'Краснодарский край', grade: '3' }
  const atLeast200 = catalog.filterListings(catalog.listings, { ...wheat, minVolume: 200 })
  assert.ok(atLeast200.some((item) => item.id === 'zd-016'))
  assert.ok(atLeast200.some((item) => item.id === 'zd-001'))
  assert.ok(!atLeast200.some((item) => item.id === 'zd-015'))
  assert.deepEqual(
    catalog.filterListings(catalog.listings, { ...wheat, minVolume: 199, maxVolume: 199 }).map((item) => item.id),
    ['zd-015'],
  )
  assert.deepEqual(catalog.filterListings(catalog.listings, { ...wheat, maxPrice: 1 }), [])
  const oats = catalog.filterListings(catalog.listings, { query: '  оВЕС  ', minVolume: 0 })
  assert.ok(oats.length > 1)
  assert.ok(oats.every((item) => item.crop === 'Овёс'))
})

function distanceKm(start, end) {
  const radians = Math.PI / 180
  const lat1 = start[1] * radians
  const lat2 = end[1] * radians
  const deltaLat = lat2 - lat1
  const deltaLon = (end[0] - start[0]) * radians
  const arc = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(arc))
}

test('все шесть подготовленных маршрутов соединяют склад и пункт выгрузки по дороге', () => {
  const ids = ['zd-001', 'zd-004', 'zd-007']
  const seen = new Set()
  for (const id of ids) {
    const options = delivery.deliveryOptionsForListing(id)
    assert.equal(options.length, 2)
    for (const destination of options) {
      const result = delivery.quoteDelivery(id, destination.id, 200)
      assert.equal(result.ok, true)
      const { quote } = result
      seen.add(quote.routeId)
      const line = quote.line.coordinates
      const start = [quote.origin.longitude, quote.origin.latitude]
      const end = [destination.longitude, destination.latitude]
      assert.equal(quote.line.type, 'LineString')
      assert.ok(line.length > 100)
      assert.ok(distanceKm(start, line[0]) < 1)
      assert.ok(distanceKm(end, line.at(-1)) < 1)
      const lineLength = line.slice(1).reduce((sum, point, index) => sum + distanceKm(line[index], point), 0)
      assert.ok(Math.abs(lineLength - quote.distanceKm) / quote.distanceKm < 0.03)
      assert.ok(quote.distanceKm > distanceKm(start, end))
      assert.equal(quote.truckTrips, 8)
      assert.ok(quote.durationMinutes >= quote.distanceKm * 60 / quote.assumptions.averageSpeedLimitKmh - 0.11)
      assert.equal(quote.source.profile, 'car')
      assert.equal(quote.source.license, 'ODbL-1.0')
    }
  }
  assert.equal(seen.size, 6)
})

test('расчёт доставки округляет число машин вверх и объясняет неподдерживаемые комбинации', () => {
  const one = delivery.quoteDelivery('zd-001', 'krasnodar', 25)
  const two = delivery.quoteDelivery('zd-001', 'krasnodar', 25.001)
  assert.equal(one.quote.truckTrips, 1)
  assert.equal(two.quote.truckTrips, 2)
  assert.ok(Math.abs(two.quote.estimatedCostRub - 2 * one.quote.estimatedCostRub) <= 1)
  assert.deepEqual(delivery.quoteDelivery('zd-001', 'missing', 200), { ok: false, reason: 'destination-unavailable' })
  assert.deepEqual(delivery.quoteDelivery('zd-001', 'krasnodar', 451), { ok: false, reason: 'invalid-volume' })
  assert.deepEqual(delivery.quoteDelivery('zd-006', 'krasnodar', 200), { ok: false, reason: 'listing-is-not-for-sale' })
  assert.deepEqual(delivery.deliveryOptionsForListing('zd-006'), [])
  assert.deepEqual(delivery.quoteDelivery('missing', 'krasnodar', 200), { ok: false, reason: 'listing-not-found' })
  const listing = only('zd-001')
  const moved = { ...listing, location: { ...listing.location, latitude: 46.1 } }
  assert.deepEqual(delivery.deliveryOptionsForListing(listing.id, [moved]), [])
  const estimate = delivery.quoteDelivery(listing.id, 'krasnodar', 200, [moved]).quote
  assert.equal(estimate.source, null)
  assert.ok(estimate.distanceKm > 0)
  const end = delivery.pointDestination({ latitude: 47, longitude: 40 })
  const custom = delivery.quoteDelivery(listing.id, end.id, 200).quote
  assert.deepEqual(custom.line.coordinates.at(-1), [40, 47])
  assert.equal(custom.truckTrips, 8)
  assert.equal(delivery.calculateRoute(end, end), null)
  assert.equal(delivery.getDestination('point:100,45'), undefined)
})

test('заявка сохраняет исходные условия и доступна обеим сторонам после открытия хранилища', () => {
  const storage = savedStorage()
  const input = applicationInput()
  const listing = only(input.listingId)
  const repo = repository.createApplicationRepository(storage)
  const submitted = succeeded(repo.submit(input))
  assert.equal(submitted.requested.pricePerTonne, 15_800)
  assert.equal(submitted.requested.volumeTonnes, 200)
  assert.equal(submitted.listing.volumeTonnes, 450)
  assert.deepEqual(repo.submit(input), { ok: false, reason: 'duplicate-id' })

  const updatedCatalog = [{ ...listing, pricePerTonne: 21_000 }]
  const reopened = repository.createApplicationRepository(storage, updatedCatalog)
  assert.equal(reopened.all()[0].listing.pricePerTonne, 15_800)
  assert.equal(reopened.forParticipant(input.buyerId).outgoing[0].id, input.id)
  assert.equal(reopened.forParticipant(listing.participant.id).incoming[0].id, input.id)
  assert.deepEqual(reopened.forParticipant('another-company'), { incoming: [], outgoing: [] })
  assert.equal(application.isApplication(reopened.all()[0]), true)
})

test('заявка отклоняет неверную роль, объём и подтверждение устаревших условий', () => {
  const input = applicationInput()
  const listing = only(input.listingId)
  const sellerId = listing.participant.id
  const at = scenario.wheatScenario.proposedAt
  const repo = repository.createApplicationRepository()
  assert.deepEqual(repo.submit({ ...input, buyerId: sellerId }), { ok: false, reason: 'invalid-participant' })
  assert.deepEqual(repo.submit({ ...input, listingId: 'zd-006' }), { ok: false, reason: 'listing-is-not-for-sale' })
  assert.deepEqual(repo.submit({ ...input, volumeTonnes: 451 }), { ok: false, reason: 'invalid-terms' })
  assert.deepEqual(repo.submit({ ...input, at: '2026-02-30T09:00:00Z' }), { ok: false, reason: 'invalid-time' })

  succeeded(repo.submit(input))
  assert.deepEqual(repo.update(input.id, { type: 'accept', actorId: input.buyerId, at }), { ok: false, reason: 'wrong-participant' })
  assert.deepEqual(repo.update(input.id, { type: 'accept', actorId: sellerId, at: '2026-11-15T00:00:00Z' }),
    { ok: false, reason: 'invalid-time' })
  succeeded(repo.update(input.id, { type: 'accept', actorId: sellerId, at }))
  assert.deepEqual(repo.update(input.id, { type: 'confirmTerms', actorId: input.buyerId, at, expectedRevision: 1 }),
    { ok: false, reason: 'offer-missing' })
  const terms = { volumeTonnes: 200, pricePerTonne: 15_700 }
  const propose = { type: 'proposeTerms', actorId: sellerId, at, terms }
  assert.deepEqual(repo.update(input.id, { ...propose, terms: { ...terms, volumeTonnes: 201 } }),
    { ok: false, reason: 'invalid-terms' })
  assert.equal(succeeded(repo.update(input.id, propose)).offer.revision, 1)
  assert.equal(succeeded(repo.update(input.id, { ...propose, terms: { ...terms, pricePerTonne: 15_690 } })).offer.revision, 2)
  assert.deepEqual(repo.update(input.id, { type: 'confirmTerms', actorId: input.buyerId, at, expectedRevision: 1 }),
    { ok: false, reason: 'offer-changed' })
  const confirmed = succeeded(repo.update(input.id, { type: 'confirmTerms', actorId: input.buyerId, at, expectedRevision: 2 }))
  assert.equal(confirmed.status, 'agreed')
  assert.equal(confirmed.offer.pricePerTonne, 15_690)
  assert.equal(application.isApplication(confirmed), true)
  assert.deepEqual(repo.update(input.id, propose), { ok: false, reason: 'invalid-status' })
})

test('браузерное хранилище сериализует изменения из двух вкладок', async () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  let queue = Promise.resolve()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: savedStorage() })
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { locks: {
      request(key, callback) {
        assert.equal(key, 'agrotorg:applications')
        const action = queue.then(callback)
        queue = action.catch(() => {})
        return action
      },
    } },
  })

  try {
    const first = repository.createBrowserApplicationRepository()
    const second = repository.createBrowserApplicationRepository()
    const input = applicationInput()
    const [one, two] = await Promise.all([
      first.submit(input),
      second.submit({ ...input, id: 'other-wheat-application' }),
    ])
    assert.equal(succeeded(one).id, input.id)
    assert.equal(succeeded(two).id, 'other-wheat-application')
    const reopened = repository.createBrowserApplicationRepository()
    assert.equal(reopened.forParticipant(input.buyerId).outgoing.length, 2)
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage)
    else delete globalThis.localStorage
    if (previousNavigator) Object.defineProperty(globalThis, 'navigator', previousNavigator)
    else delete globalThis.navigator
  }
})

test('рыночная аналитика не смешивает культуры или стороны и учитывает сделку один раз', () => {
  const reference = { crop: 'Пшеница', grade: '3', region: 'Р', date: '2026-11-12' }
  const wheatSale = { ...reference, id: 'p1', type: 'sell', pricePerTonne: 15_000 }
  const deal = { ...reference, id: 't1', volumeTonnes: 100, turnoverRub: 1_500_000 }
  const data = {
    ...marketFixture.sampleMarket,
    priceObservations: [
      wheatSale, wheatSale,
      { ...wheatSale, id: 'p2', date: '2026-10-12', pricePerTonne: 17_000 },
      { ...wheatSale, id: 'p3', type: 'buy', pricePerTonne: 13_000 },
      { ...wheatSale, id: 'p4', crop: 'Рожь', grade: null, pricePerTonne: 10_000 },
    ],
    trades: [deal, deal],
  }
  const result = market.calculateMarketAnalytics(data)
  assert.equal(result.prices.byCrop.length, 3)
  assert.equal(result.prices.byCrop.find((row) => row.crop === 'Пшеница' && row.type === 'sell').averagePricePerTonne, 16_000)
  assert.equal(result.prices.byCrop.find((row) => row.crop === 'Пшеница' && row.type === 'buy').averagePricePerTonne, 13_000)
  assert.deepEqual(result.trade.total, { records: 1, volumeTonnes: 100, turnoverRub: 1_500_000 })
  assert.deepEqual(result.trade.byRegion.map((row) => row.region), ['Р'])
  assert.equal(result.prices.byMonth[0].month, '2026-10')
  const slice = market.calculateMarketAnalytics(data, { crop: 'Пшеница', region: 'Р', grade: '3', from: '2026-11-12', to: '2026-11-12' })
  assert.equal(slice.prices.totalObservations, 2)
  assert.equal(slice.trade.total.volumeTonnes, 100)
  const empty = market.calculateMarketAnalytics(data, { region: 'Другой регион' })
  assert.deepEqual(empty.trade.total, { records: 0, volumeTonnes: null, turnoverRub: null })
  assert.deepEqual(empty.prices.byCrop, [])
  assert.throws(() => market.calculateMarketAnalytics(data, { from: '2026-02-30' }), RangeError)
  assert.throws(() => market.calculateMarketAnalytics(data, { from: '2026-12-01', to: '2026-11-01' }), RangeError)
})

test('аналитика площадки считает заявленные тонны отдельно от согласованных условий', () => {
  const run = scenario.runWheatScenario()
  const report = platform.calculatePlatformAnalytics(catalog.listings, [run.stages.agreed], { participantId: run.listing.participant.id })
  assert.equal(report.listings.sell.count, 4)
  assert.equal(report.listings.sell.volumeTonnes, 969)
  assert.equal(report.listings.buy.count, 0)
  assert.deepEqual(report.applications, { submitted: 1, accepted: 1, agreed: 1, agreedVolumeTonnes: 200, agreedValueRub: 3_140_000 })
  const previousPeriod = platform.calculatePlatformAnalytics(catalog.listings, [run.stages.agreed], { to: '2026-11-15' })
  assert.equal(previousPeriod.applications.agreed, 0)
  const otherCompany = platform.calculatePlatformAnalytics(catalog.listings, [run.stages.agreed], { participantId: run.buyer.id })
  assert.equal(otherCompany.applications.agreedVolumeTonnes, 0)
  assert.ok(otherCompany.listings.buy.volumeTonnes > 0)
  const evening = { ...run.stages.agreed, submittedAt: '2026-11-15T22:10:00Z' }
  assert.equal(platform.calculatePlatformAnalytics(catalog.listings, [evening], {
    from: '2026-11-16', to: '2026-11-16',
  }).applications.submitted, 1)
})

test('сквозной пример на 200 тонн использует одни данные во всех четырёх модулях', () => {
  const run = scenario.runWheatScenario()
  assert.equal(run.matchedListingIds.length, 22)
  assert.ok(run.matchedListingIds.includes('zd-001'))
  assert.ok(run.matchedListingIds.includes('zd-016'))
  assert.ok(!run.matchedListingIds.includes('zd-015'))
  assert.notEqual(run.buyerPosition.address, run.delivery.destination.address)
  assert.equal(run.delivery.listingId, run.stages.agreed.listing.id)
  assert.equal(run.delivery.volumeTonnes, run.stages.agreed.offer.volumeTonnes)
  assert.equal(run.delivery.distanceKm, 136.2)
  assert.equal(run.delivery.durationMinutes, 149)
  assert.equal(run.delivery.estimatedCostRub, 114_407)
  assert.equal(run.stages.submitted.delivery.estimatedCostRub, run.delivery.estimatedCostRub)
  assert.equal(run.stages.submitted.status, 'submitted')
  assert.equal(run.stages.accepted.status, 'accepted')
  assert.equal(run.stages.agreed.status, 'agreed')
  assert.equal(run.agreedGrainValueRub, 3_140_000)
  assert.equal(run.buyerInbox.outgoing[0].id, run.sellerInbox.incoming[0].id)
  assert.equal(run.market.prices.totalObservations, 4)
  assert.equal(run.market.trade.source.provenance, 'synthetic')
  assert.equal(run.market.trade.total.volumeTonnes, 6_240)
})

test('в заявке на закупку продавец инициирует, покупатель одобряет, резерв проверяется при одобрении', () => {
  const input = applicationInput()
  const listing = only('zd-006')
  const seller = only(input.listingId).participant.id
  const buyer = listing.participant.id
  const storage = savedStorage()
  const repo = repository.createApplicationRepository(storage)
  const at = scenario.wheatScenario.proposedAt

  const submit = (id, volumeTonnes) => succeeded(repo.submit({
    id, volumeTonnes, listingId: listing.id, initiatorId: seller, at,
  }))
  const first = submit('buy-first', 350)
  const second = submit('buy-second', 300)
  assert.equal(first.buyerId, buyer)
  assert.equal(first.listing.sellerId, seller)
  assert.equal(repo.forParticipant(buyer).incoming.length, 2)
  assert.equal(repo.forParticipant(seller).outgoing.length, 2)

  assert.deepEqual(repo.update(first.id, { type: 'accept', actorId: seller, at }), { ok: false, reason: 'wrong-participant' })
  succeeded(repo.update(first.id, { type: 'accept', actorId: buyer, at }))
  assert.deepEqual(repo.update(second.id, { type: 'accept', actorId: buyer, at }), { ok: false, reason: 'insufficient-volume' })
  assert.deepEqual(repo.update(first.id, { type: 'withdraw', actorId: seller, at, reason: '  ' }), { ok: false, reason: 'reason-required' })
  const withdrawn = succeeded(repo.update(first.id, { type: 'withdraw', actorId: seller, at, reason: 'Изменились условия отгрузки' }))
  assert.equal(withdrawn.status, 'withdrawn')
  succeeded(repo.update(second.id, { type: 'accept', actorId: buyer, at }))
  for (const price of [15000, 15100]) {
    succeeded(repo.update(second.id, { type: 'proposeTerms', actorId: seller, at, terms: { volumeTonnes: 250, pricePerTonne: price } }))
  }
  const agreed = succeeded(repo.update(second.id, { type: 'confirmTerms', actorId: buyer, at, expectedRevision: 2 }))
  assert.equal(agreed.previousOffers[0].pricePerTonne, 15000)
  assert.equal(application.remainingTonnes(listing, repo.all()), 250)
  assert.equal(application.isCompleted(succeeded(repo.update(second.id, { type: 'confirmCompletion', actorId: seller, at }))), false)
  assert.equal(application.isCompleted(succeeded(repo.update(second.id, { type: 'confirmCompletion', actorId: buyer, at }))), true)
  const reopened = repository.createApplicationRepository(storage)
  assert.equal(application.isCompleted(reopened.all().find((item) => item.id === second.id)), true)
  const declined = submit('buy-declined', 250)
  assert.equal(succeeded(repo.update(declined.id, { type: 'decline', actorId: buyer, at, reason: 'Сменился пункт приёмки' })).status, 'declined')
  assert.equal(application.remainingTonnes(listing, repo.all()), 250)
})

test('для партий на одном складе используются общие маршруты и собственные ограничения объёма', () => {
  const origin = only('zd-001')
  const added = { ...origin, id: 'new-at-warehouse', volumeTonnes: 50 }
  const stock = [...catalog.listings, added]
  const destinations = delivery.deliveryOptionsForListing(origin.id, stock)
  for (const id of ['zd-015', 'zd-016', added.id]) {
    assert.deepEqual(delivery.deliveryOptionsForListing(id, stock), destinations)
    const quote = delivery.quoteDelivery(id, destinations[0].id, 25, stock).quote
    assert.equal(quote.listingId, id)
    assert.equal(quote.volumeTonnes, 25)
    assert.deepEqual(quote.line, delivery.quoteDelivery(origin.id, destinations[0].id, 25, stock).quote.line)
  }
  assert.deepEqual(delivery.quoteDelivery(added.id, destinations[0].id, 51, stock), { ok: false, reason: 'invalid-volume' })
})

test('новая заявка запоминает свободный остаток после одобрения предыдущей заявки', () => {
  const storage = savedStorage()
  const repo = repository.createApplicationRepository(storage)
  const input = applicationInput()
  const first = succeeded(repo.submit(input))
  succeeded(repo.update(first.id, { type: 'accept', actorId: first.listing.sellerId, at: scenario.wheatScenario.acceptedAt }))
  const next = succeeded(repo.submit({ ...input, id: 'second', at: scenario.wheatScenario.proposedAt, volumeTonnes: 100 }))
  assert.equal(first.listing.availableAtSubmission, 450)
  assert.equal(next.listing.volumeTonnes, 450)
  assert.equal(next.listing.availableAtSubmission, 250)
  assert.equal(repository.createApplicationRepository(storage).all().find((item) => item.id === next.id).listing.availableAtSubmission, 250)
  const old = { ...first, listing: { ...first.listing } }
  delete old.listing.availableAtSubmission
  assert.equal(application.isApplication(old), true)
})

test('заявка и отчет используют московскую дату и математическое округление до копейки', () => {
  const submittedAt = '2026-12-04T22:30:00Z'
  assert.equal(catalog.moscowDate(submittedAt), '2026-12-05')
  assert.match(catalog.formatMoscowDateTime(submittedAt), /^05\.12\.2026/)
  const listing = { ...only('zd-001'), pricePerTonne: 15_800.05 }
  const repo = repository.createApplicationRepository(savedStorage(), [listing])
  const requested = succeeded(repo.submit({ ...applicationInput(), at: submittedAt, volumeTonnes: 200.7,
    expectedPricePerTonne: listing.pricePerTonne })).requested
  assert.equal(application.termsTotalRub(requested), 3_171_070.04)
  assert.equal(platform.calculatePlatformAnalytics([], repo.all(), { from: '2026-12-04', to: '2026-12-04' }).applications.submitted, 0)
  assert.equal(platform.calculatePlatformAnalytics([], repo.all(), { from: '2026-12-05', to: '2026-12-05' }).applications.submitted, 1)
})

test('изменение цены и отказ хранилища не создают заявку до повторной отправки', () => {
  const listing = { ...only('zd-001'), pricePerTonne: 16_200 }
  const storage = savedStorage()
  let blockWrite = true
  const repo = repository.createApplicationRepository({
    ...storage,
    setItem(key, value) {
      if (blockWrite) throw new Error('Запись недоступна')
      storage.setItem(key, value)
    },
  }, [listing])
  const command = applicationInput()
  assert.deepEqual(repo.submit({ ...command, expectedPricePerTonne: 15_800 }), { ok: false, reason: 'price-changed' })
  assert.deepEqual(repo.submit({ ...command, expectedPricePerTonne: 16_200 }), { ok: false, reason: 'storage-unavailable' })
  assert.equal(repo.all().length, 0)
  blockWrite = false
  assert.equal(succeeded(repo.submit({ ...command, expectedPricePerTonne: 16_200 })).requested.pricePerTonne, 16_200)
})
