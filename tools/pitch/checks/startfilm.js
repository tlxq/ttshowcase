// A film that hangs must not leave the visitor without a start (review of PR #168): its request never answers; after the film's timeout (--front-intro-film-timeout) the dark layer goes, the textures are fetched anyway, and the old start
// comes up and can be tipped.
async page => { const errs = [], res = { errs }; page.on('pageerror', e => errs.push(String(e)));
  await page.route(u => /\/intro\/film\.mp4$/.test(u.pathname), () => {}); // never answered
  await page.goto('__URL__', { waitUntil: 'commit' });
  let ready = 0, veil = true;
  for (let i = 0; i < 900 && !ready; i++) { await page.waitForTimeout(50); const s = await page.evaluate(() => ({ r: +document.documentElement.dataset.readyAt || 0, veil: !!document.getElementById('eVeil') })).catch(() => null); if (s) { ready = s.r; veil = s.veil; } }
  res.ready = ready; res.veil = veil;
  if (!ready) errs.push('with the film never answering the start never became ready'); if (veil) errs.push('the dark layer was still there');
  return JSON.stringify(res); }
