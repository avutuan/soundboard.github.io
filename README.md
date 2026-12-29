# SoundBoard-Website
Fun website with built-in sound pads: https://avutuan.github.io/soundboard.github.io/

## Keyboard
Each pad shows the key that plays it: 1 to 0, then Q, W, E and so on. Escape is "Stop all".

## Loop maker
"Loop" opens a bar for recording presses, repeating them and adding layers (`loop.js`). "Copy link" puts the loop in the address, so nothing is stored anywhere. Links only hold built-in sounds, and they name the sound files, so renaming a file in `sounds/` breaks old links.

## Sounds visitors add
The "+" pad lets anyone add their own sounds. They are saved in that person's browser (IndexedDB, in `added.js`) and never uploaded, so nobody else sees them. Clearing the browser's data deletes them.

The form can also record up to 30 seconds from the microphone (`record.js`) and trim a sound (`trim.js`). Trimming keeps the whole file and remembers which part to play.

## Adding a pad for everyone
Put the sound in `sounds/` and the picture in `pictures/`, then add a button in `index.html`, above the "+" pad:

```html
<button type="button" data-sound="sounds/new.mp3">
    <img src="pictures/new.webp" alt="Name of the sound" width="400" height="400">
</button>
```

Optional on the button: `data-volume="0.8"` (0 to 1), and `data-stream` for long files (over a minute or so), which then load only when pressed. Add `class="wide"` for a widescreen picture. For a pad without a picture, copy the "Air horn" button, which uses an emoji.

If the picture is animated, a still version for people who turn off motion goes in `pictures/still/`; copy the `<picture>` block from an existing pad.

The air horn, rimshot and sad trombone were synthesized for this project, so they are free of anyone else's rights. The other sounds and pictures are memes from around the internet.

The font is [Anton](https://github.com/googlefonts/AntonFont), under the license in `fonts/anton-LICENSE.txt`.

## Running it
The page needs a web server, because browsers don't load its scripts from a double-clicked file:

```sh
python3 -m http.server 4173
```

Then open http://localhost:4173. There is no build step.

## Tests
```sh
npm install
npx playwright install
npm test
```

They open the real page in Chromium, Firefox and WebKit (Safari's engine), and run on GitHub for every push.
