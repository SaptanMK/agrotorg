import { expect, test } from '@playwright/test'

function offerFilter(page) {
  return page.getByRole('group', { name: 'Тип объявления' }).getByRole('button', { name: 'Предложение', exact: true })
}

test('сохранённая закупка видна в избранном и открывает собственную точку на карте', async ({ page }) => {
  await page.goto('/listings/zd-003')
  await page.getByRole('button', { name: /^Избранное:/ }).click()
  await page.getByRole('banner').getByRole('link', { name: 'Избранное' }).click()
  const saved = page.getByRole('link', { name: /^Открыть объявление: Куплю/ })
  await expect(saved).toBeVisible()
  await page.getByRole('group', { name: 'Тип объявления' }).getByRole('button', { name: 'Спрос' }).click()
  await saved.click()
  await page.getByRole('navigation', { name: 'Хлебные крошки' }).getByRole('link', { name: 'Избранное' }).click()
  await expect(page).toHaveURL(/favorites\?type=buy/)
  await saved.click()
  await page.getByRole('link', { name: 'Показать на общей карте' }).click()
  await expect(page.locator('.map-preview a')).toHaveAttribute('href', /^\/listings\/zd-003\?/)
  await expect(page.locator('.map-results-list li[data-selected="true"] .map-result-actions a')).toHaveAttribute('href', /^\/listings\/zd-003\?/)
  await page.getByRole('button', { name: 'Показать все точки' }).click()
  await expect(page.locator('.map-preview')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Все объявления' })).toBeVisible()
})

test('ошибка диапазона объясняется в списке и на карте и исчезает после исправления', async ({ page }) => {
  await page.goto('/catalog?minVolume=500&maxVolume=100')
  const minimum = page.getByRole('spinbutton', { name: 'Доступный объем, минимум' })
  await expect(minimum).toHaveAttribute('aria-invalid', 'true')
  await expect(minimum).toHaveAccessibleDescription(/Минимум больше максимума/)
  await page.getByRole('button', { name: 'Показать на карте' }).click()
  await expect(page.getByText('Проверьте минимум и максимум в фильтрах карты.')).toBeVisible()
  await minimum.fill('10')
  await expect(minimum).not.toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('.map-result-select').first()).toBeVisible()
})

async function openWheatOffers(page) {
  await page.goto('/catalog')
  await offerFilter(page).click()
  await page.getByRole('button', { name: 'Пшеница', exact: true }).click()
}

async function expectWheatFrom200(page) {
  await expect(offerFilter(page)).toHaveAttribute('aria-pressed', 'true')
  if (new URL(page.url()).searchParams.get('view') === 'map') {
    await expect(page.getByRole('combobox', { name: 'Культура', exact: true })).toHaveValue('Пшеница')
  } else {
    await expect(page.getByRole('button', { name: 'Пшеница', exact: true })).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(page.getByRole('spinbutton', { name: 'Доступный объем, минимум' })).toHaveValue('200')
  await expect(page.getByRole('status').filter({ hasText: '22 объявления' })).toBeVisible()
}

async function pointOffset(pin) {
  return pin.evaluate((element) => {
    const point = element.getBoundingClientRect()
    const map = element.closest('.map-canvas').getBoundingClientRect()
    return { x: point.x - map.x, y: point.y - map.y }
  })
}

test('пшеница от 200 т: группировка точек и возврат к выбранному месту на карте', async ({ page }) => {
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await openWheatOffers(page)
  await page.getByRole('button', { name: 'Показать на карте' }).click()

  const map = page.getByRole('region', { name: 'Интерактивная карта объявлений' })
  const point = map.locator('[data-point="46.073,38.968"]')
  await expect(point).toHaveText('3')
  await point.press('Enter')

  const heading = page.getByRole('heading', { name: /объявлени\S* в точке/ })
  const rows = page.locator('.map-results-list > li')
  await expect(heading).toHaveText('3 объявления в точке')
  await expect(rows).toHaveCount(3)
  await expect(rows.filter({ hasText: '199 т' })).toBeVisible()

  await page.getByRole('button', { name: 'Фильтры карты' }).click()
  await page.getByRole('spinbutton', { name: 'Доступный объем, минимум' }).fill('200')
  await expectWheatFrom200(page)
  await expect(point).toHaveText('2')
  await expect(heading).toHaveText('2 объявления в точке')
  await expect(rows).toHaveCount(2)
  await expect(rows.filter({ hasText: '199 т' })).toHaveCount(0)
  await expect(rows.filter({ hasText: '200 т' })).toContainText('15 850 ₽/т')
  const offer = rows.filter({ hasText: '450 т' }).getByRole('button', { name: /Объём: 450 т/ })
  await offer.click()
  await expect(offer).toContainText('15 800 ₽/т')

  const searchParam = (key) => new URL(page.url()).searchParams.get(key)
  const originalZoom = Number(searchParam('zoom'))
  await map.getByRole('button', { name: 'Приблизить карту' }).click()
  await expect.poll(() => Number(searchParam('zoom'))).toBeGreaterThan(originalZoom)
  await offer.click()
  const originalLatitude = searchParam('lat')
  await map.press('ArrowDown')
  await expect.poll(() => searchParam('lat')).not.toBe(originalLatitude)

  const savedURL = page.url()
  const savedOffset = await pointOffset(point)
  const scale = map.locator('.leaflet-control-scale-line')
  const savedScale = await scale.innerText()
  const openListing = page.locator('.map-results-list > li[data-selected="true"]').getByRole('link', { name: 'Открыть объявление' })

  for (const returnByLink of [true, false]) {
    await openListing.click()
    await expect(page).toHaveURL(/\/listings\/zd-001\?/)
    if (returnByLink) await page.getByRole('link', { name: 'К каталогу' }).click()
    else await page.goBack()

    await expect(page).toHaveURL(savedURL)
    await expectWheatFrom200(page)
    await expect(heading).toHaveText('2 объявления в точке')
    await expect(point).toHaveAttribute('aria-pressed', 'true')
    await expect(openListing).toBeVisible()
    await expect(scale).toHaveText(savedScale)
    await expect.poll(async () => {
      const restored = await pointOffset(point)
      return Math.max(Math.abs(restored.x - savedOffset.x), Math.abs(restored.y - savedOffset.y))
    }).toBeLessThanOrEqual(1)
  }

  await point.click({ timeout: 3000 })
  await expect(heading).toHaveText('2 объявления в точке')
  await expect(openListing).toHaveCount(0)
  await page.getByRole('button', { name: 'Все объявления', exact: true }).click()
  await expect(rows).toHaveCount(22)
  expect(pageErrors).toEqual([])
})

test('возврат в каталог сохраняет страницу и догруженные объявления', async ({ page }) => {
  await openWheatOffers(page)
  await page.getByRole('spinbutton', { name: 'Доступный объем, минимум' }).fill('200')
  await page.getByRole('button', { name: 'Страница 2', exact: true }).click()
  await page.getByRole('button', { name: 'Показать ещё', exact: true }).click()

  const pageTwo = page.getByRole('button', { name: 'Страница 2', exact: true })
  const listingLinks = page.getByRole('link', { name: /^Открыть объявление/ })
  await expect(listingLinks).toHaveCount(8)
  const listingPaths = () => listingLinks.evaluateAll((links) => links.map((link) => link.pathname))
  const expectedPaths = await listingPaths()

  for (const returnByLink of [true, false]) {
    await listingLinks.nth(5).click()
    await expect.poll(() => new URL(page.url()).pathname).toBe(expectedPaths[5])
    if (returnByLink) await page.getByRole('link', { name: 'К каталогу' }).click()
    else await page.goBack()

    await expectWheatFrom200(page)
    await expect(pageTwo).toHaveAttribute('aria-current', 'page')
    await expect.poll(listingPaths).toEqual(expectedPaths)
  }

  await page.getByRole('spinbutton', { name: 'Доступный объем, минимум' }).fill('201')
  await expect(page.getByRole('button', { name: 'Страница 1', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(listingLinks).toHaveCount(4)
})
