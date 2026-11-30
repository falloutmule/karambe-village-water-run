import {
  WORLD_W, WORLD_H, CANS_PER_LEVEL, LEVELS, ROCK_TOP_EXIT_X,
  BRIDGE_X1, BRIDGE_X2, BOTTOM_PLATFORM, UPPER_BYPASS, LOWER_BYPASS,
  clamp, lerp, rand, formatTime, mixColor
} from './game.js';
import { createIllustrations, drawActorFrame, INK, PAPER, INDIGO } from './illustration.js';

const CHIMP_X = 420, CHIMP_FEET_Y = 130;
const CAN_SCALE = .82;
const CAN_GRIP_TO_BASE = 25 * CAN_SCALE;

// Crown position relative to each carrying pose's waist pivot and upper bound.
// Climbing fingertips extend above the hair and should overlap the jug.
const crownSeats = {
  carry: [-4, 3], carryA: [-1, 3], carryB: [-1, 3],
  carryJump: [0, 3.5], climb: [-5, 6], climbB: [0, 1]
};

// The airborne and bent-knee frames have shorter silhouettes. Align their
// crowns with the planted poses so the feet pull up naturally.
const tuckedPoseOffsets = { jump: [0, -17], carryJump: [0, -13], climbB: [-3, -11.5] };

function playerPose(player, held, working) {
  if (player.blocking) return 'block';
  if (working) return 'work';
  const leading = Math.sin(player.step) >= 0;
  if (player.climbing) return leading ? 'climb' : 'climbB';
  if (!player.grounded) return held ? 'carryJump' : 'jump';
  if (Math.abs(player.vx) <= 8) return held ? 'carry' : 'idle';
  if (held) return leading ? 'carryA' : 'carryB';
  return leading ? 'walkA' : 'walkB';
}

export class Renderer {
  constructor(canvas, game) {
    this.game = game;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.stamps = createIllustrations();
    this.staticBackground = document.createElement('canvas');
    this.staticTerrain = document.createElement('canvas');
    for (const layer of [this.staticBackground, this.staticTerrain]) { layer.width = WORLD_W; layer.height = WORLD_H; }
    this.buildStaticLayers();
    this.resize();
  }
    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (this.canvas.width !== width) this.canvas.width = width;
      if (this.canvas.height !== height) this.canvas.height = height;
      this.scaleX = this.canvas.width / WORLD_W;
      this.scaleY = this.canvas.height / WORLD_H;
    }

    buildStaticLayers() {
      const background = this.staticBackground.getContext('2d');
      const terrain = this.staticTerrain.getContext('2d');
      background.clearRect(0, 0, WORLD_W, WORLD_H);
      terrain.clearRect(0, 0, WORLD_W, WORLD_H);
      background.lineCap = terrain.lineCap = 'round';
      background.lineJoin = terrain.lineJoin = 'round';
      this.drawBackground(background);
      this.drawChimpPerch(terrain);
      this.drawVillage(terrain);
      this.drawMountainPaths(terrain);
      this.drawPuddle(terrain);
      this.drawTank(terrain);
    }

    setArt(art) {
      this.art = art;
      if (art.landscape) {
        const background = this.staticBackground.getContext('2d');
        background.clearRect(0, 0, WORLD_W, WORLD_H);
        this.drawBackground(background);
      }
    }

    render() {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      this.drawSky(ctx);
      ctx.drawImage(this.staticBackground, 0, 0);
      const dusk = clamp((this.game.currentLevelProgress() - .55) / .45, 0, 1);
      if (dusk) { ctx.fillStyle = `rgba(37,38,57,${dusk * .42})`; ctx.fillRect(0,0,WORLD_W,WORLD_H); }
      this.drawSun(ctx);
      ctx.drawImage(this.staticTerrain, 0, 0);
      this.drawBridge(ctx);
      this.drawChimp(ctx);
      if (this.game.hasSnakes()) this.drawSnakes(ctx);
      if (this.game.hasRocks()) this.drawRocks(ctx);
      if (!this.game.respawning && !this.game.can.held) {
        const canY = this.game.surfaceY(this.game.can.platform, this.game.can.x) - CAN_GRIP_TO_BASE - this.game.can.dropLift * 34;
        ctx.save();
        ctx.translate(this.game.can.x, canY);
        if (this.game.can.hitFlash > 0) ctx.rotate(Math.sin(this.game.elapsed * 48) * .16 * (this.game.can.hitFlash / .35));
        this.drawCan(ctx, 0, 0, this.game.can.full);
        ctx.restore();
      }
      this.drawPlayer(ctx);
      this.drawParticles(ctx);
      this.drawWorldUI(ctx);
    }

    drawSky(ctx) {
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    drawBackground(ctx) {
      if (this.art?.landscape) {
        ctx.drawImage(this.art.landscape, 0, 0, WORLD_W, WORLD_H);
        return;
      }
      ctx.fillStyle = 'rgba(53,92,90,.42)';
      ctx.beginPath();
      ctx.moveTo(0, 195); ctx.lineTo(90, 80); ctx.lineTo(165, 170); ctx.lineTo(250, 60); ctx.lineTo(350, 180); ctx.lineTo(430, 90); ctx.lineTo(480, 155); ctx.lineTo(480, 390); ctx.lineTo(0, 390); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(41,105,74,.56)';
      ctx.beginPath();
      ctx.moveTo(0, 270); ctx.lineTo(75, 165); ctx.lineTo(145, 240); ctx.lineTo(235, 130); ctx.lineTo(330, 245); ctx.lineTo(405, 155); ctx.lineTo(480, 235); ctx.lineTo(480, 470); ctx.lineTo(0, 470); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#437a44';
      ctx.beginPath();
      ctx.moveTo(0, 390); ctx.quadraticCurveTo(100, 330, 205, 395); ctx.quadraticCurveTo(325, 315, 480, 390); ctx.lineTo(480, 860); ctx.lineTo(0, 860); ctx.closePath(); ctx.fill();
      // sparse trees in the world, never side borders
      for (const [x, y, s] of [[32,300,.8],[451,270,.72],[27,535,.76],[455,555,.84],[356,760,.62],[130,780,.58]]) this.drawTree(ctx, x, y, s);
    }

    drawTree(ctx, x, y, s) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.fillStyle = '#4e3824'; ctx.fillRect(-3, 0, 6, 24);
      ctx.fillStyle = '#235c37';
      for (const [dx,dy,r] of [[0,-4,14],[-10,5,11],[10,5,11],[0,10,12]]) { ctx.beginPath(); ctx.arc(dx,dy,r,0,Math.PI*2); ctx.fill(); }
      ctx.restore();
    }

    drawSun(ctx) {
      const p = this.game.currentLevelProgress();
      const x = 350 + Math.sin(Math.PI * p) * 26;
      const y = lerp(76, 430, p);
      const radius = 49;
      const warm = clamp((p - .58) / .42, 0, 1);
      ctx.save();
      ctx.fillStyle = mixColor('rgb(230,185,63)', 'rgb(182,95,59)', warm);
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAPER; ctx.lineWidth = 1.5;
      for (let i=0;i<7;i++) {
        const lineY = y - 28 + i * 9;
        const half = Math.sqrt(radius * radius - (lineY-y) ** 2) - 5;
        ctx.beginPath(); ctx.moveTo(x-half,lineY); ctx.lineTo(x-half+8+(i%3)*5,lineY-1); ctx.stroke();
      }
      ctx.restore();
    }

    drawVillage(ctx) {
      ctx.fillStyle = '#8d9057';
      ctx.beginPath(); ctx.ellipse(72, 147, 74, 12, 0, 0, Math.PI*2); ctx.fill();
      this.drawHut(ctx, 18, 114, .85, '#b65f3b');
      this.drawHut(ctx, 105, 123, .68, '#c77c4e');
    }

    drawHut(ctx, x, y, s, wall) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s,s);
      ctx.fillStyle = wall; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(54,-2); ctx.lineTo(56,34); ctx.lineTo(1,36); ctx.closePath(); ctx.fill();
      ctx.strokeStyle=INK; ctx.lineWidth=1.5; ctx.stroke();
      ctx.fillStyle=INK; ctx.fillRect(24,13,12,23); ctx.fillRect(8,10,8,7);
      ctx.strokeStyle=PAPER; ctx.lineWidth=1; ctx.strokeRect(22,11,16,25); ctx.strokeRect(7,9,10,9);
      ctx.fillStyle='#d8b66c'; ctx.beginPath(); ctx.moveTo(-7,3); ctx.lineTo(26,-23); ctx.lineTo(64,1); ctx.lineTo(51,6); ctx.lineTo(37,3); ctx.lineTo(20,7); ctx.closePath(); ctx.fill();
      ctx.strokeStyle=INK; ctx.lineWidth=1.5; ctx.stroke();
      for (let i=-2;i<59;i+=6) { ctx.beginPath(); ctx.moveTo(i,2); ctx.lineTo(26+(i-26)*.2,-16); ctx.stroke(); }
      ctx.strokeStyle='#e9bd83'; ctx.lineWidth=1;
      ctx.stroke(new Path2D('M4 23H10M14 28H20M43 18H49M40 31H46'));
      ctx.restore();
    }

    drawMountainPaths(ctx) {
      for (let i = 0; i < this.game.platforms.length; i++) {
        if (i === 2) {
          this.drawPathSegment(ctx, i, this.game.platforms[i].x1, BRIDGE_X1);
          this.drawPathSegment(ctx, i, BRIDGE_X2, this.game.platforms[i].x2);
        } else {
          this.drawPathSegment(ctx, i, this.game.platforms[i].x1, this.game.platforms[i].x2);
        }
      }
      this.drawRockChute(ctx, ROCK_TOP_EXIT_X, this.game.surfaceY(0, ROCK_TOP_EXIT_X), this.game.surfaceY(1, ROCK_TOP_EXIT_X));
      this.drawSteps(ctx, 420, this.game.surfaceY(0,420), this.game.surfaceY(1,420), -1);
      this.drawSteps(ctx, 75, this.game.surfaceY(1,75), this.game.surfaceY(2,75), 1);
      this.drawSteps(ctx, 420, this.game.surfaceY(2,420), this.game.surfaceY(BOTTOM_PLATFORM,420), -1);
      this.drawSteps(ctx, 35, this.game.surfaceY(BOTTOM_PLATFORM,35), this.game.surfaceY(LOWER_BYPASS,35), 1);
      this.drawSteps(ctx, 385, this.game.surfaceY(LOWER_BYPASS,385), this.game.surfaceY(UPPER_BYPASS,385), -1);
      this.drawSteps(ctx, 25, this.game.surfaceY(UPPER_BYPASS,25), this.game.surfaceY(1,25), 1);
      this.drawRouteSigns(ctx);
    }

    drawRouteSigns(ctx) {
      const bridgeY = this.game.surfaceY(2, 260) - 44;
      ctx.save();
      ctx.fillStyle = '#70502d';
      ctx.fillRect(248, bridgeY - 4, 5, 36);
      ctx.fillStyle = '#f2ce68';
      ctx.beginPath(); ctx.roundRect(205, bridgeY - 28, 91, 28, 5); ctx.fill();
      ctx.strokeStyle = '#6f4e28'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#3b2b20'; ctx.font = '900 9px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('EMPTY CAN ONLY', 250.5, bridgeY - 11);

      const routeY = this.game.surfaceY(BOTTOM_PLATFORM, 130) - 52;
      ctx.fillStyle = '#70502d';
      ctx.fillRect(126, routeY - 2, 5, 35);
      ctx.fillStyle = '#ffd85a';
      ctx.beginPath(); ctx.roundRect(72, routeY - 28, 112, 28, 5); ctx.fill();
      ctx.strokeStyle = '#6f4e28'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#3b2b20'; ctx.font = '900 10px system-ui';
      ctx.fillText('← FULL CAN PATH', 128, routeY - 11);
      ctx.restore();
    }

    drawPathSegment(ctx, index, x1, x2) {
      const y1 = this.game.surfaceY(index, x1), y2 = this.game.surfaceY(index, x2);
      ctx.save(); ctx.lineCap='butt'; ctx.lineJoin='bevel';
      ctx.fillStyle='#a66743'; ctx.strokeStyle='#6f4935'; ctx.lineWidth=1.2;
      ctx.beginPath(); ctx.moveTo(x1-12,y1-8); ctx.lineTo(x2+12,y2-8); ctx.lineTo(x2+9,y2+21);
      for (let x=x2-10; x>x1; x-=23) ctx.lineTo(x,this.game.surfaceY(index,x)+24+(Math.floor(x/23)%3)*3);
      ctx.lineTo(x1-10,y1+24); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle='#e0ad70'; ctx.lineWidth=12;
      ctx.beginPath(); ctx.moveTo(x1-10,y1-1); ctx.lineTo(x2+10,y2-1); ctx.stroke();
      ctx.strokeStyle='#f2d7a3'; ctx.lineWidth=1.4;
      ctx.beginPath(); ctx.moveTo(x1-10,y1-7); ctx.lineTo(x2+10,y2-7); ctx.stroke();
      for (let x=x1+7;x<x2;x+=26) {
        const y=this.game.surfaceY(index,x);
        ctx.strokeStyle='#82513a'; ctx.lineWidth=1;
        ctx.beginPath(); ctx.moveTo(x,y+13); ctx.lineTo(x+7,y+11); ctx.lineTo(x+10,y+19); ctx.stroke();
        ctx.strokeStyle='#be8051'; ctx.beginPath(); ctx.moveTo(x+4,y+23); ctx.lineTo(x+14,y+20); ctx.stroke();
        if (Math.floor(x/26)%3===0) { ctx.strokeStyle='#69734a'; ctx.beginPath(); ctx.moveTo(x,y-8); ctx.lineTo(x-3,y-15); ctx.moveTo(x,y-9); ctx.lineTo(x+4,y-13); ctx.stroke(); }
      }
      ctx.restore();
    }

    drawSteps(ctx, x, y1, y2, side) {
      const top = Math.min(y1,y2), bottom = Math.max(y1,y2);
      ctx.strokeStyle = '#554b39'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x-11, top); ctx.lineTo(x-12, bottom+3); ctx.moveTo(x+11,top); ctx.lineTo(x+12,bottom+3); ctx.stroke();
      ctx.fillStyle = '#b88750';
      const n = 6;
      for (let i=0;i<n;i++) {
        const y = lerp(top, bottom, (i+.5)/n);
        ctx.fillRect(x - 14, y - 3, 28, 6);
        ctx.strokeStyle='#554b39'; ctx.lineWidth=1; ctx.strokeRect(x-14,y-3,28,6);
        ctx.fillStyle = '#e4c18a'; ctx.fillRect(x - 12, y - 2, 23, 1); ctx.fillStyle = '#b88750';
      }
      ctx.strokeStyle = '#949260'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + side*18, top); ctx.lineTo(x + side*18, bottom); ctx.stroke();
    }

    drawRockChute(ctx, x, y1, y2) {
      const top = Math.min(y1, y2), bottom = Math.max(y1, y2);
      ctx.save();
      ctx.lineCap='butt';
      ctx.strokeStyle = '#4a372d';
      ctx.lineWidth = 20;
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
      ctx.strokeStyle = '#776254';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 9, top); ctx.lineTo(x - 9, bottom); ctx.moveTo(x + 9, top); ctx.lineTo(x + 9, bottom); ctx.stroke();
      for (let y = top + 13; y < bottom - 7; y += 24) {
        const offset=Math.floor(y/24)%2 ? -2 : 3;
        ctx.drawImage(this.stamps.rock,x+offset-5,y-6,10,12);
      }
      ctx.fillStyle = '#ffe47a';
      ctx.font = '900 8px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('ROCK CHUTE', x, top - 8);
      ctx.restore();
    }

    drawBridge(ctx) {
      const y1 = this.game.surfaceY(2, BRIDGE_X1), y2 = this.game.surfaceY(2, BRIDGE_X2);
      const b = this.game.bridge;
      ctx.save();
      const warningShake = b.state === 'warning' && !this.game.reducedMotion ? Math.sin(b.shake * 44) * 2.4 : 0;
      ctx.translate(0, warningShake);
      ctx.strokeStyle = '#4c3324'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(BRIDGE_X1 - 5, y1 - 20); ctx.quadraticCurveTo(260, (y1+y2)/2 - 10, BRIDGE_X2 + 5, y2 - 20); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(BRIDGE_X1 - 5, y1 + 5); ctx.quadraticCurveTo(260, (y1+y2)/2 + 15, BRIDGE_X2 + 5, y2 + 5); ctx.stroke();
      let visibleT = 1;
      if (b.state === 'rebuilding') visibleT = 1 - b.timer / .65;
      const count = 8;
      for (let i=0;i<count;i++) {
        if (b.state === 'collapsed' && i > 1 && i < count-2) continue;
        if (b.state === 'rebuilding' && i/count > visibleT) continue;
        const t = i/(count-1);
        let x = lerp(BRIDGE_X1, BRIDGE_X2, t);
        let y = lerp(y1, y2, t);
        if (b.state === 'collapsed' && (i===1 || i===count-2)) y += 18;
        ctx.save(); ctx.translate(x,y); ctx.rotate(.08*Math.sin(i*2.2));
        ctx.fillStyle = b.state === 'warning' && i%2 ? '#b47d41' : '#8a5a33';
        ctx.fillRect(-10,-13,20,25);
        ctx.fillStyle = '#c89353'; ctx.fillRect(-10,-13,20,4);
        ctx.strokeStyle = '#50301f'; ctx.lineWidth = 1.5; ctx.strokeRect(-10,-13,20,25);
        if (b.state === 'warning' && i===3) { ctx.beginPath(); ctx.moveTo(-2,-10); ctx.lineTo(4,-2); ctx.lineTo(-3,8); ctx.stroke(); }
        ctx.restore();
      }
      ctx.restore();
    }

    drawPuddle(ctx) {
      const y = this.game.surfaceY(BOTTOM_PLATFORM, 70) + 20;
      ctx.fillStyle = '#9b9767'; ctx.beginPath(); ctx.ellipse(70, y+9, 69, 18, 0, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#5b97a7'; ctx.beginPath(); ctx.ellipse(70, y, 58, 15, 0, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle=INDIGO; ctx.lineWidth=1.5; ctx.stroke();
      ctx.strokeStyle = PAPER; ctx.lineWidth = 1.5;
      for (const [dx,dy,w] of [[-33,-5,31],[-9,2,36],[-25,8,22]]) { ctx.beginPath(); ctx.moveTo(70+dx,y+dy); ctx.lineTo(70+dx+w,y+dy-1); ctx.stroke(); }
      ctx.fillStyle = '#6e774a';
      for (const x of [20,33,111,120]) { ctx.beginPath(); ctx.moveTo(x,y+4); ctx.lineTo(x-4,y-14); ctx.lineTo(x+1,y-4); ctx.lineTo(x+5,y-17); ctx.lineTo(x+7,y+5); ctx.fill(); }
      ctx.font = 'bold 12px Georgia'; ctx.textAlign='center'; ctx.fillStyle=INDIGO; ctx.fillText('WATER',70,y+35);
    }

    drawTank(ctx) {
      const x=48, y=this.game.surfaceY(0,65)-48;
      ctx.save(); ctx.translate(x,y);
      ctx.fillStyle='#b6b5a1'; ctx.fillRect(-22,-15,44,43);
      ctx.fillStyle='#dad4b7'; ctx.fillRect(-19,-12,38,8);
      ctx.strokeStyle=INDIGO; ctx.lineWidth=2; ctx.strokeRect(-22,-15,44,43);
      ctx.strokeStyle='#7e8f89'; ctx.lineWidth=1;
      for (let sy=-3;sy<24;sy+=5) { ctx.beginPath(); ctx.moveTo(-19,sy); ctx.lineTo(19,sy); ctx.stroke(); }
      ctx.fillStyle='#467b8d'; ctx.fillRect(-16,10,32,12);
      ctx.fillStyle=PAPER; ctx.fillRect(18,2,13,5); ctx.fillRect(26,2,5,11);
      ctx.strokeStyle=INDIGO; ctx.strokeRect(18,2,13,5);
      ctx.restore();
    }

    drawChimpPerch(ctx) {
      ctx.save();
      ctx.translate(CHIMP_X, CHIMP_FEET_Y);
      // The trunk roots into the hillside behind the playable top terrace.
      const trunk = new Path2D('M-31 -2 Q-15 -8 28 -4 L33 -1 Q24 14 23 26 L34 19 L39 21 L25 36 Q22 51 29 59 L47 70 L37 71 L20 66 L24 75 L10 73 L1 64 L-13 73 L-26 74 L-16 63 Q-9 52 -12 37 Q-15 19 -31 -2Z');
      ctx.fillStyle = '#be9970';
      ctx.strokeStyle = '#765c46';
      ctx.lineWidth = 1.6;
      ctx.fill(trunk);
      ctx.stroke(trunk);
      ctx.fillStyle = '#a3805d';
      ctx.fill(new Path2D('M-24 2 L-12 5 Q0 26 -4 46 Q-7 63 -18 70 L-10 60 Q-7 40 -15 22Z M13 12 L22 3 Q18 20 19 35 L23 29 Q17 49 22 59 L19 62 Q12 49 13 35Z'));
      ctx.strokeStyle = '#e0bb8b';
      ctx.lineWidth = 1.4;
      ctx.stroke(new Path2D('M-16 10 Q-9 18 -7 30 M-4 16 Q4 29 3 48 M3 52 L-1 62 M8 11 L8 22 M11 43 Q10 58 17 66 M25 59 L32 64'));
      ctx.fillStyle = '#c59864';
      ctx.strokeStyle = INK;
      const cut = new Path2D('M-32 -2 Q-23 -7 -10 -6 Q8 -9 26 -5 L33 -1 Q28 4 12 5 Q-7 8 -25 3Z');
      ctx.fill(cut);
      ctx.stroke(cut);
      ctx.strokeStyle = '#8c6548';
      ctx.lineWidth = 1;
      ctx.stroke(new Path2D('M-24 -1 Q-6 -6 17 -3 Q24 -2 25 0 M-18 1 Q-2 5 15 1 Q19 -1 6 -1 M-31 -2 L-19 0'));
      ctx.restore();
    }

    chimpRockY() {
      const windup = this.art?.chimpFrames?.windup;
      return windup ? windup.y + 4 : -69;
    }

    drawChimp(ctx) {
      const c = this.game.chimp;
      const phase = this.game.hasRocks() ? c.phase : 'idle';
      ctx.save();
      ctx.translate(CHIMP_X, CHIMP_FEET_Y);
      if (!this.game.reducedMotion) {
        if (phase === 'windup') {
          // Settle into the authored overhead pose before letting go.
          ctx.scale(1, 1 - .065 * clamp((c.timer - .34) / .24, 0, 1));
        } else if (phase === 'recover') {
          // Shear around the feet so both stay planted through the follow-through.
          ctx.transform(1, 0, .07 * clamp(c.timer / .32, 0, 1), 1, 0, 0);
        } else {
          ctx.scale(1, 1 + Math.sin(this.game.elapsed * 2.5) * .008);
        }
      }
      if(this.art?.chimpFrames) {
        const frame=this.art.chimpFrames[phase] || this.art.chimpFrames.idle;
        drawActorFrame(ctx,frame);
      } else {
        ctx.save(); ctx.translate(0,-31);
        ctx.strokeStyle='#3a251d'; ctx.lineWidth=8;
        ctx.beginPath(); ctx.moveTo(-14,18); ctx.lineTo(-25,31); ctx.moveTo(14,18); ctx.lineTo(25,31); ctx.stroke();
        ctx.drawImage(this.stamps.chimp,-25,-32,50,64);
        ctx.strokeStyle='#3e2d26'; ctx.lineWidth=8;
        if (phase === 'windup') {
          ctx.beginPath(); ctx.moveTo(-10,0); ctx.lineTo(-18,-24); ctx.moveTo(10,0); ctx.lineTo(18,-24); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.moveTo(-10,0); ctx.lineTo(-21,14); ctx.moveTo(10,0); ctx.lineTo(21,14); ctx.stroke();
        }
        ctx.restore();
      }
      if (phase === 'windup') ctx.drawImage(this.stamps.rock, -10.5, this.chimpRockY() - 10.5, 21, 21);
      ctx.restore();
    }

    drawSnakes(ctx) {
      for (const s of this.game.snakes) {
        const y = this.game.surfaceY(s.platform, s.x);
        ctx.save(); ctx.translate(s.x,y-4);
        if (s.squashed) {
          ctx.strokeStyle='#737b48'; ctx.lineWidth=7; ctx.beginPath(); ctx.moveTo(-14,0); ctx.quadraticCurveTo(-5,4,2,0); ctx.quadraticCurveTo(9,-4,15,0); ctx.stroke();
          ctx.fillStyle='#c5b75b'; ctx.beginPath(); ctx.ellipse(14,-1,7,3,0,0,Math.PI*2); ctx.fill();
        } else {
          ctx.strokeStyle=INDIGO; ctx.lineWidth=10;
          ctx.beginPath(); ctx.moveTo(-16,2); ctx.bezierCurveTo(-8,-7+Math.sin(s.phase)*2,0,9,9,0); ctx.stroke();
          ctx.strokeStyle='#d4b858'; ctx.lineWidth=6; ctx.stroke();
          ctx.strokeStyle=INDIGO; ctx.lineWidth=1.5;
          ctx.beginPath(); ctx.moveTo(-9,-1); ctx.lineTo(-7,3); ctx.moveTo(-1,1); ctx.lineTo(1,5); ctx.stroke();
          ctx.fillStyle='#d4b858'; ctx.beginPath(); ctx.ellipse(14,-3,8,6,.15,0,Math.PI*2); ctx.fill(); ctx.stroke();
          ctx.fillStyle=INDIGO; ctx.beginPath(); ctx.arc(17,-5,1.3,0,Math.PI*2); ctx.fill();
          ctx.strokeStyle='#d6523d'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(21,-2); ctx.lineTo(26,-1); ctx.moveTo(25,-1); ctx.lineTo(28,-3); ctx.moveTo(25,-1); ctx.lineTo(28,1); ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawRocks(ctx) {
      for (const r of this.game.rocks) {
        let x = r.x, y = r.y;
        // Leave the illustrated hands, then meet the simulated arc during
        // the first half of flight, well before any collidable state.
        if (r.state === 'thrown' && r.t < .46) {
          const handWeight = (1 - r.t / .46) ** 2;
          x += (CHIMP_X - r.sx) * handWeight;
          y += (CHIMP_FEET_Y + this.chimpRockY() - r.sy) * handWeight;
        }
        ctx.save(); ctx.translate(x,y); ctx.rotate(r.spin);
        ctx.drawImage(this.stamps.rock,-r.r,-r.r,r.r*2,r.r*2);
        ctx.restore();
      }
    }

    drawPlayer(ctx) {
      const p = this.game.player;
      if (p.dead || this.game.respawning) return;
      const blink = p.invuln > 0 && Math.floor(p.invuln*14)%2===0;
      if (blink) return;
      ctx.save(); ctx.translate(p.x,p.y); ctx.scale(p.facing,1);
      const climbing = !!p.climbing;
      const can = this.game.can;
      if (this.art?.playerFrames) {
        const pose = playerPose(p, can.held, this.game.isWorkingCan());
        const frame = this.art.playerFrames[pose];
        const offset = tuckedPoseOffsets[pose];
        if (offset) ctx.translate(offset[0], offset[1]);
        if (can.held) {
          if (pose === 'block') {
            this.drawCan(ctx, 32, -50, can.full, -.14);
          } else if (pose === 'work') {
            const pouring = can.pour > 0;
            const tilt = pouring ? .35 + Math.min(1, can.pour * 4) * .6 : -.12;
            this.drawCan(ctx, pouring ? 29 : 25, -31, can.full, tilt);
          } else {
            const [x, inset] = crownSeats[pose];
            this.drawCan(ctx, x, frame.y + inset - CAN_GRIP_TO_BASE, can.full);
          }
        }
        drawActorFrame(ctx, frame);
        ctx.restore();
        return;
      }
      const walk = p.grounded && !climbing ? Math.sin(p.step) : 0;
      ctx.strokeStyle='#39251b'; ctx.lineWidth=6;
      if (climbing) {
        ctx.beginPath(); ctx.moveTo(-5,-14); ctx.lineTo(-11,4); ctx.moveTo(5,-14); ctx.lineTo(11,4); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(-5,-14); ctx.lineTo(-7+walk*4,3); ctx.moveTo(5,-14); ctx.lineTo(8-walk*4,3); ctx.stroke();
      }
      ctx.drawImage(this.stamps.player,-17,-64,34,64);
      ctx.strokeStyle='#6c3c24'; ctx.lineWidth=5;
      if (this.game.can.held) {
        const workingCan = this.game.isWorkingCan();
        if (p.blocking) {
          ctx.beginPath(); ctx.moveTo(7,-34); ctx.lineTo(20,-35); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-7,-34); ctx.lineTo(12,-29); ctx.stroke();
          this.drawCan(ctx, 27, -42, can.full, -.14);
        } else if (workingCan) {
          ctx.beginPath(); ctx.moveTo(7,-34); ctx.lineTo(17,-19); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-7,-34); ctx.lineTo(9,-17); ctx.stroke();
          this.drawCan(ctx, 19, -21, can.full);
        } else {
          const headBob = p.grounded && !climbing ? Math.abs(walk) * 1.2 : 0;
          ctx.beginPath(); ctx.moveTo(7,-34); ctx.lineTo(9,-61-headBob); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-7,-34); ctx.lineTo(-9,-61-headBob); ctx.stroke();
          this.drawCan(ctx, 0, -61-CAN_GRIP_TO_BASE-headBob, can.full);
        }
      } else {
        ctx.beginPath(); ctx.moveTo(7,-34); ctx.lineTo(14,-18); ctx.moveTo(-7,-34); ctx.lineTo(-13,-19); ctx.stroke();
      }
      ctx.restore();
    }

    drawCan(ctx, gripX, gripY, full, angle = 0) {
      ctx.save(); ctx.translate(gripX, gripY);
      if (angle) ctx.rotate(angle);
      ctx.scale(CAN_SCALE, CAN_SCALE);
      ctx.drawImage(full ? this.stamps.canFull : this.stamps.canEmpty, -16, -4, 32, 34);
      ctx.restore();
    }

    drawParticles(ctx) {
      for (const q of this.game.particles) {
        ctx.globalAlpha = clamp(q.life/.6,0,1);
        ctx.fillStyle=q.color; ctx.beginPath(); ctx.arc(q.x,q.y,q.size,0,Math.PI*2); ctx.fill();
      }
      ctx.globalAlpha=1;
    }

    drawWorldUI(ctx) {
      const p = this.game.player;
      const levelLabel = `L${this.game.level}  ${this.game.levelConfig().name}  •  ${this.game.levelCans}/${CANS_PER_LEVEL}`;
      ctx.save();
      ctx.font = 'bold 20px Georgia';
      const timeLabel = formatTime(this.game.elapsed);
      const timeW = ctx.measureText(timeLabel).width + 20;
      const timeX = WORLD_W - timeW - 8;
      const available = timeX - 16;
      const fontSize = Math.min(20, 20 * (available - 19) / ctx.measureText(levelLabel).width);
      ctx.font = `bold ${fontSize}px Georgia`;
      const levelW = ctx.measureText(levelLabel).width + 19;
      ctx.fillStyle = PAPER;
      ctx.fillRect(8,8,levelW,25); ctx.strokeStyle=INDIGO; ctx.lineWidth=1; ctx.strokeRect(8,8,levelW,25);
      ctx.fillStyle = INDIGO;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(levelLabel, 18, 21);
      ctx.font = 'bold 20px Georgia';
      ctx.fillStyle = INDIGO;
      ctx.fillRect(timeX,8,timeW,25);
      ctx.fillStyle = PAPER;
      ctx.textAlign = 'center';
      ctx.fillText(timeLabel, timeX + timeW / 2, 21);
      ctx.restore();
      let prompt = '';
      if (this.game.state === 'playing') {
        if (this.game.respawning) prompt = this.game.message;
        else if (this.game.can.held && !this.game.can.full && p.platform === BOTTOM_PLATFORM && p.x < 112 && p.grounded) prompt = 'HOLD CAN TO FILL';
        else if (this.game.can.held && this.game.can.full && p.platform === 0 && p.x < 112 && p.grounded) prompt = 'HOLD CAN TO POUR';
        else if (this.game.can.held && this.game.can.full && p.platform === BOTTOM_PLATFORM && p.x < 125 && p.grounded) prompt = 'FULL CAN — TAKE THE LONG PATH LEFT';
        else if (this.game.can.held && this.game.can.full && p.platform === 2 && p.x > BRIDGE_X1 - 45 && p.x < BRIDGE_X2 + 45) prompt = 'BRIDGE TOO WEAK — TAKE THE LONG PATH';
        else if (!this.game.can.held && this.game.can.platform === p.platform && Math.abs(this.game.can.x-p.x)<45) prompt = 'TAP CAN TO PICK UP';
        else if (p.fullCanWarning > 0) prompt = 'FULL CAN — SET IT DOWN TO JUMP';
        else if (this.game.messageTimer > 0) prompt = this.game.message;
      }
      if (prompt) {
        ctx.save(); ctx.font='bold 13px Georgia'; ctx.textAlign='center'; ctx.textBaseline='middle';
        const w=Math.min(390,ctx.measureText(prompt).width+28);
        ctx.fillStyle=INDIGO; ctx.fillRect((WORLD_W-w)/2,41,w,25);
        ctx.fillStyle=PAPER; ctx.fillText(prompt,WORLD_W/2,54,w-14);
        ctx.restore();
      }
      const progress = this.game.can.fill || this.game.can.pour;
      if (progress > 0) {
        const x=p.x, y=p.y-82;
        ctx.strokeStyle='rgba(0,0,0,.35)'; ctx.lineWidth=8; ctx.beginPath(); ctx.arc(x,y,17,-Math.PI/2,Math.PI*1.5); ctx.stroke();
        ctx.strokeStyle=this.game.can.fill?'#70d4ef':'#ffd94e'; ctx.lineWidth=6; ctx.beginPath(); ctx.arc(x,y,17,-Math.PI/2,-Math.PI/2+Math.PI*2*progress); ctx.stroke();
      }
      if (this.game.scoreFlash > 0) {
        const flash = `CAN ${Math.min(this.game.levelCans, CANS_PER_LEVEL)}/${CANS_PER_LEVEL}`;
        ctx.save(); ctx.globalAlpha=clamp(this.game.scoreFlash/.35,0,1); ctx.font='950 32px system-ui'; ctx.textAlign='center'; ctx.fillStyle='#ffe05b'; ctx.strokeStyle='rgba(0,0,0,.55)'; ctx.lineWidth=6; ctx.strokeText(flash,WORLD_W/2,92); ctx.fillText(flash,WORLD_W/2,92); ctx.restore();
      }
    }
}
