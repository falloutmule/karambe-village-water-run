import heroUrl from './assets/cover.webp';
import homecomingUrl from './assets/homecoming.webp';
import landscapeUrl from './assets/landscape.webp';
import terraceUrl from './assets/terraces.webp';
import landmarkUrl from './assets/landmarks.webp';
import titleUrl from './assets/title.svg';
import playerUrl from './assets/player-poses.webp';
import chimpUrl from './assets/chimp-poses.webp';
import actorLayout from './assets/actor-frames.json';
import { createActorFrames } from './illustration.js';

const iconPaths = {
  left: 'M26 5L7 16 26 27V21H31V11H26Z',
  right: 'M6 5L25 16 6 27V21H1V11H6Z',
  can: 'M9 8V3H21V8M7 8H25L27 29H5ZM10 13L22 25M22 13L10 25M22 8V5H26V9',
  jump: 'M7 17L16 5 25 17M16 6V26M5 29H27',
  menu: 'M4 7L29 6M4 16H27M4 25L29 24'
};

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('control-icon');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', iconPaths[name]);
  path.setAttribute('fill', name === 'left' || name === 'right' ? 'currentColor' : 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.5');
  path.setAttribute('stroke-linejoin', 'bevel');
  svg.append(path);
  return svg;
}

export function decorateControls() {
  for (const name of ['left', 'right', 'can', 'jump']) {
    const label = document.querySelector(`[data-sfhs-control-id="${name}"] .sfhs-mobile-control-label`);
    const caption = label.querySelector('.small');
    label.replaceChildren(icon(name), caption);
  }
  document.getElementById('menuBtn').replaceChildren(icon('menu'));
}

// All URLs are inlined by the build. Decode once, with a playable fallback on failure.
export function loadArtPack() {
  const pack = { landscape: null, landmarks: null, terraces: null, playerFrames: null, chimpFrames: null, failures: [], ready: null };
  document.documentElement.dataset.artState = 'loading';
  async function decode(key, url, image = new Image()) {
    image.decoding = 'async';
    image.src = url;
    try { await image.decode(); return image; }
    catch { pack.failures.push(key); image.hidden = true; return null; }
  }
  async function actors(key, url, layout) {
    const image = await decode(key, url);
    if (!image) return;
    try {
      pack[key] = createActorFrames(image, layout);
    } catch (error) {
      pack.failures.push(`${key}: ${error.message}`);
    }
  }
  pack.ready = Promise.all([
    decode('hero', heroUrl, document.getElementById('posterHero')),
    decode('homecoming', homecomingUrl, document.getElementById('homecoming')),
    decode('title', titleUrl, document.getElementById('posterLogo')),
    decode('landscape', landscapeUrl).then(image => { pack.landscape = image; }),
    decode('landmarks', landmarkUrl).then(image => { pack.landmarks = image; }),
    decode('terraces', terraceUrl).then(image => { pack.terraces = image; }),
    actors('playerFrames', playerUrl, actorLayout.player),
    actors('chimpFrames', chimpUrl, actorLayout.chimp)
  ]).then(() => {
    document.documentElement.dataset.artState = pack.failures.length ? 'degraded' : 'ready';
    return pack;
  });
  return pack;
}
