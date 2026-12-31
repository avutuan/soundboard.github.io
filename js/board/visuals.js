// Makes the page move with the sound: pads that are playing pulse, and bars
// rise behind the board. Does nothing for people who turn off motion.
import { analyser } from '../audio.js'
import { events } from './board.js'

const BARS = 40
const board = document.querySelector('main')
const canvas = document.getElementById('visuals')
const brush = canvas.getContext('2d')
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)')
const levels = new Uint8Array(analyser.frequencyBinCount)
let running = false

function draw() {
    analyser.getByteFrequencyData(levels)
    const loudest = Math.max(...levels)
    const silent = loudest === 0 && !board.querySelector('.playing')

    canvas.width = innerWidth
    canvas.height = innerHeight
    brush.fillStyle = 'rgb(255 255 255 / 30%)'
    const width = canvas.width / BARS
    for (let bar = 0; bar < BARS; bar++) {
        // Squeezes the high notes together, where little happens.
        const level = levels[Math.floor((bar / BARS) ** 2 * levels.length * 0.6)] / 255
        const height = level ** 2 * canvas.height * 0.9
        brush.fillRect(bar * width + 2, canvas.height - height, width - 4, height)
    }
    board.style.setProperty('--loud', (loudest / 255) ** 3)

    running = !silent && !lessMotion.matches
    if (running) requestAnimationFrame(draw)
    else {
        canvas.width = 0
        board.style.removeProperty('--loud')
    }
}

events.addEventListener('sound', () => {
    if (running || lessMotion.matches) return
    running = true
    requestAnimationFrame(draw)
})
