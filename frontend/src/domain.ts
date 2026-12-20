export type Role = 'Employee' | 'HR' | 'Admin'
export type Person = {
  id: string
  name: string
  email: string
  title: string
  dept: string
  role: Role
  joined: string
  active: boolean
}
export type Shift = { person: string; date: string; start: string; end?: string }
export type Decision = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled'
export const budgets = { Casual: 12, Sick: 8, Earned: 15 }
export type LeaveType = keyof typeof budgets
export type Request = {
  id: string
  person: string
  from: string
  to: string
  reason: string
  status: Decision
} & ({ kind: LeaveType } | { kind: 'Correction'; start: string; end: string })
export type Slip = {
  id: string
  person: string
  issuedTo: Pick<Person, 'name' | 'dept' | 'title'>
  month: string
  basic: number
  housing: number
  allowance: number
  pension: number
  tax: number
  net: number
  status: 'Draft' | 'Reviewed' | 'Approved'
}
export type Data = { people: Person[]; shifts: Shift[]; requests: Request[]; slips: Slip[] }
export const demoUsers = [
  { id: 'WF-101', role: 'Employee', email: 'ananya@example.test' },
  { id: 'WF-102', role: 'HR', email: 'kabir@example.test' },
  { id: 'WF-103', role: 'Admin', email: 'meera@example.test' },
] as const
export const demoPassword = 'Workday26'
export const canManage = (person: Person) => person.role !== 'Employee'
export const pad = (n: number) => String(n).padStart(2, '0')
// Use calendar dates for leave and payroll. Shift timestamps are wall times in Asia/Kolkata.
export function ist(now = new Date()) {
  const value = new Date(now.getTime() + 330 * 60000).toISOString()
  return { date: value.slice(0, 10), time: value.slice(11, 19) }
}
export function offset(date: string, days: number) {
  const value = new Date(date + 'T00:00:00Z')
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}
export function dateLabel(
  date: string,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })
}
export const monthLabel = (month: string) =>
  dateLabel(month + '-01', { month: 'long', year: 'numeric' })
export function shiftMonth(date: string, n: number) {
  const d = new Date(date.slice(0, 7) + '-01T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 7)
}
export function clock(time?: string, seconds = false) {
  if (!time) return '—'
  const [h, m, s] = time.split(':')
  return pad(+h % 12 || 12) + ':' + m + (seconds ? ':' + (s ?? '00') : '') + (+h >= 12 ? ' PM' : ' AM')
}
const secs = (s: string) => s.split(':').reduce((v, n, i) => v + Number(n) * [3600, 60, 1][i], 0)
export function duration(start: string, end?: string) {
  if (!end) return '—'
  const m = Math.floor(Math.max(0, secs(end) - secs(start)) / 60)
  return Math.floor(m / 60) + 'h ' + pad(m % 60) + 'm'
}
export const money = (n: number) => '₹' + n.toLocaleString('en-IN')
const holidays: Record<string, string> = {
  '01-01': 'New Year’s Day',
  '01-26': 'Republic Day',
  '05-01': 'Labour Day',
  '08-15': 'Independence Day',
  '10-02': 'Gandhi Jayanti',
  '11-01': 'Karnataka Rajyotsava',
  '12-25': 'Christmas Day',
}
export function upcoming(today: string) {
  const year = Number(today.slice(0, 4))
  return [year, year + 1]
    .flatMap((y) => Object.entries(holidays).map(([d, name]) => ({ date: y + '-' + d, name })))
    .filter((h) => h.date >= today)
}
export function workday(date: string) {
  return !holidays[date.slice(5)] && ![0, 6].includes(new Date(date + 'T00:00:00Z').getUTCDay())
}
export function businessDays(from: string, to: string) {
  if (!from || !to || from > to || from.slice(0, 4) !== to.slice(0, 4)) return 0
  let days = 0
  for (let d = from; d <= to; d = offset(d, 1)) if (workday(d)) days++
  return days
}
export function remaining(data: Data, id: string, year: string, kind: LeaveType) {
  return (
    budgets[kind] -
    data.requests
      .filter(
        (r) =>
          r.person === id &&
          r.kind === kind &&
          r.from.startsWith(year) &&
          (r.status === 'Pending' || r.status === 'Approved'),
      )
      .reduce((n, r) => n + businessDays(r.from, r.to), 0)
  )
}
export function validateRequest(req: Request, data: Data, today: string) {
  const { person, from, to, reason, kind } = req
  if (!from || !to || from > to) return 'Choose an end date on or after the start date.'
  if (reason.trim().length < 4 || reason.length > 300)
    return 'Enter a reason between 4 and 300 characters.'
  const existing = data.requests.filter(
    (r) =>
      r.person === person &&
      (r.status === 'Pending' || r.status === 'Approved') &&
      from <= r.to &&
      to >= r.from,
  )
  const approvedLeave = existing.some((r) => r.kind !== 'Correction' && r.status === 'Approved')
  if (kind === 'Correction') {
    if (from !== to || from >= today) return 'Choose a past date to correct.'
    if (!data.shifts.some((s) => s.person === person && s.date === from))
      return 'Choose an existing attendance record.'
    if (!req.start || !req.end || req.end <= req.start) return 'Check-out must be later than check-in.'
    if (approvedLeave || existing.some((r) => r.kind === 'Correction' && r.status === 'Pending'))
      return 'There is already a request for this date.'
  } else {
    if (from < today) return 'Leave cannot begin in the past.'
    if (from.slice(0, 4) !== to.slice(0, 4)) return 'Submit a separate request for each calendar year.'
    const days = businessDays(from, to)
    if (!days) return 'Choose at least one working day. Weekends and company holidays are excluded.'
    if (existing.some((r) => r.kind !== 'Correction'))
      return 'These dates overlap another leave request.'
    if (data.shifts.some((s) => s.person === person && s.date >= from && s.date <= to))
      return 'Attendance already exists in this period.'
    if (days > remaining(data, person, from.slice(0, 4), kind))
      return 'There are not enough days left for this leave type.'
  }
  return ''
}
export function onLeave(data: Data, id: string, today: string) {
  return data.requests.some(
    (r) =>
      r.kind !== 'Correction' &&
      r.person === id &&
      r.status === 'Approved' &&
      r.from <= today &&
      r.to >= today &&
      workday(today),
  )
}
export function decide(
  data: Data,
  actor: Person,
  id: string,
  status: Exclude<Decision, 'Pending'>,
): Data {
  const r = data.requests.find((item) => item.id === id)
  if (!r || r.status !== 'Pending') throw Error('This request is no longer pending.')
  if (status === 'Cancelled' ? actor.id !== r.person : !canManage(actor) || actor.id === r.person)
    throw Error('You cannot make this decision.')
  let shifts = data.shifts
  if (status === 'Approved') {
    if (r.kind === 'Correction') {
      shifts = shifts.map((s) =>
        s.person === r.person && s.date === r.from ? { ...s, start: r.start, end: r.end } : s,
      )
    } else if (shifts.some((s) => s.person === r.person && s.date >= r.from && s.date <= r.to))
      throw Error('Attendance already exists for these dates. Review the record before approving.')
  }
  return {
    ...data,
    shifts,
    requests: data.requests.map((item) => (item.id === id ? { ...item, status } : item)),
  }
}
export function punch(data: Data, user: Person, action: 'in' | 'out', now = ist()): Data {
  const { date, time } = now
  const entry = data.shifts.find((s) => s.date === date && s.person === user.id)
  if (onLeave(data, user.id, date)) throw Error('You are on approved leave today.')
  if (action === 'in') {
    if (entry) throw Error('Already checked in today.')
    return { ...data, shifts: [{ person: user.id, date, start: time }, ...data.shifts] }
  }
  if (!entry || entry.end || secs(time) <= secs(entry.start))
    throw Error('Check out after your check-in time.')
  return { ...data, shifts: data.shifts.map((s) => (s === entry ? { ...s, end: time } : s)) }
}
export function validatePerson(p: Person, people: Person[], today: string) {
  if (p.name.trim().length < 2 || p.title.trim().length < 2 || !p.dept.trim())
    return 'Enter a name, department and job title.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) return 'Enter a valid work email.'
  if (people.some((x) => x.id !== p.id && x.email.toLowerCase() === p.email.toLowerCase()))
    return 'Another employee already uses that email.'
  if (!p.joined || p.joined > today) return 'Choose a joining date on or before today.'
  return ''
}
export function visibleSlips(data: Data, user: Person) {
  return data.slips.filter((s) => canManage(user) || (s.person === user.id && s.status === 'Approved'))
}
export function advanceSlip(data: Data, actor: Person, id: string): Data {
  const s = data.slips.find((item) => item.id === id)
  if (
    !s ||
    !canManage(actor) ||
    s.person === actor.id ||
    s.status === 'Approved' ||
    (s.status === 'Reviewed' && actor.role !== 'Admin')
  )
    throw Error('This payroll action is unavailable.')
  return {
    ...data,
    slips: data.slips.map((item) =>
      item === s ? { ...item, status: s.status === 'Draft' ? 'Reviewed' : 'Approved' } : item,
    ),
  }
}
