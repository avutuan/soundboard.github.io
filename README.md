# SoundBoard-Website
Fun website with built-in sound pads: https://avutuan.github.io/soundboard.github.io/

## Adding a pad
Put the sound in `sounds/` and the picture in `pictures/`, then add a button inside `<main>` in `index.html`:

```html
<button type="button" data-sound="sounds/new.mp3">
    <img src="pictures/new.webp" alt="Name of the sound" width="200" height="200">
</button>
```

Optional on the button: `data-volume="0.8"` (0 to 1), and `data-preload="none"` for long files that should only load when pressed.
