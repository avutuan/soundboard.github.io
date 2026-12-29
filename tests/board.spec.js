import { test, expect, loudness } from './helpers.js'

const pad = (page, name) => page.getByRole('button', { name, exact: true })

test.beforeEach(({ page }) => page.goto('/'))

test('a pad lights up while it is audible, then goes dark', async ({ page }) => {
    await pad(page, 'Vine boom').click()
    await expect(pad(page, 'Vine boom')).toHaveClass(/playing/)
    await expect.poll(() => loudness(page)).toBeGreaterThan(0.01)
    await expect(pad(page, 'Vine boom')).not.toHaveClass(/playing/)
})

test('pads play together and "Stop all" silences them, streamed ones too', async ({ page }) => {
    await pad(page, 'Vine boom').click()
    await pad(page, 'Dreams').click()
    await expect(page.locator('.playing')).toHaveCount(2)
    await page.locator('#stop').click()
    await expect(page.locator('.playing')).toHaveCount(0)
    await expect.poll(() => loudness(page)).toBeLessThan(0.001)
})

test('pressing a playing pad restarts it', async ({ page }) => {
    await pad(page, 'Bruh').click() // About one second long.
    await page.waitForTimeout(700)
    await pad(page, 'Bruh').click()
    await page.waitForTimeout(700)
    await expect(pad(page, 'Bruh')).toHaveClass(/playing/)
})

test('the volume slider reaches silence', async ({ page }) => {
    await page.locator('#volume input').fill('0')
    await pad(page, 'Vine boom').click()
    await expect(pad(page, 'Vine boom')).toHaveClass(/playing/)
    await page.waitForTimeout(200)
    expect(await loudness(page)).toBeLessThan(0.001)
})
