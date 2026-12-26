import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';

const args = process.argv.slice(2);
const valueFor = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
};
const url = new URL(valueFor('--url', 'https://falloutmule.github.io/karambe-village-water-run/')).href;
const attempts = Number.parseInt(valueFor('--attempts', '1'), 10);
const delayMs = Number.parseInt(valueFor('--delay-ms', '5000'), 10);
if (!Number.isInteger(attempts) || attempts < 1 || attempts > 60) throw Error('--attempts must be 1..60');
if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 60000) throw Error('--delay-ms must be 0..60000');

const proofDir = 'test-results/pages-live';
fs.mkdirSync(proofDir, { recursive: true });
const expected = fs.readFileSync('index.html');
const manifest = JSON.parse(fs.readFileSync('src/build-manifest.json','utf8'));
const tracks = manifest.soundtrack.tracks;
const expectedSha256 = crypto.createHash('sha256').update(expected).digest('hex');
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function waitForCommittedBytes() {
  const observations = [];
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } });
      const bytes = Buffer.from(await response.arrayBuffer());
      const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
      observations.push({ attempt, status: response.status, bytes: bytes.length, sha256 });
      if (response.status === 200 && bytes.equals(expected)) return { bytes, observations };
    } catch (error) {
      observations.push({ attempt, error: error instanceof Error ? error.message : String(error) });
    }
    if (attempt < attempts) await sleep(delayMs);
  }
  throw Object.assign(new Error(`Pages did not serve committed index.html after ${attempts} attempts`), { observations });
}

let browser;
let deploymentObservations = [];
try {
  const deployed = await waitForCommittedBytes();
  deploymentObservations = deployed.observations;
  const { defaultBrowserType: _ignored, ...android } = devices['Pixel 5'];
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ ...android, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [], unexpected = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => {
    if (request.resourceType() !== 'document' && !request.url().startsWith('data:')) unexpected.push(request.url());
  });
  page.on('requestfailed', request => errors.push(request.failure()?.errorText ?? 'request failed'));

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.dataset.artState === 'ready');
  const artwork = await page.evaluate(() => ({
    state: document.documentElement.dataset.artState,
    images: [...document.querySelectorAll('.poster-brand img')].map(image => ({ loaded:image.complete && image.naturalWidth > 0, embedded:image.currentSrc.startsWith('data:image/'), width:image.naturalWidth, height:image.naturalHeight })),
    icons: document.querySelectorAll('.control-icon').length
  }));
  assert.ok(artwork.images.every(image => image.loaded && image.embedded) && artwork.icons === 5, 'custom embedded menu and control artwork loads live');
  await page.screenshot({ path: `${proofDir}/menu.png` });
  assert.equal(await page.locator('.level-pick').count(), 0);
  assert.equal(await page.locator('#levelSelectBox').isVisible(), false);
  const initialCheck = await page.evaluate(() => CR.runFullSelfCheck());
  assert.equal(initialCheck.buildId, manifest.buildId, 'the browser also loaded the deployed build');
  assert.ok(!await page.evaluate(() => CR.dev || CR.game), 'production URL does not expose mutable debug state');
  assert.equal(await page.locator('#sfhs-game-controls').getAttribute('data-surface'), 'clicky', 'release defaults to clicky controls');
  assert.ok(initialCheck.pass, 'initial live self-check passes');

  const soundtrack = [];
  async function checkTrack(track) {
    await page.waitForFunction(duration => {
      const song = document.getElementById('soundtrack');
      return !song.paused && song.currentTime > 0 && song.readyState >= 2 && Math.abs(song.duration - duration) < .15;
    }, track.durationSeconds);
    const playback = await page.locator('#soundtrack').evaluate(async song => {
      const embedded = song.currentSrc.startsWith('data:audio/mpeg;base64,');
      const raw = embedded ? atob(song.currentSrc.split(',')[1]) : '';
      const bytes = new Uint8Array(raw.length);
      for(let i=0; i<raw.length; i++) bytes[i]=raw.charCodeAt(i);
      const digest = await crypto.subtle.digest('SHA-256',bytes);
      const sha256 = Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('');
      return { embedded, duration:song.duration, loop:song.loop, error:song.error?.code ?? null, sha256 };
    });
    assert.ok(playback.embedded && playback.loop && playback.error === null, track.title+' plays live');
    assert.equal(playback.sha256, track.sha256, 'correct live track for level '+track.level);
    return {title:track.title, ...playback};
  }
  assert.equal(await page.locator('#soundtrack').getAttribute('src'), null, 'live music waits for play');
  await page.locator('#primaryBtn').tap();
  const releaseTrack = await checkTrack(tracks[0]);
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    window.__liveTouchDefaults = [];
    document.getElementById('sfhs-game-controls')?.addEventListener('touchstart', event => {
      window.__liveTouchDefaults.push({ trusted: event.isTrusted, prevented: event.defaultPrevented });
    }, { passive: true });
  });
  const centers = [];
  for (const id of ['right', 'can']) {
    const rect = await page.locator(`[data-sfhs-control-id="${id}"]`).boundingBox();
    assert.ok(rect, `${id} control is visible`);
    centers.push({ id: centers.length + 1, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: centers });
  await page.waitForTimeout(500);
  assert.equal(await page.locator('[data-control-active="true"]').count(), 2);
  const defaults = await page.evaluate(() => window.__liveTouchDefaults);
  assert.ok(defaults.length > 0 && defaults.every(event => event.trusted && event.prevented), 'trusted touch defaults are canceled');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  assert.equal(await page.locator('[data-control-active="true"]').count(), 0);

  const selfcheck = await page.evaluate(() => CR.runFullSelfCheck());
  assert.ok(selfcheck.pass, 'post-input live self-check passes');
  await page.screenshot({ path: `${proofDir}/game.png` });
  await page.locator('#menuBtn').click();
  async function hearPauseMusic() {
    const start = await page.locator('#soundtrack').evaluate(song => song.currentTime);
    await page.waitForFunction(t => {
      const song = document.getElementById('soundtrack');
      return !song.paused && song.currentTime > t + .15;
    }, start, {timeout:6000});
    assert.equal(await page.locator('#overlay').getAttribute('data-mode'), 'pause');
    assert.ok(await page.locator('#overlay').isVisible());
  }
  await hearPauseMusic();
  assert.equal((await page.locator('#primaryBtn').textContent())?.trim(), 'RESUME');
  const musicVolume = page.getByRole('slider', { name: 'Music volume' });
  const effectsVolume = page.getByRole('slider', { name: 'Sound effects volume' });
  await musicVolume.fill('37');
  assert.equal(await effectsVolume.inputValue(), '100', 'music leaves effects alone');
  await effectsVolume.fill('82');
  assert.equal(await musicVolume.inputValue(), '37', 'effects leave music alone');
  await hearPauseMusic();
  await page.screenshot({ path: `${proofDir}/mix.png` });
  await page.goto(new URL('?dev=1', url).href, { waitUntil: 'networkidle' });
  assert.ok(await page.evaluate(() => CR.dev && !CR.game && !CR.controls), 'public Dev Menu does not expose mutable debug state');
  assert.equal(await page.locator('#sfhs-game-controls').getAttribute('data-surface'), 'clicky', 'Dev Menu defaults to clicky controls');
  assert.equal(await page.locator('.level-pick').count(), 3);
  assert.equal(await page.locator('#levelSelectBox').isVisible(), true);
  assert.equal((await page.locator('.level-select-title').textContent())?.trim(), 'DEV MENU — LEVEL ACCESS');
  assert.equal(await musicVolume.inputValue(), '37', 'music level persists across release and Dev Menu');
  assert.equal(await effectsVolume.inputValue(), '82', 'effects level persists across release and Dev Menu');
  for (const track of tracks) {
    await page.locator('.level-pick').nth(track.level-1).tap();
    soundtrack.push(await checkTrack(track));
    await page.screenshot({path:`${proofDir}/level-${track.level}.png`});
    await page.locator('#menuBtn').tap();
    await hearPauseMusic();
    assert.equal(await page.locator('#musicVolumeValue').textContent(), '37%');
    assert.equal(await page.locator('#effectsVolumeValue').textContent(), '82%');
    assert.ok((await page.locator('#musicTitle').textContent()).includes(track.title));
  }
  await page.locator('#musicBtn').tap();
  assert.ok(await page.locator('#soundtrack').evaluate(song => song.paused), 'music switch silences the pause menu');
  await page.locator('#primaryBtn').tap();
  await page.waitForTimeout(300);
  assert.ok(await page.locator('#soundtrack').evaluate(song => song.paused), 'music-off mode works live');
  assert.equal(await page.evaluate(()=>localStorage.getItem('karambe-water-run-full-clear')), null);
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);

  const proof = {
    pass: true,
    url,
    status: 200,
    bytes: deployed.bytes.length,
    sha256: expectedSha256,
    build: selfcheck.buildId,
    attempts: deployed.observations,
    selfcheck,
    liveMultitouchAndCancel: true,
    trustedTouchDefaultsCanceled: true,
    publicDevMenuIsolated: true,
    clickyDefaultVerified: true,
    pauseMusicVerified: true,
    volumePercent: { music: 37, effects: 82 },
    musicSwitchVerified: true,
    releaseTrack,
    soundtrack,
    artwork,
    errors,
    unexpectedRequests: unexpected,
    physicalPhone: 'not tested'
  };
  fs.writeFileSync(`${proofDir}/proof.json`, JSON.stringify(proof, null, 2));
  console.log(JSON.stringify(proof));
} catch (error) {
  const failure = {
    pass: false,
    url,
    expectedBytes: expected.length,
    expectedSha256,
    observations: error?.observations ?? deploymentObservations,
    error: error instanceof Error ? error.message : String(error)
  };
  fs.writeFileSync(`${proofDir}/proof.json`, JSON.stringify(failure, null, 2));
  throw error;
} finally {
  await browser?.close();
}
