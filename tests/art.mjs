import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const manifest=JSON.parse(fs.readFileSync('src/build-manifest.json','utf8'));
const root = `test-results/${manifest.buildId.replace('karambe-','')}`;
fs.mkdirSync(root, { recursive:true });
const html = fs.readFileSync('index.html','utf8');
const landscape = `data:image/webp;base64,${fs.readFileSync('src/assets/landscape.webp').toString('base64')}`;
assert.ok(html.includes(landscape), 'actual landscape embedded in artifact');
const hero = `data:image/webp;base64,${fs.readFileSync('src/assets/poster-hero.webp').toString('base64')}`;
const degraded = html.replace(landscape,'data:image/webp;base64,AAAA').replace(hero,'data:image/webp;base64,AAAA');
const server = http.createServer((request,response) => {
  response.writeHead(200,{'content-type':'text/html'});
  response.end(request.url.startsWith('/degraded') ? degraded : html);
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({channel:'chrome',headless:true});
const contexts=[], checks=[], errors=[], external=[];
const check = (condition,name) => { assert.ok(condition,name); checks.push(name); };
const proof={build:manifest.buildId,checks,errors,external,viewports:[]};
async function session(width=390,height=844) {
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true});
  contexts.push(context);
  await context.addInitScript(() => {
    window.requestAnimationFrame=()=>0;
    localStorage.setItem('karambe-audio-enabled','0');
  });
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=> { if (!r.url().startsWith('data:') && r.resourceType()!=='document') external.push(r.url()); });
  return {page,context};
}
async function ready(page, state='ready') {
  await page.waitForFunction(value=>document.documentElement.dataset.artState===value,state,{polling:50});
  await page.evaluate(()=>CR.game.render());
}
try {
  const {page}=await session();
  for (const [width,height] of [[320,568],[390,844],[412,915],[960,900]]) {
    await page.setViewportSize({width,height});
    await page.goto(`${base}/?dev=1&clicky=1`);
    await ready(page);
    const result=await page.evaluate(()=> {
      const primary=document.getElementById('primaryBtn').getBoundingClientRect();
      const images=[...document.querySelectorAll('.poster-brand img')].map(i=>({loaded:i.complete&&i.naturalWidth>0,width:i.naturalWidth,height:i.naturalHeight}));
      const boxes=[...document.querySelectorAll('[data-sfhs-control-id]')].map(i=> {const r=i.getBoundingClientRect(); return {width:r.width,height:r.height,x:r.x,y:r.y};});
      return {images,boxes,primary:{top:primary.top,bottom:primary.bottom,height:primary.height},overflow:document.documentElement.scrollWidth>innerWidth};
    });
    check(result.images.every(i=>i.loaded),`${width}: custom title and illustration decode`);
    check(!result.overflow && result.primary.top>=0 && result.primary.bottom<=height && result.primary.height>=44,`${width}: primary action is visible with no horizontal overflow`);
    check(result.boxes.every(b=>b.width>=44&&b.height>=44&&b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1),`${width}: accepted touch surfaces remain in bounds`);
    check(await page.locator('.control-icon').count()===5,`${width}: custom control and menu icons mounted`);
    await page.screenshot({path:`${root}/menu-${width}.png`});
    await page.locator('#primaryBtn').click();
    await page.evaluate(()=>CR.game.render());
    await page.screenshot({path:`${root}/game-${width}.png`});
    check(await page.evaluate(()=>CR.runFullSelfCheck().pass),`${width}: artwork render does not mutate gameplay`);
    proof.viewports.push({width,height,...result});
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(`${base}/?dev=1&clicky=1`); await ready(page);
  await page.locator('#primaryBtn').click();
  for (const level of [1,2,3]) {
    await page.evaluate(n=> { CR.game.startLevel(n); CR.game.render(); },level);
    await page.screenshot({path:`${root}/level-${level}.png`});
  }
  const poses = ['carry','fill','pour','block','bridge-warning','bridge-collapsed','snake-crushed','sunset'];
  for (const pose of poses) {
    await page.evaluate(mode=> {
      const game=CR.game; game.startLevel(3);
      const p=game.player;
      if (mode==='carry') { game.can.full=true; p.x=230; p.platform=3; p.y=game.surfaceY(3,p.x); }
      if (mode==='fill') { p.x=60; p.platform=5; p.y=game.surfaceY(5,60); game.can.fill=.55; game.canPress={time:.6,context:'fill'}; }
      if (mode==='pour') { game.can.full=true; p.x=60; p.platform=0; p.y=game.surfaceY(0,60); game.can.pour=.6; game.canPress={time:.6,context:'pour'}; }
      if (mode==='block') { p.x=220; p.platform=1; p.y=game.surfaceY(1,220); p.blocking=true; game.rocks.push({x:258,y:p.y-18,r:12,spin:.4}); }
      if (mode==='bridge-warning') { game.bridge.state='warning'; game.bridge.shake=.3; }
      if (mode==='bridge-collapsed') game.bridge.state='collapsed';
      if (mode==='snake-crushed') { game.snakes[0].squashed=true; game.can.held=false; game.can.full=true; game.can.platform=1; game.can.x=game.snakes[0].x; }
      if (mode==='sunset') { game.levelCans=2; game.tripProgress=.98; game.setScoreText(); }
      game.render();
    },pose);
    await page.screenshot({path:`${root}/${pose}.png`});
    check(await page.evaluate(()=>CR.runFullSelfCheck().pass),`${pose}: illustrated state renders without simulation writes`);
  }
  await page.evaluate(()=> { CR.game.pause(); CR.game.showOverlay('pause'); });
  await page.screenshot({path:`${root}/pause.png`});
  await page.evaluate(()=> { const game=CR.game; game.startLevel(1); game.elapsed=82.5; game.canSplits=[27,26,29.5]; game.levelCans=3; game.completeLevel(); });
  await page.waitForFunction(()=>CR.game.state==='singleComplete',null,{polling:50});
  await page.screenshot({path:`${root}/level-clear.png`});
  await page.evaluate(()=> { CR.game.start(); CR.game.showOverlay('over'); });
  await page.screenshot({path:`${root}/results.png`});
  await page.goto(base); await page.waitForFunction(()=>document.documentElement.dataset.artState==='ready',null,{polling:50});
  await page.screenshot({path:`${root}/release-menu-390.png`});
  await page.setViewportSize({width:320,height:568});
  await page.screenshot({path:`${root}/release-menu-320.png`});
  await page.locator('#secondaryBtn').click();
  await page.screenshot({path:`${root}/help.png`});
  check(await page.locator('#secondaryBtn').getAttribute('aria-expanded')==='true','illustrated help keeps its accessible disclosure state');
  await page.locator('#volumeSlider').scrollIntoViewIfNeeded();
  check(await page.locator('#volumeSlider').isVisible() && (await page.locator('#volumeSlider').boundingBox()).height>=44,'settings remain reachable with a 44-pixel slider touch target');
  const playingPage=await session();
  await playingPage.page.goto(`${base}/?dev=1&clicky=1`); await ready(playingPage.page);
  await playingPage.page.locator('#primaryBtn').click();
  const measurements=await playingPage.page.evaluate(()=> {
    const game=CR.game, stamps=game.renderer.stamps;
    return {backgroundWidth:game.renderer.art.landscape.naturalWidth,backgroundHeight:game.renderer.art.landscape.naturalHeight,stampBytes:Object.values(stamps).reduce((sum,c)=>sum+c.width*c.height*4,0)};
  });
  const images=await page.evaluate(()=> [...document.images].map(i=>({width:i.naturalWidth,height:i.naturalHeight})));
  const backgroundBytes=measurements.backgroundWidth*measurements.backgroundHeight*4;
  const decodedBytes=images.reduce((sum,i)=>sum+i.width*i.height*4,backgroundBytes+measurements.stampBytes);
  const embeddedBytes=[...html.matchAll(/data:image\/webp;base64,([A-Za-z0-9+/=]+)/g)].reduce((n,m)=>n+m[0].length,0)+fs.statSync('src/assets/title.svg').size;
  check(embeddedBytes<=2_000_000 && decodedBytes<16*1024*1024,'embedded and decoded artwork fit the phone asset budgets');
  proof.budget={embeddedBytes,decodedBytes};

  // The actual downloaded-format artifact must contain and decode every image offline.
  const file=path.resolve(`${root}/offline.html`); fs.writeFileSync(file,html);
  const offline=await session(); await offline.context.setOffline(true);
  await offline.page.goto(pathToFileURL(file).href+'?dev=1&clicky=1'); await ready(offline.page);
  await offline.page.locator('#primaryBtn').click();
  check(await offline.page.evaluate(()=>CR.runFullSelfCheck().pass),'embedded artwork renders from an offline HTML file');
  const fallback=await session();
  await fallback.page.goto(`${base}/degraded?dev=1`); await ready(fallback.page,'degraded');
  check(!await fallback.page.locator('#posterHero').isVisible(),'failed banner decode hides the broken image while retaining the text title');
  await fallback.page.locator('#primaryBtn').click();
  check(await fallback.page.evaluate(()=>CR.runFullSelfCheck().pass && CR.game.state==='playing'),'failed scenery decode retains a playable fallback');
  // Contact sheets are presentation artifacts; game verification above uses the HTTP release.
  const gallery=await browser.newPage({viewport:{width:800,height:890},deviceScaleFactor:1});
  for (const [kind,before,after] of [['game','test-results/poster1/before-game.png',`${root}/game-390.png`],['menu','test-results/poster1/before-menu.png',`${root}/release-menu-390.png`]]) {
    if (!fs.existsSync(before)) continue; // Historical comparison is optional on a fresh CI clone.
    const uri=file=>`data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
    await gallery.setContent(`<body style="margin:0;background:#253e53;color:#f2e5c5;font:16px Georgia;display:flex;gap:8px;padding:6px"><div style="width:390px"><p style="height:20px;margin:6px">Before</p><img style="width:390px;height:844px;object-fit:contain" src="${uri(before)}"></div><div style="width:390px"><p style="height:20px;margin:6px">After</p><img style="width:390px;height:844px;object-fit:contain" src="${uri(after)}"></div></body>`);
    await gallery.locator('img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
    await gallery.screenshot({path:`${root}/comparison-${kind}.png`});
  }
  await gallery.close();
  assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
  proof.pass=true; fs.writeFileSync(`${root}/proof.json`,JSON.stringify(proof,null,2));
  console.log(`PASS poster art: ${checks.length} checks; phone layouts, render isolation, artwork decode, budgets, offline and fallback`);
} finally { await Promise.all(contexts.map(c=>c.close())); await browser.close(); await new Promise(resolve=>server.close(resolve)); }
