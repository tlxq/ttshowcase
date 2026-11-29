  // ---- The progress stripe (Tom 11-26; restyled 11-29, pick A): a soft sprayed line along the top of the screen that fills as you walk, running from the
  // front's blue into the start piece's purple and pink, with uneven short runs under it; the area's name sits under it as a black marker tag (a picture
  // made on the desk by Tom's image tool d1129-areanames.py, not in git, in Permanent Marker: Don read too slowly at this size). The walk's three areas (Tom 11-26): Side projects (epaRadar, raddavarfruberga), Toolbox (ttoolbox,
  // dot, tthermal), Client work (EDGE). The start wall and the end wall have no name (Tom 11-27: they are not an area of work); the stripe still fills there and a screen reader hears "Start" and "End". Its sizes and colours are tokens (--look-stripe*); a screen reader hears the area as the bar's value text.
  const STRIPE_AREAS = [["", 0, 0, "Start"], ["Side projects", 60, 128], ["Toolbox", 590, 700], ["Client work", 875, 1045], ["", 1058, 1180, "End"]]; // name (empty: none shown), where the area starts (sv: the projects at the wall the walk reaches at 60; Client work at the garage's back door, so it is named all the way to EDGE; the end from EDGE's last glance), its first stop, what a screen reader hears when it has no name
  const stripeNav = document.createElement("nav"); stripeNav.className = "stripe"; stripeNav.setAttribute("role", "progressbar"); stripeNav.setAttribute("aria-label", "Where you are in the walk");
  stripeNav.setAttribute("aria-valuemin", "0"); stripeNav.setAttribute("aria-valuemax", "100"); document.body.append(stripeNav);
  const stripeCanvas = document.createElement("canvas"); stripeCanvas.setAttribute("aria-hidden", "true"); stripeNav.append(stripeCanvas);
  const STRIPE_PIC = { "Side projects": ["side", 546], Toolbox: ["toolbox", 323], "Client work": ["client", 515] }; // file, width at 96 px tall: the box is known before the picture is in
  const stripeNames = STRIPE_AREAS.map(([n]) => { if (!n) return null; const s = document.createElement("span"), im = new Image(); s.setAttribute("aria-hidden", "true"); s.dataset.name = n;
    im.alt = ""; im.decoding = "async"; im.onload = () => { stripeLast = ""; }; /* its width places it: place again once it is in */ im.dataset.src = "assets/stripe/" + STRIPE_PIC[n][0] + ".webp"; im.width = STRIPE_PIC[n][1]; im.height = 96; s.append(im); stripeNav.append(s); return s; });
  let stripePics = false, stripeSeed = 7, stripeEdge = [], stripeDots = [], stripeRuns = [], stripeLast = "";
  const stripeTok = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  // The fill counts the whole page (Tom 11-29): the stretch above the start (the stencil head, the lamp pole, the visitors' wall) is the walk's first part,
  // so the bar is never empty while you walk; before, it counted from the start wall and stood at 0 over that whole stretch.
  const stripeWhere = () => { const max = document.documentElement.scrollHeight - innerHeight; if (max <= 0) return { f: 0, area: 0, at: STRIPE_AREAS.map(() => 0) };
    const fOf = sv => svY(sv) / max, f = cl(scrollY / max, 0, 1), at = STRIPE_AREAS.map(a => fOf(a[1]));
    let area = 0; at.forEach((s, i) => { if (f >= s - .002) area = i; }); return { f, area, at }; };
  // The line's edges, its overspray dots and its runs are laid out once per screen width along the whole screen, and each frame draws the ones the walk
  // has reached: so they stay where they are while the line grows.
  function stripeLay(W) { const r = () => (stripeSeed = (stripeSeed * 16807) % 2147483647) / 2147483647; stripeSeed = 7;
    stripeEdge = Array.from({ length: Math.ceil(W / 6) + 10 }, r);
    stripeDots = Array.from({ length: Math.ceil(W / 2.5) }, () => [r() * W, r() - .5, .2 + r() * .5]).sort((a, b) => a[0] - b[0]);
    stripeRuns = []; for (let dx = 30 + r() * 60; dx < W; dx += 60 + r() * 160) stripeRuns.push([dx, r() < .7 || dx < W * .15 ? 2 + r() * 5 : 10 + r() * 16, 1.6 + r() * 1.4]); } // uneven gaps, most runs short, a few long (none in the first stretch: a lone long one there read as a glitch)
  function stripePlace() { const { f, area, at } = stripeWhere(), W = innerWidth, H = stripeNav.offsetHeight, dpr = Math.min(2, devicePixelRatio || 1), c = stripeCanvas;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); stripeLay(W); stripeLast = ""; }
    const key = [f.toFixed(4), W, H, area].join(); if (key === stripeLast) return; stripeLast = key;
    const g = c.getContext("2d"), x = f * W, t = parseFloat(stripeTok("--look-stripe-line")) || 12, cy = t / 2 + 6, wob = (i, a) => (stripeEdge[i] - .5) * a;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); const soft = "filter" in g;
    g.fillStyle = stripeTok("--look-stripe-band"); g.filter = "blur(4px)"; if (soft) g.fillRect(0, cy - t / 2 - 2, W, t + 4); else g.fillRect(0, cy - t / 2, W, t);
    const paint = g.createLinearGradient(0, 0, W, 0); paint.addColorStop(0, stripeTok("--look-stripe-edge")); paint.addColorStop(.55, stripeTok("--look-stripe-mid")); paint.addColorStop(1, stripeTok("--look-stripe-end"));
    g.filter = "none"; g.fillStyle = paint; g.globalAlpha = parseFloat(stripeTok("--look-stripe-ghost")) || .3; g.fillRect(0, cy - 1.5, W, 3); g.globalAlpha = 1; // and a thin faint line in the same colours, so the bar shows on a dark wall too (Tom 11-29: it looked gone) // the way still to go: a faint dark mist the whole width
    if (x >= 1) { // the colour says how far you are: blue at the start, the piece's purple, its pink at the end
      g.fillStyle = paint; if (soft) { g.globalAlpha = .45; g.filter = "blur(5px)"; g.fillRect(0, cy - t / 2 - 3, x, t + 6); g.globalAlpha = 1; g.filter = "blur(1px)"; } // no canvas blur (Safari): no halo, a crisp core // the soft halo, then the core with a hand's wobble on both edges and a round end
      g.beginPath(); g.moveTo(0, cy - t / 2); for (let i = 0; i * 6 <= x; i++) g.lineTo(i * 6, cy - t / 2 + wob(i, 3)); g.lineTo(x, cy - t / 2 + 2);
      g.quadraticCurveTo(x + t * .4, cy, x, cy + t / 2 - 2); for (let i = Math.floor(x / 6); i >= 0; i--) g.lineTo(i * 6, cy + t / 2 + wob(i + 7, 3)); g.closePath(); g.fill(); g.filter = "none";
      for (const [px, dy, a] of stripeDots) { if (px > x) break; g.globalAlpha = a; g.beginPath(); g.arc(px, cy + dy * (t + 18), .8, 0, 7); g.fill(); } // round: square dots showed as pixels on a phone g.globalAlpha = 1;
      for (const [dx, L, w] of stripeRuns) { if (dx >= x - 8) break; const y = cy + t / 2 - 1; g.fillRect(dx - w / 2, y, w, L); g.beginPath(); g.arc(dx, y + L, w * .8, 0, 7); g.fill(); } }
    g.filter = "none"; const gap = parseFloat(stripeTok("--look-stripe-gap")) || 14;
    if (!stripePics && Math.abs(scrollY - upPx()) > 2) { stripePics = true; stripeNames.forEach(n => { if (n) n.firstChild.src = n.firstChild.dataset.src; }); } // the name pictures load once you move off the start (the intro parks there), not inside the intro's first look
    stripeNames.forEach((n, i) => { if (!n) return; n.style.left = Math.min(W - n.offsetWidth - gap, Math.max(gap, at[i] * W + 8)) + "px"; n.classList.toggle("on", i === area); });
    stripeNav.setAttribute("aria-valuenow", String(Math.round(f * 100))); const said = STRIPE_AREAS[area][3] || STRIPE_AREAS[area][0]; stripeNav.setAttribute("aria-valuetext", said); window.stripeTest = () => ({ f, area, name: STRIPE_AREAS[area][0], said }); }
