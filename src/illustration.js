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
  const can = full => stamp(28, 44, 14, 25, ctx => {
    shape(ctx, 'M-6-14V-21H5V-14H2V-18H-3V-14Z', '#b38629');
    shape(ctx, 'M-9-15L8-15 11-10 10 14-9 15-11-10Z', '#e6b93f');
    shape(ctx, 'M5-16V-20H10V-15Z', INK);
    ctx.strokeStyle = '#ad7b26'; ctx.lineWidth = 1.5;
    ctx.stroke(new Path2D('M-6-8L5 7M6-8L-5 7'));
    ctx.fillStyle = full ? '#467b8d' : '#f6dfa1'; ctx.fillRect(-7,6,14,6);
    if (full) {
      ctx.strokeStyle = PAPER; ctx.lineWidth = 1;
      ctx.stroke(new Path2D('M-6 8Q-2 6 1 8T6 8'));
      shape(ctx, 'M0-8Q-7 0 0 1Q7 0 0-8Z', PAPER, false);
    } else { ctx.strokeStyle='#ad7b26'; ctx.stroke(new Path2D('M-4 8H4')); }
    ctx.strokeStyle = '#f6dfa1'; ctx.lineWidth = .8; ctx.stroke(new Path2D('M-8-10V3M-6-13H2'));
  });
  const rock = stamp(32,32,16,16,ctx => {
    shape(ctx,'M-13-7L-5-14 7-12 14-3 11 10 1 14-11 9-14 0Z','#7a8280');
    shape(ctx,'M-13-7L-4-12 0-3-9 3Z','#a6aaa0',false);
    shape(ctx,'M0-3L7-12 14-3 11 10 2 12Z','#52636a',false);
    ctx.strokeStyle=PAPER; ctx.lineWidth=1;
    ctx.stroke(new Path2D('M-6-8L-2-4-4 1M5 4L8 1'));
    ctx.strokeStyle=INK; ctx.lineWidth=1.5; ctx.stroke(new Path2D('M-13-7L-5-14 7-12 14-3 11 10 1 14-11 9-14 0Z'));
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
