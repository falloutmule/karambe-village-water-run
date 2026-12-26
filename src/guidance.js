import { BOTTOM_PLATFORM, BRIDGE_X1, BRIDGE_X2, UPPER_BYPASS, LOWER_BYPASS, springLadder } from './game.js';

// The arrow sits on the destination ladder. Never point through a missing
// floor or towards a shortcut that a full can cannot use.
const down = [
  { x:420, to:1, dir:1 }, null, { x:420, to:BOTTOM_PLATFORM, dir:1 },
  { x:385, to:LOWER_BYPASS, dir:1 }, { x:35, to:BOTTOM_PLATFORM, dir:-1 }, null
];
const up = [
  null, { x:420, to:0, dir:1 }, null,
  { x:25, to:1, dir:-1 }, { x:385, to:UPPER_BYPASS, dir:1 }, { x:35, to:LOWER_BYPASS, dir:-1 }
];

export function nextLadder(game) {
  const { player, can } = game;
  if (!can.held || player.climbing) return null;
  if (player.platform === 1 && !can.full) return springLadder(player.x, can.full);
  if (player.platform === 2 && player.x <= BRIDGE_X1 && game.bridgeIsOpenAt((BRIDGE_X1 + BRIDGE_X2)/2)) return null;
  return (can.full ? up : down)[player.platform];
}

export function routePrompt(game) {
  const { player:p, can, bridge } = game;
  if (game.state === 'clearing') return 'Three cans delivered!';
  if (game.state !== 'playing') return '';
  if (p.fallDrop) return 'Walkway fall!';
  const work = game.canContext();
  if (work === 'fill') return can.fill ? 'Filling…  Keep holding CAN' : 'Hold CAN to fill at the spring';
  if (work === 'pour') return can.pour ? 'Pouring…  Keep holding CAN' : 'Hold CAN to pour into the tank';
  if (p.fullCanWarning > 0) return 'Set the full can down to jump';
  if (can.held && can.full && p.platform === BOTTOM_PLATFORM && p.grounded && p.x < 130) {
    return 'Full can! Hold LEFT for the long way up';
  }
  if (game.messageTimer > 0 && game.message) return game.message;
  if (!can.held) {
    if (game.canPickUp()) return 'Tap CAN to pick it up';
    if (p.platform === can.platform) return can.x > p.x ? 'Move right to your can' : 'Move left to your can';
    return can.platform > p.platform ? 'Your can is on a lower path' : 'Your can is on a higher path';
  }
  if (p.platform === 2 && p.x < BRIDGE_X2) {
    if (bridge.state === 'warning') return 'Keep moving! The bridge is breaking';
    if (game.bridgeIsOpenAt((BRIDGE_X1 + BRIDGE_X2)/2)) return 'Jump the gap or wait for repairs';
    if (p.x < BRIDGE_X1) return 'Hold RIGHT across the bridge';
  }
  if (game.hasSnakes() && p.grounded && game.snakes.some(s =>
    s.platform === p.platform && !s.squashed && !s.cooldown && Math.abs(s.x - p.x) < 135)) {
    return can.full ? 'Tap CAN near the snake to crush it' : 'Jump onto the snake';
  }
  if (game.hasRocks() && !p.blocking && p.grounded && game.rocks.some(rock =>
    rock.platform === p.platform && rock.state === 'rolling' && Math.abs(rock.x - p.x) < 130)) {
    return 'Face the rock and hold CAN to block';
  }
  if (p.climbing) return can.full ? 'Take the long way back to the village' : 'Follow the ladders to the spring';
  if (p.platform === BOTTOM_PLATFORM && !can.full) return 'Go left to the spring';
  if (p.platform === 0 && can.full) return 'Go left to the village tank';
  if (game.hasRocks() && p.platform === 0 && !p.blocking && game.elapsed < 2.5) return 'Hold CAN to block rocks in front of you';
  const ladder = nextLadder(game);
  if (!ladder) return 'Take the long way back to the village';
  const side = ladder.dir === 1 ? 'RIGHT' : 'LEFT';
  if (p.connectorLock?.to === ladder.to) return `Release and hold ${side} to climb back`;
  if (Math.abs(p.x - ladder.x) < 75) return `Keep holding ${side} to climb`;
  if (p.platform === 0 && game.levelCans === 0) return 'Hold RIGHT to reach the ladder';
  return `Go ${side} to the next ladder`;
}
