import { isRecord } from './browserStorage'

const percentage = { unit: '%', min: 0, max: 100, decimals: 2 }
const currentYear = Number(new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', year: 'numeric' }).format(new Date()))

const fields = {
  moisture: { label: 'Влажность', ...percentage },
  protein: { label: 'Белок', ...percentage },
  gluten: { label: 'Клейковина', ...percentage },
  harvestYear: { label: 'Год урожая', unit: '', min: 1900, max: currentYear, decimals: 0 },
}

type QualityField = keyof typeof fields
export type GrainQuality = Partial<Record<QualityField, number>>

const basicFields: readonly QualityField[] = ['moisture', 'harvestYear']
const fieldsWithProtein: readonly QualityField[] = ['moisture', 'protein', 'harvestYear']
const fieldsByCrop = new Map<string, readonly QualityField[]>([
  ['Пшеница', ['moisture', 'protein', 'gluten', 'harvestYear']],
  ['Ячмень', fieldsWithProtein],
  ['Кукуруза', fieldsWithProtein],
  ['Овёс', basicFields],
  ['Гречиха', basicFields],
  ['Рожь', basicFields],
])

export function grainQualityFields(crop: string) {
  return (fieldsByCrop.get(crop) ?? []).map(key => ({ key, ...fields[key] }))
}

export function normalizeGrainQuality(crop: string, value: unknown): GrainQuality | undefined {
  if (!isRecord(value)) return

  const quality: GrainQuality = {}
  for (const { key, min, max, decimals } of grainQualityFields(crop)) {
    const number = value[key]
    if (typeof number === 'number' && number >= min && number <= max && Number(number.toFixed(decimals)) === number) {
      quality[key] = number
    }
  }
  return Object.keys(quality).length > 0 ? quality : undefined
}
