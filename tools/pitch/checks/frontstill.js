// The front page with reduced motion: no errors, nothing waiting to draw (every note and blue word there at once),
// the signature count already at its number, the poster drawn once and then left alone, and no sideways scroll.
// The first screen's role line reads (WCAG 1.4.3: 4.5:1 against what is really behind it, measured on a picture of the page
// with the text hidden: the dark fade of the next section sat over it on 12-02), and on a laptop the work section's screens and
// words are laid side by side, no two over each other, none cut off at the edge, none a screen apart (12-02: stacked full-width, the phone over its laptop).
async page => { const W = page.viewportSize().width, errs = [], res = { errs };
  page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => { window.__drawn = 0; const clear = CanvasRenderingContext2D.prototype.clearRect; // the poster clears its whole canvas once per drawing
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, w, h) { if (x === 0 && y === 0 && this.canvas.classList.contains('code')) window.__drawn++; return clear.call(this, x, y, w, h); }; });
  await page.goto('__URL__'); await page.waitForTimeout(2500);
  res.waiting = await page.evaluate(() => document.querySelectorAll('.wait').length);
  if (res.waiting) errs.push(res.waiting + ' things wait to draw with reduced motion');
  res.count = await page.evaluate(() => [document.querySelector('.count .n')?.textContent, document.querySelector('.count .sr')?.textContent]);
  if (res.count[0] !== res.count[1]) errs.push('the signature count shows ' + res.count[0] + ', not ' + res.count[1]);
  const d0 = await page.evaluate(() => window.__drawn); await page.waitForTimeout(1000); res.redrawn = (await page.evaluate(() => window.__drawn)) - d0; // (11-26) the poster's loop woke for reduced motion too
  if (res.redrawn) errs.push('the poster drew ' + res.redrawn + ' more times in a second with reduced motion');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 1) errs.push('sideways scroll of ' + wide + ' px');
  // the role line against its real background: the pixels behind it (text hidden), the worst of them against the text's own colour
  { const parts = await page.evaluate(() => { const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      window.scrollTo(0, 0); const r = document.querySelector('.role'), b = r.getBoundingClientRect(), c = getComputedStyle(r).color.match(/[\d.]+/g).map(Number); r.style.visibility = 'hidden';
      return { x: Math.max(0, Math.floor(b.left)), y: Math.max(0, Math.floor(b.top)), w: Math.ceil(b.width), h: Math.ceil(b.height), text: lum(c) }; });
    await page.waitForTimeout(300);
    const png = (await page.screenshot({ clip: { x: parts.x, y: parts.y, width: parts.w, height: parts.h } })).toString('base64');
    await page.evaluate(() => { document.querySelector('.role').style.visibility = ''; });
    const shot = await page.context().newPage(); await shot.setContent('<canvas id=c></canvas>');
    const lows = await shot.evaluate(async b64 => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = document.getElementById('c'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data, f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; let lo = 1, hi = 0; for (let i = 0; i < d.length; i += 4) { const l = .2126 * f(d[i]) + .7152 * f(d[i + 1]) + .0722 * f(d[i + 2]); lo = Math.min(lo, l); hi = Math.max(hi, l); }
      return [lo, hi]; }, png);
    await shot.close();
    const worst = Math.min(...lows.map(l => (Math.max(l, parts.text) + .05) / (Math.min(l, parts.text) + .05))); res.roleContrast = +worst.toFixed(2);
    if (worst < 4.5) errs.push('the role line has ' + res.roleContrast + ':1 against what is behind it, needs 4.5:1 (something dark lies over the first screen)'); }
  // laptop: each project's screens and words sit side by side
  if (W > 640) { res.work = await page.evaluate(() => [...document.querySelectorAll('.work .proj')].map(p => { const vh = innerHeight, boxes = [...p.querySelectorAll(':scope > .film, :scope > .big, :scope > .tall, :scope > .small, :scope > .txt, :scope > .count')].map(e => { const b = e.getBoundingClientRect(); return { n: e.className.split(' ').slice(0, 2).join('.'), l: b.left, r: b.right, t: b.top, b: b.bottom }; }), over = [];
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], c = boxes[j]; if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1) over.push(a.n + ' over ' + c.n); }
      return { h: Math.round(p.getBoundingClientRect().height / vh * 100) / 100, over, cut: boxes.filter(x => x.l < -1 || x.r > innerWidth + 1).map(x => x.n) }; }));
    res.work.forEach((p, i) => { if (p.over.length) errs.push('project ' + (i + 1) + ': screens and words lie over each other with reduced motion: ' + p.over.join(', ')); if (p.cut.length) errs.push('project ' + (i + 1) + ': cut off at the edge with reduced motion: ' + p.cut.join(', ')); if (p.h > 1.5) errs.push('project ' + (i + 1) + ' is ' + p.h + ' screens high with reduced motion, more than 1.5 (empty dark between its parts)'); }); }
  return JSON.stringify(res); }
