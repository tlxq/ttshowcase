  // ---- Names on hover or tap (Tom 11-29). A tag's name is no longer painted under it on the wall: a laptop pointer over a tag, or a tap on a phone, opens a small label under it.
  // The hit test is the tag's own box on its wall (x, y, w, turn from the store's list; Tom's view and the visitor's own tag too), not the pictures. Nothing here acts on a tap by itself.
  // The visitor's OWN tag also offers "Take it down" (asked first: it can't be put back, signum L4). Not while the tag tool is open.
  const nameLbl = document.getElementById("nameLbl"), nameTxt = document.getElementById("nameTxt"), nameAsk = document.getElementById("nameAsk"), nameDownB = document.getElementById("nameDownB"),
    nameKeepB = document.getElementById("nameKeepB"), nameGoB = document.getElementById("nameGoB"), nameList = document.getElementById("nameList"),
    downBox = document.getElementById("downBox"), downIn = document.getElementById("downIn"), downCopy = document.getElementById("downCopy"), downClose = document.getElementById("downClose");
  const nm = { sel: null, sticky: false, ptr: null, type: "mouse", timer: 0, raf: 0, inLbl: false, ask: false, busy: false, err: false, key: "", font: false };
  function nameOwn() { if (NAMES.ownStale) { NAMES.ownStale = false; const o = tagSaved(), w = o && Number.isFinite(o.w) ? o.w : FRAME.w; NAMES.own = o && tagMesh.visible ? { id: o.sent === "yes" && typeof o.id === "string" ? o.id : null, name: typeof o.name === "string" ? o.name.slice(0, 24) : "", x: o.x, y: o.y, w, turn: 0, wall: "street", own: true } : null; } return NAMES.own; }
  function nameSpots() { if (adm.on) return [...adm.map.values()].map(A => A.t); const own = nameOwn(); return own ? [...NAMES.list, own] : NAMES.list; }
  // the newest tag under the point: the pointer's ray meets the tag's wall (street z 0, workshop WZ), and the point is tested against the frame turned back to square
  const nameBlocked = () => pick.mode && !(adm.on && adm.view && !adm.make); // the tag tool is open (Tom's own view of the wall is not that)
  function nameAt(cx, cy) { if (nameBlocked()) return null; const spots = nameSpots(); if (!spots.length) return null;
    const v = V(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2, .5).unproject(camera), o = camera.position, dz = v.z - o.z; if (!dz) return null; let best = null;
    for (const t of spots) { const k = ((t.wall === "workshop" ? WZ : 0) - o.z) / dz; if (!(k > 0)) continue;
      const dx = o.x + (v.x - o.x) * k - t.x, dy = o.y + (v.y - o.y) * k - t.y, r = (t.turn || 0) * Math.PI / 180, u = dx * Math.cos(r) + dy * Math.sin(r), w = -dx * Math.sin(r) + dy * Math.cos(r);
      if (Math.abs(u) <= t.w / 2 && Math.abs(w) <= t.w * FRAME.h / FRAME.w / 2 && (t.name || t.own)) best = t; }
    return best; }
  function nameFill() { const t = nm.sel, own = !!(t && t.own && t.id); nameTxt.textContent = t ? (t.name || "Your tag") : ""; nameAsk.hidden = !nm.ask; nameKeepB.hidden = nameGoB.hidden = !nm.ask; nameDownB.hidden = !own || nm.ask;
    nameAsk.textContent = nm.err ? "Couldn't take your tag down. Try again" : "Take your tag down? It can't be put back."; if (nm.err) { nameAsk.hidden = false; nameKeepB.hidden = nameGoB.hidden = false; }
    nameGoB.textContent = nm.busy ? "Taking down…" : "Take it down"; nameGoB.disabled = nm.busy; nameLbl.classList.toggle("act", own); }
  function nameShow(t, sticky) { clearTimeout(nm.timer); nm.timer = 0; if (t !== nm.sel) { nm.ask = false; nm.err = false; } nm.sel = t; nm.sticky = !!sticky; if (!nm.font) { nm.font = true; document.fonts.load(TAG_FONT).catch(() => {}); } nameFill(); nameTick(); }
  function nameHide() { clearTimeout(nm.timer); nm.timer = 0; nm.sel = null; nm.sticky = false; nm.ask = false; nm.err = false; nm.inLbl = false; nameLbl.style.opacity = 0; nameLbl.classList.remove("act"); }
  function nameLater() { if (nm.timer || nm.sticky || nm.ask) return; nm.timer = setTimeout(() => { nm.timer = 0; if (!nm.inLbl && !nm.sticky && !nm.ask) nameHide(); }, 250); }
  function nameHover() { nm.raf = 0; if (!nm.ptr || nm.type !== "mouse") return; const t = nameAt(nm.ptr[0], nm.ptr[1]);
    if (t) { if (t !== nm.sel) nameShow(t, false); else { clearTimeout(nm.timer); nm.timer = 0; } } else if (nm.sel && !nm.inLbl) nameLater(); }
  addEventListener("pointermove", e => { nm.type = e.pointerType || "mouse"; if (nm.type !== "mouse") return; nm.ptr = [e.clientX, e.clientY]; if (!nm.raf) nm.raf = requestAnimationFrame(nameHover); });
  addEventListener("pointerdown", e => { nm.type = e.pointerType || "mouse"; });
  document.addEventListener("pointerleave", () => { nm.ptr = null; nameLater(); });
  nameLbl.addEventListener("pointerenter", () => { nm.inLbl = true; clearTimeout(nm.timer); nm.timer = 0; }); nameLbl.addEventListener("pointerleave", () => { nm.inLbl = false; nameLater(); });
  // a tap: on a tag it opens its label, anywhere else it closes it; it does nothing else
  addEventListener("click", e => { if (nm.type === "mouse" || nameBlocked()) return; if (e.target.closest("#nameLbl, #downBox, button, a, input, #pick")) return; const t = nameAt(e.clientX, e.clientY); if (t) nameShow(t, true); else if (nm.sel) nameHide(); });
  function nameTick() { const spots = nameSpots(), key = spots.length + ":" + (spots.length ? spots[spots.length - 1].id : ""); if (key !== nm.key) { nm.key = key; nameListFill(spots); }
    if (!nm.sel) return; if (nameBlocked() || !spots.includes(nm.sel)) { nameHide(); return; }
    const t = nm.sel, h = t.w * FRAME.h / FRAME.w, a = (t.turn || 0) * Math.PI / 180, [x, y, front] = proj(V(t.x + Math.sin(a) * h / 2, t.y - Math.cos(a) * h / 2, t.wall === "workshop" ? WZ : 0));
    const on = front && x > 0 && x < innerWidth && y > 0 && y < innerHeight; if (on) { nameLbl.style.left = cl(x - nameLbl.offsetWidth / 2, 12, innerWidth - nameLbl.offsetWidth - 12) + "px"; nameLbl.style.top = cl(y + 8, 12, innerHeight - nameLbl.offsetHeight - 12) + "px"; }
    nameLbl.style.opacity = on ? 1 : 0; }
  // the names on the wall for a screen reader (the pictures carry none): a hidden list, rebuilt when the tags change
  function nameListFill(spots) { nameList.replaceChildren(...[...new Set(spots.map(t => t.name).filter(Boolean))].slice(0, 80).map(n => Object.assign(document.createElement("li"), { textContent: n }))); }
  function nameListSync() { nm.key = ""; nameListFill(nameSpots()); }
  // Take it down: asked first, then the store removes the tag only for this device's id; after it the saved tag is gone and a new one may be made
  nameDownB.addEventListener("click", () => { nm.ask = true; nm.err = false; nameFill(); });
  nameKeepB.addEventListener("click", () => { nm.ask = false; nm.err = false; nameFill(); if (nm.type === "mouse") nameLater(); });
  nameGoB.addEventListener("click", async () => { const o = tagSaved(), device = tagDevice(); if (!o || !o.id || !device || nm.busy) return; nm.busy = true; nm.err = false; nameFill(); let r = null;
    try { r = await fetch("/api/tags", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ do: "takedown", id: o.id, device }) }); } catch (_) {}
    nm.busy = false; if (!r || !(r.ok || r.status === 404)) { nm.err = true; nameFill(); return; } // 404: the tag is not on the wall any more, so there is nothing left to keep
    try { localStorage.removeItem(TAG_KEY); } catch (_) {} NAMES.ownStale = true; tag.strokes = []; tag.name = ""; tag.cur = null; tag.play = null; tag.putAt = 0; tag.robot = tag.blocked = false; tagNote.textContent = ""; tagMesh.visible = false; tagRedraw(); leaveB.hidden = false; downBox.style.opacity = 0; downBox.hidden = true; nameHide(); nameListSync(); });
  // the link that takes the tag down later, shown once after it is sent (the store's answer carries it)
  function downShow(path) { downIn.value = location.origin + path; downCopy.textContent = "Copy link"; downBox.hidden = false; requestAnimationFrame(() => { downBox.style.opacity = 1; }); }
  downIn.addEventListener("focus", () => downIn.select());
  downCopy.addEventListener("click", async () => { try { await navigator.clipboard.writeText(downIn.value); downCopy.textContent = "Copied"; } catch (_) { downIn.focus(); downIn.select(); downCopy.textContent = "Couldn't copy the link. Select it and copy it by hand"; } });
  window.nameTest = { // for the tagstore check
    center: id => { const t = nameSpots().find(s => s.id === id); if (!t) return null; const [x, y, f] = proj(V(t.x, t.y, t.wall === "workshop" ? WZ : 0)); return f && x > 40 && x < innerWidth - 40 && y > 40 && y < innerHeight - 40 ? { x, y } : null; },
    label: () => ({ text: nameLbl.textContent, opacity: +nameLbl.style.opacity, buttons: [...nameLbl.querySelectorAll("button")].filter(b => !b.hidden).map(b => b.textContent) }),
    list: () => [...nameList.children].map(li => li.textContent), link: () => downBox.hidden ? null : downIn.value };
  downClose.addEventListener("click", () => { downBox.style.opacity = 0; downBox.hidden = true; });
