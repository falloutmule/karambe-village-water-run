import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const html = fs.readFileSync('index.html');
const manifest = JSON.parse(fs.readFileSync('src/build-manifest.json', 'utf8'));
const tracks = manifest.soundtrack.tracks;
const root = path.resolve('test-results', manifest.buildId.replace(/^karambe-/, ''), 'soundtrack');
fs.mkdirSync(root, { recursive: true });
const checks = [], errors = [], unexpected = [];
const proof = { build: manifest.buildId, checks, errors, unexpected, routes: [], offline: [] };
function check(value, name) {
  assert.ok(value, name);
  checks.push(name);
}

const embedded = [...html.toString().matchAll(/data:audio\/mpeg;base64,([A-Za-z0-9+/=]+)/g)]
  .map(match => Buffer.from(match[1], 'base64'));
assert.deepEqual(tracks.map(track => track.level), [1, 2, 3]);
assert.equal(embedded.length, 3);
assert.equal(new Set(tracks.map(track => track.sha256)).size, 3);
for (const track of tracks) {
  const original = fs.readFileSync(track.path);
  assert.equal(crypto.createHash('sha256').update(original).digest('hex'), track.sha256);
  check(embedded.some(bytes => bytes.equals(original)), track.title + ' matches its source and manifest');
}

const server = http.createServer((request, response) => {
  if (!['/', '/index.html'].includes(new URL(request.url, 'http://localhost').pathname)) {
    response.writeHead(404); response.end(); return;
  }
  response.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' });
  response.end(html);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ channel: 'chrome', headless: true });

async function session() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
  await context.addInitScript(() => {
    const counts = window.__audioCounts = { contexts: 0, sources: 0, loads: 0, pauses: 0, vibrations: 0 };
    const Native = window.AudioContext;
    const createSource = Native.prototype.createMediaElementSource;
    Native.prototype.createMediaElementSource = function (...args) {
      counts.sources++;
      return createSource.apply(this, args);
    };
    window.AudioContext = new Proxy(Native, { construct(target, args) {
      counts.contexts++;
      return Reflect.construct(target, args);
    } });
    document.addEventListener('loadstart', event => {
      if (event.target.id === 'soundtrack') counts.loads++;
    }, true);
    document.addEventListener('pause', event => {
      if (event.target.id === 'soundtrack') counts.pauses++;
    }, true);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => { counts.vibrations++; return true; } });
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => {
    if (request.resourceType() !== 'document' && !request.url().startsWith('data:')) unexpected.push(request.url());
  });
  return { context, page };
}

async function songState(page) {
  return page.locator('#soundtrack').evaluate(song => ({
    paused: song.paused, time: song.currentTime, duration: song.duration, loop: song.loop,
    error: song.error?.code ?? null, counts: window.__audioCounts
  }));
}

async function waitPlaying(page, after = 0) {
  await page.waitForFunction(time => {
    const song = document.getElementById('soundtrack');
    return !song.paused && !song.seeking && song.currentTime > time && song.readyState >= 2;
  }, after);
}

async function checkPlaying(page, track, mode) {
  await waitPlaying(page);
  const state = await songState(page);
  const sha256 = await page.locator('#soundtrack').evaluate(async song => {
    if (!song.currentSrc.startsWith('data:audio/mpeg;base64,')) return '';
    const raw = atob(song.currentSrc.split(',')[1]);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
  });
  check(sha256 === track.sha256 && Math.abs(state.duration - track.durationSeconds) < .15 &&
    state.loop && state.error === null, mode + ' plays complete ' + track.title);
  check(state.counts.contexts === 1 && state.counts.sources === 1 && state.counts.vibrations === 0 &&
    await page.locator('audio').count() === 1, mode + ' has one player and audio graph for level ' + track.level);
  return { ...state, sha256 };
}

async function checkWrap(page, track) {
  // Observe the seek at the end before accepting a return to the opening.
  const nearEnd = await page.locator('#soundtrack').evaluate(song => new Promise(resolve => {
    song.addEventListener('seeked', () => resolve(song.currentTime), { once: true });
    song.currentTime = song.duration - .65;
  }));
  assert.ok(nearEnd > track.durationSeconds - 1);
  await page.waitForFunction(() => {
    const song = document.getElementById('soundtrack');
    return !song.seeking && !song.paused && song.currentTime > 0 && song.currentTime < 3;
  }, null, { timeout: 8000 });
  const looped = await songState(page);
  check(looped.time < 3 && !looped.error && !looped.paused, track.title + ' wraps and continues playing');
  return { nearEnd, looped };
}

// Sample the actual post-limiter graph. The analyser has no audible return.
async function sampleOutput(effects = false) {
  const sound = CR.game.sound;
  const analyser = sound.ctx.createAnalyser();
  analyser.fftSize = 2048;
  sound.peakGuard.connect(analyser);
  const before = sound.diagnostics.sfxVoices;
  if (effects) { sound.controlPress(); sound.hit(); sound.clear(); }
  let sum = 0, peak = 0;
  const data = new Float32Array(analyser.fftSize);
  const count = effects ? 32 : 12;
  for (let i = 0; i < count; i++) {
    await new Promise(resolve => setTimeout(resolve, 12));
    analyser.getFloatTimeDomainData(data);
    for (const sample of data) {
      sum += sample * sample;
      peak = Math.max(peak, Math.abs(sample));
    }
  }
  sound.peakGuard.disconnect(analyser);
  return { rms: Math.sqrt(sum / (count * data.length)), peak, voicesScheduled: sound.diagnostics.sfxVoices - before };
}

// Measure the same live audio immediately before and after the user gain.
// Menu clicks use the separate effects path and cannot satisfy this check.
async function measurePausedMusic() {
  const s = CR.game.sound;
  const meters = [s.musicDuck, s.musicBus].map(node => {
    const analyser = s.ctx.createAnalyser();
    analyser.fftSize = 2048;
    node.connect(analyser);
    return { node, analyser, samples:new Float32Array(analyser.fftSize) };
  });
  const power = [0,0];
  try {
    await new Promise(resolve=>setTimeout(resolve,130));
    for (let i=0; i<12; i++) {
      await new Promise(resolve=>setTimeout(resolve,15));
      meters.forEach(({analyser,samples}, index) => {
        analyser.getFloatTimeDomainData(samples);
        for (const sample of samples) power[index] += sample*sample;
      });
    }
  } finally { for (const {node,analyser} of meters) node.disconnect(analyser); }
  return { ratio:Math.sqrt(power[1]/power[0]), signal:power[1], time:CR.game.elapsed, state:CR.game.state };
}

// Decode and render each complete recording separately. No runtime paths
// decode an entire track, and only scalar measurements leave the browser.
async function measureStereo() {
  const sound = CR.game.sound;
  const raw = atob(sound.soundtrack.currentSrc.split(',')[1]);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const decoder = new OfflineAudioContext(2, 1, sound.ctx.sampleRate);
  const track = await decoder.decodeAudioData(bytes.buffer);
  function levels(buffer) {
    let peak = 0, clipped = 0;
    const channels = [];
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const data = buffer.getChannelData(channel);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const sample = data[i];
        sum += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
        if (Math.abs(sample) >= 1) clipped++;
      }
      channels.push(Math.sqrt(sum / data.length));
    }
    const rms = Math.sqrt(channels.reduce((sum, value) => sum + value * value, 0) / channels.length);
    return { rms, channels, peak, clipped };
  }
  async function render(gain, threshold, guard) {
    const context = new OfflineAudioContext(track.numberOfChannels, track.length, track.sampleRate);
    const source = context.createBufferSource();
    const music = context.createGain(), master = context.createGain(), limiter = context.createDynamicsCompressor();
    source.buffer = track;
    music.gain.value = sound.musicDuck.gain.value * sound.musicBus.gain.value;
    master.gain.value = gain;
    limiter.threshold.value = threshold;
    for (const key of ['knee', 'ratio', 'attack', 'release']) limiter[key].value = sound.limiter[key].value;
    source.connect(music).connect(master).connect(limiter);
    if (guard) {
      const peakGuard = context.createWaveShaper();
      peakGuard.curve = sound.peakGuard.curve;
      limiter.connect(peakGuard).connect(context.destination);
    } else limiter.connect(context.destination);
    source.start();
    return levels(await context.startRendering());
  }
  const previous = await render(1.5, -6, false);
  const maximum = await render(sound.master.gain.value, sound.limiter.threshold.value, true);
  return { duration: track.duration, source: levels(track), previous, maximum,
    gain: sound.master.gain.value, increaseDb: 20 * Math.log10(maximum.rms / previous.rms) };
}

try {
  const { page, context } = await session();
  const menu = page.locator('#menuBtn');
  const primary = page.locator('#primaryBtn');
  const music = page.locator('#musicBtn');
  const sound = page.locator('#soundBtn');
  const musicVolume = page.locator('#musicVolumeSlider');
  const effectsVolume = page.locator('#effectsVolumeSlider');
  const dormant = () => page.evaluate(() => window.__audioCounts.contexts === 0 &&
    !document.getElementById('soundtrack').hasAttribute('src'));
  await page.goto(base + '/?dev=1');
  check(await dormant(), 'song and AudioContext stay inactive before a gesture');
  await primary.tap();
  for (const track of tracks) {
    const playing = await checkPlaying(page, track, 'Full run');
    check(playing.time < 3 && playing.counts.loads === track.level &&
      await page.evaluate(level => CR.game.level === level && CR.game.runMode === 'full', track.level),
    track.title + ' starts at the beginning on its own level, with no speculative loads');

    await page.locator('#soundtrack').evaluate(song => { song.currentTime = 30; });
    await waitPlaying(page, 30.1);
    const output = await page.evaluate(sampleOutput);
    check(output.rms > .001 && output.peak < 1, track.title + ' reaches the master with measured signal and headroom');
    const loudness = await page.evaluate(measureStereo);
    const { maximum, source } = loudness;
    check(Math.abs(loudness.duration - track.durationSeconds) < .15 &&
      source.channels.length === 2 && source.channels.every(rms => rms > .01) && !source.clipped,
    track.title + ' decodes completely with two audible channels');
    check(loudness.gain === 6 && loudness.increaseDb >= 4 && maximum.clipped === 0 && maximum.peak < .98 &&
      maximum.channels.every(rms => rms > .1), track.title + ' is louder than the former gain profile, with no clipping at 100%');
    const effectsOutput = await page.evaluate(sampleOutput, true);
    check(effectsOutput.voicesScheduled > 0 && effectsOutput.peak > .01 && effectsOutput.peak < 1,
      'simultaneous control, hit and completion effects stay below clipping with ' + track.title);

    const beforeRetry = await songState(page);
    await page.evaluate(() => CR.game.failCurrentCan('RETRY'));
    await waitPlaying(page, beforeRetry.time);
    const retry = await songState(page);
    check(retry.time < beforeRetry.time + 3 && retry.counts.loads === playing.counts.loads,
      'current-can retry keeps ' + track.title + ' in place');

    if (track.level === 1) {
      await menu.tap();
      const paused = await songState(page);
      const frozenTime = await page.evaluate(() => CR.game.elapsed);
      await waitPlaying(page, paused.time + .2);
      check(!paused.paused && await page.evaluate(t => CR.game.state === 'paused' && CR.game.elapsed === t, frozenTime),
        'pause menu leaves the song running and freezes the stopwatch');
      const fullMix = await page.evaluate(measurePausedMusic);
      await musicVolume.fill('40');
      const quietMix = await page.evaluate(measurePausedMusic);
      check(fullMix.signal > 0 && quietMix.signal > 0 && Math.abs(fullMix.ratio-1)<.03 && Math.abs(quietMix.ratio-.4)<.03 &&
        quietMix.time === frozenTime && quietMix.state === 'paused', 'the audible track follows the slider from full to 40% without resuming play');
      proof.pauseMix = { fullMix, quietMix };
      check(await page.evaluate(() => {
        const s=CR.game.sound;
        return Math.abs(s.musicBus.gain.value-.4)<.001 && s.sfxBus.gain.value===1 && s.master.gain.value===6;
      }), 'music slider changes only the soundtrack path');
      const oldCues = await page.evaluate(() => CR.game.sound.diagnostics.controlCues);
      await effectsVolume.fill('67');
      await page.waitForFunction(cues => CR.game.sound.diagnostics.controlCues > cues, oldCues);
      check(await page.evaluate(() => {
        const s=CR.game.sound;
        return Math.abs(s.musicBus.gain.value-.4)<.001 && Math.abs(s.sfxBus.gain.value-.67)<.001 && !s.soundtrack.paused;
      }), 'effects slider previews a click without interrupting the music');
      const adjusted = await songState(page);
      await primary.tap();
      await waitPlaying(page, adjusted.time);
      const continued = await songState(page);
      check(continued.time < adjusted.time + 3 && continued.counts.loads === retry.counts.loads &&
        continued.counts.pauses === retry.counts.pauses, 'opening, mixing and resuming never stop or reload the track');
      await page.evaluate(() => CR.game.sound.hit());
      await page.waitForTimeout(330);
      check(await page.evaluate(() => {
        const s=CR.game.sound;
        return Math.abs(s.musicDuck.gain.value-.72)<.001 && Math.abs(s.musicBus.gain.value-.4)<.001;
      }), 'the end of a hit restores the selected music level');

      await menu.tap();
      await effectsVolume.fill('0');
      await primary.tap();
      await waitPlaying(page);
      const musicOnly = await page.evaluate(sampleOutput, true);
      check(musicOnly.rms > .001 && !musicOnly.voicesScheduled &&
        await page.evaluate(() => CR.game.sound.sfxBus.gain.value === 0 && Math.abs(CR.game.sound.musicDuck.gain.value-.72)<.001),
        'zero effects keeps music audible without clicks, impacts or ducking');
      await menu.tap();
      await musicVolume.fill('0');
      check((await songState(page)).paused, 'dragging to zero silences the track before leaving Pause');
      await primary.tap();
      await page.waitForTimeout(180);
      const silent = await page.evaluate(sampleOutput, true);
      check((await songState(page)).paused && silent.peak < .00001 && !silent.voicesScheduled,
        'zero on both sliders silences the post-limiter output');
      await menu.tap();
      await effectsVolume.fill('67');
      await primary.tap();
      const zeroMusic = await page.evaluate(sampleOutput, true);
      const heldTime = (await songState(page)).time;
      check((await songState(page)).paused && zeroMusic.peak > .01 && zeroMusic.voicesScheduled > 0 &&
        await page.evaluate(() => CR.game.sound.musicBus.gain.value===0), 'zero music allows effects with no song leakage');
      await menu.tap();
      await musicVolume.fill('40');
      await waitPlaying(page, heldTime);
      check(await page.evaluate(() => CR.game.state==='paused'), 'raising volume from zero restores playback inside Pause');
      await primary.tap();
      await waitPlaying(page, heldTime);
      check((await songState(page)).time < heldTime + 3 && (await songState(page)).counts.loads === 1,
        'raising music from zero resumes in place without a reload');
      proof.mix = { musicOnly, silent, zeroMusic };

      await menu.tap();
      await music.tap();
      check(await music.getAttribute('aria-pressed') === 'false' && await sound.getAttribute('aria-pressed') === 'true',
        'music switches off independently of effects');
      await primary.tap();
      const effectsOnly = await songState(page);
      const cues = await page.evaluate(sampleOutput, true);
      check(effectsOnly.paused && (await songState(page)).time === effectsOnly.time &&
        cues.voicesScheduled > 0 && cues.peak > .01 && cues.peak < 1, 'music off keeps audible effects and holds the song position');
      await menu.tap();
      await music.tap();
      await waitPlaying(page, effectsOnly.time);
      check(await page.evaluate(() => CR.game.state==='paused'), 'the Music switch restores the song in Pause');
      await primary.tap();
      await waitPlaying(page, effectsOnly.time);
      check((await songState(page)).time < effectsOnly.time + 3, 'music switch resumes the existing route position');

      await menu.tap();
      await sound.tap();
      await primary.tap();
      const muted = await songState(page);
      await page.waitForTimeout(200);
      check(muted.paused && (await songState(page)).time === muted.time &&
        await page.evaluate(() => CR.game.sound.master.gain.value === 0 && CR.game.sound.voices.size === 0),
      'SOUND OFF pauses music and silences all effects');
      await menu.tap();
      await sound.tap();
      await waitPlaying(page, muted.time);
      check(await page.evaluate(() => CR.game.state==='paused'), 'master unmute restores the song in Pause');
      await musicVolume.fill('100');
      await effectsVolume.fill('100');
      await primary.tap();
      await waitPlaying(page, muted.time);
      check((await songState(page)).time < muted.time + 3, 'unmute resumes the existing position');
      proof.settings = { paused, effectsOnly, cues, muted };
    }
    const wrap = await checkWrap(page, track);
    await page.evaluate(() => CR.game.completeLevel());
    await page.waitForFunction(state => CR.game.state === state, track.level === 3 ? 'over' : 'between');
    const between = await songState(page);
    check(between.paused && (await page.locator('#musicTitle').textContent()).includes(track.title),
      track.title + ' pauses at completion and is correctly identified in the menu');
    proof.routes.push({ title: track.title, playing, output, loudness, effectsOutput, retry, wrap, between });
    await primary.tap();
  }
  const restart = await checkPlaying(page, tracks[0], 'Restart');
  check(restart.time < 3 && await page.evaluate(() => CR.game.level === 1), 'restart full run rewinds the first cue');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  check((await songState(page)).paused && await page.evaluate(() => CR.game.state === 'paused'), 'pagehide immediately pauses song and gameplay');

  // A late play() resolution must never restart the wrong source or leave
  // the game silent after a fast sequence of pause, restart and level changes.
  await primary.tap();
  await page.evaluate(() => {
    const game = CR.game;
    game.pause(); game.resume(); game.startLevel(2); game.startLevel(1); game.startLevel(3);
    game.pause(); game.resume();
  });
  const rapid = await checkPlaying(page, tracks[2], 'Rapid switches');
  check(await page.evaluate(() => CR.game.sound.diagnostics.soundtrackError === '' &&
    CR.game.sound.loadedLevel === 3 && CR.game.state === 'playing' && window.__audioCounts.vibrations === 0),
  'rapid pause/resume and level switches recover without stale media errors or vibration');
  await menu.tap();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const interrupted = await songState(page);
  await page.setViewportSize({width:360,height:740});
  await page.waitForTimeout(250);
  check(interrupted.paused && (await songState(page)).paused && await page.evaluate(() => CR.game.state === 'paused'),
    'blur interrupts even an already paused session and resize cannot restart it');
  await musicVolume.fill('40');
  await waitPlaying(page, interrupted.time);
  check(await page.evaluate(() => CR.game.state === 'paused'), 'a deliberate slider adjustment after returning restores the song');
  await effectsVolume.fill('75');
  await music.tap();
  await page.reload();
  check(await dormant() && await music.getAttribute('aria-pressed') === 'false' &&
    await sound.getAttribute('aria-pressed') === 'true', 'music-only mute persists without opening an audio graph');
  await page.locator('.level-pick').nth(1).tap();
  await page.waitForFunction(() => CR.game.sound.ctx?.state === 'running');
  check(await page.evaluate(() => !document.getElementById('soundtrack').hasAttribute('src') &&
    window.__audioCounts.loads === 0 && CR.game.level === 2), 'effects-only start never loads a song');
  await menu.tap();
  await music.tap();
  await waitPlaying(page);
  check(await page.evaluate(() => CR.game.state==='paused' && CR.game.sound.loadedLevel===2),
    'an effects-only start can enable its own song in the paused menu');
  await primary.tap();
  const lateEnable = await checkPlaying(page, tracks[1], 'Late music enable');
  check(lateEnable.counts.loads === 1, 'enabling music loads only the selected route');
  await menu.tap();
  await sound.tap();
  await page.reload();
  check(await dormant() && await musicVolume.inputValue() === '40' && await effectsVolume.inputValue() === '75' &&
    await sound.getAttribute('aria-pressed') === 'false', 'muted reload preserves the mix and initializes no audio');
  await primary.tap();
  check(await dormant(), 'master mute starts gameplay without an audio graph');
  proof.lifecycle = { restart, rapid, lateEnable };
  await context.close();

  // Save the unmodified release, turn networking off, then verify direct file
  // play and each route through the file's isolated development menu.
  const { page: file, context: downloadContext } = await session();
  await file.goto(base);
  const [download] = await Promise.all([file.waitForEvent('download'), file.locator('#downloadBtn').tap()]);
  const downloaded = path.join(root, 'Karambe-Village-Water-Run.html');
  await download.saveAs(downloaded);
  check(fs.readFileSync(downloaded).equals(html), 'download is byte-identical to the built artifact');
  await downloadContext.setOffline(true);
  const fileUrl = pathToFileURL(downloaded).href;
  await file.goto(fileUrl);
  await file.locator('#primaryBtn').tap();
  proof.offline.push(await checkPlaying(file, tracks[0], 'Unmodified offline release'));
  check(await file.evaluate(() => !CR.dev && !CR.game && CR.runFullSelfCheck().pass), 'downloaded release passes its runtime self-check without debug access');
  await file.goto(fileUrl + '?dev=1');
  for (const track of tracks) {
    await file.locator('.level-pick').nth(track.level - 1).tap();
    proof.offline.push(await checkPlaying(file, track, 'Offline level choice'));
    await file.locator('#menuBtn').tap();
    const position = (await songState(file)).time;
    await waitPlaying(file, position + .2);
    check(await file.evaluate(() => CR.game.state === 'paused'), track.title + ' plays inside the offline pause menu');
  }
  await file.locator('#homeBtn').tap();
  await file.locator('#musicVolumeSlider').fill('63');
  check((await songState(file)).paused && await file.evaluate(() => CR.game.state === 'ready'),
    'Main Menu stops the track and title adjustments cannot restart it');
  check(await file.evaluate(() => CR.runFullSelfCheck().pass), 'offline soundtrack game passes its runtime self-check');
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  proof.pass = true;
  console.log('PASS soundtrack: ' + checks.length + ' checks, three exact cues, stereo mix, loops, lifecycle, effects-only and offline playback');
} finally {
  fs.writeFileSync(path.join(root, 'proof.json'), JSON.stringify(proof, null, 2));
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
