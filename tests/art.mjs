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
const hero = `data:image/webp;base64,${fs.readFileSync('src/assets/cover.webp').toString('base64')}`;
for(const name of ['cover','homecoming','landmarks','terraces']) {
  assert.ok(html.includes(fs.readFileSync(`src/assets/${name}.webp`).toString('base64')), name+' is embedded');
}
let degraded = html.replace(landscape,'data:image/webp;base64,AAAA').replace(hero,'data:image/webp;base64,AAAA');
for(const name of ['player','chimp']) degraded=degraded.replace(`data:image/webp;base64,${fs.readFileSync(`src/assets/${name}-poses.webp`).toString('base64')}`,'data:image/webp;base64,AAAA');
for(const name of ['homecoming','landmarks','terraces']) degraded=degraded.replace(`data:image/webp;base64,${fs.readFileSync(`src/assets/${name}.webp`).toString('base64')}`,'data:image/webp;base64,AAAA');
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
async function session(width=390,height=844,deviceScaleFactor=1,mobile=true) {
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor,isMobile:mobile,hasTouch:mobile});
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
  await page.waitForFunction(()=>document.documentElement.dataset.artState!=='loading',null,{polling:50});
  const actual=await page.evaluate(()=>({state:document.documentElement.dataset.artState,failures:CR.game.renderer.art?.failures}));
  assert.equal(actual.state,state,JSON.stringify(actual));
  await page.evaluate(()=>CR.game.render());
}
try {
  const {page}=await session();
  await page.goto(`${base}/?dev=1&clicky=0`); await ready(page);
  await page.locator('#primaryBtn').tap();
  await page.evaluate(()=>CR.game.render());
  await page.screenshot({path:`${root}/standard-390.png`});
  const surfaces=await page.evaluate(()=>[...document.querySelectorAll('.sfhs-mobile-control.control')].map(el=>{
    const style=getComputedStyle(el);
    return {color:style.backgroundColor,radius:parseFloat(style.borderTopLeftRadius)};
  }));
  check(surfaces.length===4 && new Set(surfaces.map(s=>s.color)).size===3 && surfaces.every(s=>s.radius<20),'standard controls retain the distinct movement, CAN and JUMP artwork');
  for (const [width,height] of [[320,568],[390,844],[412,915],[960,900]]) {
    await page.setViewportSize({width,height});
    await page.goto(`${base}/?dev=1`);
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
    check((await page.evaluate(()=>new Set([...document.querySelectorAll('.sfhs-mobile-control.control')].map(el=>getComputedStyle(el,'::after').backgroundColor)).size))===3,`${width}: clicky faces preserve distinct action colors`);
    await page.screenshot({path:`${root}/menu-${width}.png`});
    await page.locator('#primaryBtn').click();
    await page.evaluate(()=>CR.game.render());
    await page.screenshot({path:`${root}/game-${width}.png`});
    check(await page.evaluate(()=>CR.runFullSelfCheck().pass),`${width}: artwork render does not mutate gameplay`);
    proof.viewports.push({width,height,...result});
  }
  const desktop=await session(1280,720,1,false);
  for (const [width,height] of [[1280,720],[960,900]]) {
    await desktop.page.setViewportSize({width,height});
    await desktop.page.goto(`${base}/?dev=1`); await ready(desktop.page);
    await desktop.page.locator('#primaryBtn').click();
    await desktop.page.evaluate(()=>CR.game.render());
    const layout=await desktop.page.evaluate(()=>{
      const board=document.getElementById('game').getBoundingClientRect();
      const title=document.getElementById('footerTitle');
      return {fine:matchMedia('(pointer:fine)').matches,aspect:board.width/board.height,
        center:board.x+board.width/2, titleFits:title.scrollWidth<=title.clientWidth};
    });
    check(layout.fine && Math.abs(layout.center-width/2)<1 && layout.aspect>.54 && layout.aspect<.62,`${width}: mouse display keeps a centered portrait board`);
    check(layout.titleFits,`${width}: desktop game title fits the board`);
    await desktop.page.screenshot({path:`${root}/desktop-${width}.png`});
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(`${base}/?dev=1`); await ready(page);
  await page.locator('#primaryBtn').click();
  for (const level of [1,2,3]) {
    await page.evaluate(n=> { CR.game.startLevel(n); CR.game.render(); },level);
    await page.screenshot({path:`${root}/level-${level}.png`});
  }
  const expectedPlayer = {
    carry:'carry', fill:'work', pour:'work', block:'block', 'walk-a':'walkA', 'walk-b':'walkB',
    'carry-a':'carryA', 'carry-b':'carryB', climb:'climb', 'climb-b':'climbB',
    'unladen-climb':'climbB', jump:'jump', 'carry-jump':'carryJump'
  };
  const poses = [...Object.keys(expectedPlayer),'chimp-windup','chimp-recover','bridge-warning','bridge-collapsed','snake-crushed','sunset'];
  for (const pose of poses) {
    await page.evaluate(mode=> {
      const game=CR.game; game.startLevel(3);
      const p=game.player;
      if (mode==='carry') { game.can.full=true; p.x=230; p.platform=3; p.y=game.surfaceY(3,p.x); }
      if (mode==='fill') { p.x=60; p.platform=5; p.y=game.surfaceY(5,60); game.can.fill=.55; game.canPress={time:.6,context:'fill'}; }
      if (mode==='pour') { game.can.full=true; p.x=60; p.platform=0; p.y=game.surfaceY(0,60); game.can.pour=.6; game.canPress={time:.6,context:'pour'}; }
      if (mode==='block') { p.x=220; p.platform=1; p.y=game.surfaceY(1,220); p.blocking=true; game.rocks.push({x:258,y:p.y-18,r:12,spin:.4}); }
      if (['walk-a','walk-b','carry-a','carry-b'].includes(mode)) {
        game.can.held=mode.startsWith('carry');
        p.x=225; p.platform=1; p.y=game.surfaceY(1,225); p.vx=120;
        p.step=mode.endsWith('-a') ? Math.PI/2 : Math.PI*1.5;
      }
      if (['climb','climb-b','unladen-climb'].includes(mode)) {
        game.can.held=mode!=='unladen-climb';
        p.x=420; p.y=225; p.climbing={}; p.grounded=false;
        p.step=mode==='climb' ? Math.PI/2 : Math.PI*1.5;
      }
      if (mode==='jump' || mode==='carry-jump') {
        game.can.held=mode==='carry-jump';
        p.x=145; p.platform=1; p.y=game.surfaceY(1,p.x);
        game.jump();
        for (let i=0;i<14;i++) game.update(1/60);
      }
      if (mode==='chimp-windup') { game.chimp.phase='windup'; game.chimp.timer=.12; }
      if (mode==='chimp-recover') { game.chimp.phase='recover'; game.chimp.timer=.25; }
      if (mode==='bridge-warning') { game.bridge.state='warning'; game.bridge.shake=.3; }
      if (mode==='bridge-collapsed') game.bridge.state='collapsed';
      if (mode==='snake-crushed') { game.snakes[0].squashed=true; game.can.held=false; game.can.full=true; game.can.platform=1; game.can.x=game.snakes[0].x; }
      if (mode==='sunset') { game.levelCans=2; game.tripProgress=.98; game.setScoreText(); }
      game.render();
    },pose);
    await page.screenshot({path:`${root}/${pose}.png`});
    check(await page.evaluate(()=>CR.runFullSelfCheck().pass),`${pose}: illustrated state renders without simulation writes`);
    if (expectedPlayer[pose]) {
      const draws=await page.evaluate(()=> {
        const game=CR.game, renderer=game.renderer;
        const ctx=document.createElement('canvas').getContext('2d');
        const layers=[];
        ctx.drawImage=(image,...args)=> {
          if (image===renderer.stamps.canEmpty || image===renderer.stamps.canFull) layers.push('jug');
          const match=Object.entries(renderer.art.playerFrames).find(([,f])=>
            image===f.image && args[0]===f.sx && args[1]===f.sy);
          if (match) layers.push(match[0]);
        };
        renderer.drawPlayer(ctx);
        return {layers, held:game.can.held};
      });
      const expected=draws.held ? ['jug',expectedPlayer[pose]] : [expectedPlayer[pose]];
      check(JSON.stringify(draws.layers)===JSON.stringify(expected),`${pose}: renderer draws ${expected.join(' then ')}`);
    }
  }
  const throwErrors=await page.evaluate(()=> {
    const game=CR.game, renderer=game.renderer;
    const ctx=document.createElement('canvas').getContext('2d');
    let center;
    ctx.drawImage=(image,x,y,w,h)=> {
      if (image===renderer.stamps.rock) center=ctx.getTransform().transformPoint({x:x+w/2,y:y+h/2});
    };
    game.startLevel(3);
    game.chimp.phase='windup'; game.chimp.timer=0;
    renderer.drawChimp(ctx);
    const held=center;
    game.updateChimp(1/60);
    renderer.drawRocks(ctx);
    const release=Math.hypot(held.x-center.x,held.y-center.y);
    const rock=game.rocks[0];
    while (rock.state==='thrown' && rock.t<.5) game.updateRocks(1/60);
    renderer.drawRocks(ctx);
    const flight=Math.hypot(rock.x-center.x,rock.y-center.y);
    while (rock.state==='thrown') game.updateRocks(1/60);
    renderer.drawRocks(ctx);
    return {release,flight,landing:Math.hypot(rock.x-center.x,rock.y-center.y),state:rock.state};
  });
  check(throwErrors.release<.01 && throwErrors.flight<.01 && throwErrors.landing<.01 &&
    throwErrors.state==='rolling','windup meets the first thrown frame and rock rejoins its real trajectory before landing');
  await page.evaluate(()=> { CR.game.pause(); CR.game.showOverlay('pause'); });
  await page.screenshot({path:`${root}/pause.png`});
  await page.evaluate(()=> { const game=CR.game; game.startLevel(1); game.elapsed=82.5; game.canSplits=[27,26,29.5]; game.levelCans=3; game.completeLevel(); });
  await page.waitForFunction(()=>CR.game.state==='singleComplete',null,{polling:50});
  await page.screenshot({path:`${root}/level-clear.png`});
  await page.evaluate(()=> {
    const game=CR.game;
    game.start();
    game.level=3; game.levelCans=3; game.score=9;
    game.levelResults=[{level:1,time:82.5},{level:2,time:88.2},{level:3,time:97.4}];
    game.totalTime=game.bestTotal=268.1;
    game.stats={rocks:28,snakes:5,retries:2};
    game.state='over'; game.render(); game.showOverlay('over');
  });
  check(await page.locator('#homecoming').isVisible(),'final results show the illustrated homecoming');
  await page.screenshot({path:`${root}/results.png`});
  await page.goto(base); await page.waitForFunction(()=>document.documentElement.dataset.artState==='ready',null,{polling:50});
  await page.screenshot({path:`${root}/release-menu-390.png`});
  await page.setViewportSize({width:320,height:568});
  await page.screenshot({path:`${root}/release-menu-320.png`});
  await page.locator('#secondaryBtn').click();
  await page.screenshot({path:`${root}/help.png`});
  check(await page.locator('#secondaryBtn').getAttribute('aria-expanded')==='true','illustrated help keeps its accessible disclosure state');
  for (const channel of ['music','effects']) {
    const slider=page.locator('#'+channel+'VolumeSlider');
    await slider.scrollIntoViewIfNeeded();
    const box=await slider.boundingBox();
    check(box && box.height>=44 && box.width>=120 && box.y>=0 && box.y+box.height<=568,channel+' slider remains reachable with a 44-pixel touch target');
  }
  const playingPage=await session(390,844,2.5);
  await playingPage.page.addInitScript(() => {
    const read = CanvasRenderingContext2D.prototype.getImageData;
    window.artPixelReads = 0;
    CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      window.artPixelReads++;
      return read.apply(this, args);
    };
  });
  await playingPage.page.goto(`${base}/?dev=1`); await ready(playingPage.page);
  await playingPage.page.locator('#primaryBtn').click();
  await playingPage.page.evaluate(()=>CR.game.render());
  await playingPage.page.screenshot({path:`${root}/game-390-dpr2.5.png`});
  const measurements=await playingPage.page.evaluate(()=> {
    const game=CR.game, stamps=game.renderer.stamps;
    const art=game.renderer.art;
    const frames=[...Object.values(art.playerFrames),...Object.values(art.chimpFrames)];
    const startupPixelReads = window.artPixelReads;
    const sheets = [...new Set(frames.map(frame => frame.image))];
    const scratch = document.createElement('canvas');
    const read = scratch.getContext('2d', { willReadFrequently: true });
    const samples = frames.map(({image, sx, sy, sw, sh, y, height}) => {
      scratch.width = sw; scratch.height = sh;
      read.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
      const pixels = read.getImageData(0, 0, sw, sh).data;
      let bottom = -1, opaque = 0, clipped = false;
      for (let row = 0; row < sh; row++) for (let col = 0; col < sw; col++) {
        if (pixels[(row * sw + col) * 4 + 3] <= 16) continue;
        opaque++;
        bottom = row;
        if (!row || !col || row === sh - 1 || col === sw - 1) clipped = true;
      }
      const inside = sx >= 0 && sy >= 0 && sx + sw <= image.naturalWidth && sy + sh <= image.naturalHeight;
      return { intact: inside && !clipped && opaque > 100, footError: Math.abs(y + (bottom + 1) / sh * height) };
    });
    return {
      backgroundWidth: art.landscape.naturalWidth, backgroundHeight: art.landscape.naturalHeight,
      sceneryBytes: [art.landmarks,art.terraces].reduce((sum,image)=>sum+image.naturalWidth*image.naturalHeight*4,0),
      stampBytes: Object.values(stamps).reduce((sum, image) => sum + image.width * image.height * 4, 0),
      actorSheetBytes: sheets.reduce((sum, image) => sum + image.naturalWidth * image.naturalHeight * 4, 0),
      sheetSizes: sheets.map(image => [image.naturalWidth, image.naturalHeight]),
      sharedAtlasCount: sheets.filter(image => image instanceof HTMLImageElement).length,
      startupPixelReads, intact: samples.every(sample => sample.intact),
      playerFrames: Object.keys(art.playerFrames), chimpFrames: Object.keys(art.chimpFrames),
      maxFootError: Math.max(...samples.map(sample => sample.footError))
    };
  });
  const images=await page.evaluate(()=> [...document.images].map(i=>({width:i.naturalWidth,height:i.naturalHeight})));
  const backgroundBytes=measurements.backgroundWidth*measurements.backgroundHeight*4;
  const decodedBytes=images.reduce((sum,i)=>sum+i.width*i.height*4,backgroundBytes+measurements.sceneryBytes+measurements.stampBytes+measurements.actorSheetBytes);
  const playerPoseNames = ['idle','walkA','walkB','carry','carryA','carryB','work','block','climb','jump','carryJump','climbB'];
  const chimpPoseNames = ['idle','windup','recover'];
  check(measurements.playerFrames.length === playerPoseNames.length && playerPoseNames.every(name => measurements.playerFrames.includes(name)) &&
    measurements.chimpFrames.length === chimpPoseNames.length && chimpPoseNames.every(name => measurements.chimpFrames.includes(name)),
    'all twelve player and three chimp poses decode');
  check(measurements.sharedAtlasCount===2 && measurements.sheetSizes.length===2 && measurements.startupPixelReads===0,'poses share two atlas images and boot performs zero canvas pixel readbacks');
  check(measurements.intact,'each padded source rectangle contains a complete visible pose');
  check(measurements.maxFootError<1,'every packed pose preserves its authored foot baseline within one world unit');
  const embeddedBytes=[...html.matchAll(/data:image\/webp;base64,([A-Za-z0-9+/=]+)/g)].reduce((n,m)=>n+m[0].length,0)+fs.statSync('src/assets/title.svg').size;
  check(embeddedBytes<=2_000_000 && decodedBytes<16*1024*1024,'embedded and decoded artwork fit the phone asset budgets');
  const actorEncodedBytes = ['player','chimp'].reduce((bytes, actor) => bytes + fs.statSync(`src/assets/${actor}-poses.webp`).size, 0);
  check(actorEncodedBytes<350_000 && measurements.actorSheetBytes<2_700_000,'actor textures stay within the compact atlas download and decoded budgets');
  proof.budget={embeddedBytes,decodedBytes,actorEncodedBytes};
  proof.actors=measurements;

  // The actual downloaded-format artifact must contain and decode every image offline.
  const file=path.resolve(`${root}/offline.html`); fs.writeFileSync(file,html);
  const offline=await session(); await offline.context.setOffline(true);
  await offline.page.goto(pathToFileURL(file).href+'?dev=1'); await ready(offline.page);
  await offline.page.locator('#primaryBtn').click();
  check(await offline.page.evaluate(()=>CR.runFullSelfCheck().pass),'embedded artwork renders from an offline HTML file');
  const fallback=await session();
  await fallback.page.goto(`${base}/degraded?dev=1`); await ready(fallback.page,'degraded');
  check(!await fallback.page.locator('#posterHero').isVisible(),'failed banner decode hides the broken image while retaining the text title');
  await fallback.page.locator('#primaryBtn').click();
  check(await fallback.page.evaluate(()=>CR.runFullSelfCheck().pass && CR.game.state==='playing'),'failed scenery decode retains a playable fallback');
  check(await fallback.page.evaluate(()=>!CR.game.renderer.art.playerFrames&&!CR.game.renderer.art.chimpFrames),'corrupted actor sheets retain functional drawing fallbacks');
  const details=await playingPage.page.evaluate(()=> {
    const canvas=document.createElement('canvas');canvas.width=780;canvas.height=864;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#f2e5c5';ctx.fillRect(0,0,780,864);
    const game=CR.game,renderer=game.renderer;
    ctx.fillStyle='#253e53';ctx.font='bold 16px Georgia';ctx.textAlign='center';
    const poses=['Carrying','Jump','Loaded jump','Blocking','Climb — reach','Climb — pull','Chimp — idle','Chimp — windup','Chimp — release'];
    for(let i=0;i<poses.length;i++) {
      game.startLevel(3);const p=game.player;
      const row=Math.floor(i/3), x=130+(i%3)*260, y=262+row*280;
      ctx.fillText(poses[i],x,22+row*280);
      if(i===1 || i===2){p.grounded=false;game.can.held=i===2;}
      if(i===3)p.blocking=true;
      if(i===4 || i===5){p.climbing={};p.grounded=false;p.step=i===4 ? 1 : 4;}
      if(i===7){game.chimp.phase='windup';game.chimp.timer=.12;}
      if(i===8){game.chimp.phase='recover';game.chimp.timer=.25;}
      ctx.save();ctx.translate(x,y);ctx.scale(2.5,2.5);
      if(i<6){ctx.translate(-p.x,-p.y);renderer.drawPlayer(ctx);}
      else {ctx.translate(-420,-130);renderer.drawChimpPerch(ctx);renderer.drawChimp(ctx);}
      ctx.restore();
    }
    return canvas.toDataURL('image/png');
  });
  fs.writeFileSync(`${root}/actor-details.png`,Buffer.from(details.split(',')[1],'base64'));
  // Contact sheets are presentation artifacts; game verification above uses the HTTP release.
  const gallery=await browser.newPage({viewport:{width:800,height:890},deviceScaleFactor:1});
  const beforeGame='test-results/actors2/game-390.png';
  for (const [kind,before,after] of [['game',beforeGame,`${root}/game-390.png`],['menu','test-results/actors2/release-menu-390.png',`${root}/release-menu-390.png`]]) {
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
