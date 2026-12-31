// Loop links and rooms name a built-in sound after its file: "bruh" for
// sounds/bruh.mp3. Sounds a visitor added have no such name.
export const soundName = (pad) => pad.dataset.sound?.match(/([^/]+)\.\w+$/)[1]
export const builtInPads = new Map([...document.querySelectorAll('[data-sound]')]
    .map((pad) => [soundName(pad), pad]))
