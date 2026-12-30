import { chromium } from 'playwright'
import { expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

// Runs against the connected fictional workspace; adds clearly named QA records.
const password = process.env.WORKFORCE_SEED_PASSWORD
if (!password) throw Error('Set WORKFORCE_SEED_PASSWORD for the local fictional workspace.')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const errors = []
const stamp = Date.now()
const base = process.env.WORKFORCE_URL || 'http://127.0.0.1:5173'
await mkdir('../.local', { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 940 }, acceptDownloads: true })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('requestfailed', (r) =>
    errors.push(r.method() + ' ' + r.url() + ': ' + r.failure()?.errorText),
  )
  async function login(role) {
    await page.goto(base.replace(/\/$/, "") + "/#/login")
    await page.getByLabel('Work email').fill(role + '@example.test')
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('heading', { name: /Welcome back,/ })).toBeVisible()
  }
  async function logout() {
    await page.getByRole('button', { name: /account menu/i }).click()
    await page.getByRole('button', { name: 'Sign out', exact: true }).last().click()
    await expect(page.getByRole('heading', { name: 'Welcome back', exact: true })).toBeVisible()
  }
  async function nav(name) {
    if (page.viewportSize().width <= 1080)
      await page.getByRole('button', { name: 'Open navigation', exact: true }).click()
    await page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name, exact: true })
      .click()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      name + ' overflow',
    )
  }
  const auth = await page.request.post(base + '/api/auth/login', {
    data: { email: 'employee@example.test', password },
  })
  const credentials = await auth.json()
  const headers = { Authorization: 'Bearer ' + credentials.access_token }
  const existing = await (await page.request.get(base + '/api/workspace', { headers })).json()
  await page.request.post(base + '/api/auth/logout', { headers })
  await login('employee')
  assert.equal(await page.getByRole('link', { name: 'Employees', exact: true }).count(), 0)
  if (await page.getByRole('button', { name: 'Check out', exact: true }).count()) {
    const response = page.waitForResponse((r) => r.url().endsWith('/api/attendance/check-out'))
    await page.getByRole('button', { name: 'Check out', exact: true }).click()
    assert.equal((await response).status(), 200)
  }
  await nav('Payroll')
  await page.getByRole('button', { name: 'View', exact: true }).first().click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  const download = await downloadPromise
  assert.equal(await download.failure(), null)
  await download.saveAs('../.local/qa-payslip.pdf')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await nav('Leave')
  const reason = 'Fictional QA leave ' + stamp
  const now = new Date()
  const year =
    Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Kolkata' }).format(now)) + 1
  for (const [month, suffix] of [
    ['02', 'approve'],
    ['03', 'reject'],
  ]) {
    let day = new Date(`${year}-${month}-08T12:00:00Z`)
    while (
      [0, 6].includes(day.getUTCDay()) ||
      existing.requests.some(
        (r) =>
          r.status !== 'Rejected' &&
          r.status !== 'Cancelled' &&
          r.from <= day.toISOString().slice(0, 10) &&
          r.to >= day.toISOString().slice(0, 10),
      )
    )
      day.setUTCDate(day.getUTCDate() + 1)
    const date = day.toISOString().slice(0, 10)
    await page.getByRole('button', { name: 'Request leave', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('From', { exact: true }).fill(date)
    await dialog.getByLabel('To', { exact: true }).fill(date)
    await dialog.getByLabel('Reason', { exact: true }).fill(reason + ' ' + suffix)
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/api/leaves') && r.request().method() === 'POST',
    )
    const refresh = page.waitForResponse((r) => r.url().endsWith('/api/workspace'))
    await dialog.getByRole('button', { name: 'Submit request', exact: true }).click()
    assert.equal((await response).status(), 201)
    await refresh
    await expect(dialog).toHaveCount(0)
  }
  await logout()
  await login('hr')
  await nav('Employees')
  await page.getByRole('button', { name: 'Add employee', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Full name').fill('Fictional QA ' + stamp)
  await dialog.getByLabel('Work email').fill(`qa-${stamp}@example.test`)
  await dialog.getByLabel('Job title').fill('QA demonstration')
  const createResponse = page.waitForResponse(
    (r) => r.url().endsWith('/api/employees') && r.request().method() === 'POST',
  )
  await dialog.getByRole('button', { name: 'Add employee', exact: true }).click()
  const created = await createResponse
  assert.equal(created.status(), 201)
  const person = await created.json()
  const hrAuth = await (
    await page.request.post(base + '/api/auth/login', { data: { email: 'hr@example.test', password } })
  ).json()
  const hrHeaders = { Authorization: 'Bearer ' + hrAuth.access_token }
  const month = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(new Date())
  const generated = await page.request.post(base + '/api/payroll', {
    headers: hrHeaders,
    data: {
      person: person.id,
      month,
      basic: '25000',
      housing: '5000',
      allowance: '0',
      pension: '2000',
      tax: '0',
    },
  })
  assert.equal(generated.status(), 201)
  assert.equal((await generated.json()).net, 28000)
  await page.request.post(base + '/api/auth/logout', { headers: hrHeaders })
  await nav('Leave')
  for (const action of ['Approve', 'Reject']) {
    const reviews = page.getByRole('button', { name: 'Review', exact: true })
    for (let i = 0; i < (await reviews.count()); i++) {
      await reviews.nth(i).click()
      if ((await page.getByRole('dialog').innerText()).includes(reason)) break
      await page.getByRole('button', { name: 'Close', exact: true }).click()
    }
    await expect(page.getByRole('dialog')).toContainText(reason)
    const response = page.waitForResponse(
      (r) => r.url().includes('/api/leaves/') && r.request().method() === 'PATCH',
    )
    const refresh = page.waitForResponse((r) => r.url().endsWith('/api/workspace'))
    await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click()
    assert.equal((await response).status(), 200)
    await refresh
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await nav('HR insights')
  await expect(page.getByRole('heading', { name: /Authorized attendance summary/ })).toBeVisible()
  await logout()
  for (const [role, action] of [
    ['hr', 'Mark reviewed'],
    ['admin', 'Approve payslip'],
  ]) {
    await login(role)
    await nav('Payroll')
    await page.getByLabel('Search employees').fill(person.name)
    await page.getByRole('button', { name: 'View', exact: true }).click()
    const changed = page.waitForResponse(
      (r) => r.url().includes('/api/payroll/') && r.request().method() === 'PATCH',
    )
    const refresh = page.waitForResponse((r) => r.url().endsWith('/api/workspace'))
    await page.getByRole('button', { name: action, exact: true }).click()
    assert.equal((await changed).status(), 200)
    await refresh
    await page.screenshot({ path: `../.local/${role}-desktop.png`, fullPage: true })
    await logout()
  }
  for (const role of ['employee', 'hr', 'admin']) {
    await page.setViewportSize({ width: 390, height: 844 })
    await login(role)
    for (const name of [
      'Attendance',
      'Leave',
      'Payroll',
      ...(role === 'employee' ? ['AI assistant'] : ['Employees', 'HR insights']),
    ])
      await nav(name)
    await page.screenshot({ path: `../.local/${role}-mobile.png`, fullPage: true })
    await logout()
  }
  assert.deepEqual(errors, [])
  console.log(
    'Connected QA passed: all roles; checkout; server PDF; employee creation; leave submission/approval/rejection; analytics; payroll calculation and UI review/approval; mobile navigation/layout; no console or request failures.',
  )
} finally {
  await browser.close()
}
