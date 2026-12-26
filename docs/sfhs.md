# SFHS integration

The vendored mobile-controls source began as an exact copy from
`falloutmule/single-file-html-software` commit
`391ed3afe75fa47794e7e1e9f3477e3ec53ecb12`, fetched from origin/main during this task.
It is the actual production TypeScript runtime, not a reimplementation. Its MIT
license is retained in `vendor/sfhs/LICENSE`. The shared checkout had unrelated
dirty work and an older HEAD; vendor files were extracted from the fetched commit.

`runtime.ts` has a bounded product-local extension. Visible phone controls are
neutral touch surfaces, while separate offscreen buttons retain keyboard and
assistive labels outside the touch hit targets. The extension reports authoritative
contact endings and supports cancel-on-leave without dispatching synthetic browser
events. The shared SFHS repository was not modified, and the divergence is named in
`src/build-manifest.json`.

`src/controls.ts` maps movement and CAN to SFHS `hold` primitives and JUMP to a
`pulse` primitive.
SFHS owns contact identity, simultaneous contacts, document release, cancel, lost
capture, lifecycle reset, normalized layouts, and active-contact feedback.
Gameplay actions are drained at the simulation update boundary. CAN taps require
an accepted release of their original owner inside the control; interruption
invalidates both pending actions and active CAN state. Keyboard aliases share a
single CAN transaction and are cleared on lifecycle reset.

Each completed contact releases ownership immediately. Two taps in the same
render frame keep separate queued transactions. The accessible CAN proxy
starts timed work at a spring or tank and cancels safely on a second activation,
interruption or change of context. A physical CAN contact takes priority.
Native menu buttons keep their Space activation and both volume sliders
retain arrow-key control. Both button styles use the same SFHS input path.

The default clicky style allows a held finger to drift up to 18 CSS pixels
outside its original button. The larger tolerance applies only after a press.
One sound plays per new contact when audio is enabled. The `?clicky=0`
comparison style cancels at the button edge and omits the click. The public
Dev Menu and offline game use the same default as the main game.

Two product adapters are deliberate: SFHS `pulse` fires on press, so CAN uses a
validated hold/release transaction instead; SFHS holds can track outside their
rectangle, while this game cancels on leave by dispatching a targeted cancellation
through the native SFHS release route. No shared repository mutation was needed.

Current control-feedback-mobile-controls-dom was inspected. The native
`data-control-active` presentation already follows the exact authoritative owner
state and preserves the game's existing four-button appearance, so the additional
portable preset bridge would add no material benefit here. No separate visual
contact router is used.

The runtime's mount surface is the full visual viewport. Inert original buttons
retain the established responsive grid; generated SFHS controls use their measured
rectangles. Layout and safe-area changes cancel active contacts before relocation.
This adapter does not claim physical Android acceptance: device testing remains
separate from Chromium engineering evidence.
