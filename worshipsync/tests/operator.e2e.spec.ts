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
  await expect(operator.getByRole('button', { name: 'Show' })).toBeVisible()

  const workspaces = ['Overview', 'Songs & Lyrics', 'Presentations', 'Service Planner', 'Slide Designer', 'Bible', 'Themes & Templates', 'Media Library', 'Motion Backgrounds', 'Audio Library', 'Ableton Live', 'Multitracks', 'Musician Cues', 'MIDI & OSC', 'Stage Display', 'Screen Manager', 'Broadcast', 'Timers', 'Macros', 'Automation', 'Church Management', 'Reports', 'Remote Control', 'AI Assistant', 'Backup & Recovery', 'Settings']
  for (const workspace of workspaces) {
    await operator.locator('.sidebar').getByTitle(new RegExp(`^${workspace.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)).click()
    const heading = workspace === 'Overview' ? 'Production overview' : workspace === 'Service Planner' ? 'Service planner' : workspace
    await expect(operator.getByRole('heading', { level: 1, name: heading })).toBeVisible()
  }
  await expect(operator.locator('.production-app-toolbar button')).toHaveCount(16)
  await operator.getByRole('button', { name: 'Install Starter Library' }).click()
  await expect(operator.getByRole('button', { name: 'Starter Library installed' })).toBeVisible({ timeout: 15_000 })
  expect(await operator.evaluate(async () => ({ media:(await window.worshipSync.media.list()).length,presentations:(await window.worshipSync.presentations.list()).length,songs:(await window.worshipSync.songs.list()).length,services:(await window.worshipSync.services.list()).length }))).toEqual({media:30,presentations:55,songs:3,services:3})
})

test('opens an isolated audience output and takes a slide live explicitly', async () => {
  await operator.evaluate(async () => {
    const presentationId = crypto.randomUUID()
    const slideId = crypto.randomUUID()
    const now = new Date().toISOString()
    await window.worshipSync.presentations.save({
      id: presentationId,
      name: 'E2E Production Deck',
      aspectRatio: '16:9',
      width: 1920,
      height: 1080,
      createdAt: now,
      updatedAt: now,
      slides: [{
        id: slideId, presentationId, title: 'Opening', body: 'Legacy fallback', notes: '', background: '#121a31', foreground: '#ffffff', position: 0,
        transition: 'fade', transitionDurationMs: 300, durationSeconds: 0, autoAdvance: false,
        layers: [{ id: crypto.randomUUID(), slideId, type: 'text', name: 'Title', visible: true, locked: false, x: 10, y: 30, width: 80, height: 30, rotation: 0, opacity: 1, content: 'E2E Live Slide', mediaAssetId: null, fill: '#000000', color: '#ffffff', fontFamily: 'Inter', fontSize: 72, fontWeight: 700, textAlign: 'center', lineHeight: 1.1, letterSpacing: 0, borderRadius: 0, position: 0 }]
      }]
    })
  })
  await operator.locator('.production-app-toolbar').getByRole('button', { name: 'Production', exact: true }).click()
  await expect(operator.getByRole('heading', { level: 1, name: 'E2E Production Deck' })).toBeVisible()
  await operator.getByRole('button', { name: 'List slide view' }).click()
  await expect(operator.getByRole('button', { name: 'List slide view' })).toHaveAttribute('aria-pressed', 'true')
  const slideCard = operator.locator('.production-slide-card').first()
  await slideCard.click({ button: 'right' })
  await operator.getByRole('button', { name: 'Duplicate' }).click()
  await expect(operator.locator('.production-slide-card')).toHaveCount(2)
  await operator.getByRole('button', { name: 'Undo production change' }).click()
  await expect(operator.locator('.production-slide-card')).toHaveCount(1)
  await operator.getByRole('button', { name: 'Redo production change' }).click()
  await expect(operator.locator('.production-slide-card')).toHaveCount(2)

  const outputPromise = application.waitForEvent('window')
  await operator.getByRole('button', { name: 'Open output' }).click()
  const output = await outputPromise
  await output.waitForLoadState('domcontentloaded')

  expect(await output.evaluate(() => ({ full: typeof window.worshipSync, output: typeof window.worshipSyncOutput }))).toEqual({ full: 'undefined', output: 'object' })
  await expect(output.getByText('E2E Live Slide')).toHaveCount(0)
  await operator.getByRole('button', { name: 'GO LIVE' }).click()
  await expect(output.getByText('E2E Live Slide')).toBeVisible()
  await operator.getByRole('button', { name: 'Background', exact: true }).click()
  await expect(operator.getByRole('button', { name: 'Background', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await operator.getByRole('button', { name: 'Restore' }).click()
  await expect(operator.getByRole('button', { name: 'Background', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await operator.locator('.production-dock-tabs').getByRole('button', { name: 'media', exact: true }).click()
  await expect(operator.locator('.production-media-bin > button')).toHaveCount(30)
  await operator.evaluate(()=>{window.scrollTo(0,0);for(const selector of ['html','body','.app-shell','.app-main','.workspace','.production-library-list','.production-slide-board','.production-output-panel'])document.querySelector(selector)?.scrollTo(0,0)})
  await operator.screenshot({ path: join(process.cwd(), 'docs/screenshots/stage5-production.png') })
  await operator.locator('.production-run-order').screenshot({ path: join(process.cwd(), 'docs/screenshots/stage5-media-bin.png') })
})

test('restores the active workspace and desktop layout settings after restart', async () => {
  await operator.evaluate(async () => { await window.worshipSync.settings.patch({ activeWorkspace:'screens', sidebarCollapsed:false, productionMonitorLayout:'stacked', productionBottomTab:'media' }) })
  await application.close()
  application = await electron.launch({ args:[join(process.cwd(),'out/main/index.js')], env:{...process.env,WORSHIPSYNC_USER_DATA_DIR:userDataDirectory} })
  operator = await application.firstWindow();await operator.waitForLoadState('domcontentloaded')
  await expect(operator.getByRole('heading',{level:1,name:'Screen Manager'})).toBeVisible()
  await expect(operator.locator('.app-shell')).not.toHaveClass(/nav-collapsed/)
  expect(await operator.evaluate(async()=>{const settings=await window.worshipSync.settings.getAll();return {activeWorkspace:settings.activeWorkspace,monitor:settings.productionMonitorLayout,bottom:settings.productionBottomTab}})).toEqual({activeWorkspace:'screens',monitor:'stacked',bottom:'media'})
})
