// S-2: the front's poster (the canvas of lettered cells) draws every frame on a fast device, nothing while it is off screen,
// and 30 a second on a slow one. "Slow" is measured (pitch/pace.js), so the slow case is made here with the browser's own CPU
// slowdown (6x, then 12x and 20x if the poster is so light that it still keeps up), not by a flag. Draws are counted as the canvas's full clear, which the poster does once per drawing.
// The unit side (when a device counts as slow, how often a slow one draws) is tools/pitch/pace.test.mjs.
// Quiet load (Lighthouse found the main thread busy for good, 12-01): the WebGL layers of the later moments (the washes, the specks) are
// made when they are near or the visitor first scrolls, not at load; the first screen's 3D photo is made at load. Here the later two don't
// exist on the idle first screen and do once the page has been scrolled.
async page => { const errs = [], res = { errs };
  page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.addInitScript(() => { window.__gl = []; const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) { if (/^webgl/.test(t)) window.__gl.push(this.className); return get.call(this, t, ...a); }; });
  await page.addInitScript(() => { window.__drawn = 0; const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, w, h) { if (x === 0 && y === 0 && w === this.canvas.width && this.canvas.classList.contains('code')) window.__drawn++; return clear.call(this, x, y, w, h); }; });
  // The desk's own load must not read as the page's fault: the page's own frame gaps are recorded from the start, and the busiest 60 frames
  // after the first 2.5 s are worked out with pitch/pace.js's own rule (mean gap over 25 ms = slow). If the desk itself was that busy while the
  // fast device was judged, the fast-device verdicts say "desk too busy to judge" and not "slow".
  await page.addInitScript(() => { const gaps = []; let last = 0; window.__gaps = gaps; (function f(t) { if (last && t > 2500 && t - last <= 250) gaps.push(t - last); last = t; requestAnimationFrame(f); })(0); });
  const busiest = () => page.evaluate(() => { const g = window.__gaps; let worst = 0; for (let i = 0; i + 60 <= g.length; i++) worst = Math.max(worst, g.slice(i, i + 60).reduce((a, b) => a + b, 0) / 60); return Math.round(worst * 10) / 10; });
  const rate = async ms => { const a = await page.evaluate(() => window.__drawn); await page.waitForTimeout(ms); return Math.round(((await page.evaluate(() => window.__drawn)) - a) / (ms / 1000)); };
  const slow = () => page.evaluate(() => document.documentElement.dataset.posterSlow === '1');
  await page.goto('__URL__'); await page.waitForTimeout(4000); // past the load: the first 2.5 s are not counted as the device's speed
  res.glAtLoad = await page.evaluate(() => window.__gl.join(' '));
  if (!res.glAtLoad.split(' ').includes('gl')) errs.push('the first screen\'s 3D photo was not made at load');
  for (const c of ['wash', 'specks']) if (res.glAtLoad.split(' ').includes(c)) errs.push('the ' + c + ' WebGL layer was made at load, before anything needed it');
  res.fast = await rate(2000); res.fastFlag = await slow();
  res.busiestGap = await busiest(); const busy = res.busiestGap > 25;
  if (busy) errs.push('desk too busy to judge: the page\'s own frames ran ' + res.busiestGap + ' ms apart on average over 60 frames with nothing slowed down (over 25 is slow). Run this check alone, on a quiet desk');
  if (res.fast < 40 && !busy) errs.push('the poster draws ' + res.fast + ' a second on a fast device, not about 60');
  if (res.fastFlag && !busy) errs.push('a fast device was taken for a slow one');
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(800);
  res.glAfterScroll = await page.evaluate(() => window.__gl.join(' '));
  for (const c of ['gl', 'wash', 'specks']) if (!res.glAfterScroll.split(' ').includes(c)) errs.push('the ' + c + ' WebGL layer was not made after the page was scrolled');
  res.off = await rate(1500);
  if (res.off > 0) errs.push('the poster drew ' + res.off + ' a second with the hero off screen');
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(800);
  res.back = await rate(1000);
  if (res.back < 40 && !busy) errs.push('the poster did not start again when it came back (' + res.back + ' a second)');
  // The poster now draws only round its window, so on a laptop it keeps up even at 6x: the slowdown goes up until the page itself says slow.
  const cdp = await page.context().newCDPSession(page);
  for (const slowdown of [6, 12, 20]) {
    res.slowdown = slowdown; await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
    await page.waitForTimeout(6000); // enough frames to know
    res.slowFlag = await slow(); if (res.slowFlag) break;
  }
  res.slow = await rate(2000);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (!res.slowFlag) errs.push('a device with ' + res.slowdown + 'x slower CPU was not taken for slow');
  if (res.slow > 33) errs.push('the poster draws ' + res.slow + ' a second on a slow device, over 30');
  if (res.slow < 5) errs.push('the poster hardly draws on a slow device (' + res.slow + ' a second)');
  return JSON.stringify(res); }
