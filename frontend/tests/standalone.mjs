import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const p = await browser.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push(r.url())
})
const file = pathToFileURL(resolve('demo/index.html')).href
await p.clock.setFixedTime(new Date('2026-12-20T03:52:36Z'))
await p.goto(file + "#/login")
await p.getByRole('button', { name: 'Admin', exact: true }).click()
await p.getByRole('button', { name: 'Sign in', exact: true }).click()
await p.getByText('Welcome back, Meera').waitFor()
for (const width of [320, 360, 390, 530, 701, 768, 845, 900, 1081, 1180, 1280, 1440]) {
  await p.setViewportSize({ width, height: 900 })
  for (const path of [
    '/',
    '/attendance',
    '/people',
    '/leave',
    '/payroll',
    '/profile',
    '/holidays',
    '/assistant',
    '/insights',
    '/insights/reports',
    '/insights/drafts',
  ]) {
    await p.goto(file + '#' + path)
    await p.waitForFunction(
      (route) => document.title.toLowerCase().startsWith(route),
      {
        '/': 'overview',
        '/people': 'employees',
        '/profile': 'my profile',
        '/assistant': 'ai assistant',
        '/insights': 'hr insights',
        '/insights/reports': 'hr insights',
        '/insights/drafts': 'hr insights',
      }[path] || path.slice(1),
    )
    await p.evaluate(() => document.fonts.ready)
    const problems = await p.evaluate(() =>
      [
        document.documentElement,
        ...document.querySelectorAll('.card,td,.filters,dialog[open],.sectionTitle'),
      ]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.tagName, e.className, e.scrollWidth - e.clientWidth]),
    )
    if (problems.length) errors.push([width, path, problems])
  }
}
await p.goto(file + '#/payroll')
await p.getByRole('button', { name: 'My payslips' }).click()
await p.getByRole('button', { name: 'View', exact: true }).first().click()
const d = p.waitForEvent('download', { timeout: 5000 })
await p.getByRole('button', { name: 'Download PDF' }).click()
const dl = await d
assert.equal(await dl.failure(), null)
console.log('Standalone PDF', dl.suggestedFilename())
await browser.close()
console.log(
  '11 routes across 12 widths, offline network check, PDF download. Issues found:',
  errors.length,
)
assert.deepEqual(errors, [])
