(() => {
  // ---- THE START'S LOADER (Tom 11-30): one queue for what the start fetches, with the bytes really counted, and the first loading's ring.
  // This part is the page's first (it opens the one scope) and runs twice: first, without that opening line, in its own small script at the top of the page (pitch/paint.src.html), so the film's fetch and the ring start before the 8 blocking three.js scripts, and again here,
  // where it finds the first run's LOADER and takes it over. Nothing here touches three.js.
  // A group is one loading: "film" (loading 1: the ring), "start" (loading 2: the earth and soak pictures, the start mould, the sky, the name, the wall textures, the shader warm-up; slice b puts them through here), later "walk".
  // LOADER.fetch(url, { group, prio, size }) asks for a file (a lower prio goes first, six at a time) and counts its bytes as they arrive (fetch + ReadableStream, the length from Content-Length; without one the size
  // given, without that a plain count of finished files). LOADER.step(group, text, weight) is a step that is not a fetch (decoding, compiling shaders). LOADER.progress(group) is 0 to 1, LOADER.line(group) the step now running, in the code voice.
  var LOADER = (() => { // var: the first run is a script of its own, where a second const would be an error
    if (window.__loader) return window.__loader;
    const doc = document.documentElement, tk = n => parseFloat(getComputedStyle(doc).getPropertyValue(n)), reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const G = {}, Qd = [], cache = new Map(), MAX = 6; let running = 0, seq = 0;
    const grp = name => G[name] || (G[name] = { items: [], steps: [] }), S = { groups: G };
    const kb = n => Math.round(n / 1000);
    const settled = it => it.state === "done" || it.state === "failed", filmOpen = () => S.released || !G.film || G.film.items.every(settled); // S.released: the veil was dismissed, the start goes on without waiting for a film that does not come // loading 1 loads only the film: nothing else is asked for until it is in
    // the walk's files wait for the start's first look (the reveal beginning: S.firstLook): until then the start's own files have the line to themselves and the first look's bytes are only its own (startbytes); they go on during the bucket's filling. With no film (reduced motion, ?intro=old) or a veil that was dismissed there is no first look to wait for
    const walkOpen = () => S.firstLook || S.released || !G.film;
    function pump() { Qd.sort((a, b) => a.prio - b.prio || a.n - b.n); while (running < MAX) { const at = Qd.findIndex(it => it.group === "film" || filmOpen() && (it.group !== "walk" || walkOpen())); if (at < 0) return; run(Qd.splice(at, 1)[0]); } }
    // one try: the bytes counted as they arrive; a file with a timeout (the film) is given up on after it. A file that answers with another size than it counted (encoded on the way) never shows as more than whole before it is whole
    async function once(it) { const ac = new AbortController(), tm = it.timeout ? setTimeout(() => ac.abort(), it.timeout) : 0; it.got = 0;
      try { const res = await fetch(it.url, { signal: ac.signal }); if (!res.ok) throw new Error(it.url + " " + res.status); it.total = +res.headers.get("content-length") || it.size;
        if (res.body) { const rd = res.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); it.got += value.length; } return new Blob(parts, { type: res.headers.get("content-type") || "" }); }
        const blob = await res.blob(); it.got = it.total = blob.size; return blob; }
      finally { clearTimeout(tm); } }
    async function run(it) { it.state = "run"; running++; let blob, err;
      for (let at = 0; at < 2 && !blob; at++) { try { blob = await once(it); } catch (e) { err = e; if (at === 0 && !it.timeout) await new Promise(ok => setTimeout(ok, 400)); else break; } } // one more try for a file that failed (a timeout is not tried again)
      if (blob) { it.state = "done"; it.ok(it.as === "buffer" ? await blob.arrayBuffer() : blob); } else { it.state = "failed"; it.no(err); }
      running--; pump(); }
    // one file once: asking again for the same address gives the same answer (the first script's film is the page's film)
    S.fetch = (url, o = {}) => { if (cache.has(url)) return cache.get(url).p;
      const it = { url, name: url.split("/").pop().split("?")[0], group: o.group || "start", prio: o.prio ?? 5, size: o.size || 0, as: o.as || "blob", timeout: o.timeout || 0, verb: o.verb || "fetching", got: 0, total: 0, state: "wait", n: ++seq };
      it.label = o.label || ""; it.p = new Promise((ok, no) => { it.ok = ok; it.no = no; }); cache.set(url, it); grp(it.group).items.push(it); Qd.push(it); queueMicrotask(pump); /* after the script that asked for them all has run, so the order is the priority's */ return it.p; };
    // the same file as an address a picture loader can take (an object URL); the bytes are the queue's
    const urls = new Map(), blobs = new Map(); S.url = (url, o) => urls.get(url) || (urls.set(url, S.fetch(url, o).then(b => { const bu = URL.createObjectURL(b); blobs.set(bu, b); return bu; })), urls.get(url));
    S.blob = bu => blobs.get(bu); // the bytes behind an object URL, for createImageBitmap (the CSP's connect-src has no blob:, so fetch(bu) is refused)
    // a picture that has loaded from its object URL no longer needs it nor the blob behind it (the S23's memory): the address is revoked and the file forgotten (asking again fetches again). The film keeps its own (the video is still playing from it)
    S.pump = pump;
    S.release = url => { const u = urls.get(url); if (u) u.then(bu => { URL.revokeObjectURL(bu); blobs.delete(bu); }, () => {}); urls.delete(url); const it = cache.get(url); if (it) { it.ok = it.no = () => {}; cache.delete(url); } };
    S.tk = tk;
    // a name is one group or a list of them (the start and the walk's walls count as one loading for the bottom line)
    const gs = name => [].concat(name).map(n => G[n]).filter(Boolean), hi = {};
    S.step = (group, text, weight = 100000, total = 1) => { const st = { text, weight, total, got: 0, state: "wait" }; grp(group).steps.push(st); // a step waits until it really begins
      return { begin() { if (st.state === "wait") st.state = "run"; }, set(n) { st.state = "run"; st.got = Math.min(total, n); }, done() { st.got = total; st.state = "done"; } }; };
    S.progress = name => { let w = 0, f = 0;
      for (const g of gs(name)) { for (const it of g.items) { const x = it.total || it.size || 50000; w += x; f += x * (settled(it) ? 1 : it.total ? Math.min(.99, it.got / it.total) : 0); } // a file that failed is settled: the start goes on without it
        for (const st of g.steps) { w += st.weight; f += st.weight * st.got / st.total; } }
      return hi[name] = Math.max(hi[name] || 0, w ? f / w : 0); }; // only ever up: a file's size, known when it answers, can change the sum
    S.complete = name => { const g = gs(name); return g.length > 0 && g.some(x => x.items.length + x.steps.length > 0) && g.every(x => x.items.every(settled) && x.steps.every(s => s.state === "done")); };
    S.failed = name => !!G[name] && G[name].items.some(i => i.state === "failed");
    const NB = "\u00a0\u00a0"; // two spaces that stay two (the ring's line)
    // the step now running, in the code voice: a file that is coming in, else a step that has begun, else the next file waiting; nothing when nothing is (the caller says the true state). The KB show once the file has begun to arrive.
    S.line = name => { const g = gs(name), its = g.flatMap(x => x.items), it = its.find(i => i.state === "run"), st = g.flatMap(x => x.steps).find(x => x.state === "run"), wt = its.find(i => i.state === "wait"), x = it || (st ? null : wt);
      if (x) return (x.label ? x.label + " " + x.name : x.verb + " " + x.name) + (x.got > 0 && x.total && x.got <= x.total ? " " + kb(x.got) + " / " + kb(x.total) + " KB" : ""); return st ? st.text : ""; };
    // the ring's line: the film's real bytes (only the percent has the ring's minimum time)
    S.ringLine = name => { const it = G[name] && G[name].items[0]; if (!it) return ""; return "fetching " + it.name + (it.total && it.got <= it.total ? NB + kb(it.got) + " / " + kb(it.total) + " KB" : ""); };

    // the first loading's ring: its real percent, the step under it, and the opening into the film (the ring's own markup is in the page, so it shows before any script)
    const veil = document.getElementById("eVeil"), ring = document.getElementById("eRing");
    if (veil && ring) {
      const svg = ring.querySelector("svg"), arc = ring.querySelector(".arc"), pct = ring.querySelector(".pct"), code = ring.querySelector(".code"), MIN = tk("--front-intro-ring-min") * 1000, t0 = performance.now();
      const R = { shown: 0, fullAt: 0, revealed: false }, ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; S.ring = R;
      const geom = () => { const b = svg.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2.2 }; }; // the svg is 2.2 radii wide
      let stop = false;
      const tick = now => { if (stop) return;
        if (!doc.dataset.ringAt) doc.dataset.ringAt = Math.round(now); // the first frame the ring is on screen
        const real = S.progress("film"), floor = reduced ? 1 : ease(Math.min(1, (now - t0) / MIN)); R.shown = Math.max(R.shown, Math.min(real, floor)); // only ever up, never ahead of the real count: the time only sets how soon it may show a full ring
        if (R.shown >= 1 && S.complete("film") && !R.fullAt) R.fullAt = now;
        const n = Math.round(R.shown * 100); const C = 2 * Math.PI * geom().r; arc.setAttribute("stroke-dasharray", R.shown * C + " " + (C + 20)); /* a non-scaling stroke dashes in screen px, so the circumference is measured */ pct.textContent = String(n).padStart(2, "0") + "%"; ring.setAttribute("aria-valuenow", n);
        const line = R.shown < 1 || !R.fullAt ? S.ringLine("film") : "ready"; if (line && line !== code.textContent) code.textContent = line;
        requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      // THE REVEAL (Tom's pick 11-30, "water edge"): one function, swappable. Given k, how far the reveal is (0 to 1), and the stage st, it sets what the visitor sees. The film plays under the veil all the while; the veil is
      // one full-screen svg path (the screen's rectangle with a hole, filled with the ground), so the hole covers the whole film layer, whatever it holds (the laptop's live sides come in slice b). The hole's edge is a circle whose
      // radius wobbles like water (two sine waves, a few percent wide, calming to none as it opens) and grows from the ring to past the screen's corners. The ring's blue line follows that edge and fades; a few blue drips start on
      // the lower half of it and run down, each ending in a bead, and fade. Cost per frame: one path of 141 points rebuilt (a few tenths of a ms of script), one full-screen fill and one stroke to paint (no layout, no filter).
      const reveal = (k, st) => { const t1 = performance.now(), e = ease(k), N = 140, base = st.g.r + (st.far * st.reach - st.g.r) * e, amp = st.amp * (1 - k), tt = st.t * st.speed; let d = "";
        for (let i = 0; i <= N; i++) { const a = i / N * 6.2832, rr = base * (1 + amp * (Math.sin(a * 5 + tt) * .6 + Math.sin(a * 9 - tt * 1.3) * .4)); d += (i ? "L" : "M") + (st.g.x + Math.cos(a) * rr).toFixed(1) + " " + (st.g.y + Math.sin(a) * rr).toFixed(1); }
        d += "Z"; st.hole.setAttribute("d", "M0 0H" + st.W + "V" + st.H + "H0Z" + d); st.edge.setAttribute("d", d); st.edge.style.opacity = 1 - e; 
        st.drips.forEach((p, i) => { const L = st.g.r * (.4 + 1.6 * p.l) * ease(Math.min(1, Math.max(0, k * 1.6 - p.d * .4))), on = L > 1 && k < .92; p.line.style.display = p.bead.style.display = on ? "" : "none"; if (!on) return;
          const sx = st.g.x + Math.cos(p.a) * base * (1 + amp), sy = st.g.y + Math.sin(p.a) * base * (1 + amp), w = st.lw * (1.6 - p.w);
          p.line.setAttribute("x1", sx); p.line.setAttribute("x2", sx); p.line.setAttribute("y1", sy); p.line.setAttribute("y2", sy + L); p.line.style.strokeWidth = w + "px"; p.line.style.opacity = p.bead.style.opacity = 1 - e;
          p.bead.setAttribute("cx", sx); p.bead.setAttribute("cy", sy + L); p.bead.setAttribute("r", w * 1.1); });
        st.cost += performance.now() - t1; st.n++; };
      R.reveal = ms => new Promise(ok => { stop = true; pct.style.opacity = code.style.opacity = 0; /* the ring's words go at once: over the film they would be a ghost */ const g = geom(), W = innerWidth, H = innerHeight, t1 = performance.now(), NS = "http://www.w3.org/2000/svg", mk = (tag, cls, par) => { const n = document.createElementNS(NS, tag); if (cls) n.setAttribute("class", cls); par.appendChild(n); return n; },
          hash = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }, sv = mk("svg", "eHole", veil), hole = mk("path", "hole", sv), grp = mk("g", "drips", sv), edge = mk("path", "edge", sv), n = tk("--front-intro-reveal-drips");
        sv.setAttribute("viewBox", "0 0 " + W + " " + H); hole.setAttribute("fill-rule", "evenodd"); veil.style.background = "transparent"; svg.style.opacity = 0; arc.removeAttribute("stroke-dasharray"); R.revealed = true;
        const lw = parseFloat(getComputedStyle(arc).strokeWidth) || 2, st = { g, W, H, lw: lw * tk("--front-intro-reveal-stroke"), far: Math.hypot(Math.max(g.x, W - g.x), Math.max(g.y, H - g.y)) + 4, reach: tk("--front-intro-reveal-reach"), amp: tk("--front-intro-reveal-wobble"), speed: tk("--front-intro-reveal-wave"), pct, code, hole, edge, t: 0, cost: 0, n: 0,
          drips: [...Array(Math.round(n))].map((_, i) => ({ a: Math.PI * (.15 + .7 * hash(i, 2)), l: hash(i, 5), d: hash(i, 8), w: hash(i, 4), line: mk("line", "drip", grp), bead: mk("circle", "bead", grp) })) };
        edge.style.strokeWidth = st.lw + "px";
        const f = now => { const k = Math.min(1, (now - t1) / ms); st.t = (now - t1) / 1000; reveal(k, st);
          if (k < 1) requestAnimationFrame(f); else { doc.dataset.revealCost = (st.cost / st.n).toFixed(2); veil.remove(); ring.remove(); doc.dataset.revealEnd = Math.round(now); ok(); } };
        requestAnimationFrame(f); });
      // no film to open into (reduced motion, ?intro=old, a failed film): a plain fade
      R.dismiss = () => { stop = true; S.released = true; S.pump && S.pump(); if (!veil.isConnected) return; const ms = tk("--front-intro-reveal-fade") * 1000; ring.style.transition = veil.style.transition = "opacity " + ms + "ms"; veil.style.opacity = ring.style.opacity = 0; setTimeout(() => { veil.remove(); ring.remove(); }, ms + 50); };
      setTimeout(() => { if (!R.revealed) R.dismiss(); }, tk("--front-intro-veil-cap") * 1000); // whatever happens, the page is not held back longer than this
    }
    return window.__loader = S;
  })();
