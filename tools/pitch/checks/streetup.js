// The street is up when the scroll is free (verifier 11-30 on the live site: tip, scroll straight to the first street stop, and the wall was bare concrete for 2.0 to 2.6 s).
// A visitor tips the bucket as soon as it is ready and scrolls to the street's stop (sv 128) the moment the scroll opens. The painting's colour is read from the screen's own pixels
// (not from "picture in", which said 0 ms while the wall still showed bare: the fade had not started): the wall counts as up once its colour has come 80 % of the way from its lowest to what it settles at 5 s on.
// Up within 300 ms of the scroll opening passes.
async page => { const errs = [], res = { errs }; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('__URL__');
  for (let i = 0; i < 400 && !(await page.evaluate(() => document.documentElement.dataset.readyAt)); i++) await page.waitForTimeout(50);
  if (!(await page.evaluate(() => document.documentElement.dataset.readyAt))) { errs.push('the bucket was never ready (20 s)'); return JSON.stringify(res); }
  const b = await page.evaluate(() => window.bucketAt()); await page.mouse.click(b.x, b.y);
  for (let i = 0; i < 200 && !(await page.evaluate(() => document.documentElement.style.overflow === '')); i++) await page.waitForTimeout(25);
  if (await page.evaluate(() => document.documentElement.style.overflow !== '')) { errs.push('the scroll never opened after the tip (5 s)'); return JSON.stringify(res); }
  const free = Date.now(); await page.evaluate(() => scrollTo(0, svY(128)));
  // the piece's box on the screen, inside the screen (once the camera has followed the scroll)
  let box = null; for (let i = 0; i < 60 && !box; i++) box = await page.evaluate(() => { const p = window.plateTest.pictures().find(p => p.name === "epaRadar's production"); if (!p) return null;
    const x = Math.max(0, p.l), y = Math.max(0, p.t), w = Math.min(innerWidth, p.r) - x, h = Math.min(innerHeight, p.b) - y; return w > 20 && h > 20 ? { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) } : null; }) || (await page.waitForTimeout(25), null);
  if (!box) { errs.push("epaRadar's piece is not on the screen at the street's stop"); return JSON.stringify(res); }
  // colour: the mean of (max - min) over the box's pixels, 0 to 255 (bare concrete is grey, the painting is not)
  const colour = async () => { const png = (await page.screenshot({ clip: box })).toString('base64');
    return page.evaluate(async png => { const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode(); const c = document.createElement('canvas'), W = c.width = Math.min(240, im.width), H = c.height = Math.round(im.height * W / im.width), g = c.getContext('2d');
      g.drawImage(im, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); return s / (d.length / 4); }, png); };
  // the first look must come soon after the scroll opens, or a wall that is up would be timed late by the check itself
  const seen = []; while (Date.now() - free < 3500) seen.push([Date.now() - free, await colour()]);
  await page.waitForTimeout(1500); const settled = await colour(); res.settled = +settled.toFixed(1); res.first = +seen[0][1].toFixed(1); res.samples = seen.length; res.seen = seen.map(([t, c]) => t + ":" + c.toFixed(1)).join(" ");
  const low = Math.min(...seen.map(([, c]) => c)), up = seen.find(([, c]) => c >= settled - .2 * Math.max(settled - low, 8)); // bare concrete reads ~25, the painting ~35 (11-30); a wall up from the first look has no bare reading, so the range is at least 8
  res.upMs = up ? up[0] : null;
  if (seen[0][0] > 300) errs.push("the check's first look came ' + seen[0][0] + ' ms after the scroll opened: too late to time the wall");
  if (!up) errs.push('the street was still bare 3.5 s after the scroll opened');
  else if (up[0] > 300) errs.push('the street wall was bare for ' + up[0] + ' ms after the scroll opened (300 at most)');
  return JSON.stringify(res); }
