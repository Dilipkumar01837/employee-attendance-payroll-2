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
// Operational attendance contract from data_engineering. IDs are opaque strings.
export type Shift = {
  record_id: string
  person: string
  date: string
  state: 'closed' | 'ongoing' | 'leave' | 'absent'
  start: string | null
  end: string | null
  working_hours: number | null
}
export type AttendanceStatus = 'Present' | 'Working' | 'Incomplete' | 'On leave' | 'Absent'
export function attendanceStatus(s: Shift, today: string): AttendanceStatus {
  if (s.state === 'leave') return 'On leave'
  if (s.state === 'absent') return 'Absent'
  if (s.state === 'ongoing' && s.date === today && s.start && !s.end) return 'Working'
  if (s.state === 'closed' && s.start && s.end && secs(s.end) > secs(s.start)) return 'Present'
  return 'Incomplete'
}
export function isWorkedRecord(s: Shift) {
  return s.state === 'closed' || s.state === 'ongoing'
}
export function recordedHours(s: Shift) {
  if (
    !isWorkedRecord(s) ||
    s.working_hours === null ||
    !Number.isFinite(s.working_hours) ||
    s.working_hours < 0 ||
    s.working_hours > 24
  )
    return '—'
  const minutes = Math.round(s.working_hours * 60)
  return Math.floor(minutes / 60) + 'h ' + pad(minutes % 60) + 'm'
}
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
type SlipBase = {
  id: string
  person: string
  issuedTo?: Pick<Person, 'name' | 'dept' | 'title'>
  month: string
  basic: number
  gross: number
  net: number
  status: 'Draft' | 'Reviewed' | 'Approved'
}
export type Slip = SlipBase &
  (
    | { breakdown?: 'detailed'; housing: number; allowance: number; pension: number; tax: number }
    | {
        breakdown: 'aggregate'
        allowances: number
        deductions: number
        issuedName: string
        generatedAt: string
      }
  )
export type GeneratedPayroll = {
  employee_id: string
  employee_name: string
  payroll_month: string
  basic_salary: string
  allowances: string
  gross_salary: string
  deductions: string
  net_salary: string
  generated_at: string
}
export type PayrollMetadata = Pick<SlipBase, 'id' | 'status' | 'issuedTo'>

const payrollMonths = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
function paise(n: number): number | null {
  if (!Number.isFinite(n) || n < 0) return null
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(n))
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) ? cents : null
}
function suppliedMoney(value: string): number {
  // The generator supplies canonical two-decimal strings, not JS floats.
  if (typeof value !== 'string' || !/^\d+\.\d{2}$/.test(value))
    throw Error('Invalid supplied payroll amount.')
  const [rupees, fraction] = value.split('.')
  const expected = Number(rupees) * 100 + Number(fraction)
  const amount = Number(value)
  if (!Number.isSafeInteger(expected) || paise(amount) !== expected)
    throw Error('Supplied payroll amount exceeds supported precision.')
  return amount
}
function payrollMonth(value: string): string {
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return value
  const match = /^([A-Za-z]+)-(\d{4})$/.exec(value)
  const index = match ? payrollMonths.indexOf(match[1]) : -1
  if (!match || index < 0) throw Error('Invalid supplied payroll month.')
  return match[2] + '-' + pad(index + 1)
}
// Presentation-only mapping. Authentication, approval, IDs and snapshots must be supplied by the API.
export function mapGeneratedPayroll(row: GeneratedPayroll, meta: PayrollMetadata): Slip {
  if (
    !row.employee_id?.trim() ||
    !row.employee_name?.trim() ||
    !meta.id?.trim() ||
    !['Draft', 'Reviewed', 'Approved'].includes(meta.status)
  )
    throw Error('Missing payroll identity or workflow metadata.')
  if (meta.issuedTo && meta.issuedTo.name !== row.employee_name)
    throw Error('Issued employee name does not match the payroll record.')
  return {
    ...meta,
    breakdown: 'aggregate',
    person: row.employee_id,
    issuedName: row.employee_name,
    generatedAt: row.generated_at,
    month: payrollMonth(row.payroll_month),
    basic: suppliedMoney(row.basic_salary),
    allowances: suppliedMoney(row.allowances),
    deductions: suppliedMoney(row.deductions),
    gross: suppliedMoney(row.gross_salary),
    net: suppliedMoney(row.net_salary),
  }
}
export type Data = { people: Person[]; shifts: Shift[]; requests: Request[]; slips: Slip[] }
export const demoUsers = [
  { id: 'WF-101', role: 'Employee', email: 'ananya@example.test' },
  { id: 'WF-102', role: 'HR', email: 'kabir@example.test' },
  { id: 'WF-103', role: 'Admin', email: 'meera@example.test' },
] as const
export const demoPassword = 'Workday26'
export function nextDemoEmployeeId(people: Pick<Person, 'id'>[]) {
  const used = new Set(people.map((p) => p.id))
  let serial = 1
  while (used.has('DEMO-EMP-' + serial)) serial++
  return 'DEMO-EMP-' + serial
}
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
export function clock(time?: string | null, seconds = false) {
  if (!time) return '—'
  const [h, m, s] = time.split(':')
  return pad(+h % 12 || 12) + ':' + m + (seconds ? ':' + (s ?? '00') : '') + (+h >= 12 ? ' PM' : ' AM')
}
const secs = (s: string) => s.split(':').reduce((v, n, i) => v + Number(n) * [3600, 60, 1][i], 0)
export function duration(start: string | null, end?: string | null) {
  if (!start || !end || secs(end) < secs(start)) return '—'
  const m = Math.floor(Math.max(0, secs(end) - secs(start)) / 60)
  return Math.floor(m / 60) + 'h ' + pad(m % 60) + 'm'
}
export const money = (n: number) =>
  '₹' +
  n.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })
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
  if (!from || !to || from > to) return 0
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
          r.from <= year + '-12-31' && r.to >= year + '-01-01' &&
          (r.status === 'Pending' || r.status === 'Approved'),
      )
      .reduce((n, r) => n + businessDays(
        r.from < year + '-01-01' ? year + '-01-01' : r.from,
        r.to > year + '-12-31' ? year + '-12-31' : r.to,
      ), 0)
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
    if (!data.shifts.some((s) => s.person === person && s.date === from && isWorkedRecord(s)))
      return 'Choose an existing attendance record.'
    if (!req.start || !req.end || req.end <= req.start) return 'Check-out must be later than check-in.'
    if (approvedLeave || existing.some((r) => r.kind === 'Correction' && r.status === 'Pending'))
      return 'There is already a request for this date.'
  } else {
    if (from < today) return 'Leave cannot begin in the past.'
    if ((Date.parse(to) - Date.parse(from)) / 86400000 > 366) return 'Choose a date range of up to one year.'
    const days = businessDays(from, to)
    if (!days) return 'Choose at least one working day. Weekends and company holidays are excluded.'
    if (existing.some((r) => r.kind !== 'Correction'))
      return 'These dates overlap another leave request.'
    if (
      data.shifts.some(
        (s) => s.person === person && s.date >= from && s.date <= to && isWorkedRecord(s),
      )
    )
      return 'Attendance already exists in this period.'
    const years = Array.from({ length: Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 1 }, (_, i) => String(Number(from.slice(0, 4)) + i))
    if (years.some((year) => businessDays(
      from < year + '-01-01' ? year + '-01-01' : from,
      to > year + '-12-31' ? year + '-12-31' : to,
    ) > remaining(data, person, year, kind)))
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
        s.person === r.person && s.date === r.from && isWorkedRecord(s)
          ? {
              ...s,
              state: 'closed',
              start: r.start,
              end: r.end,
              working_hours: (secs(r.end) - secs(r.start)) / 3600,
            }
          : s,
      )
    } else if (
      shifts.some(
        (s) => s.person === r.person && s.date >= r.from && s.date <= r.to && isWorkedRecord(s),
      )
    )
      throw Error('Attendance already exists for these dates. Review the record before approving.')
    else {
      shifts = shifts.map((s) =>
        s.person === r.person &&
        s.date >= r.from &&
        s.date <= r.to &&
        s.state === 'absent' &&
        workday(s.date)
          ? { ...s, state: 'leave', start: null, end: null, working_hours: null }
          : s,
      )
    }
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
    if (entry) throw Error('An attendance record already exists for today.')
    return {
      ...data,
      shifts: [
        {
          record_id: 'DEMO-' + user.id + '-' + date,
          person: user.id,
          date,
          state: 'ongoing',
          start: time,
          end: null,
          working_hours: null,
        },
        ...data.shifts,
      ],
    }
  }
  if (
    !entry ||
    entry.state !== 'ongoing' ||
    !entry.start ||
    entry.end ||
    secs(time) <= secs(entry.start)
  )
    throw Error('Check out after your check-in time.')
  const elapsed = (secs(time) - secs(entry.start)) / 3600
  return {
    ...data,
    shifts: data.shifts.map((s) =>
      s === entry ? { ...s, state: 'closed', end: time, working_hours: elapsed } : s,
    ),
  }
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
export function statementDeductions(s: Slip) {
  if (s.breakdown === 'aggregate') return s.deductions
  const pension = paise(s.pension),
    tax = paise(s.tax)
  return pension === null || tax === null ? NaN : (pension + tax) / 100
}
export function statementReady(s: Slip) {
  const components =
    s.breakdown === 'aggregate'
      ? [s.basic, s.allowances, s.deductions, s.gross, s.net]
      : [s.basic, s.housing, s.allowance, s.pension, s.tax, s.gross, s.net]
  if (!components.every((n) => paise(n) !== null)) return false
  const cents = components.map((n) => paise(n)!)
  if (s.breakdown === 'aggregate') {
    const [basic, allowances, deductions, gross, net] = cents
    return basic + allowances === gross && gross - deductions === net
  }
  const [basic, housing, allowance, pension, tax, gross, net] = cents
  return basic + housing + allowance === gross && gross - pension - tax === net
}
export function visibleSlips(data: Data, user: Person) {
  return data.slips.filter((s) => canManage(user) || (s.person === user.id && s.status === 'Approved'))
}
export function advanceSlip(data: Data, actor: Person, id: string): Data {
  const s = data.slips.find((item) => item.id === id)
  if (
    !s ||
    !statementReady(s) ||
    !s.issuedTo ||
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
