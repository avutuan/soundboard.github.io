// Each pad owns one Audio element: pressing it again restarts the sound
// instead of stacking another copy, and "Stop" can reach every sound.
const sounds = []
const volume = document.getElementById('volume')
const slider = volume.querySelector('input')

function wirePad(pad) {
    const sound = new Audio()
    sound.preload = pad.dataset.preload ?? 'auto'
    sound.src = pad.dataset.sound
    sounds.push({ pad, sound, level: Number(pad.dataset.volume ?? 1) })

    // The pad stays lit for as long as its sound is audible.
    sound.addEventListener('playing', () => pad.classList.add('playing'))
    for (const event of ['pause', 'ended']) {
        sound.addEventListener(event, () => pad.classList.remove('playing'))
    }

    pad.addEventListener('click', () => {
        sound.currentTime = 0
        sound.play().catch((error) => {
            // AbortError just means Stop was pressed while the sound was loading.
            if (error.name !== 'AbortError') console.error(`Could not play ${pad.dataset.sound}`, error)
        })
    })
}

document.querySelectorAll('[data-sound]').forEach(wirePad)

document.getElementById('stop').addEventListener('click', () => {
    for (const { sound } of sounds) {
        sound.pause()
        sound.currentTime = 0
    }
})

// The slider scales each pad's own level, so quieter pads stay quieter.
function applyVolume() {
    for (const { sound, level } of sounds) {
        sound.volume = level * slider.value / 100
    }
}
slider.addEventListener('input', applyVolume)
applyVolume()

// iPhones and iPads ignore volume set by a page, so only show the slider where
// it works. iOS can report the new value until the next tick, hence the timeout.
const probe = new Audio()
probe.volume = 0.5
setTimeout(() => {
    volume.hidden = probe.volume !== 0.5
})
