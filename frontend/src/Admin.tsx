import { useEffect, useState } from 'react'
import { api } from './liveApi'
import { ErrorLine, Grid, Heading } from './ui'
type Department = { name: string; description: string; active: boolean }
export function Departments() {
  const [rows, setRows] = useState<Department[]>([]),
    [name, setName] = useState(''),
    [description, setDescription] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('')
  const reload = () => api<Department[]>('/departments').then(setRows)
  useEffect(() => {
    reload().catch((e) => setError(e.message))
  }, [])
  return (
    <>
      <Heading
        title="Departments"
        detail="Manage department availability without removing historical records."
      />
      <section className="card featureCard">
        <ErrorLine text={error} />
        <p role="status">{message}</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError('')
            try {
              await api('/departments', 'POST', { name, description })
              await reload()
              setName('')
              setDescription('')
              setMessage('Department created')
            } catch (e) {
              setError((e as Error).message)
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="pair">
            <label>
              Department name
              <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              Description
              <input
                maxLength={300}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
          </div>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Add department'}
          </button>
        </form>
        <Grid
          items={rows}
          id={(r) => r.name}
          headers={['Department', 'Description', 'Status', 'Action']}
          render={(r) => [
            r.name,
            r.description,
            r.active ? 'Active' : 'Inactive',
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                setError('')
                try {
                  await api('/departments/' + encodeURIComponent(r.name), 'PATCH', {
                    description: r.description,
                    active: !r.active,
                  })
                  await reload()
                  setMessage('Department updated')
                } catch (e) {
                  setError((e as Error).message)
                } finally {
                  setBusy(false)
                }
              }}
            >
              {r.active ? 'Deactivate' : 'Activate'}
            </button>,
          ]}
        />
      </section>
    </>
  )
}
type Audit = {
  id: string
  actor_id: string
  action: string
  entity_type: string
  entity_id: string
  timestamp: string
}
export function AuditHistory() {
  const [page, setPage] = useState(1),
    [result, setResult] = useState<{ items: Audit[]; total: number } | null>(null),
    [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setResult(null)
    api<{ items: Audit[]; total: number }>('/audit?page=' + page)
      .then((r) => {
        if (active) setResult(r)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [page])
  return (
    <>
      <Heading title="Audit history" detail="Server-recorded actions for administrative review." />
      <section className="card featureCard">
        <ErrorLine text={error} />
        {result ? (
          <>
            <Grid
              items={result.items}
              size={25}
              id={(r) => r.id}
              headers={['Time', 'Actor', 'Action', 'Entity']}
              render={(r) => [
                new Date(r.timestamp).toLocaleString(),
                r.actor_id,
                r.action,
                r.entity_type + ' · ' + r.entity_id,
              ]}
            />
            <div className="row">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <span>
                Page {page} · {result.total} events
              </span>
              <button disabled={page * 25 >= result.total} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          </>
        ) : (
          !error && <p role="status">Loading audit history…</p>
        )}
      </section>
    </>
  )
}
