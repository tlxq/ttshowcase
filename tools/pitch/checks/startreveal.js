// The ring opens into the film (Tom 11-30, slice a): the visitor sees the dark ring first, never the film's still poster, and the film is moving by the time the ring has opened.
// A frame sampler runs from the page's first line: each frame it notes whether the earth (the film) is showing (no veil, or the veil's round hole is open) and whether the film has really drawn a picture (requestVideoFrameCallback).
// 11-30 the old start showed its poster frozen for seconds while the shaders warmed (no veil: the earth showed before the film's first drawn picture); this check fails on that.
// Also: the ring (dataset.ringAt, the page's clock) is on screen before the opening starts (the sampler's first open frame, the same clock); the film's clock moves within 200 ms after the opening ends (dataset.revealEnd); the ring is on screen at least ring-min seconds.
async page => { const errs = [], res = { errs }; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript(() => { const S = window.__samp = { frames: 0, bad: 0, badAt: -1, drawn: 0, hooked: false, firstOpen: -1, moveAtOpen: -1, veilFirst: null, last: 0, gaps: [] };
    const hole = v => v ? parseFloat(v.style.getPropertyValue('--hole')) || 0 : 1e9; // no veil = fully open
    const tick = now => { const v = document.getElementById('eVeil'), earth = document.getElementById('earth'), vid = document.getElementById('eVid'); S.frames++; if (S.last && now - S.last > 60 && S.gaps.length < 40) S.gaps.push([Math.round(S.last), Math.round(now - S.last)]); S.last = now;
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
    const st = await page.evaluate(() => ({ ring: !!document.getElementById('eRing'), hole: parseFloat((document.getElementById('eVeil') || { style: { getPropertyValue: () => 0 } }).style.getPropertyValue('--hole')) || 0, shown: document.querySelector('#eRing .pct') ? document.querySelector('#eRing .pct').textContent : '' }));
    if (!shot.ring && parseInt(st.shown) >= 15) { shot.ring = 1; await page.screenshot({ path: '__SHOTS__pitch-' + W + '-ring.png' }); }
    if (!shot.open && st.hole > Math.min(page.viewportSize().width, page.viewportSize().height) * 0.3) { shot.open = 1; await page.screenshot({ path: '__SHOTS__pitch-' + W + '-ring-open.png' }); } }
  const end = await page.evaluate(() => +document.documentElement.dataset.revealEnd || 0);
  res.t = await page.evaluate(() => { const d = document.documentElement.dataset, p = performance.getEntriesByType('paint').find(x => x.name === 'first-contentful-paint'); return { fcp: p ? Math.round(p.startTime) : 0, ring: +d.ringAt || 0, reveal: +d.introAt || 0, revealEnd: +d.revealEnd || 0, ready: +d.readyAt || 0 }; });
  if (end) { const c0 = await page.evaluate(() => document.getElementById('eVid').currentTime); await page.waitForTimeout(200); const c1 = await page.evaluate(() => document.getElementById('eVid').currentTime); res.film = [c0, c1]; if (!(c1 > c0)) errs.push('the film was not moving 200 ms after the ring had opened: ' + c0 + ' -> ' + c1); }
  for (let i = 0; i < 400 && !(await page.evaluate(() => document.documentElement.dataset.readyAt)); i++) await page.waitForTimeout(50); // the bucket full: reported, not judged here (startbytes holds its time)
  res.t.ready = await page.evaluate(() => +document.documentElement.dataset.readyAt || 0);
  const S = await page.evaluate(() => window.__samp); res.s = S;
  if (!S.veilFirst) errs.push('there was no dark layer in the page at its first frame');
  if (S.bad) errs.push('the film\'s still poster was on screen for ' + S.bad + ' frames, from ' + S.badAt + ' ms, before the film had drawn a picture');
  if (!end) errs.push('the ring never finished opening into the film (dataset.revealEnd)');
  else { if (!(res.t.ring > 0 && res.t.ring < S.firstOpen)) errs.push('the ring was not on screen before the film opened: ring ' + res.t.ring + ', open ' + S.firstOpen); if (!res.t.reveal) errs.push('the start did not say when the film opened (dataset.introAt)');
    if (!(S.moveAtOpen > 0)) errs.push('the film had not started when the ring began to open: its clock was ' + S.moveAtOpen);
    const min = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--front-intro-ring-min')) * 1000); if (S.firstOpen - res.t.ring < min - 60) errs.push('the ring was on screen for only ' + (S.firstOpen - res.t.ring) + ' ms, under its ' + min + ' ms'); }
  return JSON.stringify(res); }
