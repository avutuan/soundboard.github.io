// Rooms: one screen plays the sounds, and every phone that joins becomes its
// pads. Phones connect straight to that screen (WebRTC, through PeerJS), and
// PeerJS's free public server only introduces them to each other.
import { wake } from './audio.js'
import { press, sendPressesTo } from './java.js'

const PREFIX = 'tuans-sound-board-'
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ' // No I or O, which look like 1 and 0.
const CODE = /^[A-HJ-NP-Z]{5}$/
const NAME_LENGTH = 16
// Quicker presses than this are ignored, per person and per pad.
const PERSON_PAUSE = 200
const PAD_PAUSE = 120
const RETRY = 2500
const GIVE_UP = 12000

const $ = (id) => document.getElementById(id)
const bar = $('room')
const status = $('room-status')
const builtIn = new Map([...document.querySelectorAll('[data-sound]')]
    .map((pad) => [pad.dataset.sound.match(/([^/]+)\.\w+$/)[1], pad]))

// Safari and Chrome both throw when storage is blocked.
function remember(storage, key, value) {
    try {
        if (value === undefined) return window[storage].getItem(key)
        if (value === null) window[storage].removeItem(key)
        else window[storage].setItem(key, value)
    } catch {}
}

async function newPeer(...options) {
    await import('./lib/peerjs.min.js')
    return new window.Peer(...options)
}

const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH) || 'Someone'

// The screen everyone hears

let peer
let code
const people = new Map() // connection -> { name, last (when they last pressed) }
const lastPress = new Map() // pad -> when someone in the room last pressed it

function showPeople() {
    status.textContent = `Room ${code}: ${people.size} ${people.size === 1 ? 'person' : 'people'} here`
}

async function openRoom(tries = 0) {
    // After a reload, opens the same room, so phones find their way back.
    const old = remember('sessionStorage', 'room')
    code = CODE.test(old) && tries < 3 ? old
        : Array.from(crypto.getRandomValues(new Uint32Array(5)), (n) => LETTERS[n % LETTERS.length]).join('')
    const mine = peer = await newPeer(PREFIX + code)

    return new Promise((resolve, reject) => {
        let opened = false
        mine.on('open', () => {
            opened = true
            remember('sessionStorage', 'room', code)
            resolve()
        })
        mine.on('connection', welcome)
        // Lost the introductions server. People already here are unaffected,
        // but nobody new can join until it is back.
        mine.on('disconnected', () => setTimeout(() => {
            if (opened && peer === mine && !mine.destroyed) mine.reconnect()
        }, RETRY))
        mine.on('error', (error) => {
            if (opened) return console.warn('Room problem', error)
            mine.destroy()
            // The server can take a moment to notice that a reloaded page left.
            if (error.type === 'unavailable-id' && tries < 5) {
                setTimeout(() => openRoom(tries + 1).then(resolve, reject), old ? 1500 : 0)
            } else reject(error)
        })
    })
}

function welcome(connection) {
    const person = { name: cleanName(connection.metadata?.name), last: 0 }
    connection.on('open', () => {
        people.set(connection, person)
        showPeople()
    })
    const leave = () => {
        if (people.delete(connection) && peer) showPeople()
    }
    connection.on('close', leave)
    connection.on('error', leave)
    // A phone that is locked or loses signal goes quiet without saying goodbye.
    connection.on('iceStateChanged', (state) => {
        if (state === 'disconnected') leave()
        else if (state === 'connected' && connection.open) {
            people.set(connection, person)
            showPeople()
        }
    })
    connection.on('data', (message) => {
        const pad = builtIn.get(message?.pad)
        const time = performance.now()
        if (!pad || time - person.last < PERSON_PAUSE || time - (lastPress.get(pad) ?? 0) < PAD_PAUSE) return
        person.last = time
        lastPress.set(pad, time)
        press(pad)
        if ($('room-names').checked) showName(pad, person.name)
    })
}

function showName(pad, name) {
    const box = pad.getBoundingClientRect()
    const label = document.createElement('span')
    label.className = 'presser'
    label.textContent = name
    label.style.left = `${box.left + box.width * (0.3 + Math.random() * 0.4)}px`
    label.style.top = `${box.top + box.height * 0.45}px`
    label.addEventListener('animationend', () => label.remove())
    document.body.append(label)
}

async function showInvite() {
    const link = `${location.origin}${location.pathname}?room=${code}`
    const { renderSVG } = await import('./lib/uqr.js')
    $('room-qr').innerHTML = renderSVG(link, { border: 2 })
    $('room-code').textContent = code
    $('room-link').textContent = `${location.host}${location.pathname}`
    $('room-lobby').hidden = true
    $('room-invite').hidden = false
    if (!$('room-dialog').open) $('room-dialog').showModal()
}

$('room-open').addEventListener('click', () => {
    if (peer) return showInvite()
    $('room-error').textContent = ''
    $('room-lobby').hidden = false
    $('room-invite').hidden = true
    $('room-dialog').showModal()
})

$('room-start').addEventListener('click', async () => {
    wake() // Presses from phones can't start audio here, but this click can.
    $('room-error').textContent = ''
    $('room-start').disabled = true
    try {
        await openRoom()
        bar.hidden = false
        showPeople()
        await showInvite()
    } catch (error) {
        console.warn('Could not open a room', error)
        peer = undefined
        $('room-error').textContent = "Couldn't open a room. Check the internet connection and try again."
    }
    $('room-start').disabled = false
})

$('room-join').addEventListener('submit', (event) => {
    event.preventDefault()
    const typed = $('room-join').elements.code.value.trim().toUpperCase()
    if (CODE.test(typed)) location.search = `?room=${typed}`
    else $('room-error').textContent = 'A room code is five letters, without I or O.'
})
$('room-show').addEventListener('click', showInvite)
for (const button of document.querySelectorAll('.room-done')) {
    button.addEventListener('click', () => $('room-dialog').close())
}

$('room-close').addEventListener('click', () => {
    const closing = peer
    peer = undefined
    for (const connection of people.keys()) connection.send({ closed: true })
    people.clear()
    remember('sessionStorage', 'room', null)
    bar.hidden = true
    // Leaves time for the goodbye to arrive.
    setTimeout(() => closing.destroy(), 500)
})

// A phone that joins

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
        if (!connection?.open) return
        connection.send({ pad: pad.dataset.sound.match(/([^/]+)\.\w+$/)[1] })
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

// Tells the other side right away, instead of leaving it to time out. The page
// may come back from the browser's memory, so start over if it does.
window.addEventListener('pagehide', () => peer?.destroy())
window.addEventListener('pageshow', (event) => {
    if (event.persisted && peer) location.reload()
})
