  // ---- Names on hover or tap (Tom 11-29). A tag's name is no longer painted under it on the wall: a laptop pointer over a tag, or a tap on a phone, opens a small label under it.
  // The hit test is the tag's own box on its wall (x, y, w, turn from the store's list; Tom's view and the visitor's own tag too), not the pictures. Nothing here acts on a tap by itself.
  // The visitor's OWN tag also offers "Delete tag", asked first in the centred question (it can't be put back, signum L4). Not while the tag tool is open.
  const nameLbl = document.getElementById("nameLbl"), nameTxt = document.getElementById("nameTxt"), nameDownB = document.getElementById("nameDownB"), nameList = document.getElementById("nameList"),
    downBox = document.getElementById("downBox"), downIn = document.getElementById("downIn"), downCopy = document.getElementById("downCopy"), downClose = document.getElementById("downClose"),
    askEl = document.getElementById("ask"), askT = document.getElementById("askT"), askL = document.getElementById("askL"), askE = document.getElementById("askE"), askNo = document.getElementById("askNo"), askGo = document.getElementById("askGo");
  const nm = { sel: null, sticky: false, ptr: null, type: "mouse", timer: 0, raf: 0, inLbl: false, key: "", font: false };
  // The question before anything that can't be undone (signum L4): a centred plate, a question title, one line, Cancel and the destructive button. Cancel has the focus, the destructive one is never the default.
  // run() does the thing and answers true when it worked; when it did not, the dialog stays with its error line and the button says what to try again.
  const ask = { run: null, busy: false, go: "", busyWord: "", fail: "", from: null };
  function askOpen(title, line, go, busyWord, fail, run) { Object.assign(ask, { run, busy: false, go, busyWord, fail, from: document.activeElement }); askT.textContent = title; askL.textContent = line; askE.hidden = true; askGo.textContent = go; askGo.disabled = false; askEl.hidden = false; askNo.focus({ preventScroll: true }); }
  function askClose() { askEl.hidden = true; ask.run = null; ask.busy = false; const f = ask.from; ask.from = null; if (f && f.isConnected && f.focus && !f.hidden) f.focus({ preventScroll: true }); }
  askNo.addEventListener("click", () => { if (!ask.busy) askClose(); });
  askGo.addEventListener("click", async () => { if (!ask.run || ask.busy) return; ask.busy = true; askE.hidden = true; askGo.disabled = true; askGo.textContent = ask.busyWord; let ok = false; try { ok = await ask.run(); } catch (_) {}
    ask.busy = false; if (ok) { askClose(); return; } askGo.disabled = false; askGo.textContent = ask.go; askE.textContent = ask.fail; askE.hidden = false; });
  addEventListener("keydown", e => { if (e.key === "Escape" && !askEl.hidden && !ask.busy) { e.preventDefault(); askClose(); } });
  // the words of Remove and block, the same as the review page's (api/tags.ts BLOCK_ASK)
  const BLOCK_TITLE = "Remove and block this tag?", BLOCK_LINE = "The tag is deleted and this device and address can't send a tag for 30 days.";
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
  function nameFill() { const t = nm.sel, own = !!(t && t.own && t.id); nameTxt.textContent = t ? (t.name || "Your tag") : ""; nameDownB.hidden = !own; nameLbl.classList.toggle("act", own); }
  function nameShow(t, sticky) { clearTimeout(nm.timer); nm.timer = 0; nm.sel = t; nm.sticky = !!sticky; if (!nm.font) { nm.font = true; document.fonts.load(TAG_FONT).catch(() => {}); } nameFill(); nameTick(); }
  function nameHide() { clearTimeout(nm.timer); nm.timer = 0; nm.sel = null; nm.sticky = false; nm.inLbl = false; nameLbl.style.opacity = 0; nameLbl.classList.remove("act"); }
  function nameLater() { if (nm.timer || nm.sticky || !askEl.hidden) return; nm.timer = setTimeout(() => { nm.timer = 0; if (!nm.inLbl && !nm.sticky && askEl.hidden) nameHide(); }, 250); }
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
  // Delete tag: asked first, then the store removes the tag only for this device's id; after it the saved tag is gone and a new one may be made
  async function nameTakeDown() { const o = tagSaved(), device = tagDevice(); if (!o || !o.id || !device) return false; let r = null;
    try { r = await fetch("/api/tags", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ do: "takedown", id: o.id, device }) }); } catch (_) {}
    if (!r || !(r.ok || r.status === 404)) return false; // 404: the tag is not on the wall any more, so there is nothing left to delete
    try { localStorage.removeItem(TAG_KEY); } catch (_) {} NAMES.ownStale = true; tag.strokes = []; tag.name = ""; tag.cur = null; tag.play = null; tag.putAt = 0; tag.robot = tag.blocked = false; tagNote.textContent = ""; tagMesh.visible = false; tagRedraw(); leaveB.hidden = false; downBox.style.opacity = 0; downBox.hidden = true; nameHide(); nameListSync(); return true; }
  nameDownB.addEventListener("click", () => askOpen("Delete your tag?", "It comes off the wall and can't be put back.", "Delete tag", "Deleting…", "Couldn't delete your tag. Try again", nameTakeDown));
  // the link that takes the tag down later, shown once after it is sent (the store's answer carries it)
  function downShow(path) { downIn.value = location.origin + path; downCopy.textContent = "Copy link"; downBox.hidden = false; requestAnimationFrame(() => { downBox.style.opacity = 1; }); }
  downIn.addEventListener("focus", () => downIn.select());
  downCopy.addEventListener("click", async () => { try { await navigator.clipboard.writeText(downIn.value); downCopy.textContent = "Copied"; } catch (_) { downIn.focus(); downIn.select(); downCopy.textContent = "Couldn't copy the link. Select it and copy it by hand"; } });
  window.nameTest = { // for the tagstore check
    center: id => { const t = nameSpots().find(s => s.id === id); if (!t) return null; const [x, y, f] = proj(V(t.x, t.y, t.wall === "workshop" ? WZ : 0)); return f && x > 40 && x < innerWidth - 40 && y > 40 && y < innerHeight - 40 ? { x, y } : null; },
    label: () => ({ text: nameLbl.textContent, opacity: +nameLbl.style.opacity, buttons: [...nameLbl.querySelectorAll("button")].filter(b => !b.hidden).map(b => b.textContent) }),
    ask: () => askEl.hidden ? null : { title: askT.textContent, line: askL.textContent, err: askE.hidden ? null : askE.textContent, buttons: [askNo.textContent, askGo.textContent], focus: document.activeElement && document.activeElement.id },
    list: () => [...nameList.children].map(li => li.textContent), link: () => downBox.hidden ? null : downIn.value };
  downClose.addEventListener("click", () => { downBox.style.opacity = 0; downBox.hidden = true; });
