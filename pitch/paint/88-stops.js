  // ---- PITCH (night 11-29, Tom: "GSAP with stops and rewind"): soft stops, only with ?stops=1. When the scroll comes to rest near a project's stop, the page
  // glides the last bit to it and settles; a flick that is still travelling is left alone (it only snaps once it has come to rest). Any wheel, touch or key
  // stops the glide at once. Plain JS: the walk page doesn't load GSAP, and its ScrollTrigger snap would add ~70 KB for this one behaviour.
  // Reduced motion: no glide.
  if (new URLSearchParams(location.search).get("stops") === "1" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const STOPS = [0, 128, 432, 700, 770, 840, 1045], REACH = .35, IDLE = 160, GLIDE = 650; // sv of each rest (the start, the six projects; not the end wall: its glide would cross the loop's seam); how far (screens) a stop pulls; ms of rest before it pulls; ms of the glide
    let idleT = 0, glide = null, lastY = scrollY, dir = 0;
    const stopGlide = () => { if (glide) { cancelAnimationFrame(glide); glide = null; } };
    const pull = () => { if (!introOver || document.documentElement.style.overflow !== "" || document.documentElement.classList.contains("flow")) return;
      const y = scrollY; let best = null; for (const s of STOPS) { const ty = Math.round(svY(s)), d = ty - y; if (Math.abs(d) < innerHeight * REACH && (d === 0 || Math.sign(d) === dir) && (!best || Math.abs(d) < Math.abs(best.d))) best = { ty, d }; }
      if (!best || Math.abs(best.d) < 3) return; const y0 = y, t0 = performance.now();
      const step = now => { const k = Math.min(1, (now - t0) / GLIDE), e = 1 - Math.pow(1 - k, 3); scrollTo(0, Math.round(y0 + best.d * e)); lastY = scrollY; glide = k < 1 ? requestAnimationFrame(step) : null; };
      glide = requestAnimationFrame(step); window.stopsTest = () => ({ to: best.ty, from: y0 }); };
    addEventListener("scroll", () => { if (glide) return; if (scrollY !== lastY) dir = Math.sign(scrollY - lastY); lastY = scrollY; /* only on in the way you were going: a stop never pulls you back (a slow scroller could not leave one) */ clearTimeout(idleT); idleT = setTimeout(pull, IDLE); }, { passive: true });
    for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(ev, () => { stopGlide(); clearTimeout(idleT); }, { passive: true });
  }
