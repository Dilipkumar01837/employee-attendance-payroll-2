import { demoUsers, ist, offset, pad, shiftMonth, workday, mapGeneratedPayroll } from './domain.ts'
import type { Data, Person, Shift, Slip, Request } from './domain.ts'

export const departments = ['Engineering', 'People', 'Design', 'Operations', 'Marketing', 'Finance']
const team = [
  ['Ananya Rao', 'Product Designer', 'Design'],
  ['Kabir Sen', 'HR Manager', 'People'],
  ['Meera Shah', 'Operations Lead', 'Operations'],
  ['Vikram Nair', 'Backend Developer', 'Engineering'],
  ['Tara Iyer', 'Accountant', 'Finance'],
  ['Arjun Das', 'Product Manager', 'Operations'],
  ['Sara Thomas', 'Visual Designer', 'Design'],
  ['Neel Joshi', 'Frontend Developer', 'Engineering'],
  ['Ishita Roy', 'Brand Strategist', 'Marketing'],
  ['Adil Khan', 'Data Analyst', 'Engineering'],
  ['Nisha Jain', 'Recruiter', 'People'],
  ['Kiran Dev', 'Finance Associate', 'Finance'],
  ['Rhea Pai', 'QA Engineer', 'Engineering'],
  ['Manu Raj', 'Office Coordinator', 'Operations'],
]
// All records are fictional. Dates follow the demo clock to keep the workflows usable year round.
export function fixtures(today = ist().date): Data {
  const people: Person[] = team.map(([name, title, dept], i) => ({
    name,
    title,
    dept,
    id: 'WF-' + (101 + i),
    role: demoUsers[i]?.role ?? 'Employee',
    joined: offset(today, -820 + 32 * i),
    active: true,
    email: name.split(' ')[0].toLowerCase() + '@example.test',
  }))
  const past: string[] = []
  for (let d = offset(today, -1); past.length < 36; d = offset(d, -1)) if (workday(d)) past.push(d)
  const nextWorkday = (n: number) => {
    let d = offset(today, n)
    while (!workday(d)) d = offset(d, 1)
    return d
  }
  const requests: Request[] = []
  function leave(
    i: number,
    day: string,
    kind: 'Earned' | 'Casual' | 'Sick',
    status: 'Approved' | 'Pending',
    reason: string,
  ) {
    requests.push({
      id: 'LV-' + (requests.length + 1),
      person: people[i].id,
      kind,
      from: day,
      to: day,
      status,
      reason,
    })
  }
  leave(3, nextWorkday(3), 'Casual', 'Pending', 'Family celebration')
  leave(6, nextWorkday(6), 'Earned', 'Pending', 'Personal travel')
  leave(8, nextWorkday(9), 'Casual', 'Pending', 'Moving home')
  leave(5, nextWorkday(5), 'Earned', 'Approved', 'Family trip')
  leave(0, past[8], 'Casual', 'Approved', 'Personal appointment')
  leave(0, past[14], 'Sick', 'Approved', 'Recovery day')
  leave(0, past[21], 'Earned', 'Approved', 'Travel day')
  const shifts: Shift[] = []
  for (const [index, date] of past.entries())
    for (const [i, p] of people.entries()) {
      const record_id = 'DEMO-' + p.id + '-' + date
      const leave = requests.some((r) => r.person === p.id && r.from === date)
      const absent = index === 7 && i === 0
      if (leave || absent) {
        shifts.push({
          record_id,
          person: p.id,
          date,
          state: leave ? 'leave' : 'absent',
          start: null,
          end: null,
          working_hours: null,
        })
        continue
      }
      const mins = (i * 7 + index * 17 + 4) % 29
      const endMinute = (mins + index * 5 + 6) % 45
      const incomplete = index === 4 && i === 0
      shifts.push({
        record_id,
        person: p.id,
        date,
        state: 'closed',
        start: '09:' + pad(mins),
        end: incomplete ? null : '18:' + pad(endMinute),
        working_hours: incomplete ? null : Math.round((9 + (endMinute - mins) / 60) * 100) / 100,
      })
    }
  requests.push({
    id: 'CR-1',
    person: people[4].id,
    from: past[1],
    to: past[1],
    kind: 'Correction',
    start: '09:15',
    end: '18:10',
    reason: 'Missed my regular check-out time',
    status: 'Pending',
  })
  const slips: Slip[] = []
  // Sample statement amounts supplied to the view, not a payroll engine.
  for (let n = 0; n <= 8; n++)
    for (const [i, p] of people.entries()) {
      const month = shiftMonth(today, -n)
      const basic = 40000 + i * 1200,
        housing = 16000,
        allowance = 8500,
        pension = 2400,
        tax = 3100
      if (i === 0 && n === 1) {
        // Synthetic payload shaped like the teammate generator; approval is explicitly demo metadata.
        slips.push(
          mapGeneratedPayroll(
            {
              employee_id: p.id,
              employee_name: p.name,
              payroll_month: month,
              basic_salary: '40000.25',
              allowances: '24500.30',
              gross_salary: '64500.55',
              deductions: '5500.10',
              net_salary: '59000.45',
              generated_at: month + '-28T10:00:00',
            },
            {
              id: p.id + '-' + month,
              status: 'Approved',
              issuedTo: { name: p.name, dept: p.dept, title: p.title },
            },
          ),
        )
        continue
      }
      slips.push({
        person: p.id,
        issuedTo: { name: p.name, dept: p.dept, title: p.title },
        id: p.id + '-' + month,
        month,
        basic,
        housing,
        allowance,
        gross: basic + housing + allowance,
        pension,
        tax,
        net: basic + housing + allowance - pension - tax,
        status: n ? 'Approved' : i % 2 ? 'Reviewed' : 'Draft',
      })
    }
  return { people, shifts, requests, slips }
}
