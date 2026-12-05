import { useState, type ReactNode } from 'react'

const pageSize = 4

export type PageRange = { first: number; count: number }

function pageNumbers(total: number, first: number, end: number) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1)

  const start = Math.min(Math.max(2, end - 1), total - 3)
  return [...new Set([1, first, start, start + 1, start + 2, total])].sort((a, b) => a - b)
}

export function PaginatedResults({ items, listClass, pagination }: {
  items: ReactNode[]
  listClass: string
  pagination?: { range: PageRange; onChange: (range: PageRange) => void }
}) {
  const [localRange, setLocalRange] = useState<PageRange>({ first: 1, count: 1 })
  const range = pagination?.range ?? localRange
  const setRange = pagination?.onChange ?? setLocalRange
  const pages = Math.max(1, Math.ceil(items.length / pageSize))
  const page = Math.min(range.first, pages)
  const end = Math.min(page + range.count - 1, pages)
  const numbers = pageNumbers(pages, page, end)

  function openPage(first: number) {
    setRange({ first, count: 1 })
  }

  return (
    <>
      <ul className={listClass}>
        {items.slice((page - 1) * pageSize, end * pageSize)}
      </ul>
      {pages > 1 && (
        <div className="pagination">
          <nav aria-label="Страницы результатов">
            {page > 1 && <button type="button" onClick={() => openPage(page - 1)}>Назад</button>}
            {numbers.map((number, index) => (
              <span key={number} className="pagination-item">
                {index > 0 && number - numbers[index - 1] > 1 && <span aria-hidden="true">…</span>}
                <button type="button" aria-current={page === number ? 'page' : undefined}
                  aria-label={`Страница ${number}`} onClick={() => openPage(number)}>{number}</button>
              </span>
            ))}
            {end < pages && <button type="button" onClick={() => openPage(end + 1)}>Вперёд <span aria-hidden="true">›</span></button>}
          </nav>
          {end < pages && (
            <button className="button button--secondary" type="button"
              onClick={() => setRange({ first: page, count: end - page + 2 })}>Показать ещё</button>
          )}
        </div>
      )}
    </>
  )
}
