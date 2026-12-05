import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MarketSwitch } from './MarketSwitch'
import { crops, formatNumber, gradesForCrop, regions, type Listing, type ListingType } from '../data/catalog'
import { grainQualityFields, type GrainQuality } from '../data/grainQuality'
import { usePlatform } from '../features/platform/Platform'

export function ListingEditor({ listing, onClose }: { listing?: Listing; onClose: (saved?: boolean) => void }) {
  const { saveListing, applications, ownedListings } = usePlatform()
  const [type, setType] = useState<ListingType>(listing?.type ?? 'sell')
  const [crop, setCrop] = useState(listing?.crop ?? '')
  const [grade, setGrade] = useState(listing?.grade ?? '')
  const [placeId, setPlaceId] = useState('')
  const [address, setAddress] = useState(listing?.location.address ?? '')
  const [latitude, setLatitude] = useState(listing?.location.latitude.toString() ?? '')
  const [longitude, setLongitude] = useState(listing?.location.longitude.toString() ?? '')
  const [region, setRegion] = useState(listing?.region ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState<{ name: 'address' | 'minimum'; text: string }>()
  const [volume, setVolume] = useState(listing?.volumeTonnes.toString() ?? '')
  const minimumError = fieldError?.name === 'minimum' ? fieldError.text : undefined
  const addressError = fieldError?.name === 'address' ? fieldError.text : undefined
  const heading = useRef<HTMLHeadingElement>(null)
  const places = [...new Map(ownedListings.filter((entry) => entry.type === type)
    .map((entry) => [JSON.stringify([entry.region, entry.location.address, entry.location.latitude, entry.location.longitude]), entry])).values()]
  const restricted = !!listing && applications.some((item) => item.listing.id === listing.id
    && ['submitted', 'accepted', 'agreed'].includes(item.status))
  const applicableGrades = gradesForCrop(crop)
  const qualityFields = grainQualityFields(crop)

  useEffect(() => { heading.current?.focus() }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const read = (key: string) => String(form.get(key) ?? '').trim()
    const volumeTonnes = restricted ? listing!.volumeTonnes : Number(read('volume'))
    const minimumTonnes = restricted ? listing!.minimumTonnes : Number(read('minimum'))
    const address = restricted ? listing!.location.address : read('address')
    setError('')
    setFieldError(undefined)
    if (!address || (minimumTonnes ?? 0) > volumeTonnes) {
      const field = !address ? { name: 'address' as const, text: 'Укажите адрес.' }
        : { name: 'minimum' as const, text: `Минимальная партия не может превышать ${formatNumber(volumeTonnes)} т.` }
      setFieldError(field)
      const input = event.currentTarget.elements.namedItem(field.name)
      if (input instanceof HTMLInputElement) input.focus()
      return
    }
    const grainQuality: GrainQuality = {}
    for (const { key } of qualityFields) {
      const value = read(key)
      if (value) grainQuality[key] = Number(value)
    }
    setPending(true)
    try {
      const id = await saveListing({
        type, crop, grade: applicableGrades.length ? grade || null : null, grainQuality, region,
        volumeTonnes, minimumTonnes, pricePerTonne: Number(read('price')), description: read('description'),
        location: restricted ? listing!.location : { address, latitude: Number(read('latitude')), longitude: Number(read('longitude')) },
      }, listing?.id)
      if (id) onClose(true)
      else setError('Объявление не удалось сохранить. Проверьте поля, выбранную компанию и доступ к хранилищу браузера.')
    } finally {
      setPending(false)
    }
  }

  return <form className="account-section listing-editor" onSubmit={submit}>
    <h2 ref={heading} tabIndex={-1}>{listing ? 'Редактирование объявления' : 'Новое объявление'}</h2>
    <p>* Обязательные поля</p>
    {restricted && <p>По объявлению есть заявки. В нём доступны изменение цены и описания.</p>}
    <MarketSwitch value={type} disabled={restricted} onChange={side => { if (side) { setType(side); setPlaceId('') } }} />
    <fieldset className="detail-panel editor-panel" aria-labelledby="listing-basics">
      <h3 id="listing-basics">Основное</h3>
      <div className="workflow-fields editor-basics">
        <label className="workflow-field field-wide">Наименование
          <input readOnly value={[crop, grade && grade + ' класс'].filter(Boolean).join(' · ')} placeholder="Формируется из культуры и класса" />
        </label>
        <label className="workflow-field">Цена, ₽/т<span aria-hidden="true"> *</span>
          <input type="number" name="price" min="0.01" step="0.01" max="100000000" defaultValue={listing?.pricePerTonne} required />
        </label>
        <label className="workflow-field">Общий объем, т{!restricted && <span aria-hidden="true"> *</span>}
          <input type="number" name="volume" min="0.001" step="0.001" max="10000000" value={volume} onChange={(event) => { setVolume(event.target.value); setFieldError(undefined) }}
            disabled={restricted} required />
        </label>
        <label className="workflow-field">Культура{!restricted && <span aria-hidden="true"> *</span>}
          <select value={crop} onChange={(event) => { setCrop(event.target.value); setGrade('') }} disabled={restricted} required>
            <option value="">Выберите культуру</option>
            {crops.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label className="workflow-field">Минимальная партия, т{!restricted && <span aria-hidden="true"> *</span>}
          <input type="number" name="minimum" min="0.001" step="0.001" defaultValue={listing?.minimumTonnes} placeholder={listing && !listing.minimumTonnes ? 'Ранее не указана' : undefined}
            aria-invalid={!!minimumError} aria-describedby={minimumError ? 'listing-minimum-error' : undefined}
            onChange={() => setFieldError(undefined)} disabled={restricted} required />
          {minimumError && <small className="workflow-error" role="alert" id="listing-minimum-error">{minimumError}</small>}
        </label>
      </div>
    </fieldset>
    {(applicableGrades.length > 0 || qualityFields.length > 0) && <fieldset className="detail-panel editor-panel" aria-labelledby="listing-specifications" disabled={restricted}>
      <h3 id="listing-specifications">Характеристики</h3>
      <div className="workflow-fields editor-basics" key={crop}>
        {applicableGrades.length > 0 && <label className="workflow-field editor-grade">Класс
          <select name="grade" value={grade} onChange={event => setGrade(event.target.value)}>
            <option value="">Не указан</option>
            {applicableGrades.map((grade) => <option key={grade} value={grade}>{grade} класс</option>)}
          </select>
        </label>}
        {qualityFields.map(({ key, label, unit, min, max, decimals }) => <label className="workflow-field" key={key}>
          {unit ? `${label}, ${unit}` : label}
          <input type="number" name={key} min={min} max={max} step={10 ** -decimals}
            defaultValue={listing?.crop === crop ? listing.grainQuality?.[key] : undefined} />
        </label>)}
      </div>
    </fieldset>}
    <fieldset className="detail-panel editor-panel" aria-labelledby="listing-place" disabled={restricted}>
      <h3 id="listing-place">{type === 'sell' ? 'Место хранения' : 'Место приёмки'}</h3>
      <div className="workflow-fields">
        {!restricted && places.length > 0 && <label className="workflow-field field-wide">Адрес из моих объявлений
          <select value={placeId} onChange={(event) => {
            const choice = places.find((entry) => entry.id === event.target.value)
            setPlaceId(event.target.value)
            if (choice) {
              setFieldError(undefined)
              setRegion(choice.region)
              setAddress(choice.location.address)
              setLatitude(String(choice.location.latitude))
              setLongitude(String(choice.location.longitude))
            }
          }}>
            <option value="">Указать адрес вручную</option>
            {places.map((entry) => <option key={entry.id} value={entry.id}>{entry.location.address}</option>)}
          </select>
        </label>}
        <label className="workflow-field">Регион{!restricted && <span aria-hidden="true"> *</span>}
          <select name="region" value={region} onChange={(event) => { setRegion(event.target.value); setPlaceId('') }} required>
            <option value="">Выберите регион</option>{regions.map((entry) => <option key={entry}>{entry}</option>)}
          </select>
        </label>
        <label className="workflow-field">{type === 'sell' ? 'Адрес склада' : 'Адрес места приемки'}{!restricted && <span aria-hidden="true"> *</span>}
          <input name="address" value={address} onChange={(event) => { setAddress(event.target.value); setPlaceId(''); setFieldError(undefined) }}
            aria-invalid={!!addressError} aria-describedby={addressError ? 'listing-address-error' : undefined} maxLength={250} required />
          {addressError && <small className="workflow-error" role="alert" id="listing-address-error">{addressError}</small>}
        </label>
        <label className="workflow-field">Широта{!restricted && <span aria-hidden="true"> *</span>}
          <input name="latitude" type="number" step="any" min="-85" max="85" value={latitude} onChange={(event) => { setLatitude(event.target.value); setPlaceId('') }} required />
        </label>
        <label className="workflow-field">Долгота{!restricted && <span aria-hidden="true"> *</span>}
          <input name="longitude" type="number" step="any" min="-180" max="180" value={longitude} onChange={(event) => { setLongitude(event.target.value); setPlaceId('') }} required />
        </label>
      </div>
    </fieldset>
    <label className="workflow-field editor-description">Описание (необязательно)
      <textarea name="description" rows={4} maxLength={2000} defaultValue={listing?.description} />
    </label>
    {error && <p className="workflow-error" role="alert">{error}</p>}
    <div className="editor-actions">
      <button className="button account-outline" type="button" disabled={pending} onClick={() => onClose()}>Отмена</button>
      <button className="button button--green" type="submit" disabled={pending}>{listing ? 'Сохранить' : 'Опубликовать'}</button>
    </div>
  </form>
}
