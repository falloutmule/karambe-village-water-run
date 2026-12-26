# Original score and sound effects

Karambe Village Water Run uses three original instrumental recordings created
with OpenAI Sound for this release. The music follows the pace of the routes.
These are game compositions. They make no claim of regional authenticity.

| Level | Music | Tempo | In-game loop | MP3 size | Integrated level |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 · Water Run | Spring Path | 112 BPM | 64 bars · 137.143 s | 2,195,506 B | −19.7 LUFS |
| 2 · Rocks | Stone Steps | 120 BPM | 48 bars · 96 s | 1,536,946 B | −19.7 LUFS |
| 3 · Rocks + Snakes | The Last Ascent | 128 BPM | 48 bars · 90 s | 1,440,950 B | −19.5 LUFS |

The opening uses lightly picked guitar, rounded mallet answers and brushed
percussion. The rock route features a more active wooden melody. Interlocking
plucked lines drive the final climb.

## Preparing the loops

Each stereo master was recorded at 48 kHz. Preparation applied a two-pole
32 Hz high-pass filter and level adjustments of −0.5, −4.65 and +0.25 dB.
Cuts use complete 4/4 bars. An equal-power join folds 13, 26 or 35 ms of the
following bar into the beginning of the corresponding loop. Short 1.7 ms
cosine-shaped edge ramps protect media elements with a small gap at wrap.
The release sources are 128 kbps stereo MP3s with Xing headers.
The build reads those finished assets directly. No audio processing tools
or Sound connection are needed to build or play.

The three recordings total 5,173,402 bytes before embedding. Paths, titles,
durations and SHA-256 values are in `src/build-manifest.json`.
The previous recording by falloutmule remains intact in
`src/assets/karambe-village.mp3` as source history. The current build omits it.

## Playback and controls

- Each new level or run starts the corresponding track from the beginning.
  A retry leaves the track and stopwatch running.
- Menus, level completion, blur, page hiding and navigation stop playback.
  Resume continues at the saved position on that route.
- **Sound** is the master switch. **Music** lets players hear effects alone.
  **Volume** controls the shared output from 10 to 100 percent. The settings
  survive reload when browser storage is available.
- Neither page load nor a muted start creates an AudioContext. One audio
  element streams the active data URL through one Web Audio media source.
  Old play promises cannot interfere with a newly selected track.
- The effects bus includes short movement, water, impact, menu and control
  sounds. A seeded noise buffer is independent of gameplay. Hit, block and
  retry cues briefly lower the music.
- Master gain reaches 6 at 100 percent. A compressor starts at −1 dB and a
  smooth final limiter bounds sample magnitude at 0.95.

## Evidence

`npm run test:soundtrack` verifies all three file digests, the mapping of levels
to recordings, actual loop wraps, seek and resume behavior, effects-only play,
muted starts, gesture gating, and rapid source changes. It downloads the
standalone HTML and plays each track in Chrome with networking disabled.

The test samples the live graph with effects and renders every stereo frame
through the same gain, compressor and peak guard in a test-only offline
context. At maximum volume, the three renders measured approximately 0.313,
0.380 and 0.379 RMS. Each peaked at 0.95 with zero samples at or beyond full
scale. These measurements describe digital output. Speaker balance and feel
still need a physical Samsung check.

The Pages gate checks the served artifact byte-for-byte and identifies each
playing media source by digest. The first track runs in the fresh public game.
Levels two and three use the isolated public Dev Menu for verification.
