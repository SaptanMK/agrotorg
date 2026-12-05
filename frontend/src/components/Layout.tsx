import userIcon from '../assets/figma/user.svg'
import { usePlatform } from '../features/platform/Platform'
import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import grainMark from '../assets/grain-mark.svg'
import greenGrainMark from '../assets/figma/grain-mark-green.svg'
import heartIcon from '../assets/figma/header-heart.svg'
import chevronIcon from '../assets/figma/chevron.svg'
import searchIcon from '../assets/figma/search.svg'
import wheatIcon from '../assets/figma/wheat.svg'
import { crops, type ListingType } from '../data/catalog'

function Brand({ green = false }: { green?: boolean }) {
  return (
    <Link className="brand" to="/" aria-label="Агроторг, главная">
      <img src={green ? greenGrainMark : grainMark} alt="" width="26" height="40" />
      <span>АГРОТОРГ</span>
    </Link>
  )
}

const navigation = [
  { label: 'Компании', to: '/companies' },
  { label: 'Каталог', to: '/catalog' },
  { label: 'Статьи', to: '/articles' },
  { label: 'Карта', to: '/catalog?view=map' },
  { label: 'Аналитика', to: '/analytics' },
]

export function Layout() {
  const { listings, participant } = usePlatform()
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [marketMenu, setMarketMenu] = useState<ListingType | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const header = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const mapView = new URLSearchParams(search).get('view') === 'map'
  const section = pathname === '/catalog' || pathname.startsWith('/listings/')
    ? (mapView ? '/catalog?view=map' : '/catalog') : '/' + pathname.split('/')[1]
  const closeMarket = () => setMarketMenu(null)

  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView()
      return
    }
    window.scrollTo(0, 0)
    document.getElementById('main-content')?.focus({ preventScroll: true })
  }, [pathname, hash])

  useEffect(() => {
    setMarketMenu(null)
    setSearchOpen(false)
    const title = document.querySelector('main h1')?.textContent
    document.title = pathname === '/' || !title ? 'Агроторг — площадка для торговли зерном' : `${title} · Агроторг`
  }, [pathname, search, participant?.id])

  useEffect(() => {
    if (!marketMenu && !searchOpen) return
    function dismiss(event: Event) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) {
        setMarketMenu(null)
        setSearchOpen(false)
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [marketMenu, searchOpen])

  return (
    <>
      <a href="#main-content" className="skip-link">К содержимому</a>
      <header ref={header} className="site-header" onClick={(event) => {
        if (event.target instanceof Element && event.target.closest('a')) {
          closeMarket()
          setSearchOpen(false)
        }
      }} onKeyDown={(event) => {
        if (event.key === 'Escape' && (marketMenu || searchOpen)) {
          closeMarket()
          setSearchOpen(false)
          trigger.current?.focus()
        }
      }}>
        <div className="header-inner wide">
          <Brand />
          <nav className="main-nav" aria-label="Основная навигация">
            {(['/catalog?type=sell', '/catalog?type=buy'] as const).map((href, index) => {
              const type = index === 0 ? 'sell' : 'buy'
              const label = type === 'sell' ? 'Предложение' : 'Спрос'
              const open = marketMenu === type
              return (
                <div key={type} className="market-nav-item">
                  <button type="button" aria-expanded={open} aria-controls={`menu-${type}`}
                    onClick={(event) => { trigger.current = event.currentTarget; setMarketMenu(open ? null : type); setSearchOpen(false) }}>
                    {label}<img src={chevronIcon} alt="" />
                  </button>
                  {open && (
                    <div id={`menu-${type}`} className="market-menu">
                      <div className="market-menu-category">
                        <Link to={href} onClick={closeMarket}><span><img src={wheatIcon} alt="" /></span>Зерновые культуры <b aria-hidden="true">›</b></Link>
                      </div>
                      <div>
                        <Link className="market-menu-all" to={href}>{type === 'sell' ? 'Все предложения' : 'Весь спрос'}</Link>
                        <div className="market-menu-crops">
                          {crops.map((crop) => (
                            <Link key={crop} onClick={closeMarket}
                              to={{ pathname: '/catalog', search: new URLSearchParams({ type, crop }).toString() }}>
                              {crop} <small>{listings.filter((listing) => listing.type === type && listing.crop === crop).length}</small>
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
            {navigation.map(({ label, to }) => <Link key={label} to={to} aria-current={section === to ? 'location' : undefined}>{label}</Link>)}
          </nav>
          <div className="header-tools">
            <button className="header-icon" type="button" aria-label="Поиск" aria-expanded={searchOpen} onClick={(event) => {
              trigger.current = event.currentTarget
              setSearchOpen(!searchOpen)
              closeMarket()
            }}><img src={searchIcon} alt="" /></button>
            <Link className="header-icon" to="/favorites" aria-label="Избранное" aria-current={section === '/favorites' ? 'page' : undefined}><img src={heartIcon} alt="" /></Link>
            <Link className="header-icon" to="/account" aria-label="Личный кабинет" aria-current={section === '/account' ? 'location' : undefined}>
              <img src={userIcon} alt="" />
            </Link>
            <Link className="button button--primary header-publish" to="/account?tab=listings&new=1">Разместить объявление</Link>
            {searchOpen && (
              <form className="header-search" onSubmit={(event) => {
                event.preventDefault()
                setSearchOpen(false)
                navigate({ pathname: '/catalog', search: query.trim() ? new URLSearchParams({ q: query.trim() }).toString() : '' })
              }}>
                <input type="search" aria-label="Поиск объявлений" placeholder="Культура, регион или компания"
                  value={query} onChange={(event) => setQuery(event.target.value)} autoFocus />
                <button type="submit" className="button button--green">Найти</button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="footer wide">
        <Brand green />
        <nav aria-label="Навигация в подвале">
          <Link to="/catalog?type=sell">Предложение</Link>
          <Link to="/catalog?type=buy">Спрос</Link>
          {navigation.map(({ label, to }) => <Link key={label} to={to}>{label}</Link>)}
          <Link to="/favorites">Избранное</Link>
          <Link to="/account">Личный кабинет</Link>
        </nav>
      </footer>
    </>
  )
}
