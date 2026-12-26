import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

// Let the shipped RAF, input queue, clock, music and physics run. The local
// dev hook only observes the runner; CDP contacts produce every play action.
const id = JSON.parse(fs.readFileSync('src/build-manifest.json')).buildId;
const root = 'test-results/' + id.replace('karambe-','') + '/live-play';
fs.mkdirSync(root, {recursive:true});
const browser = await chromium.launch({channel:'chrome',headless:true});
const page = await browser.newPage({
  viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true
});
const proof = {build:id, errors:[], observations:[], physicalDevice:false};
page.on('pageerror', e => proof.errors.push(e.message));
const scenario = pathToFileURL(path.resolve('index.html')).href + '?dev=1';
const snapshot = async (label, image = false) => {
  const state = await page.evaluate(() => {
    const g=CR.game, song=document.getElementById('soundtrack');
    return {
      state:g.state, x:g.player.x, platform:g.player.platform, climbing:g.player.climbing?.to,
      cans:g.levelCans, retries:g.levelRetries, full:g.can.full, held:g.can.held, time:g.elapsed,
      frames:window.draws, song:song.currentTime, silent:song.paused, prompt:window.promptText,
      active:CR.controls.read().mobile.activePointers.map(p=>p.controlId)
    };
  });
  proof.observations.push({label,...state});
  if (image) await page.screenshot({path:root+'/'+label+'.png', scale:'css'});
  return state;
};
const points = {};
const cdp = await page.context().newCDPSession(page);
let down = false;
const touch = async (...ids) => {
  // Do not synthesize move events to keep a hold alive.
  if (down) await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
  down = ids.length > 0;
  if (ids.length) await cdp.send('Input.dispatchTouchEvent', {
    type:'touchStart', touchPoints:ids.map(id=>points[id])
  });
};
const reach = async (platform, direction) => {
  await touch(direction);
  await page.waitForFunction(target => CR.game.player.platform === target && !CR.game.player.climbing,
    platform, {timeout:13000});
};
try {
  await page.addInitScript(() => {
    window.draws=0; window.nativeStarts=[]; window.promptText='';
    const setTransform = CanvasRenderingContext2D.prototype.setTransform;
    CanvasRenderingContext2D.prototype.setTransform=function(...args) {
      if (this.canvas.id === 'game') window.draws++;
      return setTransform.apply(this,args);
    };
    const fillText=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(...args) {
      if (this.canvas.id==='game' && this.getTransform().f > this.canvas.height*.9) window.promptText=args[0];
      return fillText.apply(this,args);
    };
  });
  await page.goto(scenario);
  await page.waitForFunction(()=>document.documentElement.dataset.artState==='ready' && window.draws>0);
  await page.waitForTimeout(250);
  const ready=await snapshot('ready');
  await page.waitForTimeout(450);
  assert.equal((await snapshot('idle')).frames,ready.frames,'ready screen stops drawing');
  await page.locator('#primaryBtn').tap();
  await page.waitForFunction(()=>!document.getElementById('soundtrack').paused && CR.game.elapsed>.1);
  await page.evaluate(()=>{
    document.getElementById('sfhs-game-controls').addEventListener('touchstart',event=>{
      window.nativeStarts.push({trusted:event.isTrusted,canceled:event.defaultPrevented});
    },{passive:true});
  });
  for (const [i,id] of ['left','right','can'].entries()) {
    const r=await page.locator('[data-sfhs-control-id="'+id+'"]').boundingBox();
    points[id]={x:r.x+r.width/2,y:r.y+r.height/2,id:i+1};
  }
  const opening=await snapshot('opening',true);
  assert.ok(opening.frames>ready.frames);
  await reach(1,'right');
  await reach(2,'left');
  await reach(5,'right');
  await touch('left');
  await page.waitForFunction(()=>CR.game.player.x<=38);
  await page.waitForTimeout(1200);
  const spring=await snapshot('wait-at-spring',true);
  assert.equal(spring.platform,5);
  assert.ok(!spring.full && !spring.climbing && spring.held && spring.active.includes('left'));
  assert.match(spring.prompt,/hold can to fill/i);
  // Keep LEFT held, then add a second finger on CAN. Do not re-press LEFT.
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points.left,points.can]});
  await page.waitForFunction(()=>CR.game.can.fill>.35);
  await snapshot('filling',true);
  await page.waitForFunction(()=>CR.game.player.platform===4 && !CR.game.player.climbing);
  await page.waitForTimeout(120);
  const ascent=await snapshot('return-ladder',true);
  assert.ok(ascent.full && ascent.active.length===2);
  assert.match(ascent.prompt,/right/i,'outbound instructions must clear on the first return ladder');
  await reach(3,'right');
  await reach(1,'left');
  await reach(0,'right');
  await touch('left');
  await page.waitForFunction(()=>CR.game.canContext()==='pour');
  await touch('can');
  await page.waitForFunction(()=>CR.game.levelCans===1);
  const delivery=await snapshot('delivery',true);
  assert.equal(delivery.retries,0);
  assert.equal(delivery.active.length,0,'the delivery clears the still-held contact');
  assert.ok(!delivery.silent && delivery.song>spring.song && delivery.time>spring.time);
  await touch();
  await page.locator('#menuBtn').tap();
  await page.waitForTimeout(250);
  const paused=await snapshot('paused',true);
  await page.waitForTimeout(550);
  const still=await snapshot('still-paused');
  assert.ok(!paused.silent && !still.silent && still.state==='paused');
  assert.equal(still.time,paused.time);
  assert.equal(still.x,paused.x);
  assert.equal(still.platform,paused.platform);
  assert.equal(still.frames,paused.frames,'paused menu stops drawing');
  assert.ok(still.song > paused.song + .2,'music advances independently of a frozen game');
  await page.setViewportSize({width:360,height:640});
  await page.waitForFunction(frames=>window.draws>frames,still.frames);
  const resized=await snapshot('resized');
  assert.equal(resized.time,paused.time);
  assert.ok(!resized.silent && resized.song >= still.song,'a resize redraw keeps pause music alive');
  await page.keyboard.press('Escape');
  await page.waitForFunction(t=>CR.game.elapsed>t+.15,paused.time);
  const resume=await snapshot('resumed');
  assert.ok(!resume.silent && resume.song>resized.song && resume.cans===1 && resume.frames>resized.frames);
  proof.starts=await page.evaluate(()=>window.nativeStarts);
  assert.ok(proof.starts.length>=10 && proof.starts.every(t=>t.trusted && t.canceled));
  assert.deepEqual(proof.errors,[]);
  proof.pass=true;
  console.log('PASS live play: trusted touch delivery, spring stop, route guidance, continuous music, idle/paused rendering, resize and resume');
} finally {
  fs.writeFileSync(root+'/proof.json',JSON.stringify(proof,null,2));
  await browser.close();
}
