// A late file that does not come (11-30): one stencil frame and the Toolbox's hand sheet are refused by the network. The page must go on without them: every other late file still arrives (dataset.lateDone is set, the failed ones counted as done),
// and no promise is left unhandled (a rejection before the tip, while only the queue holds the file, shows as a page error).
async page => { const errs = [], res = { errs }; page.on('pageerror', e => errs.push(String(e)));
  await page.route(/stencil\/s03\.webp|toolbox_glyphs\.webp/, r => r.abort());
  await page.goto('__URL__');
  for (let i = 0; i < 400 && !(await page.evaluate(() => document.documentElement.dataset.readyAt)); i++) await page.waitForTimeout(50);
  await page.waitForTimeout(2500); // the refused files fail (one more try, 400 ms later) while the bucket still waits: no one has asked them for anything yet
  const b = await page.evaluate(() => window.bucketAt()); await page.mouse.click(b.x, b.y);
  for (let i = 0; i < 160 && !(await page.evaluate(() => document.documentElement.dataset.lateDone)); i++) await page.waitForTimeout(250);
  res.late = await page.evaluate(() => document.documentElement.dataset.lateDone || null);
  if (!res.late) errs.push('the late files never all settled with two of them refused');
  return JSON.stringify(res); }
