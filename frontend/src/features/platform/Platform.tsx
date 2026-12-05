import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { isRecord, readLocal, writeLocal } from '../../data/browserStorage'
import { listings, moscowDate, type Listing } from '../../data/catalog'
import { normalizeGrainQuality } from '../../data/grainQuality'
import { createBrowserApplicationRepository, withPlatformWrite } from '../applications/repository'
import { companyDestination } from '../delivery/delivery'
import { remainingTonnes, termsTotalKopeks, type Application, type ApplicationAction, type SubmitApplication } from '../applications/workflow'

const storageKey = 'agrotorg:catalog-and-profiles'
const accountKey = 'agrotorg:participant'
const viewsKey = 'agrotorg:listing-views'
const contactsKey = 'agrotorg:listing-contact-opens'
type ListingViews = Record<string, Record<string, number>>

function readCounts(key: string): ListingViews {
  const stored = readLocal(key)
  if (!isRecord(stored)) return {}
  const views: ListingViews = {}
  for (const [id, days] of Object.entries(stored)) {
    if (!isRecord(days)) continue
    views[id] = Object.fromEntries(Object.entries(days).filter((entry): entry is [string, number] => {
      const [day, count] = entry
      return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))
        && typeof count === 'number' && Number.isSafeInteger(count) && count >= 0
    }))
  }
  return views
}

export type Participant = Listing['participant']
export type ListingDraft = Omit<Listing, 'id' | 'publishedOn' | 'participant' | 'availableTonnes'>

interface StoredCatalog {
  edits: Record<string, Listing>
  profiles: Record<string, Participant>
  deleted: Record<string, boolean>
  archived: Record<string, boolean>
  publications: Listing[]
}

const initialCatalog: StoredCatalog = { edits: {}, profiles: {}, archived: {}, deleted: {}, publications: [] }
const seedIds = new Set(listings.map((listing) => listing.id))
const baseParticipants = new Map<string, Participant>()
for (const { participant, location } of listings) {
  if (!baseParticipants.has(participant.id)) baseParticipants.set(participant.id, { ...participant, deliveryLocation: location })
}

function validLocation(value: unknown): value is Listing['location'] {
  return isRecord(value) && typeof value.address === 'string' && !!value.address.trim()
    && typeof value.latitude === 'number' && Math.abs(value.latitude) <= 85
    && typeof value.longitude === 'number' && Math.abs(value.longitude) <= 180
}

function profileFor(data: StoredCatalog, id: string) {
  const base = baseParticipants.get(id)
  if (!base) return undefined
  const saved = data.profiles[id]
  return { ...base, ...saved, deliveryLocation: validLocation(saved?.deliveryLocation) ? saved.deliveryLocation : base.deliveryLocation }
}

function isParticipant(value: unknown): value is Participant {
  return isRecord(value) && typeof value.id === 'string' && baseParticipants.has(value.id)
    && (value.description === undefined || typeof value.description === 'string')
    && (value.phone === undefined || typeof value.phone === 'string')
    && [value.name, value.contactName, value.email].every((field) => typeof field === 'string' && field.trim().length > 0)
}

function isStoredListing(value: unknown): value is Listing {
  if (!isRecord(value) || !isParticipant(value.participant) || !isRecord(value.location)) return false
  const { type, location, pricePerTonne, volumeTonnes, minimumTonnes } = value
  return (type === 'buy' || type === 'sell') && typeof value.id === 'string' && value.id.length > 0
    && typeof value.crop === 'string' && typeof value.region === 'string'
    && (typeof value.grade === 'string' || value.grade === null)
    && (value.description === undefined || typeof value.description === 'string')
    && typeof value.publishedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.publishedOn)
    && Number.isFinite(Date.parse(value.publishedOn))
    && typeof volumeTonnes === 'number' && Number.isFinite(volumeTonnes) && volumeTonnes > 0
    && typeof pricePerTonne === 'number' && Number.isFinite(pricePerTonne) && pricePerTonne > 0
    && (minimumTonnes === undefined || (typeof minimumTonnes === 'number' && minimumTonnes > 0 && minimumTonnes <= volumeTonnes))
    && typeof location.address === 'string' && typeof location.latitude === 'number' && Math.abs(location.latitude) <= 85
    && typeof location.longitude === 'number' && Math.abs(location.longitude) <= 180
}

function readCatalog(): StoredCatalog {
  const stored = readLocal(storageKey)
  if (!isRecord(stored)) return initialCatalog
  const result: StoredCatalog = { edits: {}, profiles: {}, archived: {}, deleted: {}, publications: [] }
  if (isRecord(stored.edits)) for (const [id, item] of Object.entries(stored.edits)) {
    if (isStoredListing(item) && item.id === id) {
      result.edits[id] = { ...item, grainQuality: normalizeGrainQuality(item.crop, item.grainQuality) }
    }
  }
  if (isRecord(stored.profiles)) for (const [id, profile] of Object.entries(stored.profiles)) {
    if (isParticipant(profile) && profile.id === id) result.profiles[id] = profile
  }
  if (isRecord(stored.archived)) for (const [id, archived] of Object.entries(stored.archived)) {
    if (archived === true) result.archived[id] = true
  }
  if (isRecord(stored.deleted)) for (const [id, deleted] of Object.entries(stored.deleted)) {
    if (deleted === true) result.deleted[id] = true
  }
  if (Array.isArray(stored.publications)) result.publications = stored.publications.filter(isStoredListing)
  const recordedIds = new Set(result.publications.map((listing) => listing.id))
  // Legacy local listings have a publication date but no saved snapshot.
  for (const listing of Object.values(result.edits)) {
    if (!seedIds.has(listing.id) && !recordedIds.has(listing.id)) result.publications.push(listing)
  }
  return result
}

function selectedParticipant() {
  try {
    return sessionStorage.getItem(accountKey) ?? String(readLocal(accountKey) ?? '')
  } catch {
    return String(readLocal(accountKey) ?? '')
  }
}

function collectCatalog(data: StoredCatalog) {
  const rows = new Map(listings.map((listing) => [listing.id, listing]))
  for (const listing of Object.values(data.edits)) rows.set(listing.id, listing)
  return [...rows.values()].filter(listing => !data.deleted[listing.id]).map((listing) => ({
    ...listing, participant: profileFor(data, listing.participant.id) ?? listing.participant,
  }))
}

function openCatalog(data: StoredCatalog) {
  return collectCatalog(data).filter((listing) => !data.archived[listing.id])
}

type ApplicationInput = Pick<SubmitApplication, 'listingId' | 'volumeTonnes' | 'deliveryDestinationId'>
  & { expectedPricePerTonne: number }
type ActionInput = ApplicationAction extends infer Action
  ? Action extends ApplicationAction ? Omit<Action, 'actorId' | 'at'> : never : never

interface Platform {
  applications: Application[]
  views: ListingViews
  contacts: ListingViews
  recordContact: (listing: Listing) => void
  recordView: (listing: Listing) => void
  listings: Listing[]
  publications: Listing[]
  publishedListings: Listing[]
  ownedListings: (Listing & { archived: boolean })[]
  participants: Participant[]
  participant: Participant | undefined
  selectParticipant: (id: string) => void
  saveProfile: (fields: Omit<Participant, 'id'>) => Promise<boolean>
  saveListing: (draft: ListingDraft, id?: string) => Promise<string | null>
  removeArchived: (id: string) => Promise<boolean>
  setArchived: (id: string, archived: boolean) => Promise<boolean>
  submit: (input: ApplicationInput) => ReturnType<ReturnType<typeof createBrowserApplicationRepository>['submit']>
  update: (id: string, action: ActionInput) => ReturnType<ReturnType<typeof createBrowserApplicationRepository>['update']>
}

const Context = createContext<Platform | null>(null)

export function PlatformProvider({ children }: { children: ReactNode }) {
  const [participantId, setParticipantId] = useState(selectedParticipant)
  const [catalog, setCatalog] = useState(readCatalog)
  const [repository] = useState(() => createBrowserApplicationRepository(() => openCatalog(readCatalog()), (id) => companyDestination(id, profileFor(readCatalog(), id)?.deliveryLocation)))
  const [applications, setApplications] = useState(repository.all)
  const [views, setViews] = useState(() => readCounts(viewsKey))
  const [contacts, setContacts] = useState(() => readCounts(contactsKey))
  const participant = useMemo(() => profileFor(catalog, participantId), [catalog, participantId])

  useEffect(() => {
    try {
      sessionStorage.setItem(accountKey, participantId)
    } catch {
      // The current tab still keeps its participant in React state.
    }
  }, [participantId])

  function refresh() {
    setCatalog(readCatalog())
    setApplications(repository.all())
  }

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === null || event.key === viewsKey) setViews(readCounts(viewsKey))
      if (event.key === null || event.key === contactsKey) setContacts(readCounts(contactsKey))
      if (event.key === null || event.key === storageKey || event.key === 'agrotorg:applications') {
        setCatalog(readCatalog())
        setApplications(repository.all())
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [repository])

  const publications = useMemo(() => [...listings, ...catalog.publications], [catalog])
  const { ownedListings, publishedListings, visibleListings, participants } = useMemo(() => {
    const data = catalog
    const all = collectCatalog(data).map((listing) => ({ ...listing, availableTonnes: remainingTonnes(listing, applications) }))
    const published = all.filter((listing) => !data.archived[listing.id])
    return {
      publishedListings: published,
      visibleListings: published.filter((listing) => listing.availableTonnes >= (listing.minimumTonnes ?? 0) && listing.availableTonnes > 0),
      ownedListings: all.filter((listing) => listing.participant.id === participantId)
        .map((listing) => ({ ...listing, archived: !!data.archived[listing.id] })),
      participants: [...baseParticipants.values()].map((entry) => profileFor(data, entry.id) ?? entry)
        .sort((a, b) => a.name.localeCompare(b.name, 'ru')),
    }
  }, [catalog, applications, participantId])

  async function commit<T>(change: (data: StoredCatalog) => [StoredCatalog, T] | undefined, failure: T): Promise<T> {
    const result = await withPlatformWrite(() => {
      const update = change(readCatalog())
      if (!update) return failure
      const [data, value] = update
      return writeLocal(storageKey, data) ? value : failure
    })
    refresh()
    return result
  }

  function recordCount(key: string, listing: Listing, update: (counts: ListingViews) => void) {
    if (participant?.id === listing.participant.id) return
    const date = moscowDate(new Date())
    void withPlatformWrite(() => {
      const counts = readCounts(key)
      const days = counts[listing.id] ?? {}
      writeLocal(key, { ...counts, [listing.id]: { ...days, [date]: (days[date] ?? 0) + 1 } })
    }).then(() => update(readCounts(key)))
  }

  const value: Platform = {
    listings: visibleListings, publishedListings, publications, ownedListings, applications, participants, participant, views,
    contacts,
    recordView: listing => recordCount(viewsKey, listing, setViews),
    recordContact: listing => recordCount(contactsKey, listing, setContacts),
    selectParticipant(id) {
      if (id && !baseParticipants.has(id)) return
      setParticipantId(id)
      writeLocal(accountKey, id, true)
    },
    saveProfile(fields) {
      if (!participant || !fields.name || !fields.contactName || !fields.email || !validLocation(fields.deliveryLocation)) return Promise.resolve(false)
      const updated = { ...fields, id: participant.id }
      return commit((data) => [{ ...data, profiles: { ...data.profiles, [updated.id]: updated } }, true], false)
    },
    saveListing(draft, id) {
      if (!participant || !Number.isFinite(draft.pricePerTonne) || draft.pricePerTonne <= 0
        || !Number.isFinite(draft.volumeTonnes) || draft.volumeTonnes <= 0
        || !Number.isSafeInteger(termsTotalKopeks(draft))) return Promise.resolve(null)
      return commit<string | null>((data) => {
        const current = id ? collectCatalog(data).find((listing) => listing.id === id) : undefined
        if (id && current?.participant.id !== participant.id) return
        const hasApplications = current && repository.all().some((item) => item.listing.id === current.id
          && (item.status === 'submitted' || item.status === 'accepted' || item.status === 'agreed'))
        if (!hasApplications && (!draft.crop || !draft.region || !draft.location.address || !draft.minimumTonnes || draft.minimumTonnes <= 0
          || draft.minimumTonnes > draft.volumeTonnes || !Number.isFinite(draft.location.latitude)
          || !Number.isFinite(draft.location.longitude) || Math.abs(draft.location.latitude) > 85
          || Math.abs(draft.location.longitude) > 180)) return
        const updated: Listing = current && hasApplications
          ? { ...current, pricePerTonne: draft.pricePerTonne, description: draft.description }
          : {
            ...draft, id: current?.id ?? crypto.randomUUID(), participant,
            grainQuality: normalizeGrainQuality(draft.crop, draft.grainQuality),
            publishedOn: current?.publishedOn ?? moscowDate(new Date()),
          }
        return [{
          ...data, edits: { ...data.edits, [updated.id]: updated },
          publications: current ? data.publications : [...data.publications, updated],
        }, updated.id]
      }, null)
    },
    removeArchived(id) {
      return commit((data) => {
        const listing = collectCatalog(data).find(item => item.id === id)
        if (!participant || listing?.participant.id !== participant.id || !data.archived[id]) return
        if (repository.all().some(entry => entry.listing.id === id)) return
        const edits = { ...data.edits }
        delete edits[id]
        return [{ ...data, edits, deleted: { ...data.deleted, [id]: true } }, true]
      }, false)
    },
    setArchived(id, archived) {
      return commit((data) => {
        const current = collectCatalog(data).find((listing) => listing.id === id)
        if (!participant || !current || current.participant.id !== participant.id) return
        if (!!data.archived[id] === archived) return [data, true]
        const currentPublication = { ...current, publishedOn: moscowDate(new Date()) }
        return [{
          ...data, archived: { ...data.archived, [id]: archived },
          edits: archived ? data.edits : { ...data.edits, [id]: currentPublication },
          publications: archived ? data.publications : [...data.publications, currentPublication],
        }, true]
      }, false)
    },
    async submit(input) {
      if (!participant) return { ok: false, reason: 'invalid-participant' }
      const result = await repository.submit({
        ...input, id: crypto.randomUUID(), initiatorId: participant.id, at: new Date().toISOString(),
      })
      refresh()
      return result
    },
    async update(id, action) {
      if (!participant) return { ok: false, reason: 'invalid-participant' }
      const result = await repository.update(id, { ...action, actorId: participant.id, at: new Date().toISOString() })
      refresh()
      return result
    },
  }

  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function usePlatform() {
  const platform = useContext(Context)
  if (!platform) throw new Error('Данные Агроторга недоступны')
  return platform
}
