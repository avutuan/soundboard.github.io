// Each pad owns one Audio element: pressing it again restarts the sound
// instead of stacking another copy, and "Stop" can reach every sound.
const sounds = []

for (const pad of document.querySelectorAll('[data-sound]')) {
    const sound = new Audio()
    sound.preload = pad.dataset.preload ?? 'auto'
    sound.volume = Number(pad.dataset.volume ?? 1)
    sound.src = pad.dataset.sound
    sounds.push(sound)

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

document.getElementById('stop').addEventListener('click', () => {
    for (const sound of sounds) {
        sound.pause()
        sound.currentTime = 0
    }
})
