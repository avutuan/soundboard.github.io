// Plays the board from the keyboard: 1 to 0, then the letter rows, in the order
// the pads appear. Escape is "Stop all".
import { stopAll } from './board.js'

const KEYS = '1234567890qwertyuiopasdfghjklzxcvbnm'
const board = document.querySelector('main')
let padFor = {}

function assignKeys() {
    padFor = {}
    const pads = board.querySelectorAll('[data-sound], .pad')
    pads.forEach((pad, index) => {
        pad.querySelector('kbd')?.remove()
        const key = KEYS[index]
        if (!key) return
        padFor[key] = pad
        const hint = document.createElement('kbd')
        hint.textContent = key
        hint.ariaHidden = 'true'
        pad.append(hint)
        pad.setAttribute('aria-keyshortcuts', key)
    })
}
assignKeys()
// Runs again when a visitor adds or removes a pad.
new MutationObserver(assignKeys).observe(board, { childList: true })

document.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    if (document.querySelector('dialog[open]')) return
    if (event.target.matches('input:not([type=range])')) return
    if (event.key === 'Escape') stopAll()
    // click() so a key does exactly what pressing the pad does.
    padFor[event.key.toLowerCase()]?.click()
})
