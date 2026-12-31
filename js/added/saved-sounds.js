// Keeps the sounds a visitor added in this browser's IndexedDB (localStorage is
// too small for audio). They are never uploaded anywhere.
function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('soundboard', 1)
        request.onupgradeneeded = () => {
            request.result.createObjectStore('sounds', { keyPath: 'id', autoIncrement: true })
        }
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

// Runs one request on the store, and resolves once it is safely on disk.
async function store(mode, run) {
    const database = await openDatabase()
    try {
        return await new Promise((resolve, reject) => {
            const transaction = database.transaction('sounds', mode)
            const request = run(transaction.objectStore('sounds'))
            transaction.oncomplete = () => resolve(request.result)
            transaction.onabort = () => reject(transaction.error)
        })
    } finally {
        database.close()
    }
}

export const loadSounds = () => store('readonly', (sounds) => sounds.getAll())
// Resolves to the new sound's id.
export const saveSound = (entry) => store('readwrite', (sounds) => sounds.add(entry))
export const deleteSound = (id) => store('readwrite', (sounds) => sounds.delete(id))
