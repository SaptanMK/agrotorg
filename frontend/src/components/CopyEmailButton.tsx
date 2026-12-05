import { useState } from 'react'

export function CopyEmailButton({ email }: { email: string }) {
  const [status, setStatus] = useState('')

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(email)
      setStatus('Адрес скопирован')
    } catch {
      setStatus('Выделите адрес выше, чтобы скопировать его')
    }
  }

  return (
    <>
      <button type="button" className="button button--green" onClick={copyEmail}>Скопировать почту</button>
      {status && <p className="contact-status" role="status">{status}</p>}
    </>
  )
}
