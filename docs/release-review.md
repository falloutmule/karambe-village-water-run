# Illustrated release review

Three independent reviewers assessed different playable builds. The last
reviewer also checked the fix to their remaining finding. SHA-256 prefixes
identify the exact standalone games, including embedded art and music.

## 1 · Baseline — changes required

The first reviewer assessed `karambe-actors2` at commit `02ba7d7`
(`0cfdb5615529`). They found that walking back after the planks collapsed
could leave the player standing on a missing bridge. They also flagged the
short assistive CAN activation, Space handling and continuous idle rendering.

The simulation now checks actual support during collapse and rebuilding.
Tests cover walking into the hole, jumping over it, crossing repaired planks
and exactly one retry while a falling player passes a rebuild. Assistive
activation can complete or cancel work at the spring or tank. Keyboard
coverage separates menu activation from gameplay. A live frame counter now
checks that idle and pause stop drawing until an invalidation.

## 2 · Integrated game — changes required

The second reviewer played `karambe-release2` (`27986cf06107`). Holding LEFT
could carry an empty can straight past the spring and onto the return ladder.
A stale instruction after filling could send the player left once the route
had turned right. The blocking pose clipped the jug at the left edge.

A held empty can now stops in reach of the water. Players can add a second
finger on CAN while still holding LEFT, then start the return climb on the
same hold. The return tip reads current position and the work pose faces
the water. The live contact test waits at the spring for 1.2 seconds before
filling, checks the next instruction and completes the delivery. Separate
tests preserve unladen recovery and deliberate reversals.

## 3 · Offline candidate — pass with one cue correction

The third reviewer exercised `karambe-release4` (`1a96e568aa64`) offline
in Chrome at 320×568. They checked a fresh lock, help, simultaneous 2.3-second
RIGHT and CAN holds, trusted touch cancellation, rotation, pause and resume,
the three tracks, Dev Menu isolation, replay and restart. They also used an
accelerated release fixture for the three clear screens and scrolled the short
results panel by touch to reach Main Menu.

Jumping left past the first shortcut left the marker pointing behind the
runner. The simulation and marker now share the entrance rule. In a focused
retest of `karambe-release5` (`d3774e207a02`), the reviewer observed the
normal shortcut at x=75, the bypass after a jump at x=25, and the full-can
route home at x=420. The marker and actual destination matched in all three
cases. The game suite independently exercises the overshoot.

## Release boundary

[Engineering checks](verification.md) include a full nine-delivery campaign
and the public Pages check. The independent reviews used desktop Chrome
with touch emulation. Physical Samsung long-hold feedback, speaker balance
and smoothness still require an on-device verdict.
