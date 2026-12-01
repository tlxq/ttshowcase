// What the bucket waits for (plan zesty-squishing-hippo, Track B): the bytes the page has fetched, and the ms it took, when the bucket is full and can be
// tipped (dataset.readyAt). Only the start set counts: the start wall and the street's own concrete. Everything else (the street's production, the workshop, EDGE, the stencil) loads after the tip.
// Two loads: on a fast line (bytes and ms), and on a phone's line (1 MB/s, 100 ms away, a CPU six times slower, nothing cached; slowMs, reported but not a gate: it moves with the desk's load, the bytes do not). The fast line's ms is mostly the
// bucket's own filling (about 2.2 s); the phone's line is where the bytes show. The limits are tools/walk/budget.json's "pitchStart" (desktop or phone), put in by run.sh.
// Bytes are as served by the plain server (no compression).
async page => { const errs = [], res = { errs }, B = __BUDGET__; page.on('pageerror', e => errs.push(String(e)));
  // With the intro on (html.earth-on), the visitor's first look is the intro's poster, not the full bucket: the ms are until the intro shows (dataset.introAt, same clock as readyAt),
  // and the bytes are what the page asked for before then (performance mark "intro"), counted once the bucket is full; what loads during the film (his 22 face frames) is not waited for. ?intro=old keeps the old measure.
  const measure = async () => { let ready = 0; for (let i = 0; i < 900 && !(ready = await page.evaluate(() => +document.documentElement.dataset.readyAt || 0)); i++) await page.waitForTimeout(50);
    const m = await page.evaluate(() => { const rs = performance.getEntriesByType('resource'), mk = performance.getEntriesByName('intro')[0], cut = mk ? mk.startTime : Infinity; let bytes = 0, later = 0, three = 0; const big = [], after = [];
      for (const r of rs) { const b = r.encodedBodySize || r.transferSize || 0, n = r.name.replace(/^.*\/(assets\/)?/, ''); if (/^three\.[0-9a-f]{10}\.js$/.test(n)) { three += b; continue; } /* the page's three.js (tools/pitch/three-bundle.mjs) is its own line: the limit for the rest is the one set before it was ours to serve */ if (r.startTime > cut) { later += b; after.push(n); continue; } bytes += b; big.push([b, n]); }
      big.sort((a, b) => b[0] - a[0]); return { three, intro: document.documentElement.classList.contains('earth-on') ? +document.documentElement.dataset.introAt || 0 : null, bytes, later, after: after.slice(0, 30), requests: rs.length, top: big.slice(0, 12).map(x => x[1] + ' ' + x[0]) }; });
    return { ready, first: m.intro === null ? ready : m.intro, ...m }; };
  await page.goto('__URL__');
  const fast = await measure(); res.bytes = fast.bytes; res.threeBytes = fast.three; res.laterBytes = fast.later; res.after = fast.after; res.requests = fast.requests; res.introMs = fast.intro; res.readyMs = fast.ready; res.top = fast.top;
  await page.reload(); const warm = await measure(); res.warmMs = warm.first; // the second visit: the start set is in the cache
  const cdp = await page.context().newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 1000000, uploadThroughput: 250000 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.goto('__URL__'); const slow = await measure(); res.slowMs = slow.ready; res.slowBytes = slow.bytes;
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const L = B[page.viewportSize().width < 800 ? 'phone' : 'desktop'];
  if (!fast.ready || !slow.ready) errs.push('the bucket was never ready');
  if (L && fast.bytes > L.bytes) errs.push((fast.intro === null ? 'the bucket waited for ' : 'the intro\'s first look waited for ') + fast.bytes + ' bytes, over the budget of ' + L.bytes);
  if (L && L.threeBytes && fast.three > L.threeBytes) errs.push('the page\'s three.js is ' + fast.three + ' bytes, over the budget of ' + L.threeBytes);
  if (fast.intro === 0 || warm.intro === 0) errs.push('the intro never said it was showing (dataset.introAt)');
  const what = fast.intro === null ? 'the bucket was ready' : 'the intro showed';
  if (L && fast.first > L.ms) errs.push(what + ' after ' + fast.first + ' ms, over the budget of ' + L.ms);
  if (L && warm.first > L.warmMs) errs.push('on a second visit ' + what + ' after ' + warm.first + ' ms, over the budget of ' + L.warmMs);
  if (slow.ready < 3000) errs.push('on a phone\'s line the bucket was ready after only ' + slow.ready + ' ms: it did not wait for the loading');
  return JSON.stringify(res); }
