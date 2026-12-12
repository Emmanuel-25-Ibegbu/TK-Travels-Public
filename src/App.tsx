import { useState } from 'react'
import SignIn from './auth/SignIn'
import { useSession } from './auth/useSession'
import { Avatar } from './components/Avatar'
import { TabBar } from './components/TabBar'
import { Banner } from './components/ui'
import type { BackupSource } from './data/export'
import { useChecklistItems, useCities, usePeople, usePreferences } from './data/places'
import { useTrips } from './data/trips'
import { isDemo } from './lib/demo'
import { todayIso } from './engine'
import { isSupabaseConfigured } from './lib/supabase'
import { TABS, type TabId } from './lib/tabs'
import Check from './screens/Check'
import Cities from './screens/Cities'
import Home from './screens/Home'
import People from './screens/People'
import Profile from './screens/Profile'
import Trips from './screens/Trips'

export default function App() {
  const { session, loading } = useSession()

  if (isDemo) return <Shell />
  if (!isSupabaseConfigured) return <NotConnected />
  if (loading) return <div className="min-h-dvh" aria-busy="true" />
  if (!session) return <SignIn />
  return <Shell />
}

/** Shown when the Supabase settings are missing (e.g. Cloudflare variables not set). */
function NotConnected() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4">
      <section className="rounded-3xl border border-line bg-card p-6">
        <h1 className="text-xl font-bold text-ink">Not connected yet</h1>
        <p className="mt-2 text-ink-soft">
          This copy of TK Travel is missing its Supabase settings, so sign-in is not available. Add
          VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then rebuild.
        </p>
      </section>
    </div>
  )
}

function Shell() {
  const [tab, setTabState] = useState<TabId | 'profile'>('home')
  const [addOnOpen, setAddOnOpen] = useState(false)
  const [peopleCity, setPeopleCity] = useState<string | undefined>()
  const api = useTrips()
  const cities = useCities()
  const items = useChecklistItems()
  const people = usePeople()
  const prefs = usePreferences()
  const today = todayIso()
  const backup: BackupSource = {
    input: {
      trips: api.trips,
      cities: cities.rows,
      checklistItems: items.rows,
      people: people.rows,
      preferences: prefs.prefs,
    },
    ready: !(api.loading || cities.loading || items.loading || people.loading || prefs.loading),
    problem: api.error ?? cities.error ?? items.error ?? people.error ?? prefs.error,
  }
  const title = tab === 'profile' ? 'Profile' : (TABS.find((t) => t.id === tab) ?? TABS[0]).label
  const firstName = prefs.prefs.displayName?.trim().split(/\s+/)[0]

  const go = (id: TabId | 'profile') => {
    setAddOnOpen(false)
    setPeopleCity(undefined)
    setTabState(id)
    window.scrollTo(0, 0)
  }
  const openPeople = (city: string) => {
    go('people')
    setPeopleCity(city)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      {tab === 'home' ? (
        // Greeting for whoever is signed in: their own photo and name from their own profile.
        <header className="flex items-center gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
          <button type="button" onClick={() => go('profile')} aria-label="Profile and preferences" className="rounded-full">
            <Avatar path={prefs.prefs.avatarPath} name={prefs.prefs.displayName} size={52} />
          </button>
          <div className="min-w-0">
            {firstName ? (
              <>
                <p className="text-sm text-ink-soft">Welcome back,</p>
                <h1 className="truncate text-2xl leading-tight font-bold text-ink">{firstName}</h1>
              </>
            ) : (
              <>
                <h1 className="text-2xl leading-tight font-bold text-ink">Welcome back</h1>
                {!prefs.loading && (
                  <button type="button" onClick={() => go('profile')} className="text-sm font-bold text-brand">
                    Add your name and photo
                  </button>
                )}
              </>
            )}
          </div>
        </header>
      ) : (
        <header className="flex items-end justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
          <div>
            <p className="text-xs font-bold tracking-[0.14em] text-ink-soft uppercase">TK Travel</p>
            <h1 className="text-2xl font-bold text-ink">{title}</h1>
          </div>
          <button type="button" onClick={() => go('profile')} aria-label="Profile and preferences" className="rounded-full">
            <Avatar path={prefs.prefs.avatarPath} name={prefs.prefs.displayName} size={44} />
          </button>
        </header>
      )}

      <main className="flex-1 space-y-4 px-4 pb-28">
        {api.error && tab !== 'trips' && (
          <Banner tone="over" icon="error">
            {api.error}
          </Banner>
        )}
        {tab === 'home' && (
          <Home
            trips={api.trips}
            loading={api.loading}
            today={today}
            people={people.rows}
            onOpenPeople={openPeople}
            onCheckDates={() => go('check')}
            onAddTrip={() => {
              setTabState('trips')
              setAddOnOpen(true)
            }}
          />
        )}
        {tab === 'trips' && <Trips api={api} today={today} initialAdding={addOnOpen} />}
        {tab === 'check' && <Check trips={api.trips} today={today} />}
        {tab === 'cities' && (
          <Cities
            trips={api.trips}
            today={today}
            cities={cities}
            items={items}
            people={people.rows}
            prefs={prefs.prefs}
            onOpenPeople={openPeople}
          />
        )}
        {tab === 'people' && <People key={peopleCity ?? 'all'} api={people} cities={cities.rows} initialCity={peopleCity} />}
        {tab === 'profile' && <Profile api={prefs} backup={backup} onDone={() => go('home')} />}
      </main>

      <TabBar current={tab === 'profile' ? null : tab} currentLabel={title} onOpen={go} />
    </div>
  )
}
