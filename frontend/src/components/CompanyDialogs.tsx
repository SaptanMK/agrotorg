import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import closeIcon from '../assets/figma/close.svg'
import filledStar from '../assets/figma/star-filled.svg'
import outlineStar from '../assets/figma/star-outline.svg'

function CompanyDialog({
  title, close, children, variant = '',
}: { title: string; close: () => void; children: ReactNode; variant?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const popup = dialog.current
    popup?.showModal()
    return () => popup?.close()
  }, [])

  return (
    <dialog ref={dialog} className={`company-dialog ${variant}`} aria-labelledby="company-dialog-title"
      onCancel={(event) => { event.preventDefault(); close() }}
      onClick={(event) => { if (event.target === event.currentTarget) close() }}>
      <div className="company-dialog-body">
        <button className="dialog-close" type="button" aria-label="Закрыть" onClick={close}><img src={closeIcon} alt="" /></button>
        <h2 id="company-dialog-title">{title}</h2>
        {children}
      </div>
    </dialog>
  )
}

function StarImage({ filled }: { filled: boolean }) {
  return <img className={filled ? undefined : 'star-muted'} src={filled ? filledStar : outlineStar} alt="" />
}

export function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" role="img" aria-label={`Оценка ${rating} из 5`}>
      {[1, 2, 3, 4, 5].map((value) => <StarImage key={value} filled={value <= Math.round(rating)} />)}
    </span>
  )
}

export function ReviewDialog({
  onSubmit, close,
}: { onSubmit: (rating: number, message: string, volume?: number) => Promise<boolean>; close: () => void }) {
  const [rating, setRating] = useState(0)
  const [message, setMessage] = useState('')
  const [volume, setVolume] = useState('')
  const [sent, setSent] = useState(false)
  const [saveError, setSaveError] = useState(false)

  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || rating === 0 || !message.trim()) return
    setPending(true)
    try {
      const saved = await onSubmit(rating, message.trim(), volume ? Number(volume) : undefined)
      setSent(saved)
      setSaveError(!saved)
    } finally { setPending(false) }
  }

  if (sent) {
    return (
      <CompanyDialog title="Отзыв сохранён" close={close} variant="review-sent">
        <p>Отзыв появился в карточке компании в этом браузере.</p>
      </CompanyDialog>
    )
  }

  return (
    <CompanyDialog title="Написать отзыв" close={close} variant="review-dialog">
      <form onSubmit={submit}>
        <fieldset className="review-rating" aria-label="Оценка">
          <span aria-hidden="true">1,0</span>
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value}>
              <input type="radio" name="rating" value={value} aria-label={`${value} из 5`} checked={rating === value} onChange={() => setRating(value)} required />
              <StarImage filled={value <= rating} />
            </label>
          ))}
          <span aria-hidden="true">5,0</span>
        </fieldset>
        <textarea aria-label="Текст отзыва" placeholder="Введите сообщение здесь" maxLength={3000}
          value={message} onChange={(event) => setMessage(event.target.value)} required />
        <label className="workflow-field">Объём зерна, т (необязательно)
          <input type="number" min="0.001" step="0.001" max="10000000"
            value={volume} onChange={(event) => setVolume(event.target.value)} />
        </label>
        {saveError && <p role="alert">Не удалось сохранить отзыв. Проверьте доступ к хранилищу браузера.</p>}
        <button className="button button--secondary" type="submit" disabled={pending || !rating || !message.trim()}>Отправить</button>
      </form>
    </CompanyDialog>
  )
}

export function CompanyFactsDialog({ close }: { close: () => void }) {
  return (
    <CompanyDialog title="Деловая информация" close={close} variant="company-facts-dialog">
      <p>Пока нет подтверждённых сведений о сроке работы компании, её финансах и судебных делах.</p>
    </CompanyDialog>
  )
}
