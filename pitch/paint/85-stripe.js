  // ---- The progress stripe (Tom 11-26, pick B; it replaced the 3px line and its blue dash): a sprayed stripe along the top of the screen that fills as you
  // walk, with the area's name stencilled under it. The walk's three areas (Tom 11-26): Side projects (epaRadar, raddavarfruberga), Toolbox (ttoolbox,
  // dot, tthermal), Client work (EDGE). The start wall and the end wall have no name (Tom 11-27: they are not an area of work); the stripe still fills there and a screen reader hears "Start" and "End". Its sizes and colours are tokens (--look-stripe*); a screen reader hears the area as the bar's value text.
  const STRIPE_AREAS = [["", 0, 0, "Start"], ["Side projects", 60, 128], ["Toolbox", 590, 700], ["Client work", 875, 1045], ["", 1058, 1180, "End"]]; // name (empty: none shown), where the area starts (sv: the projects at the wall the walk reaches at 60; Client work at the garage's back door, so it is named all the way to EDGE; the end from EDGE's last glance), its first stop, what a screen reader hears when it has no name
  const stripeNav = document.createElement("nav"); stripeNav.className = "stripe"; stripeNav.setAttribute("role", "progressbar"); stripeNav.setAttribute("aria-label", "Where you are in the walk");
  stripeNav.setAttribute("aria-valuemin", "0"); stripeNav.setAttribute("aria-valuemax", "100"); document.body.append(stripeNav);
  const stripeCanvas = document.createElement("canvas"); stripeCanvas.setAttribute("aria-hidden", "true"); stripeNav.append(stripeCanvas);
  // PITCH step 9 (11-29): ?stripe=a spray line in the piece's colours | b blue spray line | c a bar drawn like the piece's letters | d black marker line; 0 = master's band.
  // Extras: ?drip=1 a long drip where each area starts, ?throw=1 a small tlxq tag rides the stripe's tip, ?sprayon=1 the name sprays on when you reach its area.
  // In every new style the names are black marker tags (pictures from ~/.local/share/ttshowcase-images/tools/d1129-areanames.py; the screen reader keeps the text).
  const SQ = new URLSearchParams(location.search), STY = ["a", "b", "c", "d", "0"].includes(SQ.get("stripe")) ? SQ.get("stripe") : "a", S_DRIP = SQ.get("drip") === "1", S_THROW = SQ.get("throw") === "1", S_SPRAY = SQ.get("sprayon") === "1";
  const STRIPE_PIC = { "Side projects": "side", Toolbox: "toolbox", "Client work": "client" };
  if (STY !== "0") stripeNav.classList.add("tagged");
  const stripeNames = STRIPE_AREAS.map(([n]) => { if (!n) return null; const s = document.createElement("span"); s.setAttribute("aria-hidden", "true");
    if (STY === "0") s.textContent = n; else { const im = new Image(); im.alt = ""; im.src = "assets/stripe/" + STRIPE_PIC[n] + ".webp"; s.append(im); s.classList.add("pic"); }
    stripeNav.append(s); return s; });
  const stripeThrow = S_THROW && STY !== "0" ? Object.assign(new Image(), { alt: "", src: "assets/stripe/throw.webp", className: "throw" }) : null; if (stripeThrow) stripeNav.append(stripeThrow);
  let stripeArea = -1;
  let stripeSeed = 7, stripeEdge = [], stripeLast = "";
  const stripeTok = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const stripeWhere = () => { const max = document.documentElement.scrollHeight - innerHeight, park = upPx(); if (max <= park) return { f: 0, area: 0, at: STRIPE_AREAS.map(() => 0) };
    const fOf = sv => (svY(sv) - park) / (max - park), f = scrollY < park ? 0 : cl((scrollY - park) / (max - park), 0, 1), at = STRIPE_AREAS.map(a => fOf(a[1]));
    let area = 0; at.forEach((s, i) => { if (f >= s - .002) area = i; }); return { f, area, at }; };
  function stripePlace() { const { f, area, at } = stripeWhere(), W = innerWidth, H = stripeNav.offsetHeight, dpr = Math.min(2, devicePixelRatio || 1), c = stripeCanvas;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); stripeSeed = 7; stripeEdge = Array.from({ length: Math.ceil(W / 6) + 2 }, () => (stripeSeed = (stripeSeed * 16807) % 2147483647) / 2147483647); stripeLast = ""; }
    const key = [f.toFixed(4), W, H, area].join(); if (key === stripeLast) return; stripeLast = key;
    const g = c.getContext("2d"), x = f * W, band = 20; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; // the overspray under the stripe: the same dots every frame
    if (STY === "0") {
      g.fillStyle = stripeTok("--look-stripe-band"); g.fillRect(0, 0, W, band); g.fillStyle = stripeTok("--look-stripe-edge");
      g.beginPath(); g.moveTo(0, 0); for (let i = 0; i * 6 <= x; i++) g.lineTo(i * 6, band - 3 - stripeEdge[i] * 5); g.lineTo(x, band - 6); g.lineTo(x, 0); g.closePath(); g.fill();
      for (let i = 0; i < x / 3; i++) { const px = rnd() * x, py = band + 2 + rnd() * 8; g.globalAlpha = .25 + rnd() * .5; g.fillRect(px, py, 1.4, 1.4); } g.globalAlpha = 1;
    } else stripeDraw(g, x, W, at, rnd);
    const gap = parseFloat(stripeTok("--look-stripe-gap")) || 14;
    stripeNames.forEach((n, i) => { if (!n) return; n.style.left = Math.min(W - n.offsetWidth - gap, Math.max(gap, at[i] * W + 8)) + "px"; n.classList.toggle("on", i === area);
      if (S_SPRAY && i === area && stripeArea !== area) { n.classList.remove("spray"); void n.offsetWidth; n.classList.add("spray"); } });
    stripeArea = area;
    if (stripeThrow) { const tw = stripeThrow.offsetWidth; stripeThrow.style.left = Math.min(W - tw - 4, Math.max(4, x + 4)) + "px"; stripeThrow.style.opacity = f > .005 ? "1" : "0"; }
    stripeNav.setAttribute("aria-valuenow", String(Math.round(f * 100))); const said = STRIPE_AREAS[area][3] || STRIPE_AREAS[area][0]; stripeNav.setAttribute("aria-valuetext", said); window.stripeTest = () => ({ f, area, name: STRIPE_AREAS[area][0], said }); }
  // PITCH step 9: the four new stripes. Raw values while pitching; the picked one's go to tokens.css with Tom's OK.
  function stripeDraw(g, x, W, at, rnd) {
    const blue = stripeTok("--front-spray") || "#4aa8ff", piece = () => { const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, blue); gr.addColorStop(.55, "#7a5cf0"); gr.addColorStop(1, "#e0489e"); return gr; };
    const wob = (i, a) => (stripeEdge[i % stripeEdge.length] - .5) * a, cy = 12;
    const sprayLine = (paint, t) => { // a soft sprayed line: a wide mist, then the core with a hand's wobble on both edges, dots of overspray, short runs
      g.fillStyle = "rgba(10,10,10,.32)"; g.filter = "blur(4px)"; g.fillRect(0, cy - t / 2 - 2, W, t + 4); // the empty track: a faint dark mist the whole way
      if (x < 1) { g.filter = "none"; return; }
      g.fillStyle = paint; g.globalAlpha = .45; g.filter = "blur(5px)"; g.fillRect(0, cy - t / 2 - 3, x, t + 6); g.globalAlpha = 1; g.filter = "blur(1px)";
      g.beginPath(); g.moveTo(0, cy - t / 2); for (let i = 0; i * 6 <= x; i++) g.lineTo(i * 6, cy - t / 2 + wob(i, 3)); g.lineTo(x, cy - t / 2 + 2);
      g.quadraticCurveTo(x + t * .4, cy, x, cy + t / 2 - 2); for (let i = Math.floor(x / 6); i >= 0; i--) g.lineTo(i * 6, cy + t / 2 + wob(i + 7, 3)); g.closePath(); g.fill(); g.filter = "none";
      for (let i = 0; i < x / 2.5; i++) { const px = rnd() * x, py = cy + (rnd() - .5) * (t + 18); g.globalAlpha = .2 + rnd() * .5; g.fillRect(px, py, 1.5, 1.5); } g.globalAlpha = 1;
      for (let dx = 30 + rnd() * 60; dx < x - 8; dx += 60 + rnd() * 160) { const r = rnd(), L = r < .7 ? 2 + rnd() * 5 : 10 + rnd() * 16; drip(dx, cy + t / 2 - 1, L, 1.6 + rnd() * 1.4); } // runs where the can stopped: uneven gaps, most short, a few long
      if (S_DRIP) at.forEach((a, i) => { const dx = a * W; if (i > 0 && dx > 2 && dx < x) drip(dx, cy + t / 2 - 1, 34, 3); }); };
    const drip = (dx, y, L, w) => { g.fillRect(dx - w / 2, y, w, L); g.beginPath(); g.arc(dx, y + L, w * .8, 0, 7); g.fill(); };
    if (STY === "a") return sprayLine(piece(), 12);
    if (STY === "b") return sprayLine(blue, 16);
    if (STY === "d") { // a black marker line with the names' cream rim, ends round
      g.lineCap = g.lineJoin = "round"; g.strokeStyle = "rgba(240,236,226,.18)"; g.lineWidth = 9; g.beginPath(); g.moveTo(6, cy); g.lineTo(W - 6, cy); g.stroke();
      if (x < 6) return; const path = () => { g.beginPath(); g.moveTo(6, cy); for (let i = 1; i * 6 <= x - 6; i++) g.lineTo(i * 6, cy + wob(i, 2.4)); g.lineTo(x - 6, cy); };
      g.strokeStyle = "#f0ece2"; g.lineWidth = 17; path(); g.stroke(); g.strokeStyle = "#111"; g.lineWidth = 10; path(); g.stroke(); g.fillStyle = "#111";
      for (let dx = 40 + rnd() * 80; dx < x - 10; dx += 110 + rnd() * 220) { const L = rnd() < .7 ? 2 + rnd() * 4 : 8 + rnd() * 10; drip(dx, cy + 4, L, 2); }
      if (S_DRIP) at.forEach((a, i) => { const dx = a * W; if (i > 0 && dx > 2 && dx < x) drip(dx, cy + 4, 34, 3); }); return; }
    // c: a bar drawn like the tlxq letters: pale-to-deep blue fill, a white shine, a dark purple outline, a pink outer line, a 3D block below, a chiselled tip
    const y0 = 5, h = 16, tip = 12; g.fillStyle = "rgba(10,10,10,.32)"; g.filter = "blur(3px)"; g.fillRect(0, y0, W, h); g.filter = "none"; if (x < tip + 2) return;
    const bar = (dy) => { g.beginPath(); g.moveTo(-4, y0 + dy); g.lineTo(x - tip, y0 + dy); g.lineTo(x, y0 + h / 2 + dy - 3); g.lineTo(x - tip * .6, y0 + h + dy); g.lineTo(-4, y0 + h + dy); g.closePath(); };
    g.lineJoin = "miter"; bar(5); g.fillStyle = "#24124a"; g.fill(); // the 3D block
    bar(0); g.strokeStyle = "#e0489e"; g.lineWidth = 8; g.stroke(); g.strokeStyle = "#24124a"; g.lineWidth = 4; g.stroke();
    const vg = g.createLinearGradient(0, y0, 0, y0 + h); vg.addColorStop(0, "#d8f0ff"); vg.addColorStop(.45, blue); vg.addColorStop(1, "#2a5fd0"); g.fillStyle = vg; g.fill();
    g.save(); g.clip(); g.fillStyle = "rgba(122,92,240,.55)"; for (let i = 0; i < x / 46; i++) { g.beginPath(); g.ellipse(18 + i * 46 + wob(i, 20), y0 + h - 2, 14, 6, 0, 0, 7); g.fill(); } // the piece's purple swirls
    g.fillStyle = "rgba(255,255,255,.85)"; g.fillRect(4, y0 + 3, Math.max(0, x - tip - 10), 2.2); g.restore();
    if (S_DRIP) { g.fillStyle = "#e0489e"; at.forEach((a, i) => { const dx = a * W; if (i > 0 && dx > 2 && dx < x) drip(dx, y0 + h + 6, 30, 3); }); }
  }
