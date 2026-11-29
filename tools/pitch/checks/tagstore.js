// The tag store (PR7, Tom 11-18): a tag the visitor puts on the wall is also sent to the store, with nothing on screen about it.
// A send that fails (the store refuses once with 502) stays unsent and goes again on the next load; 429, 409 and 400 are never sent again. A refusal by the robot check (403 robot, and 403 origin the same way) stays unsent too, goes again on the next load, and has a line for the visitor. A spot someone else got first (409 spot-taken) is told, and the visitor picks another with the drawing kept.
// The store keeps every stroke with its own tool and colour. Another visitor (fresh storage) sees the tag on the wall only after it is approved
// (through its review link), and the visitor who made it never sees it twice. A waiting tag's spot turns the frame yellow, with its own words.
// Runs against the pitch's local store (tools/tags/local.mjs, through tools/serve.py); each run starts it empty.
async page => { const W = page.viewportSize().width, H = page.viewportSize().height, errs = [], res = { errs };
  page.on('console', m => { if (m.type() === 'error' && !/status of (400|403|409|429|502)\b/.test(m.text())) errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
  const api = (path, method) => page.evaluate(([p, m]) => fetch(p, { method: m || 'GET' }).then(r => r.json()), [path, method]);
  const state = () => page.evaluate(() => window.tagTest.state());
  const settle = async (want, ms) => { for (let i = 0; i < (ms || 50); i++) { const s = await state(); if (want(s)) return s; await page.waitForTimeout(100); } return state(); };
  const fresh = async () => { await page.evaluate(() => { try { localStorage.clear(); } catch (_) {} }); };
  const seedTag = (x, y) => page.evaluate(([x, y]) => localStorage.setItem('ttshowcase.tag', JSON.stringify({ v: 1, x, y, w: 2.4, h: 1.35, turn: 0, name: 'Kit', strokes: [
    { tool: 'skinny', col: '#2fa35a', seed: 11, pts: [100, 100, 0, .5, 200, 150, 40, .5, 300, 100, 80, .5], dr: [] },
    { tool: 'chisel', col: '#d42a2a', seed: 22, pts: [100, 300, 300, .5, 400, 300, 340, .5], dr: [[4, 200, 0]] }] })), [x, y]);
  const load = async () => { await page.reload(); await page.waitForTimeout(600); };
  const posts = async () => (await api('/api/tags-local/stats')).posts;
  await page.goto('__URL__'); await fresh(); await api('/api/tags-local/reset', 'POST'); await page.goto('__URL__');

  // 1. the first send fails (502): nothing shows, it stays unsent; the next load sends it again
  await seedTag(-12, 3); await api('/api/tags-local/fail?times=1&status=502', 'POST'); await load();
  res.failed = await settle(s => s.sent === 'x', 15); res.failedPosts = await posts(); res.failedRows = (await api('/api/tags-local/rows')).length;
  if (res.failed.sent || res.failedPosts !== 1 || res.failedRows) errs.push('a refused send was marked sent or stored: ' + JSON.stringify([res.failed.sent, res.failedPosts, res.failedRows]));
  if (!res.failed.shown || res.failed.leave) errs.push('while unsent the own tag must show as always, with no Leave your tag: ' + JSON.stringify(res.failed));
  await load(); res.sent = await settle(s => s.sent === 'yes', 50); const rows = await api('/api/tags-local/rows'); res.rows = rows.length;
  if (res.sent.sent !== 'yes' || rows.length !== 1 || res.sent.id !== rows[0].id) errs.push('the retry on the next load did not store the tag, or the id was not kept: ' + JSON.stringify([res.sent.sent, res.sent.id, rows.length]));
  res.tools = rows[0] && rows[0].strokes.map(s => s.tool + ' ' + s.col);
  if (JSON.stringify(res.tools) !== JSON.stringify(['skinny #2fa35a', 'chisel #d42a2a'])) errs.push('the store did not keep each stroke\'s own tool and colour: ' + JSON.stringify(res.tools));
  if (rows[0] && (rows[0].strokes[1].dr.length !== 1 || 'pen' in rows[0] || 'color' in rows[0])) errs.push('drips missing, or a tag-level pen or colour is stored');
  const mine = await page.evaluate(() => localStorage.getItem('ttshowcase.tag')), myDevice = await page.evaluate(() => localStorage.getItem('ttshowcase.device'));
  if (!/^[\w-]{16,64}$/.test(myDevice || '')) errs.push('the device id is missing or has the wrong shape: ' + myDevice);
  const before = await posts(); await load(); await page.waitForTimeout(800);
  if ((await posts()) !== before) errs.push('a tag that is in was sent again');

  // 2. 429, 409 and 400 are not tried again
  res.stop = {}; let spotX = -9;
  for (const code of [429, 409, 400]) { await fresh(); await seedTag(spotX += 1.5, 5); await api('/api/tags-local/fail?times=1&status=' + code, 'POST'); await load();
    const s = await settle(s => s.sent === 'stop', 30), n = await posts(); await load(); await page.waitForTimeout(800); const n2 = await posts(); res.stop[code] = [s.sent, n2 - n];
    if (s.sent !== 'stop' || n2 !== n) errs.push(code + ' was not final: ' + JSON.stringify([s.sent, n, n2])); }

  // 2a. a block (429 blocked): not final. The note says until when, nothing is sent again until then, and after that it goes again
  await fresh(); await seedTag(-4.5, 5); await api('/api/tags-local/fail?times=1&status=429&error=blocked', 'POST'); await load();
  await settle(s => s.sent === 'x', 20); { const n = await posts(); await load(); await page.waitForTimeout(800);
    const note = await page.evaluate(() => document.getElementById('tagNote').textContent), saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ttshowcase.tag')));
    res.blocked = { note, until: saved.blockedUntil, sent: saved.sent || null, again: (await posts()) - n };
    if (!/^Couldn't send your tag\. This device can't send tags until [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}\.$/.test(note) || !(saved.blockedUntil > Date.now()) || saved.sent || res.blocked.again) errs.push('a block must keep the tag unsent with a dated note and no new send: ' + JSON.stringify(res.blocked));
    await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('ttshowcase.tag')); o.blockedUntil = Date.now() - 1000; localStorage.setItem('ttshowcase.tag', JSON.stringify(o)); }); await api('/api/tags-local/fail?times=1&status=400', 'POST') /* nothing is stored by this send */; await load(); await page.waitForTimeout(800);
    if ((await posts()) !== n + 1) errs.push('after the block ended the tag was not sent again'); }

  // 2b. the robot check refuses (403 robot), or the send is refused for where it came from (403 origin): not stored, not final, the visitor's line is set in sentence case, and the next load sends again
  res.refused = {};
  for (const why of ['robot', 'origin']) { await fresh(); await seedTag(spotX += 1.5, 5); const rows0 = (await api('/api/tags-local/rows')).length; await api('/api/tags-local/fail?times=2&status=403&error=' + why, 'POST'); await load();
    const s = await settle(s => s.robot, 30), n = await posts(), [text, letters] = await page.evaluate(() => { const e = document.getElementById('tagNote'); return [e.textContent, getComputedStyle(e).textTransform]; }); await load(); const s2 = await settle(s => s.robot, 30), n2 = await posts();
    const got = res.refused[why] = { told: s.robot, sent: s.sent, text, letters, again: n2 - n, rows: (await api('/api/tags-local/rows')).length - rows0 };
    if (!s.robot || s.sent || !s2.robot || n2 !== n + 1 || got.rows) errs.push('a send refused with 403 ' + why + ' must stay unsent, be told and go again on the next load: ' + JSON.stringify(got));
    if (text !== "Couldn't send your tag. The browser check didn't pass. Reload the page to try again.") errs.push('the line for 403 ' + why + ' reads: ' + text);
    if (letters !== 'none') errs.push('the refused-send line must keep its sentence case, its text-transform is: ' + letters); }

  // 3. another visitor (fresh storage): the waiting tag is not on their wall, only after its review link is pressed; the maker never sees it twice
  await fresh(); await load(); await page.waitForTimeout(2500); res.waitingSeen = await page.evaluate(() => window.tagTest.store());
  if (res.waitingSeen) errs.push('a waiting tag was painted on another visitor\'s wall: ' + res.waitingSeen);
  const mails = await api('/api/tags-local/mails'), link = mails[0] && new URL(mails[0].link);
  if (!link) { errs.push('no review mail for the tag'); return JSON.stringify(res); }
  const approved = await page.evaluate(p => fetch(p + '&do=approve', { method: 'POST' }).then(r => r.status), link.pathname + link.search); res.approved = approved;
  await load(); for (let i = 0; i < 150 && !(await page.evaluate(() => document.documentElement.dataset.storeAt)); i++) await page.waitForTimeout(200);
  res.layer = await page.evaluate(() => ({ tags: window.tagTest.store(), layer: window.tagTest.layer(), at: document.documentElement.dataset.storeAt }));
  if (approved !== 200 || res.layer.tags !== '1' || !res.layer.at || !res.layer.layer || !res.layer.layer.shown) errs.push('the approved tag did not come up on another visitor\'s wall: ' + JSON.stringify([approved, res.layer]));
  await page.screenshot({ path: '__SHOTS__pitch-' + W + '-tagstore-other.png' });
  await page.evaluate(([t, d]) => { localStorage.setItem('ttshowcase.tag', t); localStorage.setItem('ttshowcase.device', d); }, [mine, myDevice]); await load(); await page.waitForTimeout(6000);
  res.own = await page.evaluate(() => ({ tags: window.tagTest.store(), shown: window.tagTest.state().shown, at: document.documentElement.dataset.storeAt || null }));
  if (res.own.tags || res.own.at || !res.own.shown) errs.push('the maker sees the tag twice (once from the store), or not from their own browser: ' + JSON.stringify(res.own));

  // 4. a waiting tag's spot: the frame turns yellow with its own words
  await fresh(); await page.goto('__URL__');
  await page.waitForTimeout(3500); await tipBucket(page) /* wrap.mjs: once the bucket is full */;
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.documentElement.style.overflow === '')); i++) await page.waitForTimeout(250);
  await page.evaluate(() => scrollTo(0, Math.round(visitY() + (svY(0) - visitY()) * .55))); await page.waitForTimeout(2500); // Leave your tag is the sticker on the street light's pole (the pole is in view here)
  let on = false; for (let i = 0; i < 60 && !on; i++) { on = await page.evaluate(() => document.getElementById('tagHot').style.display === 'block'); if (!on) await page.waitForTimeout(200); }
  if (!on) { errs.push('the morning form never showed, so the held spot was not tested'); return JSON.stringify(res); }
  const frame = () => page.evaluate(() => { const f = document.getElementById('pickFrame'); return { taken: f.classList.contains('taken'), mode: document.getElementById('pick').dataset.mode, hint: document.getElementById('pickHint').textContent, held: window.tagTest.held() }; });
  const toLeft = async () => {}; // the pole stays where it is
  await toLeft(); await page.click('#tagHot'); await page.waitForTimeout(2200);
  const free = await page.evaluate(() => window.pickTest.freeOnScreen()); if (!free) { errs.push('no free part of the wall on screen'); return JSON.stringify(res); }
  const at = await page.evaluate(([x, y]) => window.pickTest.worldAt(x, y), [free.x, free.y]);
  res.other = await page.evaluate(async ([x, y]) => (await fetch('/api/tags', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: '', device: 'other-device-' + Math.random().toString(16).slice(2), spot: { x: x + .13, y: y + .07, w: 2.4, h: 1.35, turn: 0 }, // off the page's 0.4 m grid: a free spot that touches its edge exactly is a coin toss
    strokes: [{ tool: 'fat', col: '#ff4f1a', seed: 5, pts: [100, 100, 0, .5, 300, 200, 50, .5], dr: [] }] }) })).status, at);
  if (res.other !== 200) errs.push('the other visitor\'s tag was not taken: ' + res.other);
  await page.click('#pickCancel'); await page.waitForTimeout(2000); await toLeft(); await page.click('#tagHot'); await page.waitForTimeout(2600);
  const held = await page.evaluate(() => window.pickTest.heldOnScreen()); if (!held) { errs.push('the waiting tag\'s spot was not told to the page'); return JSON.stringify(res); }
  await page.mouse.click(held.x, held.y); await page.waitForTimeout(500); res.held = await frame();
  if (res.held.mode !== '1' || !res.held.taken || res.held.hint !== 'Someone\'s tagging here. Pick another spot.') errs.push('a tap on a waiting tag\'s spot did not stay in the wide shot with a yellow frame and its words: ' + JSON.stringify(res.held));
  await page.screenshot({ path: '__SHOTS__pitch-' + W + '-tagstore-held.png' });
  const title = await page.evaluate(() => window.pickTest.clearOnScreen()); await page.mouse.click(title.x, title.y); await page.waitForTimeout(400); res.clear = await frame();
  if (!res.clear.taken || !/stays clear/.test(res.clear.hint)) errs.push('a kept-clear part lost its own words: ' + JSON.stringify(res.clear));
  const spot = await page.evaluate(() => window.pickTest.freeOnScreen()); res.freeTap = spot; await page.mouse.click(spot.x, spot.y); await page.waitForTimeout(1500); res.free = { ...(await state()), ...(await frame()) };
  if (res.free.stage !== 'draw') errs.push('a free part could not be tagged any more: ' + JSON.stringify(res.free));
  // 5. the spot went to someone else first (the store answers 409 spot-taken, for real: another device's tag is there): the tag is not shown as up and is not sent again; Leave your tag is back and
  // leads to the wide shot with one plain line and the drawing kept; a tap on a free part goes on drawing with it
  await api('/api/tags-local/reset', 'POST'); await fresh(); await seedTag(-12, 3); await load(); await settle(s => s.sent === 'yes', 50);
  await fresh(); await seedTag(-11.5, 3); await load(); res.lost = await settle(s => s.sent === 'taken', 50); const lostPosts = await posts();
  if (res.lost.sent !== 'taken' || !res.lost.lost || !res.lost.leave || res.lost.shown) errs.push('a tag whose spot was taken first must not show as up, and Leave your tag must be back: ' + JSON.stringify(res.lost));
  await load(); await page.waitForTimeout(800); if ((await posts()) !== lostPosts) errs.push('a tag whose spot was taken was sent again without a new spot');
  for (let i = 0; i < 80 && !(await page.evaluate(() => document.documentElement.dataset.readyAt)); i++) await page.waitForTimeout(250);
  { const b = await page.evaluate(() => window.bucketAt()); await page.mouse.click(b.x, b.y); }
  await page.waitForFunction(() => !!window.pickTest && document.documentElement.style.overflow === '', null, { timeout: 40000 });
  await page.evaluate(() => document.getElementById('leave').click()); await page.waitForTimeout(2500);
  res.lostPick = { ...(await state()), hint: await page.evaluate(() => document.getElementById('pickHint').textContent) };
  if (res.lostPick.stage !== 'move' || res.lostPick.strokes !== 2 || !/^Someone tagged that spot first\. Pick another spot\./.test(res.lostPick.hint)) errs.push('after a taken spot the wide shot must say so and keep the drawing: ' + JSON.stringify(res.lostPick));
  { const sp = await page.evaluate(() => window.pickTest.freeOnScreen()); await page.mouse.click(sp.x, sp.y); await page.waitForTimeout(1500); }
  res.lostMoved = await state();
  if (res.lostMoved.stage !== 'draw' || res.lostMoved.strokes !== 2 || !res.lostMoved.shown) errs.push('the drawing was not kept at the new spot: ' + JSON.stringify(res.lostMoved));

  // 6. names are no part of the wall pictures: a laptop pointer over a tag (a tap on a phone) opens a label with the name; the visitor's own tag also offers Take it down, asked first;
  // the link that takes the tag down later is shown once after the send, and works; taking down frees the device
  await api('/api/tags-local/reset', 'POST'); await fresh(); await seedTag(-12, 3); await page.goto('__URL__'); await page.waitForTimeout(3500); await tipBucket(page);
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.documentElement.style.overflow === '')); i++) await page.waitForTimeout(250);
  res.sent6 = await settle(s => s.sent === 'yes', 50); const ownId = res.sent6.id;
  res.link = await page.evaluate(() => window.nameTest.link());
  if (!ownId || !/\/api\/tags\?takedown=[0-9a-f-]{36}&sig=\S+$/.test(res.link || '')) errs.push('the take-down link was not shown after the send: ' + res.link);
  else { const g = await page.evaluate(p => fetch(p).then(async r => [r.status, await r.text()]), new URL(res.link).pathname + new URL(res.link).search); if (g[0] !== 200 || !/Delete tag/.test(g[1]) || !/Delete your tag\?/.test(g[1]) || (await api('/api/tags-local/rows')).length !== 1) errs.push('the take-down link page did not open, or opening it removed the tag: ' + g[0]); }
  await page.evaluate(() => document.getElementById('downClose').click());
  // a full wall: 30 more tags (named Seed n), then the page starts again; the own tag is the newest, so it is the one under the pointer
  await api('/api/tags-local/seed?n=30', 'POST'); const n0 = (await api('/api/tags-local/rows')).length;
  await page.goto('__URL__'); await page.waitForTimeout(3500); await tipBucket(page); for (let i = 0; i < 40 && !(await page.evaluate(() => document.documentElement.style.overflow === '')); i++) await page.waitForTimeout(250);
  await settle(s => s.shown, 30);
  await page.evaluate(() => scrollTo(0, Math.round(visitY() + (svY(0) - visitY()) * .55))); await page.waitForTimeout(2500);
  let c = await page.evaluate(id => window.nameTest.center(id), ownId);
  for (let y = 0; !c && y < 30; y++) { await page.evaluate(n => scrollTo(0, n * 300), y); await page.waitForTimeout(500); c = await page.evaluate(id => window.nameTest.center(id), ownId); }
  if (!c) { errs.push('the own tag was not on screen anywhere along the wall'); return JSON.stringify(res); }
  const lbl = () => page.evaluate(() => window.nameTest.label());
  if (!(await page.evaluate(() => window.nameTest.list())).includes('Kit')) errs.push('the hidden list of names lacks the tag\'s name');
  if (W > 700) { await page.mouse.move(c.x, c.y); await page.waitForTimeout(500); } else { await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(500); }
  res.label = await lbl(); await page.screenshot({ path: '__SHOTS__pitch-' + W + '-tagstore-name.png' });
  if (res.label.opacity !== 1 || !res.label.text.startsWith('Kit') || !res.label.buttons.includes('Delete tag')) errs.push('the pointer or tap over the own tag did not open its label with Delete tag: ' + JSON.stringify(res.label));
  if (W > 700) { await page.mouse.move(8, H - 8); await page.waitForTimeout(900); } else { await page.touchscreen.tap(8, H - 8); await page.waitForTimeout(500); }
  res.gone = await lbl(); if (res.gone.opacity !== 0) errs.push('the label stayed after the pointer left or a tap elsewhere: ' + JSON.stringify(res.gone));
  if ((await api('/api/tags-local/rows')).length !== n0) errs.push('a hover or a tap changed the store');
  if (W > 700) { await page.mouse.move(c.x, c.y); await page.waitForTimeout(500); } else { await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(500); }
  await page.evaluate(() => document.getElementById('nameDownB').click()); res.ask = await page.evaluate(() => window.nameTest.ask());
  if (!res.ask || res.ask.title !== 'Delete your tag?' || res.ask.line !== 'It comes off the wall and can\'t be put back.' || res.ask.buttons.join() !== 'Cancel,Delete tag' || res.ask.focus !== 'askNo') errs.push('Delete tag did not ask first with Cancel focused: ' + JSON.stringify(res.ask));
  const red = await page.evaluate(() => [getComputedStyle(document.getElementById('askGo')).color, getComputedStyle(document.getElementById('askNo')).color]); if (red[0] === red[1]) errs.push('the destructive button is not set apart from Cancel: ' + red);
  await page.screenshot({ path: '__SHOTS__pitch-' + W + '-tagstore-ask.png' });
  await page.evaluate(() => document.getElementById('askNo').click()); if ((await api('/api/tags-local/rows')).length !== n0 || await page.evaluate(() => window.nameTest.ask())) errs.push('Cancel deleted the tag or left the question');
  await page.evaluate(() => document.getElementById('nameDownB').click()); await page.evaluate(() => document.getElementById('askGo').click());
  for (let i = 0; i < 30 && (await api('/api/tags-local/rows')).length >= n0; i++) await page.waitForTimeout(150);
  res.down = await state();
  if ((await api('/api/tags-local/rows')).length !== n0 - 1 || res.down.saved || res.down.shown || !res.down.leave) errs.push('taking the tag down did not remove it, clear the saved tag and bring Leave your tag back: ' + JSON.stringify([res.down.saved, res.down.shown, res.down.leave]));
  return JSON.stringify(res); }
