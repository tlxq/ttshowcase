// The start on a slow load (Tom 11-25: the photo and the name showed unplaced, then jumped; the number counted down once):
// with a slow phone and network, the start layer never shows before it is placed round the bucket, never in the other screen's layout
// (11-25: the first frame measured the default camera and showed the phone's layout on a laptop), and its number only counts up.
// With the intro on (html.earth-on, 11-28) the old layer's picture, name and number are hidden. 11-30: the number is the film ring's real percent (#eRing .pct), which only counts up; the plate (#eLoadT) is empty until the go line, which it ends on; the name is painted in the scene.
async page => { const errs = [], res = { errs }; page.on('pageerror', e => errs.push(String(e)));
  const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 400000, uploadThroughput: 100000 });
  page.goto('__URL__').catch(() => {});
  let last = -1, unplaced = 0, wrong = 0, down = [], seen = 0, plate = new Set(), lines = new Set(), plates = new Set(), platePct = -1;
  for (let i = 0; i < (res.earth ? 220 : 120); i++) { await page.waitForTimeout(100); // the intro's film and fill are about 11 s of their own after its start-up, so it gets 22 s on the slow line (the old start 12 s)
    const s = await page.evaluate(() => { const st = document.querySelector('.start'), rp = document.querySelector('#eRing .pct'), cl = document.querySelector('#eRing .code'); if (!st && !rp) return null; const ld = document.getElementById('eLoadT') || { textContent: '' };
      if (rp || document.documentElement.classList.contains('earth-on')) { const m = rp && rp.textContent.match(/(\d+)\s*%/); return { earth: true, vis: true, placed: true, side: true, wide: true, num: m ? +m[1] : -1, txt: ld.textContent, line: cl ? cl.textContent : '', ready: !!document.documentElement.dataset.readyAt }; } const im = st.querySelector('img'), n = st.querySelector('.num');
      return { vis: getComputedStyle(st).visibility === 'visible' && getComputedStyle(st).display !== 'none', placed: !!im.style.height, side: st.querySelector('h2').style.textAlign === 'right', wide: innerWidth / innerHeight > 1, num: +n.textContent, ready: !!document.documentElement.dataset.readyAt }; }).catch(() => null);
    if (!s) continue; if (s.earth && s.num >= 30 && s.num < 100 && !res.shot) { res.shot = 1; await page.screenshot({ path: '__SHOTS__pitch-' + (page.viewportSize().width < 800 ? 'phone' : 'desktop') + '-ringload.png' }); } if (s.earth) res.earth = true; if (s.earth && s.txt) { const pm = s.txt.match(/(\d+) %$/); if (pm) { if (+pm[1] < platePct) down.push('plate ' + platePct + '->' + pm[1]); platePct = Math.max(platePct, +pm[1]); } else if (!/^(Tip the bucket to enter|bucket ready)$/.test(s.txt)) plate.add(s.txt); if (pm) plates.add(s.txt.replace(/\d+ %$/, '').replace(/\d+\u00a0+\/\u00a0*\d+/, 'N')); } if (s.earth && s.line) lines.add(s.line.replace(/\d+ \/ \d+ KB/, 'N / M KB')); if (s.earth && s.num < 0) { if (s.ready) break; continue; } if (s.vis) { seen++; if (!s.placed) unplaced++; if (s.side !== s.wide) wrong++; if (s.num < last) down.push(last + '->' + s.num); last = Math.max(last, s.num); } if (s.ready) break; }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  res.seen = seen; res.last = last;
  await page.waitForTimeout(1500);
  if (res.earth) { res.go = await page.evaluate(() => { const l = document.getElementById('eLoadT'); return l ? l.textContent : 'gone'; });
    if (!/Tip the bucket to enter|gone/.test(res.go)) errs.push('the plate did not end on the go line: ' + res.go);
    if (!seen) errs.push('the intro\'s ring never showed'); if (plate.size) errs.push('the plate said something that is not a step and a percent: ' + [...plate].join(' | ')); res.plates = [...plates]; if (platePct < 0) errs.push('the bottom line never showed'); if (res.plates.some(x => /Loading the wall/.test(x))) errs.push('the old faked plate is back'); res.lines = [...lines]; if (![...lines].some(l => /^fetching film\.mp4/.test(l))) errs.push('the ring never said what it was fetching: ' + res.lines.join(' | ')); if (down.length) errs.push('the number counted down: ' + down.join(', ')); return JSON.stringify(res); }
  // "portfolio" by the name (Tom 11-25): whole once the bucket is full, and clear of TOM, LARSSON and the line under them
  res.word = await page.evaluate(() => { const st = document.querySelector('.start'), w = st.querySelector('.word'), h = st.querySelector('h2'), rg = document.createRange(); rg.selectNodeContents(h.firstChild);
    const box = r => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }), hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 4;
    const W = box(w.getBoundingClientRect()), ins = { TOM: box(rg.getBoundingClientRect()), LARSSON: box(h.querySelector('span').getBoundingClientRect()), go: box(st.querySelector('.go').getBoundingClientRect()) };
    return { p: parseFloat(w.style.getPropertyValue('--p')), w: Math.round(W.r - W.l), hits: Object.keys(ins).filter(k => hit(W, ins[k])), onScreen: W.l >= 0 && W.t >= 0 && W.r <= innerWidth && W.b <= innerHeight }; });
  if (!(res.word.p >= 100)) errs.push('the word is not whole once the bucket is full: --p ' + res.word.p);
  if (res.word.w < 100) errs.push('the word is too small: ' + res.word.w + ' px');
  if (res.word.hits.length) errs.push('the word covers ' + res.word.hits.join(', '));
  if (!res.word.onScreen) errs.push('the word runs off the screen');
  if (!seen) errs.push('the start never showed');
  if (unplaced) errs.push('the start showed before it was placed, ' + unplaced + ' times');
  if (wrong) errs.push('the start showed in the other screen\'s layout, ' + wrong + ' times');
  if (down.length) errs.push('the number counted down: ' + down.join(', '));
  return JSON.stringify(res); }
