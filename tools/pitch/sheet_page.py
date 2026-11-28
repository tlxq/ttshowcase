"""Makes the whole-walk sheet's page (tools/pitch/sheet.sh): one row per moment, for each screen and light the base build's
picture beside this branch's, a changed pair marked. Changed = the mean difference is over LIMIT after a blur, so the
camera's handheld drift and the random paint runs don't count. A run that failed (its <view>.fail) is named at the top.
Usage: sheet_page.py <sheet dir> <base name> <branch name> [approved pictures folder]
Pair mode (tools/pitch/pair.sh): the moments are named sv<n>. With a folder of approved pictures, each pair becomes three: the approved picture,
master, this branch. The folder holds <n>-<laptop|phone>-<night|day>.png, or <n>-<laptop|phone>.png, or <n>.png (the most specific one wins).
It also writes the pictures agents read, each at most 1000 px on its long side: pair-<laptop|phone>-<night|day>.png (a row per moment, the same
columns as the page), or one per moment, pair-<screen>-<sv>.png, when several moments would make that too tall to read."""

import html
import pathlib
import shutil
import subprocess
import sys

LIMIT = 0.04  # mean difference after a blur: drift and the random paint runs stay under ~0.035 (the pole's close-up); #77's new light aim was 0.05-0.06

root = pathlib.Path(sys.argv[1])
base, branch = sys.argv[2], sys.argv[3]
approved = pathlib.Path(sys.argv[4]) if len(sys.argv) > 4 else None
views = [(f"{w}-h{h}", f"{w}, {'night' if h == '23' else 'day'}") for w in ("laptop", "phone") for h in ("23", "12")]
moments = sorted({p.stem for p in root.glob("*/*/*.png") if p.parts[-3] != "approved"}, key=lambda m: (0, int(m[2:])) if m.startswith("sv") else (1, m))
fails = [f"{f.parent.name} {f.stem}: {f.read_text().strip()}" for f in sorted(root.glob("*/*.fail"))]


def diff(a, b):
    r = subprocess.run(["magick", str(a), str(b), "-blur", "0x3", "-compare", "-metric", "MAE", "-format", "%[distortion]", "info:"],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return None


def name(m):
    return m if m.startswith("sv") else m[3:]  # the sheet's moments are "04-epaRadar"; the pair's are "sv840"


def find_approved(m, v):
    """The approved picture for a moment on a screen, copied next to the pair so the page stands alone; None when there is none."""
    if approved is None or not m.startswith("sv"):
        return None
    n, (screen, hour) = m[2:], v.split("-h")
    word = "night" if hour == "23" else "day"
    for stem in (f"{n}-{screen}-{word}", f"{n}-{screen}", n):
        src = approved / f"{stem}.png"
        if src.exists():
            dst = root / "approved" / v / f"{m}.png"
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)
            return dst
    return None


def img(who, v, m, label):
    p = root / who / v / f"{m}.png"
    if not p.exists():
        return '<span class="gap">missing</span>'
    alt = html.escape(f"{base if who == 'base' else branch}, {label}, {name(m)}")
    return f'<a href="{who}/{v}/{m}.png"><img src="{who}/{v}/{m}.png" loading="lazy" alt="{alt}"></a>'


rows, changed = [], []
for m in moments:
    cells = []
    for v, label in views:
        a, b = root / "base" / v / f"{m}.png", root / "branch" / v / f"{m}.png"
        d = diff(a, b) if a.exists() and b.exists() else None
        word = "missing" if d is None else "changed" if d > LIMIT else "same"
        if word == "changed":
            changed.append(f"{name(m)} ({label})")
        title = "" if d is None else f' title="difference {d:.3f}, marked over {LIMIT}"'
        ap = find_approved(m, v)
        first = f'<a href="approved/{v}/{m}.png"><img src="approved/{v}/{m}.png" loading="lazy" alt="approved, {html.escape(label)}, {name(m)}"></a>' if ap else ""
        cells.append(f'<td class="{word}"><div class="pair">{first}{img("base", v, m, label)}{img("branch", v, m, label)}</div>'
                     f"<small{title}>{word}</small></td>")
    rows.append(f"<tr><th>{html.escape(name(m))}</th>{''.join(cells)}</tr>")

pair = any(m.startswith("sv") for m in moments)
head = "".join(f"<th>{label}<br><small>{'approved | ' if pair and approved else ''}{html.escape(base)} | {html.escape(branch)}</small></th>" for _, label in views)
summary = ("Changed: " + ", ".join(changed)) if changed else "Nothing changed beyond the camera's drift."
failed = "".join(f"<li>{html.escape(f)}</li>" for f in fails)
page = f"""<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Whole-walk sheet</title>
<style>body{{background:#111;color:#ddd;font:14px system-ui;margin:16px}}table{{border-collapse:collapse}}
td,th{{padding:6px;vertical-align:top;border:1px solid #333}}.pair{{display:flex;gap:4px}}img{{width:220px;display:block}}
td.changed,td.missing{{outline:3px solid #ff5a1f;outline-offset:-3px}}small{{color:#999}}.wrap{{overflow-x:auto}}
.gap{{display:block;width:220px;color:#ff5a1f}}.fail{{color:#ff5a1f}}</style>
<h1>Whole-walk sheet</h1><p>Left of each pair: {html.escape(base)}. Right: {html.escape(branch)}. Orange = changed or missing.</p>
<p>{html.escape(summary)}</p>{f'<p class="fail">Runs that failed:</p><ul class="fail">{failed}</ul>' if fails else ''}
<div class="wrap"><table><tr><th>moment</th>{head}</tr>{''.join(rows)}</table></div>"""
(root / "index.html").write_text(page, encoding="utf-8")


MAX = 1000  # px on the long side of every picture an agent reads (a bigger one costs thousands of tokens each time it is read)


def montage(files, cols, out, shrink=True):
    """Tiles `files` cols across, each tile narrow enough that the whole picture is at most MAX wide; the result never passes MAX either way."""
    tile = (MAX - 12 * cols) // cols
    subprocess.run(["magick", "montage", *files, "-tile", f"{cols}x", "-geometry", f"{tile}x+6+6", "-background", "#111", "-fill", "#ddd", "-pointsize", "14", "-depth", "8", str(out)], capture_output=True)
    if shrink:  # montage would resize its tiles, not the picture, so cap the finished one
        subprocess.run(["magick", str(out), "-resize", f"{MAX}x{MAX}>", str(out)], capture_output=True)


def long_side(path):
    r = subprocess.run(["magick", "identify", "-format", "%w %h", str(path)], capture_output=True, text=True)
    try:
        return max(int(x) for x in r.stdout.split())
    except ValueError:
        return 0


def strips():
    """The pictures an agent reads, each at most MAX px on its long side. Per screen: pair-<screen>.png, a row per moment with
    [approved] master branch across, each tile named under it. When several moments make that taller than MAX (a phone's usually do), one
    picture per moment instead: pair-<screen>-<sv>.png. The page (index.html) keeps its own sizes."""
    for old in root.glob("pair-*.png"):
        old.unlink()
    for v, label in views:
        screen = v.replace("-h23", "-night").replace("-h12", "-day")
        cols = 3 if (root / "approved" / v).is_dir() else 2
        rows = {}
        for m in moments:
            files = []
            for who, tag in (("approved", "approved"), ("base", base), ("branch", branch))[3 - cols:]:
                p = root / who / v / f"{m}.png"
                files += ["-label", f"{name(m)}, {tag}", str(p)] if p.exists() else ["null:"]
            rows[m] = files
        if not any(rows.values()):
            continue
        whole = root / f"pair-{screen}.png"
        montage([f for r in rows.values() for f in r], cols, whole, shrink=False)
        if len(rows) > 1 and long_side(whole) > MAX:
            whole.unlink(missing_ok=True)
            for m, files in rows.items():
                montage(files, cols, root / f"pair-{screen}-{m}.png")
        else:
            subprocess.run(["magick", str(whole), "-resize", f"{MAX}x{MAX}>", str(whole)], capture_output=True)  # fits or one moment: still capped


if pair:
    strips()
print(summary + (f" · {len(fails)} runs failed" if fails else ""))
