import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import {
  budgets,
  businessDays,
  canManage,
  clock,
  dateLabel,
  decide,
  remaining,
  validateRequest,
} from './domain'
import type { LeaveType, Request } from './domain'
import {
  ErrorLine,
  FormActions,
  Grid,
  Heading,
  Identity,
  Modal,
  SearchBox,
  Status,
  Tabs,
  useApp,
} from './ui'

const kinds = Object.keys(budgets) as LeaveType[]
function Apply({ close }: { close: () => void }) {
  const { user, today, data, update } = useApp()
  const [kind, change] = useState<LeaveType>('Casual')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const year = (from || today).slice(0, 4)
  const days = businessDays(from, to)
  return (
    <Modal title="Request leave" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const req: Request = {
            id: 'LV-' + Date.now(),
            kind,
            from,
            to,
            reason: reason.trim(),
            person: user.id,
            status: 'Pending',
          }
          const issue = validateRequest(req, data, today)
          if (issue) return setError(issue)
          update({ ...data, requests: [req, ...data.requests] }, 'Leave request submitted')
          close()
        }}
      >
        <label>
          Leave type
          <select value={kind} onChange={(e) => change(e.target.value as LeaveType)}>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {k} leave · {remaining(data, user.id, year, k)} days left
              </option>
            ))}
          </select>
        </label>
        <div className="pair">
          <label>
            From
            <input
              type="date"
              min={today}
              required
              value={from}
              onChange={(e) => {
                setFrom(e.target.value)
                if (!to || e.target.value > to) setTo(e.target.value)
              }}
            />
          </label>
          <label>
            To
            <input
              type="date"
              min={from || today}
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        <small>
          {days} working {days === 1 ? 'day' : 'days'} · Weekends and holidays excluded
        </small>
        <label>
          Reason
          <textarea
            required
            placeholder="Briefly explain your request"
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <ErrorLine text={error} />
        <FormActions close={close} submit="Submit request" />
      </form>
    </Modal>
  )
}
function Review({ r, close }: { r: Request; close: () => void }) {
  const { data, user, update, find } = useApp()
  const [error, setError] = useState('')
  const shift = data.shifts.find((s) => s.date === r.from && s.person === r.person)
  function handle(status: 'Approved' | 'Rejected' | 'Cancelled') {
    try {
      update(decide(data, user, r.id, status), 'Request ' + status.toLowerCase())
      close()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <Modal title={r.kind === 'Correction' ? 'Attendance correction' : r.kind + ' leave'} close={close}>
      <div className="between">
        <Identity person={find(r.person)} />
        <Status value={r.status} />
      </div>
      <dl className="review">
        <div>
          <dt>Dates</dt>
          <dd>
            {dateLabel(r.from)}
            {r.to !== r.from && ' – ' + dateLabel(r.to)}
          </dd>
        </div>
        {r.kind === 'Correction' ? (
          <>
            {r.status === 'Pending' && (
              <div>
                <dt>Recorded times</dt>
                <dd>
                  {clock(shift?.start)} – {clock(shift?.end)}
                </dd>
              </div>
            )}
            <div>
              <dt>Requested times</dt>
              <dd>
                {clock(r.start)} – {clock(r.end)} IST
              </dd>
            </div>
          </>
        ) : (
          <div>
            <dt>Working days</dt>
            <dd>{businessDays(r.from, r.to)}</dd>
          </div>
        )}
        <div>
          <dt>Reason</dt>
          <dd>{r.reason}</dd>
        </div>
      </dl>
      <ErrorLine text={error} />
      {r.status === 'Pending' && (
        <footer className="row">
          {r.person === user.id ? (
            <button className="secondary" onClick={() => handle('Cancelled')}>
              Withdraw request
            </button>
          ) : (
            <>
              <button className="secondary" onClick={() => handle('Rejected')}>
                Reject
              </button>
              <button className="primary" onClick={() => handle('Approved')}>
                Approve
              </button>
            </>
          )}
        </footer>
      )}
    </Modal>
  )
}
export function Leave() {
  const { data, user, today, find } = useApp()
  const [params, setParams] = useSearchParams()
  const manager = canManage(user)
  const team = manager && !params.has('mine') && !params.has('new')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [review, show] = useState<Request | null>(null)
  const list = data.requests
    .filter(
      (r) =>
        (team ? r.person !== user.id : r.person === user.id) &&
        (!status || status === r.status) &&
        (!team || find(r.person).name.toLowerCase().includes(query.trim().toLowerCase())),
    )
    .sort((a, b) => Number(b.status === 'Pending') - Number(a.status === 'Pending'))
  return (
    <>
      <Heading title="Leave & requests" detail="Track leave and attendance corrections.">
        <button className="primary" onClick={() => setParams({ new: '1' })}>
          <Plus />
          Request leave
        </button>
      </Heading>
      {manager && (
        <Tabs
          labels={['Team requests', 'My requests']}
          value={team ? 'Team requests' : 'My requests'}
          select={(v) => {
            setParams(v === 'Team requests' ? {} : { mine: '1' })
            setStatus('')
            setQuery('')
          }}
        />
      )}
      {!team && (
        <>
          <div className="balances">
            {kinds.map((k) => (
              <section className="card" key={k}>
                <h3>{k} leave</h3>
                <p>
                  <b>{remaining(data, user.id, today.slice(0, 4), k)}</b> / {budgets[k]} days left
                </p>
              </section>
            ))}
          </div>
          <p className="caption">
            {today.slice(0, 4)} balances include pending requests. Weekends and office holidays do not
            use leave.
          </p>
        </>
      )}
      <section className="card">
        <div className="filters">
          {team ? (
            <SearchBox label="Search employees" value={query} onChange={setQuery} />
          ) : (
            <h2>Request history</h2>
          )}
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option>Pending</option>
            <option>Approved</option>
            <option>Rejected</option>
            <option>Cancelled</option>
          </select>
        </div>
        <Grid
          resetKey={query + status + team}
          items={list}
          id={(r) => r.id}
          headers={[...(team ? ['Employee'] : []), 'Request', 'Dates', 'Days', 'Status', 'Details']}
          render={(r) => [
            ...(team ? [<Identity person={find(r.person)} />] : []),
            r.kind === 'Correction' ? 'Correction' : r.kind + ' leave',
            dateLabel(r.from) + (r.from === r.to ? '' : ' – ' + dateLabel(r.to)),
            r.kind === 'Correction' ? '—' : businessDays(r.from, r.to),
            <Status value={r.status} />,
            <button className="link" onClick={() => show(r)}>
              {team && r.status === 'Pending' ? 'Review' : 'View'}
            </button>,
          ]}
        />
      </section>
      {params.has('new') && (
        <Apply
          close={() => {
            setParams({ mine: '1' }, { replace: true })
            setStatus('')
          }}
        />
      )}
      {review && <Review r={review} close={() => show(null)} />}
    </>
  )
}
