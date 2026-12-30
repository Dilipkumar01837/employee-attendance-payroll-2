import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  HashRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import {
  ArrowRight,
  ArrowRightLeft,
  Bell,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Eye,
  EyeOff,
  FlaskConical,
  LayoutGrid,
  LogOut,
  Menu,
  UserCircle,
  Users,
  Wallet,
  MessageSquare,
  ChartNoAxesCombined,
  X,
} from 'lucide-react'
import { canManage, demoPassword, demoUsers, ist } from './domain'
import type { Person, Data } from './domain'
import { fixtures } from './fixtures'
import { Avatar, Brand, Context, Empty, ErrorLine, Modal } from './ui'
import { Landscape } from './Landscape'
import { Landing } from './Landing'
import { Overview, Holidays } from './Overview'
import { People, Profile } from './People'
import { Attendance } from './Attendance'
import { Leave } from './Leave'
import { Payroll } from './Payroll'
import { ML } from './ML'
import { Departments, AuditHistory } from './Admin'
import { InsightSlot } from './Insights'
import { IntegratedAnalytics } from './IntegratedAnalytics'
import { canOpenInsight, insightRoutes } from './insightsContract'
import type { InsightModule } from './insightsContract'
import './style.css'
import { liveMode, api, applyIntent, signIn, signOut, clearSession } from './liveApi'
import { ConnectedInsights } from './ConnectedInsights'

const key = 'workforce.ui.demo.v4'
function restore(): { data: Data; id: string } {
  try {
    const raw = sessionStorage.getItem(key)
    if (raw) {
      const { data, id } = JSON.parse(raw)
      if (
        [data.people, data.shifts, data.requests, data.slips].every(Array.isArray) &&
        data.people.length
      )
        return { data, id }
    }
  } catch {
    /* Storage is optional when opening the offline HTML. */
  }
  return { data: fixtures(), id: '' }
}
function Login({ enter, reset }: { enter: (id: string) => void; reset: () => void }) {
  const [email, setEmail] = useState<string>(demoUsers[0].email)
  const [password, setPassword] = useState(demoPassword)
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    document.title = 'Sign in · WorkForce AI'
  }, [])
  return (
    <main className="login">
      <Landscape />
      <Brand />
      <section className="loginCard card">
        <h1>Welcome back</h1>
        <p>Sign in to your WorkForce AI workspace.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const account = demoUsers.find((d) => d.email === email.trim().toLowerCase())
            if (!account || password !== demoPassword)
              return setError('Incorrect demo credentials. Select a role to fill in the form.')
            setBusy(true)
            setTimeout(() => enter(account.id), 180)
          }}
        >
          <div>
            <span className="label">Demo account</span>
            <div className="roles">
              {demoUsers.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={email === d.email}
                  onClick={() => {
                    setEmail(d.email)
                    setPassword(demoPassword)
                    setError('')
                  }}
                >
                  {d.role}
                </button>
              ))}
            </div>
          </div>
          <label>
            Work email
            <input
              type="email"
              autoComplete="off"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <div>
            <label htmlFor="password">Password</label>
            <div className="password">
              <input
                id="password"
                autoComplete="off"
                required
                type={show ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="icon"
                aria-label={show ? 'Hide password' : 'Show password'}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </div>
          <ErrorLine text={error} />
          <button className="primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'} <ArrowRight />
          </button>
        </form>
        <small>Fictional data · Changes stay in this tab</small>
        <button className="link reset" onClick={() => setConfirm(true)}>
          Reset demo data
        </button>
      </section>
      {confirm && (
        <Modal title="Reset demo data?" close={() => setConfirm(false)}>
          <p>Discard all changes made in this tab and restore the sample records.</p>
          <footer className="row">
            <button className="secondary" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                reset()
                setConfirm(false)
                setError('')
              }}
            >
              Reset data
            </button>
          </footer>
        </Modal>
      )}
    </main>
  )
}
const navigation = [
  { path: '/', label: 'Overview', icon: LayoutGrid },
  { path: '/people', label: 'Employees', icon: Users },
  { path: '/attendance', label: 'Attendance', icon: Clock3 },
  { path: '/leave', label: 'Leave', icon: CalendarRange },
  { path: '/payroll', label: 'Payroll', icon: Wallet },
  { path: '/holidays', label: 'Holidays', icon: CalendarDays },
  { path: insightRoutes.assistant.path, label: 'AI assistant', icon: MessageSquare },
  { path: insightRoutes.analytics.path, label: 'HR insights', icon: ChartNoAxesCombined },
  { path: '/ml', label: 'ML predictions', icon: ChartNoAxesCombined },
  { path: '/departments', label: 'Departments', icon: Users },
  { path: '/audit', label: 'Audit history', icon: Clock3 },
  { path: '/profile', label: 'My profile', icon: UserCircle },
]
function Workspace({
  user,
  data,
  today,
  exit,
}: {
  user: Person
  data: Data
  today: string
  exit: () => void
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const [drawer, setDrawer] = useState(false)
  const [drop, setDrop] = useState('')
  const menu = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLElement>(null)
  const toggle = (what: string) => setDrop(drop === what ? '' : what)
  const routes = navigation.filter((n) => {
    if (n.path === '/ml') return liveMode && canManage(user)
    if (n.path === '/departments' || n.path === '/audit') return liveMode && user.role === 'Admin'
    if (n.path === '/people') return canManage(user)
    if (n.path === insightRoutes.analytics.path) return canOpenInsight(user.role, 'analytics')
    if (n.path === insightRoutes.assistant.path) return canOpenInsight(user.role, 'assistant')
    return true
  })
  const insightModule = (Object.keys(insightRoutes) as InsightModule[]).find(
    (module) => insightRoutes[module].path === location.pathname,
  )
  const forbidden = insightModule !== undefined && !canOpenInsight(user.role, insightModule)
  const selected =
    routes.find((n) => n.path === '/' + location.pathname.split('/')[1])?.label ?? 'Overview'
  const queue = data.requests.filter(
    (r) => r.status === 'Pending' && (canManage(user) ? r.person !== user.id : r.person === user.id),
  )
  const state = new URLSearchParams(location.search).get('state')
  useEffect(() => {
    setDrawer(false)
    setDrop('')
    window.scrollTo(0, 0)
    top.current?.focus({ preventScroll: true })
    document.title = selected + ' · WorkForce AI'
  }, [location, selected])
  useEffect(() => {
    function dismiss(e: PointerEvent) {
      if (!menu.current?.contains(e.target as Node)) setDrop('')
    }
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDrop('')
        setDrawer(false)
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', esc)
    }
  }, [])
  const sidebar = (
    <>
      <div className="between">
        <Brand />
        {drawer && (
          <button className="icon" aria-label="Close navigation" onClick={() => setDrawer(false)}>
            <X />
          </button>
        )}
      </div>
      <nav aria-label="Workspace">
        {routes.map(({ path, label, icon: Icon }) => (
          <NavLink key={path} to={path}>
            <Icon />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="sideFoot">
        <button onClick={exit}>
          <ArrowRightLeft />
          {liveMode ? 'Sign out' : 'Switch account'}
        </button>
        <div>
          <FlaskConical />
          {liveMode ? 'Connected academic workspace' : 'Demo workspace'}
        </div>
      </div>
    </>
  )
  return (
    <div className="shell">
      <a
        href="#content"
        className="skip"
        onClick={(e) => {
          e.preventDefault()
          top.current?.focus({ preventScroll: true })
        }}
      >
        Skip to content
      </a>
      <aside className="sidebar">{sidebar}</aside>
      {drawer && <Drawer close={() => setDrawer(false)}>{sidebar}</Drawer>}
      <div className="workspace">
        <header className="bar between">
          <div className="row">
            <button
              className="mobileMenu icon"
              aria-label="Open navigation"
              onClick={() => setDrawer(true)}
            >
              <Menu />
            </button>
            <span className="crumb">
              Workspace <ChevronRight />
            </span>
            <strong>{selected}</strong>
          </div>
          <div className="row actions" ref={menu}>
            <button
              aria-label="Notifications"
              className="icon bell"
              aria-expanded={drop === 'bell'}
              onClick={() => toggle('bell')}
            >
              <Bell />
              {queue.length > 0 && <i />}
            </button>
            <button
              className="row account"
              aria-expanded={drop === 'account'}
              onClick={() => toggle('account')}
            >
              <Avatar person={user} />
              <span className="accountName">
                <strong>{user.name}</strong> <small>{user.role}</small>
              </span>
              <span className="srOnly">Account menu</span>
              <ChevronDown />
            </button>
            {drop === 'account' && (
              <div className="popover">
                <Link to="/profile">
                  <UserCircle />
                  My profile
                </Link>
                <button onClick={exit}>
                  <LogOut />
                  Sign out
                </button>
              </div>
            )}
            {drop === 'bell' && (
              <div className="popover alerts">
                <h3>Notifications</h3>
                {queue.length ? (
                  <Link to="/leave">
                    <CalendarRange />
                    {queue.length} pending {queue.length === 1 ? 'request' : 'requests'}
                    {canManage(user) ? ' to review' : ' awaiting review'}
                  </Link>
                ) : (
                  <small>No pending requests.</small>
                )}
              </div>
            )}
          </div>
        </header>
        <main id="content" ref={top} tabIndex={-1} key={location.pathname}>
          {forbidden ? (
            <Navigate to="/" replace />
          ) : state === 'loading' ? (
            <div className="card loading" role="status">
              Loading {selected.toLowerCase()}…
            </div>
          ) : state === 'error' || state === 'empty' ? (
            <section className="card blank">
              <Empty>
                {state === 'error' ? 'Unable to load this page.' : 'No records are available yet.'}
              </Empty>
              <button
                className="secondary"
                onClick={() => navigate(location.pathname, { replace: true })}
              >
                {state === 'error' ? 'Try again' : 'Show sample records'}
              </button>
            </section>
          ) : (
            <Routes>
              <Route path="/" element={<Overview />} />
              {canManage(user) && (
                <>
                  <Route path="/people" element={<People />} />
                  <Route path="/people/:id" element={<Profile />} />
                </>
              )}
              <Route path="/attendance" element={<Attendance />} />
              <Route path="/leave" element={<Leave />} />
              <Route path="/payroll" element={<Payroll />} />
              <Route path="/holidays" element={<Holidays />} />
              {Object.entries(insightRoutes).map(([module, route]) => (
                <Route
                  key={module}
                  path={route.path}
                  element={
                    <InsightSlot module={module as InsightModule}>
                      {liveMode ? (
                        <ConnectedInsights key={module} module={module as InsightModule} />
                      ) : module === 'analytics' ? (
                        <IntegratedAnalytics />
                      ) : undefined}
                    </InsightSlot>
                  }
                />
              ))}
              {liveMode && canManage(user) && <Route path="/ml" element={<ML />} />}
              {liveMode && user.role === 'Admin' && (
                <>
                  <Route path="/departments" element={<Departments />} />
                  <Route path="/audit" element={<AuditHistory />} />
                </>
              )}
              <Route path="/profile" element={<Profile />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
          <small className="footnote">
            WorkForce AI · Bengaluru · {today.slice(0, 4)} ·{' '}
            {liveMode ? 'Connected fictional data' : 'Demo data'}
          </small>
        </main>
      </div>
    </div>
  )
}
function Drawer({ children, close }: { children: React.ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="drawer"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sidebar">{children}</div>
    </dialog>
  )
}
function DemoApp() {
  const [{ data, id }, save] = useState(restore)
  const [today, setToday] = useState(() => ist().date)
  const [toast, setToast] = useState('')
  const go = useNavigate()
  const location = useLocation()
  useEffect(() => {
    const timer = setInterval(() => setToday(ist().date), 1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify({ data, id }))
    } catch {
      /* Use in-memory state. */
    }
  }, [data, id])
  useEffect(() => {
    const timer = setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(timer)
  }, [toast])
  const user = data.people.find((p) => p.id === id && p.active)
  useEffect(() => {
    if (id && !user) {
      save({ id: '', data })
      go('/login', { replace: true })
    }
  }, [id, user, data, go])
  function enter(id: string) {
    save({ id, data })
    setToast('')
    go(id ? '/' : '/login', { replace: true })
  }
  if (!user && location.pathname === '/' && !id) return <Landing />
  if (!user) return <Login enter={enter} reset={() => save({ id: '', data: fixtures() })} />
  return (
    <Context.Provider
      value={{
        user,
        today,
        data,
        find: (who) => data.people.find((p) => p.id === who)!,
        update: (next, message) => {
          save({ id, data: next })
          setToast(message)
        },
      }}
    >
      <Workspace user={user} data={data} today={today} exit={() => enter('')} />
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 />
          {toast}
        </div>
      )}
    </Context.Provider>
  )
}
function ConnectedLogin({ enter }: { enter: (user: Person, data: Data) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <main className="login">
      <Landscape />
      <Brand />
      <section className="loginCard card">
        <h1>Welcome back</h1>
        <p>Sign in to the connected academic workspace.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError('')
            try {
              const r = await signIn(email, password)
              enter(r.user, r.data)
            } catch (e) {
              setError((e as Error).message)
            } finally {
              setBusy(false)
            }
          }}
        >
          <label>
            Work email
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <ErrorLine text={error} />
          <button className="primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'} <ArrowRight />
          </button>
        </form>
        <small>Server-authenticated · Fictional employee records only</small>
      </section>
    </main>
  )
}
function ConnectedApp() {
  const [session, setSession] = useState<{ user: Person; data: Data } | null>(null)
  const [today, setToday] = useState(() => ist().date)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const pending = useRef(false)
  const generation = useRef(0)
  const go = useNavigate()
  const location = useLocation()
  const clear = () => {
    generation.current++
    clearSession()
    setSession(null)
    setMessage('')
    setError('')
    go('/login', { replace: true })
  }
  useEffect(() => {
    const listener = () => clear()
    window.addEventListener('workforce-session-ended', listener)
    const timer = setInterval(() => setToday(ist().date), 1000)
    return () => {
      window.removeEventListener('workforce-session-ended', listener)
      clearInterval(timer)
    }
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => setMessage(''), 3500)
    return () => clearTimeout(timer)
  }, [message])
  if (!session && location.pathname === '/') return <Landing />
  if (!session)
    return (
      <ConnectedLogin
        enter={(user, data) => {
          generation.current++
          setSession({ user, data })
          go('/', { replace: true })
        }}
      />
    )
  const { user, data } = session
  return (
    <Context.Provider
      value={{
        user,
        data,
        today,
        refresh: async () => {
          const version = generation.current
          const fresh = await api<Data>('/workspace')
          if (version === generation.current)
            setSession({ user: fresh.people.find((p) => p.id === user.id) ?? user, data: fresh })
        },
        find: (id) => data.people.find((p) => p.id === id)!,
        update: (next, msg) => {
          if (pending.current) {
            setError('Another request is in progress. Please wait.')
            return
          }
          pending.current = true
          setError('')
          const version = generation.current
          void (async () => {
            try {
              await applyIntent(data, next)
              const fresh = await api<Data>('/workspace')
              if (version === generation.current) {
                setSession({ user: fresh.people.find((p) => p.id === user.id) ?? user, data: fresh })
                setMessage(msg)
              }
            } catch (e) {
              if (version === generation.current) {
                setError((e as Error).message)
                try {
                  const fresh = await api<Data>('/workspace')
                  if (version === generation.current)
                    setSession({
                      user: fresh.people.find((p) => p.id === user.id) ?? user,
                      data: fresh,
                    })
                } catch {
                  /* Preserve original error */
                }
              }
            } finally {
              pending.current = false
            }
          })()
        },
      }}
    >
      <Workspace
        user={user}
        data={data}
        today={today}
        exit={() => {
          if (pending.current) {
            setError('Please wait for the current request.')
            return
          }
          void signOut()
            .catch(() => {})
            .finally(clear)
        }}
      />
      {message && (
        <div className="toast" role="status">
          <CheckCircle2 />
          {message}
        </div>
      )}
      {error && (
        <div className="toast" role="alert">
          {error}
          <button className="icon" onClick={() => setError('')} aria-label="Dismiss error">
            <X />
          </button>
        </div>
      )}
    </Context.Provider>
  )
}

createRoot(document.getElementById('root')!).render(
  <HashRouter>{liveMode ? <ConnectedApp /> : <DemoApp />}</HashRouter>,
)
