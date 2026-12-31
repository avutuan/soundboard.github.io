import { test, expect, addSound, fillForm, started, watchAudio } from './helpers.js'

test.beforeEach(async ({ page }) => {
    await watchAudio(page)
    await page.goto('/')
})

test('a trimmed pad plays only the chosen part, also after a reload', async ({ page }) => {
    await fillForm(page) // 4.6 seconds long.
    await expect(page.locator('#trim-length')).toHaveText(/^4\.[56]/)
    await page.locator('#trim-start').fill('1')
    await page.locator('#trim-end').fill('1.8')
    await expect(page.locator('#trim-length')).toHaveText('0.80 s')
    await page.locator('#add-dialog [type=submit]').click()
    const pad = page.locator('.added .pad')
    for (const visit of ['first', 'second']) {
        if (visit === 'second') await page.reload()
        await pad.click()
        await expect(pad).toHaveClass(/playing/)
        const [{ offset, duration }] = await started(page)
        expect(offset).toBe(1)
        expect(duration).toBeCloseTo(0.8)
        await expect(pad).not.toHaveClass(/playing/)
    }
})

test('the part can be heard before saving, and stops when the form closes', async ({ page }) => {
    await fillForm(page)
    await page.locator('#trim-play').click()
    await expect(page.locator('#trim-play')).toHaveText('Stop')
    await page.locator('#add-cancel').click()
    await page.locator('#add').click()
    await expect(page.locator('#trim')).toBeHidden()
    await fillForm(page)
    await page.locator('#trim-end').fill('0.3')
    await page.locator('#trim-play').click()
    await expect(page.locator('#trim-play')).toHaveText('Play this part')
})

test('the buttons stay put while the waveform loads', async ({ page }) => {
    await page.evaluate(() => {
        const decode = OfflineAudioContext.prototype.decodeAudioData
        OfflineAudioContext.prototype.decodeAudioData = async function (bytes) {
            await new Promise((resolve) => { window.finishReading = resolve })
            return decode.call(this, bytes)
        }
    })
    await fillForm(page)
    const add = page.locator('#add-dialog [type=submit]')
    await expect(page.locator('#trim-length')).toHaveText(/Reading/)
    const before = await add.boundingBox()
    await page.waitForFunction(() => window.finishReading)
    await page.evaluate(() => window.finishReading())
    await expect(page.locator('#trim-length')).toHaveText(/ s$/)
    expect(await add.boundingBox()).toEqual(before)
})

test('the start and end cannot cross', async ({ page }) => {
    await fillForm(page)
    await expect(page.locator('#trim-end')).toBeEnabled()
    await page.locator('#trim-end').fill('2')
    await page.locator('#trim-start').fill('3')
    await expect(page.locator('#trim-start')).toHaveValue('1.9')
})

test('both handles can be dragged', async ({ page }) => {
    await fillForm(page)
    await expect(page.locator('#trim-end')).toBeEnabled()
    const box = await page.locator('#trim-end').boundingBox()
    const y = box.y + box.height / 2
    for (const [grab, drop] of [[box.x + box.width - 10, 0.75], [box.x + 10, 0.25]]) {
        await page.mouse.move(grab, y)
        await page.mouse.down()
        await page.mouse.move(box.x + box.width * drop, y, { steps: 4 })
        await page.mouse.up()
    }
    await expect(page.locator('#trim-length')).toHaveText(/^2\./)
})

test('an untouched sound is saved whole', async ({ page }) => {
    await addSound(page)
    await page.locator('.added .pad').click()
    await expect(page.locator('.playing')).toHaveCount(1)
    const [{ offset, duration, total }] = await started(page)
    expect(offset).toBe(0)
    expect(duration).toBe(total)
})

test.describe('recording', () => {
    // A steady tone instead of a real microphone.
    const fakeMicrophone = () => {
        MediaDevices.prototype.getUserMedia = async () => {
            const context = new AudioContext()
            const tone = context.createOscillator()
            const output = context.createMediaStreamDestination()
            tone.connect(output)
            tone.start()
            await context.resume()
            window.microphone = output.stream
            return output.stream
        }
    }

    test('a recording becomes a pad, and the microphone is released', async ({ page }) => {
        await page.evaluate(fakeMicrophone)
        await page.locator('#add').click()
        await page.locator('#record').click()
        await expect(page.locator('#record')).toHaveText(/Stop recording \(1 s\)/)
        await page.locator('#record').click()
        await expect(page.locator('#trim')).toBeVisible()
        expect(await page.evaluate(() => microphone.getTracks().every((track) => track.readyState === 'ended'))).toBe(true)
        await page.locator('#add-dialog [name=name]').fill('Me')
        await page.locator('#add-dialog [type=submit]').click()
        await page.locator('.added .pad').click()
        await expect(page.locator('.added .pad')).toHaveClass(/playing/)
    })

    test('closing the form stops the recording', async ({ page }) => {
        await page.evaluate(fakeMicrophone)
        await page.locator('#add').click()
        await page.locator('#record').click()
        await expect(page.locator('#record')).toHaveText(/Stop/)
        await page.locator('#add-cancel').click()
        await expect.poll(() => page.evaluate(() => microphone.getTracks()[0].readyState)).toBe('ended')
        await page.locator('#add').click()
        await expect(page.locator('#record')).toHaveText('Record with microphone')
        await expect(page.locator('#trim')).toBeHidden()
    })

    test('allowing the microphone after cancelling does not record in the reopened form', async ({ page }) => {
        await page.evaluate(fakeMicrophone)
        await page.evaluate(() => {
            const ask = MediaDevices.prototype.getUserMedia
            MediaDevices.prototype.getUserMedia = async function () {
                await new Promise((resolve) => { window.allow = resolve })
                return ask.call(this)
            }
        })
        const record = page.locator('#record')
        await page.locator('#add').click()
        await record.click()
        await page.waitForFunction(() => window.allow)
        await page.locator('#add-cancel').click()
        await page.locator('#add').click()
        await page.evaluate(() => window.allow())
        await expect(record).toBeEnabled()
        await expect(record).toHaveText('Record with microphone')
        expect(await page.evaluate(() => microphone.getTracks()[0].readyState)).toBe('ended')

        await record.click()
        await page.evaluate(() => window.allow())
        await expect(record).toHaveText(/Stop recording/)
    })

    test('says so when the microphone is blocked', async ({ page }) => {
        await page.evaluate(() => {
            MediaDevices.prototype.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError') }
        })
        await page.locator('#add').click()
        await page.locator('#record').click()
        await expect(page.locator('#add-error')).toHaveText(/microphone is blocked/)
    })
})
