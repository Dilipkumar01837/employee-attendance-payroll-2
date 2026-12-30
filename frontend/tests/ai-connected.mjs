import { chromium } from 'playwright'
import { expect } from '@playwright/test'
import assert from 'node:assert/strict'
const password = process.env.WORKFORCE_SEED_PASSWORD
if (!password) throw Error('Set WORKFORCE_SEED_PASSWORD')
const tasks = (process.env.WORKFORCE_AI_TASKS || 'chat,report,payroll-summary,draft').split(',')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  const page = await browser.newPage()
  for (const task of tasks) {
    await page.goto('http://127.0.0.1:5173/#/login')
    await page
      .getByLabel('Work email', { exact: true })
      .fill((task === 'chat' ? 'employee' : 'hr') + '@example.test')
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('heading', { name: /Welcome back,/ })).toBeVisible()
    const route =
      task === 'chat' ? '/assistant' : task === 'draft' ? '/insights/drafts' : '/insights/reports'
    await page.evaluate((route) => {
      location.hash = route
    }, route)
    if (task === 'chat')
      await page
        .getByLabel('Question')
        .fill('In this fictional demo, how many casual leave days are allowed? Answer in one sentence.')
    if (task === 'draft')
      await page
        .getByLabel('Instructions')
        .fill(
          'Write a two-sentence fictional office lunch invitation. Do not use names or personal details.',
        )
    if (task === 'payroll-summary') {
      await page.getByLabel('Report type', { exact: true }).selectOption('payroll')
      await page.getByLabel('Department', { exact: true }).selectOption('All departments')
      await page.getByLabel('Payroll month', { exact: true }).fill('2025-11')
    }
    const response = page.waitForResponse((r) => r.url().endsWith('/api/ai/' + task), {
      timeout: 45000,
    })
    await page
      .getByRole('button', {
        name: task === 'chat' || task === 'draft' ? 'Submit' : 'Generate report',
        exact: true,
      })
      .click()
    const r = await response
    assert.equal(r.status(), 200)
    const body = await r.json()
    assert(Object.values(body).some((v) => typeof v === 'string' && v.trim().length > 0))
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download draft', exact: true }).click()
    assert.equal(await (await download).failure(), null)
    console.log(task + ': actual provider HTTP 200, nonempty UI result and download')
    await page.getByRole('button', { name: /account menu/i }).click()
    await page.getByRole('button', { name: 'Sign out', exact: true }).last().click()
  }
} finally {
  await browser.close()
}
