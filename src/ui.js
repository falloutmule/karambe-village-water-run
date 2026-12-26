import { DEV_MENU, LEVELS, formatTime } from './game.js';

const $ = (id) => document.getElementById(id);

export function createGameUI(game) {
  const overlay = $('overlay');
  const title = $('overlayTitle');
  const subtitle = $('overlaySubtitle');
  const body = $('overlayBody');
  const statsBox = $('statsBox');
  const levelSelectBox = $('levelSelectBox');
  const primary = $('primaryBtn');
  const secondary = $('secondaryBtn');
  const soundBtn = $('soundBtn');
  const musicBtn = $('musicBtn');
  const homeBtn = $('homeBtn');
  const panel = overlay.querySelector('.panel');
  const installHelp = $('installHelp');
  const musicTitle = $('musicTitle');
  const musicVolume = $('musicVolumeSlider');
  const effectsVolume = $('effectsVolumeSlider');
  const downloadBtn = $('downloadBtn');
  const installBtn = $('installBtn');
  const offlineStatus = $('offlineStatus');
  const app = $('app');
  const menuBtn = $('menuBtn');
  const gameStatus = $('gameStatus');
  let primaryAction = () => {}, secondaryAction = () => {};
  let restoreFocus = null;
  function describe(heading, detail = '') {
    const main = document.createElement('strong');
    main.textContent = heading;
    subtitle.replaceChildren(main);
    if (detail) {
      const hint = document.createElement('span');
      hint.textContent = detail;
      subtitle.append(hint);
    }
  }
  function renderVolume(slider, output, level) {
    const percent = Math.round(level * 100);
    slider.value = String(percent);
    slider.setAttribute('aria-valuetext', `${percent} percent`);
    output.value = `${percent}%`;
  }
  function renderTrackTitle() {
    musicTitle.classList.toggle('hidden', !game.sound.enabled || !game.sound.musicEnabled ||
      !game.sound.musicVolume || overlay.dataset.mode === 'start');
  }
  function renderSoundSettings() {
    soundBtn.textContent = `SOUND: ${game.sound.enabled ? 'ON' : 'OFF'}`;
    soundBtn.setAttribute('aria-pressed', String(game.sound.enabled));
    musicBtn.textContent = `MUSIC: ${game.sound.musicEnabled ? 'ON' : 'OFF'}`;
    musicBtn.setAttribute('aria-pressed', String(game.sound.musicEnabled));
    musicTitle.textContent = `♫   ${game.sound.trackTitle(game.level)}`;
    renderTrackTitle();
    renderVolume(musicVolume, $('musicVolumeValue'), game.sound.musicVolume);
    renderVolume(effectsVolume, $('effectsVolumeValue'), game.sound.effectsVolume);
  }
  primary.addEventListener('click', () => { game.sound.unlock(); game.sound.menu(); primaryAction(); });
  secondary.addEventListener('click', () => { game.sound.unlock(); game.sound.menu(); secondaryAction(); });
  homeBtn.addEventListener('click', () => {
    confirmExit('MAIN MENU', () => game.returnToTitle());
  });

  function confirmExit(label, action) {
    // A single stray tap should never cost an earned delivery or a long attempt.
    const mode = overlay.dataset.mode;
    if (DEV_MENU || !['pause', 'levelComplete'].includes(mode) || (!game.score && game.elapsed < 15)) {
      action();
      return;
    }
    showOverlay('confirm');
    title.textContent = 'Leave this run?';
    describe('Your current run will end.', 'Saved best times and unlocked levels will stay.');
    primary.textContent = 'GO BACK';
    primaryAction = () => showOverlay(mode);
    secondary.classList.remove('hidden');
    secondary.textContent = label;
    secondaryAction = action;
  }

  function renderLevelSelect() {
    if (!game.canSelectLevels()) {
      levelSelectBox.replaceChildren();
      levelSelectBox.classList.add('hidden');
      return false;
    }
    levelSelectBox.classList.remove('hidden');
    levelSelectBox.setAttribute('aria-label', DEV_MENU ? 'Development level menu' : 'Level select');
    const heading = document.createElement('div');
    heading.className = 'level-select-title';
    heading.textContent = DEV_MENU ? 'DEV MENU — LEVEL ACCESS' : 'CHOOSE A LEVEL';
    const grid = document.createElement('div');
    grid.className = 'level-select-grid';
    levelSelectBox.replaceChildren(heading, grid);
    for (const level of LEVELS) {
      const button = document.createElement('button');
      button.className = 'level-pick';
      const best = game.bestTimes[level.number - 1];
      const strong = document.createElement('strong');
      strong.append(`L${level.number}`, document.createElement('br'), level.name);
      const record = document.createElement('span');
      record.textContent = best ? formatTime(best) : 'NO BEST';
      button.replaceChildren(strong, record);
      button.addEventListener('click', () => {
        game.sound.unlock();
        game.sound.menu();
        confirmExit(`START LEVEL ${level.number}`, () => { closeOverlay(); game.startLevel(level.number); });
      });
      grid.append(button);
    }
    return true;
  }

  function renderStats(rows) {
    const nodes = [];
    for (const [label, value] of rows) {
      const name = document.createElement('span');
      const result = document.createElement('strong');
      name.textContent = label;
      result.textContent = value;
      nodes.push(name, result);
    }
    statsBox.replaceChildren(...nodes);
  }

  function showOverlay(mode) {
    overlay.dataset.mode = mode;
    overlay.dataset.dev = String(DEV_MENU);
    overlay.dataset.help = 'false';
    panel.scrollTop = 0;
    homeBtn.classList.add('hidden');
    installHelp.classList.add('hidden');
    installBtn.setAttribute('aria-expanded', 'false');
    title.removeAttribute('aria-label');
    if (!overlay.classList.contains('open')) restoreFocus = document.activeElement;
    overlay.classList.add('open');
    app.inert = true;
    overlay.setAttribute('aria-hidden', 'false');
    statsBox.classList.add('hidden');
    secondary.classList.add('hidden');
    body.classList.add('hidden');
    secondary.removeAttribute('aria-controls');
    secondary.removeAttribute('aria-expanded');
    levelSelectBox.classList.add('hidden');
    downloadBtn.classList.add('hidden');
    installBtn.classList.add('hidden');
    if (mode === 'start') {
      title.textContent = DEV_MENU ? 'DEV MENU — Level access' : 'Village Water Run';
      title.setAttribute('aria-label', DEV_MENU ? 'Dev Menu — Karambe Village Water Run' : 'Karambe Village Water Run');
      const canSelect = renderLevelSelect();
      if (DEV_MENU) describe('Choose any level.', 'Progress and best times are not saved.');
      else if (canSelect) describe('Run all three levels or pick one below.', game.bestTotal ? `Best full run  ·  ${formatTime(game.bestTotal)}` : '');
      else describe('Carry three cans home per level.', 'Finish all three levels to unlock Level Select.');
      primary.textContent = 'START FULL RUN';
      primaryAction = () => { closeOverlay(); game.start(); };
      secondary.classList.remove('hidden');
      secondary.textContent = 'HOW TO PLAY';
      secondary.setAttribute('aria-controls', 'overlayBody');
      secondary.setAttribute('aria-expanded', 'false');
      secondaryAction = () => {
        body.classList.toggle('hidden');
        const expanded = !body.classList.contains('hidden');
        secondary.textContent = expanded ? 'HIDE HELP' : 'HOW TO PLAY';
        secondary.setAttribute('aria-expanded', String(expanded));
        overlay.dataset.help = String(expanded);
        panel.scrollTop = 0;
      };
      if (location.protocol !== 'file:') {
        downloadBtn.classList.remove('hidden');
        installBtn.classList.remove('hidden');
      }
    } else if (mode === 'pause') {
      title.textContent = `Paused — Level ${game.level}`;
      describe(`${formatTime(game.elapsed)}   ·   ${game.levelCans} of 3 delivered`, game.can.held
        ? (game.can.full ? 'Bring the water back to the village tank.' : 'Take the empty can down to the spring.')
        : 'Stand by your can and tap CAN to pick it up.');
      renderLevelSelect();
      primary.textContent = 'RESUME';
      primaryAction = () => { closeOverlay(); game.resume(); };
      secondary.classList.remove('hidden');
      secondary.textContent = game.runMode === 'single' ? `RESTART LEVEL ${game.level}` : 'RESTART FULL RUN';
      homeBtn.classList.remove('hidden');
      secondaryAction = () => confirmExit(secondary.textContent, () => {
        closeOverlay();
        if (game.runMode === 'single') game.startLevel(game.level); else game.start();
      });
    } else if (mode === 'singleComplete') {
      const result = game.levelResults[game.level - 1];
      title.textContent = `Level ${game.level} Clear`;
      describe(`Three cans delivered in ${formatTime(result.time)}`, recordNote(result));
      renderStats([['Level time', formatTime(result.time)], ['Can 1', formatTime(result.splits[0])], ['Can 2', formatTime(result.splits[1])], ['Can 3', formatTime(result.splits[2])], ['Retries', String(result.retries)], ['Best', formatTime(game.bestTimes[game.level - 1])]]);
      statsBox.classList.remove('hidden');
      renderLevelSelect();
      primary.textContent = `RUN LEVEL ${game.level} AGAIN`;
      primaryAction = () => { closeOverlay(); game.startLevel(game.level); };
      secondary.classList.remove('hidden');
      secondary.textContent = 'START FULL RUN';
      secondaryAction = () => { closeOverlay(); game.start(); };
    } else if (mode === 'levelComplete') {
      const next = LEVELS[game.level];
      const result = game.levelResults[game.level - 1];
      title.textContent = `Level ${game.level} Clear`;
      describe(`Three cans delivered in ${formatTime(result.time)}`, recordNote(result) ||
        (next.snakes ? 'Jump onto snakes or crush them with a full can.' : 'Face the rocks and hold CAN to block them.'));
      renderStats([['Level time', formatTime(result.time)], ['Can 1', formatTime(result.splits[0])], ['Can 2', formatTime(result.splits[1])], ['Can 3', formatTime(result.splits[2])], ['Retries', String(result.retries)], ['Best', formatTime(game.bestTimes[game.level - 1])], ['Next', `${game.level + 1}: ${next.name}`]]);
      statsBox.classList.remove('hidden');
      primary.textContent = `START LEVEL ${game.level + 1}`;
      primaryAction = () => { closeOverlay(); game.advanceLevel(); };
      secondary.classList.remove('hidden');
      secondary.textContent = 'RESTART FULL RUN';
      secondaryAction = () => confirmExit('RESTART FULL RUN', () => { closeOverlay(); game.start(); });
    } else if (mode === 'over') {
      const l1 = game.levelResults[0];
      const l2 = game.levelResults[1];
      const l3 = game.levelResults[2];
      title.textContent = 'Water Run Complete';
      describe(`Nine cans delivered in ${formatTime(game.totalTime)}`,
        game.unlockedThisRun && !DEV_MENU ? game.unlockSaved
          ? 'Level Select unlocked! Play any level from the main menu.'
          : 'Level Select unlocked for this session. Your browser blocked saving.' :
        game.newBestTotal && !DEV_MENU ? 'New best full run!' : '');
      renderStats([
        ['Best full run', formatTime(game.bestTotal)],
        ['Water Run', formatTime(l1?.time)],
        ['Rocks', formatTime(l2?.time)],
        ['Rocks + Snakes', formatTime(l3?.time)],
        ['Retries', String(game.stats.retries)],
        ['Rocks blocked', String(game.stats.rocks)],
        ['Snakes squashed', String(game.stats.snakes)]
      ]);
      statsBox.classList.remove('hidden');
      renderLevelSelect();
      primary.textContent = 'RUN ALL LEVELS AGAIN';
      primaryAction = () => { closeOverlay(); game.start(); };
      secondary.classList.remove('hidden');
      secondary.textContent = 'MAIN MENU';
      secondaryAction = () => game.returnToTitle();
    }
    renderSoundSettings();
    primary.focus({ preventScroll: true });
  }

  function recordNote(result) {
    if (!result.previous || result.previous <= result.time || DEV_MENU) return '';
    return `New best! You saved ${formatTime(result.previous - result.time)}.`;
  }

  function closeOverlay() {
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    app.inert = false;
    const target = restoreFocus && app.contains(restoreFocus) ? restoreFocus : menuBtn;
    restoreFocus = null;
    target.focus({ preventScroll: true });
  }

  overlay.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.repeat) {
      event.preventDefault();
      if (overlay.dataset.help === 'true') secondary.click();
      else if (!installHelp.classList.contains('hidden')) installBtn.click();
      else if (['pause', 'confirm'].includes(overlay.dataset.mode)) primary.click();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...overlay.querySelectorAll('button, input, a[href]')].filter(element => !element.disabled && !element.closest('.hidden') && element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  soundBtn.addEventListener('click', () => {
    game.sound.setEnabled(!game.sound.enabled);
    if (game.sound.enabled) game.sound.unlock();
    renderSoundSettings();
  });
  musicBtn.addEventListener('click', () => {
    game.sound.setMusicEnabled(!game.sound.musicEnabled);
    renderSoundSettings();
  });
  musicVolume.addEventListener('input', () => {
    game.sound.setMusicVolume(musicVolume.valueAsNumber / 100);
    renderVolume(musicVolume, $('musicVolumeValue'), game.sound.musicVolume);
    renderTrackTitle();
  });
  // Touch release can supply the first usable audio gesture after a silent start.
  musicVolume.addEventListener('change', () => {
    if (game.state === 'paused' && game.sound.musicEnabled && game.sound.musicVolume) game.sound.unlock();
  });
  effectsVolume.addEventListener('input', () => {
    game.sound.setEffectsVolume(effectsVolume.valueAsNumber / 100);
    renderVolume(effectsVolume, $('effectsVolumeValue'), game.sound.effectsVolume);
  });
  effectsVolume.addEventListener('change', () => {
    if (!game.sound.enabled || !game.sound.effectsVolume) return;
    game.sound.unlock();
    game.sound.controlPress();
  });

  installBtn.addEventListener('click', () => {
    const expanded = !installHelp.classList.toggle('hidden');
    installBtn.setAttribute('aria-expanded', String(expanded));
    if (expanded) installHelp.scrollIntoView({ block: 'nearest' });
  });
  if (location.protocol === 'file:') offlineStatus.classList.remove('hidden');

  menuBtn.addEventListener('click', () => {
    game.sound.unlock();
    if (game.state === 'playing') { game.pause(); showOverlay('pause'); }
    else if (game.state === 'paused') showOverlay('pause');
    else if (game.state === 'between') showOverlay('levelComplete');
    else if (game.state === 'singleComplete') showOverlay('singleComplete');
    else if (game.state === 'over') showOverlay('over');
    else if (game.state === 'clearing') return;
    else showOverlay('start');
    game.sound.menu();
  });

  return {
    showOverlay,
    closeOverlay,
    announce(text) { gameStatus.textContent = ''; requestAnimationFrame(() => { gameStatus.textContent = text; }); }
  };
}
