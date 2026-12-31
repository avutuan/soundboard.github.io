# SoundBoard-Website
Fun website with built-in sound pads: https://avutuan.github.io/soundboard.github.io/

## Keyboard
Each pad shows the key that plays it: 1 to 0, then Q, W, E and so on. Escape is "Stop all".

## Loop maker
"Loop" opens a bar for recording presses, repeating them and adding layers (`js/loop.js`). "Copy link" puts the loop in the address, so nothing is stored anywhere. Links only hold built-in sounds, and they name the sound files, so renaming a file in `assets/sounds/` breaks old links.

## Rooms
"Room" turns a screen into a shared board: people scan the QR code, their phones become the pads, and every press plays on that screen (`js/rooms/host.js` is the screen, `js/rooms/guest.js` a phone).

- Phones connect straight to the screen with [PeerJS](https://peerjs.com). Its free public server introduces them to each other, so there is no account to manage, but also nobody to call if it is down. Try a room at the venue before relying on it.
- Put everyone on the same Wi-Fi if you can. PeerJS's free relay, which phones on mobile data may need, did not answer when this was built (December 2026).
- Some networks, such as guest Wi-Fi at schools and offices, stop devices from talking to each other. A phone hotspot usually gets around that.
- The screen's page has to stay open. Reloading it and starting a room again reopens the same one, and phones rejoin by themselves.
- Only built-in sounds work in rooms. "Names" hides the names people type.

PeerJS 1.5.5 and [uqr](https://github.com/unjs/uqr) 0.1.3, which draws the QR code, are copied into `lib/` with their licenses.

## Sounds visitors add
The "+" pad lets anyone add their own sounds. They are saved in that person's browser (IndexedDB, in `js/added/saved-sounds.js`) and never uploaded, so nobody else sees them. Clearing the browser's data deletes them.

The form can also record up to 30 seconds from the microphone (`js/added/record.js`) and trim a sound (`js/added/trim.js`). Trimming keeps the whole file and remembers which part to play.

## Adding a pad for everyone
Put the sound in `assets/sounds/` and the picture in `assets/pictures/`, then add a button in `index.html`, above the "+" pad:

```html
<button type="button" data-sound="assets/sounds/new.mp3">
    <img src="assets/pictures/new.webp" alt="Name of the sound" width="400" height="400">
</button>
```

Optional on the button: `data-volume="0.8"` (0 to 1), and `data-stream` for long files (over a minute or so), which then load only when pressed. Add `class="wide"` for a widescreen picture. For a pad without a picture, copy the "Air horn" button, which uses an emoji.

If the picture is animated, a still version for people who turn off motion goes in `assets/pictures/still/`; copy the `<picture>` block from an existing pad.

The air horn, rimshot and sad trombone were synthesized for this project, so they are free of anyone else's rights. The other sounds and pictures are memes from around the internet.

The font is [Anton](https://github.com/googlefonts/AntonFont), under the license in `assets/fonts/anton-LICENSE.txt`.

## Running it
The page needs a web server, because browsers don't load its scripts from a double-clicked file:

```sh
python3 -m http.server 4173
```

Then open http://localhost:4173. There is no build step.

## Where things are
```
index.html, style.css   the page
js/audio.js             plays every sound
js/board/               the pads, keyboard shortcuts and visuals
js/added/               sounds visitors add: the form, recording, trimming, saving
js/loop.js              the loop maker
js/rooms/               rooms: the big screen (host) and the phones (guest)
assets/                 sounds, pictures and the font
lib/                    code copied from other projects
tests/                  browser tests
```

## Tests
```sh
npm install
npx playwright install
npm test
```

They open the real page in Chromium, Firefox and WebKit (Safari's engine), and run on GitHub for every push.
