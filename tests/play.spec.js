import { test, expect, addSound, lowestPad } from './helpers.js'

test.beforeEach(({ page }) => page.goto('/'))
const builtIn = (page) => page.locator('main > [data-sound]')

test('every built-in pad has a name and a sound that plays', async ({ page }) => {
    for (const pad of await builtIn(page).all()) {
        await expect(pad).toHaveAccessibleName(/\w/)
        await pad.click()
        await expect(pad).toHaveClass(/playing/)
        await page.locator('#stop').click()
    }
})

test('all built-in pads fit on the screen', async ({ page }) => {
    for (const [width, height] of [[1366, 650], [1920, 1080], [1024, 768], [768, 1024], [667, 375], [390, 664], [320, 568]]) {
        await page.setViewportSize({ width, height })
        expect(await lowestPad(page), `${width}x${height}`).toBeLessThanOrEqual(height)
        const smallest = await builtIn(page).evaluateAll((pads) => Math.min(...pads.map((pad) => pad.offsetHeight)))
        expect(smallest, `${width}x${height}`).toBeGreaterThan(80)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
})

test('keys play pads, including added ones, and Escape stops', async ({ page }) => {
    await addSound(page, { name: 'Mine' })
    await page.keyboard.press('1')
    await expect(builtIn(page).first()).toHaveClass(/playing/)
    await page.keyboard.press('9')
    await expect(page.locator('.added .pad')).toHaveClass(/playing/)
    await page.keyboard.press('Escape')
    await expect(page.locator('.playing')).toHaveCount(0)
})

test('typing a name does not play pads', async ({ page }) => {
    await page.locator('#add').click()
    await page.locator('#add-dialog [name=name]').pressSequentially('123')
    await expect(page.locator('.playing')).toHaveCount(0)
})

test('the board moves with the sound, then settles', async ({ page }) => {
    const loud = () => page.locator('main').evaluate((main) => Number(main.style.getPropertyValue('--loud')))
    await builtIn(page).nth(2).click()
    await expect.poll(loud).toBeGreaterThan(0.1)
    await expect.poll(loud).toBeLessThan(0.01)
})

test('nothing moves for people who turn off motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await builtIn(page).nth(2).click()
    await expect(page.locator('.playing')).toHaveCount(1)
    await page.waitForTimeout(200)
    await expect(page.locator('main')).not.toHaveAttribute('style', /loud/)
})
