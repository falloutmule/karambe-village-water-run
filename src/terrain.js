// Draw the printed art to one cached layer. Local y=0 is the exact collision
// surface, including the incline. Both banks use the same clipped piece of art.
const strips = [[11, 117, 55], [133, 112, 52], [250, 105, 54]];

export function pathArtwork(ctx, image, game, index, x1, x2) {
  const platform = game.platforms[index];
  const [top, height, baseline] = strips[index % strips.length];
  const width = platform.x2 - platform.x1;
  const slope = (platform.y2 - platform.y1) / width;
  const yScale = (width + 52) / image.naturalWidth;
  ctx.save();
  ctx.transform(1, slope, 0, 1, platform.x1, platform.y1);
  if (index === 2) {
    const left = x1 === platform.x1 ? -26 : x1 - platform.x1;
    const end = x2 === platform.x2 ? width + 26 : x2 - platform.x1;
    ctx.beginPath();
    ctx.rect(left, -35, end - left, 78);
    ctx.clip();
  }
  if (index >= 3) { ctx.translate(width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(image, 0, top, image.naturalWidth, height, -26, -baseline * yScale, width + 52, height * yScale);
  ctx.restore();
}

export function ladder(ctx, x, y1, y2) {
  const top = Math.min(y1, y2), bottom = Math.max(y1, y2);
  const height = bottom - top;
  const count = Math.max(3, Math.round(height / 17));
  ctx.save();
  ctx.translate(x, top);
  // Smoked wood rails, exposed sapwood and a turn of yellow rope at each end.
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    const rail = side * 11;
    ctx.strokeStyle = '#38251c'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(rail, -3); ctx.lineTo(rail + side, height); ctx.stroke();
    ctx.strokeStyle = '#925031'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(rail, -3); ctx.lineTo(rail + side, height); ctx.stroke();
    ctx.strokeStyle = '#dfa460'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(rail-1, -2); ctx.lineTo(rail+side-1, height-2); ctx.stroke();
  }
  for (let i=0; i<count; i++) {
    const y = (i+.52) * height / count;
    const rise = i % 2 ? .8 : -.8;
    ctx.fillStyle = '#cd8a43'; ctx.strokeStyle = '#422617'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-15,y-3); ctx.lineTo(15,y-3+rise);
    ctx.lineTo(14,y+3+rise); ctx.lineTo(-14,y+3); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffe1a0'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-13,y-1.6); ctx.lineTo(12,y-1.6+rise); ctx.stroke();
    ctx.fillStyle = '#54321e'; ctx.fillRect(-12,y-.8,2,2); ctx.fillRect(10,y-.8+rise,2,2);
    if (!i || i === count-1) {
      ctx.strokeStyle='#ffca55'; ctx.lineWidth=1.8;
      for(const offset of [-12,10]) {
        ctx.beginPath(); ctx.moveTo(offset-1,y-4); ctx.lineTo(offset+2,y+4);
        ctx.moveTo(offset+2,y-4); ctx.lineTo(offset+5,y+4); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

export function bridgeArtwork(ctx, game, x1, x2) {
  const { state, timer, shake } = game.bridge;
  const y1 = game.surfaceY(2, x1);
  const w = x2 - x1;
  const incline = (game.surfaceY(2, x2) - y1) / w;
  const warning = state === 'warning';
  const open = state === 'collapsed' || state === 'rebuilding';
  const jitter = warning && !game.reducedMotion ? Math.sin(44 * shake) * 2 : 0;
  ctx.save();
  ctx.transform(1, incline, 0, 1, x1, y1 + jitter);
  for (const x of [0, w]) {
    ctx.fillStyle = '#89512c'; ctx.strokeStyle = '#42291d'; ctx.lineWidth = 2;
    ctx.fillRect(x-3,-25,6,36); ctx.strokeRect(x-3,-25,6,36);
    ctx.fillStyle = '#efc276'; ctx.fillRect(x-4,-22,8,2); ctx.fillRect(x-4,-18,8,2);
  }
  // No intact rope or board spans a gap. During repair the boards rise
  // together from below and become opaque only when support is restored.
  ctx.strokeStyle = '#482e1a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0,-20);
  if (open) {
    ctx.quadraticCurveTo(14,-19,11,16); ctx.moveTo(w,-20); ctx.quadraticCurveTo(w-14,-19,w-11,16);
  } else {
    ctx.quadraticCurveTo(w/2,-4,w,-20); ctx.moveTo(0,8); ctx.quadraticCurveTo(w/2,18,w,8);
  }
  ctx.stroke();
  if (state === 'rebuilding') {
    ctx.globalAlpha = .24 + .42 * (1 - timer / .65);
    if (!game.reducedMotion) ctx.translate(0, timer * 25);
  }
  if (state !== 'collapsed') {
    const unit = w / 9;
    for (let i=0; i<9; i++) {
      ctx.save(); ctx.translate(unit*(i+.5), 2*Math.sin(Math.PI*i/8));
      ctx.rotate(.054*Math.sin(i*2.2));
      ctx.fillStyle = warning ? '#c44b22' : i%2 ? '#9d542b' : '#b06936';
      ctx.fillRect(-unit/2+.3,-5,unit-.6,17);
      ctx.fillStyle = warning ? '#ffcd42' : '#f3bd70';
      ctx.fillRect(-unit/2+.3,-5,unit-.6,4.5);
      ctx.lineWidth = 1.6; ctx.strokeStyle = '#4a2b1c'; ctx.strokeRect(-unit/2+.3,-5,unit-.6,17);
      ctx.beginPath(); ctx.moveTo(-1,2); ctx.lineTo(1,2); ctx.stroke();
      if (warning && i%3===1) {
        ctx.beginPath(); ctx.moveTo(-4,-4); ctx.lineTo(2,3); ctx.lineTo(-2,6); ctx.lineTo(1,12); ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}
