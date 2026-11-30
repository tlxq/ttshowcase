  // ---- Tom's wall (PR7b, Tom 11-18). With his cookie (api/admin.ts) the server answers with every tag, waiting ones too. They are drawn one by one (a small picture and a mesh each, in place of the
  // baked stretches) so each can be picked up, moved, sized and turned. Nothing here runs for a visitor: no extra request, no mesh, and the frame loop only asks one flag.
  const admChip = document.getElementById("adm"), admNote = document.getElementById("admNote"), admSelBar = document.getElementById("admSel"), admFramesEl = document.getElementById("admFrames"),
    admSizeH = document.getElementById("admSize"), admTurnH = document.getElementById("admTurn"), admApproveB = document.getElementById("admApprove"), admRemoveB = document.getElementById("admRemove"), admBlockB = document.getElementById("admBlock"), admUndoB = document.getElementById("admUndo");
  const ADM_HINT = "ttshowcase.admin", admGeo = new THREE.PlaneGeometry(FRAME.w, FRAME.h + DRIP), admKit = { tools: TOOL, tpm: TPM, tw: TW, tfh: TFH, th: TH, grow: null, sprite }, frameLabel = pickFrame.getAttribute("aria-label");
  const admHinted = () => { try { return localStorage.getItem(ADM_HINT) === "1"; } catch (_) { return false; } }, admUnhint = () => { try { localStorage.removeItem(ADM_HINT); } catch (_) {} };
  const admOkT = t => tagOk(t) && typeof t.id === "string" && Number.isFinite(t.w) && Number.isFinite(t.turn) && t.w > .2 && t.w < 6.01 && (t.status === "up" || t.status === "waiting");
  const admSpot = t => ({ x: +t.x.toFixed(3), y: +t.y.toFixed(3), w: +t.w.toFixed(3), h: +(t.w * FRAME.h / FRAME.w).toFixed(3), turn: +t.turn.toFixed(1) });
  function admBuild(t) { const c = document.createElement("canvas"); c.width = TW >> 1; c.height = TH >> 1; const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding; tx.anisotropy = maxAniso; // half size: a hundred tags on the wall stay light
    const mesh = new THREE.Mesh(admGeo, new THREE.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, roughness: .7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3 })), grp = new THREE.Group();
    mesh.position.y = -DRIP / 2; mesh.frustumCulled = false; grp.add(mesh); scene.add(grp); // the frame turns about its middle; the drip room hangs below
    const A = { t, c, tx, mesh, grp, order: 0, drawn: false, f: null }; adm.map.set(t.id, A); adm.queue.push(A); return A; }
  function admDraw(A) { const g = A.c.getContext("2d"), t = A.t; g.setTransform(.5, 0, 0, .5, 0, 0); g.clearRect(0, 0, TW, TH);
    g.save(); g.beginPath(); g.rect(0, 0, TW, TFH); g.clip(); t.strokes.forEach(s => { const R = rng(s.seed); for (let j = 0; j < s.pts.length; j += 4) tagSegDraw(g, s, j, R, admKit); }); g.restore(); // paint stops at the frame
    t.strokes.forEach(s => (s.dr || []).forEach(d => tagDripDraw(g, s, d, 0, 1e9, true, admKit)));
    A.tx.needsUpdate = true; A.drawn = true; }
  function admPose(A) { const t = A.t, k = t.w / FRAME.w; A.grp.position.set(t.x, t.y, (t.wall === "workshop" ? WZ : 0) + .003); A.grp.rotation.z = t.turn * Math.PI / 180; A.grp.scale.set(k, k, 1); }
  function admDispose(A) { scene.remove(A.grp); A.tx.dispose(); A.mesh.material.dispose(); if (A.f) A.f.remove(); adm.map.delete(A.t.id); adm.queue = adm.queue.filter(q => q !== A); }
  function admSet(list) { const keep = new Set();
    list.filter(admOkT).forEach((t, i) => { keep.add(t.id); let A = adm.map.get(t.id); t = { ...t, wall: t.wall === "workshop" ? "workshop" : "street", h: t.w * FRAME.h / FRAME.w }; if (!A) A = admBuild(t); else A.t = t; A.order = i; A.mesh.renderOrder = .5 + i * 1e-3; admPose(A); });
    for (const A of [...adm.map.values()]) if (!keep.has(A.t.id)) { if (adm.sel === A.t.id) adm.sel = null; admDispose(A); }
    adm.listed = true; admFrames(); admSelect(adm.sel && adm.map.has(adm.sel) ? adm.sel : null, true); }
  function admFrames() { for (const A of adm.map.values()) { const w = A.t.status === "waiting";
      if (w && !A.f) { const f = document.createElement("div"); f.className = "wrap"; f.dataset.id = A.t.id; f.innerHTML = '<div class="wf"></div><div class="wb"><button type="button" data-do="approve">Approve</button><button type="button" data-do="remove">Remove</button>' + (A.t.own ? "" : '<button type="button" data-do="block">Remove and block</button>') + '</div>'; admFramesEl.appendChild(f); A.f = f; }
      else if (!w && A.f) { A.f.remove(); A.f = null; } } }
  function admPlace() { const on = adm.view && pick.mode === 1 && pick.ui; admFramesEl.hidden = !on; if (!on) return; camera.updateMatrixWorld();
    for (const A of adm.map.values()) { if (!A.f) continue; const here = (A.t.wall === "workshop") === !!pick.wall; /* a frame shows only on the wall the wide shot is of */ A.f.style.display = adm.sel === A.t.id || !here ? "none" : ""; /* the picked one has its own frame and bar */ if (adm.sel === A.t.id || !here) continue; const t = A.t, wz = pickZ(), [cx, cy] = proj(V(t.x, t.y, wz)), [ax, ay] = proj(V(t.x - t.w / 2, t.y + t.h / 2, wz)), [bx, by] = proj(V(t.x + t.w / 2, t.y - t.h / 2, wz)), w = bx - ax, h = by - ay, f = A.f.firstChild;
      f.style.width = w + "px"; f.style.height = h + "px"; f.style.transform = `translate(${cx - w / 2}px, ${cy - h / 2}px) rotate(${-t.turn}deg)`; A.f.lastChild.style.transform = `translate(${cx - 4}px, ${cy + h / 2 + 6}px)`; } }
  function admEnter() { adm.on = true; const own = tagSaved();
    if (own && own.id && adm.map.has(own.id)) { tag.strokes = []; tagMesh.visible = false; } // his own tag comes from the store like the rest, so it can be picked up
    document.fonts.load(TAG_FONT).catch(() => {}).then(() => { adm.ready = true; });
    admPaint(); }
  function admSelect(id, keep) { const A = id && adm.map.get(id); if (!keep) { adm.undo = null; adm.note = ""; adm.fail = false; } adm.sel = A ? id : null;
    if (A) { [pick.x, pick.y, pick.fw, pick.fh, pick.rot] = [A.t.x, A.t.y, A.t.w, A.t.h, A.t.turn]; } else { [pick.fw, pick.fh, pick.rot] = [FRAME.w, FRAME.h, 0]; } pickShow(); admPaint(); }
  // Tom may put a tag anywhere, over another too; the bar says so when the picked one overlaps another (the store's own box rule)
  const admOver = A => [...adm.map.values()].some(B => B !== A && Math.abs(B.t.x - A.t.x) < (B.t.w + A.t.w) / 2 && Math.abs(B.t.y - A.t.y) < (B.t.h + A.t.h) / 2);
  function admPaint() { if (!adm.on) return; const A = adm.sel && adm.map.get(adm.sel), v = adm.view, n = [...adm.map.values()].filter(a => a.t.status === "waiting").length;
    admNote.textContent = n ? `Admin · ${n} waiting` : "Admin"; pickCancel.textContent = v ? "Close" : "Cancel";
    admSelBar.hidden = !(v && pick.mode === 1 && (A || adm.undo)); admApproveB.hidden = !(A && A.t.status === "waiting"); admRemoveB.hidden = !A; admBlockB.hidden = !A || !!A.t.own; admUndoB.hidden = !!A || !adm.undo;
    pickFrame.style.display = v && !A ? "none" : ""; admSizeH.hidden = admTurnH.hidden = !(v && A); pickFrame.setAttribute("aria-label", v ? "The tag you picked. Move it with the arrow keys" : frameLabel);
    if (v) { pickFrame.classList.toggle("taken", !!A && A.t.status === "waiting"); pickFrame.classList.remove("locked");
      pickHint.textContent = adm.fail ? "Couldn't save the change. Try again." : adm.note || (A ? (admOver(A) ? "Over another tag. " : "") + (A.t.status === "waiting" ? "Waiting for you. " : "On the wall. ") + "Drag to move. The corner sizes it, the dot turns it." : "Tap a tag to change it, or a bare part of the wall to tag."); }
    else if (adm.make) { if (adm.fail) pickHint.textContent = "Couldn't put your tag on the wall. Try again."; else if (tag.stage === "draw" && !tag.full && (kept(pick.x, pick.y) || admOutside())) pickHint.textContent = "Visitors can't tag here. You can."; } }
  // not on the visitors' part of the street wall: the workshop's wall, or past the area's edges
  const admOutside = () => !!pick.wall || pick.x - FRAME.w / 2 < AREA.x0 - .001 || pick.x + FRAME.w / 2 > AREA.x1 + .001 || pick.y - FRAME.h / 2 < AREA.y0 - .001 || pick.y + FRAME.h / 2 > AREA.y1 + .001;
  // Where Tom's tags may go (Tom 11-29): every wall, as the server's WALL_BOUNDS and DOORS allow (api/tags.ts): the whole box on the wall, the street's last wall lower, not in a doorway, not under the ground
  function admFit(wall, x, y, w, h) { const b = wall === "workshop" ? VIEWS.shop : VIEWS.street; x = cl(x, b.x0 + w / 2, b.x1 - w / 2); let lo = b.y0 + h / 2, hi = b.y1 - h / 2;
    if (wall !== "workshop") { lo = Math.max(lo, groundAt(x - w / 2) - .1 + h / 2); if (x + w / 2 > WX + WW / 2) hi = Math.min(hi, G3 + WH - h / 2); y = cl(y, lo, Math.max(lo, hi));
      for (const [a, c] of [DOOR_A, DOOR_B]) if (x - w / 2 < c && x + w / 2 > a && y - h / 2 < G3 + DOOR_H) x = cl(x < (a + c) / 2 ? a - w / 2 : c + w / 2, b.x0 + w / 2, b.x1 - w / 2); // the doorway has no wall: beside it
      return [x, y]; }
    return [x, cl(y, lo, Math.max(lo, hi))]; }
  // the wall the camera faces: the workshop's back wall from inside the room (or through an open door), else the street wall; and the spot in the middle of the view
  function admFace() { camera.updateMatrixWorld(); const d = camera.getWorldDirection(V()), c = camera.position, hit = z => { const k = (z - c.z) / d.z; return d.z < -.05 && k > 0 ? [c.x + d.x * k, c.y + d.y * k] : null; };
    const inRoom = (x, y) => x > HX0 && x < CX1 && y > G3 && y < G3 + RH, inDoor = (x, y) => [DOOR_A, DOOR_B].some(([a, e]) => x > a && x < e && y < G3 + DOOR_H), b = hit(WZ), s = hit(0);
    if (c.z < -.4 && c.x > HX0 && c.x < CX1) return { shop: true, x: b ? cl(b[0], HX0, CX1) : c.x, y: b && inRoom(b[0], b[1]) ? b[1] : G3 + 1.6 };
    if (s && !inDoor(s[0], s[1])) return { shop: false, x: s[0], y: s[1] };
    if (s && b && inRoom(b[0], b[1])) return { shop: true, x: b[0], y: b[1] }; // through a door: the room's back wall
    return { shop: false, x: s ? s[0] : c.x, y: s ? s[1] : 2 }; }
  // the wide shot of the wall a tag is on: the visitors' area, or (Tom's, past it) the whole street wall, or the workshop's wall
  function admFocus(A) { if (!A) return; const t = A.t; pick.wall = t.wall === "workshop" ? 1 : 0; pick.full = !pick.wall && (t.x < AREA.x0 || t.x > AREA.x1 || t.y < AREA.y0 || t.y > AREA.y1); pick.ox = ovX(t.x); }
  function admOpen() { if (pick.mode || !adm.on) return; CLEAR = clearBoxes(); const f = admFace(); adm.view = true; adm.make = false; adm.here = false; adm.sel = null; adm.undo = null; adm.note = ""; adm.fail = false; [pick.fw, pick.fh, pick.rot] = [FRAME.w, FRAME.h, 0];
    pick.wall = f.shop ? 1 : 0; pick.full = !f.shop && !(f.x > AREA.x0 - 3 && f.x < AREA.x1 + 3); // the wall in view: the visitors' part of the street wall as before; further along it, or in the workshop, that wall whole
    if (pick.wall || pick.full) { [pick.x, pick.y] = admFit(pick.wall ? "workshop" : "street", f.x, f.y, FRAME.w, FRAME.h); pick.ox = ovX(pick.x); } else { [pick.x, pick.y] = [(AREA.x0 + AREA.x1) / 2, (AREA.y0 + AREA.y1) / 2]; pick.ox = ovX(NARROW ? pick.x : 0); }
    pick.locked = false; pick.nope = false; pickGo(1, 1.4); tagStore(false);
    root.style.overflow = "hidden"; root.style.touchAction = "none"; document.activeElement?.blur?.(); }
  let admLit = false, admSaved = null;
  function admTick() { const show = introOver && !pick.mode; if (admChip.hidden === show) admChip.hidden = !show;
    // while Tom looks over the wall, it is lit evenly (by night too), so every tag can be seen; the light goes back as it was when he closes it
    if (adm.view !== admLit) { admLit = adm.view; document.querySelector(".hud").style.visibility = admLit ? "hidden" : ""; if (admLit) admSaved = [sky.color.clone(), sky.intensity]; else if (admSaved) { sky.color.copy(admSaved[0]); sky.intensity = admSaved[1]; } }
    if (admLit) { sky.color.set(0xc8ccd6); sky.groundColor.set(0xc8ccd6); sky.intensity = Math.max(sky.intensity, .9); }
    if (adm.ready && adm.queue.length) { const A = adm.queue.shift(); if (adm.map.get(A.t.id) === A) admDraw(A); }
    if (adm.link && adm.listed && introOver && !pick.mode) { const id = adm.link; adm.link = null; if (adm.map.has(id)) { admOpen(); admSelect(id); admFocus(adm.map.get(id)); } } } // the mail's link: walk to that tag and pick it
  document.getElementById("admOpen").addEventListener("click", admOpen);
  // Tag here (Tom 11-29): at any stop of the walk, a frame on the wall the camera faces, and the tag tool as for any tag; Put it on the wall opens that wall's wide shot with the new tag picked
  function admHere() { if (pick.mode || !adm.on) return; const f = admFace(); CLEAR = clearBoxes(); adm.view = false; adm.make = true; adm.here = true; adm.sel = null; adm.undo = null; adm.note = ""; adm.fail = false;
    pick.wall = f.shop ? 1 : 0; pick.full = false; [pick.fw, pick.fh, pick.rot] = [FRAME.w, FRAME.h, 0]; pick.nope = false; [pick.x, pick.y] = admFit(f.shop ? "workshop" : "street", f.x, f.y, FRAME.w, FRAME.h);
    root.style.overflow = "hidden"; root.style.touchAction = "none"; document.activeElement?.blur?.(); tagStore(false); pickChoose(); }
  document.getElementById("admHere").addEventListener("click", admHere);
  // the hit: the newest tag under the point (the frame, turned back to square)
  function admIn(A, x, y) { const t = A.t, r = t.turn * Math.PI / 180, dx = x - t.x, dy = y - t.y, u = dx * Math.cos(r) + dy * Math.sin(r), v = -dx * Math.sin(r) + dy * Math.cos(r); return Math.abs(u) <= t.w / 2 && Math.abs(v) <= t.h / 2; }
  function admHit(x, y) { let best = null; for (const A of adm.map.values()) if (admIn(A, x, y) && (!best || A.order > best.order)) best = A; return best; }
  function admMove(A, patch) { Object.assign(A.t, patch); A.t.h = A.t.w * FRAME.h / FRAME.w; [A.t.x, A.t.y] = admFit(A.t.wall, A.t.x, A.t.y, A.t.w, A.t.h); admPose(A); if (adm.sel === A.t.id) [pick.x, pick.y, pick.fw, pick.fh, pick.rot] = [A.t.x, A.t.y, A.t.w, A.t.h, A.t.turn]; }
  async function admPost(body) { try { const r = await fetch("/api/tags?admin=1", { method: "POST", headers: { "Content-Type": "application/json", "X-Admin": "1" }, body: JSON.stringify(body) }); return { ok: r.ok, status: r.status, j: await r.json().catch(() => null) }; } catch (_) { return { ok: false, status: 0, j: null }; } }
  async function admSave(A, was) { adm.undo = null; const sp = admSpot(A.t); admMove(A, sp); const r = await admPost({ do: "update", id: A.t.id, spot: sp });
    if (!r.ok) { admMove(A, was); adm.fail = true; } else { adm.fail = false; adm.note = ""; } pickShow(); }
  async function admAct(what, id) { const A = adm.map.get(id); if (!A || adm.busy) return false; adm.busy = true; adm.fail = false; const t = A.t, snap = { name: t.name, wall: t.wall, spot: admSpot(t), strokes: t.strokes.map(({ tool, col, seed, pts, dr }) => ({ tool, col, seed, pts, dr: dr || [] })) };
    const r = await admPost({ do: what, id }); adm.busy = false;
    if (!r.ok) { adm.fail = true; pickShow(); return false; }
    if (what === "approve") { t.status = "up"; adm.note = "Approved."; admFrames(); }
    else { if (adm.sel === id) adm.sel = null; admDispose(A); adm.undo = what === "block" ? null : { ...snap, restore: r.j && r.j.row }; /* Undo puts this very row back: its id, time and device; a block is final, no Undo */ adm.note = what === "block" ? "Removed and blocked." : "Removed."; [pick.fw, pick.fh, pick.rot] = [FRAME.w, FRAME.h, 0]; }
    pickShow(); admPaint(); return true; }
  const admAskBlock = id => askOpen(BLOCK_TITLE, BLOCK_LINE, "Remove and block", "Removing…", "Couldn't remove and block the tag. Try again", () => admAct("block", id)); // final: asked first, and no Undo after
  async function admUndo() { const u = adm.undo; if (!u || adm.busy) return; adm.busy = true; const r = await admPost({ do: "create", ...u }); adm.busy = false; if (!r.ok) { adm.fail = true; pickShow(); return; }
    adm.undo = null; await admRefresh(); admSelect(r.j.id); adm.note = "Put back."; admPaint(); }
  async function admRefresh() { try { const r = await fetch("/api/tags?admin=1", { cache: "no-store" }), d = r.ok ? await r.json() : null; if (d && d.admin === true && !adm.g) admSet(d.tags); } catch (_) {}
    for (const A of adm.map.values()) if (!A.drawn && adm.ready) { admDraw(A); adm.queue = adm.queue.filter(q => q !== A); } }
  admApproveB.addEventListener("click", () => adm.sel && admAct("approve", adm.sel)); admRemoveB.addEventListener("click", () => adm.sel && admAct("remove", adm.sel)); admBlockB.addEventListener("click", () => adm.sel && admAskBlock(adm.sel)); admUndoB.addEventListener("click", admUndo);
  document.getElementById("admDone").addEventListener("click", () => admSelect(null));
  admFramesEl.addEventListener("click", e => { const b = e.target.closest("button[data-do]"); if (!b) return; const id = b.closest(".wrap").dataset.id; if (b.dataset.do === "block") admAskBlock(id); else admAct(b.dataset.do, id); });
  // Tom's own tag: the tag tool as it is, no limits. Put it on the wall goes up at once, and the camera steps back to the wide shot with it picked
  function admMake(x, y) { adm.view = false; adm.make = true; adm.here = false; adm.sel = null; adm.undo = null; adm.note = ""; adm.fail = false; [pick.fw, pick.fh, pick.rot] = [FRAME.w, FRAME.h, 0]; pick.nope = false; [pick.x, pick.y] = pick.wall || pick.full ? admFit(pick.wall ? "workshop" : "street", x, y, FRAME.w, FRAME.h) : inArea(x, y); pickChoose(); }
  async function admPut() { if (tag.stage !== "send" || tag.play || adm.busy) return; adm.busy = true; adm.fail = false; const name = tagName.value.replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, 24);
    const r = await admPost({ do: "create", name, wall: pick.wall ? "workshop" : "street", spot: { x: tag.x, y: tag.y, w: FRAME.w, h: FRAME.h, turn: 0 }, strokes: tag.strokes.map(({ tool, col, seed, pts, dr }) => ({ tool, col, seed, pts, dr })) }); adm.busy = false;
    if (!r.ok) { adm.fail = true; pickShow(); return; }
    tagName.value = ""; tagStop(); adm.make = false; adm.here = false; adm.view = true; await admRefresh(); admSelect(r.j.id); admFocus(adm.map.get(r.j.id)); pickWideGo(); }
  // gestures in the wide shot: drag a picked tag, pull its corner (size), turn its dot, or pinch it; a tap picks the tag under it, or tags a bare part; a swipe on a phone moves along the wall
  const admPtr = new Map();
  pickEl.addEventListener("pointerdown", e => { if (!adm.view || pick.mode !== 1 || !pick.ui || e.button > 0 || e.target.closest(".bar, .top, #admFrames button")) return;
    admPtr.set(e.pointerId, [e.clientX, e.clientY]); try { pickEl.setPointerCapture(e.pointerId); } catch (_) {}
    const A = adm.sel && adm.map.get(adm.sel), w = wallAt(e.clientX, e.clientY), was = A && admSpot(A.t);
    if (A && admPtr.size === 2) { const [p, q] = [...admPtr.values()]; adm.g = { k: "pinch", A, was, d0: Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, w0: A.t.w, moved: false }; return; }
    if (adm.g) return;
    if (A && w && e.target === admSizeH) adm.g = { k: "size", A, was, d0: Math.hypot(w[0] - A.t.x, w[1] - A.t.y) || 1, w0: A.t.w, moved: false };
    else if (A && w && e.target === admTurnH) adm.g = { k: "turn", A, was, a0: Math.atan2(w[1] - A.t.y, w[0] - A.t.x), t0: A.t.turn, moved: false };
    else if (A && w && (admIn(A, w[0], w[1]) || e.target === pickFrame)) adm.g = { k: "move", A, was, dx: A.t.x - w[0], dy: A.t.y - w[1], px: e.clientX, py: e.clientY, moved: false };
    else adm.g = { k: "pan", px: e.clientX, py: e.clientY, ox: pick.ox, moved: false }; });
  pickEl.addEventListener("pointermove", e => { const g = adm.g; if (!adm.view || !g || !admPtr.has(e.pointerId)) return; admPtr.set(e.pointerId, [e.clientX, e.clientY]);
    if (g.k === "pinch") { if (admPtr.size < 2) return; const [p, q] = [...admPtr.values()]; g.moved = true; admMove(g.A, { w: cl(g.w0 * Math.hypot(p[0] - q[0], p[1] - q[1]) / g.d0, .6, 6) }); return; }
    if (g.k === "pan") { const dx = e.clientX - g.px; if (Math.hypot(dx, e.clientY - g.py) > 8) g.moved = true; if (g.moved) pick.ox = ovX(g.ox - dx * ovHalf() * 2 / innerWidth); return; }
    if (g.k === "none") return; const w = wallAt(e.clientX, e.clientY); if (!w) return;
    if (g.k === "move") { if (!g.moved && Math.hypot(e.clientX - g.px, e.clientY - g.py) < 5) return; g.moved = true; admMove(g.A, { x: w[0] + g.dx, y: w[1] + g.dy }); }
    else if (g.k === "size") { g.moved = true; admMove(g.A, { w: cl(g.w0 * Math.hypot(w[0] - g.A.t.x, w[1] - g.A.t.y) / g.d0, .6, 6) }); }
    else if (g.k === "turn") { g.moved = true; let d = (Math.atan2(w[1] - g.A.t.y, w[0] - g.A.t.x) - g.a0) * 180 / Math.PI; d = ((d + 540) % 360) - 180; let tr = cl(g.t0 + d, -45, 45); if (Math.abs(tr) < 2) tr = 0; admMove(g.A, { turn: tr }); } });
  const admUp = e => { if (!admPtr.delete(e.pointerId)) return; const g = adm.g; if (!g) return;
    if (g.k === "pinch") { if (g.moved) admSave(g.A, g.was); adm.g = admPtr.size ? { k: "none" } : null; return; }
    if (g.k === "none") { if (!admPtr.size) adm.g = null; return; }
    adm.g = null;
    if (g.k === "pan") { if (!g.moved && e.type === "pointerup") admTap(e); return; }
    if (g.moved) admSave(g.A, g.was); };
  pickEl.addEventListener("pointerup", admUp); pickEl.addEventListener("pointercancel", admUp);
  function admTap(e) { const w = wallAt(e.clientX, e.clientY); if (!w) return; const A = admHit(w[0], w[1]); if (A) { admSelect(A.t.id); return; } if (adm.sel || adm.undo) { admSelect(null); return; }
    const b = pick.wall || pick.full ? pickView() : AREA; if (w[0] < b.x0 || w[0] > b.x1 || w[1] < b.y0 || w[1] > b.y1) return; admMake(w[0], w[1]); }
  let admKeyT = 0, admWas = null;
  function admKey(e) { const A = adm.sel && adm.map.get(adm.sel), a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!A || !a) return; e.preventDefault(); const st = e.shiftKey ? .5 : .1;
    admWas = admWas || admSpot(A.t); admMove(A, { x: A.t.x + a[0] * st, y: A.t.y + a[1] * st }); clearTimeout(admKeyT); admKeyT = setTimeout(() => { const was = admWas; admWas = null; admSave(A, was); }, 600); }
  window.admTest = { // for the admin check
    state: () => ({ on: adm.on, view: adm.view, make: adm.make, here: adm.here, wall: pick.wall ? "workshop" : "street", full: pick.full, sel: adm.sel, chip: !admChip.hidden, chipNote: admNote.textContent, bar: !admSelBar.hidden, buttons: [...admSelBar.querySelectorAll("button")].filter(b => !b.hidden).map(b => b.textContent), hint: pickHint.textContent, mode: pick.mode, ui: pick.ui, fail: adm.fail,
      frames: admFramesEl.children.length, cancel: pickCancel.textContent, handles: !admSizeH.hidden && !admTurnH.hidden, own: tagMesh.visible, tags: [...adm.map.values()].map(A => ({ id: A.t.id, status: A.t.status, name: A.t.name, wall: A.t.wall, x: A.t.x, y: A.t.y, w: A.t.w, turn: A.t.turn, drawn: A.drawn, framed: !!A.f })) }),
    at: id => { const A = adm.map.get(id); camera.updateMatrixWorld(); const [x, y] = proj(V(A.t.x, A.t.y, 0)); return { x, y }; },
    bare: () => { camera.updateMatrixWorld(); for (let y = AREA.y1 - 1; y > AREA.y0 + 1; y -= .4) for (let x = AREA.x0 + 1; x < AREA.x1 - 1; x += .4) { if (admHit(x, y) || kept(...inArea(x, y))) continue; const [px, py] = proj(V(x, y, 0)); if (px > 80 && px < innerWidth - 80 && py > 140 && py < innerHeight - 140) return { x: px, y: py }; } return null; },
    handle: which => { const r = (which === "size" ? admSizeH : admTurnH).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
    look: id => { pick.ox = ovX(adm.map.get(id).t.x); }, open: admOpen, here: admHere, face: () => { const f = admFace(); return { shop: f.shop, x: +f.x.toFixed(2), y: +f.y.toFixed(2) }; }, fit: (wall, x, y, w, h) => admFit(wall, x, y, w, h), at3: id => { const A = adm.map.get(id); camera.updateMatrixWorld(); const [x, y] = proj(V(A.t.x, A.t.y, A.t.wall === "workshop" ? WZ : 0)); return { x, y }; }, frame: () => ({ x: tag.x, y: tag.y, z: tagMesh.position.z }), kept: () => kept(pick.x, pick.y), scene: () => scene.children.filter(c => c.type === "Group").length };
  tagStore(true);
  window.tagTest = { // for the tagit check
    frameBox: () => { const r = pickFrame.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; },
    state: () => ({ stage: tag.stage, strokes: tag.strokes.length, points: tagCount(), playing: !!tag.play, shown: tagMesh.visible, wet: +tag.wet.toFixed(2), name: tag.name,
      saved: (() => { try { return !!localStorage.getItem(TAG_KEY); } catch (_) { return false; } })(), leave: !leaveB.hidden, lost: !!tag.lost, robot: !!tag.robot, note: +tagNote.style.opacity === 1 ? tagNote.textContent : null,
      sent: (() => { try { return JSON.parse(localStorage.getItem(TAG_KEY)).sent || null; } catch (_) { return null; } })(), id: (() => { try { return JSON.parse(localStorage.getItem(TAG_KEY)).id || null; } catch (_) { return null; } })() }),
    held: () => HELD.length, layer: () => storeW && { stretches: storeW.want, up: storeW.done, shown: storeW.meshes.filter(m => m && m.material.map !== wallEmpty).length }, store: () => document.documentElement.dataset.storeTags || null, paintAt: (u, v) => tgc.getImageData(u, v, 1, 1).data[3], size: [TW, TFH, TH], drips: () => tag.strokes.reduce((n, s) => n + s.dr.length, 0), running: () => tag.runs.length };
  // the clock light (Tom 11-23): the start wall and the end are lit by the visitor's own time: day 07-18, night 19-06, a blend in 06-07 and 18-19. ?hour=13.5 forces one
  const HOUR_Q = new URLSearchParams(location.search).get("hour");
  function dayNow() { const d = new Date(), h = HOUR_Q !== null && HOUR_Q !== "" && isFinite(+HOUR_Q) ? ((+HOUR_Q % 24) + 24) % 24 : d.getHours() + d.getMinutes() / 60; return sm(cl(h - 6)) * (1 - sm(cl(h - 18))); }
  function clockLight(k, kd = k, kf = kd) { skyU.uDay.value = Math.max(0, kd); if (kd <= 0) return; const n = 1 - k, nd = 1 - kd, cf = cityFar.material.color.r; // k: the light inside the workshop's own reach, kd: the day out of doors (Tom 11-27, the door view by day was black: the sky, the haze and the site's lamps follow the day, whatever the camera's place) // day: the street light, the work light and the stair lights off, the sun and the morning sky on
    lamp.intensity *= n; pool.intensity *= n; bulbM.emissiveIntensity *= n; work.intensity *= n; lamp2.intensity *= n; stairLight.intensity *= n; siteLamps.forEach(l => l.intensity *= nd); siteLights(nd);
    sky.color.lerp(SKYM, k); sky.groundColor.lerp(GNDM, k); sky.intensity += (.75 - sky.intensity) * k; sun.intensity = 2.1 * k; scene.background.lerp(BGM, kd); scene.fog.color.lerp(FOGM, kf);
    lens.uniforms.uAper.value += (.5 - lens.uniforms.uAper.value) * k; cityFar.material.color.setScalar(cf + (1 - cf) * kd); skyU.uBg.value.copy(scene.background); }
  document.documentElement.dataset.day = dayNow().toFixed(2); // the checks read it
  function morning(now, sv, cp, look) { // after endCam: past EDGE, in close to the bare wall, the change to the visitors' wall, the light
    const dn = dayNow(); paintTone(dn); // the spray's colour follows the clock, as the light does (the clock read once a frame)
    // by day the start wall's haze is thinner (as at the end, where the painting is 16 m away and the opening's haze would wash it out): the start's line is 16 m from the camera and the day's pale fog
    // lifted its dark paint to a mid blue as light as the wall (1.1:1); by sv ~50 the walk's own haze is back
    if (sv < 1060 && !pick.mode && !endS.show) scene.fog.density = .04 - .026 * dn * (1 - sm(cl((sv - 12) / 36)) * (1 - sm(cl((sv - 40) / 20)) * (1 - sm(cl((sv - 486) / 54))))); // (Tom 11-27) and the street's wall, 13 m from a phone, is as thin as the start's from sv 60 to 486, back to the walk's own by the garage's way in (540): the day's haze made its paint pale
    const day = sv >= CUT;
    // no landing, no flash (Tom 11-23, no zoom 11-24): past EDGE the street is the bare stretch's twin, moved by SEAM_D (the same concrete, the same lamp over it),
    // and its end is the visitors' wall, the page's seam. The page's top shows
    // that same wall, so scrolling down past the end jumps there, and scrolling up from the wall jumps here; nothing turns back, nothing shows
    if (sv > 1060 && !pick.mode) { scene.fog.density = .04; lens.uniforms.uAper.value = 1; }
    if (day) { const k = sm(cl((sv - CUT) / (SV_MAX - 6 - CUT))); 
      // back at the start wall in the visitor's own light (Tom 11-23): the night is the start's own set-up, the clock blends it to day
      lamp.intensity = 5.5; pool.intensity = 9; bulbM.emissiveIntensity = 2.2; work.intensity = 4.2 * .3; stairLight.intensity = 0;
      sky.color.copy(SKY0); sky.groundColor.copy(GND0); sky.intensity = .35; sun.intensity = 0; scene.background.copy(BG0); scene.fog.color.copy(FOG0); lens.uniforms.uAper.value = 1; cityFar.material.color.setScalar(.25);
      if (sv >= SV_MAX - 4 && introOver && !pick.mode && !sheetOpen) scrollTo(0, 8); // the loop: the page's top shows the same wall, then the pole, the start
      clockLight(dn); }
    else { sun.intensity = 0; sky.groundColor.copy(GND0); scene.background.copy(BG0); { const dv = look.clone().sub(cp), fo = sm(cl((dv.z / Math.max(.001, dv.length()) + .1) / .6)), kd = dn * startDay, k = kd * (1 - shop.ins); clockLight(k, kd, k + (kd - k) * fo); } } // by day the sun comes up only as the start's paint shows the wall // the street is in the clock's light all along; inside the workshop it has its own warm light (Tom 11-26)
    endReady = false; // no end landing any more (Tom 11-23): Leave your tag lives on the visitors' wall
    if (document.documentElement.dataset.endReady !== (endReady ? "1" : "0")) document.documentElement.dataset.endReady = endReady ? "1" : "0"; // the checks wait for it
    endWallState(now, false);
    sun.intensity *= 1 - .97 * shop.ins; sky.intensity *= 1 - .6 * shop.ins; siteFill(skyU.uDay.value); } // the street outside the door still has its day: the container and the ground there are lit from outside // inside the workshop the day's sun and sky are mostly shut out
  // the camera's way: along the street to the garage door, in through it, a stop in front of each tool on the workshop's back wall, out through the far door,
  // on to EDGE, on towards the sunrise (then morning() cuts to the opening wall).
  const stop = (x, y, z, ly, lz = 0) => [V(x + .1, y, z), V(x, ly, lz)];
  // the visitors' wall's street light (Tom 11-23: one more light, no swing) is lamp2, which is off wherever that wall is in view: at the epaRadar wall on the
  // walk, at the visitors' wall (and the start beside it) and at its twin past EDGE, where the walk changes from one to the other
  const L2_VIS = [V(-18.6, GROUND + 6.35, 3.7), V(-11, 1.2, 0)], L2_EPA = [lamp2.position.clone(), lamp2.target.position.clone()];
  function lamp2At(sv) { const vis = sv < 4, twin = !vis && sv > 1040;
    if (!vis && !twin) { lamp2.position.copy(L2_EPA[0]); lamp2.target.position.copy(L2_EPA[1]); lamp2.angle = .62; lamp2.penumbra = .75; return; }
    const d = twin ? SEAM_D : V(); lamp2.position.copy(L2_VIS[0]).add(d); lamp2.target.position.copy(L2_VIS[1]).add(d); lamp2.angle = .9; lamp2.penumbra = .75; lamp2.intensity = 6.2;
    }
  // the wash (R3): the visitors' lamp's own pool on the wall under it, at the page's top; past EDGE the same light moved by SEAM_D lights the way to
  // its twin, so the walk's end and the page's top are lit the same (no new light: off everywhere between)
  const WASH_TOP = () => [V(VPOST.x - .6, GROUND + 6.2, VPOST.z + 1.25), V(BARE[1].x + .4, GROUND + 1.2, 0)];
  function washAt(sv, top) { const end = sv > 990, d = end ? SEAM_D : V(), w = WASH_TOP(); washL.position.copy(w[0]).add(d); washL.target.position.copy(w[1]).add(d);
    washL.intensity = 2.6 * (end ? sm(cl((sv - 1000) / 25)) : sm(cl(top / .3))); }
  const SITE_VIEW = 3 /* m: the width a phone sees of the container at its stop, so the longest link (mjukvaruutvecklare.com, 2.45 m) is whole on the screen as the camera pans (Tom 11-29) */, edgeStop = () => N_ ? [V(SITE.CX, G3 + 1.55, SITE.ZF - SITE_VIEW / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect)), V(SITE.CX + .1, G3 + 1.35, SITE.ZF)] /* the tap areas are padded to 48 px whatever the distance (placeHots) */ : [V(SITE.CX, G3 + 1.5, .9), V(SITE.CX + .1, G3 + 1.3, SITE.ZF)]; // (Tom 11-27) the building site: (round 5: read again each time the glides below are made, and they are made again when the screen's height changes) outside the back door, the container straight across, the phone a little nearer the door
  const VISIT = NARROW ? [V(-12, 2.4, 15), V(-12, 1.9, 0)] : [V(-12, 2.2, 14.5), V(-12, 1.6, 0)];
  const BARE = NARROW ? [V(-19.5, 2.6, 8), V(-19.5, 2.4, 0)] : [V(-21.2, 2.6, 8), V(-21.2, 2.4, 0)], BARE_T = BARE.map(v => v.clone().add(SEAM_D)); // R3: the page's top and the walk's end, the same view: the visitors' lamp post and the wall under it, left of the tags, the street out of view
  // the stop-motion stencil (Tom 11-24, card B of the front-turn round): his head turn, 22 frames sprayed in three layers (cream, blue, night), on the bare
  // wall left of the visitors' lamp post: the page's top, and its twin past EDGE that the walk ends on (one material, so both always show the same frame).
  // 8 frames a second with a small wobble; it looks where the pointer is, and without one it looks round by itself. The frames are made from Tom's own
  // photos; Tom said 11-24 they may be published (assets/stencil). Where they don't load, nothing is drawn.
  const STEN = { n: 22, h: NARROW ? 2.5 : 3, x: NARROW ? BARE[1].x - .7 : BARE[1].x - 1.2, y: GROUND + 4.3, frames: [], f: 11, dir: 1, step: -1, at: -1e9 };
  { const w = STEN.h * 512 / 543, mat = wallBump(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2, visible: false,
      normalMap: tex("assets/wall4_nor_gl.jpg", false, w / TILE, STEN.h / TILE, (STEN.x - w / 2 - (WX - WW / 2)) / TILE, (STEN.y - STEN.h / 2 - GROUND) / TILE), normalScale: new THREE.Vector2(.4, .4) }));
    STEN.mat = mat; STEN.meshes = [V(), SEAM_D].map(d => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, STEN.h), mat); m.position.set(STEN.x + d.x, STEN.y + d.y, .002); scene.add(m); return m; });
    // the 22 frames are asked for at once in the walk's queue, behind every painting (prio: the walk shows them only at its far end), and each goes on after the tip, one by one
    let got = 0, lost = 0;
    for (let i = 0; i < STEN.n; i++) { const f = `assets/stencil/s${String(i).padStart(2, "0")}.webp`, bytes = LOADER.url(f, { group: "walk", prio: 30 + i }); bytes.catch(() => {}); // no handler until the tip: not an unhandled rejection
      LATE.run(() => bytes.then(bu => LATE.img(bu)).then(img => { LOADER.release(f); const t = new THREE.Texture(img); t.needsUpdate = true; t.encoding = THREE.sRGBEncoding; t.anisotropy = maxAniso; STEN.frames[i] = t; LATE.up(() => { renderer.initTexture(t); LATE.got(); // each frame goes to the graphics card on its own turn, not all 22 in one frame (145 ms)
      if (++got === STEN.n) { mat.map = STEN.frames[STEN.f]; mat.opacity = 0; STEN.t0 = performance.now(); mat.visible = true; mat.needsUpdate = true; } }, true); }, () => { LOADER.release(f); LATE.got(); if (!lost++) console.info("The stencil is off: a frame in media/stencil didn't load."); })); } }
  addEventListener("pointermove", () => STEN.at = performance.now());
  function stencilTick(now, cp) { if (!STEN.mat.visible) return; const near = cp.x < -8 || cp.x > 80; STEN.meshes.forEach(m => m.visible = near); if (!near) return; STEN.mat.opacity = REDUCED ? 1 : cl((now - STEN.t0) / 700); // it comes up on its wall when its frames are in, never pops
    const step = Math.floor(now / 125); if (step === STEN.step) return; STEN.step = step;
    if (REDUCED) STEN.f = 11; else if (now - STEN.at < 2500) STEN.f = Math.round((mx * .5 + .5) * (STEN.n - 1)); else { STEN.f += STEN.dir; if (STEN.f >= STEN.n - 1 || STEN.f <= 0) STEN.dir *= -1; STEN.f = cl(STEN.f, 0, STEN.n - 1); }
    STEN.mat.map = STEN.frames[STEN.f]; const j = REDUCED ? [0, 0, 0] : [(Math.random() - .5) * .02, (Math.random() - .5) * .02, (Math.random() - .5) * .008];
    STEN.meshes.forEach((m, k) => { m.position.set(STEN.x + j[0] + (k ? SEAM_D.x : 0), STEN.y + j[1] + (k ? SEAM_D.y : 0), .002); m.rotation.z = j[2]; }); }
  // the way through the workshop (Tom 11-26): to the door, through it, then a stop in front of each tool, out by the far door
  const DOOR_X = (DOOR_A[0] + DOOR_A[1]) / 2, EXIT_X = (DOOR_B[0] + DOOR_B[1]) / 2;
  const STICKER_LEFT = parseFloat(tok("--look-sticker-left")); if (!(STICKER_LEFT >= 104)) throw new Error("Couldn't read --look-sticker-left from tokens.css (the Write to me sticker's left edge, 104 px at the least)"); // read once at load, as the colours are (tokHex)
  const TOOL_D = 7.6; // (Tom 11-27) phone: 7.6 m from the wall, not 8.2: a piece fills the screen's width whole, the one next to it is all but out of view, and the scroll pans across (panAt)
  const toolStop = (x, floor) => N_ ? stop(x, floor + 1.55, WZ + TOOL_D, floor + 1.95, WZ) : stop(x, floor + 1.3, WZ + 7.6, floor + 1.75, WZ);
  // the two moves through the door (Tom 11-26, cause D: "the camera dips to the floor going in", and the same coming out): each is ONE glide from one stop to
  // the next, eased once at its ends. The camera moves on a smooth line through the middle of the doorway; its heading and its look up or down are turned as
  // ANGLES (never a point lerped between two walls, which swings past the camera's feet), its height changes evenly: never a dip. `turn` is how far (rad) the
  // head is turned to the right (minus: to the left) of the straight line from the one heading to the other, at a few places on the way (u, rad), smoothly between them.
  const turnAt = (k, u) => { if (!k) return 0; let i = 0; while (i < k.length - 2 && u > k[i + 1][0]) i++;
    const m = j => { const a = k[Math.max(0, j - 1)], b = k[Math.min(k.length - 1, j + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); }, [u0, h0] = k[i], [u1, h1] = k[i + 1], d = u1 - u0, s = cl((u - u0) / d);
    return (2 * s ** 3 - 3 * s * s + 1) * h0 + (s ** 3 - 2 * s * s + s) * d * m(i) + (3 * s * s - 2 * s ** 3) * h1 + (s ** 3 - s * s) * d * m(i + 1); };
  const glide = (P0, L0, P1, L1, via, turn = null) => { const flat = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
    return { P0, P1, L0, L1, turn, path: new THREE.CatmullRomCurve3([V(P0.x, 0, P0.z), ...via, V(P1.x, 0, P1.z)], false, "centripetal"),
      p0: Math.atan2(L0.y - P0.y, flat(P0, L0)), p1: Math.atan2(L1.y - P1.y, flat(P1, L1)), h0: Math.atan2(L0.x - P0.x, P0.z - L0.z), h1: Math.atan2(L1.x - P1.x, P1.z - L1.z), d0: flat(P0, L0), d1: flat(P1, L1) }; };
  // (Tom 11-26: "so we don't get stuck") the pace is the street rail's: slow at the two stops, GLIDE_SLOW of its speed, but never standing still while the visitor scrolls.
  // It was a smoothstep, which crawls to nothing at both ends: a swipe just after a stop moved the camera almost not at all.
  const GLIDE_SLOW = .35, glideEase = t => t - (1 - GLIDE_SLOW) * Math.sin(2 * Math.PI * t) / (2 * Math.PI);
  function glideAt(w, t, cp, look) { const u = glideEase(t), at = w.path.getPointAt(u), y = w.P0.y + (w.P1.y - w.P0.y) * u;
    const dh = Math.atan2(Math.sin(w.h1 - w.h0), Math.cos(w.h1 - w.h0)), /* the turn between the two headings, wrapped into (-pi, pi]: the short way round, never the long */ h = w.h0 + dh * u + turnAt(w.turn, u), d = w.d0 + (w.d1 - w.d0) * u;
    cp.set(at.x, y, at.z); look.set(at.x + Math.sin(h) * d, y + Math.tan(w.p0 + (w.p1 - w.p0) * u) * d, at.z - Math.cos(h) * d); }
  // in: from raddavarfruberga's stop (CAM.F: the camera stands there from sv 540 on) to ttoolbox's, facing the back wall all the way
  const IN_A = 540, IN_B = U4[0].key, IN_END = toolStop(U4[0].x, WF); let inWay = null;
  const IN_TURN = [[0, 0], [.15, .25], [.3, .42], [.55, .1], [.7, 0], [1, 0]]; // phone (Tom 11-26): the head turns right to the garage door ~10 sv earlier; facing the wall straight on, its narrow view showed only street concrete and asphalt until the door was almost in front of the camera
  function wayIn(sv, cp, look) { const t = cl((sv - IN_A) / (IN_B - IN_A)); if (t <= 0) return;
    if (!inWay) { const [P0, L0] = CAM.F, [P1, L1] = IN_END; inWay = glide(P0, L0, P1, L1, [V(DOOR_X - .2, 0, 4.2), V(DOOR_X + .1, 0, .4), V(DOOR_X + .9, 0, -1.2)], N_ ? IN_TURN : null); }
    glideAt(inWay, t, cp, look); }
  // out (Tom 11-26: "getting out of the garage"): from tthermal's stop through the back door to EDGE's stop. It was two lerps of the look POINT, the first aimed at the
  // pavement outside the door, so the view fell to the floor, swung round and looked out over the street at nothing. Now the camera walks out through the middle of the
  // door with its head turned back to the lit workshop (the tools, the paintings; the room's end wall and the corner are bare, so they are never what it faces, and the
  // street has no sky behind it), then turns to the lit fence, along it first, then on to EDGE's stop.
  const OUT_A = U4[2].key, OUT_B = 965, /* it sets off at tthermal's stop: no stretch of scroll where nothing moves */ OUT_FROM = toolStop(U4[2].x, WF); let outWay = null; const outTurn = w => { const dh = Math.atan2(Math.sin(w.h1 - w.h0), Math.cos(w.h1 - w.h0)); let prev = null; // (round 4) the head turns to the right, along the room (its lit end, the door's slot), and then follows the door: it aims at the door's middle and, as the camera goes through, at the container behind it. It never faces the front wall beside the slot
  return Array.from({ length: 26 }, (_, i) => { const u = i / 25, p = w.path.getPointAt(u), k = sm(cl((p.z + 2) / 2.5)), m = sm(cl((u - .02) / .36)); let hT = Math.atan2(EXIT_X - p.x, p.z - k * SITE.ZF); if (prev !== null) while (hT - prev > Math.PI) hT -= 2 * Math.PI; else if (hT < 0) hT += 2 * Math.PI; while (prev !== null && prev - hT > Math.PI) hT += 2 * Math.PI; prev = hT;
    return [u, m * hT - dh * u]; }); };
  function wayOut(sv, cp, look) { const t = cl((sv - OUT_A) / (OUT_B - OUT_A)); if (t <= 0) return;
    if (!outWay || outWay.ih !== innerHeight) { const [P0, L0] = OUT_FROM, [P1, L1] = edgeStop(), ih = innerHeight; outWay = glide(P0, L0, P1, L1, [V(EXIT_X - 2.6, 0, -5.3), V(EXIT_X - 1, 0, -5.9), V(EXIT_X - .15, 0, -5.2), V(EXIT_X, 0, -4), V(EXIT_X, 0, .3)] /* (round 2) back from the front wall to a point 6 m in front of the door's middle, then straight through it, away from both jambs, to the stop across from it. (Tom 11-30: no back and forth) the corner is rounded over three points: with one sharp corner the curve swung 34 cm past the door's middle and back, and the head turned 5.5 degrees past the container and back */, null); outWay.turn = outTurn(outWay); outWay.ih = ih; }
    glideAt(outWay, t, cp, look); }
  const KEYS = [...U4.slice(1, 3).map(u => [u.key - 45, u.key, ...toolStop(u.x, WF)])], KEY_END = [1058, SV_MAX - 10, ...BARE_T]; /* R3 (Tom 11-24: no zoom): on along the street to the bare stretch past EDGE, the page's top's own view */
  const keyTo = (sv, cp, look, [a, b, P, L], ease = sm) => { const k = ease(cl((sv - a) / (b - a))); if (k > 0) { cp.lerp(P, k); look.lerp(L, k); } };
  // phone (Tom 11-27): from ttoolbox's stop to tthermal's the camera pans along the wall, even in the scroll (as the street wall's phone pan does, 90-rail.js), instead of holding at a stop and sliding to the next
  const PAN_A = IN_B, PAN_B = OUT_A, panAt = (sv, cp, look) => { if (sv <= PAN_A) return; const u = cl((paceOf(sv, 0, 1) - paceOf(PAN_A, 0, 1)) / (paceOf(PAN_B, 0, 1) - paceOf(PAN_A, 0, 1))), dx = (U4[2].x - U4[0].x) * u; cp.x += dx; look.x += dx; };
  // on from the container to the end wall (the bare stretch's view): out along the street, the head turning from the container by way of the street's +x to the wall (the garage doors' pace)
  let sweepW = null; const SWEEP_A = KEY_END[0], SWEEP_B = KEY_END[1];
  function sweepAt(sv, cp, look) { let t = cl((sv - SWEEP_A) / (SWEEP_B - SWEEP_A)); if (t <= 0) return; if (N_) t = Math.pow(t, .6); /* a phone's narrow view held two thirds of the blank container at sv 1076: it leaves sooner */ if (!sweepW || sweepW.ih !== innerHeight) { const [P0, L0] = edgeStop(); sweepW = glide(P0, L0, KEY_END[2], KEY_END[3], [V(SITE.CX + 6, 0, 3), V(SITE.CX + 16, 0, 5)]); sweepW.ih = innerHeight; } glideAt(sweepW, t, cp, look); }
  // phone at the container (Tom 11-29): the piece is the whole 7.76 m side and a phone sees about 2.5 m of it ("it doesn't have to fit in one screen"), so the camera pans along it
  // in the scroll: left to edgeflow.se, across the letters to mjukvaruutvecklare.com, back to the middle, so the arrival (wayOut) and the walk on (sweepAt) meet the same edgeStop
  const SITE_PAN = 2.6 /* m: the outer links' middles from the side's middle */, sitePan = (sv, cp, look) => { const u = cl((sv - OUT_B) / (SWEEP_A - OUT_B)); if (u <= 0 || u >= 1) return; const dx = SITE_PAN * Math.sin(2 * Math.PI * u); /* + x is the screen's left here (the camera looks to + z) */ cp.x += dx; look.x += dx; };
  function endCam(sv, cp, look) { wayIn(sv, cp, look); if (N_) panAt(sv, cp, look); else KEYS.forEach(k => keyTo(sv, cp, look, k)); wayOut(sv, cp, look); if (N_) sitePan(sv, cp, look); sweepAt(sv, cp, look); } // the last move on the street past EDGE has the garage doors' pace: slow at its ends, never standing still, never a crawl (Tom 11-27, audit N-2: the smoothstep it had made the middle of a long dark street fastest and the scroll for it was long)
  function endAt(now, sv, cp, look) { shopAt(now, sv, cp, look); const cx = cp.x;
    siteActive(sv > 815 && sv < 1160); siteOn(sm(cl((sv - 850) / 40))); /* on as you come, and it stays on behind you (a lamp doesn't go out as you walk away) */
    scene.fog.color.copy(FOG0); sky.color.copy(SKY0);
    const FADE = .8; // seconds a painting takes to come up on its wall
    // (Tom 11-26) a production piece keeps its numbers and plate while it is in view, not only at its stop: inView is how much of its painted box is on the screen
    const seen = u => { const [ax, , oa] = proj(u.B.at(u.bb[0], u.bb[3])), [bx, , ob] = proj(u.B.at(u.bb[2], u.bb[3])); return oa && ob ? Math.max(0, Math.min(innerWidth, bx) - Math.max(0, ax)) / Math.max(1, bx - ax) : 0; };
    const PROD_FROM = U4[0].key - 70, /* (Tom 11-26) the production comes up as the camera clears the door, all three pieces and the title tile together: the wall between two stops is never bare */ inGarage = sv > PROD_FROM && sv < 875, view = U4.map(u => u.tile && inGarage ? seen(u) : 0), most = view.indexOf(Math.max(...view)); // the plate: only the piece most in view has one
    U4.forEach((u, i) => { const near = u.tile ? view[i] > (NARROW ? .3 : .5) /* the pan passes a place where two pieces are half in view: one plate stays */ : Math.abs(cx - u.x) < (NARROW ? 3 : 5), here = u.tile ? inGarage : sv > u.key - 14 && sv < u.leave + 15;
      if (introOver && sv > (u.tile ? PROD_FROM : u.site ? 820 : u.key - 14) && !u.start && u.B.ready() && (!u.O || u.O.ready()) && (!u.X || u.X.ready())) { u.start = now; root.dataset.started = (+root.dataset.started || 0) + 1; } // once per visit
      const sec = u.start ? (REDUCED ? 99 : (now - u.start) / 1000) : -1, t0 = .35, k = sec < 0 ? 0 : REDUCED ? 1 : sm(cl((sec - t0) / FADE)), shown = k >= 1;
      if (k > 0 && !u.B.ready()) root.dataset.pops = (+root.dataset.pops || 0) + 1; u.B.m.visible = k > 0; u.B.m.material.opacity = k; if (u.X) { u.X.m.visible = k > 0; u.X.m.material.opacity = k; } if (u.O) { u.O.m.visible = k > 0; u.O.m.material.opacity = k; }
      placeHots(u.hots, u.links.map(l => l.box), u.B, shown && near && here);
      if (u.el) { const show = here && near && shown && sec > t0 + .2 + FADE, plate = show && (!u.tile || i === most); [u.el, u.l, u.c].forEach(e => e.style.opacity = plate ? 1 : 0);
        u.on = u.tile ? here && shown && (u.on ? view[i] > 0 : view[i] > .5) : show; u.parts.forEach((p, k) => p.fade(u.on && sec > t0 + .2 + FADE + k * .3)); // numbers sprayed on stay while any of the piece is on the screen
        if (plate) { if (NARROW) u.el.style.width = Math.min(innerWidth - 24 - STICKER_LEFT, 250) + "px"; /* narrower than the Write to me sticker's left edge */ } if (plate) pin(u.el, u.l, u.c, u.site ? (NARROW ? V(SITE.CX - .9, u.floor + .05, SITE.ZF - .6) : u.B.at(u.bb[2] - 80, u.bb[3])) : NARROW ? V(u.x - .9, u.floor + .05, (u.zw || 0) + .3) : u.B.at(u.bb[2] - 80, u.bb[3]), NARROW ? 10 : -20, NARROW ? 40 : 70); if (plate && NARROW) u.el.style.left = "12px"; } }); } // phone: on the floor below the wall, where nothing is painted

  svg.insertAdjacentHTML("beforeend", '<line id="l6"/><circle id="c6" r="4"/>');
  const tagFacts = document.getElementById("tagFacts"), l6 = svg.querySelector("#l6"), c6 = svg.querySelector("#c6");
  const lerpV = (a, b, t) => a.clone().lerp(b, t);
  const CAM = NARROW
    ? { A: [V(.4, 1.6, 18), V(0, 1.5, 0)], /* a third wider (Tom 11-23): tags above and round the mural are in the first picture */ B: [V(2.9, 2.1, 18), V(.6, .65, 0)], /* phone (Tom 11-27): the street's wall is one slow pan (90-rail.js sets the camera's x from the scroll between sv 60 and 486): 5 m of it across the screen, letters, tags and numbers sharp; C and E are the left and the right end of the pan */
      C: [V(WX_(134) + 2.65, G3 + 2, 12.9), V(WX_(134) + 2.65, G3 + 1.9, 0)], D: [V(WX_(2000), G3 + 2, 12.9), V(WX_(2000), G3 + 1.9, 0)], E: [V(WX_(4000) - 2.7, G3 + 2, 12.9), V(WX_(4000) - 2.7, G3 + 1.9, 0)], F: [V(28.8, -.5 - 2 * DROP, 17.5), V(28.8, -.7 - 2 * DROP, -1)] }
    : { A: [V(1.3, 1.4, 14.6), V(.1, 1.3, 0)], /* a third wider (Tom 11-23): the wall round the mural, where the visitors' tags go, is in the first picture */ B: [V(5, 3.2, 15.6), V(1.2, -.4, 2)], C: [V(EX + .4, EY + .5, 12.2), V(EX + .3, EY + .2, 0)], D: [V(EX + 1.8, EY + .4, 11.8), V(EX + 1.7, EY + .1, 0)], E: [V(RX + .2, .1 - 2 * DROP, 13.2), V(RX + .3, -.5 - 2 * DROP, 0)], F: [V(29.5, -.1 - 2 * DROP, 11.4), V(29.6, -.7 - 2 * DROP, -1)] }; // the two pieces, each whole; F is where the camera stood before the street was one wall (x 29.5), so the way into the garage is the one it was
