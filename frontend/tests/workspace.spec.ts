import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const link = (p: Page, name: string) => p.getByRole('link', { name, exact: true })
const evidence = process.env.EVIDENCE_DIR
async function snap(p: Page, name: string) {
  if (!evidence) return
  await mkdir(evidence, { recursive: true })
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({
    path: resolve(evidence, test.info().project.name + '-' + name + '.png'),
    fullPage: false,
  })
  if (name === 'overview')
    await p.screenshot({
      path: resolve(evidence, test.info().project.name + '.jpg'),
      type: 'jpeg',
      quality: 82,
    })
}
async function enter(p: Page, role = 'Employee') {
  await button(p, role).click()
  await button(p, 'Sign in').click()
  await expect(p.getByRole('heading', { level: 1 })).toContainText('Welcome back,')
}
async function switchUser(p: Page, role: string) {
  await p.getByRole('button', { name: /account menu/i }).click()
  await button(p, 'Sign out').click()
  await enter(p, role)
}
async function nav(p: Page, name: string) {
  if (p.viewportSize()!.width <= 1080) await button(p, 'Open navigation').click()
  await p
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name, exact: true })
    .click()
  await expect(p).toHaveTitle(name + ' · WorkForce AI')
}
async function fits(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
}
test.beforeEach(async ({ page: p }) => {
  await p.clock.setFixedTime(new Date('2026-12-20T03:52:36Z'))
  await p.goto('/#/login')
})
test('sign-in errors, keyboard, employee route guard and session restoration', async ({ page: p }) => {
  await snap(p, 'login')
  await p.getByLabel('Password', { exact: true }).fill('bad')
  await button(p, 'Sign in').click()
  await expect(p.getByRole('alert')).toContainText('Incorrect')
  await button(p, 'Employee').click()
  await p.getByLabel('Password', { exact: true }).press('Enter')
  await expect(p.getByText('Welcome back, Ananya')).toBeVisible()
  await snap(p, 'overview')
  await p.goto('/#/people/WF-102')
  await expect(p).toHaveURL(/#\/$/)
  await p.reload()
  await expect(p.getByText('Welcome back, Ananya')).toBeVisible()
  await nav(p, 'My profile')
  await expect(p.getByText('ananya@example.test')).toBeVisible()
  await snap(p, 'profile')
  await nav(p, 'Holidays')
  await expect(p.getByText('Christmas Day')).toBeVisible()
  await snap(p, 'holidays')
})
test('check in and out once, submit a correction and apply it as HR', async ({ page: p }) => {
  await enter(p)
  await button(p, 'Check in').click()
  await p.clock.setFixedTime(new Date('2026-12-20T12:52:36Z'))
  await expect(button(p, 'Check out')).toBeEnabled()
  await button(p, 'Check out').click()
  await expect(p.getByText('Worked 9h 00m today')).toBeVisible()
  await nav(p, 'Attendance')
  await expect(button(p, 'Check in')).toHaveCount(0)
  await p.getByLabel('Status', { exact: true }).selectOption('Incomplete')
  await button(p, 'Correct').click()
  const dialog = p.getByRole('dialog')
  await dialog.getByLabel('Check-out').fill('08:00')
  await dialog.getByLabel('Reason').fill('Forgot to sign out')
  await button(p, 'Submit correction').click()
  await expect(dialog.getByRole('alert')).toContainText('later')
  await dialog.getByLabel('Check-out').fill('18:25')
  await button(p, 'Submit correction').click()
  await expect(p.getByRole('cell', { name: 'Pending', exact: true })).toBeVisible()
  await switchUser(p, 'HR')
  await nav(p, 'Leave')
  await button(p, 'Review').first().click()
  await expect(p.getByText('Forgot to sign out')).toBeVisible()
  await button(p, 'Approve').click()
  await switchUser(p, 'Employee')
  await nav(p, 'Attendance')
  await expect(p.getByRole('row').filter({ hasText: '14 Dec 2026' })).toContainText('06:25 PM')
})
test('request leave, reject overlap, review in HR and verify employee history', async ({ page: p }) => {
  await enter(p)
  const apply = async () => {
    await link(p, 'Request leave').or(button(p, 'Request leave')).click()
    await p.getByLabel('From', { exact: true }).fill('2026-12-21')
    await p.getByLabel('To', { exact: true }).fill('2026-12-22')
    await p.getByLabel('Reason', { exact: true }).fill('Family visit')
  }
  await apply()
  await snap(p, 'request')
  await button(p, 'Submit request').click()
  await expect(p.getByRole('cell', { name: 'Pending', exact: true })).toBeVisible()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await apply()
  await button(p, 'Submit request').click()
  await expect(p.getByRole('alert')).toContainText('overlap')
  await p.keyboard.press('Escape')
  await switchUser(p, 'HR')
  await nav(p, 'Leave')
  await button(p, 'Review').first().click()
  await expect(p.getByText('Family visit')).toBeVisible()
  await snap(p, 'review')
  await button(p, 'Approve').click()
  await switchUser(p, 'Employee')
  await nav(p, 'Leave')
  await expect(p.getByRole('row').filter({ hasText: '21 Dec 2026' })).toContainText('Approved')
})
test('directory create, search, validate, edit, archive and restore', async ({ page: p }) => {
  await enter(p, 'Admin')
  await snap(p, 'admin')
  await nav(p, 'Employees')
  await snap(p, 'people')
  await button(p, 'Next page').click()
  await expect(p.getByText('Page 2')).toBeVisible()
  await button(p, 'Add employee').click()
  await p.getByLabel('Full name').fill('Lina Test')
  await p.getByLabel('Work email').fill('ananya@example.test')
  await p.getByLabel('Job title').fill('Designer')
  const save = p.getByRole('dialog').getByRole('button', { name: 'Add employee' })
  await save.click()
  await expect(p.getByRole('alert')).toContainText('already uses')
  await p.getByLabel('Work email').fill('lina@example.test')
  await save.click()
  await expect(p).toHaveURL(/#\/people$/)
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(link(p, 'View Lina Test')).toBeVisible()
  await p.getByLabel('Search employees').fill('Lina')
  await link(p, 'View Lina Test').click()
  await button(p, 'Edit employee').click()
  await p.getByLabel('Job title').fill('Design lead')
  await button(p, 'Save changes').click()
  await expect(p.getByText('Design lead')).toBeVisible()
  await button(p, 'Archive employee').click()
  await button(p, 'Archive').click()
  await link(p, 'All employees').click()
  await p.getByLabel('Employee status').selectOption('Archived')
  await link(p, 'View Lina Test').click()
  await button(p, 'Restore employee').click()
  await button(p, 'Restore').click()
  await expect(p.getByText('Active', { exact: true })).toBeVisible()
})
test('review then release a payslip across roles and export an employee PDF', async ({ page: p }) => {
  await enter(p, 'HR')
  await snap(p, 'hr')
  await nav(p, 'Payroll')
  await p.getByLabel('Search employees').fill('Ananya')
  await button(p, 'View').first().click()
  await button(p, 'Mark reviewed').click()
  await expect(p.getByRole('cell', { name: 'Reviewed', exact: true })).toBeVisible()
  await switchUser(p, 'Employee')
  await nav(p, 'Payroll')
  await expect(p.getByRole('cell', { name: 'December 2026' })).toHaveCount(0)
  await switchUser(p, 'Admin')
  await nav(p, 'Payroll')
  await button(p, 'View').first().click()
  await button(p, 'Approve payslip').click()
  await switchUser(p, 'Employee')
  await nav(p, 'Payroll')
  await expect(p.getByRole('cell', { name: 'December 2026' })).toBeVisible()
  await button(p, 'View').first().click()
  await expect(p.getByRole('dialog')).toContainText('₹59,000')
  await snap(p, 'payslip')
  const dl = p.waitForEvent('download')
  await button(p, 'Download PDF').click()
  const file = await dl
  expect(file.suggestedFilename()).toBe('Sample-payslip-WF-101-2026-12.pdf')
  expect(await file.failure()).toBeNull()
  if (evidence) await file.saveAs(resolve(evidence, test.info().project.name + '-sample.pdf'))
})
test('route loading, empty results and failed request recovery', async ({ page: p }) => {
  await enter(p, 'HR')
  for (const route of [
    '/',
    '/people',
    '/people/WF-101',
    '/attendance',
    '/leave',
    '/payroll',
    '/profile',
    '/holidays',
  ]) {
    await p.goto('/#' + route + '?state=loading')
    await expect(p.getByRole('status')).toContainText('Loading')
    await p.goto('/#' + route + '?state=empty')
    await expect(p.getByText('No records are available yet.')).toBeVisible()
    await p.goto('/#' + route + '?state=error')
    await button(p, 'Try again').click()
    await expect(p.getByRole('heading', { level: 1 })).toBeVisible()
    await fits(p)
  }
  await nav(p, 'Employees')
  await p.getByLabel('Search employees').fill('zz-no-match')
  await expect(p.getByText(/No matching records/)).toBeVisible()
})
test('navigation and automated accessibility scan on core screens', async ({ page: p }) => {
  async function check(label: string) {
    const { violations } = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect
      .soft(
        violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary])]),
        label,
      )
      .toEqual([])
    await fits(p)
  }
  await check('Sign in')
  await enter(p, 'Admin')
  for (const name of [
    'Overview',
    'Employees',
    'Attendance',
    'Leave',
    'Payroll',
    'Holidays',
    'AI assistant',
    'HR insights',
    'My profile',
  ]) {
    if (name !== 'Overview') await nav(p, name)
    await check(name)
    if (['Attendance', 'Leave', 'Payroll'].includes(name)) await snap(p, name.toLowerCase())
  }
  await switchUser(p, 'Employee')
  await check('Employee overview')
  await link(p, 'Request leave').click()
  await expect(p.getByRole('dialog')).toBeVisible()
  await check('Request form')
})
test('withdraw a pending request, reject as HR, then reset the workspace', async ({ page: p }) => {
  await enter(p)
  await link(p, 'Request leave').click()
  await p.getByLabel('From', { exact: true }).fill('2026-12-23')
  await p.getByLabel('Reason', { exact: true }).fill('Visiting family')
  await button(p, 'Submit request').click()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await button(p, 'View').first().click()
  await button(p, 'Withdraw request').click()
  await expect(p.getByRole('cell', { name: 'Cancelled' })).toBeVisible()
  await switchUser(p, 'HR')
  await button(p, 'Notifications').click()
  await p.getByRole('link', { name: /pending requests to review/ }).click()
  await button(p, 'Review').first().click()
  await button(p, 'Reject').click()
  await expect(p.getByRole('cell', { name: 'Rejected' })).toBeVisible()
  await p.getByRole('button', { name: /account menu/i }).click()
  await button(p, 'Sign out').click()
  await button(p, 'Reset demo data').click()
  await button(p, 'Reset data').click()
  await enter(p)
  await nav(p, 'Leave')
  await expect(p.getByRole('cell', { name: 'Cancelled' })).toHaveCount(0)
})

test('published attendance states, recorded hours and team department filters', async ({ page: p }) => {
  await enter(p)
  await nav(p, 'Attendance')
  const status = p.getByLabel('Status', { exact: true })
  await status.selectOption('On leave')
  await expect(p.getByRole('cell', { name: 'On leave', exact: true }).first()).toBeVisible()
  await expect(button(p, 'Correct')).toHaveCount(0)
  await status.selectOption('Absent')
  await expect(p.getByRole('cell', { name: 'Absent', exact: true })).toBeVisible()
  await expect(button(p, 'Correct')).toHaveCount(0)
  await switchUser(p, 'HR')
  await nav(p, 'Attendance')
  await button(p, 'Team records').click()
  await p.getByLabel('Attendance department').selectOption('Design')
  await expect(p.getByRole('row').filter({ hasText: 'Ananya Rao' }).first()).toBeVisible()
  await p.getByLabel('Search team').fill('Vikram')
  await expect(p.getByText(/No matching records/)).toBeVisible()
  await fits(p)
  await nav(p, 'Payroll')
  await p.getByLabel('Payroll department').selectOption('Design')
  await p.getByLabel('Search employees').fill('WF-101')
  await expect(p.getByRole('row').filter({ hasText: 'Ananya Rao' }).first()).toContainText('₹64,500')
  await p.getByLabel('Search employees').fill('Vikram')
  await expect(p.getByText(/No matching records/)).toBeVisible()
  await fits(p)
})

test('an incomplete statement shows the supplied amount and blocks payroll actions', async ({
  page: p,
}) => {
  await enter(p, 'HR')
  await p.evaluate(() => {
    const key = 'workforce.ui.demo.v4'
    const demo = JSON.parse(sessionStorage.getItem(key)!)
    demo.data.slips[0].gross = 64501
    delete demo.data.slips[0].issuedTo
    sessionStorage.setItem(key, JSON.stringify(demo))
  })
  await p.reload()
  await nav(p, 'Payroll')
  await button(p, 'View').first().click()
  const dialog = p.getByRole('dialog')
  await expect(dialog).toContainText('₹64,501')
  await expect(dialog).toContainText('Statement amounts do not reconcile')
  await expect(dialog).toContainText('Issued identity is missing')
  await expect(button(p, 'Mark reviewed')).toHaveCount(0)
  await expect(button(p, 'Download PDF')).toHaveCount(0)
  await fits(p)
})

test('aggregate payroll displays supplied decimal totals without invented component splits', async ({
  page: p,
}) => {
  await enter(p)
  await nav(p, 'Payroll')
  await p.getByLabel('Payroll month').selectOption('2026-11')
  await expect(p.getByRole('row').filter({ hasText: 'November 2026' })).toContainText('₹64,500.55')
  await button(p, 'View').click()
  const dialog = p.getByRole('dialog')
  await expect(dialog).toContainText('Total allowances')
  await expect(dialog).toContainText('₹24,500.30')
  await expect(dialog).toContainText('Total deductions')
  await expect(dialog).toContainText('₹59,000.45')
  await expect(dialog).not.toContainText('Provident fund')
  await expect(dialog).not.toContainText('Housing allowance')
  const dl = p.waitForEvent('download')
  await button(p, 'Download PDF').click()
  const file = await dl
  expect(file.suggestedFilename()).toBe('Sample-payslip-WF-101-2026-11.pdf')
  expect(await file.failure()).toBeNull()
  if (evidence) await file.saveAs(resolve(evidence, test.info().project.name + '-aggregate.pdf'))
  await fits(p)
})

test('role-aware AI and analytics entry points stay offline until integration', async ({ page: p }) => {
  const requests: string[] = []
  p.on('request', (r) => {
    if (/\/api\//.test(r.url()) || r.url().includes('127.0.0.1:8000')) requests.push(r.url())
  })
  await enter(p)
  await nav(p, 'AI assistant')
  await expect(p.getByText('Not connected', { exact: true })).toBeVisible()
  await expect(
    p.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'HR insights' }),
  ).toHaveCount(0)
  await p.goto('/#/insights/reports?state=loading')
  await expect(p).toHaveURL(/#\/$/)
  await p.goto('/#/insights/drafts')
  await expect(p).toHaveURL(/#\/$/)
  await switchUser(p, 'HR')
  await nav(p, 'HR insights')
  await expect(p.getByRole('heading', { name: 'Analytics', exact: true })).toBeVisible()
  await expect(p.getByRole('heading', { name: 'Integrated team demonstration' })).toBeVisible()
  await expect(p.getByText('720', { exact: true })).toBeVisible()
  const tabs = p.getByRole('navigation', { name: 'HR insights' })
  await tabs.getByRole('link', { name: 'Reports' }).click()
  await expect(p.getByRole('heading', { name: 'Reports', exact: true })).toBeVisible()
  await tabs.getByRole('link', { name: 'Content drafts' }).click()
  await expect(p.getByRole('heading', { name: 'Content drafts', exact: true })).toBeVisible()
  await expect(p.getByText('Not connected', { exact: true })).toBeVisible()
  await fits(p)
  await snap(p, 'insights')
  await p.getByRole('link', { name: 'Back to overview' }).click()
  await expect(p).toHaveURL(/#\/$/)
  expect(requests).toEqual([])
})
