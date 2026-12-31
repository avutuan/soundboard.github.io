// A phone that joins a room. See shared.js for how rooms work.
import { sendPressesTo } from '../board/board.js'
import { soundName } from '../board/built-in.js'
import { $, bar, status, CODE, PREFIX, RETRY, cleanName, hangUpWithPage, newPeer, remember } from './shared.js'

const GIVE_UP = 12000

let peer
let code
let connection
let attempt = 0

async function connect(name) {
    const mine = ++attempt
    let phone
    let timer
    const again = (message) => {
        if (mine !== attempt) return
        attempt++
        clearTimeout(timer)
        connection = undefined
        status.textContent = message
        setTimeout(() => {
            phone?.destroy()
            if (attempt === mine + 1) connect(name)
        }, RETRY)
    }
    timer = setTimeout(again, GIVE_UP, "Can't reach the big screen. Trying again. The same Wi-Fi may help.")

    try {
        phone = peer = await newPeer()
    } catch {
        return again('No internet. Trying again.')
    }
    phone.on('error', (error) => {
        // Losing the introductions server doesn't matter once we're in.
        if (connection?.open) return
        again(error.type === 'peer-unavailable'
            ? `Room ${code} isn't open. Waiting for it.`
            : 'Connection lost. Trying again.')
    })
    phone.on('open', () => {
        if (mine !== attempt || connection) return
        const line = connection = phone.connect(PREFIX + code, { metadata: { name }, serialization: 'json', reliable: true })
        line.on('open', () => {
            clearTimeout(timer)
            status.textContent = `You're in room ${code}. Press a pad!`
        })
        line.on('data', (message) => {
            if (!message?.closed) return
            attempt++
            connection = undefined
            status.textContent = 'The room has closed. Thanks for playing!'
        })
        line.on('close', () => again('Connection lost. Trying again.'))
    })
}

function join(room) {
    code = room
    document.body.classList.add('guest')
    bar.hidden = false
    status.textContent = `Joining room ${code}`
    sendPressesTo((pad) => {
        const name = soundName(pad)
        // Keys still reach the visitor's own pads, which rooms leave out.
        if (!name || !connection?.open) return
        connection.send({ pad: name })
        pad.classList.add('sent')
        setTimeout(() => pad.classList.remove('sent'), 200)
    })

    const form = $('name-form')
    form.elements.name.value = remember('localStorage', 'name') ?? ''
    $('name-dialog').addEventListener('close', () => {
        const name = cleanName(form.elements.name.value)
        remember('localStorage', 'name', form.elements.name.value.trim() ? name : null)
        connect(name)
    })
    $('name-dialog').showModal()
}
$('room-leave').addEventListener('click', () => { location.href = location.pathname })

const invited = new URLSearchParams(location.search).get('room')?.toUpperCase()
if (CODE.test(invited)) join(invited)

hangUpWithPage(() => peer)
