import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { canManage, clock, dateLabel, duration, offset } from './domain'
import type { Shift } from './domain'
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
import { TimeCard } from './Overview'
import { validateRequest } from './domain'

function Correction({ shift, close }: { shift: Shift; close: () => void }) {
  const { data, user, today, update } = useApp()
  const [start, setStart] = useState(shift.start.slice(0, 5))
  const [end, setEnd] = useState(shift.end?.slice(0, 5) ?? '')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  return (
    <Modal title="Request a correction" close={close}>
      <p>{dateLabel(shift.date)} · India Standard Time</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (start === shift.start.slice(0, 5) && end === shift.end?.slice(0, 5))
            return setError('Change at least one time before submitting.')
          const req = {
            id: 'CR-' + Date.now(),
            kind: 'Correction',
            person: user.id,
            from: shift.date,
            to: shift.date,
            status: 'Pending',
            start,
            end,
            reason: reason.trim(),
          } as const
          const issue = validateRequest(req, data, today)
          if (issue) return setError(issue)
          update({ ...data, requests: [req, ...data.requests] }, 'Correction sent for review')
          close()
        }}
      >
        <div className="pair">
          <label>
            Check-in
            <input required type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>
            Check-out
            <input required type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        <label>
          Reason
          <textarea
            required
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <ErrorLine text={error} />
        <FormActions submit="Submit correction" close={close} />
      </form>
    </Modal>
  )
}
export function Attendance() {
  const { data, user, today, find } = useApp()
  const [params, setParams] = useSearchParams()
  const team = canManage(user) && params.get('team') === '1'
  const [query, setQuery] = useState('')
  const [month, setMonth] = useState('')
  const [status, setStatus] = useState('')
  const [shift, setShift] = useState<Shift | null>(null)
  const state = (s: Shift) => (s.end ? 'Present' : s.date === today ? 'Working' : 'Incomplete')
  const matches = (s: Shift) =>
    !team
      ? s.person === user.id
      : (find(s.person).name + ' ' + s.person).toLowerCase().includes(query.trim().toLowerCase())
  const items = data.shifts
    .filter((s) => matches(s) && s.date.startsWith(month) && (!status || state(s) === status))
    .sort((a, b) => b.date.localeCompare(a.date))
  const available = Array.from(new Set(data.shifts.filter(matches).map((s) => s.date.slice(0, 7))))
    .sort()
    .reverse()
  const recent = data.shifts.filter((s) => s.person === user.id && s.date >= offset(today, -29))
  return (
    <>
      <Heading title="Attendance" detail="Daily work hours in India Standard Time." />
      {canManage(user) && (
        <Tabs
          value={team ? 'Team records' : 'My attendance'}
          select={(v) => {
            setParams(v === 'Team records' ? { team: '1' } : {})
            setQuery('')
            setMonth('')
            setStatus('')
          }}
          labels={['My attendance', 'Team records']}
        />
      )}
      {!team && (
        <div className="overview topGrid">
          <TimeCard />
          <section className="card metrics">
            <h2>Last 30 days</h2>
            <dl>
              {[
                ['Days recorded', recent.length],
                ['Completed shifts', recent.filter((s) => s.end).length],
                ['Missing check-outs', recent.filter((s) => state(s) === 'Incomplete').length],
              ].map(([label, value]) => (
                <div className="between" key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}
      <section className="card">
        <div className="filters">
          {team ? (
            <SearchBox label="Search team" value={query} onChange={setQuery} />
          ) : (
            <h2>Attendance history</h2>
          )}
          <select aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">All months</option>
            {available.map((m) => (
              <option key={m} value={m}>
                {dateLabel(m + '-01', { month: 'long', year: 'numeric' })}
              </option>
            ))}
          </select>
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option>Present</option>
            <option>Incomplete</option>
            <option>Working</option>
          </select>
        </div>
        <Grid
          items={items}
          id={(s) => s.person + s.date}
          resetKey={query + month + status + team}
          headers={[
            ...(team ? ['Employee'] : []),
            'Date',
            'Check-in',
            'Check-out',
            'Hours',
            'Status',
            ...(!team ? ['Correction'] : []),
          ]}
          render={(s) => [
            ...(team ? [<Identity person={find(s.person)} />] : []),
            dateLabel(s.date),
            clock(s.start),
            clock(s.end),
            duration(s.start, s.end),
            <Status value={state(s)} />,
            ...(!team
              ? [
                  s.date === today ? (
                    '—'
                  ) : data.requests.some(
                      (r) =>
                        r.person === user.id &&
                        r.kind === 'Correction' &&
                        r.from === s.date &&
                        r.status === 'Pending',
                    ) ? (
                    <Status value="Pending" />
                  ) : (
                    <button className="link" onClick={() => setShift(s)}>
                      Correct
                    </button>
                  ),
                ]
              : []),
          ]}
        />
      </section>
      {shift && <Correction shift={shift} close={() => setShift(null)} />}
    </>
  )
}
