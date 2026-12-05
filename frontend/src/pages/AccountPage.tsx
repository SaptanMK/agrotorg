import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router'
import { ApplicationDetails, applicationLabel } from '../components/ApplicationDetails'
import { CompanyContacts } from '../components/CompanyCard'
import { CompanyFactsDialog, Stars } from '../components/CompanyDialogs'
import { CompanyReviews, useCompanyReviews } from '../components/CompanyReviews'
import { AccountSubscription } from '../components/AccountSubscription'
import wheatIcon from '../assets/figma/wheat.svg'
import warehouseIcon from '../assets/figma/warehouse.svg'
import { ListingTypeBadge, ParticipantIdentity } from '../components/ListingCard'
import { ListingStatistics } from '../components/ListingStatistics'
import { ListingEditor } from '../components/ListingEditor'
import { availableTonnes, formatDate, moscowDate, formatNumber, listingTitle, newestFirst } from '../data/catalog'
import { groupCompanies, listingValues, type Company } from '../data/companies'
import { applicationsForParticipant } from '../features/applications/workflow'
import { usePlatform, type Participant } from '../features/platform/Platform'

const accountTabs = [
  ['listings', 'Мои объявления'], ['profile', 'Профиль'], ['subscription', 'Подписка'],
  ['security', 'Безопасность'], ['billing', 'Платежные данные'],
] as const

const activityTabs = [
  ['incoming', 'Входящие заявки'], ['outgoing', 'Исходящие заявки'], ['statistics', 'Статистика'],
] as const

function ProfileForm({ participant, focus, onClose }: {
  participant: Participant
  focus: string | null
  onClose: (saved: boolean) => void
}) {
  const { saveProfile } = usePlatform()
  const [message, setMessage] = useState('')
  const [missing, setMissing] = useState<string>()
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    const read = (key: string) => String(fields.get(key) ?? '').trim()
    const empty = ['name', 'email', 'contact', 'address'].find((name) => !read(name))
    setMissing(empty)
    setMessage('')
    if (empty) {
      const input = event.currentTarget.elements.namedItem(empty)
      if (input instanceof HTMLInputElement) input.focus()
      return
    }
    setPending(true)
    try {
      const saved = await saveProfile({ name: read('name'), email: read('email'), contactName: read('contact'), phone: read('phone'), description: read('description'),
        deliveryLocation: { address: read('address'), latitude: Number(read('latitude')), longitude: Number(read('longitude')) } })
      if (saved) onClose(true)
      else setMessage('Профиль не удалось сохранить. Проверьте доступ к хранилищу браузера и повторите попытку.')
    } finally {
      setPending(false)
    }
  }

  return <form className="detail-panel workflow-stack account-profile-form" onSubmit={submit} onInput={() => setMissing(undefined)}>
    <h2>Информация о компании</h2>
    <p>* Обязательные поля</p>
    <div className="workflow-fields">
      <label className="workflow-field">Название компании<span aria-hidden="true"> *</span><input name="name" aria-invalid={missing === 'name'} aria-describedby={missing === 'name' ? 'profile-name-error' : undefined} required maxLength={120} defaultValue={participant.name} autoFocus={focus !== 'email' && focus !== 'phone'} />{missing === 'name' && <small className="workflow-error" id="profile-name-error" role="alert">Заполните это поле.</small>}</label>
      <label className="workflow-field">Электронная почта<span aria-hidden="true"> *</span><input name="email" aria-invalid={missing === 'email'} aria-describedby={missing === 'email' ? 'profile-email-error' : undefined} type="email" required maxLength={150} defaultValue={participant.email} autoFocus={focus === 'email'} />{missing === 'email' && <small className="workflow-error" id="profile-email-error" role="alert">Заполните это поле.</small>}</label>
      <label className="workflow-field">Телефон<input name="phone" type="tel" maxLength={32} defaultValue={participant.phone} autoFocus={focus === 'phone'} /></label>
      <label className="workflow-field field-wide">Описание компании<textarea name="description" maxLength={1500} defaultValue={participant.description} /></label>
      <label className="workflow-field">Контактное лицо<span aria-hidden="true"> *</span><input name="contact" aria-invalid={missing === 'contact'} aria-describedby={missing === 'contact' ? 'profile-contact-error' : undefined} required maxLength={120} defaultValue={participant.contactName} />{missing === 'contact' && <small className="workflow-error" id="profile-contact-error" role="alert">Заполните это поле.</small>}</label>
    </div>
    <h2>Адрес доставки компании</h2>
    <p>Укажите адрес и координаты компании. Для продажи маршрут идет к этому адресу, для закупки – от него до места приемки.</p>
    <div className="workflow-fields">
      <label className="workflow-field">Адрес доставки<span aria-hidden="true"> *</span><input name="address" aria-invalid={missing === 'address'} aria-describedby={missing === 'address' ? 'profile-address-error' : undefined} required maxLength={250} defaultValue={participant.deliveryLocation?.address} />{missing === 'address' && <small className="workflow-error" id="profile-address-error" role="alert">Заполните это поле.</small>}</label>
      <label className="workflow-field">Широта<span aria-hidden="true"> *</span><input name="latitude" type="number" required step="any" min="-85" max="85" defaultValue={participant.deliveryLocation?.latitude} /></label>
      <label className="workflow-field">Долгота<span aria-hidden="true"> *</span><input name="longitude" type="number" required step="any" min="-180" max="180" defaultValue={participant.deliveryLocation?.longitude} /></label>
    </div>
    <div className="workflow-actions">
      <button className="button button--green" type="submit" disabled={pending}>Сохранить профиль</button>
      <button className="button button--secondary" type="button" disabled={pending} onClick={() => onClose(false)}>Отмена</button>
    </div>
    {message && <p role="status">{message}</p>}
  </form>
}

function CompanyPicker({ participants, value, onChange }: {
  participants: Participant[]
  value: string
  onChange: (id: string) => void
}) {
  return <label className="workflow-field">Компания
    <select value={value} required onChange={(event) => onChange(event.target.value)}>
      <option value="">Выберите компанию</option>
      {participants.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select>
  </label>
}

function AccountSignIn({ participants, onEntry, hint }: { participants: Participant[]; onEntry: (id: string) => void; hint: string }) {
  const [companyId, setCompanyId] = useState('')
  return <div className="page wide account-sign-in">
    <form className="account-sign-in-form" onSubmit={(event) => {
      event.preventDefault()
      if (companyId) onEntry(companyId)
    }}>
      <h1>Вход в личный кабинет</h1>
      <div className="detail-panel account-sign-in-panel">
        <p>{hint}</p>
        <CompanyPicker participants={participants} value={companyId} onChange={setCompanyId} />
      </div>
      <button className="button button--green" type="submit" disabled={!companyId}>Войти</button>
    </form>
  </div>
}

function AccountProfile({ company }: { company: Company }) {
  const { participant, listings } = company
  const { reviews, rating } = useCompanyReviews(participant.id)
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const editing = params.get('edit') === '1'
  const [saved, setSaved] = useState(false)
  const [factsOpen, setFactsOpen] = useState(false)

  if (editing) return <ProfileForm participant={participant} focus={params.get('field')} onClose={(updated) => {
    setSaved(updated)
    const next = new URLSearchParams(params)
    next.set('tab', !updated && params.get('field') ? 'security' : 'profile')
    next.delete('edit')
    next.delete('field')
    setParams(next, { replace: true, state })
  }} />

  return <div className="account-profile">
    <header className="account-profile-heading">
      <div>
        <h2><ParticipantIdentity name={participant.name} /></h2>
        {!!reviews.length && <div className="company-rating-inline">
          <span>{rating.toFixed(1).replace('.', ',')}</span><Stars rating={rating} /><a href="#company-reviews">Отзывы</a>
        </div>}
      </div>
      <button type="button" className="button button--secondary" onClick={() => {
        const next = new URLSearchParams(params)
        next.set('edit', '1')
        setParams(next, { state })
      }}>Редактировать</button>
    </header>
    {saved && <p role="status">Профиль сохранён.</p>}
    <nav className="account-profile-nav" aria-label="Данные компании">
      <a href="#account-description">Описание</a>
      <a href="#account-details">Реквизиты</a>
      <a href="#company-reviews">Отзывы</a>
    </nav>
    <section id="account-description" className="detail-panel company-description">
      <h2>О компании</h2>
      <p>{participant.description || (listings.length ? `Объявления по культурам: ${listingValues(listings, 'crop')}.` : 'У компании пока нет опубликованных объявлений.')}</p>
    </section>
    <section className="detail-section">
      <h2>Контакты</h2>
      <CompanyContacts company={company} />
    </section>
    <section id="account-details" className="detail-section">
      <h2>Реквизиты</h2>
      <dl className="company-requisites">
        <div><dt>Название</dt><dd>{participant.name}</dd></div>
        <div><dt>Адрес доставки компании</dt><dd>{participant.deliveryLocation?.address}</dd></div>
        <div><dt>Регионы объявлений</dt><dd>{listingValues(listings, 'region') || '—'}</dd></div>
      </dl>
    </section>
    <section className="detail-section company-facts-summary">
      <h2>Деловая информация</h2>
      <button type="button" className="button button--secondary" onClick={() => setFactsOpen(true)}>Посмотреть сведения</button>
    </section>
    <CompanyReviews reviews={reviews} rating={rating} />
    {factsOpen && <CompanyFactsDialog close={() => setFactsOpen(false)} />}
  </div>
}

function MyListings() {
  const { ownedListings, setArchived, applications, removeArchived } = usePlatform()
  const [confirmId, setConfirmId] = useState<string>()
  const [params, setParams] = useSearchParams()
  const [editor, setEditor] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<string>()

  const creating = params.get('new') === '1'
  const activeEditor = creating ? '' : editor

  if (activeEditor !== null) return <ListingEditor key={activeEditor} listing={ownedListings.find((item) => item.id === activeEditor)}
    onClose={(saved) => {
      setEditor(null)
      if (creating) setParams({ tab: 'listings' }, { replace: true })
      if (saved) setMessage(activeEditor ? 'Изменения сохранены.' : 'Объявление опубликовано.')
    }} />

  const sorted = [...ownedListings].sort(newestFirst)
  return <section className="account-section owned-listings">
    <h2>Все объявления</h2>
    <button className="button button--green" onClick={() => { setMessage(''); setParams({ tab: 'listings', new: '1' }) }} type="button">Новое объявление</button>
    {message && <p role="status">{message}</p>}
    {sorted.length ? <ul className="owned-list">{sorted.map((listing, i) => (
      <li key={listing.id}>
        {sorted[i - 1]?.publishedOn !== listing.publishedOn && <time dateTime={listing.publishedOn}>{formatDate(listing.publishedOn)}</time>}
        <article className="listing-card owned-card" aria-label={listingTitle(listing)}>
          <div className="owned-info">
            <div className="listing-primary">
              <span className="listing-crop-icon"><img src={wheatIcon} alt="" /></span>
              <div><h3>{listing.archived ? listingTitle(listing) : <Link to={`/listings/${listing.id}`}>{listingTitle(listing)}</Link>}</h3>
                <strong>{formatNumber(listing.pricePerTonne)} ₽/т</strong></div>
            </div>
            <div className="owned-location"><ListingTypeBadge type={listing.type} />
              <p className="listing-region"><img src={warehouseIcon} alt="" />{listing.region}</p></div>
            <ul className="listing-specs">
              {listing.grade && <li>Класс продукта: {listing.grade}</li>}
              <li>Объем: {formatNumber(listing.volumeTonnes)} т</li>
              <li>Доступно: {formatNumber(availableTonnes(listing))} т</li>
              {listing.minimumTonnes && <li>Минимальная партия: {formatNumber(listing.minimumTonnes)} т</li>}
              <li>{listing.archived ? 'Снято с публикации' : 'Опубликовано'}</li>
            </ul>
          </div>
          <div className="owned-actions">
            <button className="button account-outline" type="button" onClick={() => setEditor(listing.id)}>Редактировать</button>
            <button className="button account-outline" type="button" disabled={pending !== undefined} onClick={async () => {
              setPending(listing.id)
              try {
                const saved = await setArchived(listing.id, !listing.archived)
                setMessage(saved ? (listing.archived ? 'Объявление опубликовано.' : 'Объявление снято с публикации.') : 'Статус не удалось изменить. Проверьте доступ к хранилищу браузера.')
              } finally { setPending(undefined) }
            }}>{listing.archived ? 'Опубликовать снова' : 'Снять с публикации'}</button>
            {listing.archived && (applications.some(entry => entry.listing.id === listing.id)
              ? <small>Объявление сохранено в истории заявок.</small>
              : confirmId === listing.id ? <div className="workflow-stack">
                <p>Удалить объявление из кабинета без возможности восстановления?</p>
                <button type="button" className="button account-outline" disabled={!!pending} onClick={async () => {
                  setPending(listing.id)
                  try {
                    const removed = await removeArchived(listing.id)
                    setMessage(removed ? 'Объявление удалено.' : 'Удаление недоступно. Проверьте статус, историю заявок и доступ к хранилищу браузера.')
                    setConfirmId(undefined)
                  } finally { setPending(undefined) }
                }}>Подтвердить удаление</button>
                <button type="button" className="reset-button" disabled={!!pending} onClick={() => setConfirmId(undefined)}>Отмена</button>
              </div> : <button className="button account-outline" type="button" disabled={!!pending} onClick={() => setConfirmId(listing.id)}>Удалить</button>)}
          </div>
        </article>
      </li>
    ))}</ul> : <p>У компании пока нет объявлений.</p>}
  </section>
}

export function AccountPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const { participant, participants, selectParticipant, applications, publishedListings } = usePlatform()
  const tab = [...accountTabs, ...activityTabs].find(([key]) => key === params.get('tab'))?.[0] ?? 'profile'
  const returnListing = publishedListings.find((listing) => listing.id === params.get('listing'))
  const inbox = applicationsForParticipant(applications, participant?.id ?? '')
  const list = tab === 'outgoing' ? inbox.outgoing : inbox.incoming
  const selectedId = params.get('application')
  const selected = list.find((entry) => entry.id === selectedId)
  const showApplications = tab === 'incoming' || tab === 'outgoing'
  const reviewCompany = participants.find(company => company.id === params.get('review'))
  if (!participant) return <AccountSignIn participants={participants} onEntry={id => {
    selectParticipant(id)
    if (reviewCompany) navigate('/companies/' + reviewCompany.id + '#company-reviews')
  }}
    hint={reviewCompany ? 'Выберите компанию, от имени которой хотите оставить отзыв.' : params.get('new') === '1' ? 'Выберите компанию, от имени которой хотите разместить объявление.'
      : params.get('purpose') === 'delivery' ? 'Выберите компанию, чтобы построить маршрут до её адреса.' : returnListing ? 'Выберите компанию, от имени которой хотите отправить заявку.' : 'Выберите компанию, чтобы открыть её кабинет.'} />

  const company = groupCompanies(publishedListings.filter((listing) => listing.participant.id === participant.id), [participant])[0]
  return <div className="page wide account-page">
    <nav className="breadcrumbs" aria-label="Хлебные крошки"><Link to="/">Главная</Link><span aria-hidden="true">–</span>
      <span aria-current="page">Личный кабинет</span></nav>
    <h1 className="catalog-title">Личный кабинет</h1>
    <div className={showApplications || tab === 'statistics' || (tab === 'listings' && !params.has('new')) ? 'account-layout account-layout--work' : 'account-layout'}>
      <aside className="account-sidebar">
        <nav className="detail-panel account-nav" aria-label="Разделы личного кабинета">
          {accountTabs.map(([key, label]) => <Link key={key} aria-current={tab === key ? 'page' : undefined}
            to={`/account?tab=${key}`}>{label}</Link>)}
        </nav>
        <nav className="account-tools" aria-label="Избранное, заявки и статистика">
          <Link to="/favorites">Избранное</Link>
          {activityTabs.map(([key, label]) => <Link key={key} aria-current={tab === key ? 'page' : undefined}
            to={`/account?tab=${key}`}>{label}</Link>)}
        </nav>
        <div className="account-switch">
          <CompanyPicker participants={participants} value={participant.id} onChange={(id) => {
            selectParticipant(id)
            if (selectedId) setParams({ tab }, { replace: true })
          }} />
          <button className="reset-button" type="button" onClick={() => selectParticipant('')}>Выйти из кабинета</button>
        </div>
      </aside>
      <div className="account-content">
        {returnListing && <Link className="button button--primary" to={{ pathname: `/listings/${returnListing.id}`, search: state?.listingReturn?.search ?? '' }}
          state={{ ...state?.listingReturn?.origin, delivery: state?.listingReturn?.delivery }}>Вернуться к объявлению</Link>}
        {tab === 'listings' ? <MyListings key={participant.id} /> : tab === 'statistics' ? <ListingStatistics key={participant.id} />
          : tab === 'subscription' || tab === 'billing' ? <AccountSubscription key={participant.id} companyId={participant.id} billing={tab === 'billing'} />
          : tab === 'security' ? <section className="detail-panel account-security">
            <h2>Безопасность</h2>
            <dl>
              <div><dt>Email</dt><dd>{participant.email}</dd><dd><Link to="/account?tab=profile&edit=1&field=email">Изменить почту</Link></dd></div>
              <div><dt>Пароль</dt><dd>Вход по выбору компании</dd></div>
              <div><dt>Телефон</dt><dd>{participant.phone || 'Не указан'}</dd><dd><Link to="/account?tab=profile&edit=1&field=phone">Изменить телефон</Link></dd></div>
            </dl>
          </section>
          : showApplications && selected ? <>
            <Link className="map-text-link account-back" to={`/account?tab=${tab}`}>
              {tab === 'outgoing' ? '← Все исходящие заявки' : '← Все входящие заявки'}
            </Link>
            <ApplicationDetails key={`${participant.id}:${selected.id}`} application={selected} />
          </> : showApplications ?
          <section className="workflow-panel workflow-stack">
            <h2>{tab === 'outgoing' ? 'Исходящие заявки' : 'Входящие заявки'}</h2>
            {list.length ? <div className="workflow-table-wrap"><table className="workflow-table">
              <thead><tr><th>Объявление</th><th>Дата</th><th>Запрошено</th><th>Статус</th></tr></thead>
              <tbody>{list.map((entry) => <tr key={entry.id}>
                <td><Link to={`/account?tab=${tab}&application=${entry.id}`}>{entry.listing.crop} · {entry.listing.region}</Link></td>
                <td>{formatDate(moscowDate(entry.submittedAt))}</td>
                <td>{formatNumber(entry.requested.volumeTonnes)} т</td>
                <td>{applicationLabel(entry)}</td>
              </tr>)}</tbody>
            </table></div> : <div className="account-empty">
              <p>{tab === 'outgoing' ? 'Вы пока не отправляли заявки. Откройте подходящее объявление, чтобы связаться с его автором.' : 'Здесь появятся заявки, когда другие участники откликнутся на ваши объявления.'}</p>
              <Link className="button button--secondary" to={tab === 'outgoing' ? '/catalog' : '/account?tab=listings'}>
                {tab === 'outgoing' ? 'Перейти в каталог' : 'Посмотреть свои объявления'}
              </Link>
            </div>}
          </section>
         : <AccountProfile key={participant.id} company={company} />}
      </div>
    </div>
  </div>
}
