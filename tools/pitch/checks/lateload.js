// What loads after the tip (Track B): the street's two pictures and its hand sheet, the Toolbox's hand sheet, the workshop's and EDGE's paintings and the stencil frames are not asked for until the bucket has tipped, and no place shows before its
// pictures are in. On a slow line a visitor who tips and scrolls at once reaches each painting before its picture; the painting waits and comes up when it arrives
// (dataset.pops counts frames that drew a painting without its picture: 0). Everything late arrives (dataset.lateDone), the stencil among it.
async page => { const errs = [], res = { errs }; page.on('pageerror', e => errs.push(String(e))); const cons = []; page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') cons.push(m.text().slice(0, 140)); }); // DEBUG
  const LATE = 'street_\\d\\.webp|street_glyphs\\.webp|toolbox_glyphs\\.webp|toolbox_\\d\\.webp|site_(laptop|phone)\\.webp|stencil/s\\d+\\.webp';
  await page.goto('__URL__');
  for (let i = 0; i < 400 && !(await page.evaluate(() => document.documentElement.dataset.readyAt)); i++) await page.waitForTimeout(50);
  // 11-30 (Tom's loading design): the walk's walls (street_N, toolbox_N, site_*) are fetched through the start's queue while the bucket waits, behind the start's own files, so they are no longer "late"; they are drawn and sent to the graphics card only after the tip (LATE).
  // What still waits for the tip: the two hand sheets and the stencil frames.
  const AFTER_TIP = 'street_glyphs\\.webp|toolbox_glyphs\\.webp|stencil/s\\d+\\.webp';
  res.early = await page.evaluate(re => performance.getEntriesByType('resource').filter(r => new RegExp(re).test(r.name)).length, AFTER_TIP);
  if (res.early) errs.push(res.early + ' late pictures (the hand sheets, the stencil) were asked for before the bucket was ready');
  const cdp = await page.context().newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 120000, uploadThroughput: 100000 });
  const b = await page.evaluate(() => window.bucketAt()); await page.mouse.click(b.x, b.y);
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.documentElement.style.overflow === '')); i++) await page.waitForTimeout(250);
  const go = sv => page.evaluate(sv => scrollTo(0, svY(sv)), sv);
  for (const sv of [1050, 900, 700]) { await go(sv); await page.waitForTimeout(1500); } // straight down to EDGE and back up the walk, before the late pictures can be in
  res.before = await page.evaluate(() => ({ late: document.documentElement.dataset.lateDone || null, pops: +document.documentElement.dataset.pops || 0 }));
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  for (let i = 0; i < 160 && !(await page.evaluate(() => document.documentElement.dataset.lateDone)); i++) await page.waitForTimeout(250);
  for (const sv of [700, 800, 900, 960, 1050]) { await go(sv); await page.waitForTimeout(1500); }
  res.after = await page.evaluate(re => ({ late: document.documentElement.dataset.lateDone || null, pops: +document.documentElement.dataset.pops || 0, started: +document.documentElement.dataset.started || 0, asked: performance.getEntriesByType('resource').filter(r => new RegExp(re).test(r.name)).length }), LATE);
  res.dbg = await page.evaluate(() => Object.entries(window.__tc).filter(([k]) => k !== 'lateN').map(([k, v]) => k.replace('assets/', '') + ':' + (v.base && v.base.image ? 1 : 0)).join(' ')); // DEBUG
  res.cons = [...new Set(cons)].slice(0, 8); // DEBUG
  if (!res.after.late) errs.push('the late pictures never all arrived');
  if (res.after.pops) errs.push('a painting was drawn before its picture, ' + res.after.pops + ' frames');
  if (res.after.started < 6) errs.push('only ' + res.after.started + ' of the 6 late paintings came up'); // the street's two pictures, the 3 Toolbox walls' tiles (counted once each) and the building site's
  if (res.after.asked < 31) errs.push('only ' + res.after.asked + ' of the 31 late pictures were asked for'); // the street's 2 pictures and its hand sheet, the Toolbox's hand sheet, 4 Toolbox tiles, the building site's one painting (the laptop's or the phone's), 22 stencil frames
  return JSON.stringify(res); }
