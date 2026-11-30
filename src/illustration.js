// Editable, ink-drawn actor parts. Rasterized once; animation remains render-only.
export const INK = '#30271f', PAPER = '#f2e5c5', INDIGO = '#253e53';
function stamp(width, height, originX, originY, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width * 3; canvas.height = height * 3;
  const ctx = canvas.getContext('2d');
  ctx.scale(3, 3); ctx.translate(originX, originY);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  paint(ctx);
  return canvas;
}
function shape(ctx, path, fill, stroke = true) {
  const p = new Path2D(path);
  ctx.fillStyle = fill; ctx.fill(p); if (stroke) ctx.stroke(p);
}

// Geometry is packed with the sheets at authoring time. All poses for an
// actor share one decoded image and draw directly from their padded rectangles.
export function createActorFrames(image, layout) {
  if (image.naturalWidth !== layout.width || image.naturalHeight !== layout.height) {
    throw new Error('Actor atlas dimensions differ from its frame layout');
  }
  return Object.fromEntries(Object.entries(layout.frames).map(([name, frame]) => [
    name, { ...frame, image }
  ]));
}

export function drawActorFrame(ctx, frame) {
  ctx.drawImage(frame.image, frame.sx, frame.sy, frame.sw, frame.sh,
    frame.x, frame.y, frame.width, frame.height);
}
export function createIllustrations() {
  const player = stamp(34, 64, 17, 64, ctx => {
    shape(ctx, 'M-8-38L-3-41 4-40 10-35 9-15-10-15-11-32Z', '#e6a13f');
    shape(ctx, 'M-10-20L9-20 10-11 1-11 0-16-2-11-11-11Z', INDIGO);
    ctx.strokeStyle = '#9e5a30'; ctx.lineWidth = 1;
    ctx.stroke(new Path2D('M-6-35L-4-25M3-31L7-29M-4-22L5-24'));
    ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
    shape(ctx, 'M-4-43L-5-37Q0-33 4-39L4-45Z', '#79472d');
    shape(ctx, 'M-8-52Q-8-61 1-60Q9-59 9-52L12-48 9-46Q8-39 0-40L-6-44Z', '#8e5332');
    shape(ctx, 'M-8-47Q-12-46-12-51Q-12-56-8-54M-8-51Q-13-58-8-60Q-6-64-2-61Q3-65 6-60Q11-61 10-55L5-53 4-57-1-54-5-55-6-48Z', INK);
    ctx.fillStyle = PAPER; ctx.fillRect(4,-52,3,2);
    ctx.fillStyle = INK; ctx.fillRect(6,-52,1.5,2);
    ctx.stroke(new Path2D('M5-44L9-45M-8-51L-6-49'));
  });
  const can = full => stamp(32, 34, 16, 17, ctx => {
    // Low shoulders, an open handle and pressed metal ribs follow the menu poster.
    shape(ctx, 'M-7-8L-5-14Q-4-15-2-15L3-15Q5-15 6-12L7-8H4L2-12H-2L-4-8Z', '#d99829');
    shape(ctx, 'M7-9L8-13 12-12 11-8Z', '#795035');
    shape(ctx, 'M-13-6Q-12-9-9-9L8-9 13-6 13 9 10 12-10 12Q-13 11-13 9Z', '#eba82c');
    shape(ctx, 'M8-8L13-6 13 9 10 12 8 11Z', '#b67825', false);
    ctx.strokeStyle='#845028'; ctx.lineWidth=1.1;
    ctx.stroke(new Path2D('M-9-5L-5-1 1-1 5-5M-9 8L-5 3 1 3 5 7M9-5L10-3 10 6'));
    ctx.strokeStyle='#f9d673'; ctx.lineWidth=1;
    ctx.stroke(new Path2D('M-10-5L-10 2M-8-7L2-7M-6 9L2 9M-3 2H1'));
    if (full) {
      shape(ctx, 'M-12 5Q-8 3-4 5T4 5L8 4 8 11-10 11-12 10Z', '#36677b', false);
      shape(ctx, 'M-2-5Q-3-2-5 0Q-8 5-3 6Q2 6 1 2Z', PAPER);
      ctx.strokeStyle='#a3ccd1'; ctx.stroke(new Path2D('M-10 8L-7 8M1 8L4 7'));
    }
  });
  const rock = stamp(32,32,16,16,ctx => {
    shape(ctx,'M-13-5Q-12-9-7-12L-2-14 6-12Q10-11 12-6L14-2 12 5 8 11 2 13-5 13-12 7-14 2Z','#7c8175');
    shape(ctx,'M-12-5L-6-11-1-12 5-10 2-7-3-7-8-2-12 0Z','#c1b693',false);
    shape(ctx,'M-12 4L-6 6-3 9 3 8 8 1 12-3 11 5 7 10 1 12-5 11-10 8Z','#465760',false);
    ctx.strokeStyle='#554d43'; ctx.lineWidth=1.1;
    ctx.stroke(new Path2D('M-9 1L-4-4 0-4M-5 4L-2 1 2 0 5-5M4 5L7 1M7 6L10 2'));
    ctx.strokeStyle='#e1d3ac'; ctx.lineWidth=1.1;
    ctx.stroke(new Path2D('M-10-5L-7-8-4-9M-7 0L-4-2M-1 4L2 2'));
  });
  const chimp = stamp(50,64,25,32,ctx => {
    shape(ctx,'M-12-3Q-23 5-15 24L-5 30 8 29 17 20Q23 3 12-5Z','#554035');
    shape(ctx,'M-11 8Q0 2 11 8L9 23Q-1 29-10 20Z','#806148',false);
    shape(ctx,'M-13-20Q-23-24-21-14L-15-10M13-20Q23-24 21-14L15-10','#98714e');
    shape(ctx,'M-15-15Q-17-31 0-30Q17-30 15-13L11-4-11-4Z','#47362e');
    shape(ctx,'M-10-21Q-4-26 0-20Q6-26 11-20L10-8Q0-1-10-8Z','#bc9466');
    ctx.fillStyle=INK; ctx.fillRect(-7,-20,3,3); ctx.fillRect(4,-20,3,3);
    ctx.stroke(new Path2D('M-8-23L-3-22M3-22L8-23M-2-13H2M-5-8Q0-6 5-9'));
    ctx.strokeStyle='#a17c54'; ctx.lineWidth=1; ctx.stroke(new Path2D('M-8 9L-5 16M4 10L7 20'));
  });
  return { player, canEmpty:can(false), canFull:can(true), rock, chimp };
}
