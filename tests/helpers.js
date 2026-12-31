import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test as base, expect } from '@playwright/test'

export { expect }

// Firefox logs this when a page is left while it is still loading sounds.
const HARMLESS = ['Navigated away from page']

// Every test also fails if the page logs an error it didn't expect.
export const test = base.extend({
    allowedErrors: [[], { option: true }],
    // WebKit can't save files in a private window, which is what tests get by
    // default, so give it a normal profile.
    context: async ({ context, playwright, browserName, baseURL, viewport }, use) => {
        if (browserName !== 'webkit') return use(context)
        const profile = mkdtempSync(join(tmpdir(), 'soundboard-'))
        const persistent = await playwright.webkit.launchPersistentContext(profile, { baseURL, viewport })
        await use(persistent)
        await persistent.close()
        rmSync(profile, { recursive: true, force: true })
    },
    page: async ({ page, allowedErrors }, use) => {
        const errors = []
        page.on('pageerror', (error) => errors.push(String(error)))
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text())
        })
        await use(page)
        expect(errors.filter((text) => ![...HARMLESS, ...allowedErrors].some((allowed) => text.includes(allowed)))).toEqual([])
    },
})

export const file = (name, mimeType, buffer) => ({ name, mimeType, buffer })
export const mp3 = file('clip.mp3', 'audio/mpeg', readFileSync('assets/sounds/ohhellnah.mp3'))
export const picture = file('bruh.webp', 'image/webp', readFileSync('assets/pictures/bruh.webp'))

export async function fillForm(page, { sound = mp3, name = 'Mine', picture } = {}) {
    if (!await page.locator('#add-dialog').isVisible()) await page.locator('#add').click()
    await page.locator('[name=sound]').setInputFiles(sound)
    await page.locator('#add-dialog [name=name]').fill(name)
    if (picture) await page.locator('[name=picture]').setInputFiles(picture)
}

export async function addSound(page, options) {
    const before = await page.locator('.added').count()
    await fillForm(page, options)
    await page.locator('#add-dialog [type=submit]').click()
    await expect(page.locator('.added')).toHaveCount(before + 1)
}

// How loud the page is right now, from 0 to 1.
export const loudness = (page) => page.evaluate(async () => {
    const { analyser } = await import('/js/audio.js')
    const samples = new Float32Array(analyser.fftSize)
    analyser.getFloatTimeDomainData(samples)
    return Math.max(...samples.map(Math.abs))
})

// Every sound handed to the audio clock, in seconds. Exact, however busy the
// computer running the tests is. `total` tells sounds apart: Bruh is about 1.1
// seconds long, Vine boom 3.0.
export const watchAudio = (page) => page.addInitScript(() => {
    window.started = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (at = 0, offset = 0, duration = this.buffer.duration) {
        started.push({ at: at || this.context.currentTime, offset, duration, total: this.buffer.duration })
        return start.call(this, at, offset, duration)
    }
})
export const started = (page) => page.evaluate(() => window.started)

export const pad = (page, name) => page.getByRole('button', { name, exact: true })

// False when the page can be scrolled sideways.
export const fitsWidth = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

// Where the last built-in pad ends, in pixels from the top of the screen.
export const lowestPad = (page) => page.locator('main > [data-sound]')
    .evaluateAll((pads) => Math.max(...pads.map((pad) => pad.getBoundingClientRect().bottom)))
