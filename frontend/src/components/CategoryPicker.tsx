import { crops } from '../data/catalog'

export function CategoryPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <fieldset className="filter-set">
      <legend>Категории</legend>
      <div className="category-list">
        <button type="button" aria-pressed={!value} onClick={() => onChange('')}>Все культуры</button>
        {crops.map((name) => (
          <button type="button" key={name} aria-pressed={value === name} onClick={() => onChange(name)}>{name}</button>
        ))}
      </div>
    </fieldset>
  )
}
