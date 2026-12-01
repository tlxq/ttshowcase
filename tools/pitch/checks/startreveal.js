// The ring opens into the film (Tom 11-30, slice a): the visitor sees the dark ring first, never the film's still poster, and the film is moving by the time the ring has opened.
// A frame sampler runs from the page's first line: each frame it notes whether the earth (the film) is showing (no veil, or the veil's round hole is open) and whether the film has really drawn a picture (requestVideoFrameCallback).
// 11-30 the old start showed its poster frozen for seconds while the shaders warmed (no veil: the earth showed before the film's first drawn picture); this check fails on that.
// Also: the ring (dataset.ringAt, the page's clock) is on screen before the opening starts (the sampler's first open frame, the same clock); the film's clock moves within 200 ms after the opening ends (dataset.revealEnd); the ring is on screen at least ring-min seconds.
async page => { const errs = [], res = { errs }; page.on('pageerror', e => errs.push(String(e)));
  // the page comes with the site's real Content-Security-Policy (run.sh puts it in): the deployed start fell back to the old one when it stopped the film (11-30)
  await page.route(u => u.pathname.endsWith('/paint.html'), async r => { const resp = await r.fetch(); await r.fulfill({ response: resp, headers: { ...resp.headers(), 'content-security-policy': __CSP__ } }); });
  const refused = []; page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) refused.push(m.text().slice(0, 160)); });
  await page.addInitScript(() => { const S = window.__samp = { frames: 0, bad: 0, badAt: -1, drawn: 0, hooked: false, firstOpen: -1, moveAtOpen: -1, veilFirst: null, last: 0, gaps: [] };
    const hole = v => v ? (v.querySelector('.eHole') ? 1 : parseFloat(v.style.getPropertyValue('--hole')) || 0) : 1e9; // no veil = fully open
    const tick = now => { const v = document.getElementById('eVeil'), earth = document.getElementById('earth'), vid = document.getElementById('eVid'); S.frames++; if (vid && document.documentElement.dataset.revealEnd) { if (!S.endAt) { S.endAt = now; S.endCur = vid.currentTime; } else if (!S.afterAt && now - S.endAt >= 200) { S.afterAt = now; S.afterCur = vid.currentTime; S.ended = vid.ended; } } // read in the page itself: a slow desk's polling from outside came seconds late (the full run, 11-30) if (S.last && now - S.last > 60 && S.gaps.length < 40) S.gaps.push([Math.round(S.last), Math.round(now - S.last)]); S.last = now;
      if (S.veilFirst === null && document.body && document.getElementById('c')) S.veilFirst = !!v;
      if (vid && !S.hooked && vid.requestVideoFrameCallback) { S.hooked = true; const f = () => { S.drawn = S.drawn || Math.round(performance.now()); vid.requestVideoFrameCallback(f); }; vid.requestVideoFrameCallback(f); }
      const open = earth && getComputedStyle(earth).display !== 'none' && hole(v) > 0;
      if (open && S.firstOpen < 0) { S.firstOpen = Math.round(now); S.moveAtOpen = vid ? vid.currentTime : -1; }
      if (open && !document.documentElement.dataset.revealEnd && (!S.drawn || !vid || vid.paused || vid.readyState < 2)) { S.bad++; if (S.badAt < 0) S.badAt = Math.round(now); } // (until the opening ends: the film's last picture stands, paused, when it is over) the earth shows while the film has drawn nothing or is not playing: its still poster is on screen
      requestAnimationFrame(tick); };
    requestAnimationFrame(tick); });
  await page.goto('__URL__');
  const W = page.viewportSize().width < 800 ? 'phone' : 'desktop', shot = {}; // pictures to look at: the ring, then the opening half way
  for (let i = 0; i < 400 && !(await page.evaluate(() => document.documentElement.dataset.revealEnd)); i++) { await page.waitForTimeout(50);
    const st = await page.evaluate(() => ({ ring: !!document.getElementById('eRing'), hole: document.querySelector('.eHole') ? 1 : 0, shown: document.querySelector('#eRing .pct') ? document.querySelector('#eRing .pct').textContent : '' }));
    if (!shot.ring && parseInt(st.shown) >= 15) { shot.ring = 1; await page.screenshot({ path: '__SHOTS__pitch-' + W + '-ring.png' }); }
    if (!shot.open && st.hole) { shot.open = 1; await page.screenshot({ path: '__SHOTS__pitch-' + W + '-ring-open.png' }); } }
  const end = await page.evaluate(() => +document.documentElement.dataset.revealEnd || 0);
  res.t = await page.evaluate(() => { const d = document.documentElement.dataset, p = performance.getEntriesByType('paint').find(x => x.name === 'first-contentful-paint'); return { fcp: p ? Math.round(p.startTime) : 0, ring: +d.ringAt || 0, reveal: +d.introAt || 0, revealEnd: +d.revealEnd || 0, ready: +d.readyAt || 0, warmDone: +d.warmDone || 0, sideMs: d.sideMs || '', revealCost: d.revealCost || '', faceAt: +d.faceAt || 0 }; });
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!window.__samp.afterAt)); i++) await page.waitForTimeout(50);
  if (end) { const q = await page.evaluate(() => window.__samp); res.film = [q.endCur, q.afterCur]; if (!q.afterAt) errs.push('the page never reported the film 200 ms after the opening'); else if (!(q.afterCur > q.endCur)) errs.push('the film was not moving 200 ms after the ring had opened: ' + q.endCur + ' -> ' + q.afterCur + (q.ended ? ' (it had ended)' : '')); }
  // the bottom line shows only while something really loads (Tom 11-30): it is on screen while the queue (start and walk) still has files coming, says "walk loaded" briefly when it is done and fades away within about a second; it never sits at 99 or 100 %, never says "ready" before readyAt, never a finished step
  const plate = { n: 0, lingers: 0, blank: 0, early: 0, faded: 0, doneAt: 0, last: '' };
  for (let i = 0; i < 400; i++) { const p = await page.evaluate(() => ({ ready: !!document.documentElement.dataset.readyAt, t: (document.getElementById('eLoadT') || {}).textContent || '', o: +getComputedStyle(document.getElementById('eLoad') || document.body).opacity, done: !!window.LOADER && LOADER.complete(['start', 'walk']) }));
    if (p.ready) break; if (plate.n === 12) await page.screenshot({ path: '__SHOTS__pitch-' + W + '-bottom.png' }); plate.n++; const seen = p.o > 0.05 && !!p.t;
    if (p.done && !plate.doneAt) plate.doneAt = Date.now(); if (p.done && seen && Date.now() - plate.doneAt > 1600) plate.lingers++; if (!p.done && !seen) plate.blank++; if (p.done && !seen) plate.faded++;
    if (/bucket ready|Tip the bucket/.test(p.t)) plate.early++; if (seen) plate.last = p.t; await page.waitForTimeout(50); }
  res.plate = plate; if (plate.blank > 3) errs.push('the bottom line was missing for ' + plate.blank + ' of ' + plate.n + ' looks while files were still coming in'); if (plate.early) errs.push('the bottom line said the bucket was ready before it was full');
  if (plate.lingers) errs.push('the bottom line stayed on screen ' + plate.lingers + ' looks, over 1.6 s after everything was in: ' + plate.last); if (plate.doneAt && !plate.faded) errs.push('the bottom line never faded after everything was in');
  if (/compiling shaders|decoding/.test(plate.last)) errs.push('the bottom line showed a finished step as the current one: ' + plate.last); if (await page.evaluate(() => !!document.getElementById('eSkip') || /skip/i.test(document.body.innerText))) errs.push('"Tap to skip" is back');
  for (let i = 0; i < 400 && !(await page.evaluate(() => document.documentElement.dataset.readyAt)); i++) await page.waitForTimeout(50); // the bucket full: reported, not judged here (startbytes holds its time)
  Object.assign(res.t, await page.evaluate(() => { const d = document.documentElement.dataset; return { ready: +d.readyAt || 0, warmDone: +d.warmDone || 0, sideMs: d.sideMs || '', revealCost: d.revealCost || '', faceAt: +d.faceAt || 0 }; }));
  // the earth intro must still be running: no fall back to the old start (its photo, its plate stuck at 0 %)
  res.fell = await page.evaluate(() => ({ on: document.documentElement.classList.contains('earth-on'), vid: !!document.getElementById('eVid'), old: (document.getElementById('eLoadT') || {}).textContent || '' }));
  if (!res.fell.on || !res.fell.vid) errs.push('the earth intro fell back to the old start (html.earth-on gone, the film removed)');
  if (/Loading the wall/.test(res.fell.old)) errs.push('the old start\'s plate showed: ' + res.fell.old);
  if (refused.length) errs.push('the browser refused something the page asked for: ' + refused.join(' | '));
  const S = await page.evaluate(() => window.__samp); res.s = S;
  if (!S.veilFirst) errs.push('there was no dark layer in the page at its first frame');
  if (S.bad) errs.push('the film\'s still poster was on screen for ' + S.bad + ' frames, from ' + S.badAt + ' ms, before the film had drawn a picture');
  if (!end) errs.push('the ring never finished opening into the film (dataset.revealEnd)');
  else { if (!(res.t.ring > 0 && res.t.ring < S.firstOpen)) errs.push('the ring was not on screen before the film opened: ring ' + res.t.ring + ', open ' + S.firstOpen); if (!res.t.reveal) errs.push('the start did not say when the film opened (dataset.introAt)');
    if (!(S.moveAtOpen > 0)) errs.push('the film had not started when the ring began to open: its clock was ' + S.moveAtOpen);
    const min = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--front-intro-ring-min')) * 1000); if (S.firstOpen - res.t.ring < min - 60) errs.push('the ring was on screen for only ' + (S.firstOpen - res.t.ring) + ' ms, under its ' + min + ' ms'); }
  // the film is gone from the view by its own end (#178, verifier 12-01): the camera's clock had fallen behind the film on a busy page, so it ended still on screen and its last picture stood still; a second load blocks the page for half a second five times while the film plays (the long frames of a busy page) and reads the film's bottom edge on the frame it ends
  const p2 = await page.context().newPage(); await p2.setViewportSize(page.viewportSize());
  await p2.addInitScript(() => { const go = () => { const v = document.getElementById('eVid'); if (!v || !(v.currentTime > .3)) return requestAnimationFrame(go); let n = 0; const id = setInterval(() => { const t = performance.now(); while (performance.now() - t < 500); if (++n >= 5) clearInterval(id); }, 700); }; requestAnimationFrame(go); });
  p2.on('pageerror', e => errs.push(String(e))); await p2.goto('__URL__', { waitUntil: 'commit' });
  res.filmEnd = await p2.evaluate(() => new Promise(done => { const t0 = performance.now(), f = () => { const v = document.getElementById('eVid'); if (v && v.ended) done({ bottom: Math.round(v.getBoundingClientRect().bottom), h: innerHeight }); else if (performance.now() - t0 > 60000) done(null); else requestAnimationFrame(f); }; f(); })).catch(() => null);
  await p2.close();
  if (!res.filmEnd) errs.push('with the page blocked the film never ended within 60 s'); else if (res.filmEnd.bottom > 0) errs.push('the film was still on screen when it ended (its bottom ' + res.filmEnd.bottom + ' px down a ' + res.filmEnd.h + ' px screen, the page blocked 5 x 0.5 s): its last picture stands still');
  return JSON.stringify(res); }
