import { test, expect, addSound, lowestPad, started, watchAudio } from './helpers.js'

const pad = (page, name) => page.getByRole('button', { name, exact: true })

test('presses repeat, a layer joins them, and undo takes it away', async ({ page }) => {
    await watchAudio(page)
    await page.goto('/')
    await page.locator('#loop-open').click()
    await page.locator('#loop-record').click()
    await pad(page, 'Bruh').click()
    await page.waitForTimeout(600)
    await page.locator('#loop-record').click()
    await expect(page.locator('#loop-status')).toHaveText(/1 layer$/)
    // The press itself, then the loop playing it again and again.
    await expect.poll(async () => (await started(page)).length, { timeout: 10000 }).toBeGreaterThanOrEqual(4)
    const [, first, second, third] = await started(page)
    expect(third.at - second.at).toBeCloseTo(second.at - first.at)
    // As long as we waited, even though audio was still starting up.
    expect(second.at - first.at).toBeGreaterThan(0.6)

    await page.locator('#loop-record').click()
    await pad(page, 'Air horn').click()
    await page.locator('#loop-record').click()
    await expect(page.locator('#loop-status')).toHaveText(/2 layers$/)
    await expect(page.locator('#loop-timeline i')).toHaveCount(2)
    await page.locator('#loop-undo').click()
    await expect(page.locator('#loop-status')).toHaveText(/1 layer$/)
    await page.locator('#loop-undo').click()
    await expect(page.locator('#loop-record')).toHaveText('Record')
    await expect(page.locator('#loop-play')).toBeDisabled()
    await expect(pad(page, 'Bruh')).not.toHaveClass(/playing/)
})

test('a shared loop plays its sounds in time, until "Stop all"', async ({ page }) => {
    await watchAudio(page)
    await page.goto('/#loop=900.bruh-0.vineboom-500')
    await expect(page.locator('#loop-status')).toHaveText(/Press Play/)
    await page.locator('#loop-play').click()
    await expect.poll(async () => (await started(page)).length).toBeGreaterThanOrEqual(5)
    const sounds = await started(page)
    const bruhs = sounds.filter(({ total }) => total < 2)
    const booms = sounds.filter(({ total }) => total > 2)
    expect(bruhs[2].at - bruhs[1].at).toBeCloseTo(0.9)
    expect(booms[1].at - bruhs[1].at).toBeCloseTo(0.5)

    await page.locator('#stop').click()
    await expect(page.locator('#loop-play')).toHaveText('Play')
    await expect(page.locator('.playing')).toHaveCount(0)
    const before = (await started(page)).length
    await page.waitForTimeout(1000)
    expect((await started(page)).length).toBe(before)
})

test('copying a link and opening it gives the same loop', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.goto('/')
    await page.evaluate(() => {
        Clipboard.prototype.writeText = async (text) => { window.copied = text }
    })
    await addSound(page, { name: 'Mine' })
    await page.locator('#loop-open').click()
    await page.locator('#loop-record').click()
    await pad(page, 'Air horn').click()
    await page.locator('.added .pad').click()
    await pad(page, 'Bruh').click()
    await page.waitForTimeout(400)
    await page.locator('#loop-record').click()
    await page.locator('#loop-share').click()
    await expect(page.locator('#loop-status')).toHaveText(/without your own sounds/)
    const link = await page.evaluate(() => window.copied)
    expect(link).toMatch(/#loop=\d+\.airhorn-0\.bruh-\d+$/)
    await page.goto('about:blank')
    await page.goto(link)
    await expect(page.locator('#loop-timeline i')).toHaveCount(2)
})

test('broken links say so', async ({ page }) => {
    await page.goto('/')
    for (const broken of ['', 'x', '1500', '1500.nope-0', '1500.bruh-9999', '999999999.bruh-0', '1500.bruh--1', 'NaN.bruh-0']) {
        await page.evaluate(() => { location.hash = '#loop=1500.bruh-0' })
        await expect(page.locator('#loop-play')).toBeEnabled()
        await page.evaluate((text) => { location.hash = `#loop=${text}` }, broken)
        await expect(page.locator('#loop-status'), broken).toHaveText(/link is broken/)
        await expect(page.locator('#loop-play')).toBeDisabled()
    }
})

test('the loop bar leaves the pads reachable', async ({ page }) => {
    await page.goto('/')
    await page.locator('#loop-open').click()
    for (const [width, height] of [[1366, 650], [667, 375], [390, 664]]) {
        await page.setViewportSize({ width, height })
        expect(await lowestPad(page), `${width}x${height}`).toBeLessThanOrEqual((await page.locator('#loop').boundingBox()).y)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        await page.screenshot({ path: `test-results/loop-${width}.png` })
    }
})
