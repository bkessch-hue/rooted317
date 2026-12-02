import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

let application: ElectronApplication
let operator: Page
let userDataDirectory: string

test.beforeAll(async () => {
  userDataDirectory = mkdtempSync(join(tmpdir(), 'worshipsync-e2e-'))
  application = await electron.launch({
    args: [join(process.cwd(), 'out/main/index.js')],
    env: { ...process.env, WORSHIPSYNC_USER_DATA_DIR: userDataDirectory }
  })
  operator = await application.firstWindow()
  await operator.waitForLoadState('domcontentloaded')
})

test.afterAll(async () => {
  await application.close()
  rmSync(userDataDirectory, { recursive: true, force: true })
})

test('opens every visible workspace and keeps renderer privileges restricted', async () => {
  await expect(operator).toHaveTitle('WorshipSync by EC7 Studios')
  expect(await operator.evaluate(() => typeof process)).toBe('undefined')

  for (const workspace of ['Songs & Lyrics', 'Presentations', 'Service Planner', 'Settings']) {
    await operator.getByRole('button', { name: new RegExp(`^${workspace}`) }).click()
    await expect(operator.getByRole('heading', { level: 1, name: workspace === 'Service Planner' ? 'Service planner' : workspace })).toBeVisible()
  }
})

test('opens an isolated audience output and takes a slide live explicitly', async () => {
  await operator.getByRole('button', { name: /^Presentations/ }).click()
  await operator.getByRole('button', { name: 'New presentation' }).click()

  const outputPromise = application.waitForEvent('window')
  await operator.getByRole('button', { name: 'Open output' }).click()
  const output = await outputPromise
  await output.waitForLoadState('domcontentloaded')

  expect(await output.evaluate(() => ({ full: typeof window.worshipSync, output: typeof window.worshipSyncOutput }))).toEqual({ full: 'undefined', output: 'object' })
  await expect(output.getByText('Add your message')).toHaveCount(0)
  await operator.getByRole('button', { name: 'GO LIVE' }).click()
  await expect(output.getByText('Add your message')).toBeVisible()
})
