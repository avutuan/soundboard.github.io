import { test, expect, lowestPad } from './helpers.js'

// The connection between screen and phone is real. Only PeerJS's public server
// is replaced, by one that passes messages on inside this test.
function fakeServer() {
    const online = new Map()
    const connectTo = async (page) => {
        await page.route('https://0.peerjs.com/**', (route) => route.fulfill({ body: crypto.randomUUID() }))
        await page.routeWebSocket('wss://0.peerjs.com/**', (socket) => {
            const id = new URL(socket.url()).searchParams.get('id')
            if (online.has(id)) return socket.send(JSON.stringify({ type: 'ID-TAKEN', payload: { msg: 'taken' } }))
            online.set(id, socket)
            socket.onClose(() => online.delete(id))
            socket.onMessage((text) => {
                const message = JSON.parse(text)
                if (!message.dst) return
                const other = online.get(message.dst)
                if (other) other.send(JSON.stringify({ ...message, src: id }))
                else if (message.type === 'OFFER') socket.send(JSON.stringify({ type: 'EXPIRE', src: message.dst, dst: id }))
            })
            socket.send(JSON.stringify({ type: 'OPEN' }))
        })
    }
    connectTo.hangUp = () => online.forEach((socket) => socket.close())
    return connectTo
}

// The browser logs its own error when a room isn't open yet.
test.use({ allowedErrors: ['PeerJS', 'Could not connect to peer'] })

async function openRoom(page) {
    await page.locator('#room-open').click()
    await page.locator('#room-start').click()
    await expect(page.locator('#room-code')).toHaveText(/^[A-Z]{5}$/)
    const code = await page.locator('#room-code').textContent()
    await page.locator('#room-invite .room-done').click()
    return code
}

async function joinRoom(browser, connectTo, code, name) {
    const phone = await browser.newPage({ viewport: { width: 390, height: 664 } })
    await connectTo(phone)
    await phone.goto(`/?room=${code}`)
    await phone.locator('#name-dialog [name=name]').fill(name)
    await phone.locator('#name-dialog [type=submit]').click()
    return phone
}

test.describe('connected', () => {
    // Two WebKits on one computer can't find each other without a relay server.
    // WebKit phones with a Chromium screen, and the reverse, were checked by hand.
    test.skip(({ browserName }) => browserName === 'webkit')

    test('phones play the big screen, see it close, and can come back', async ({ page, browser }) => {
        test.slow()
        const connectTo = fakeServer()
        await connectTo(page)
        await page.goto('/')
        const code = await openRoom(page)
        const ana = await joinRoom(browser, connectTo, code, 'Ana <b>')
        const ben = await joinRoom(browser, connectTo, code, '')
        await expect(page.locator('#room-status')).toHaveText(`Room ${code}: 2 people here`)

        await expect(ana.locator('#room-status')).toHaveText(/You're in/)
        await ana.getByRole('button', { name: 'Vine boom' }).click()
        await expect(page.getByRole('button', { name: 'Vine boom' })).toHaveClass(/playing/)
        await expect(page.locator('.presser')).toHaveText('Ana <b>')

        // Losing the server that introduced them changes nothing.
        connectTo.hangUp()
        await page.waitForTimeout(500)
        await expect(ana.locator('#room-status')).toHaveText(/You're in/)
        await expect(page.locator('#room-status')).toHaveText(/2 people here/)
        await expect(ana.locator('.playing')).toHaveCount(0)

        await page.locator('#room-names').uncheck()
        await expect(page.locator('.presser')).toHaveCount(0)
        await expect(ben.locator('#room-status')).toHaveText(/You're in/)
        await ben.getByRole('button', { name: 'Air horn' }).click()
        await expect(page.getByRole('button', { name: 'Air horn' })).toHaveClass(/playing/)
        await expect(page.locator('.presser')).toHaveCount(0)

        // The big screen reloads: same room, and phones rejoin by themselves.
        await page.reload()
        expect(await openRoom(page)).toBe(code)
        await expect(page.locator('#room-status')).toHaveText(`Room ${code}: 2 people here`, { timeout: 20000 })

        // Ben's phone dies, without a goodbye.
        await ben.close()
        await expect(page.locator('#room-status')).toHaveText(`Room ${code}: 1 person here`, { timeout: 20000 })
        await page.locator('#room-close').click()
        await expect(ana.locator('#room-status')).toHaveText(/has closed/)
        await expect(page.locator('#room')).toBeHidden()
        await ana.close()
    })

    test('a phone can only press pads that exist, and not too fast', async ({ page, browser }) => {
        const connectTo = fakeServer()
        await connectTo(page)
        await page.goto('/')
        await page.evaluate(async () => {
            const { events } = await import('/js/board/board.js')
            window.presses = 0
            events.addEventListener('press', () => { presses++ })
        })
        const code = await openRoom(page)
        const phone = await browser.newPage()
        await connectTo(phone)
        await phone.goto('/')
        await phone.evaluate(async (id) => {
            await import('/lib/peerjs.min.js')
            const peer = new Peer()
            await new Promise((resolve) => { peer.on('open', resolve) })
            const line = peer.connect(id, { serialization: 'json' })
            await new Promise((resolve) => { line.on('open', resolve) })
            for (const message of ['bruh', { pad: 'nope' }, { pad: { x: 1 } }, { pad: '__proto__' }]) line.send(message)
            for (let i = 0; i < 50; i++) line.send({ pad: 'bruh' })
        }, `tuans-sound-board-${code}`)
        await expect.poll(() => page.evaluate(() => presses)).toBeGreaterThan(0)
        await page.waitForTimeout(500)
        expect(await page.evaluate(() => presses)).toBeLessThanOrEqual(3)
        await phone.close()
    })
})

test('a phone waits for a room that is not open yet', async ({ page }) => {
    await fakeServer()(page)
    await page.goto('/?room=abcde')
    await page.locator('#name-dialog [type=submit]').click()
    await expect(page.locator('#room-status')).toHaveText("Room ABCDE isn't open. Waiting for it.")
    for (const [width, height] of [[390, 664], [320, 568], [667, 375]]) {
        await page.setViewportSize({ width, height })
        expect(await lowestPad(page)).toBeLessThanOrEqual((await page.locator('#room').boundingBox()).y)
        await page.screenshot({ path: `test-results/guest-${width}.png` })
    }
    await expect(page.locator('#add')).toBeHidden()
    await expect(page.locator('#stop')).toBeHidden()
})

test('says so when a room cannot be opened or the code is wrong', async ({ page }) => {
    await page.routeWebSocket('wss://0.peerjs.com/**', (socket) => socket.close())
    await page.goto('/')
    await page.locator('#room-open').click()
    await page.locator('#room-join [name=code]').fill('AB1')
    await page.locator('#room-join [type=submit]').click()
    await expect(page.locator('#room-error')).toHaveText(/five letters/)
    await page.locator('#room-start').click()
    await expect(page.locator('#room-error')).toHaveText(/Couldn't open a room/)
    await expect(page.locator('#room-start')).toBeEnabled()
    await expect(page.locator('#room')).toBeHidden()
})

test('Room shows no code until the room is open', async ({ page }) => {
    let finishOpening
    await page.routeWebSocket('wss://0.peerjs.com/**', (socket) => {
        finishOpening = () => socket.send(JSON.stringify({ type: 'OPEN' }))
    })
    await page.goto('/')
    await page.locator('#room-open').click()
    await page.locator('#room-start').click()
    await expect.poll(() => Boolean(finishOpening)).toBe(true)
    await page.locator('#room-lobby .room-done').click()
    await page.locator('#room-open').click()
    await expect(page.locator('#room-lobby')).toBeVisible()
    await expect(page.locator('#room-start')).toBeDisabled()
    await expect(page.locator('#room-invite')).toBeHidden()

    finishOpening()
    await expect(page.locator('#room-code')).toHaveText(/^[A-Z]{5}$/)
    await expect(page.locator('#room-lobby')).toBeHidden()
})

test('the room code does not wait for a slow QR code', async ({ page }) => {
    await fakeServer()(page)
    await page.route('**/lib/uqr.js*', () => {}) // Never answers.
    await page.goto('/')
    await openRoom(page)
    await page.locator('#room-close').click()
    await page.locator('#room-open').click()
    await expect(page.locator('#room-start')).toBeEnabled()
})

test.describe('when a file does not arrive', () => {
    test.use({ allowedErrors: ['Failed to load resource'] })
    const failOnce = (page, path) => page.route(path, (route) => route.abort(), { times: 1 })

    test('a room without its QR code still works, and can be closed', async ({ page }) => {
        await fakeServer()(page)
        await failOnce(page, '**/lib/uqr.js*')
        await page.goto('/')
        await page.locator('#room-open').click()
        await page.locator('#room-start').click()
        await expect(page.locator('#room-code')).toHaveText(/^[A-Z]{5}$/)
        await expect(page.locator('#room-scan')).toHaveText(/didn't load/)
        await expect(page.locator('#room-error')).toBeEmpty()
        await page.locator('#room-invite .room-done').click()

        await page.locator('#room-show').click()
        await expect(page.locator('#room-qr svg')).toBeVisible()
        await expect(page.locator('#room-scan')).toHaveText(/^Scan/)
        await page.locator('#room-invite .room-done').click()

        await page.locator('#room-close').click()
        await expect(page.locator('#room')).toBeHidden()
        await page.waitForTimeout(600) // It hangs up half a second later.
        await page.locator('#room-open').click()
        await expect(page.locator('#room-start')).toBeVisible()
    })

    test('a phone that was offline gets through once it is back', async ({ page }) => {
        await fakeServer()(page)
        await failOnce(page, '**/lib/peerjs.min.js*')
        await page.goto('/?room=abcde')
        await page.locator('#name-dialog [type=submit]').click()
        await expect(page.locator('#room-status')).toHaveText('No internet. Trying again.')
        await expect(page.locator('#room-status')).toHaveText("Room ABCDE isn't open. Waiting for it.", { timeout: 10000 })
    })
})
