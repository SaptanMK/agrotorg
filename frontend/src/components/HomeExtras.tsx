import { Link } from 'react-router'
import { useState } from 'react'
import field from '../assets/fields.webp'
import paperPlane from '../assets/figma/home/promo-telegram.png'
import alerts from '../assets/figma/home/promo-alerts.png'
import cropsIcon from '../assets/figma/home/promo-crops.png'
import { articles } from '../data/articles'
import { formatDate } from '../data/catalog'

const slides = [
  { lines: ['Эффективный способ', 'купить и продать зерно'], subtitle: 'Найдите надёжных партнёров для торговли зерном', link: '/catalog', action: 'Перейти в каталог' },
  { lines: ['Найдите предложения', 'в нужном регионе'], subtitle: 'Смотрите объявления о покупке и продаже зерна на карте', link: '/catalog?view=map', action: 'Открыть карту' },
  { lines: ['Найдите партнёра', 'для поставки зерна'], subtitle: 'Посмотрите компании и их объявления', link: '/companies', action: 'Посмотреть компании' },
]

export function HeroCarousel() {
  const [active, setActive] = useState(0)
  const current = slides[active]
  const step = (change: number) => setActive((active + change + slides.length) % slides.length)

  return (
    <section className="hero wide" aria-roledescription="карусель" aria-label="Возможности Агроторга">
      <img className="hero-image" src={field} alt="" fetchPriority="high" />
      <div className="hero-content" aria-live="polite">
        <h1>{current.lines[0]}<br />{current.lines[1]}</h1>
        <p>{current.subtitle}</p>
        <Link className="button button--primary" to={current.link}>{current.action}</Link>
      </div>
      <button type="button" className="hero-arrow hero-arrow--prev" aria-label="Предыдущий слайд" onClick={() => step(-1)}>‹</button>
      <button type="button" className="hero-arrow hero-arrow--next" aria-label="Следующий слайд" onClick={() => step(1)}>›</button>
      <div className="hero-dots" role="group" aria-label="Слайды">
        {slides.map((item, index) => (
          <button key={item.link} type="button" onClick={() => setActive(index)} aria-pressed={index === active}
            aria-label={`Слайд ${index + 1}`}><span /></button>
        ))}
      </div>
    </section>
  )
}

export function ArticleTile({ article, heading: Heading = 'h3' }: { article: typeof articles[number]; heading?: 'h2' | 'h3' }) {
  return (
    <li className="article-tile">
      <Link to={`/articles/${article.id}`}>
        <img src={article.image} alt="" loading="lazy" />
        <time dateTime={article.date}>{formatDate(article.date)}</time>
        <Heading>{article.title}</Heading>
        <p>{article.description}</p>
      </Link>
    </li>
  )
}

export function HomeExtras() {
  return (
    <div className="home-width home-extras">
      <section className="catalog-promo" aria-labelledby="catalog-promo-title">
        <h2 id="catalog-promo-title">Поиск зерна<br />и партнёров</h2>
        <img className="catalog-promo-illustration" src={paperPlane} alt="" loading="lazy" />
        <Link className="catalog-promo-card" to="/catalog">
          <img src={alerts} alt="" width="48" height="48" loading="lazy" />
          <div><strong>Каталог объявлений</strong><p>Подберите партию по культуре, объёму и региону</p></div>
          <span aria-hidden="true">›</span>
        </Link>
        <Link className="catalog-promo-card" to="/favorites">
          <img src={cropsIcon} alt="" width="48" height="48" loading="lazy" />
          <div><strong>Избранное</strong><p>Вернитесь к сохранённым объявлениям и компаниям</p></div>
          <span aria-hidden="true">›</span>
        </Link>
      </section>
      <section className="home-articles" aria-labelledby="home-articles-title">
        <header>
          <h2 id="home-articles-title">Статьи</h2>
          <Link className="article-index-link" to="/articles">Все статьи</Link>
        </header>
        <ul className="article-strip">{articles.map((article) => <ArticleTile key={article.id} article={article} />)}</ul>
      </section>
    </div>
  )
}
