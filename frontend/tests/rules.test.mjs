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
})
test('leave validates dates, reasons, overlapping intervals and annual budgets', () => {
  assert.equal(validateRequest(req, data, today), '')
  for (const patch of [
    { to: '2026-12-19' },
    { from: '2026-12-19' },
    { reason: '   ' },
    { to: '2027-01-02' },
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
  assert.deepEqual(changes, [{ person: cr.person, date: cr.from, start: cr.start, end: cr.end }])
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
  for (const s of data.slips) assert.equal(s.basic + s.housing + s.allowance - s.tax - s.pension, s.net)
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
