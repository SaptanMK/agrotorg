import type { ListingType } from '../data/catalog'

const options = [
  { value: 'sell', label: 'Предложение' },
  { value: 'buy', label: 'Спрос' },
  { value: '', label: 'Все' },
] as const

export function MarketSwitch({
  value,
  onChange,
  allowAll = false,
  disabled = false,
}: {
  value: ListingType | ''
  onChange: (type: ListingType | '') => void
  allowAll?: boolean
  disabled?: boolean
}) {
  return (
    <div className="type-switch" role="group" aria-label="Тип объявления">
      {(allowAll ? options : options.slice(0, 2)).map((option) => (
        <button
          type="button"
          disabled={disabled}
          key={option.value}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
