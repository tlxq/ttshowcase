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
    function pump() { while (running < MAX && Qd.length) { Qd.sort((a, b) => a.prio - b.prio || a.n - b.n); run(Qd.shift()); } }
    async function run(it) { it.state = "run"; running++;
      try { const res = await fetch(it.url); if (!res.ok) throw new Error(it.url + " " + res.status); it.total = +res.headers.get("content-length") || it.size;
        let blob; if (res.body) { const rd = res.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); it.got += value.length; if (it.got > it.total) it.total = it.got; } blob = new Blob(parts, { type: res.headers.get("content-type") || "" }); }
        else { blob = await res.blob(); it.got = it.total = blob.size; }
        it.state = "done"; it.ok(it.as === "buffer" ? await blob.arrayBuffer() : blob); }
      catch (e) { it.state = "failed"; it.no(e); }
      running--; pump(); }
    // one file once: asking again for the same address gives the same answer (the first script's film is the page's film)
    S.fetch = (url, o = {}) => { if (cache.has(url)) return cache.get(url).p;
      const it = { url, name: url.split("/").pop().split("?")[0], group: o.group || "start", prio: o.prio ?? 5, size: o.size || 0, as: o.as || "blob", verb: o.verb || "fetching", got: 0, total: 0, state: "wait", n: ++seq };
      it.p = new Promise((ok, no) => { it.ok = ok; it.no = no; }); cache.set(url, it); grp(it.group).items.push(it); Qd.push(it); pump(); return it.p; };
    S.step = (group, text, weight = 100000, total = 1) => { const st = { text, weight, total, got: 0, state: "run" }; grp(group).steps.push(st);
      return { set(n) { st.got = Math.min(total, n); }, done() { st.got = total; st.state = "done"; } }; };
    S.progress = name => { const g = G[name]; if (!g) return 0; let w = 0, f = 0;
      for (const it of g.items) { const x = it.total || it.size || 50000; w += x; f += x * (it.state === "done" ? 1 : it.total ? Math.min(1, it.got / it.total) : 0); }
      for (const st of g.steps) { w += st.weight; f += st.weight * st.got / st.total; }
      return w ? f / w : 0; };
    S.complete = name => { const g = G[name]; return !!g && g.items.length + g.steps.length > 0 && g.items.every(i => i.state === "done") && g.steps.every(s => s.state === "done"); };
    S.failed = name => !!G[name] && G[name].items.some(i => i.state === "failed");
    S.line = name => { const g = G[name]; if (!g) return ""; const it = g.items.find(i => i.state === "run") || g.items.find(i => i.state === "wait");
      if (it) return it.verb + " " + it.name + (it.total ? "  " + kb(it.got) + " / " + kb(it.total) + " KB" : ""); const st = g.steps.find(s => s.state === "run"); return st ? st.text : ""; };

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
        const line = R.shown < 1 || !R.fullAt ? S.line("film") : "ready"; if (line && line !== code.textContent) code.textContent = line;
        requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      // THE REVEAL: one function, swappable (Tom 11-30: the plain circle is a placeholder until the reveal is picked anew). Given k, how far the reveal is (0 to 1), and the stage (the veil that hides the film, with a mask hole;
      // the ring's parts; where the ring stands, its radius g.r, the radius that clears the screen far, its line width lw), it sets what the visitor sees. At k = 1 the veil and the ring are left to be removed. The film plays under the veil all the while.
      const reveal = (k, st) => { const e = ease(k), r = st.g.r + (st.far - st.g.r) * e; // the placeholder: the full ring is a round window onto the film and opens until it fills the screen; the ring's line gets wider and fades as it goes
        st.veil.style.setProperty("--hole", r + "px"); st.svg.style.width = st.svg.style.height = 2.2 * r + "px"; st.arc.style.strokeWidth = st.lw * (1 + st.grow * e) + "px"; st.svg.style.opacity = 1 - e; st.pct.style.opacity = st.code.style.opacity = Math.max(0, 1 - k * 8); };
      R.reveal = ms => new Promise(ok => { stop = true; const g = geom(), W = innerWidth, H = innerHeight, t1 = performance.now(),
          st = { veil, svg, arc, pct, code, g, far: Math.hypot(Math.max(g.x, W - g.x), Math.max(g.y, H - g.y)) + 4, lw: parseFloat(getComputedStyle(arc).strokeWidth) || 2, grow: tk("--front-intro-reveal-grow") };
        arc.removeAttribute("stroke-dasharray"); veil.style.setProperty("--rx", g.x + "px"); veil.style.setProperty("--ry", g.y + "px"); R.revealed = true;
        const f = now => { const k = Math.min(1, (now - t1) / ms); reveal(k, st);
          if (k < 1) requestAnimationFrame(f); else { veil.remove(); ring.remove(); doc.dataset.revealEnd = Math.round(now); ok(); } };
        requestAnimationFrame(f); });
      // no film to open into (reduced motion, ?intro=old, a failed film): a plain fade
      R.dismiss = () => { stop = true; if (!veil.isConnected) return; const ms = tk("--front-intro-reveal-fade") * 1000; ring.style.transition = veil.style.transition = "opacity " + ms + "ms"; veil.style.opacity = ring.style.opacity = 0; setTimeout(() => { veil.remove(); ring.remove(); }, ms + 50); };
      setTimeout(() => { if (!R.revealed) R.dismiss(); }, 20000); // whatever happens, the page is not held back longer than this
    }
    return window.__loader = S;
  })();
