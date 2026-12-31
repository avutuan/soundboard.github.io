// Records from the microphone straight into the form's "Sound" field, so a
// recording is checked, trimmed and saved exactly like a chosen file.
import { usePlaybackMode, useMicrophoneMode } from '../audio.js'
import { stopAll } from '../board/board.js'

const LONGEST_SECONDS = 30
const dialog = document.getElementById('add-dialog')
const button = document.getElementById('record')
const input = dialog.querySelector('[name=sound]')
const errorText = document.getElementById('add-error')
let recorder
let timesClosed = 0

button.hidden = !(navigator.mediaDevices?.getUserMedia && window.MediaRecorder)

async function start() {
    const before = timesClosed
    const cancelled = () => !dialog.open || timesClosed !== before
    errorText.textContent = ''
    stopAll() // Otherwise the microphone picks up the board.
    useMicrophoneMode()
    let microphone
    try {
        microphone = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error) {
        usePlaybackMode()
        console.warn('No microphone', error)
        if (cancelled()) return
        errorText.textContent = 'The microphone is blocked or missing. Allow it in the browser, then try again.'
        return
    }
    const release = () => {
        microphone.getTracks().forEach((track) => track.stop())
        usePlaybackMode()
    }
    // The form was closed while the browser was asking for permission. It may be
    // open again by now.
    if (cancelled()) return release()

    const parts = []
    const mine = recorder = new MediaRecorder(microphone)
    mine.addEventListener('dataavailable', (event) => parts.push(event.data))
    let seconds = 0
    const showTime = () => { button.textContent = `Stop recording (${seconds} s)` }
    const timer = setInterval(() => {
        seconds++
        showTime()
        if (seconds >= LONGEST_SECONDS) stop()
    }, 1000)
    mine.addEventListener('stop', () => {
        clearInterval(timer)
        release()
        recorder = undefined
        button.textContent = 'Record with microphone'
        if (cancelled()) return
        const files = new DataTransfer()
        const type = mine.mimeType || 'audio/webm'
        files.items.add(new File(parts, `Recording.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type }))
        input.files = files.files
        input.dispatchEvent(new Event('change'))
    })
    mine.start()
    showTime()
}

function stop() {
    if (recorder?.state === 'recording') recorder.stop()
}

button.addEventListener('click', async () => {
    if (recorder) return stop()
    button.disabled = true // While the browser asks for permission.
    await start()
    button.disabled = false
})
dialog.addEventListener('close', () => {
    timesClosed++
    stop()
})
