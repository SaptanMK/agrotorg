import { Link, useParams } from 'react-router'
import { ArticleTile } from '../components/HomeExtras'
import { articles } from '../data/articles'
import { formatDate } from '../data/catalog'
import { NotFoundPage } from './ListingPage'

export function ArticlesPage() {
  return (
    <div className="page wide">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/">Главная</Link><span aria-hidden="true">–</span><span aria-current="page">Статьи</span>
      </nav>
      <h1 className="catalog-title">Статьи</h1>
      <ul className="article-grid">{articles.map((article) => <ArticleTile key={article.id} article={article} heading="h2" />)}</ul>
    </div>
  )
}

export function ArticlePage() {
  const { id } = useParams()
  const article = articles.find((entry) => entry.id === id)
  if (!article) return <NotFoundPage />

  return (
    <article className="page home-width article-page">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/">Главная</Link><span aria-hidden="true">–</span><Link to="/articles">Статьи</Link>
        <span aria-hidden="true">–</span><span aria-current="page">{article.title}</span>
      </nav>
      <h1 className="catalog-title">{article.title}</h1>
      <time dateTime={article.date}>{formatDate(article.date)}</time>
      <img className="article-cover" src={article.image} alt="" />
      {article.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      <Link className="button button--green" to={article.link}>{article.action}</Link>
    </article>
  )
}
