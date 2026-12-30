import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixtures } from '../src/fixtures.ts'
import {
  ist,
  offset,
  workday,
  clock,
  duration,
  businessDays,
  remaining,
  validateRequest,
  validatePerson,
  punch,
  decide,
  visibleSlips,
  advanceSlip,
  attendanceStatus,
  recordedHours,
  statementReady,
  mapGeneratedPayroll,
  statementDeductions,
  nextDemoEmployeeId,
} from '../src/domain.ts'

const today = '2026-12-20'
const data = fixtures(today)
const [employee, hr, admin] = data.people
const req = {
  id: 'abc',
  person: employee.id,
  kind: 'Casual',
  reason: 'Personal trip',
  from: '2026-12-21',
  to: '2026-12-22',
  status: 'Pending',
}
const requested = { ...data, requests: [req, ...data.requests] }

test('IST rolls to the new year at 18:30 UTC', () => {
  assert.deepEqual(ist(new Date('2026-12-31T18:30:00Z')), { date: '2027-01-01', time: '00:00:00' })
  assert.equal(clock('00:00:01', true), '12:00:01 AM')
  assert.equal(clock('12:30'), '12:30 PM')
  assert.equal(offset('2024-02-28', 1), '2024-02-29')
})
test('weekends and office holidays do not consume leave', () => {
  assert.equal(workday(today), false)
  assert.equal(businessDays('2026-12-24', '2026-12-28'), 2)
  assert.equal(businessDays('2026-12-25', '2026-12-27'), 0)
  assert.equal(businessDays('2026-12-31', '2027-01-01'), 1)
})
test('leave validates dates, reasons, overlapping intervals and annual budgets', () => {
  assert.equal(validateRequest(req, data, today), '')
  assert.equal(validateRequest({ ...req, from: '2026-12-31', to: '2027-01-01' }, data, today), '')
  for (const patch of [
    { to: '2026-12-19' },
    { from: '2026-12-19' },
    { reason: '   ' },
    { from: '2026-12-25', to: '2026-12-25' },
  ]) {
    assert.ok(validateRequest({ ...req, ...patch }, data, today))
  }
  assert.match(validateRequest({ ...req, from: req.to }, requested, today), /overlap/)
  assert.match(validateRequest({ ...req, from: '2027-01-05', to: '2027-02-01' }, data, today), /enough/)
})
test('pending leave reserves days and withdrawing restores them', () => {
  const before = remaining(data, employee.id, '2026', 'Casual')
  assert.equal(remaining(requested, employee.id, '2026', 'Casual'), before - 2)
  assert.equal(
    remaining(decide(requested, employee, 'abc', 'Cancelled'), employee.id, '2026', 'Casual'),
    before,
  )
})
test('no self-approval, duplicate approval or cancellation on behalf of someone else', () => {
  assert.throws(() => decide(requested, employee, 'abc', 'Approved'))
  assert.throws(() => decide(requested, hr, 'abc', 'Cancelled'))
  assert.throws(() =>
    decide({ ...requested, requests: [{ ...req, person: admin.id }] }, admin, 'abc', 'Approved'),
  )
  const approved = decide(requested, hr, 'abc', 'Approved')
  assert.throws(() => decide(approved, admin, 'abc', 'Rejected'))
  assert.throws(() => punch(approved, employee, 'in', { date: req.from, time: '09:00' }))
})
test('a correction changes only the approved day', () => {
  const cr = data.requests.find((r) => r.kind === 'Correction')
  const updated = decide(data, hr, cr.id, 'Approved')
  const changes = updated.shifts.filter((s, i) => s !== data.shifts[i])
  assert.equal(changes.length, 1)
  assert.equal(
    changes[0].record_id,
    data.shifts.find((s) => s.person === cr.person && s.date === cr.from).record_id,
  )
  assert.equal(changes[0].state, 'closed')
  assert.equal(changes[0].start, cr.start)
  assert.equal(changes[0].end, cr.end)
  assert.equal(recordedHours(changes[0]), '8h 55m')
  assert.ok(validateRequest({ ...cr, end: '07:00' }, data, today))
})
test('one check-in and one later check-out per IST date', () => {
  const now = { date: today, time: '09:22:11' }
  assert.throws(() => punch(data, employee, 'out', now))
  const working = punch(data, employee, 'in', now)
  assert.throws(() => punch(working, employee, 'in', now))
  assert.throws(() => punch(working, employee, 'out', now))
  const done = punch(working, employee, 'out', { ...now, time: '18:30:10' })
  assert.equal(duration(done.shifts[0].start, done.shifts[0].end), '9h 07m')
  assert.throws(() => punch(done, employee, 'out', { ...now, time: '19:00:00' }))
})
test('directory rejects duplicate emails, missing fields and future joining dates', () => {
  assert.equal(validatePerson(employee, data.people, today), '')
  assert.ok(validatePerson({ ...employee, email: hr.email.toUpperCase() }, data.people, today))
  assert.ok(validatePerson({ ...employee, name: '   ' }, data.people, today))
  assert.ok(validatePerson({ ...employee, joined: '2027-01-01' }, data.people, today))
})
test('all fixture net amounts reconcile and employee sees only their approved slips', () => {
  for (const s of data.slips) assert.equal(statementReady(s), true)
  const mine = visibleSlips(data, employee)
  assert.equal(mine.length, 8)
  assert.ok(mine.every((s) => s.person === employee.id && s.status === 'Approved'))
})
test('payroll requires review, then admin approval; staff cannot approve their own slip', () => {
  const first = data.slips[0]
  assert.throws(() => advanceSlip(data, employee, first.id))
  const reviewed = advanceSlip(data, hr, first.id)
  assert.throws(() => advanceSlip(reviewed, hr, first.id))
  const released = advanceSlip(reviewed, admin, first.id)
  assert.equal(visibleSlips(released, employee).length, 9)
  assert.throws(() => advanceSlip(released, admin, first.id))
  assert.throws(() => advanceSlip(data, admin, data.slips[2].id))
})

test('published operational attendance states keep missing times distinct from absence and leave', () => {
  const row = {
    record_id: 'R1',
    person: 'WF-000101',
    date: today,
    start: null,
    end: null,
    working_hours: null,
  }
  assert.equal(attendanceStatus({ ...row, state: 'leave' }, today), 'On leave')
  assert.equal(attendanceStatus({ ...row, state: 'absent' }, today), 'Absent')
  assert.equal(attendanceStatus({ ...row, state: 'closed', start: '09:00' }, today), 'Incomplete')
  assert.equal(attendanceStatus({ ...row, state: 'closed', end: '18:00' }, today), 'Incomplete')
  assert.equal(
    attendanceStatus({ ...row, state: 'closed', start: '18:00', end: '09:00' }, today),
    'Incomplete',
  )
  assert.equal(attendanceStatus({ ...row, state: 'ongoing', start: '09:00' }, today), 'Working')
  assert.equal(
    attendanceStatus({ ...row, state: 'ongoing', start: '09:00' }, '2026-12-21'),
    'Incomplete',
  )
  assert.equal(clock(null), '—')
  assert.equal(duration(null, '18:00'), '—')
  assert.equal(recordedHours({ ...row, state: 'absent' }), '—')
  assert.equal(
    recordedHours({ ...row, state: 'closed', start: '09:00', end: '18:00', working_hours: 8.5 }),
    '8h 30m',
  )
})
test('sample non-working records carry null fields and stable opaque IDs', () => {
  const rows = data.shifts.filter((s) => ['leave', 'absent'].includes(s.state))
  assert.ok(rows.some((s) => s.state === 'leave'))
  assert.ok(rows.some((s) => s.state === 'absent'))
  assert.ok(rows.every((s) => s.start === null && s.end === null && s.working_hours === null))
  assert.equal(new Set(data.shifts.map((s) => s.record_id)).size, data.shifts.length)
  assert.throws(() =>
    punch({ ...data, shifts: [{ ...rows[0], date: today, person: employee.id }] }, employee, 'out', {
      date: today,
      time: '18:00',
    }),
  )
  const absent = rows.find((s) => s.state === 'absent')
  assert.match(
    validateRequest(
      {
        ...req,
        person: absent.person,
        from: absent.date,
        to: absent.date,
        kind: 'Correction',
        start: '09:00',
        end: '18:00',
      },
      data,
      today,
    ),
    /existing attendance/,
  )
})
test('recorded payroll totals stay authoritative and incomplete statements cannot advance', () => {
  const slip = data.slips[0]
  for (const patch of [
    { gross: 1 },
    { net: 1 },
    { basic: NaN },
    { net: -1 },
    { issuedTo: undefined },
  ]) {
    const candidate = { ...slip, ...patch }
    assert.throws(() => advanceSlip({ ...data, slips: [candidate] }, hr, slip.id))
  }
  assert.equal(statementReady({ ...slip, gross: slip.gross + 1 }), false)
})

test('demo onboarding does not coerce or collide with IDs from either teammate generator', () => {
  const people = [{ id: 'WF-101' }, { id: 'WF-000101' }, { id: 'opaque-id' }, { id: 'DEMO-EMP-1' }]
  assert.equal(nextDemoEmployeeId(people), 'DEMO-EMP-2')
})

test('published aggregate payroll maps exact decimal strings and month without inferring approval', () => {
  const row = {
    employee_id: 'EMP002',
    employee_name: 'Rahul',
    payroll_month: 'January-2027',
    basic_salary: '30000.25',
    allowances: '5000.30',
    gross_salary: '35000.55',
    deductions: '2000.10',
    net_salary: '33000.45',
    generated_at: '2027-01-31T10:00:00',
  }
  const s = mapGeneratedPayroll(row, { id: 'record-1', status: 'Draft' })
  assert.equal(s.person, 'EMP002')
  assert.equal(s.month, '2027-01')
  assert.equal(s.status, 'Draft')
  assert.equal(s.issuedTo, undefined)
  assert.equal(s.gross, 35000.55)
  assert.equal(s.net, 33000.45)
  assert.equal(statementDeductions(s), 2000.1)
  assert.equal(statementReady(s), true)
  assert.equal(statementReady({ ...s, net: 33000.46 }), false)
  assert.throws(() => advanceSlip({ ...data, slips: [s] }, hr, s.id))
  for (const patch of [
    { basic_salary: '1.001' },
    { deductions: 'NaN' },
    { payroll_month: 'SomeMonth-2027' },
    { net_salary: '-1.00' },
  ])
    assert.throws(() => mapGeneratedPayroll({ ...row, ...patch }, { id: 'record-1', status: 'Draft' }))
  assert.throws(() => mapGeneratedPayroll(row, { id: 'record-1', status: undefined }))
  assert.throws(() =>
    mapGeneratedPayroll(row, {
      id: 'record-1',
      status: 'Draft',
      issuedTo: { name: 'Wrong', dept: 'Finance', title: 'Test' },
    }),
  )
})

test('GenAI navigation has a conservative role boundary and unique mount paths', async () => {
  const { canOpenInsight, insightRoutes } = await import('../src/insightsContract.ts')
  assert.equal(new Set(Object.values(insightRoutes).map((r) => r.path)).size, 4)
  for (const module of Object.keys(insightRoutes)) {
    assert.equal(canOpenInsight('HR', module), true)
    assert.equal(canOpenInsight('Admin', module), true)
    assert.equal(canOpenInsight('Employee', module), module === 'assistant')
  }
})
