// The waveform in the "Add a sound" form, for choosing which part to keep.
// The file itself is saved whole, with the start and end remembered next to it.
import { Voice, readWave } from '../audio.js'

const SHORTEST = 0.1
const area = document.getElementById('trim')
const canvas = area.querySelector('canvas')
const from = document.getElementById('trim-start')
const to = document.getElementById('trim-end')
const playButton = document.getElementById('trim-play')
const lengthText = document.getElementById('trim-length')

let wave
let url
let preview
let turn = 0

export async function showTrim(sound) {
    hideTrim()
    const mine = ++turn
    // Takes up its space right away, so the buttons below don't move later,
    // just as someone presses one.
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height)
    lengthText.textContent = 'Reading the sound'
    from.disabled = to.disabled = playButton.disabled = true
    area.hidden = false

    const read = await readWave(sound).catch(() => undefined)
    if (mine !== turn) return // Another file was picked meanwhile.
    // Can't be drawn. It may still play, so it can be added whole.
    if (!read) return hideTrim()

    wave = read
    url = URL.createObjectURL(sound)
    from.max = to.max = Math.ceil(wave.duration * 100) / 100
    from.value = 0
    to.value = to.max
    from.disabled = to.disabled = playButton.disabled = false
    draw()
}

export function hideTrim() {
    turn++
    stopPreview()
    if (url) URL.revokeObjectURL(url)
    wave = url = undefined
    area.hidden = true
}

// Leaves out an end that wasn't moved, so the sound plays to its very end.
export function chosenPart() {
    if (!wave) return {}
    return {
        ...(Number(from.value) > 0 && { start: Number(from.value) }),
        ...(Number(to.value) < wave.duration && { end: Number(to.value) }),
    }
}

function draw() {
    const { samples, duration } = wave
    const brush = canvas.getContext('2d')
    const { width, height } = canvas
    const step = samples.length / width
    let loudest = 0.01
    const peaks = Array.from({ length: width }, (_, x) => {
        let peak = 0
        for (let i = Math.floor(x * step); i < (x + 1) * step; i++) {
            peak = Math.max(peak, Math.abs(samples[i] ?? 0))
        }
        loudest = Math.max(loudest, peak)
        return peak
    })
    brush.clearRect(0, 0, width, height)
    peaks.forEach((peak, x) => {
        const time = x / width * duration
        brush.fillStyle = time >= from.value && time <= to.value ? '#e6007e' : '#b8c4d0'
        const size = Math.max(2, peak / loudest * height)
        brush.fillRect(x, (height - size) / 2, 1, size)
    })
    lengthText.textContent = `${(Math.min(to.value, duration) - from.value).toFixed(2)} s`
    // Keeps the start handle reachable when both are pushed to the right.
    from.style.zIndex = from.value > duration / 2 ? 1 : 0
}

from.addEventListener('input', () => {
    from.value = Math.max(0, Math.min(from.value, to.value - SHORTEST))
    stopPreview()
    draw()
})
to.addEventListener('input', () => {
    to.value = Math.max(to.value, Number(from.value) + SHORTEST)
    stopPreview()
    draw()
})

function stopPreview() {
    preview?.stop()
    preview = undefined
    playButton.textContent = 'Play this part'
}

playButton.addEventListener('click', () => {
    if (preview) return stopPreview()
    preview = new Voice(url, chosenPart())
    preview.onend = stopPreview
    playButton.textContent = 'Stop'
    preview.play().catch((error) => {
        console.error('Could not play the preview', error)
        stopPreview()
    })
})
