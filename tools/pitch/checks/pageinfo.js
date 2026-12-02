// The walk's page info (go-live, Tom 12-01: it is ttdevs.com/showcase): its own title, description and address, the front's
// shared-link picture, its icons, and no noindex (src/head/head.ts holds the words; src/head/head.test.ts the same in the source).
async page => { const errs = [], res = { errs }; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('__URL__'); await page.waitForTimeout(500);
  res.info = await page.evaluate(() => { const m = s => document.querySelector(s)?.getAttribute('content') || document.querySelector(s)?.getAttribute('href') || null;
    return { title: document.title, description: m('meta[name="description"]'), ogTitle: m('meta[property="og:title"]'), ogUrl: m('meta[property="og:url"]'), canonical: m('link[rel="canonical"]'), robots: m('meta[name="robots"]'), ogImage: m('meta[property="og:image"]'), card: m('meta[name="twitter:card"]'), icon: m('link[rel="icon"]'), apple: m('link[rel="apple-touch-icon"]') }; });
  const i = res.info;
  if (i.title !== 'The walk \u00b7 Tom Larsson') errs.push('the title is "' + i.title + '", not the walk\'s own');
  if (!i.description || i.description.length < 100) errs.push('no description of 100 characters or more (LinkedIn wants it): ' + i.description);
  if (i.ogTitle !== i.title) errs.push('the shared-link title differs from the title');
  if (i.canonical !== 'https://ttdevs.com/showcase' || i.ogUrl !== i.canonical) errs.push('the walk does not name its own address: ' + JSON.stringify([i.canonical, i.ogUrl]));
  if (i.robots) errs.push('the walk says ' + i.robots + ': it is public now');
  if (!/^https:\/\/ttdevs\.com\/share\.jpg$/.test(i.ogImage || '')) errs.push('no shared-link picture: ' + i.ogImage);
  if (i.card !== 'summary_large_image') errs.push('no large link card');
  if (!i.icon || !i.apple) errs.push('an icon is missing: ' + JSON.stringify([i.icon, i.apple]));
  return JSON.stringify(res); }
