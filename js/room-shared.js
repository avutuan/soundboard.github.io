// Rooms: one screen plays the sounds (room-host.js), and every phone that joins
// becomes its pads (room-guest.js). Phones connect straight to that screen
// (WebRTC, through PeerJS), and PeerJS's free public server only introduces
// them to each other. This file is what both sides need.
const NAME_LENGTH = 16

export const PREFIX = 'tuans-sound-board-'
// Five letters, without I or O, which look like 1 and 0.
export const CODE = /^[A-HJ-NP-Z]{5}$/
export const RETRY = 2500

export const $ = (id) => document.getElementById(id)
export const bar = $('room')
export const status = $('room-status')

// Safari and Chrome both throw when storage is blocked.
export function remember(storage, key, value) {
    try {
        if (value === undefined) return window[storage].getItem(key)
        if (value === null) window[storage].removeItem(key)
        else window[storage].setItem(key, value)
    } catch {}
}

export async function newPeer(...options) {
    await import('../lib/peerjs.min.js')
    return new window.Peer(...options)
}

export const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH) || 'Someone'

// Tells the other side right away, instead of leaving it to time out. The page
// may come back from the browser's memory, so start over if it does.
export function hangUpWithPage(currentPeer) {
    window.addEventListener('pagehide', () => currentPeer()?.destroy())
    window.addEventListener('pageshow', (event) => {
        if (event.persisted && currentPeer()) location.reload()
    })
}
