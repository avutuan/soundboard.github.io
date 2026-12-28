# Add your own sounds

Visitors can add sounds to the board. Only they see them. Approved 2026-12-28.

**Why:** it is a fun site, and people want their own memes and in-jokes on the board.

## What it does
- **Adding:** a "+" pad ends the board. It opens a form for a sound file, a name and an optional picture. With no picture, the pad is a solid color with the name in meme lettering.
- **Playing:** added pads act like the built-in ones: they light up, restart when pressed again, and follow the volume slider and "Stop all".
- **Coming back:** added pads are saved in that browser and come after the built-in five.
- **Removing:** an "Edit" button appears once something has been added. It shows an ✕ on added pads only.
- **Problems:** if a file won't play, is over 20 MB or can't be saved, the form says so and no pad is added.
- **Layout:** the built-in pads keep their size. Extra rows scroll below.

**Not included:** sharing, microphone recording, trimming, reordering.

## Approaches
- **Save in the visitor's browser (chosen).** Free and private, with no accounts. Sounds stay on one device and go away if browser data is cleared.
- **Share with everyone.** Needs a storage service, upload limits and moderation.

## How it is built
- `java.js`: the code that wires up one pad becomes a function, `wirePad(pad)`, used by built-in and added pads.
- `added.js`: the form, saving, showing and removing added pads. IndexedDB holds `{ id, name, sound, picture }`, because `localStorage` is too small for audio.
- No new dependencies and no build step, like the rest of the site.

## Plan
1. Pull `wirePad(pad)` out of `java.js`; the board behaves as before.
2. Add the "+" pad, form, saving and loading.
3. Add Edit and remove.
4. Update the README.

## Checks (in a real browser)
- Add with and without a picture; both play, light up, stop and survive a reload.
- Reject, with a message and no pad: a non-audio file, a file over 20 MB, a broken picture, a blank name, a failed save.
- Remove a pad while it plays: it goes quiet and stays gone after a reload.
- Names with HTML in them show as plain text; long names stay inside the pad.
- The built-in five are the same size as before on phone and desktop.
