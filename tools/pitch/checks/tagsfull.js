// The tag tool's speed test (PR1): the wall as it is, then with the visitor wall full (?tags=full), then full again with the tap
// the moment the bucket is ready, while wall stretches may still be on their way. For each: when the bucket is ready to tip,
// when the last wall stretch is on the graphics card, and the slowest frame from the tap through the whole walk.
// It tests what the tags add, against today's wall in the same run: fails when the full wall makes the bucket wait 0.3 s longer,
// has more frames over 50 ms or a slower worst frame (by more than one refresh at 60 Hz) than today's wall, or a time or the frames never show.
// The same for the visitors' wall (PR7): 40 approved stroke tags in the local store (tools/tags/local.mjs), painted from the store's answer, against today's empty wall.
// A hard 50 ms limit after the tap waits on the pour fix (plan F-pr1-3): the pour alone has slow frames, tags or not.
// On a laptop no load or event handler may hold one frame longer than 30 ms after the tap (Chrome's long-animation-frame record names it): a glow built in one go
// (11-25) held 51-66 ms at its wall on every load, yet showed as a slow frame only now and then, so the frame comparison passed or failed by chance.
// A phone's limits are proven on the S23.
// One frame of 50 ms (three refreshes) in an otherwise steady walk came and went on unrelated trees (12-01: 2 of about 10 runs on the desk):
// a case whose frames lose to today's wall is walked once more, beside a fresh walk of today's wall, and fails only when it loses again.
// A real slowdown is in every walk, so it fails both times.
async page => { const W = page.viewportSize().width, H = page.viewportSize().height, errs = [], res = { errs };
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
  const at = () => page.evaluate(() => ({ ready: +document.documentElement.dataset.readyAt || null, wall: +document.documentElement.dataset.wallAt || null }));
  const run = async (q, early, store) => {
    await page.goto('__URL__' + q);
    // the bucket fills in ~12 s since the start film (11-30): wait for it, not a fixed 1.2 s, or the early run measured the film's own work as "after the tap"
    await page.waitForFunction(([early, store]) => document.documentElement.dataset.readyAt && (early || document.documentElement.dataset.wallAt && (!store || document.documentElement.dataset.storeAt)), [early, store], { polling: early ? 20 : 250, timeout: 30000 }).catch(() => {});
    const before = await at();
    await page.evaluate(() => { const F = window.__F = [], L = window.__L = []; new PerformanceObserver(l => { for (const e of l.getEntries()) { for (const x of e.scripts) if (x.invokerType !== 'user-callback' && x.duration > 30) L.push(Math.round(x.duration) + ' ms (' + x.invoker + ')'); } }).observe({ type: 'long-animation-frame' }); let last = 0; (function f(now) { if (last) F.push(now - last); last = now; requestAnimationFrame(f); })(); });
    await tipBucket(page) /* wrap.mjs: once the bucket is full */;
    for (let i = 0; i < 40 && !(await page.evaluate(() => document.documentElement.style.overflow === '')); i++) await page.waitForTimeout(250);
    await page.waitForTimeout(1500);
    const go = sv => page.evaluate(sv => scrollTo(0, svY(sv)), sv);
    for (const sv of [60, 128, 300, 432, 540, 700, 910, 1180]) { await go(sv); await page.waitForTimeout(900); }
    const F = await page.evaluate(() => window.__F.slice(1)), L = await page.evaluate(() => window.__L), after = await at();
    const r = { ready: after.ready, wall: after.wall, frames: F.length, worst: Math.round(Math.max(...F)), over50: F.filter(v => v > 50).length, held: L };
    if (early) r.pendingAtTap = !before.wall;
    if (store) r.storeAt = +(await page.evaluate(() => document.documentElement.dataset.storeAt)) || null;
    return r;
  };
  await page.goto('__URL__'); await page.evaluate(() => fetch('/api/tags-local/reset', { method: 'POST' })); // each run starts with an empty store
  res.now = await run('');
  res.full = await run('&tags=full');
  res.fullEarlyTap = await run('&tags=full', true);
  await page.evaluate(() => fetch('/api/tags-local/seed?n=40', { method: 'POST' }));
  res.store = await run('', false, true);
  res.storeEarlyTap = await run('', true, true);
  const loses = (k, r, now) => { const e = []; // the frame comparison with today's wall
    if (!now.frames || !r.frames) return e;
    if (r.over50 > now.over50) e.push(k + ': ' + r.over50 + ' frames over 50 ms after the tap, today\'s wall ' + now.over50);
    if (r.worst > now.worst + 17) e.push(k + ': slowest frame ' + r.worst + ' ms, today\'s wall ' + now.worst + ' ms');
    return e; };
  const again = { full: ['&tags=full'], fullEarlyTap: ['&tags=full', true], store: ['', false, true], storeEarlyTap: ['', true, true] };
  for (const [k, r] of Object.entries({ now: res.now, full: res.full, fullEarlyTap: res.fullEarlyTap, store: res.store, storeEarlyTap: res.storeEarlyTap })) {
    if (!r.ready) errs.push(k + ': the bucket was never ready');
    if (!r.wall) errs.push(k + ': a wall stretch never arrived');
    if (k.startsWith('store') && !r.storeAt && !r.pendingAtTap) errs.push(k + ': the visitors\' tags never reached the wall');
    if (!r.frames) { errs.push(k + ': no frames recorded'); continue; }
    if (W >= 900 && r.held.length) errs.push(k + ': a script held one frame ' + r.held.join('; '));
    if (k === 'now' || !loses(k, r, res.now).length) continue;
    const [q, early, store] = again[k]; // the second sample: today's wall on an empty store, then this case on the store it had
    await page.evaluate(() => fetch('/api/tags-local/reset', { method: 'POST' }));
    const now2 = await run('');
    if (store) await page.evaluate(() => fetch('/api/tags-local/seed?n=40', { method: 'POST' }));
    const r2 = await run(q, early, store);
    (res.again = res.again || {})[k] = { first: { worst: r.worst, over50: r.over50, nowWorst: res.now.worst, nowOver50: res.now.over50 }, now: now2, [k]: r2 };
    errs.push(...loses(k + ' (walked twice)', r2, now2));
  }
  if (res.now.ready && res.full.ready && res.full.ready - res.now.ready >= 300) errs.push('the full visitor wall makes the bucket wait ' + (res.full.ready - res.now.ready) + ' ms longer');
  await page.evaluate(() => fetch('/api/tags-local/reset', { method: 'POST' }));
  return JSON.stringify(res); }
