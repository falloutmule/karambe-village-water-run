# Karambe Village Water Run

**[Play on Android Chrome](https://falloutmule.github.io/karambe-village-water-run/)**

The first run is sequential: complete Levels 1, 2, and 3 in one full run to
permanently unlock Level Select on that device. **Start Full Run** remains the
main speedrun route after the selector unlocks.

A portrait arcade speedrun: carry an empty jerry can down the mountain, fill it,
then bring the heavy can home by the long route. Deliver three cans per level.
Rocks join in Level 2; snakes join in Level 3. Hits cost the current attempt and
time, never banked deliveries.

Use **Save offline** on the opening screen, then open
`Karambe-Village-Water-Run.html` with Chrome. The complete game, SFHS touch
runtime, artwork, effects and all three original tracks are in that file.
**Home screen** explains how to add a shortcut. The downloaded HTML is the
copy that works without a connection.

## Music

Each route has a different score, from **Spring Path** through **Stone Steps**
to **The Last Ascent**. A missed jump leaves the music running.

Use the **Music** and **Effects** sliders on the start or pause menu to set
each volume from 0% to 100%. Effects includes button clicks, water sounds and
hazards. Open the pause menu to hear the current track while adjusting the
balance. The runner and stopwatch stay still. Resume continues the same song.
The **Sound** switch mutes everything. The **Music** switch pauses just the
score. Both switches keep the slider settings. Leaving the game silences it.

To try the tracks on a phone, open the [Dev Menu](https://falloutmule.github.io/karambe-village-water-run/?dev=1)
and tap a level with **Sound** and **Music** on. Tap the menu at bottom left
to choose another level. This leaves progress and best times untouched.

## Playing

Clicky controls are the default online and offline. Each press gives one
audible click when sound is on. A small thumb slip keeps the button held.
Use `?clicky=0` to compare the original controls.

Hold LEFT or RIGHT to move into a ladder. Follow the arrow to the spring.
Hold CAN to fill up, then go left and follow the long route home. Hold CAN by
the tank to pour. Face an approaching rock and hold CAN to block it.

Tap CAN to set it down or pick it up. To jump with a full load, put it down
first. Drop a full can on a snake or jump onto the snake with an empty can.
On a keyboard, use the arrows or A/D to move, Up or W to jump, C or Space for
CAN and Escape to pause or resume.

Sound preference and best times persist when browser storage is available.
Private browsing or file-origin storage policies may limit persistence;
downloaded gameplay itself has no network dependency.

## Development

Node 22+; `npm ci`, `npm run build`, `npm run build:check`, then `npm run test:all`.
Tests use installed Chrome via Playwright's `chrome` channel. Edit `src/` and its
build manifest; root `index.html` is generated. There is no server or CDN at runtime.
The small esbuild packer embeds the actual pinned SFHS runtime and preserved
license; it does not claim SFHS packer certification.

The village-poster art sources, embedded asset workflow, and phone verification
are documented in [docs/art.md](docs/art.md). Menu styles live in `src/game.css`.

Append `?dev=1` for the clearly labeled Dev Menu with all three levels. Dev Menu
sessions do not write progression or best times. On localhost or a downloaded
file, the same flag also exposes the `CR.game` and `CR.controls` test hooks. The
public Dev Menu does not expose those mutable hooks. Normal release sessions
expose only build metadata and a read-only `CR.runFullSelfCheck()`.

See [verification](docs/verification.md), [SFHS provenance](docs/sfhs.md),
[audio](docs/audio.md), and the interactive [gameplay](docs/atlas/gameplay.html)
and [runtime](docs/atlas/runtime.html) diagrams. V0.9 development history and
private phone screenshots are preserved outside this public repository.
