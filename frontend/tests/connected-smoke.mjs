import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const password = process.env.WORKFORCE_SEED_PASSWORD
if (!password) throw Error('Use an isolated seeded test server and set WORKFORCE_SEED_PASSWORD.')
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--no-sandbox'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 940 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:5173/#/login')
  async function login(role) {
    await page.getByLabel('Work email').fill(role + '@example.test')
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.getByRole('heading', { name: /Welcome back,/ }).waitFor()
  }
  async function exit() {
    await page.getByRole('button', { name: /account menu/i }).click()
    await page.getByRole('button', { name: 'Sign out', exact: true }).last().click()
    await page.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor()
  }
  await login('employee')
  assert.equal(await page.getByRole('link', { name: 'Employees', exact: true }).count(), 0)
  await page.getByRole('button', { name: 'Check in', exact: true }).click()
  await page.getByRole('button', { name: 'Check out', exact: true }).waitFor()
  await page.getByRole('link', { name: 'Payroll', exact: true }).click()
  await page.getByRole('heading', { name: 'Payroll', exact: true }).waitFor()
  await exit()
  await login('hr')
  await page.getByRole('link', { name: 'Employees', exact: true }).click()
  await page.getByRole('heading', { name: 'Employees', exact: true }).waitFor()
  await page.getByRole('link', { name: 'HR insights' }).click()
  await page.getByRole('heading', { name: /Authorized attendance summary/ }).waitFor()
  assert.equal(errors.length, 0, errors.join(';'))
  console.log(
    'Connected browser smoke passed: login, role navigation, server check-in, payroll, logout, HR directory, live analytics.',
  )
} finally {
  await browser.close()
}
