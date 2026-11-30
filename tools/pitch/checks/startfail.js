// A start asset that does not come must not stall the start (review of PR #168): the sky (env.jpg) and one wall texture answer 404, and the start still reaches "Tip the bucket to enter" with the earth intro running (no fall back to the old start),
// the bottom line never held at a percent below its end for ever, and the bucket can be tipped. Each is tried twice (one retry), so the check also counts that.
async page => { const errs = [], res = { errs }, asked = {}; page.on('pageerror', e => errs.push(String(e)));
  await page.route(u => /\/assets\/(env\.jpg|wall4_diff\.jpg)$/.test(u.pathname), r => { const n = r.request().url().split('/').pop(); asked[n] = (asked[n] || 0) + 1; return r.fulfill({ status: 404, body: 'gone' }); });
  await page.goto('__URL__', { waitUntil: 'commit' });
  let ready = 0, go = '', on = false;
  for (let i = 0; i < 700 && !ready; i++) { await page.waitForTimeout(50); const s = await page.evaluate(() => ({ r: +document.documentElement.dataset.readyAt || 0, on: document.documentElement.classList.contains('earth-on') })).catch(() => null); if (s) { ready = s.r; on = s.on; } }
  await page.waitForTimeout(1200);
  const s = await page.evaluate(() => ({ t: (document.getElementById('eLoadT') || {}).textContent || '', on: document.documentElement.classList.contains('earth-on'), vid: !!document.getElementById('eVid') })).catch(() => ({ t: '', on: false, vid: false }));
  res.ready = ready; res.go = s.t; res.asked = asked;
  if (!ready) errs.push('the start never became ready with the sky and a wall texture missing (readyAt)');
  if (!s.on || !s.vid) errs.push('the earth intro fell back to the old start when an asset was missing');
  if (ready && s.t !== 'Tip the bucket to enter') errs.push('the go line did not show with assets missing: ' + s.t);
  if (!(asked['env.jpg'] >= 2) || !(asked['wall4_diff.jpg'] >= 2)) errs.push('a failed file was not tried a second time: ' + JSON.stringify(asked));
  return JSON.stringify(res); }
