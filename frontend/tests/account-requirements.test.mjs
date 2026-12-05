import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { createSiteModuleLoader } from '../scripts/site-modules.mjs'

test('профиль компании и удаление своих снятых объявлений с сохранением истории заявок', async (t) => {
  const data = new Map()
  let actor = 'kuban-kolos'
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
    else delete globalThis.localStorage
  })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } })
  const vite = await createSiteModuleLoader()
  try {
    const { PlatformProvider, usePlatform } = await vite.ssrLoadModule('/src/features/platform/Platform.tsx')
    const { AccountPage } = await vite.ssrLoadModule('/src/pages/AccountPage.tsx')
    function open() {
      data.set('agrotorg:participant', JSON.stringify(actor))
      let platform
      function Capture() { platform = usePlatform(); return null }
      renderToStaticMarkup(createElement(PlatformProvider, null, createElement(Capture)))
      return platform
    }
    const own = open()
    const listing = own.ownedListings[0]
    const other = own.ownedListings[1]
    assert.ok(await own.saveProfile({ ...own.participant, description: 'Поставка зерна из собственного склада' }))
    const profile = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/account?tab=profile'] },
      createElement(PlatformProvider, null, createElement(AccountPage))))
    assert.match(profile, /Поставка зерна из собственного склада/)
    assert.equal(open().publishedListings.find(row => row.id === listing.id).participant.description, open().participant.description)

    assert.equal(await own.removeArchived(listing.id), false)
    actor = 'yug-melnitsa'
    const buyer = open()
    assert.equal(await buyer.setArchived(listing.id, true), false)
    assert.equal((await buyer.submit({ listingId: listing.id, volumeTonnes: listing.minimumTonnes ?? listing.volumeTonnes })).ok, true)
    actor = 'kuban-kolos'
    assert.ok(await open().setArchived(listing.id, true))
    assert.equal(await open().removeArchived(listing.id), false)
    assert.ok(open().ownedListings.some(row => row.id === listing.id && row.archived))
    assert.ok(await open().setArchived(other.id, true))
    actor = 'yug-melnitsa'
    assert.equal(await open().removeArchived(other.id), false)
    actor = 'kuban-kolos'
    assert.ok(await open().removeArchived(other.id))
    assert.equal(open().ownedListings.some(row => row.id === other.id), false)
    assert.equal(await open().setArchived(other.id, false), false)
  } finally { await vite.close() }
})

test('характеристики зерна сохраняются, отображаются и защищены после заявки', async (t) => {
  const data = new Map()
  const storageKey = 'agrotorg:catalog-and-profiles'
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
    else delete globalThis.localStorage
  })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } })
  const vite = await createSiteModuleLoader()
  try {
    const { PlatformProvider, usePlatform } = await vite.ssrLoadModule('/src/features/platform/Platform.tsx')
    const { ListingPage } = await vite.ssrLoadModule('/src/pages/ListingPage.tsx')
    const { FavoritesProvider } = await vite.ssrLoadModule('/src/components/Favorites.tsx')
    const { normalizeGrainQuality, grainQualityFields } = await vite.ssrLoadModule('/src/data/grainQuality.ts')
    const year = grainQualityFields('Пшеница').find(field => field.key === 'harvestYear').max

    function open(actor = 'kuban-kolos') {
      data.set('agrotorg:participant', JSON.stringify(actor))
      let platform
      function Capture() { platform = usePlatform(); return null }
      renderToStaticMarkup(createElement(PlatformProvider, null, createElement(Capture)))
      return platform
    }

    function renderListing(id) {
      return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [`/listings/${id}`] },
        createElement(PlatformProvider, null, createElement(FavoritesProvider, null,
          createElement(Routes, null, createElement(Route, { path: '/listings/:id', element: createElement(ListingPage) }))))))
    }

    assert.deepEqual(normalizeGrainQuality('Ячмень', { moisture: 0, gluten: 24, protein: 10.25 }), { moisture: 0, protein: 10.25 })
    assert.equal(normalizeGrainQuality('Пшеница', { moisture: 100.01, protein: -1, gluten: 20.001, harvestYear: year + 1 }), undefined)
    assert.match(renderListing('zd-001'), /Качество зерна/)
    assert.doesNotMatch(renderListing('zd-004'), /Качество зерна/)

    const owner = open()
    const wheat = owner.ownedListings.find(listing => listing.crop === 'Пшеница')
    const grainQuality = { harvestYear: year, moisture: 12.5, protein: 13.25, gluten: 24 }
    const id = await owner.saveListing({ ...wheat, minimumTonnes: 5, grainQuality })
    assert.ok(id)
    assert.deepEqual(open().publishedListings.find(listing => listing.id === id).grainQuality, grainQuality)
    const card = renderListing(id)
    for (const [label, value] of [['Влажность', '12,5 %'], ['Белок', '13,25 %'], ['Клейковина', '24 %'], ['Год урожая', String(year)]]) {
      assert.ok(card.includes(`<dt>${label}</dt><dd>${value}</dd>`), label)
    }

    const buyer = open('yug-melnitsa')
    assert.equal((await buyer.submit({ listingId: id, volumeTonnes: 5, expectedPricePerTonne: wheat.pricePerTonne })).ok, true)
    assert.equal(await open().saveListing({ ...wheat, pricePerTonne: 18000, grainQuality: { moisture: 1 } }, id), id)
    assert.deepEqual(open().publishedListings.find(listing => listing.id === id).grainQuality, grainQuality)
    assert.equal(await open().setArchived(id, true), true)
    assert.ok(!open().publishedListings.some(listing => listing.id === id))
    assert.deepEqual(open().publications.filter(listing => listing.id === id).map(row => row.pricePerTonne), [wheat.pricePerTonne])
    assert.equal(await open().setArchived(id, false), true)
    assert.equal(await open().setArchived(id, false), true)
    assert.deepEqual(open().publications.filter(listing => listing.id === id).map(row => row.pricePerTonne), [wheat.pricePerTonne, 18_000])

    const stored = JSON.parse(data.get(storageKey))
    stored.edits[id].grainQuality = { moisture: 'ошибка', protein: 13.25 }
    data.set(storageKey, JSON.stringify(stored))
    assert.deepEqual(open().publishedListings.find(listing => listing.id === id).grainQuality, { protein: 13.25 })
  } finally { await vite.close() }
})
