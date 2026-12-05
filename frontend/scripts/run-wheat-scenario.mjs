import { createSiteModuleLoader } from './site-modules.mjs'

const vite = await createSiteModuleLoader()
try {
  const { runWheatScenario } = await vite.ssrLoadModule('/src/scenarios/wheat.ts')
  const example = runWheatScenario()
  const format = new Intl.NumberFormat('ru-RU')
  const n = (value) => format.format(value)
  const { delivery, listing, stages, platform, market } = example

  console.log(`Поиск: продажа пшеницы от 200 т, найдено ${example.matchedListingIds.length}`)
  console.log(`Партия ${listing.id}: ${n(listing.volumeTonnes)} т по ${n(listing.pricePerTonne)} ₽/т`)
  console.log(`Маршрут: ${delivery.origin.address} → ${delivery.destination.address}`)
  console.log(`Доставка ${n(delivery.volumeTonnes)} т: ${n(delivery.distanceKm)} км, ${n(delivery.durationMinutes)} мин, ${delivery.truckTrips} рейсов, около ${n(delivery.estimatedCostRub)} ₽`)
  console.log(`Заявка: отправлена → принята → условия согласованы. ${n(stages.agreed.offer.volumeTonnes)} т по ${n(stages.agreed.offer.pricePerTonne)} ₽/т = ${n(example.agreedGrainValueRub)} ₽`)
  console.log(`Внутренняя аналитика: согласовано ${n(platform.applications.agreedVolumeTonnes)} т на ${n(platform.applications.agreedValueRub)} ₽`)
  console.log(`Рыночный срез отдельно: ${market.prices.totalObservations} наблюдения цен, торговый объём ${n(market.trade.total.volumeTonnes)} т. Источник — ${market.trade.source.label.toLowerCase()}.`)
} finally {
  await vite.close()
}
