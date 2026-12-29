// Everything the site plays goes through one Web Audio graph:
//   voice -> its own level -> master volume -> analyser (for visuals) -> speakers
const context = new AudioContext()
const master = context.createGain()
export const analyser = context.createAnalyser()
master.connect(analyser)
analyser.connect(context.destination)

// Otherwise the silent switch on iPhones mutes the whole board.
export function usePlaybackMode() {
    if (navigator.audioSession) navigator.audioSession.type = 'playback'
}
usePlaybackMode()
export function useMicrophoneMode() {
    if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'
}

// Low quality is plenty for drawing, and keeps long files small in memory.
export async function readWave(blob) {
    const bytes = await blob.arrayBuffer()
    const buffer = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(bytes)
    return { samples: buffer.getChannelData(0), duration: buffer.duration }
}

// Audio may only start after a click, and then takes a moment to get going, so
// features that care about timing call this first.
export const wake = () => { context.resume() }
export const now = () => context.currentTime
// How long after we play something it is actually heard, e.g. over Bluetooth.
export const outputDelay = () => context.outputLatency || 0
export const setVolume = (volume) => { master.gain.value = volume }

// One sound. Playing it again restarts it instead of stacking another copy.
// Sounds are decoded up front so they start on time. Long ones are streamed
// instead, because a decoded song takes up around 100 MB of memory.
export class Voice {
    #src
    #start
    #end
    #stream
    #output = context.createGain()
    #turn = 0
    #loading
    #buffer
    #source
    #element
    #timer

    constructor(src, { level = 1, start = 0, end, stream = false } = {}) {
        this.#src = src
        this.#start = start
        this.#end = end
        this.#stream = stream
        this.#output.gain.value = level
        this.#output.connect(master)
        this.onstart = () => {}
        this.onend = () => {}
        if (!stream) this.#load().catch(() => {}) // Tried again when played.
    }

    #load() {
        this.#loading ??= this.#prepare().catch((error) => {
            this.#loading = undefined
            throw error
        })
        return this.#loading
    }

    async #prepare() {
        if (!this.#stream) {
            const response = await fetch(this.#src)
            if (!response.ok) throw new Error(`${response.status} loading ${this.#src}`)
            const bytes = await response.arrayBuffer()
            try {
                this.#buffer = await context.decodeAudioData(bytes)
                return
            } catch {
                // Some files play fine but can't be decoded, so stream those.
            }
        }
        const element = new Audio(this.#src)
        element.addEventListener('playing', () => {
            this.onstart()
            if (this.#end === undefined) return
            clearTimeout(this.#timer)
            this.#timer = setTimeout(() => element.pause(), (this.#end - element.currentTime) * 1000)
        })
        for (const event of ['pause', 'ended']) {
            element.addEventListener(event, () => {
                clearTimeout(this.#timer)
                this.onend()
            })
        }
        context.createMediaElementSource(element).connect(this.#output)
        this.#element = element
    }

    // `at` is a time on the now() clock. Leave it out to play straight away.
    async play(at = 0) {
        const turn = ++this.#turn
        wake()
        if (!this.#buffer && !this.#element) {
            await this.#load()
            // Stopped, or pressed again, while it was loading.
            if (turn !== this.#turn) return
        }

        clearTimeout(this.#timer)
        const wait = Math.max(0, at - now()) * 1000
        if (this.#element) {
            if (wait) await new Promise((resolve) => { this.#timer = setTimeout(resolve, wait) })
            if (turn !== this.#turn) return
            this.#element.currentTime = this.#start
            await this.#element.play().catch((error) => {
                // AbortError just means it was stopped while loading.
                if (error.name !== 'AbortError') throw error
            })
            return
        }

        const source = context.createBufferSource()
        source.buffer = this.#buffer
        source.connect(this.#output)
        source.onended = () => {
            if (this.#source === source) this.#finish()
        }
        this.#source?.stop(at)
        const end = this.#end ?? this.#buffer.duration
        source.start(at, this.#start, Math.max(0, end - this.#start))
        this.#source = source
        if (wait) this.#timer = setTimeout(() => this.onstart(), wait)
        else this.onstart()
    }

    #finish() {
        clearTimeout(this.#timer)
        this.#source = undefined
        this.onend()
    }

    stop() {
        this.#turn++
        clearTimeout(this.#timer)
        this.#element?.pause()
        if (this.#source) {
            this.#source.stop()
            this.#finish()
        }
    }
}
