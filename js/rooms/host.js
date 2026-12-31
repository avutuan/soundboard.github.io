// The screen everyone in a room hears. See shared.js for how rooms work.
import { wake } from '../audio.js'
import { press } from '../board/board.js'
import { builtInPads } from '../board/built-in.js'
import { $, bar, status, CODE, PREFIX, RETRY, cleanName, hangUpWithPage, newPeer, remember } from './shared.js'

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ' // The ones CODE allows.
// Quicker presses than this are ignored, per person and per pad.
const PERSON_PAUSE = 200
const PAD_PAUSE = 120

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
        const pad = builtInPads.get(message?.pad)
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
    $('room-qr').hidden = true
    $('room-scan').textContent = 'Scan this with your phone.'
    $('room-code').textContent = code
    $('room-link').textContent = `${location.host}${location.pathname}`
    $('room-lobby').hidden = true
    $('room-invite').hidden = false
    if (!$('room-dialog').open) $('room-dialog').showModal()

    // Comes last, so people can type the code even if this is slow or fails.
    const link = `${location.origin}${location.pathname}?room=${code}`
    try {
        const { renderSVG } = await import('../../lib/uqr.js')
        $('room-qr').innerHTML = renderSVG(link, { border: 2 })
        $('room-qr').hidden = false
    } catch (error) {
        console.warn('Could not draw the QR code', error)
        $('room-scan').textContent = 'The QR code didn\'t load. Close this and press "Show code" to try again.'
    }
}

$('room-open').addEventListener('click', () => {
    // The bar shows once the room is open. Until then its code may still change.
    if (!bar.hidden) return showInvite()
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
        showInvite()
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

hangUpWithPage(() => peer)
