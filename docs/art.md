# Village-poster artwork

Current character refinement: `karambe-actors1`. The player and chimp now use
full-body illustrated sprite poses referenced directly to the menu illustration.
The historical poster refresh below describes the surrounding artwork.

## Character refinement

Original transparent masters are `src/assets/masters/player-poses.png` and
`chimp-poses.png`. Exact generation and stride-correction prompts are in
`src/assets/actor-prompts.json`; the built-in image_gen tool was used with the menu
hero as the style/character reference. The optimized `player-poses.webp` (768×768)
and `chimp-poses.webp` (960×320) preserve transparency using lossless WebP export.

Nine player poses cover unladen idle/walking, overhead carrying idle/walking,
working, blocking and climbing. Three chimp poses cover idle, overhead windup
and release follow-through. They replace the line-drawn limbs in normal play.
Existing body parts remain only as a playable decode-failure fallback. Player
facing, movement, collisions, can anchors and chimp throw timing are unchanged.

The import audits every transparent region, retains padded antialiased edges and
uses one common body scale per actor. Indigo waistbands locate the player pivot;
grounded feet locate the chimp pivot. Source gutters are authored to include the
climbing fingertips and wide throwing arm. These operations happen once during
loading; render reads pre-cached poses. The measured maximum foot-anchor error
across all 12 cached poses is 0.213 world units.

Current combined artwork URLs occupy 1,078,323 bytes. Decoded artwork, sheets and
cached parts total 12,777,804 bytes, within the existing 2 MB / 16 MiB budgets.
`test:art` now passes 43 checks, including walking, climbing, jumping, windup,
release, cached pose counts, ground alignment and corrupted actor-sheet fallback.
Proofs and a 2.5× renderer detail preview are in ignored `test-results/actors1/`.
The first generated sheet duplicated two walking strides; the selected master
contains the corrected alternating stride. Initial equal-cell extraction rejected
overhanging fingertips/feet; authored transparent gutter boundaries resolved it.

Physical Samsung appearance and frame delivery remain a separate user verdict.

## What changed

`karambe-poster5` replaces the generic green interface with an illustrated,
hand-printed village-poster direction: cream paper, indigo ink, clay, olive and
jerry-can yellow. The title is editable SVG lettering. Interface icons use
editable paths in `src/art.js`; `src/illustration.js` handles cached actor frames
and fallback ink drawings. Styles are canonical in `src/game.css`, embedded by the build.

The new art covers start, help, pause, Level Select and results; the game includes
illustrated mountain scenery, carved terrace edges, huts, ladders, water and tank,
player clothing/face, chimp, rocks, snakes, cans and the descending printed sun.
The HUD occupies its own upper band so its timer and Level 3 label do not cover
each other or the chimp's face. Existing world geometry and simulation are unchanged.

## Sources and packaging

- `src/assets/masters/poster-hero.png` and `landscape.png`: original generated PNGs.
- `src/assets/poster-prompts.json`: exact prompts, using the built-in image_gen tool.
- `src/assets/poster-hero.webp` and `landscape.webp`: optimized embedded copies.
- `src/assets/title.svg`: hand-authored title paths, independent of installed fonts.

The hero master was exported to 960×320 WebP, quality 88. The landscape retains
937×1679 pixels, exported to WebP at quality 88. FFmpeg performs export/compression;
the original PNGs are retained without changes. The two embedded WebP sources total
351,172 bytes. Embedded image URLs plus the title total about 469 KB; decoded
images and actor stamps total 7,919,996 bytes, below the 2 MB embedded / 16 MiB
decoded budgets. No fonts, image hosts, scripts or style sheets load at runtime.

`loadArtPack()` decodes each asset once, updates the cached background, and records
`data-art-state` as ready or degraded. A decode failure retains playable drawing
fallbacks. Normal release acceptance requires ready. Actor stamps are rasterized
once at three times their logical size. Texture work stays outside the frame loop.

## Verification and failures caught

`npm run test:art` checks 34 assertions across 320×568, 390×844, 412×915 and desktop:
asset decoding, visible primary actions, control bounds/icons, render isolation,
budgets, offline rendering and a deliberately corrupted scenery decode fallback.
It captures all three levels, carry/fill/pour/block, bridge warning/collapse,
crushed snake, sunset, help, pause, level clear and results. Ignored proofs live in
`test-results/poster5/`; earlier candidates remain in poster1–poster4 directories.

Review caught cropped banner artwork and a crowded Level 3 timer; poster2 fixed
those and moved the HUD above the actors. The phone-access guard then caught the
home-screen action below the smallest viewport; poster3 compacted the heading.
Poster4 gives the volume slider a full 44-pixel touch target. Poster5 explicitly
hides a failed banner image and verifies its playable fallback. A frozen-animation
fixture initially used animation-frame polling; interval polling corrected the
fixture without changing production behavior. Sandbox localhost denial was
resolved by running browser checks with the authorized local-network access.

The existing gameplay, control, release, soundtrack, hazard-route and phone-access
lanes remain release gates. Pages verification now also checks decoded embedded
menu graphics, all five custom interface icons, and records the live menu image.
Physical Samsung art quality and frame delivery require the user's device verdict;
automated success does not claim that verdict.

## Guard coverage

Hermes A–N and P–T: one-file delivery, no external assets/unsafe execution,
render/save isolation, phone layout, visual bounds, lifecycle, build parity,
offline sound/graphics and deployed-artifact proof. O (custom layout editing)
is out of scope. No new mechanics, save migration, control ownership path,
resolution policy or audio mix was introduced by this art card.
