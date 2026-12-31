// Sounds visitors add for themselves: the form, and their pads on the board.
import { wirePad, unwirePad } from '../board/board.js'
import { loadSounds, saveSound, deleteSound } from './saved-sounds.js'
import { showTrim, hideTrim, chosenPart } from './trim.js'

const MAX_BYTES = 20 * 1024 * 1024
// Bigger sounds are streamed, so they don't fill the memory once decoded.
const STREAM_BYTES = 1.5 * 1024 * 1024
const board = document.querySelector('main')
const addPad = document.getElementById('add')
const editButton = document.getElementById('edit')
const dialog = document.getElementById('add-dialog')
const form = dialog.querySelector('form')
const submitButton = form.querySelector('[type="submit"]')
const errorText = document.getElementById('add-error')

// Counts how often the form was opened. Checking a file can take a while, and by
// then the visitor may have cancelled, or even opened the form again.
let visit = 0
const stillOpen = (mine) => dialog.open && mine === visit

function showPad({ id, name, sound, picture, start, end }) {
    const holder = document.createElement('div')
    holder.className = 'added'

    const pad = document.createElement('button')
    pad.type = 'button'
    pad.className = 'pad'
    const src = URL.createObjectURL(sound)
    if (picture) {
        const image = document.createElement('img')
        image.src = URL.createObjectURL(picture)
        image.alt = ''
        pad.append(image)
    }
    const caption = document.createElement('span')
    caption.className = 'caption'
    caption.textContent = name
    pad.append(caption)

    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'remove'
    remove.textContent = '✕'
    remove.ariaLabel = `Remove ${name}`
    remove.addEventListener('click', () => removePad(id, name, holder, src))

    holder.append(pad, remove)
    addPad.before(holder)
    wirePad(pad, src, { start, end, stream: sound.size > STREAM_BYTES })
    editButton.hidden = false
}

async function removePad(id, name, holder, src) {
    if (!confirm(`Remove "${name}"? This can't be undone.`)) return
    try {
        await deleteSound(id)
    } catch (error) {
        console.error(`Could not remove ${name}`, error)
        alert(`Could not remove "${name}". Please try again.`)
        return
    }

    unwirePad(holder.querySelector('.pad'))
    URL.revokeObjectURL(src)
    const image = holder.querySelector('img')
    if (image) URL.revokeObjectURL(image.src)
    holder.remove()

    if (board.querySelector('.added')) {
        editButton.focus()
    } else {
        setEditing(false)
        editButton.hidden = true
        addPad.focus()
    }
}

function setEditing(editing) {
    board.classList.toggle('editing', editing)
    editButton.textContent = editing ? 'Done' : 'Edit'
}

// Loads just enough of the file to know that this browser can play it.
async function canPlay(file) {
    const url = URL.createObjectURL(file)
    const probe = new Audio()
    try {
        return await new Promise((resolve) => {
            probe.onloadedmetadata = () => resolve(true)
            probe.onerror = () => resolve(false)
            setTimeout(resolve, 10000, false)
            probe.preload = 'metadata'
            probe.src = url
            probe.load()
        })
    } finally {
        URL.revokeObjectURL(url)
    }
}

async function canShow(file) {
    const url = URL.createObjectURL(file)
    const probe = new Image()
    probe.src = url
    try {
        await probe.decode()
        return true
    } catch {
        return false
    } finally {
        URL.revokeObjectURL(url)
    }
}

async function findProblem({ name, sound, picture }) {
    if (!name) return 'Give the sound a name.'
    if (sound.size > MAX_BYTES) return 'That sound is over 20 MB. Try a shorter one.'
    if (picture?.size > MAX_BYTES) return 'That picture is over 20 MB. Try a smaller one.'
    if (!await canPlay(sound)) return "That sound won't play in this browser. Try an MP3."
    if (picture && !await canShow(picture)) return "That picture won't show in this browser. Try a JPG, PNG or GIF."
}

async function addSound() {
    const mine = visit
    const entry = {
        name: form.elements.name.value.trim(),
        sound: form.elements.sound.files[0],
        picture: form.elements.picture.files[0],
        ...chosenPart(),
    }
    const problem = await findProblem(entry)
    if (!stillOpen(mine)) return
    if (problem) {
        errorText.textContent = problem
        return
    }

    try {
        entry.id = await saveSound(entry)
    } catch (error) {
        console.error('Could not save the sound', error)
        if (stillOpen(mine)) errorText.textContent = "This browser couldn't save the sound. It may be out of space or in private mode."
        return
    }
    if (!stillOpen(mine)) {
        await deleteSound(entry.id).catch((error) => console.error('Could not remove the cancelled sound', error))
        return
    }
    showPad(entry)
    dialog.close()
    // Asks the browser not to clear the sounds when it runs low on space.
    navigator.storage?.persist?.().catch(() => {})
}

form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const mine = visit
    submitButton.disabled = true
    errorText.textContent = ''
    await addSound()
    if (mine === visit) submitButton.disabled = false
})

addPad.addEventListener('click', () => {
    visit++
    form.reset()
    submitButton.disabled = false
    errorText.textContent = ''
    dialog.showModal()
})
form.elements.sound.addEventListener('change', () => {
    const sound = form.elements.sound.files[0]
    if (sound && sound.size <= MAX_BYTES) showTrim(sound)
    else hideTrim()
})
dialog.addEventListener('close', hideTrim)
document.getElementById('add-cancel').addEventListener('click', () => dialog.close())
editButton.addEventListener('click', () => setEditing(!board.classList.contains('editing')))

loadSounds()
    .then((entries) => entries.forEach(showPad))
    .catch((error) => console.error('Could not load the added sounds', error))
