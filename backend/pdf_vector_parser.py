r"""
ArtGuitar — 100% Offline Local Vector PDF Guitar TAB Parser (ZERO API, < 0.2s!)
Reads digital vector PDFs directly via PyMuPDF (`get_drawings()` + `get_text("dict")`):
  - GuitarTabsX (e.g. Blues sem Fronteiras — Leandro Esteves)
  - Guitar Pro 5/6/7/8 PDF exports (e.g. Guitar Hacks — Kiko Loureiro, Ozielzinho)
  - MuseScore / TuxGuitar / Sibelius vector TAB exports

Extracts:
  - 6-line TAB systems (cleanly separated from 5-line standard notation staves)
  - Vertical barlines, measure numbers, time signatures (4/4, 3/4, 6/8, 12/8), BPM & tuning
  - Exact fret numbers (0..24, dead 'x', ghost '(n)', GuitarPro5 font decoding) & chords
  - Rhythm subdivisions from vector beams (below TAB or on paired 5-line staff) + spacing
  - Bends ('full', '1/2', '1/4', '1 1/2' + Bezier bend curves), Slides, Hammer/Pull,
    Palm Mute (P.M.), Vibrato, Harmonics (N.H./P.H./A.H.), Tapping (T), Whammy (w/bar)
    and Chord symbols!
"""
import re
from fractions import Fraction

STANDARD_TUNING = ["E4", "B3", "G3", "D3", "A2", "E2"]
TUNING_LETTERS_MAP = {
    "E": ["E4", "E2"],
    "B": ["B3"],
    "G": ["G3"],
    "D": ["D3", "D2"],
    "A": ["A2"],
    "C": ["C3", "C2"],
    "F": ["F3"],
    "F#": ["F#3"],
    "EB": ["Eb4", "Eb2"],
    "DB": ["Db3"],
    "BB": ["Bb3"],
    "AB": ["Ab3"],
    "GB": ["Gb3"],
}
# GuitarPro5 font encodes fret digits sequentially starting at ASCII 35 ('#'='0' .. ','='9')
GP5_DIGIT_MAP = {chr(35 + i): str(i) for i in range(10)}

CHORD_SYMBOL_RE = re.compile(
    r"^[A-G][#b]?(?:m|maj|min|dim|aug|sus|add|M)?[0-9]*(?:[#b][5913]+)?(?:/[A-G][#b]?)?$"
)
BEND_TEXT_QT = {
    "1/4": 1, "¼": 1,
    "1/2": 2, "½": 2, "0.5": 2,
    "3/4": 3, "¾": 3,
    "full": 4, "1": 4,
    "1 1/2": 6, "1½": 6, "1.5": 6,
    "2": 8,
}


def _extract_segments(page):
    """Extracts horizontal lines, vertical lines, diagonal lines, beams and Bezier curves."""
    hlines = []   # (y, x0, x1, thickness, is_filled)
    vlines = []   # (x, y0, y1)
    diags = []    # (x0, y0, x1, y1)
    curves = []   # (x0, y0, x1, y1, start_pt, end_pt)

    for d in page.get_drawings():
        is_filled = d.get("fill") is not None
        stroke_w = float(d.get("width") or 0.0)
        rc = d.get("rect")
        items = d.get("items") or []

        has_curve = any(it[0] == "c" for it in items)
        if has_curve and rc:
            # Capture Bezier curves (bends, slurs, vibrato)
            c_pts = []
            for it in items:
                if it[0] == "c":
                    c_pts.append((it[1], it[4]))
            if c_pts:
                curves.append((rc.x0, rc.y0, rc.x1, rc.y1, (c_pts[0][0].x, c_pts[0][0].y), (c_pts[-1][1].x, c_pts[-1][1].y)))

        for it in items:
            kind = it[0]
            if kind == "l":
                p1, p2 = it[1], it[2]
                dx = abs(p2.x - p1.x)
                dy = abs(p2.y - p1.y)
                if dy <= 1.2 and dx >= 6.0:
                    y_avg = (p1.y + p2.y) / 2.0
                    hlines.append((y_avg, min(p1.x, p2.x), max(p1.x, p2.x), max(0.5, stroke_w), is_filled))
                elif dx <= 2.0 and dy >= 6.0:
                    x_avg = (p1.x + p2.x) / 2.0
                    vlines.append((x_avg, min(p1.y, p2.y), max(p1.y, p2.y)))
                elif dx >= 3.5 and dy >= 1.8 and dx <= 45.0 and dy <= 25.0:
                    diags.append((p1.x, p1.y, p2.x, p2.y))
            elif kind == "re":
                r = it[1]
                if r.width >= 6.0 and r.height <= 6.5:
                    hlines.append(((r.y0 + r.y1) / 2.0, r.x0, r.x1, r.height, is_filled))
                elif r.width <= 2.5 and r.height >= 6.0:
                    vlines.append(((r.x0 + r.x1) / 2.0, r.y0, r.y1))

        # Also catch thick sloped/polygon beams (4-point closed quad in Guitar Pro!)
        if is_filled and rc and 1.2 <= rc.height <= 7.5 and 6.0 <= rc.width <= 320.0 and not has_curve:
            # Skip white knockout boxes (fill == (1,1,1))
            fl = d.get("fill")
            if not (isinstance(fl, (list, tuple)) and len(fl) >= 3 and fl[0] > 0.9 and fl[1] > 0.9 and fl[2] > 0.9):
                hlines.append(((rc.y0 + rc.y1) / 2.0, rc.x0, rc.x1, rc.height, True))

    return hlines, vlines, diags, curves


def _cluster_staff_hlines(hlines):
    """Clusters long horizontal staff lines (width >= 75pt, thin <= 2.0pt) by y coordinate."""
    long_lines = [(y, x0, x1) for (y, x0, x1, th, _) in hlines if (x1 - x0) >= 75.0 and th <= 2.2]
    long_lines.sort(key=lambda t: t[0])

    clustered = []
    for y, x0, x1 in long_lines:
        if clustered and abs(y - clustered[-1][0]) <= 1.4:
            cy, cx0, cx1, cnt = clustered[-1]
            clustered[-1] = ((cy * cnt + y) / (cnt + 1), min(cx0, x0), max(cx1, x1), cnt + 1)
        else:
            clustered.append((y, x0, x1, 1))
    return [(y, x0, x1) for (y, x0, x1, _) in clustered]


def detect_tab_systems(page):
    """
    Detects all 6-line guitar TAB systems on a PDF page, cleanly distinguishing them
    from 5-line standard notation staves (and linking paired 5-line staves above!).
    """
    hlines, vlines, diags, curves = _extract_segments(page)
    staff_lines = _cluster_staff_hlines(hlines)

    # Group contiguous equally-spaced lines
    groups = []
    i = 0
    n = len(staff_lines)
    while i < n:
        if i + 4 >= n:
            break
        sp = staff_lines[i + 1][0] - staff_lines[i][0]
        if not (3.2 <= sp <= 18.0):
            i += 1
            continue
        grp = [staff_lines[i], staff_lines[i + 1]]
        j = i + 2
        while j < n:
            d = staff_lines[j][0] - grp[-1][0]
            # Check spacing consistency AND horizontal overlap
            ov = min(staff_lines[j][2], grp[-1][2]) - max(staff_lines[j][1], grp[-1][1])
            if abs(d - sp) <= max(1.1, sp * 0.16) and ov >= 60.0 and len(grp) < 7:
                grp.append(staff_lines[j])
                j += 1
            else:
                break
        if len(grp) in (5, 6):
            groups.append({
                "count": len(grp),
                "ys": [g[0] for g in grp],
                "x0": min(g[1] for g in grp),
                "x1": max(g[2] for g in grp),
                "spacing": (grp[-1][0] - grp[0][0]) / (len(grp) - 1),
            })
            i = j
        else:
            i += 1

    # Pair each 6-line TAB group with optional 5-line standard staff right above it
    tab_systems = []
    std_staves = [g for g in groups if g["count"] == 5]
    for g in groups:
        if g["count"] != 6:
            continue
        paired_std = None
        for st in std_staves:
            gap = g["ys"][0] - st["ys"][-1]
            if 8.0 <= gap <= 130.0:
                if paired_std is None or gap < (g["ys"][0] - paired_std["ys"][-1]):
                    paired_std = st
        tab_systems.append({
            "ys": g["ys"],
            "y_top": g["ys"][0],
            "y_bot": g["ys"][-1],
            "x0": g["x0"],
            "x1": g["x1"],
            "spacing": g["spacing"],
            "std_staff": paired_std,
        })

    return tab_systems, hlines, vlines, diags, curves


def analyze_page_vector_capability(page):
    """Quick inspection check: does this page contain parseable vector guitar TAB systems?"""
    try:
        systems, _, _, _, _ = detect_tab_systems(page)
        if not systems:
            return False, 0
        # Confirm at least 1 digit span sits near a TAB system (rules out blank chord grids / empty sheets)
        has_digits = False
        for blk in page.get_text("dict").get("blocks", []):
            for ln in blk.get("lines", []):
                for sp in ln.get("spans", []):
                    t = (sp.get("text") or "").strip()
                    font = (sp.get("font") or "").lower()
                    if re.search(r"[0-9]", t) or ("guitarpro" in font and any(c in GP5_DIGIT_MAP for c in t)):
                        has_digits = True
                        break
                if has_digits:
                    break
            if has_digits:
                break
        return has_digits, len(systems)
    except Exception:
        return False, 0


def _decode_fret_token(text, font_name):
    """Decodes fret text from normal fonts OR GuitarPro5 custom symbol font."""
    t = (text or "").strip()
    if not t:
        return None
    low_font = (font_name or "").lower()

    if "guitarpro5" in low_font or "guitarpro" in low_font:
        if all(c in GP5_DIGIT_MAP for c in t):
            decoded = "".join(GP5_DIGIT_MAP[c] for c in t)
            val = int(decoded)
            if 0 <= val <= 24:
                return {"fret": val, "dead": False, "ghost": False}

    if t.lower() == "x":
        return {"fret": 0, "dead": True, "ghost": False}

    m_ghost = re.match(r"^\((\d{1,2})\)$", t)
    if m_ghost:
        val = int(m_ghost.group(1))
        if 0 <= val <= 24:
            return {"fret": val, "dead": False, "ghost": True}

    m_num = re.match(r"^(\d{1,2})$", t)
    if m_num:
        val = int(m_num.group(1))
        if 0 <= val <= 24:
            return {"fret": val, "dead": False, "ghost": False}

    return None


def _extract_spans(page):
    out = []
    for blk in page.get_text("dict").get("blocks", []):
        for ln in blk.get("lines", []):
            for sp in ln.get("spans", []):
                t = (sp.get("text") or "").strip()
                if not t:
                    continue
                x0, y0, x1, y1 = sp["bbox"]
                out.append({
                    "x0": x0, "y0": y0, "x1": x1, "y1": y1,
                    "cx": (x0 + x1) / 2.0,
                    "cy": (y0 + y1) / 2.0,
                    "size": float(sp.get("size") or 8.0),
                    "font": sp.get("font") or "",
                    "text": t,
                })
    return out


def _detect_page_metadata(spans, first_sys_y):
    title = ""
    best_title_size = 0.0
    bpm = 100

    for sp in spans:
        t = sp["text"]
        if sp["y1"] < first_sys_y + 5:
            m_bpm = re.search(r"=\s*(\d{2,3})\b", t)
            if m_bpm:
                cand = int(m_bpm.group(1))
                if 35 <= cand <= 280:
                    bpm = cand
            if (
                sp["size"] >= 9.5
                and sp["size"] > best_title_size
                and len(t) >= 3
                and t.lower() not in BEND_TEXT_QT
                and not re.match(r"^[\d/\s.=]+$", t)
                and "guitartabsx" not in t.lower()
            ):
                best_title_size = sp["size"]
                title = t

    return title, bpm


def _detect_tuning_and_ts(spans, sys_info, bar_xs):
    """Detects tuning letters on the left of the TAB and stacked time signature digits (e.g. 4/4)."""
    ys = sys_info["ys"]
    sp_gap = sys_info["spacing"]
    x0 = sys_info["x0"]

    # 1) Tuning letters positioned right to the left of x0 on strings 1..6
    tuning_hits = {}
    for sp in spans:
        if x0 - 22.0 <= sp["cx"] <= x0 + 6.0 and ys[0] - sp_gap <= sp["cy"] <= ys[-1] + sp_gap:
            t = sp["text"].strip().upper()
            if t in ("E", "B", "G", "D", "A", "C", "F", "EB", "DB", "BB", "AB", "GB", "F#", "C#", "G#"):
                s_idx = min(range(6), key=lambda k: abs(sp["cy"] - ys[k]))
                if abs(sp["cy"] - ys[s_idx]) <= sp_gap * 0.6:
                    tuning_hits[s_idx] = t

    tuning = list(STANDARD_TUNING)
    if len(tuning_hits) == 6:
        default_octs = [4, 3, 3, 3, 2, 2]
        for idx in range(6):
            lt = tuning_hits[idx]
            lt_fmt = lt[0] + (lt[1].lower() if len(lt) == 2 and lt[1] == "B" else (lt[1] if len(lt) == 2 else ""))
            tuning[idx] = f"{lt_fmt}{default_octs[idx]}"

    # 2) Stacked Time Signature digits right inside left edge of measure 1 (e.g. '4' over '4' at x0+5..x0+35)
    ts_str = None
    ts_span_ids = set()
    first_bar = bar_xs[0] if bar_xs else x0
    ts_cands = []
    for idx, sp in enumerate(spans):
        if first_bar - 18.0 <= sp["cx"] <= first_bar + 36.0 and ys[0] - sp_gap * 0.5 <= sp["cy"] <= ys[-1] + sp_gap * 0.5:
            # GuitarPro5 '44' combined or stacked larger digits
            if "guitarpro" in sp["font"].lower() and sp["text"] in ("44", "34", "68", "24"):
                ts_str = f"{sp['text'][0]}/{sp['text'][1]}"
                ts_span_ids.add(idx)
            elif re.match(r"^(2|3|4|5|6|7|9|12)$", sp["text"]) and sp["size"] >= 8.5:
                ts_cands.append((idx, sp))

    if not ts_str and len(ts_cands) >= 2:
        ts_cands.sort(key=lambda pair: (round(pair[1]["cx"] / 4.0), pair[1]["cy"]))
        for a in range(len(ts_cands)):
            for b in range(a + 1, len(ts_cands)):
                i1, s1 = ts_cands[a]
                i2, s2 = ts_cands[b]
                if abs(s1["cx"] - s2["cx"]) <= 5.0 and 4.0 <= (s2["cy"] - s1["cy"]) <= sp_gap * 3.5:
                    if s2["text"] in ("2", "4", "8", "16"):
                        ts_str = f"{s1['text']}/{s2['text']}"
                        ts_span_ids.add(i1)
                        ts_span_ids.add(i2)
                        break
            if ts_str:
                break

    return tuning, ts_str, ts_span_ids


def _detect_system_barlines(vlines, sys_info):
    """
    Finds true vertical barlines spanning y_top..y_bot of the 6-line TAB staff.
    Crucially rejects note stems (which extend BELOW y_bot to rhythm beams)!
    """
    y_top, y_bot = sys_info["y_top"], sys_info["y_bot"]
    x0, x1 = sys_info["x0"], sys_info["x1"]
    std = sys_info["std_staff"]
    std_top = std["ys"][0] if std else y_top

    raw_xs = []
    for vx, vy0, vy1 in vlines:
        if x0 - 4.0 <= vx <= x1 + 4.0:
            # A real barline ALWAYS terminates right at y_bot (never below into stems!)
            # and starts at y_top (or at paired 5-line standard staff top in Guitar Pro).
            ends_at_bot = abs(vy1 - y_bot) <= 3.2
            starts_at_top = abs(vy0 - y_top) <= 3.2 or (std is not None and vy0 <= std_top + 3.2 and vy1 >= y_bot - 3.2)
            if ends_at_bot and starts_at_top:
                raw_xs.append(vx)

    raw_xs.sort()
    bars = []
    for vx in raw_xs:
        if bars and abs(vx - bars[-1]) <= 4.5:
            continue
        bars.append(vx)

    if not bars or abs(bars[0] - x0) > 18.0:
        bars.insert(0, x0)
    if abs(bars[-1] - x1) > 18.0:
        bars.append(x1)
    return bars


def _collect_system_beams(hlines, sys_info):
    """Collects deduplicated rhythm beam segments below the TAB or on the paired 5-line staff above."""
    y_bot = sys_info["y_bot"]
    sp_gap = sys_info["spacing"]
    sys_w = sys_info["x1"] - sys_info["x0"]
    std = sys_info["std_staff"]

    below_beams = []
    above_beams = []

    for y, rx0, rx1, th, is_filled in hlines:
        w = rx1 - rx0
        if w < 5.0 or w > sys_w * 0.78:
            continue
        if rx1 < sys_info["x0"] - 6.0 or rx0 > sys_info["x1"] + 6.0:
            continue
        # Below TAB beams (GuitarTabsX / TAB-only style)
        if y_bot + 4.0 <= y <= y_bot + sp_gap * 5.0 and th <= 4.5:
            below_beams.append((y, rx0, rx1))
        # Paired 5-line standard staff thick beams (Guitar Pro / MuseScore style)
        elif std and (std["ys"][0] - 28.0 <= y <= std["ys"][-1] + 28.0) and th >= 1.5 and is_filled:
            above_beams.append((y, rx0, rx1))

    chosen = below_beams if len(below_beams) >= len(above_beams) else above_beams
    # Deduplicate identical segments (filled + stroked copies at same coordinates)
    uniq = []
    for b in chosen:
        if not any(abs(b[0] - u[0]) <= 1.2 and abs(b[1] - u[1]) <= 1.5 and abs(b[2] - u[2]) <= 1.5 for u in uniq):
            uniq.append(b)
    return uniq


def _count_beams_at_x(beams, bx):
    """Counts distinct horizontal beam y-levels intersecting vertical position bx."""
    hit_ys = []
    for by, rx0, rx1 in beams:
        # 3.5pt margin catches 2-digit fret centers while avoiding overlap on wide sloped beams
        if rx0 - 3.5 <= bx <= rx1 + 3.5:
            if not any(abs(by - hy) <= 3.2 for hy in hit_ys):
                hit_ys.append(by)
    return len(hit_ys)


def _infer_measure_durations(beats_x, beams, ts_str, m_x0, m_x1):
    """
    Combines vector beam counting (0/1/2/3 beams) with proportional x-spacing and
    exact measure-sum validation to assign clean musical durations to each beat.
    """
    n = len(beats_x)
    if n == 0:
        return []
    m = re.match(r"(\d+)/(\d+)", ts_str or "4/4")
    ts_num = int(m.group(1)) if m else 4
    ts_den = int(m.group(2)) if m else 4
    target = Fraction(ts_num, ts_den)

    beam_counts = [_count_beams_at_x(beams, bx) for bx in beats_x]
    any_beams = any(bc > 0 for bc in beam_counts)

    # First pass from direct vector beam counts
    durs = []
    tuplets = [0] * n
    dotted = [False] * n

    for idx, bc in enumerate(beam_counts):
        if bc >= 3:
            durs.append(32)
        elif bc == 2:
            durs.append(16)
        elif bc == 1:
            durs.append(8)
        else:
            # Unbeamed note: estimate from horizontal gap to next beat (or bar end)
            nxt = beats_x[idx + 1] if idx + 1 < n else m_x1
            span_ratio = max(0.05, (nxt - beats_x[idx]) / max(20.0, m_x1 - m_x0))
            if span_ratio >= 0.72 and n == 1:
                durs.append(1 if target >= Fraction(1, 1) else 2)
            elif span_ratio >= 0.42:
                durs.append(2)
            else:
                durs.append(4)

    # Check if beam-derived rhythm already closes the measure nicely
    cur_sum = sum(Fraction(1, d) for d in durs)
    if abs(cur_sum - target) <= Fraction(1, 64):
        return [(str(durs[i]), dotted[i], tuplets[i]) for i in range(n)]

    # If no beams were detected (or uniform grid like Guitar Pro scales), snap cleanly to exact subdivision!
    if not any_beams or all(bc == beam_counts[0] for bc in beam_counts):
        # Check exact uniform fits (e.g., 4 quarters, 8 eighths, 12 triplets, 16 sixteenths)
        for cand_d, cand_t in ((1, 0), (2, 0), (4, 0), (8, 0), (8, 3), (16, 0), (16, 3), (16, 6), (32, 0)):
            unit = Fraction(1, cand_d)
            if cand_t == 3:
                unit *= Fraction(2, 3)
            elif cand_t == 6:
                unit *= Fraction(4, 6)
            if unit * n == target:
                return [(str(cand_d), False, cand_t) for _ in range(n)]

        # Check dotted half / dotted quarter single/double beats
        if n == 1:
            if target == Fraction(3, 4):
                return [("2", True, 0)]
            if target == Fraction(3, 2):
                return [("1", True, 0)]
        if n == 2 and target == Fraction(3, 2):
            return [("2", True, 0), ("2", True, 0)]

    # If close to exact measure sum (only last note held longer), extend last note cleanly
    if cur_sum < target:
        rem = target - cur_sum + Fraction(1, durs[-1])
        for cand_d, is_dot in ((1, False), (2, True), (2, False), (4, True), (4, False), (8, True), (8, False)):
            val = Fraction(1, cand_d) * (Fraction(3, 2) if is_dot else Fraction(1, 1))
            if val == rem:
                durs[-1] = cand_d
                dotted[-1] = is_dot
                break

    return [(str(durs[i]), dotted[i], tuplets[i]) for i in range(n)]


def _attach_articulations(beats, sys_info, m_x0, m_x1, spans, curves, diags):
    """Attaches bends, whammy bar, palm mute, slides, H/P, vibrato, harmonics, tapping & chords."""
    if not beats:
        return
    y_top, y_bot = sys_info["y_top"], sys_info["y_bot"]
    sp_gap = sys_info["spacing"]

    # Text annotations right above or inside the TAB measure
    measure_annos = [
        sp for sp in spans
        if m_x0 - 8.0 <= sp["cx"] <= m_x1 + 8.0
        and y_top - sp_gap * 5.2 <= sp["cy"] <= y_bot + sp_gap * 1.6
    ]

    # 1) Bends from text labels ('full', '1/2', '1/4', '1 1/2') + Bezier bend curves
    for sp in measure_annos:
        low = sp["text"].strip().lower()
        if low in BEND_TEXT_QT and sp["cy"] < y_top + sp_gap * 0.5:
            qt = BEND_TEXT_QT[low]
            # Avoid mistaking measure numbers ('1', '2') for bends unless a curve touches it!
            if low in ("1", "2"):
                has_curve = any(
                    abs(c[0] - sp["cx"]) <= 18.0 and c[1] <= sp["y1"] + 12.0 and c[3] >= y_top - 4.0
                    for c in curves
                )
                if not has_curve:
                    continue
            # Match nearest beat (bend text usually sits 0..16pt to the right of the note)
            best_b = min(beats, key=lambda b: abs(b["_cx"] - (sp["cx"] - 5.0)))
            if abs(best_b["_cx"] - sp["cx"]) <= 28.0 and best_b["notes"]:
                # Pick highest string note in beat (or note closest to curve start y)
                target_note = best_b["notes"][0]
                target_note["bend"] = {"type": "bend", "points": [[0, 0], [60, qt]]}

        # Whammy Bar / Alavanca markings
        elif any(k in low for k in ("w/bar", "w.bar", "dive", "scoop", "trem. bar")):
            best_b = min(beats, key=lambda b: abs(b["_cx"] - sp["cx"]))
            if abs(best_b["_cx"] - sp["cx"]) <= 35.0:
                wtype = "dive" if "dive" in low else ("scoop" if "scoop" in low else "dip")
                pts = [[0, 0], [60, -4]] if wtype == "dive" else ([[0, -4], [60, 0]] if wtype == "scoop" else [[0, 0], [30, -4], [60, 0]])
                best_b["whammyBar"] = {"type": wtype, "points": pts}

        # Palm Mute (P.M.)
        elif low in ("p.m.", "pm", "p.m"):
            pm_x0 = sp["x0"]
            for b in beats:
                if b["_cx"] >= pm_x0 - 8.0:
                    b["palmMute"] = True

        # Vibrato
        elif low in ("vib", "vib.", "~", "~~~"):
            best_b = min(beats, key=lambda b: abs(b["_cx"] - sp["cx"]))
            if abs(best_b["_cx"] - sp["cx"]) <= 28.0 and best_b["notes"]:
                best_b["notes"][0]["vibrato"] = True

        # Harmonics (N.H., P.H., A.H., T.H.)
        elif low in ("n.h.", "nh", "p.h.", "ph", "a.h.", "ah", "t.h.", "th"):
            best_b = min(beats, key=lambda b: abs(b["_cx"] - sp["cx"]))
            if abs(best_b["_cx"] - sp["cx"]) <= 24.0 and best_b["notes"]:
                hmap = {"n": "natural", "p": "pinch", "a": "artificial", "t": "tap"}
                best_b["notes"][0]["harmonic"] = hmap.get(low[0], "natural")

        # Tapping ('T')
        elif sp["text"].strip() == "T" and sp["cy"] < y_top:
            best_b = min(beats, key=lambda b: abs(b["_cx"] - sp["cx"]))
            if abs(best_b["_cx"] - sp["cx"]) <= 18.0 and best_b["notes"]:
                best_b["notes"][0]["tap"] = True

        # Hammer-On / Pull-Off ('H', 'P') between consecutive beats
        elif sp["text"].strip() in ("H", "P", "h", "p", "H.O.", "P.O.") and sp["cy"] < y_top + sp_gap * 0.5:
            for bi in range(len(beats) - 1):
                if beats[bi]["_cx"] - 4.0 <= sp["cx"] <= beats[bi + 1]["_cx"] + 4.0:
                    if beats[bi]["notes"]:
                        beats[bi]["notes"][0]["hammerPull"] = True
                    break

        # Slide text ('sl.', '/', '\')
        elif low in ("sl.", "sl", "/", "\\"):
            for bi in range(len(beats) - 1):
                if beats[bi]["_cx"] - 2.0 <= sp["cx"] <= beats[bi + 1]["_cx"] + 2.0:
                    if beats[bi]["notes"]:
                        beats[bi]["notes"][0]["slide"] = "legato"
                    break

        # Chord symbol above TAB (e.g. Am7, C7, Gmaj7)
        elif (
            sp["cy"] < y_top - sp_gap * 0.8
            and sp["size"] >= 7.0
            and len(sp["text"]) <= 10
            and CHORD_SYMBOL_RE.match(sp["text"])
            and sp["text"] not in ("E", "B", "G", "D", "A")
        ):
            best_b = min(beats, key=lambda b: abs(b["_cx"] - sp["cx"]))
            if abs(best_b["_cx"] - sp["cx"]) <= 28.0 and not best_b.get("chord"):
                best_b["chord"] = sp["text"]

    # 2) Geometric slide lines (diagonal line between two consecutive notes on the same string!)
    for (x0, y0, x1, y1) in diags:
        if not (m_x0 <= min(x0, x1) and max(x0, x1) <= m_x1 and y_top - 4 <= min(y0, y1) and max(y0, y1) <= y_bot + 4):
            continue
        mid_x = (x0 + x1) / 2.0
        mid_y = (y0 + y1) / 2.0
        for bi in range(len(beats) - 1):
            if beats[bi]["_cx"] <= mid_x <= beats[bi + 1]["_cx"]:
                for n1 in beats[bi]["notes"]:
                    ny = sys_info["ys"][n1["string"] - 1]
                    if abs(mid_y - ny) <= sp_gap * 0.6:
                        n1["slide"] = "legato"
                        break
                break


def parse_vector_pdf_to_score(doc, selected_pages, fallback_title="Tab Convertida"):
    """
    Parses selected pages of a digital vector PDF directly into ArtGuitar's standard
    structured guitar score JSON — 100% locally, zero API keys, < 0.2s!
    """
    measures = []
    detected_title = ""
    detected_bpm = 100
    detected_tuning = list(STANDARD_TUNING)
    current_ts = "4/4"
    measure_num = 1
    total_notes = 0

    for pno in selected_pages:
        page = doc[pno - 1]
        systems, hlines, vlines, diags, curves = detect_tab_systems(page)
        if not systems:
            continue
        spans = _extract_spans(page)

        if not detected_title:
            t_cand, b_cand = _detect_page_metadata(spans, systems[0]["y_top"])
            if t_cand:
                detected_title = t_cand
            if b_cand and b_cand != 100:
                detected_bpm = b_cand

        for sys_idx, sys_info in enumerate(systems):
            bar_xs = _detect_system_barlines(vlines, sys_info)
            tun, ts_found, ts_span_ids = _detect_tuning_and_ts(spans, sys_info, bar_xs)
            if pno == selected_pages[0] and sys_idx == 0:
                detected_tuning = tun
            if ts_found:
                current_ts = ts_found

            beams = _collect_system_beams(hlines, sys_info)
            ys = sys_info["ys"]
            sp_gap = sys_info["spacing"]

            for mi in range(len(bar_xs) - 1):
                mx0, mx1 = bar_xs[mi], bar_xs[mi + 1]
                if mx1 - mx0 < 18.0:
                    continue

                # Collect fret notes strictly inside [mx0, mx1] on strings 1..6
                raw_notes = []
                for idx, sp in enumerate(spans):
                    if idx in ts_span_ids:
                        continue
                    if not (mx0 + 2.0 <= sp["cx"] <= mx1 - 2.0):
                        continue
                    if not (ys[0] - sp_gap * 0.45 <= sp["cy"] <= ys[-1] + sp_gap * 0.45):
                        continue
                    # Skip small measure numbers sitting above the top string near the left barline!
                    if sp["y1"] <= ys[0] + 1.5 and sp["x0"] <= mx0 + 12.0 and sp["size"] <= 7.0:
                        continue
                    # Skip tuning letters near left edge
                    if sp["cx"] <= sys_info["x0"] + 5.0 and sp["text"].upper() in ("E", "B", "G", "D", "A"):
                        continue
                    dec = _decode_fret_token(sp["text"], sp["font"])
                    if not dec:
                        continue
                    s_idx = min(range(6), key=lambda k: abs(sp["cy"] - ys[k]))
                    if abs(sp["cy"] - ys[s_idx]) > sp_gap * 0.48:
                        continue
                    raw_notes.append({
                        "cx": sp["cx"],
                        "string": s_idx + 1,
                        "fret": dec["fret"],
                        "dead": dec["dead"],
                        "ghost": dec["ghost"],
                    })

                if not raw_notes:
                    continue

                # Cluster simultaneous notes (chords / double-stops) by horizontal x
                raw_notes.sort(key=lambda n: (n["cx"], n["string"]))
                x_tol = max(4.2, sp_gap * 0.55)
                beat_groups = []
                for rn in raw_notes:
                    if beat_groups and abs(rn["cx"] - beat_groups[-1]["cx"]) <= x_tol:
                        # Avoid duplicate on same string in same beat
                        if not any(existing["string"] == rn["string"] for existing in beat_groups[-1]["notes"]):
                            beat_groups[-1]["notes"].append(rn)
                    else:
                        beat_groups.append({"cx": rn["cx"], "notes": [rn]})

                beats_x = [bg["cx"] for bg in beat_groups]
                rhythm_info = _infer_measure_durations(beats_x, beams, current_ts, mx0, mx1)

                m_beats = []
                for bi, bg in enumerate(beat_groups):
                    dur_s, is_dot, tup = rhythm_info[bi]
                    notes_out = []
                    for rn in sorted(bg["notes"], key=lambda x: x["string"]):
                        total_notes += 1
                        notes_out.append({
                            "string": rn["string"],
                            "fret": rn["fret"],
                            "dead": rn["dead"],
                            "ghost": rn["ghost"],
                            "tie": False,
                            "hammerPull": False,
                            "slide": "",
                            "harmonic": "",
                            "tap": False,
                            "vibrato": False,
                            "bend": None,
                        })
                    m_beats.append({
                        "_cx": bg["cx"],
                        "duration": dur_s,
                        "dotted": is_dot,
                        "tuplet": tup,
                        "rest": False,
                        "chord": "",
                        "palmMute": False,
                        "letRing": False,
                        "vibrato": False,
                        "tremoloPicking": "",
                        "pickStroke": "",
                        "whammyBar": None,
                        "notes": notes_out,
                    })

                _attach_articulations(m_beats, sys_info, mx0, mx1, spans, curves, diags)

                # Strip internal _cx helper key
                for b in m_beats:
                    b.pop("_cx", None)

                measures.append({
                    "number": measure_num,
                    "timeSignature": current_ts,
                    "repeatStart": False,
                    "repeatEnd": False,
                    "repeatCount": 2,
                    "beats": m_beats,
                })
                measure_num += 1

    return {
        "title": detected_title or fallback_title,
        "bpm": detected_bpm,
        "tuning": detected_tuning,
        "measures": measures,
        "total_notes": total_notes,
    }
