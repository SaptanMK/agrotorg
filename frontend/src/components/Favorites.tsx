import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { usePlatform } from '../features/platform/Platform'
import heart from '../assets/figma/favorite-outline.svg'
import { readLocal, withStorageWrite, writeLocal } from '../data/browserStorage'

type FavoriteKind = 'listings' | 'companies'
type FavoriteItems = Record<FavoriteKind, string[]>
const guestKey = 'agrotorg:favorites'

function readFavorites(key: string): FavoriteItems {
  const stored = readLocal(key) as Partial<FavoriteItems> | null
  return {
    listings: Array.isArray(stored?.listings) ? stored.listings.filter((id) => typeof id === 'string') : [],
    companies: Array.isArray(stored?.companies) ? stored.companies.filter((id) => typeof id === 'string') : [],
  }
}

const Favorites = createContext<{
  items: FavoriteItems
  toggle: (kind: FavoriteKind, id: string) => void
} | null>(null)

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { participant } = usePlatform()
  const key = participant ? `${guestKey}:${participant.id}` : guestKey
  const [saved, setSaved] = useState(() => ({ key, items: readFavorites(key) }))
  const [saveError, setSaveError] = useState(false)
  const items = saved.key === key ? saved.items : readFavorites(key)

  useEffect(() => {
    const refresh = () => setSaved({ key, items: readFavorites(key) })
    refresh()
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) refresh()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [key])

  function toggle(kind: FavoriteKind, id: string) {
    void withStorageWrite(key, () => {
      const current = readFavorites(key)
      const previous = current[kind]
      const updated = {
        ...current,
        [kind]: previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
      }
      const persisted = writeLocal(key, updated)
      setSaveError(!persisted)
      if (persisted) setSaved({ key, items: updated })
    })
  }

  return <Favorites.Provider value={{ items, toggle }}>
    {saveError && <p className="workflow-error" role="alert">Не удалось сохранить избранное. Проверьте доступ к хранилищу браузера.</p>}
    {children}
  </Favorites.Provider>
}

export function useFavorites() {
  const favorites = useContext(Favorites)
  if (!favorites) throw new Error('Контекст избранного недоступен')
  return favorites
}

export function FavoriteButton({ kind, id, name }: { kind: FavoriteKind; id: string; name: string }) {
  const { items, toggle } = useFavorites()
  const saved = items[kind].includes(id)
  return (
    <button
      className="favorite-button"
      type="button"
      aria-pressed={saved}
      aria-label={`Избранное: ${name}`}
      title={saved ? 'Убрать из избранного' : 'Добавить в избранное'}
      onClick={() => toggle(kind, id)}
    >
      <img src={heart} alt="" />
    </button>
  )
}
