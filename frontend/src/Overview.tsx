import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  LogIn,
  LogOut,
  Plus,
  UserPlus,
} from 'lucide-react'
import {
  budgets,
  canManage,
  clock,
  dateLabel,
  recordedHours,
  attendanceStatus,
  ist,
  onLeave,
  punch,
  remaining,
  upcoming,
} from './domain'
import type { LeaveType } from './domain'
import { Empty, ErrorLine, Grid, Heading, Identity, Status, useApp } from './ui'
import { Landscape } from './Landscape'

export function TimeCard() {
  const { data, user, update, today } = useApp()
  const [now, setNow] = useState(() => ist().time)
  const [error, setError] = useState('')
  useEffect(() => {
    const t = setInterval(() => setNow(ist().time), 1000)
    return () => clearInterval(t)
  }, [])
  const shift = data.shifts.find((s) => s.person === user.id && s.date === today)
  const away = shift?.state === 'leave' || onLeave(data, user.id, today)
  const status = shift && attendanceStatus(shift, today)
  const done = status === 'Present'
  const blocked = shift && status !== 'Working' && !done
  function act() {
    try {
      update(
        punch(data, user, shift ? 'out' : 'in'),
        shift ? 'Checked out successfully' : 'Checked in successfully',
      )
      setError('')
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <section className="card timeCard">
      <div className="artboard">
        <Landscape compact />
      </div>
      <div className="timeInner">
        <div className="row day">
          <CalendarDays />
          {dateLabel(today, { weekday: 'long', day: 'numeric', month: 'long' })}
        </div>
        <div className="liveTime">
          {clock(now, true).slice(0, -3)}
          <span>{clock(now).slice(-2)} IST</span>
        </div>
        <p>
          {away
            ? 'On approved leave'
            : done
              ? 'Worked ' + recordedHours(shift!) + ' today'
              : blocked
                ? 'Attendance already recorded. Contact HR to review.'
                : shift
                  ? 'Checked in at ' + clock(shift.start)
                  : 'You haven’t checked in yet.'}
        </p>
        {!away &&
          !blocked &&
          (!done ? (
            <button className="primary" onClick={act} disabled={!!shift?.start && now <= shift.start}>
              {shift ? <LogOut /> : <LogIn />}
              {shift ? 'Check out' : 'Check in'}
            </button>
          ) : (
            <span className="row done">
              <Check />
              Checked out at {clock(shift?.end)}
            </span>
          ))}
        <ErrorLine text={error} />
      </div>
    </section>
  )
}
export function Balance() {
  const { data, user, today } = useApp()
  const kinds = Object.keys(budgets) as LeaveType[]
  const values = kinds.map((k) => remaining(data, user.id, today.slice(0, 4), k))
  const total = values.reduce((s, v) => s + v, 0)
  const colors = ['#117763', '#f4b961', '#879ee2']
  return (
    <section className="card balance">
      <div className="sectionTitle">
        <h2>Leave balance</h2>
        <Link aria-label="View leave balance details" className="subtleIcon" to="/leave">
          <ArrowUpRight />
        </Link>
      </div>
      <div className="balanceData">
        <div className="ring">
          <svg aria-hidden="true" viewBox="0 0 114 114">
            <circle cx="57" cy="57" r="49" fill="none" stroke="#f2f5f4" strokeWidth="12" />
            {total > 0 &&
              values.map((value, i) => (
                <circle
                  key={i}
                  cx="57"
                  cy="57"
                  r="49"
                  pathLength="100"
                  fill="none"
                  stroke={colors[i]}
                  strokeWidth="12"
                  strokeDasharray={Math.max(0, (value / total) * 100 - 1.2) + ' 100'}
                  strokeDashoffset={(-values.slice(0, i).reduce((a, b) => a + b, 0) / total) * 100}
                  transform="rotate(-90 57 57)"
                />
              ))}
          </svg>
          <span>
            <strong>{total}</strong>days left
          </span>
        </div>
        <ul>
          {kinds.map((k, i) => (
            <li key={k}>
              <i style={{ background: colors[i] }} />
              {k}
              <strong>{values[i]}</strong>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
export function Holidays({ short = false }: { short?: boolean }) {
  const { today } = useApp()
  const dates = upcoming(today).slice(0, short ? 3 : 7)
  return (
    <>
      {!short && (
        <Heading title="Company holidays" detail="Upcoming office closures for the Bengaluru team." />
      )}
      <section className="card holidays">
        {short && (
          <div className="sectionTitle">
            <h2>Upcoming holidays</h2>
            <Link to="/holidays" className="link">
              View all <ArrowRight />
            </Link>
          </div>
        )}
        {dates.map(({ date, name }) => (
          <div className="holiday row" key={date}>
            <div className="dateBox">
              {dateLabel(date, { month: 'short' })}
              <b>{date.slice(8)}</b>
            </div>
            <div>
              <strong>{name}</strong>
              <small>
                {dateLabel(date, { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' })}
              </small>
            </div>
          </div>
        ))}
      </section>
    </>
  )
}
function Recent() {
  const { user, data, today } = useApp()
  const rows = data.shifts
    .filter((s) => s.person === user.id)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)
  return (
    <section className="card">
      <div className="sectionTitle">
        <h2>Recent attendance</h2>
        <Link to="/attendance" className="link">
          View all <ArrowRight />
        </Link>
      </div>
      <Grid
        compact
        items={rows}
        id={(r) => r.date}
        headers={['Date', 'Check-in', 'Check-out', 'Hours', 'Status']}
        render={(s) => [
          <strong>{dateLabel(s.date, { day: 'numeric', month: 'short' })}</strong>,
          clock(s.start),
          clock(s.end),
          recordedHours(s),
          <Status value={attendanceStatus(s, today)} />,
        ]}
      />
    </section>
  )
}
function Pending() {
  const { user, data, find } = useApp()
  const queue = data.requests.filter((r) => r.person !== user.id && r.status === 'Pending')
  return (
    <section className="card">
      <div className="sectionTitle">
        <h2>Pending approvals</h2>
        <Link to="/leave" className="link">
          Review <ArrowRight />
        </Link>
      </div>
      {!queue.length ? (
        <Empty>All caught up. No requests to review.</Empty>
      ) : (
        queue.slice(0, 4).map((r) => (
          <div key={r.id} className="between summaryItem">
            <Identity person={find(r.person)} />
            <span>{r.kind === 'Correction' ? 'Attendance correction' : r.kind + ' leave'}</span>
            <span>{dateLabel(r.from, { day: 'numeric', month: 'short' })}</span>
          </div>
        ))
      )}
    </section>
  )
}
export function Overview() {
  const { user, data } = useApp()
  const manager = canManage(user)
  const active = data.people.filter((p) => p.active).length
  return (
    <>
      <Heading
        title={'Welcome back, ' + user.name.split(' ')[0]}
        detail={
          manager
            ? user.role + ' workspace · ' + active + ' active employees'
            : 'Here’s your workday at a glance.'
        }
      >
        <Link className="primary" to={manager ? '/people?new=1' : '/leave?new=1'}>
          {manager ? <UserPlus /> : <Plus />}
          {manager ? 'Add employee' : 'Request leave'}
        </Link>
      </Heading>
      <div className="overview">
        <TimeCard />
        <Balance />
        {manager ? <Pending /> : <Recent />}
        <Holidays short />
      </div>
      {manager && (
        <div className="card strip between">
          <div className="row">
            <Clock3 />
            Team attendance
          </div>
          <Link className="link" to="/attendance?team=1">
            View records <ArrowRight />
          </Link>
        </div>
      )}
    </>
  )
}
