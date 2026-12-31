import { test, expect, addSound, fillForm, file, fitsWidth, mp3, picture } from './helpers.js'

test.beforeEach(({ page }) => page.goto('/'))

test('an added sound plays and is still there after a reload', async ({ page }) => {
    await expect(page.locator('#edit')).toBeHidden()
    await addSound(page, { name: 'Plain' })
    await addSound(page, { name: 'With picture', picture })
    await page.reload()
    await expect(page.locator('.added .caption')).toHaveText(['Plain', 'With picture'])
    for (const pad of await page.locator('.added .pad').all()) {
        await pad.click()
        await expect(pad).toHaveClass(/playing/)
    }
    await expect(page.locator('main > :last-child')).toHaveId('add')
})

test('names are shown as text, and the longest one fits its pad', async ({ page }) => {
    await addSound(page, { name: '<img src=x onerror=alert(1)>' })
    await expect(page.locator('.added .caption')).toHaveText('<img src=x onerror=alert(1)>')
    await addSound(page, { name: 'W'.repeat(30) })
    for (const width of [1366, 390, 320]) {
        await page.setViewportSize({ width, height: 660 })
        const pad = await page.locator('.added .pad').last().boundingBox()
        const caption = await page.locator('.added .caption').last().boundingBox()
        expect(caption.y).toBeGreaterThanOrEqual(pad.y)
        expect(caption.y + caption.height).toBeLessThanOrEqual(pad.y + pad.height)
        expect(await fitsWidth(page)).toBe(true)
    }
})

for (const [problem, form, message] of [
    ['a file that is not a sound', { sound: file('x.mp3', 'audio/mpeg', Buffer.from('nope '.repeat(999))) }, /won't play/],
    ['a sound over 20 MB', { sound: file('x.mp3', 'audio/mpeg', Buffer.alloc(20 * 1024 * 1024 + 1)) }, /over 20 MB/],
    ['a broken picture', { picture: file('x.png', 'image/png', Buffer.from('nope')) }, /picture won't show/],
    ['a blank name', { name: '   ' }, /name/],
]) {
    test(`refuses ${problem}`, async ({ page }) => {
        await fillForm(page, form)
        await page.locator('#add-dialog [type=submit]').click()
        await expect(page.locator('#add-error')).toHaveText(message)
        await expect(page.locator('.added')).toHaveCount(0)
        await page.locator('#add-cancel').click()
        await page.locator('#add').click()
        await expect(page.locator('#add-error')).toBeEmpty()
    })
}

test.describe('when the browser is out of space', () => {
    test.use({ allowedErrors: ['Could not save the sound'] })
    test('says so and adds nothing', async ({ page }) => {
        await page.evaluate(() => {
            IDBObjectStore.prototype.add = () => { throw new DOMException('full', 'QuotaExceededError') }
        })
        await fillForm(page)
        await page.locator('#add-dialog [type=submit]').click()
        await expect(page.locator('#add-error')).toHaveText(/couldn't save/)
        await expect(page.locator('.added')).toHaveCount(0)
    })
})

test('a sound cancelled while it is being saved is not kept', async ({ page }) => {
    await page.evaluate(() => {
        const add = IDBObjectStore.prototype.add
        IDBObjectStore.prototype.add = function (entry) {
            document.getElementById('add-cancel').click()
            return add.call(this, entry)
        }
    })
    await fillForm(page)
    await page.locator('#add-dialog [type=submit]').click()
    await page.waitForTimeout(300)
    await expect(page.locator('.added')).toHaveCount(0)
    await page.reload()
    await page.waitForTimeout(300)
    await expect(page.locator('.added')).toHaveCount(0)
})

test.describe('a sound cancelled while it is still being checked', () => {
    const submit = (page) => page.locator('#add-dialog [type=submit]')

    test.beforeEach(async ({ page }) => {
        await page.evaluate(() => {
            const decode = HTMLImageElement.prototype.decode
            HTMLImageElement.prototype.decode = async function () {
                await new Promise((resolve) => { window.finishCheck = resolve })
                return decode.call(this)
            }
        })
        await fillForm(page, { name: 'Cancelled', picture })
        await submit(page).click()
        await page.waitForFunction(() => window.finishCheck)
        await page.locator('#add-cancel').click()
        await fillForm(page, { name: 'Next' })
    })

    test('is not added, and leaves the reopened form alone', async ({ page }) => {
        await page.evaluate(() => window.finishCheck())
        await page.waitForTimeout(300)
        await expect(page.locator('.added')).toHaveCount(0)
        await expect(page.locator('#add-dialog [name=name]')).toHaveValue('Next')
        await submit(page).click()
        await expect(page.locator('.added .caption')).toHaveText(['Next'])
    })

    test('does not hold up the next one', async ({ page }) => {
        await submit(page).click({ timeout: 3000 })
        await expect(page.locator('.added .caption')).toHaveText(['Next'])
    })
})

test('removing a pad asks first, silences it and is permanent', async ({ page }) => {
    await addSound(page, { sound: mp3 })
    await page.locator('#edit').click()
    await expect(page.locator('.remove:visible')).toHaveCount(1)

    page.once('dialog', (dialog) => dialog.dismiss())
    await page.locator('.remove').click()
    await expect(page.locator('.added')).toHaveCount(1)

    page.once('dialog', (dialog) => dialog.accept())
    await page.locator('.added .pad').click()
    await page.locator('.remove').click()
    await expect(page.locator('.added')).toHaveCount(0)
    await expect(page.locator('.playing')).toHaveCount(0)
    await expect(page.locator('#edit')).toBeHidden()
    await expect(page.locator('#add')).toBeFocused()

    await page.reload()
    await page.waitForTimeout(300)
    await expect(page.locator('.added')).toHaveCount(0)
})
