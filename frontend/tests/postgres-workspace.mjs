import { chromium } from 'playwright'
import { expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const password = process.env.WORKFORCE_SEED_PASSWORD
if (!password) throw Error('Set WORKFORCE_SEED_PASSWORD')
const liveAI = process.env.WORKFORCE_LIVE_AI === '1'
const base = 'http://127.0.0.1:5173'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const errors = []
let aiCalls = 0
await mkdir('../.local', { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 940 }, acceptDownloads: true })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('requestfailed', (r) => errors.push(r.url()))
  async function login(role) {
    await page.goto(base.replace(/\/$/, "") + "/#/login")
    await page.getByLabel('Work email', { exact: true }).fill(role + '@example.test')
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('heading', { name: /Welcome back,/ })).toBeVisible()
  }
  async function logout() {
    await page.getByRole('button', { name: /account menu/i }).click()
    await page.getByRole('button', { name: 'Sign out', exact: true }).last().click()
    await expect(page.getByRole('heading', { name: 'Welcome back', exact: true })).toBeVisible()
  }
  async function nav(label) {
    if (page.viewportSize().width <= 1080)
      await page.getByRole('button', { name: 'Open navigation', exact: true }).click()
    await page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name: label, exact: true })
      .click()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  async function changed(path, action) {
    const r = page.waitForResponse(
      (r) => r.url().includes(path) && ['POST', 'PATCH'].includes(r.request().method()),
    )
    await action()
    const response = await r
    assert(response.ok(), `${path}: ${response.status()}`)
    return response.json()
  }
  async function ai(path, button) {
    const result = await changed('/api/ai/' + path, () =>
      page.getByRole('button', { name: button, exact: true }).click(),
    )
    assert(Object.values(result).some((v) => typeof v === 'string' && v.length > 0))
    aiCalls++
    await expect(page.getByRole('button', { name: 'Download draft', exact: true })).toBeVisible()
  }
  await login('employee')
  assert.equal(await page.getByRole('link', { name: 'ML predictions', exact: true }).count(), 0)
  if (liveAI && process.env.WORKFORCE_SKIP_CHAT !== '1') {
    await nav('AI assistant')
    await page
      .getByLabel('Question', { exact: true })
      .fill('In this fictional demo, how many casual leave days are allowed? Answer in one sentence.')
    await ai('chat', 'Submit')
  }
  await logout()
  await login('hr')
  await nav('Employees')
  const stamp = Date.now(),
    name = 'Fictional UI QA ' + stamp
  await page.getByRole('button', { name: 'Add employee', exact: true }).click()
  let dialog = page.getByRole('dialog')
  await dialog.getByLabel('Full name').fill(name)
  await dialog.getByLabel('Work email').fill(`ui-${stamp}@example.test`)
  await dialog.getByLabel('Job title').fill('UI QA')
  const person = await changed('/api/employees', () =>
    dialog.getByRole('button', { name: 'Add employee', exact: true }).click(),
  )
  await expect(dialog).toHaveCount(0)
  await page.getByLabel('Search employees').fill(name)
  await expect(page.getByRole('link', { name: new RegExp(name) }).first()).toBeVisible()
  await nav('Payroll')
  await page.getByRole('button', { name: 'Generate payroll', exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Employee', { exact: true }).selectOption(person.id)
  for (const [label, value] of [
    ['Basic salary', '25000.01'],
    ['Housing allowance', '5000.02'],
    ['Other allowances', '0'],
    ['Provident fund', '2000.01'],
    ['Tax deductions', '0'],
  ])
    await dialog.getByLabel(label, { exact: true }).fill(value)
  await expect(dialog.getByText('₹28,000.02', { exact: true })).toBeVisible()
  await changed('/api/payroll', () =>
    dialog.getByRole('button', { name: 'Generate payroll', exact: true }).click(),
  )
  await expect(dialog).toHaveCount(0)
  await page.getByLabel('Search employees').fill(name)
  await page.getByRole('button', { name: 'View', exact: true }).click()
  await changed('/api/payroll/', () =>
    page.getByRole('button', { name: 'Mark reviewed', exact: true }).click(),
  )
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await nav('ML predictions')
  await page.getByLabel('Last completed month').fill('2025-11')
  await changed('/api/ml/forecast', () =>
    page.getByRole('button', { name: 'Forecast payroll', exact: true }).click(),
  )
  await expect(page.getByText(/Synthetic advisory estimate only/)).toBeVisible()
  await changed('/api/ml/review-batch', () =>
    page.getByRole('button', { name: 'Review month records', exact: true }).click(),
  )
  await expect(page.getByText(/evaluated records flagged for human review/)).toBeVisible()
  await expect(page.getByLabel('Last completed month')).toHaveValue('2025-11')
  await page.screenshot({ path: '../.local/ml-desktop.png', fullPage: true })
  if (liveAI) {
    await nav('HR insights')
    await page.getByRole('link', { name: 'Reports', exact: true }).click()
    await ai('report', 'Generate report')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download report', exact: true }).first().click()
    assert.equal(await (await download).failure(), null)
    await page.getByLabel('Report type').selectOption('payroll')
    await page.getByLabel('Payroll month', { exact: true }).fill('2025-11')
    await page.getByLabel('Department', { exact: true }).selectOption('All departments')
    await ai('payroll-summary', 'Generate report')
    await page.getByRole('link', { name: 'Content drafts', exact: true }).click()
    await page
      .getByLabel('Instructions')
      .fill('Write a two-sentence fictional office lunch invitation without names or personal details.')
    await ai('draft', 'Submit')
  }
  await logout()
  await login('admin')
  await nav('Payroll')
  await page.getByLabel('Search employees').fill(name)
  await page.getByRole('button', { name: 'View', exact: true }).click()
  await changed('/api/payroll/', () =>
    page.getByRole('button', { name: 'Approve payslip', exact: true }).click(),
  )
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await nav('Departments')
  await page
    .getByLabel('Department name')
    .fill(
      'QA Department ' +
        String.fromCharCode(65 + (stamp % 26)) +
        String.fromCharCode(65 + (Math.floor(stamp / 26) % 26)),
    )
  await page.getByLabel('Description', { exact: true }).fill('Fictional UI verification')
  await changed('/api/departments', () =>
    page.getByRole('button', { name: 'Add department', exact: true }).click(),
  )
  await expect(page.getByText('Department created', { exact: true })).toBeVisible()
  await nav('Audit history')
  await expect(page.getByRole('columnheader', { name: 'Actor', exact: true })).toBeVisible()
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 940 })
    for (const label of ['Payroll', 'ML predictions', 'Departments', 'Audit history']) {
      await nav(label)
      if (label === 'Audit history')
        await expect(page.getByRole('columnheader', { name: 'Actor', exact: true })).toBeVisible()
      if (label === 'ML predictions')
        await expect(page.getByRole('heading', { name: 'Model evaluation', exact: true })).toBeVisible()
      if (label === 'Departments')
        await expect(page.getByRole('cell', { name: 'Engineering', exact: true })).toBeVisible()
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${label} overflows at ${width}`,
      )
    }
    await page.screenshot({ path: `../.local/admin-${width}.png`, fullPage: true })
  }
  await logout()
  assert.deepEqual(errors, [])
  console.log(
    `PostgreSQL UI QA passed: payroll generation/review/approval, ML forecasts/review, Admin management, desktop/tablet/mobile. Live AI requests: ${aiCalls}.`,
  )
} finally {
  await browser.close()
}
