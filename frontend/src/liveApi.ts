// Explicit opt-in. The original offline demonstration remains unchanged.
import type { Data, Person } from './domain'
export const liveMode = import.meta.env.MODE === 'connected'
let token = ''
export function clearSession() {
  token = ''
}
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/api' + path, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    if (response.status === 401 && token) {
      clearSession()
      window.dispatchEvent(new Event('workforce-session-ended'))
    }
    const details = await response.json().catch(() => ({}))
    throw Error(
      typeof details.detail === 'string' ? details.detail : 'Request failed (' + response.status + ').',
    )
  }
  if (response.status === 204) return undefined as T
  if (response.headers.get('content-type')?.includes('application/pdf'))
    return (await response.blob()) as T
  if (response.headers.get('content-type')?.includes('text/plain')) return (await response.text()) as T
  return response.json()
}
export async function signIn(email: string, password: string) {
  const result = await api<{ access_token: string; user: Person }>('/auth/login', 'POST', {
    email,
    password,
  })
  token = result.access_token
  try {
    return { user: result.user, data: await api<Data>('/workspace') }
  } catch (error) {
    clearSession()
    throw error
  }
}
export async function signOut() {
  try {
    await api('/auth/logout', 'POST')
  } finally {
    clearSession()
  }
}
const changed = <T>(before: T[], after: T[], key: (v: T) => string) =>
  after.filter((v) => JSON.stringify(before.find((old) => key(old) === key(v))) !== JSON.stringify(v))
const employeeBody = (p: Person) => ({
  name: p.name,
  email: p.email,
  dept: p.dept,
  title: p.title,
  joined: p.joined,
})
// Translate the existing UI's single-intent update into a narrow server operation.
// Never send the entire workspace or trust the browser's identity/amounts/clock.
export async function applyIntent(before: Data, after: Data) {
  const people = changed(before.people, after.people, (p) => p.id)
  const requests = changed(before.requests, after.requests, (r) => r.id)
  const slips = changed(before.slips, after.slips, (s) => s.id)
  const shifts = changed(before.shifts, after.shifts, (s) => s.record_id)
  if (people.length === 1 && !requests.length && !slips.length && !shifts.length) {
    const p = people[0]
    if (before.people.some((x) => x.id === p.id))
      return api('/employees/' + encodeURIComponent(p.id), 'PATCH', {
        ...employeeBody(p),
        active: p.active,
      })
    return api('/employees', 'POST', employeeBody(p))
  }
  if (requests.length === 1 && !people.length && !slips.length) {
    const r = requests[0]
    if (before.requests.some((x) => x.id === r.id))
      return api('/leaves/' + encodeURIComponent(r.id) + '/status', 'PATCH', { status: r.status })
    return api('/leaves', 'POST', {
      kind: r.kind,
      from: r.from,
      to: r.to,
      reason: r.reason,
      ...(r.kind === 'Correction' ? { start: r.start.slice(0, 5), end: r.end.slice(0, 5) } : {}),
    })
  }
  if (slips.length === 1 && !people.length && !requests.length && !shifts.length)
    return api('/payroll/' + encodeURIComponent(slips[0].id) + '/status', 'PATCH', {
      status: slips[0].status,
    })
  if (shifts.length === 1 && !people.length && !requests.length && !slips.length)
    return api('/attendance/check-' + (shifts[0].state === 'ongoing' ? 'in' : 'out'), 'POST')
  throw Error('Unsupported change. No data was submitted.')
}
export async function downloadIssuedPayslip(id: string) {
  const file = await api<Blob>('/payroll/' + encodeURIComponent(id) + '/payslip')
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = 'payslip.pdf'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
