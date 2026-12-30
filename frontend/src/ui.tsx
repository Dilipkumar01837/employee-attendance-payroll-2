import { createContext, useContext, useState, useEffect, useRef, useId } from 'react'
import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Inbox, Search, X, AlertCircle } from 'lucide-react'
import type { Data, Person } from './domain'

type Workspace = {
  data: Data
  user: Person
  today: string
  refresh?: () => Promise<void>
  update: (next: Data, message: string) => void
  find: (id: string) => Person
}
export const Context = createContext<Workspace | null>(null)
export function useApp() {
  const app = useContext(Context)
  if (!app) throw Error('Workspace required')
  return app
}
export function Brand() {
  return (
    <div className="brand">
      <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="12" fill="#0c6556" />
        <path d="M6 12h6l5 16h-6zM17 12h6l5 16h-6z" fill="white" />
        <path d="M17 12h6l-6 16h-6zM28 12h6l-6 16h-6z" fill="#adedd2" />
      </svg>
      WorkForce<span>AI</span>
    </div>
  )
}
function initials(person: Pick<Person, 'name'>) {
  return person.name
    .split(/\s+/)
    .slice(0, 2)
    .map((v) => v[0])
    .join('')
}
export function Avatar({ person }: { person: Pick<Person, 'id' | 'name'> }) {
  return (
    <span
      aria-hidden="true"
      className={
        'avatar tone' +
        Array.from(person.id).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 5, 0)
      }
    >
      {initials(person)}
    </span>
  )
}
export function Identity({ person }: { person: Pick<Person, 'id' | 'name'> }) {
  return (
    <span className="identity">
      <Avatar person={person} />
      <span>
        <strong>{person.name}</strong>
        <small>{person.id}</small>
      </span>
    </span>
  )
}
export function Status({ value }: { value: string }) {
  return <span className={'status ' + value.split(' ')[0].toLowerCase()}>{value}</span>
}
export function ErrorLine({ text }: { text: string }) {
  return text ? (
    <p className="warning" role="alert">
      <AlertCircle size={17} />
      {text}
    </p>
  ) : null
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={28} />
      <p>{children}</p>
    </div>
  )
}
export function Heading({
  title,
  detail,
  children,
}: {
  title: string
  detail: string
  children?: ReactNode
}) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        <p>{detail}</p>
      </div>
      {children}
    </div>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header className="between">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function SearchBox({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (q: string) => void
  label: string
}) {
  return (
    <label className="search">
      <Search />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
export function Tabs({
  value,
  select,
  labels,
}: {
  value: string
  select: (s: string) => void
  labels: string[]
}) {
  return (
    <div className="tabs">
      {labels.map((label) => (
        <button key={label} aria-pressed={label === value} onClick={() => select(label)}>
          {label}
        </button>
      ))}
    </div>
  )
}
export function Grid<T>({
  items,
  headers,
  render,
  id,
  empty = 'No matching records. Try another filter.',
  size = 7,
  resetKey = '',
  compact = false,
}: {
  items: T[]
  headers: string[]
  render: (r: T) => ReactNode[]
  id: (r: T) => string
  empty?: string
  size?: number
  resetKey?: string
  compact?: boolean
}) {
  const [index, setIndex] = useState(0)
  useEffect(() => setIndex(0), [resetKey])
  if (!items.length) return <Empty>{empty}</Empty>
  const page = Math.min(index, Math.ceil(items.length / size) - 1)
  return (
    <>
      <table className={compact ? 'compact' : ''}>
        <thead>
          <tr>
            {headers.map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.slice(page * size, (page + 1) * size).map((row) => (
            <tr key={id(row)}>
              {render(row).map((v, i) => (
                <td key={headers[i]}>
                  <span className="cellLabel" aria-hidden="true">
                    {headers[i]}
                  </span>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {items.length > size && (
        <div className="pagination between">
          <span>
            {page * size + 1}–{Math.min((page + 1) * size, items.length)} of {items.length}
          </span>
          <div className="row">
            <button
              className="icon"
              aria-label="Previous page"
              disabled={!page}
              onClick={() => setIndex(page - 1)}
            >
              <ChevronLeft />
            </button>
            <span>Page {page + 1}</span>
            <button
              className="icon"
              aria-label="Next page"
              disabled={(page + 1) * size >= items.length}
              onClick={() => setIndex(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
export function FormActions({
  close,
  submit,
  disabled = false,
}: {
  close: () => void
  submit: string
  disabled?: boolean
}) {
  return (
    <footer className="row">
      <button type="button" className="secondary" onClick={close}>
        Cancel
      </button>
      <button className="primary" disabled={disabled}>
        {submit}
      </button>
    </footer>
  )
}
