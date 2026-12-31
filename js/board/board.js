// The board: pads, what happens when one is pressed, volume and "Stop all".
import { Voice, setVolume } from '../audio.js'

// Every pad on the board and the sound it plays, in no particular order.
export const voices = new Map()

// Tells the other features what is going on:
//   'press' (detail: pad)  someone pressed a pad
//   'sound'                a pad started sounding
//   'stop'                 "Stop all" was used
export const events = new EventTarget()

export function press(pad) {
    voices.get(pad).play().catch((error) => {
        console.error(`Could not play "${pad.textContent.trim() || pad.dataset.sound}"`, error)
    })
    events.dispatchEvent(new CustomEvent('press', { detail: pad }))
}

// A phone that has joined a room sends its presses to the big screen instead.
let handlePress = press
export function sendPressesTo(handler) {
    handlePress = handler
}

export function wirePad(pad, src, options) {
    const voice = new Voice(src, options)
    voices.set(pad, voice)
    // The pad stays lit for as long as its sound is audible.
    voice.onstart = () => {
        pad.classList.add('playing')
        events.dispatchEvent(new Event('sound'))
    }
    voice.onend = () => pad.classList.remove('playing')
    pad.addEventListener('click', () => handlePress(pad))
}

export function unwirePad(pad) {
    voices.get(pad).stop()
    voices.delete(pad)
}

for (const pad of document.querySelectorAll('[data-sound]')) {
    wirePad(pad, pad.dataset.sound, {
        level: Number(pad.dataset.volume ?? 1),
        stream: 'stream' in pad.dataset,
    })
}

export function stopAll() {
    for (const voice of voices.values()) voice.stop()
    events.dispatchEvent(new Event('stop'))
}
document.getElementById('stop').addEventListener('click', stopAll)

// The slider scales each pad's own level, so quieter pads stay quieter.
const slider = document.querySelector('#volume input')
slider.addEventListener('input', () => setVolume(slider.value / 100))
// Browsers can restore the slider's last position when the page reloads.
setVolume(slider.value / 100)
