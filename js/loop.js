// The loop maker: record presses, hear them back over and over, add layers on
// top. A loop made of built-in sounds can be shared as a link.
import { now, outputDelay, wake } from './audio.js'
import { voices, events } from './board/board.js'
import { builtInPads, soundName } from './board/built-in.js'

const LONGEST = 60
const SHORTEST = 0.3
const MOST_HITS = 300
// Hits are handed to the audio clock this far ahead, so they stay on time even
// when the page is busy.
const AHEAD = 0.15

const bar = document.getElementById('loop')
const openButton = document.getElementById('loop-open')
const recordButton = document.getElementById('loop-record')
const playButton = document.getElementById('loop-play')
const undoButton = document.getElementById('loop-undo')
const shareButton = document.getElementById('loop-share')
const timeline = document.getElementById('loop-timeline')
const playhead = document.getElementById('loop-playhead')
const status = document.getElementById('loop-status')

let hits = [] // { pad, time (seconds into the loop), layer }
let length = 0 // Seconds. 0 until the first recording is finished.
let layer = 0
let recording = false
let playing = false
let origin // When the loop started on the now() clock.
let firstPress // The first recording is timed with performance.now(), because the
// audio clock stands still until the browser has got audio going.
let scheduledTo
let timer

const sinceFirstPress = () => (performance.now() - firstPress) / 1000

function recordLabel() {
    if (recording) return length ? 'Done' : 'Finish loop'
    return length ? 'Add layer' : 'Record'
}

function describe() {
    if (recording && length) return 'Play along to add a layer.'
    if (recording) return hits.length ? 'Recording. Press "Finish loop" on the beat.' : 'Press a pad to start.'
    if (!length) return 'Record your presses and they repeat.'
    const layers = new Set(hits.map((hit) => hit.layer)).size
    return `${length.toFixed(1)} s, ${layers} ${layers === 1 ? 'layer' : 'layers'}`
}

function render(message = describe()) {
    recordButton.textContent = recordLabel()
    recordButton.classList.toggle('recording', recording)
    playButton.textContent = playing ? 'Stop' : 'Play'
    playButton.disabled = shareButton.disabled = !length
    undoButton.disabled = !hits.length

    timeline.querySelectorAll('i').forEach((mark) => mark.remove())
    for (const hit of length ? hits : []) {
        const mark = document.createElement('i')
        mark.style.left = `${hit.time / length * 100}%`
        mark.style.top = `${15 + (hit.layer - 1) % 5 * 17}%`
        timeline.append(mark)
    }

    status.textContent = message
}

function schedule() {
    const until = now() + AHEAD
    // After the page was frozen for a while, skip what was missed.
    const since = Math.max(scheduledTo, now() - 0.05)
    const due = []
    for (const hit of hits) {
        let at = origin + hit.time
        at += Math.max(0, Math.ceil((since - at) / length)) * length
        for (; at < until; at += length) due.push({ at, pad: hit.pad })
    }
    due.sort((a, b) => a.at - b.at)
    // A visitor may have removed the pad since.
    for (const { at, pad } of due) {
        voices.get(pad)?.play(at).catch((error) => console.error('Could not play a loop sound', error))
    }
    scheduledTo = until
}

function movePlayhead() {
    if (!playing) return
    playhead.style.left = `${(now() - origin) % length / length * 100}%`
    requestAnimationFrame(movePlayhead)
}

function play() {
    playing = true
    origin = scheduledTo = now()
    schedule()
    timer = setInterval(schedule, 40)
    movePlayhead()
}

function stop() {
    clearInterval(timer)
    playing = recording = false
    if (!length) hits = [] // A first recording that was never finished.
    playhead.style.left = 0
}

function silence() {
    const pads = new Set(hits.map((hit) => hit.pad))
    stop()
    for (const pad of pads) voices.get(pad)?.stop()
}

function finishFirstLayer() {
    clearTimeout(timer)
    recording = false
    if (hits.length) {
        length = Math.max(SHORTEST, Math.min(LONGEST, sinceFirstPress()))
        play()
    }
    render()
}

events.addEventListener('press', ({ detail: pad }) => {
    if (!recording) return
    if (hits.length >= MOST_HITS) return render(`That's the most a loop can hold (${MOST_HITS} presses).`)
    if (length) {
        // People play along to what they hear, which is slightly late.
        const time = now() - outputDelay() - origin
        hits.push({ pad, time: (time % length + length) % length, layer })
    } else {
        // The first press starts the loop, so it has no silence in front.
        if (!hits.length) {
            firstPress = performance.now()
            timer = setTimeout(finishFirstLayer, LONGEST * 1000)
        }
        hits.push({ pad, time: sinceFirstPress(), layer })
    }
    render()
})

events.addEventListener('stop', () => {
    if (!playing && !recording) return
    stop()
    render()
})

recordButton.addEventListener('click', () => {
    if (recording && !length) return finishFirstLayer()
    recording = !recording
    if (recording) {
        wake()
        layer++
        if (length && !playing) play()
    }
    render()
})

playButton.addEventListener('click', () => {
    if (playing) silence()
    else play()
    render()
})

// Takes away the newest layer. Without any layers left, it starts afresh.
undoButton.addEventListener('click', () => {
    const newest = Math.max(...hits.map((hit) => hit.layer))
    const kept = hits.filter((hit) => hit.layer !== newest)
    if (!kept.length) {
        silence()
        length = 0
    }
    hits = kept
    render()
})

openButton.addEventListener('click', () => {
    const open = bar.hidden
    if (!open) silence()
    show(open)
    render()
})

function show(open) {
    bar.hidden = !open
    openButton.setAttribute('aria-expanded', open)
}

// Links look like #loop=2000.bruh-0.vineboom-500: the length, then each pad and
// when it is hit, in milliseconds.
shareButton.addEventListener('click', async () => {
    const shared = hits.filter((hit) => soundName(hit.pad))
    if (!shared.length) return render('Only built-in sounds fit in a link.')
    const parts = shared.map((hit) => `${soundName(hit.pad)}-${Math.floor(hit.time * 1000)}`)
    const link = `${location.origin}${location.pathname}#loop=${[Math.ceil(length * 1000), ...parts].join('.')}`
    try {
        await navigator.clipboard.writeText(link)
        render(shared.length < hits.length ? "Link copied, without your own sounds." : 'Link copied.')
    } catch {
        prompt('Copy this link:', link)
    }
})

function parseLoop(text) {
    const [milliseconds, ...parts] = text.split('.')
    const duration = Number(milliseconds) / 1000
    const found = parts.map((part) => {
        const [, name, time] = part.match(/^(\w+)-(\d+)$/) ?? []
        return { pad: builtInPads.get(name), time: Number(time) / 1000, layer: 1 }
    })
    const good = duration >= SHORTEST && duration <= LONGEST + 0.001
        && found.length > 0 && found.length <= MOST_HITS
        && found.every((hit) => hit.pad && hit.time < duration)
    return good ? { duration, found } : undefined
}

function openLink() {
    if (!location.hash.startsWith('#loop=')) return
    silence()
    const loop = parseLoop(location.hash.slice('#loop='.length))
    hits = loop?.found ?? []
    length = loop?.duration ?? 0
    layer = 1
    show(true)
    render(loop ? 'Someone made you a loop. Press Play.' : 'That loop link is broken.')
}
window.addEventListener('hashchange', openLink)
render()
openLink()
