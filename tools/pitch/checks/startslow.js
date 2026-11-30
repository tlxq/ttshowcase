// The bottom line on a slow line (Tom 11-30): it runs the whole way down the earth into the bucket while files are really still coming in: on screen from the opening to the bucket, its percent only counting up, naming a real file with its KB, and
// still loading (not "walk loaded") when the bucket is full. A throttled line (100 KB/s, 100 ms away): the start's 3 MB take about thirty seconds and the walk's walls go on after them, so even when a loaded desk slows the story's own clock (the full run, 11-30) the walk is still coming in when the bucket is full.
async page => { const errs = [], res = { errs }; page.on('pageerror', e => errs.push(String(e)));
  const cdp = await page.context().newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 100000, uploadThroughput: 100000 });
  await page.goto('__URL__', { waitUntil: 'commit' }); // not the load event: on the slow line it comes late
  let opened = false, n = 0, blank = 0, down = [], last = 0, lastText = '', files = new Set(), ready = false;
  for (let i = 0; i < 2600 && !ready; i++) { await page.waitForTimeout(50);
    const p = await page.evaluate(() => ({ ready: !!document.documentElement.dataset.readyAt, open: !!document.documentElement.dataset.revealEnd, t: (document.getElementById('eLoadT') || {}).textContent || '', o: +getComputedStyle(document.getElementById('eLoad') || document.body).opacity })).catch(e => { return null; });
    if (!p) continue; if (p.ready) { ready = true; break; } if (p.open) opened = true; if (!opened) continue; n++;
    if (!p.t || p.o < 0.5) blank++; const m = p.t.match(/(\d+) %$/); if (m) { if (+m[1] < last) down.push(last + '->' + m[1]); last = Math.max(last, +m[1]); } const f = p.t.match(/(?:fetching|decoding) (\S+)/); if (f) files.add(f[1]); if (p.t) lastText = p.t; }
  res.dbg = await page.evaluate(() => ({ on: document.documentElement.classList.contains('earth-on'), veil: !!document.getElementById('eVeil'), ds: { ...document.documentElement.dataset }, vid: document.getElementById('eVid') && (document.getElementById('eVid').error ? document.getElementById('eVid').error.message : 'ok') })).catch(e => String(e));
  res.n = n; res.last = lastText; res.files = [...files];
  if (!ready) errs.push('the bucket was never full on the slow line'); if (!n) errs.push('the opening never finished on the slow line');
  if (blank > 3) errs.push('the bottom line was missing for ' + blank + ' of ' + n + ' looks on the way to the bucket'); if (down.length) errs.push('its percent counted down: ' + down.join(', '));
  if (/walk loaded/.test(lastText) || /(^| )100 %$/.test(lastText)) errs.push('the line was already done when the bucket came: ' + lastText); if (!/(fetching|decoding|loading|compiling) /.test(lastText)) errs.push('the line did not name a real step when the bucket came: ' + lastText);
  return JSON.stringify(res); }
