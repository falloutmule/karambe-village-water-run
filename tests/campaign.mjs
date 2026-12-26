import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

// Play the release campaign with keyboard events at 60 Hz. The fixture exposes
// the game only to observe the route and advance every 120 Hz simulation step.
// The opening and post-clear reload both use the exact distribution bytes.
const html = fs.readFileSync('index.html', 'utf8');
const hook = 'if (DEV_ACCESS) window.CR.game = game;';
assert.equal(html.split(hook).length, 2, 'one precise instrumentation location');
const fixture = html.replace(hook, 'window.__campaignGame = game; window.requestAnimationFrame = () => 0;');
const url = 'https://karambe.test/index.html';
const { buildId } = JSON.parse(fs.readFileSync('src/build-manifest.json', 'utf8'));
const output = `test-results/${buildId.replace(/^karambe-/, '')}/campaign`;
const browser = await chromium.launch({ channel: 'chrome' });
const evidence = { levels: [], errors: [] };

function playLevel(level) {
  const game = window.__campaignGame;
  if (CR.dev || game.state !== 'playing' || game.runMode !== 'full' || game.level !== level) {
    throw Error('Campaign did not enter level ' + level);
  }
  const held = new Set();
  function key(name, down) {
    if (down === held.has(name)) return;
    document.activeElement.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {
      key: name, bubbles: true, cancelable: true
    }));
    if (down) held.add(name);
    else held.delete(name);
  }
  function releaseKeys() {
    for (const name of held) key(name, false);
  }
  const outbound = [1, -1, 1, -1, -1, -1];
  const inbound = [-1, 1, 1, -1, 1, -1];
  let ticks = 0;
  let deliveries = 0;
  let placing = false;
  while (game.state === 'playing' && ticks < 120 * 180) {
    const p = game.player, c = game.can;
    let move = (c.full ? inbound : outbound)[p.platform];
    if (p.platform === (c.full ? 0 : 5) && p.x < 90) move = 0;
    const snake = level === 3 && p.grounded && !p.climbing && game.snakes.some(s =>
      !s.squashed && !s.cooldown && s.platform === p.platform &&
      (s.x - p.x) * move > 0 && Math.abs(s.x - p.x) < 49);
    key('ArrowUp', snake && !c.full);
    if (snake && c.full && c.held) placing = true;
    // Release the shield, tap to set down the full can, then tap to retrieve
    // it. Leave a frame between presses just as a player lifting a key would.
    if (placing || !c.held) {
      move = 0;
      key('c', !held.has('c'));
      if (!c.held) placing = false;
    } else {
      key('c', true);
      if (c.full && (!game.canPress || game.canPress.time < .17)) move = 0;
    }
    key('ArrowLeft', move < 0);
    key('ArrowRight', move > 0);
    game.controls.flush();
    for (let step = 0; step < 2 && game.state === 'playing'; step++) {
      game.update(1 / 120);
      ticks++;
    }
    if (game.levelRetries) throw Error('Unexpected retry ' + level + ' at tick ' + ticks + ' ' + game.message);
    if (game.levelCans !== deliveries) {
      deliveries++;
      releaseKeys();
      if (game.fullRunUnlocked || localStorage.getItem('karambe-water-run-full-clear')) {
        throw Error('Early unlock before the final results');
      }
    }
  }
  return {
    level, ticks, deliveries, state: game.state, elapsed: game.elapsed, score: game.score,
    splits: game.canSplits, retries: game.levelRetries, rocksBlocked: game.stats.rocks,
    snakesSquashed: game.stats.snakes
  };
}

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page.on('pageerror', error => evidence.errors.push(error.message));
  let instrument = false;
  await page.route('**/*', route => {
    if (route.request().url() === url) {
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: instrument ? fixture : html });
    }
    evidence.errors.push('Unexpected request ' + route.request().url().slice(0, 120));
    return route.abort();
  });
  const checkRelease = async () => {
    assert.ok(await page.evaluate(() => !CR.dev && !CR.game && !CR.controls && !window.__campaignGame));
  };
  const checkProgress = async unlocked => {
    assert.equal(await page.locator('.level-pick').count(), unlocked ? 3 : 0);
    assert.equal(await page.locator('#levelSelectBox').isVisible(), unlocked);
    assert.equal(await page.evaluate(() => localStorage.getItem('karambe-water-run-full-clear')), unlocked ? '1' : null);
  };
  await page.goto(url);
  await checkRelease();
  await checkProgress(false);
  evidence.build = await page.evaluate(() => CR.buildId);
  await page.locator('#soundBtn').click();
  instrument = true;
  await page.reload();
  await checkProgress(false);
  for (let level = 1; level <= 3; level++) {
    await page.locator('#primaryBtn').tap();
    const result = await page.evaluate(playLevel, level);
    evidence.levels.push(result);
    assert.equal(result.state, 'clearing', 'route stalled at level ' + level);
    assert.equal(result.deliveries, 3);
    assert.equal(result.score, level * 3);
    assert.equal(result.splits.length, 3);
    assert.ok(result.splits.every(split => split > 0));
    assert.ok(Math.abs(result.elapsed - result.ticks / 120) < 1e-6);
    assert.ok(Math.abs(result.splits.reduce((a, b) => a + b, 0) - result.elapsed) < 1e-6);
    assert.ok(level === 1 ? !result.rocksBlocked : result.rocksBlocked > evidence.levels[level - 2].rocksBlocked);
    assert.ok(level === 3 ? result.snakesSquashed > 0 : !result.snakesSquashed);
    await page.locator('#overlay.open[data-mode="' + (level === 3 ? 'over' : 'levelComplete') + '"]').waitFor();
    await checkProgress(level === 3);
  }
  instrument = false;
  await page.reload();
  await checkRelease();
  await checkProgress(true);
  const saved = await page.evaluate(() => ({
    times: JSON.parse(localStorage.getItem('karambe-water-run-best-times')),
    total: Number(localStorage.getItem('karambe-water-run-best-total'))
  }));
  assert.deepEqual(saved.times, evidence.levels.map(result => result.elapsed));
  assert.equal(saved.total, saved.times.reduce((a, b) => a + b, 0));
  await page.locator('.level-pick').nth(2).tap();
  assert.equal(await page.locator('#overlay.open').count(), 0);
  await page.locator('#menuBtn').tap();
  assert.match(await page.locator('#overlayTitle').textContent(), /level 3/i);
  await checkProgress(true);
  assert.deepEqual(evidence.errors, []);
  evidence.pass = true;
  console.log('PASS campaign: all nine deliveries via keyboard, no retries, persisted release unlock, ' + saved.total.toFixed(2) + 's');
} finally {
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(output + '/proof.json', JSON.stringify(evidence, null, 2));
  await browser.close();
}
