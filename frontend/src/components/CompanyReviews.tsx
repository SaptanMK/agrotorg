import { useEffect, useState } from 'react'
import { readLocal, withStorageWrite, writeLocal } from '../data/browserStorage'
import { formatDate, formatNumber, moscowDate } from '../data/catalog'
import { Stars } from './CompanyDialogs'

type Review = { id: string; rating: number; text: string; date: string; volume?: number }

function readReviews(key: string): Review[] {
  const entries = readLocal(key)
  return Array.isArray(entries) ? entries.filter((entry: unknown): entry is Review => {
    const item = entry as Partial<Review> | null
    return typeof item?.id === 'string' && typeof item.rating === 'number' && item.rating >= 1 && item.rating <= 5
      && (item.volume === undefined || (typeof item.volume === 'number' && Number.isFinite(item.volume) && item.volume > 0))
      && typeof item.text === 'string' && typeof item.date === 'string' && Number.isFinite(Date.parse(item.date))
  }) : []
}

export function useCompanyReviews(companyId: string) {
  const key = `agrotorg:company-reviews:${companyId}`
  const [reviews, setReviews] = useState(() => readReviews(key))
  const rating = reviews.length ? reviews.reduce((sum, entry) => sum + entry.rating, 0) / reviews.length : 0

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === key || event.key === null) setReviews(readReviews(key))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  async function addReview(score: number, text: string, volume?: number) {
    return withStorageWrite(key, () => {
      const review = { id: crypto.randomUUID(), rating: score, text, volume, date: new Date().toISOString() }
      const updated = [review, ...readReviews(key)]
      if (!writeLocal(key, updated)) return false
      setReviews(updated)
      return true
    })
  }

  return { reviews, rating, addReview }
}

export function CompanyReviews({ reviews, rating, onReview }: {
  reviews: Review[]
  rating: number
  onReview?: () => void
}) {
  const [sort, setSort] = useState('date')
  const orderedReviews = sort === 'rating' ? [...reviews].sort((a, b) => b.rating - a.rating) : reviews

  return (
    <section id="company-reviews" className="detail-section">
      <h2>Отзывы</h2>
      <div className="company-reviews-overview">
        <div>
          {reviews.length > 0 ? (
            <>
              <div className="company-rating-inline"><strong>{rating.toFixed(1).replace('.', ',')}</strong><Stars rating={rating} /></div>
              <p>Оценок: {reviews.length}</p>
              <ul className="rating-bars">
                {[5, 4, 3, 2, 1].map((score) => {
                  const count = reviews.filter((review) => review.rating === score).length
                  return <li key={score}><Stars rating={score} /><meter min="0" max={reviews.length} value={count} aria-label={`Количество оценок ${score}`} /><span>{count}</span></li>
                })}
              </ul>
            </>
          ) : <p>У компании пока нет отзывов.</p>}
        </div>
        {onReview && <div className="review-invite">
          <p>Оцените взаимодействие с компанией</p>
          <button className="button button--primary" type="button" onClick={onReview}>Оставить отзыв</button>
        </div>}
      </div>
      {reviews.length > 0 && (
        <>
          <label className="review-sort">Сортировать по
            <select aria-label="Сортировка отзывов" value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="date">Дате</option><option value="rating">Рейтингу</option>
            </select>
          </label>
          <ul className="review-list">
            {orderedReviews.map((review) => (
              <li key={review.id} className="detail-panel">
                <div><Stars rating={review.rating} /><time dateTime={review.date}>{formatDate(moscowDate(review.date))}</time></div>
                <p>{review.text}</p>
                {review.volume !== undefined && <p>Объём по отзыву: {formatNumber(review.volume)} т</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
