import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const catalogPath = fileURLToPath(new URL('../src/data/listings.json', import.meta.url))
const geographyPath = new URL('../src/data/map-geography.json', import.meta.url)
const existing = JSON.parse(await readFile(catalogPath, 'utf8'))
const geography = JSON.parse(await readFile(geographyPath, 'utf8'))
const original = existing.filter(({ id }) => /^zd-0(?:0[1-9]|1[0-4])$/.test(id))

if (original.length !== 14 || new Set(original.map(({ id }) => id)).size !== 14) {
  throw new Error('Для генерации нужны исходные объявления zd-001–zd-014')
}

const scenarioListing = original.find(({ id }) => id === 'zd-001')
const controls = [
  { ...scenarioListing, id: 'zd-015', volumeTonnes: 199, pricePerTonne: 15_750, publishedOn: '2026-11-13' },
  { ...scenarioListing, id: 'zd-016', volumeTonnes: 200, pricePerTonne: 15_850, publishedOn: '2026-11-13' },
]

const territories = [
  ['Краснодарский край', 'Краснодар', 'Кубанский створ'],
  ['Ростовская область', 'Ростов-на-Дону', 'Донской меридиан'],
  ['Ставропольский край', 'Ставрополь', 'Предгорный поток'],
  ['Воронежская область', 'Воронеж', 'Чернозёмный тракт'],
  ['Рязанская область', 'Рязань', 'Окская линия'],
  ['Саратовская область', 'Саратов', 'Волжский сноп'],
  ['Алтайский край', 'Барнаул', 'Алтайский горизонт'],
  ['Омская область', 'Омск', 'Иртышский вал'],
  ['Самарская область', 'Самара', 'Жигулёвский рубеж'],
  ['Оренбургская область', 'Оренбург', 'Приуральский ток'],
  ['Республика Татарстан', 'Казань', 'Камский вектор'],
  ['Новосибирская область', 'Новосибирск', 'Обская равнина'],
  ['Волгоградская область', 'Волгоград', 'Нижневолжский колос'],
  ['Брянская область', 'Брянск', 'Деснянская линия'],
]

const cropPrices = [
  ['Пшеница', 15_000, ['3', '4', '5']],
  ['Пшеница', 15_000, ['3', '4', '5']],
  ['Ячмень', 12_500, ['1', '2']],
  ['Кукуруза', 14_200, [null]],
  ['Овёс', 11_300, [null]],
  ['Рожь', 11_100, [null]],
  ['Гречиха', 25_000, [null]],
]

const companies = ['', ' Торг', ' Ресурс']
const firstNames = ['Анна', 'Павел', 'Вера', 'Михаил', 'Дина', 'Владимир', 'Лидия', 'Олег']
const lotVolumes = [60, 90, 130, 170, 190, 200, 240, 280, 350, 420, 500, 650, 800, 950, 1_200]

let state = 20261116
function choose(values) {
  state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
  return values[Math.floor((state / 2 ** 32) * values.length)]
}

function publicationDate(daysBack) {
  return new Date(Date.UTC(2026, 10, 12 - daysBack)).toISOString().slice(0, 10)
}

const generated = []
for (let index = 0; index < 164; index++) {
  const territoryIndex = index % territories.length
  const [region, city, name] = territories[territoryIndex]
  const cityPoint = geography.places.find((place) => place.name === city)
  if (!cityPoint) throw new Error(`Нет координат города ${city}`)

  const branch = choose([0, 1, 2])
  const companyId = `grain-${String(territoryIndex + 1).padStart(2, '0')}-${branch + 1}`
  const type = choose(['sell', 'sell', 'sell', 'buy', 'buy'])
  const [crop, basePrice, possibleGrades] = choose(cropPrices)
  const grade = choose(possibleGrades)
  const volumeTonnes = choose(lotVolumes)
  const alternate = original.find((record) => (
    record.region === region && record.type === type && record.id !== 'zd-001'
  ))
  const useAlternate = alternate && choose([true, false])
  const location = useAlternate ? {
    address: `${alternate.location.address.split(',')[0]}, ${type === 'sell' ? 'склад' : 'пункт приёмки'} «${name}${companies[branch]}»`,
    latitude: alternate.location.latitude,
    longitude: alternate.location.longitude,
  } : {
    address: `г. ${city}, ${type === 'sell' ? 'склад' : 'пункт приёмки'} «${name}${companies[branch]}»`,
    latitude: cityPoint.latitude,
    longitude: cityPoint.longitude,
  }
  const wheatClassOffset = crop === 'Пшеница' ? (4 - Number(grade)) * 700 : 0
  const pricePerTonne = basePrice + wheatClassOffset + (type === 'buy' ? -450 : 0)
    + choose([-1100, -700, -300, -100, 0, 200, 450, 700, 1050, 1400])

  generated.push({
    id: `zd-${String(index + 17).padStart(3, '0')}`,
    type, crop, grade, volumeTonnes, pricePerTonne, region, location,
    participant: {
      id: companyId,
      name: `${name}${companies[branch]}`,
      contactName: firstNames[(territoryIndex + branch) % firstNames.length],
      email: `${companyId}@example.invalid`,
    },
    publishedOn: publicationDate(Math.floor(index / 3)),
  })
}

const qualityExamples = {
  'zd-001': { minimumTonnes: 25, grainQuality: { moisture: 13.2, protein: 12.8, gluten: 25, harvestYear: 2026 } },
  'zd-002': { minimumTonnes: 20, grainQuality: { moisture: 13.5, protein: 11.4, harvestYear: 2026 } },
  'zd-003': { minimumTonnes: 35, grainQuality: { moisture: 14, protein: 9.5 } },
  'zd-005': { minimumTonnes: 10, grainQuality: { moisture: 13.6, harvestYear: 2026 } },
  'zd-006': { minimumTonnes: 25, grainQuality: { moisture: 14, protein: 12, gluten: 24 } },
  'zd-010': { minimumTonnes: 20, grainQuality: { moisture: 14, harvestYear: 2026 } },
}
const enriched = [...original, ...controls, ...generated].map((row) => {
  // The two boundary cases keep their original availability and optional fields.
  if (row.id === 'zd-015' || row.id === 'zd-016') {
    const { minimumTonnes, grainQuality, ...control } = row
    return control
  }
  return { ...row, ...qualityExamples[row.id] }
})
await writeFile(catalogPath, JSON.stringify(enriched, null, 2) + '\n')
console.log('В каталоге 180 объявлений. Исходные 14 записей сохранены.')
