# Vibey

A full-screen generative playground: move your pointer to leave colorful patterns, then click or tap to launch screen-wide ripples, fireworks, spirals, and other surprises.

## Run locally

Serve this folder over HTTP so the browser can load the bundled audio files:

```sh
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

The screen has five invisible sound lanes from top to bottom: violin, piano, flute, birds and water, and percussion. Clicks play a locally bundled sample; horizontal position changes the note or sample. The pitched lanes use a C-major pentatonic scale. Movement and press-and-hold gestures are silent. Press and hold for a full-screen visual effect that fades when you release. Press **M** to mute or unmute sounds.

All audio files are bundled under `assets/audio`. The browser loads a selected sample from the local server on first use and caches it for the current page; no audio is downloaded from an external service. Sources and licenses are listed in [`assets/audio/ATTRIBUTION.txt`](assets/audio/ATTRIBUTION.txt). The background texture is randomly selected for each page load.

The animation respects your device's reduced-motion preference.
