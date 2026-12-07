r"""
ArtGuitar — Multi-Format Solo Parsers & Viterbi Fretboard Optimizer
Supports 7 input families normalized into a canonical ParsedSoloScore:
  1. ASCII / Pasted TAB (multi-system, chords, BPM, P.M., inline techniques)
  2. Guitar Pro Legacy (.gp3 / .gp4 / .gp5 via PyGuitarPro)
  3. Guitar Pro Modern (.gp ZIP score.gpif, .gpx BCFS/BCFZ container)
  4. MusicXML (.xml / .musicxml / .mxl ZIP container + Viterbi fallback)
  5. Standard MIDI File (.mid / .midi pure-Python struct parser + Viterbi)
  6. Audio + Chords (.wav / .mp3 / .flac / .ogg / .m4a via soundfile/ffmpeg + YIN + spectral-flux)
  7. AlphaTex & JSON (pdf_tab_converter score JSON, StudyBeat[], or SoloScore)
"""
import base64
import io
import json
import math
import os
import re
import struct
import subprocess
import xml.etree.ElementTree as ET
import zipfile
from fractions import Fraction

import numpy as np

from .audio_analyzer import analyze_pcm_key_and_bpm, extract_chord_timeline
from .video_compat import find_ffmpeg_exe

DEFAULT_TUNING_MIDIS = [64, 59, 55, 50, 45, 40]  # s1 (high e) .. s6 (low E)
DEFAULT_TUNING_NAMES = ["E4", "B3", "G3", "D3", "A2", "E2"]

VALID_DURS = {1, 2, 4, 8, 16, 32}
TUPLET_RATIOS = {
    3: (3, 2),
    5: (5, 4),
    6: (6, 4),
    7: (7, 4),
}

NOTE_TO_PC = {
    "C": 0, "B#": 0, "C#": 1, "DB": 1, "D": 2, "D#": 3, "EB": 3,
    "E": 4, "FB": 4, "F": 5, "E#": 5, "F#": 6, "GB": 6, "G": 7,
    "G#": 8, "AB": 8, "A": 9, "A#": 10, "BB": 10, "B": 11, "CB": 11,
}

STRING_COMFORT_CEILING = {1: 22, 2: 21, 3: 16, 4: 13, 5: 11, 6: 10}

CHORD_SYMBOL_RE = re.compile(
    r"^(?:[A-G](?:#|b)?)(?:maj|min|m|dim|aug|sus[24]?|add\d+|M|Δ|°|ø|o|\+)?"
    r"(?:\d+)?(?:maj\d*|M|m|dim|aug|sus[24]?|add\d+|alt|\([^)]+\)|[#b+-]\d+)*"
    r"(?:/[A-G](?:#|b)?)?$"
)


def _key_sig_to_hint(accidental_count, mode_str="Major"):
    try:
        acc = int(str(accidental_count).strip())
    except Exception:
        return None
    is_minor = "minor" in str(mode_str or "").lower()
    if acc == 0 and not is_minor:
        # 0 accidentais em modo maior costuma ser o padrão vazio do GP5/GP8 (pode ser C Maior ou A Menor)
        return None
    major_map = {
        -7: "Cb", -6: "Gb", -5: "Db", -4: "Ab", -3: "Eb", -2: "Bb", -1: "F",
        0: "C", 1: "G", 2: "D", 3: "A", 4: "E", 5: "B", 6: "F#", 7: "C#",
    }
    minor_map = {
        -7: "Ab", -6: "Eb", -5: "Bb", -4: "F", -3: "C", -2: "G", -1: "D",
        0: "A", 1: "E", 2: "B", 3: "F#", 4: "C#", 5: "G#", 6: "D#", 7: "A#",
    }
    root = (minor_map if is_minor else major_map).get(acc)
    if not root:
        return None
    return f"{root} {'minor' if is_minor else 'major'}"


COMPANION_CHORD_TEMPLATES = (
    ("Maj7", (0, 4, 7, 11)),
    ("mMaj7", (0, 3, 7, 11)),
    ("m7", (0, 3, 7, 10)),
    ("7", (0, 4, 7, 10)),
    ("m7b5", (0, 3, 6, 10)),
    ("dim7", (0, 3, 6, 9)),
    ("add9", (0, 2, 4, 7)),
    ("sus4", (0, 5, 7)),
    ("Maj", (0, 4, 7)),
    ("m", (0, 3, 7)),
    ("5", (0, 7)),
)


def _infer_chords_from_companion_harmony(companion_by_bar, total_bars):
    if not companion_by_bar:
        return []
    sharp_roots = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")
    inferred = []
    last_sym = None
    for bar_num in range(1, max(1, total_bars) + 1):
        bucket = companion_by_bar.get(bar_num)
        if not bucket or not bucket.get("pc_weights"):
            if last_sym:
                inferred.append({"bar": bar_num, "beatStart": 1.0, "startSec": None, "endSec": None, "symbol": last_sym})
            continue
        pc_weights = bucket["pc_weights"]
        bass_pc = bucket.get("bass_pc")
        total_w = sum(pc_weights.values()) or 1.0
        best_score = -1e9
        best_cand = None
        for root_pc in range(12):
            for qual, ivs in COMPANION_CHORD_TEMPLATES:
                c_pcs = {(root_pc + iv) % 12 for iv in ivs}
                in_w = sum(w for pc, w in pc_weights.items() if pc in c_pcs)
                out_w = total_w - in_w
                cov = sum(1 for pc in c_pcs if pc in pc_weights) / float(len(c_pcs))
                sc = (in_w - out_w * 0.9) / total_w + cov * 0.55
                if bass_pc is not None and root_pc == bass_pc:
                    sc += 0.42
                elif bass_pc is not None and bass_pc in c_pcs:
                    sc += 0.14
                if len(ivs) >= 4 and cov >= 0.75:
                    sc += 0.08
                if sc > best_score:
                    best_score = sc
                    best_cand = (root_pc, qual)
        if best_cand:
            r_pc, qual = best_cand
            suffix = "" if qual == "Maj" else qual
            sym = f"{sharp_roots[r_pc]}{suffix}"
            if bass_pc is not None and bass_pc != r_pc and len(pc_weights) >= 2:
                sym = f"{sym}/{sharp_roots[bass_pc]}"
            last_sym = sym
            inferred.append({
                "bar": bar_num,
                "beatStart": 1.0,
                "startSec": None,
                "endSec": None,
                "symbol": sym,
                "bassPc": bass_pc,
            })
    return inferred


class SoloParseError(ValueError):
    """Raised when solo input cannot be decoded or contains no playable musical content."""


def _parse_ts(ts_str):
    m = re.match(r"^\s*(\d+)\s*/\s*(\d+)\s*$", str(ts_str or "4/4"))
    if not m:
        return 4, 4
    num = max(1, min(24, int(m.group(1))))
    den = int(m.group(2))
    if den not in (1, 2, 4, 8, 16):
        den = 4
    return num, den


def _note_name_to_midi(token, fallback=64):
    m = re.match(r"^\s*([A-Ga-g])([#bB]?)(-?\d)?\s*$", str(token or ""))
    if not m:
        return fallback
    pc = NOTE_TO_PC.get((m.group(1) + m.group(2)).upper(), 0)
    if m.group(3) is not None:
        octv = int(m.group(3))
        return (octv + 1) * 12 + pc
    return pc


def _normalize_tuning_midis(tuning_raw):
    if not tuning_raw:
        return list(DEFAULT_TUNING_MIDIS)
    if isinstance(tuning_raw, str):
        parts = [p.strip() for p in re.split(r"[\s,]+", tuning_raw) if p.strip()]
    elif isinstance(tuning_raw, (list, tuple)):
        parts = list(tuning_raw)
    else:
        return list(DEFAULT_TUNING_MIDIS)

    midis = []
    for i, item in enumerate(parts[:6]):
        if isinstance(item, (int, float)):
            midis.append(int(round(item)))
        else:
            midis.append(_note_name_to_midi(str(item), DEFAULT_TUNING_MIDIS[i if i < 6 else 5]))

    while len(midis) < 6:
        midis.append(DEFAULT_TUNING_MIDIS[len(midis)])

    # Ensure string 1 (index 0) is highest pitch; reverse if low-to-high
    if midis[0] < midis[-1]:
        midis = list(reversed(midis))
    return midis[:6]


def _beat_duration_fraction(dur_str, dotted=False, tuplet=None):
    try:
        d = int(str(dur_str or "8").replace(".", ""))
    except Exception:
        d = 8
    if d not in VALID_DURS:
        d = 8
    frac = Fraction(1, d)
    if dotted:
        frac *= Fraction(3, 2)
    tup = int(tuplet or 0)
    if tup in TUPLET_RATIOS:
        enters, times = TUPLET_RATIOS[tup]
        frac *= Fraction(times, enters)
    return frac


def _snap_quarter_beats_to_rhythm(q_beats):
    """Maps a beat duration expressed in quarter notes to (dur, dotted, tuplet)."""
    candidates = [
        (4.0, "1", False, None),
        (3.0, "2", True, None),
        (2.0, "2", False, None),
        (1.5, "4", True, None),
        (1.0, "4", False, None),
        (0.75, "8", True, None),
        (0.5, "8", False, None),
        (1.0 / 3.0, "8", False, 3),
        (0.375, "16", True, None),
        (0.25, "16", False, None),
        (1.0 / 6.0, "16", False, 3),
        (0.2, "16", False, 5),
        (0.125, "32", False, None),
    ]
    q = max(0.06, float(q_beats or 0.5))
    best = min(candidates, key=lambda c: abs(c[0] - q))
    return best[1], best[2], best[3]


def _populate_beat_timings(measures, default_bpm=100):
    """Ensures every beat has consistent startSec / durSec if missing."""
    t_sec = 0.0
    cur_bpm = max(30, min(300, int(default_bpm or 100)))
    for m in measures:
        m_bpm = int(m.get("bpm") or cur_bpm)
        cur_bpm = max(30, min(300, m_bpm))
        sec_per_whole = 4.0 * (60.0 / cur_bpm)
        for b in (m.get("beats") or []):
            frac = _beat_duration_fraction(b.get("dur", "8"), b.get("dotted", False), b.get("tuplet"))
            calc_dur = float(frac) * sec_per_whole
            if b.get("startSec") is None:
                b["startSec"] = round(t_sec, 4)
            else:
                t_sec = float(b["startSec"])
            if b.get("durSec") is None or float(b.get("durSec") or 0) <= 0:
                b["durSec"] = round(max(0.03, calc_dur), 4)
            t_sec += float(b["durSec"])


def _is_chord_token(txt):
    s = str(txt or "").strip()
    if not s or len(s) > 16:
        return False
    if s.upper() in ("P.M.", "PM", "N.C.", "NC", "SOLO", "INTRO", "VERSE", "CHORUS", "OUTRO", "BRIDGE"):
        return False
    return bool(CHORD_SYMBOL_RE.match(s))


# =============================================================================
# VITERBI FINGERING OPTIMIZER (ported from frontend/src/audio/guitarMapping.ts)
# =============================================================================
def optimize_fingering_viterbi(note_items, tuning=None, position_range=None):
    """
    Maps MIDI note sequence (or multi-note chord beats) to ergonomic (string, fret)
    tuples on a 6-string fretboard using Viterbi dynamic programming.

    `note_items` can contain:
      - int MIDI pitch
      - dict {"midi": int, "is_legato"?: bool, "chord_midis"?: list[int]}
    Returns a list aligned with `note_items`:
      - for single-note items: (string, fret)
      - if item had "chord_midis": list[(string, fret)]
    """
    t_midis = _normalize_tuning_midis(tuning)
    if not note_items:
        return []

    def fold_midi(m):
        lo = t_midis[5]
        hi = t_midis[0] + 24
        val = int(m)
        while val < lo:
            val += 12
        while val > hi:
            val -= 12
        return max(lo, min(hi, val))

    def single_candidates(midi_val):
        m = fold_midi(midi_val)
        cands = []
        for s in range(1, 7):
            f = m - t_midis[s - 1]
            if 0 <= f <= 24:
                if position_range is not None:
                    p_lo, p_hi = position_range
                    in_pos = (p_lo <= f <= p_hi)
                    cands.append((s, f, in_pos))
                else:
                    cands.append((s, f, True))
        if position_range is not None and any(c[2] for c in cands):
            cands = [c for c in cands if c[2]]
        if not cands:
            # Ultimate clamp onto nearest string
            best_s = min(range(1, 7), key=lambda s: abs((m - t_midis[s - 1]) - 7))
            f = max(0, min(24, m - t_midis[best_s - 1]))
            cands.append((best_s, f, True))
        return [(s, f) for s, f, _ in cands]

    def static_cost(s, f):
        ceil = STRING_COMFORT_CEILING.get(s, 15)
        cost = abs(f - 7) * 0.22 + (0.35 if f == 0 else 0.0) + max(0, f - 14) * 1.15
        if f > ceil:
            over = f - ceil
            wound_mult = 3.2 if s >= 5 else (2.2 if s == 4 else 1.35)
            cost += (over * over) * 0.45 * wound_mult
        if position_range is not None:
            p_lo, p_hi = position_range
            if f < p_lo:
                cost += (p_lo - f) * 4.0
            elif f > p_hi:
                cost += (f - p_hi) * 4.0
        return cost

    def trans_cost(prev_sf, cur_sf, is_legato=False):
        ps, pf = prev_sf
        cs, cf = cur_sf
        ds = abs(cs - ps)
        df = abs(cf - pf)
        if is_legato:
            if ds == 0 and df <= 5:
                return df * 0.45
            return 100.0 + ds * 25.0 + df * 1.5
        if cf == 0 or pf == 0:
            return ds * 1.15
        fret_cost = df * 0.85 if df <= 4 else 3.4 + (df - 4) * 2.15
        str_cost = ds * 1.15 if ds <= 1 else 1.15 + (ds - 1) * 2.4
        return fret_cost + str_cost

    # Normalize items into sequence of candidate-states; for chords use anchor-based combinations
    normalized = []
    for it in note_items:
        if isinstance(it, dict):
            if it.get("chord_midis"):
                mids = sorted([fold_midi(x) for x in it["chord_midis"]], reverse=True)[:6]
                normalized.append({"kind": "chord", "midis": mids, "is_legato": bool(it.get("is_legato"))})
            else:
                normalized.append({"kind": "single", "midi": fold_midi(it.get("midi", 64)), "is_legato": bool(it.get("is_legato"))})
        else:
            normalized.append({"kind": "single", "midi": fold_midi(int(it)), "is_legato": False})

    # Build DP over anchor states (for chords, enumerate valid distinct-string voicings up to 16)
    def chord_voicings(midis):
        results = []

        def dfs(idx, used_s, cur):
            if len(results) >= 32:
                return
            if idx == len(midis):
                frets = [f for _, f in cur if f > 0]
                span = (max(frets) - min(frets)) if frets else 0
                if span <= 5:
                    results.append(list(cur))
                return
            for s, f in single_candidates(midis[idx]):
                if s not in used_s:
                    used_s.add(s)
                    cur.append((s, f))
                    dfs(idx + 1, used_s, cur)
                    cur.pop()
                    used_s.remove(s)

        dfs(0, set(), [])
        if not results:
            # Greedy distinct string fallback
            used = set()
            cur = []
            for m in midis:
                opts = [(s, f) for s, f in single_candidates(m) if s not in used]
                if not opts:
                    avail = [s for s in range(1, 7) if s not in used]
                    s = avail[0] if avail else 1
                    f = max(0, min(24, m - t_midis[s - 1]))
                    opts = [(s, f)]
                pick = min(opts, key=lambda sf: static_cost(sf[0], sf[1]))
                used.add(pick[0])
                cur.append(pick)
            results.append(cur)
        return results

    states = []
    for item in normalized:
        if item["kind"] == "single":
            cands = single_candidates(item["midi"])
            states.append([([sf], sf, static_cost(sf[0], sf[1])) for sf in cands])
        else:
            voics = chord_voicings(item["midis"])
            row = []
            for v in voics:
                sc = sum(static_cost(s, f) for s, f in v)
                anchor = v[0]
                row.append((v, anchor, sc))
            states.append(row)

    n = len(states)
    dp = [[0.0] * len(states[i]) for i in range(n)]
    ptr = [[0] * len(states[i]) for i in range(n)]

    for j, (_, _, sc) in enumerate(states[0]):
        dp[0][j] = sc

    for i in range(1, n):
        is_leg = normalized[i]["is_legato"]
        for j, (_, cur_anchor, sc) in enumerate(states[i]):
            best_val = float("inf")
            best_k = 0
            for k, (_, prev_anchor, _) in enumerate(states[i - 1]):
                val = dp[i - 1][k] + trans_cost(prev_anchor, cur_anchor, is_legato=is_leg) + sc
                if val < best_val:
                    best_val = val
                    best_k = k
            dp[i][j] = best_val
            ptr[i][j] = best_k

    best_last = min(range(len(states[-1])), key=lambda j: dp[-1][j])
    chosen = [0] * n
    chosen[-1] = best_last
    for i in range(n - 1, 0, -1):
        chosen[i - 1] = ptr[i][chosen[i]]

    out = []
    for i in range(n):
        voic = states[i][chosen[i]][0]
        if normalized[i]["kind"] == "single":
            out.append(voic[0])
        else:
            out.append(voic)
    return out


# =============================================================================
# FORMAT AUTO-DETECTION
# =============================================================================
def detect_solo_format(content_text=None, raw_bytes=None, filename=None, format_hint="auto"):
    hint = str(format_hint or "auto").strip().lower()
    alias = {
        "gp3": "gp5", "gp4": "gp5", "gp5": "gp5",
        "gp7": "gp", "gp8": "gp", "gp": "gp",
        "gpx": "gpx",
        "xml": "musicxml", "musicxml": "musicxml", "mxl": "musicxml",
        "mid": "midi", "midi": "midi",
        "wav": "audio", "mp3": "audio", "flac": "audio", "ogg": "audio", "m4a": "audio", "audio": "audio",
        "atex": "alphatex", "alphatex": "alphatex",
        "json": "json",
        "tab": "ascii_tab", "ascii": "ascii_tab", "ascii_tab": "ascii_tab",
    }
    if hint != "auto" and hint in alias:
        return alias[hint]

    ext = os.path.splitext(str(filename or ""))[1].lower()
    ext_map = {
        ".gp3": "gp5", ".gp4": "gp5", ".gp5": "gp5",
        ".gp": "gp", ".gpx": "gpx",
        ".xml": "musicxml", ".musicxml": "musicxml", ".mxl": "musicxml",
        ".mid": "midi", ".midi": "midi",
        ".wav": "audio", ".mp3": "audio", ".flac": "audio", ".ogg": "audio", ".m4a": "audio",
        ".atex": "alphatex", ".alphatex": "alphatex",
        ".json": "json",
    }
    if ext in ext_map:
        return ext_map[ext]

    if raw_bytes:
        head = raw_bytes[:32]
        if head.startswith(b"MThd"):
            return "midi"
        if head.startswith(b"BCFZ") or head.startswith(b"BCFS"):
            return "gpx"
        if b"FICHIER GUITAR PRO" in head:
            return "gp5"
        if head.startswith(b"PK\x03\x04"):
            try:
                with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
                    names = set(zf.namelist())
                    if "Content/score.gpif" in names or any(n.endswith("score.gpif") for n in names):
                        return "gp"
                    if "META-INF/container.xml" in names or any(n.lower().endswith((".xml", ".musicxml")) for n in names):
                        return "musicxml"
            except Exception:
                pass
        if (head.startswith(b"RIFF") and raw_bytes[8:12] == b"WAVE") or head.startswith((b"ID3", b"fLaC", b"OggS")) or raw_bytes[4:8] == b"ftyp" or head[:2] in (b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"):
            return "audio"
        if not content_text:
            try:
                content_text = raw_bytes.decode("utf-8")
            except Exception:
                try:
                    content_text = raw_bytes.decode("latin-1")
                except Exception:
                    pass

    txt = (content_text or "").strip()
    if not txt:
        raise SoloParseError("Nenhum conteúdo de solo enviado para análise.")

    if txt.startswith("{") or txt.startswith("["):
        return "json"
    if "<score-partwise" in txt or "<score-timewise" in txt:
        return "musicxml"
    if any(tok in txt for tok in ("\\title", "\\tempo", "\\tuning", "\\ts")) or re.search(r"(?:^|\s)(?:\d+\.\d+|r)\.(?:1|2|4|8|16|32)\b", txt):
        if not re.search(r"^[eEbBgGdDaA][#b]?\s*\|", txt, re.M):
            return "alphatex"
    return "ascii_tab"


# =============================================================================
# PARSER 1: ASCII / PASTED TAB
# =============================================================================
_TAB_LINE_RE = re.compile(r"^\s*(?:[1-6]|[A-Ga-g][#b]?)?\s*[|:]?[-0-9xXhHpPbBrRtTvVsS/\\~<>().*\[\]|\s]{4,}$")


def _is_tab_string_line(line):
    s = line.rstrip()
    if len(s) < 6:
        return False
    if "P.M" in s.upper() and s.count("-") < 6 and s.count("|") == 0:
        return False
    if s.count("-") < 3 and s.count("|") < 2:
        return False
    return bool(_TAB_LINE_RE.match(s))


def _extract_tuning_from_prefixes(prefixes):
    default_octs = [4, 3, 3, 3, 2, 2]
    midis = []
    for i, p in enumerate(prefixes[:6]):
        clean = re.sub(r"[^A-Ga-g#b]", "", p or "")
        if not clean:
            midis.append(DEFAULT_TUNING_MIDIS[i])
            continue
        # Handle lowercase 'e' as high E4, uppercase 'E' at index 5 as E2
        pc = NOTE_TO_PC.get(clean.upper())
        if pc is None:
            midis.append(DEFAULT_TUNING_MIDIS[i])
            continue
        octv = default_octs[i]
        cand = (octv + 1) * 12 + pc
        # Adjust octave if slightly below/above standard string
        if i == 0 and cand < 58:
            cand += 12
        elif i == 5 and cand > 48:
            cand -= 12
        midis.append(cand)
    while len(midis) < 6:
        midis.append(DEFAULT_TUNING_MIDIS[len(midis)])
    return midis


def parse_ascii_tab(text, title="Solo TAB", bpm_override=None):
    raw_text = str(text or "").replace("\r\n", "\n").replace("\r", "\n")
    lines = raw_text.split("\n")

    # Document-level metadata scan
    doc_bpm = None
    doc_ts = "4/4"
    for ln in lines[:12]:
        m_bpm = re.search(r"(?:bpm|tempo)\s*[:=]?\s*(\d{2,3})|(?:q|quarter|♩)\s*=\s*(\d{2,3})|\b(\d{2,3})\s*bpm\b", ln, re.I)
        if m_bpm:
            val = next((g for g in m_bpm.groups() if g), None)
            if val and 30 <= int(val) <= 300:
                doc_bpm = int(val)
        m_ts = re.search(r"(?:^|\s)(2|3|4|5|6|7|9|12)/(2|4|8|16)(?:\s|$)", ln)
        if m_ts:
            doc_ts = f"{m_ts.group(1)}/{m_ts.group(2)}"

    if bpm_override:
        try:
            doc_bpm = max(30, min(300, int(round(float(bpm_override)))))
        except Exception:
            pass
    eff_bpm = doc_bpm or 110

    # Group contiguous 6-line TAB systems with up to 3 preceding header lines
    systems = []
    i = 0
    while i < len(lines):
        if _is_tab_string_line(lines[i]):
            block = []
            j = i
            while j < len(lines) and len(block) < 6 and _is_tab_string_line(lines[j]):
                block.append(lines[j])
                j += 1
            if len(block) == 6:
                hdr_start = max(0, i - 3)
                hdr_lines = [lines[k] for k in range(hdr_start, i) if lines[k].strip() and not _is_tab_string_line(lines[k])]
                systems.append((hdr_lines, block))
                i = j
                continue
        i += 1

    if not systems:
        raise SoloParseError("Não foi possível identificar um bloco de 6 cordas válido na TAB ASCII.")

    # Detect tuning from first system's prefixes
    first_prefixes = []
    for ln in systems[0][1]:
        m_pre = re.match(r"^\s*([A-Ga-g][#b]?|[1-6])?\s*[|:]", ln)
        first_prefixes.append(m_pre.group(1) if m_pre and m_pre.group(1) else "")
    tuning = _extract_tuning_from_prefixes(first_prefixes)

    all_measures = []
    all_chords = []
    m_counter = 1
    last_fret_global = {}

    for hdr_lines, raw_block in systems:
        # Check system header for BPM, TS, P.M. spans, and Chord symbols
        sys_bpm = eff_bpm
        sys_ts = doc_ts
        pm_ranges = []
        hdr_chords = []  # (col, symbol)

        # Strip prefix offset from raw_block lines uniformly
        prefix_lens = []
        for ln in raw_block:
            m_pre = re.match(r"^(\s*(?:[A-Ga-g][#b]?|[1-6])?\s*[|:])", ln)
            prefix_lens.append(len(m_pre.group(1)) if m_pre else 0)
        base_offset = max(prefix_lens) if any(prefix_lens) else 0

        for hln in hdr_lines:
            m_bpm = re.search(r"(?:bpm|tempo)\s*[:=]?\s*(\d{2,3})|(?:q|quarter|♩)\s*=\s*(\d{2,3})|\b(\d{2,3})\s*bpm\b", hln, re.I)
            if m_bpm:
                val = next((g for g in m_bpm.groups() if g), None)
                if val and 30 <= int(val) <= 300:
                    sys_bpm = int(val)
            m_ts = re.search(r"(?:^|\s)(2|3|4|5|6|7|9|12)/(2|4|8|16)(?:\s|$)", hln)
            if m_ts:
                sys_ts = f"{m_ts.group(1)}/{m_ts.group(2)}"

            for m_pm in re.finditer(r"P\.?\s*M\.?[-.\s]*", hln, re.I):
                pm_ranges.append((m_pm.start(), m_pm.end()))

            for m_tok in re.finditer(r"\S+", hln):
                tok = m_tok.group(0).strip("|,;:")
                if _is_chord_token(tok):
                    hdr_chords.append((m_tok.start(), tok))

        max_len = max(len(ln) for ln in raw_block)
        padded = [ln.ljust(max_len, "-") for ln in raw_block]

        # Find barline columns >= base_offset
        bar_cols = []
        for col in range(base_offset, max_len):
            pipes = sum(1 for s in range(6) if padded[s][col] == "|")
            if pipes >= 4:
                bar_cols.append(col)

        # Build measure column spans (skip empty/adjacent double barlines)
        spans = []
        if not bar_cols:
            spans.append((base_offset, max_len))
        else:
            prev_c = base_offset
            for bc in bar_cols:
                if bc - prev_c >= 2:
                    spans.append((prev_c, bc))
                prev_c = bc + 1
            if max_len - prev_c >= 2:
                spans.append((prev_c, max_len))
        if not spans:
            spans.append((base_offset, max_len))

        num, den = _parse_ts(sys_ts)
        expected_frac = Fraction(num, den)

        # Assign each header chord strictly to one measure span
        span_chords = {idx: [] for idx in range(len(spans))}
        for col, sym in hdr_chords:
            assigned = len(spans) - 1
            for s_i, (s_start, s_end) in enumerate(spans):
                if s_i == len(spans) - 1 or col < (s_end - 2):
                    assigned = s_i
                    break
            span_chords[assigned].append((col, sym))

        for sp_idx, (c_start, c_end) in enumerate(spans):
            bar_chords = span_chords.get(sp_idx, [])

            # Scan each string in [c_start, c_end) for note tokens & connectors
            per_string_notes = {s: [] for s in range(1, 7)}
            rest_cols = set()

            for s_idx in range(6):
                s_num = s_idx + 1
                seg = padded[s_idx][c_start:c_end]
                pos = 0
                pending_conn = ""
                while pos < len(seg):
                    abs_col = c_start + pos
                    ch = seg[pos]

                    # Skip dashes / pipes / asterisks / spaces
                    if ch in "-|*.: \t":
                        pos += 1
                        continue

                    # Pre-bend pb10 or pb(10) or pb10r8 (must check before 'p' pull-off connector!)
                    m_pb = re.match(r"pb\(?(\d{1,2})\)?(?:r(\d{1,2})?)?", seg[pos:], re.I)
                    if m_pb:
                        fret = min(24, int(m_pb.group(1)))
                        is_rel = m_pb.group(2) is not None or seg[pos : pos + len(m_pb.group(0))].lower().endswith("r")
                        btype = "prebend_release" if is_rel else "prebend"
                        pts = [[0, 4], [30, 4], [60, 0]] if is_rel else [[0, 4], [60, 4]]
                        note_dict = {
                            "string": s_num, "fret": fret,
                            "technique": btype,
                            "bend": {"type": btype, "points": pts},
                        }
                        consumed = len(m_pb.group(0))
                    # Connectors between notes on same string
                    elif ch in "hHpP/\\":
                        if ch in "hH":
                            pending_conn = "hammer_on"
                        elif ch in "pP":
                            pending_conn = "pull_off"
                        elif ch == "/":
                            pending_conn = "slide_up"
                        else:
                            pending_conn = "slide_down"
                        pos += 1
                        continue
                    else:
                        note_dict = None
                        consumed = 1

                    # Tap T12 or t12
                    if note_dict is not None:
                        pass
                    elif re.match(r"[Tt](\d{1,2})", seg[pos:]):
                        m_t = re.match(r"[Tt](\d{1,2})", seg[pos:])
                        fret = min(24, int(m_t.group(1)))
                        note_dict = {
                            "string": s_num, "fret": fret,
                            "tap": True, "technique": "tapping",
                        }
                        consumed = len(m_t.group(0))
                    # Harmonic <12>
                    elif re.match(r"<(\d{1,2})>", seg[pos:]):
                        m_h = re.match(r"<(\d{1,2})>", seg[pos:])
                        fret = min(24, int(m_h.group(1)))
                        note_dict = {
                            "string": s_num, "fret": fret,
                            "harmonic": "natural", "technique": "harmonic_natural",
                        }
                        consumed = len(m_h.group(0))
                    # Tied note (5) when matching previous fret on same string, else ghost note (9)
                    elif re.match(r"\((\d{1,2})\)", seg[pos:]):
                        m_g = re.match(r"\((\d{1,2})\)", seg[pos:])
                        fret = min(24, int(m_g.group(1)))
                        prev_f = last_fret_global.get(s_num)
                        if prev_f == fret and not pending_conn:
                            note_dict = {
                                "string": s_num, "fret": fret,
                                "tie": True, "technique": "tie",
                            }
                        else:
                            note_dict = {
                                "string": s_num, "fret": fret,
                                "ghost": True, "technique": "ghost_note",
                            }
                        consumed = len(m_g.group(0))
                    # Dead note x
                    elif ch in "xX":
                        note_dict = {
                            "string": s_num, "fret": 0,
                            "dead": True, "technique": "dead_note",
                        }
                        consumed = 1
                    # Explicit rest r / R
                    elif ch in "rR":
                        rest_cols.add(abs_col)
                        pos += 1
                        continue
                    # Digit fret (double-digit 10..24 aware!)
                    elif ch.isdigit():
                        if pos + 1 < len(seg) and seg[pos + 1].isdigit():
                            two = int(seg[pos : pos + 2])
                            if two <= 24:
                                fret = two
                                consumed = 2
                            else:
                                fret = int(ch)
                                consumed = 1
                        else:
                            fret = int(ch)
                            consumed = 1
                        note_dict = {
                            "string": s_num, "fret": fret,
                            "technique": "",
                        }
                    else:
                        pos += 1
                        continue

                    pos += consumed

                    # Check trailing inline modifiers on same note (b9r7, b9, b, ~, v, T)
                    trail_bend = None
                    m_br = re.match(r"b(\d{1,2})r(\d{1,2})?", seg[pos:], re.I)
                    if m_br:
                        targ = int(m_br.group(1))
                        qt = max(2, min(8, abs(targ - note_dict["fret"]) * 2)) if targ != note_dict["fret"] else 4
                        trail_bend = {"type": "bend_release", "points": [[0, 0], [30, qt], [60, 0]]}
                        note_dict["technique"] = "bend_release"
                        pos += len(m_br.group(0))
                    else:
                        m_b = re.match(r"b(\d{1,2})?", seg[pos:], re.I)
                        if m_b:
                            if m_b.group(1):
                                targ = int(m_b.group(1))
                                qt = max(2, min(8, abs(targ - note_dict["fret"]) * 2))
                            else:
                                qt = 4
                            trail_bend = {"type": "bend", "points": [[0, 0], [60, qt]]}
                            note_dict["technique"] = "bend"
                            pos += len(m_b.group(0))

                    if pos < len(seg) and seg[pos] in "~vV":
                        note_dict["vibrato"] = True
                        if not note_dict["technique"]:
                            note_dict["technique"] = "vibrato"
                        pos += 1

                    if pos < len(seg) and seg[pos] in "T":
                        note_dict["tap"] = True
                        note_dict["technique"] = "tapping"
                        pos += 1

                    if trail_bend:
                        note_dict["bend"] = trail_bend

                    # Apply pending connector from previous note on this string
                    if pending_conn:
                        if per_string_notes[s_num]:
                            prev_n = per_string_notes[s_num][-1]
                            if pending_conn in ("hammer_on", "pull_off"):
                                prev_n["hammerPull"] = True
                            elif pending_conn in ("slide_up", "slide_down"):
                                prev_n["slide"] = "legato"
                        if not note_dict["technique"]:
                            note_dict["technique"] = pending_conn
                        pending_conn = ""

                    # Check P.M. span
                    in_pm = any(p0 <= abs_col <= p1 for p0, p1 in pm_ranges)
                    if in_pm:
                        note_dict["_pm"] = True
                        if not note_dict["technique"]:
                            note_dict["technique"] = "palm_mute"

                    midi = tuning[s_num - 1] + note_dict["fret"]
                    note_dict.setdefault("dead", False)
                    note_dict.setdefault("ghost", False)
                    note_dict.setdefault("tie", False)
                    note_dict.setdefault("hammerPull", False)
                    note_dict.setdefault("slide", "")
                    note_dict.setdefault("harmonic", "")
                    note_dict.setdefault("tap", False)
                    note_dict.setdefault("vibrato", False)
                    note_dict.setdefault("bend", None)
                    note_dict["midi"] = midi
                    note_dict["_col"] = abs_col
                    if not note_dict["dead"]:
                        last_fret_global[s_num] = note_dict["fret"]
                    per_string_notes[s_num].append(note_dict)

            # Collect all events (notes + explicit rests) sorted by column
            col_items = []
            for s_num in range(1, 7):
                for nd in per_string_notes[s_num]:
                    col_items.append((nd["_col"], "note", nd))
            for rc in sorted(rest_cols):
                col_items.append((rc, "rest", None))
            col_items.sort(key=lambda x: x[0])

            if not col_items:
                continue

            # Vertical slice grouping (diff <= 1 col if no string collision)
            slices = []
            for col, kind, payload in col_items:
                if kind == "rest":
                    slices.append({"col": col, "rest": True, "notes": []})
                    continue
                if (
                    slices
                    and not slices[-1]["rest"]
                    and abs(col - slices[-1]["col"]) <= 1
                    and all(n["string"] != payload["string"] for n in slices[-1]["notes"])
                ):
                    slices[-1]["notes"].append(payload)
                else:
                    slices.append({"col": col, "rest": False, "notes": [payload]})

            # Quantize measure slices to musical durations summing to expected_frac
            n_slices = len(slices)
            bar_beats_total = float(expected_frac) * 4.0  # quarter beats in measure

            # Compute proportional durations from column spacing when multiple slices exist
            measure_len_cols = max(1, c_end - c_start)
            if n_slices == 1:
                raw_qs = [bar_beats_total]
            else:
                gaps = []
                for idx_s in range(n_slices):
                    if idx_s + 1 < n_slices:
                        g = max(1, slices[idx_s + 1]["col"] - slices[idx_s]["col"])
                    else:
                        g = max(1, c_end - slices[idx_s]["col"])
                    gaps.append(g)
                # Normalize if all gaps are nearly uniform -> equal subdivisions
                med_g = sorted(gaps[:-1])[len(gaps[:-1]) // 2] if len(gaps) > 1 else gaps[0]
                if all(abs(g - med_g) <= 1 for g in gaps[:-1]):
                    raw_qs = [bar_beats_total / n_slices] * n_slices
                else:
                    tot_g = float(sum(gaps))
                    raw_qs = [bar_beats_total * (g / tot_g) for g in gaps]

            # Snap durations cleanly
            beats_out = []
            cum_frac = Fraction(0, 1)
            for idx_s, sl in enumerate(slices):
                dur_str, dotted, tup = _snap_quarter_beats_to_rhythm(raw_qs[idx_s])
                # If uniform slice count divides measure evenly, snap exact
                if n_slices in (1, 2, 3, 4, 6, 8, 12, 16) and len(set(round(q, 3) for q in raw_qs)) == 1:
                    exact_q = bar_beats_total / n_slices
                    dur_str, dotted, tup = _snap_quarter_beats_to_rhythm(exact_q)

                beat_pm = any(n.pop("_pm", False) for n in sl["notes"])
                for n in sl["notes"]:
                    n.pop("_col", None)

                # Attach any chord symbol closest to this slice's column
                beat_chord = ""
                for ch_col, ch_sym in list(bar_chords):
                    if ch_col <= sl["col"] + 2:
                        beat_chord = ch_sym
                        bar_chords.remove((ch_col, ch_sym))
                        beat_start = 1.0 + float(cum_frac) * 4.0
                        all_chords.append({
                            "bar": m_counter,
                            "beatStart": round(beat_start, 3),
                            "startSec": None,
                            "endSec": None,
                            "symbol": ch_sym,
                        })
                        break

                beats_out.append({
                    "dur": dur_str,
                    "dotted": dotted,
                    "tuplet": tup,
                    "isRest": sl["rest"] or len(sl["notes"]) == 0,
                    "startSec": None,
                    "durSec": None,
                    "chord": beat_chord,
                    "palmMute": beat_pm,
                    "letRing": False,
                    "vibrato": any(n.get("vibrato") for n in sl["notes"]),
                    "tremoloPicking": "",
                    "pickStroke": "",
                    "whammyBar": None,
                    "notes": [] if sl["rest"] else sl["notes"],
                })
                cum_frac += _beat_duration_fraction(dur_str, dotted, tup)

            # Attach any leftover chords in bar
            for ch_col, ch_sym in bar_chords:
                rel_beat = 1.0 + (max(0, ch_col - c_start) / measure_len_cols) * bar_beats_total
                all_chords.append({
                    "bar": m_counter,
                    "beatStart": round(rel_beat, 3),
                    "startSec": None,
                    "endSec": None,
                    "symbol": ch_sym,
                })
                if beats_out and not beats_out[0]["chord"]:
                    beats_out[0]["chord"] = ch_sym

            all_measures.append({
                "number": m_counter,
                "timeSignature": sys_ts,
                "bpm": sys_bpm,
                "repeatStart": False,
                "repeatEnd": False,
                "repeatCount": 2,
                "beats": beats_out,
            })
            m_counter += 1

    if not all_measures or not any(not b["isRest"] for m in all_measures for b in m["beats"]):
        raise SoloParseError("Nenhuma nota encontrada na TAB ASCII enviada.")

    _populate_beat_timings(all_measures, default_bpm=eff_bpm)
    return {
        "title": title or "Solo TAB",
        "sourceFormat": "ascii_tab",
        "bpm": eff_bpm,
        "timeSignature": all_measures[0]["timeSignature"],
        "tuning": tuning,
        "keyHint": None,
        "chords": all_chords,
        "warnings": [],
        "measures": all_measures,
    }


# =============================================================================
# PARSER 2: GUITAR PRO (.gp3 / .gp4 / .gp5) via PyGuitarPro
# =============================================================================
def parse_guitarpro(raw_bytes, filename="", bpm_override=None, track_index=None):
    try:
        import guitarpro
        import guitarpro.models as gm
    except ImportError as exc:
        raise SoloParseError(f"PyGuitarPro não disponível: {exc}")

    try:
        song = guitarpro.parse(io.BytesIO(raw_bytes))
    except Exception as exc:
        raise SoloParseError(f"Falha ao ler arquivo Guitar Pro: {exc}")

    tracks_meta = []
    candidates = []
    for idx, tr in enumerate(song.tracks or []):
        is_perc = bool(getattr(tr, "isPercussionTrack", False))
        tr_strings = sorted(getattr(tr, "strings", []) or [], key=lambda s: s.number)
        tr_tuning = [int(s.value) for s in tr_strings[:6]]
        while len(tr_tuning) < 6:
            tr_tuning.append(DEFAULT_TUNING_MIDIS[len(tr_tuning)])
        tr_name = str(getattr(tr, "name", "") or f"Trilha {idx + 1}").strip()
        tracks_meta.append({
            "index": idx,
            "name": tr_name,
            "isPercussion": is_perc,
            "tuning": tr_tuning,
        })
        if is_perc:
            continue
        note_cnt = 0
        midi_sum = 0
        for m in (tr.measures or []):
            for v in (m.voices or []):
                for b in (v.beats or []):
                    for n in (b.notes or []):
                        note_cnt += 1
                        midi_sum += int(getattr(n, "value", 0) or 0)
        if note_cnt == 0:
            continue
        name = tr_name.lower()
        score = note_cnt
        if any(k in name for k in ("solo", "lead", "melody", "guitar", "gtr", "clean")):
            score += 50
        if len(getattr(tr, "strings", []) or []) == 6:
            score += 20
        score += (midi_sum / max(1, note_cnt)) * 0.5
        candidates.append((score, idx, tr))

    if not candidates:
        raise SoloParseError("Nenhuma trilha melódica/guitarra encontrada no arquivo Guitar Pro.")

    if track_index is not None and 0 <= int(track_index) < len(song.tracks):
        chosen_track_idx = int(track_index)
        track = song.tracks[chosen_track_idx]
    else:
        candidates.sort(key=lambda x: x[0], reverse=True)
        chosen_track_idx = candidates[0][1]
        track = candidates[0][2]

    key_hint = None
    song_key = getattr(song, "key", None)
    if song_key is not None:
        val = getattr(song_key, "value", None)
        if isinstance(val, tuple) and len(val) == 2:
            key_hint = _key_sig_to_hint(val[0], "Minor" if val[1] else "Major")

    artist = str(getattr(song, "artist", "") or "").strip()

    sorted_strings = sorted(getattr(track, "strings", []) or [], key=lambda s: s.number)
    tuning = [int(s.value) for s in sorted_strings[:6]]
    while len(tuning) < 6:
        tuning.append(DEFAULT_TUNING_MIDIS[len(tuning)])

    capo_offset = int(getattr(track, "offset", 0) or 0)
    cur_bpm = max(30, min(300, int(bpm_override or getattr(song, "tempo", 100) or 100)))
    init_bpm = cur_bpm

    ext = os.path.splitext(str(filename or ""))[1].lower().lstrip(".")
    src_fmt = ext if ext in ("gp3", "gp4", "gp5") else "gp5"

    measures_out = []
    chords_out = []
    warnings = []
    if capo_offset:
        warnings.append(f"Capotraste detectado na casa {capo_offset}; alturas MIDI ajustadas.")

    last_fret_by_string = {}
    prev_hammer_by_string = {}

    for m_idx, measure in enumerate(track.measures or [], start=1):
        header = measure.header
        ts_num = int(header.timeSignature.numerator or 4)
        ts_den = int(header.timeSignature.denominator.value or 4)
        ts_str = f"{ts_num}/{ts_den}"

        voice = measure.voices[0] if measure.voices else None
        if voice and not any(getattr(b, "notes", None) for b in (voice.beats or [])) and len(measure.voices) > 1:
            voice = measure.voices[1]

        beats_out = []
        cum_q = 0.0
        for b in (voice.beats if voice else []):
            eff = getattr(b, "effect", None)
            mtc = getattr(eff, "mixTableChange", None) if eff else None
            if mtc and getattr(mtc, "tempo", None) and getattr(mtc.tempo, "value", 0) > 0 and not bpm_override:
                cur_bpm = max(30, min(300, int(mtc.tempo.value)))

            dur_obj = b.duration
            dur_val = str(int(getattr(dur_obj, "value", 8) or 8))
            if dur_val not in ("1", "2", "4", "8", "16", "32"):
                dur_val = "8"
            dotted = bool(getattr(dur_obj, "isDotted", False))
            tup_obj = getattr(dur_obj, "tuplet", None)
            enters = int(getattr(tup_obj, "enters", 1) or 1)
            tuplet = enters if enters in TUPLET_RATIOS else None

            ch_name = ""
            if eff and getattr(eff, "chord", None) and getattr(eff.chord, "name", None):
                ch_name = str(eff.chord.name).strip()
            elif getattr(b, "text", None) and _is_chord_token(b.text):
                ch_name = str(b.text).strip()

            if ch_name:
                chords_out.append({
                    "bar": m_idx,
                    "beatStart": round(1.0 + cum_q, 3),
                    "startSec": None,
                    "endSec": None,
                    "symbol": ch_name,
                })

            whammy = None
            if eff and getattr(eff, "tremoloBar", None) and getattr(eff.tremoloBar, "points", None):
                pts = [[int(round(p.position * 5)), int(p.value)] for p in eff.tremoloBar.points]
                whammy = {"type": "dip", "points": pts}

            pick_dir = ""
            ps = getattr(eff, "pickStroke", None) if eff else None
            if ps == gm.BeatStrokeDirection.down:
                pick_dir = "down"
            elif ps == gm.BeatStrokeDirection.up:
                pick_dir = "up"

            notes_out = []
            beat_pm = False
            beat_lr = False
            beat_vib = bool(getattr(eff, "vibrato", False)) if eff else False
            beat_tp = ""

            for n in (b.notes or []):
                s_num = int(getattr(n, "string", 1) or 1)
                if s_num < 1 or s_num > 6:
                    continue
                ntype = getattr(n, "type", gm.NoteType.normal)
                is_dead = (ntype == gm.NoteType.dead)
                is_tie = (ntype == gm.NoteType.tie)
                raw_val = int(getattr(n, "value", 0) or 0)
                if is_tie and raw_val == 0 and s_num in last_fret_by_string:
                    fret = last_fret_by_string[s_num]
                else:
                    fret = max(0, min(24, raw_val))
                if not is_dead:
                    last_fret_by_string[s_num] = fret

                neff = getattr(n, "effect", None)
                is_ghost = bool(getattr(neff, "ghostNote", False)) if neff else False
                is_vib = bool(getattr(neff, "vibrato", False)) if neff else False
                is_pm = bool(getattr(neff, "palmMute", False)) if neff else False
                is_lr = bool(getattr(neff, "letRing", False)) if neff else False
                is_hammer_origin = bool(getattr(neff, "hammer", False)) if neff else False

                if is_pm:
                    beat_pm = True
                if is_lr:
                    beat_lr = True
                if is_vib:
                    beat_vib = True

                tp_eff = getattr(neff, "tremoloPicking", None) if neff else None
                if tp_eff and getattr(tp_eff, "duration", None):
                    beat_tp = str(int(tp_eff.duration.value or 16))

                bend_dict = None
                bend_obj = getattr(neff, "bend", None) if neff else None
                if bend_obj and getattr(bend_obj, "points", None):
                    bname = str(getattr(bend_obj.type, "name", "bend")).lower()
                    if "prebendrelease" in bname:
                        bt = "prebend_release"
                    elif "prebend" in bname:
                        bt = "prebend"
                    elif "release" in bname:
                        bt = "bend_release"
                    else:
                        bt = "bend"
                    bend_dict = {
                        "type": bt,
                        "points": [[int(round(p.position * 5)), int(p.value)] for p in bend_obj.points],
                    }

                harm_str = ""
                harm_obj = getattr(neff, "harmonic", None) if neff else None
                is_tap = False
                if harm_obj is not None:
                    cls_name = type(harm_obj).__name__.lower()
                    if "tapped" in cls_name:
                        harm_str = "tap"
                        is_tap = True
                    elif "pinch" in cls_name:
                        harm_str = "pinch"
                    elif "artificial" in cls_name:
                        harm_str = "artificial"
                    else:
                        harm_str = "natural"

                slide_str = ""
                slides = getattr(neff, "slides", None) if neff else None
                if slides:
                    sname = str(slides[0]).lower()
                    slide_str = "legato" if "legato" in sname else "shift"

                tech = ""
                if is_dead:
                    tech = "dead_note"
                elif bend_dict:
                    tech = bend_dict["type"]
                elif is_tap:
                    tech = "tapping"
                elif harm_str:
                    tech = f"harmonic_{harm_str}"
                elif prev_hammer_by_string.get(s_num) is not None:
                    prev_f = prev_hammer_by_string[s_num]
                    tech = "hammer_on" if fret >= prev_f else "pull_off"
                elif slide_str:
                    tech = "slide"
                elif beat_tp:
                    tech = "tremolo_picking"
                elif is_vib or beat_vib:
                    tech = "vibrato"
                elif is_pm:
                    tech = "palm_mute"
                elif is_ghost:
                    tech = "ghost_note"
                elif whammy:
                    tech = "whammy"

                if is_hammer_origin:
                    prev_hammer_by_string[s_num] = fret
                else:
                    prev_hammer_by_string.pop(s_num, None)

                midi = tuning[s_num - 1] + fret + capo_offset
                notes_out.append({
                    "string": s_num,
                    "fret": fret,
                    "midi": midi,
                    "technique": tech,
                    "dead": is_dead,
                    "ghost": is_ghost,
                    "tie": is_tie,
                    "hammerPull": is_hammer_origin,
                    "slide": slide_str,
                    "harmonic": harm_str,
                    "tap": is_tap,
                    "vibrato": is_vib,
                    "bend": bend_dict,
                })

            is_rest = len(notes_out) == 0 or getattr(b, "status", None) == gm.BeatStatus.rest
            beats_out.append({
                "dur": dur_val,
                "dotted": dotted,
                "tuplet": tuplet,
                "isRest": is_rest,
                "startSec": None,
                "durSec": None,
                "chord": ch_name,
                "palmMute": beat_pm,
                "letRing": beat_lr,
                "vibrato": beat_vib,
                "tremoloPicking": beat_tp,
                "pickStroke": pick_dir,
                "whammyBar": whammy,
                "notes": [] if is_rest else notes_out,
            })
            cum_q += float(_beat_duration_fraction(dur_val, dotted, tuplet)) * 4.0

        if not beats_out:
            beats_out.append({
                "dur": str(ts_den if ts_den in VALID_DURS else 4),
                "dotted": False, "tuplet": None, "isRest": True,
                "startSec": None, "durSec": None, "chord": "",
                "palmMute": False, "letRing": False, "vibrato": False,
                "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": [],
            })

        measures_out.append({
            "number": m_idx,
            "timeSignature": ts_str,
            "bpm": cur_bpm,
            "repeatStart": bool(getattr(header, "isRepeatOpen", False)),
            "repeatEnd": int(getattr(header, "repeatClose", -1) or -1) > 0,
            "repeatCount": max(2, int(getattr(header, "repeatClose", 2) or 2)),
            "beats": beats_out,
        })

    if not any(not b["isRest"] for m in measures_out for b in m["beats"]):
        raise SoloParseError("O arquivo Guitar Pro não contém notas reproduzíveis na trilha selecionada.")

    companion_chords_used = False
    if not chords_out and len(song.tracks or []) > 1:
        companion_by_bar = {}
        for idx, tr in enumerate(song.tracks or []):
            if idx == chosen_track_idx or bool(getattr(tr, "isPercussionTrack", False)):
                continue
            tr_strings = sorted(getattr(tr, "strings", []) or [], key=lambda s: s.number)
            tr_tuning = [int(s.value) for s in tr_strings[:6]]
            while len(tr_tuning) < 6:
                tr_tuning.append(DEFAULT_TUNING_MIDIS[len(tr_tuning)])
            tr_capo = int(getattr(tr, "offset", 0) or 0)
            for m_i, m in enumerate(tr.measures or [], start=1):
                for v in (m.voices or []):
                    for b in (v.beats or []):
                        for n in (b.notes or []):
                            s_num = int(getattr(n, "string", 1) or 1)
                            if 1 <= s_num <= 6 and getattr(n, "type", gm.NoteType.normal) != gm.NoteType.dead:
                                midi = tr_tuning[s_num - 1] + int(getattr(n, "value", 0) or 0) + tr_capo
                                bkt = companion_by_bar.setdefault(m_i, {"bass_pc": None, "min_midi": 999, "pc_weights": {}})
                                pc = midi % 12
                                bkt["pc_weights"][pc] = bkt["pc_weights"].get(pc, 0.0) + 1.0
                                if midi < bkt["min_midi"]:
                                    bkt["min_midi"] = midi
                                    bkt["bass_pc"] = pc
        comp_chords = _infer_chords_from_companion_harmony(companion_by_bar, len(measures_out))
        if comp_chords:
            chords_out = comp_chords
            companion_chords_used = True

    _populate_beat_timings(measures_out, default_bpm=init_bpm)
    title = str(getattr(song, "title", "") or os.path.splitext(os.path.basename(filename or "Solo GP"))[0]).strip()
    if artist and artist.lower() not in title.lower():
        title = f"{title} — {artist}"
    return {
        "title": title or "Solo Guitar Pro",
        "artist": artist,
        "sourceFormat": src_fmt,
        "bpm": init_bpm,
        "timeSignature": measures_out[0]["timeSignature"],
        "tuning": tuning,
        "keyHint": key_hint,
        "chords": chords_out,
        "companionChordsUsed": companion_chords_used,
        "tracks": tracks_meta,
        "selectedTrackIndex": chosen_track_idx,
        "sections": [],
        "warnings": warnings,
        "measures": measures_out,
    }


# =============================================================================
# PARSER 3: GUITAR PRO 7/8 (.gp ZIP) & GP6 (.gpx BCFS/BCFZ) -> GPIF XML
# =============================================================================
def _strip_xml_ns(elem):
    for el in elem.iter():
        if "}" in el.tag:
            el.tag = el.tag.split("}", 1)[1]
    return elem


def parse_gpif_xml(xml_text, filename="Solo.gp", source_format="gp", bpm_override=None, track_index=None):
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise SoloParseError(f"XML GPIF inválido no arquivo Guitar Pro: {exc}")
    _strip_xml_ns(root)

    title_el = root.find("./Score/Title")
    artist_el = root.find("./Score/Artist")
    raw_title = (title_el.text or "").strip() if title_el is not None and title_el.text else ""
    artist = (artist_el.text or "").strip() if artist_el is not None and artist_el.text else ""
    title = raw_title or os.path.splitext(os.path.basename(filename or "Solo GP"))[0] or "Solo Guitar Pro"
    if artist and artist.lower() not in title.lower():
        title = f"{title} — {artist}"

    # Tempo automations: "<bpm> <beat_unit>"
    tempo_by_bar = {}
    for auto in root.findall("./MasterTrack/Automations/Automation"):
        t_el = auto.find("Type")
        if t_el is not None and (t_el.text or "").strip() == "Tempo":
            bar_el = auto.find("Bar")
            val_el = auto.find("Value")
            try:
                bar_idx = int((bar_el.text or "0").strip())
                bpm_val = int(round(float((val_el.text or "120").strip().split()[0])))
                tempo_by_bar[bar_idx] = max(30, min(300, bpm_val))
            except Exception:
                pass

    init_bpm = max(30, min(300, int(bpm_override or tempo_by_bar.get(0, 120))))

    # Global chord diagram dictionary fallback across whole document
    global_diag_map = {}
    for item in root.findall(".//Property[@name='DiagramCollection']/Items/Item") + root.findall(".//Property[@name='DiagramWorkingSet']/Items/Item"):
        cid = item.get("id")
        cname = item.get("name") or (item.findtext("Name") or "").strip()
        if cid and cname:
            global_diag_map[cid] = cname.strip()

    # Build full track catalog & select non-percussion track (or requested track_index)
    tracks = root.findall("./Tracks/Track")
    tracks_meta = []
    per_track_info = []
    for t_idx, tr in enumerate(tracks):
        name_el = tr.find("Name")
        tname_display = (name_el.text or "").strip() if name_el is not None and name_el.text else f"Trilha {t_idx + 1}"
        tname = tname_display.lower()
        inst_el = tr.find("./InstrumentSet/Type")
        itype = (inst_el.text or "").lower() if inst_el is not None and inst_el.text else ""
        is_perc = ("drum" in itype or "percussion" in itype or "drum" in tname or "percuss" in tname)

        tr_tuning = list(DEFAULT_TUNING_MIDIS)
        tr_strings = 6
        pitches_el = tr.find(".//Property[@name='Tuning']/Pitches")
        if pitches_el is not None and pitches_el.text:
            raw_p = [int(x) for x in pitches_el.text.strip().split() if x.lstrip("-").isdigit()]
            if raw_p:
                tr_strings = len(raw_p)
                tr_tuning = list(reversed(raw_p))[:6]
                while len(tr_tuning) < 6:
                    tr_tuning.append(DEFAULT_TUNING_MIDIS[len(tr_tuning)])

        capo_el = tr.find(".//Property[@name='CapoFret']/Fret")
        try:
            tr_capo = int((capo_el.text or "0").strip()) if capo_el is not None and capo_el.text else 0
        except Exception:
            tr_capo = 0

        tr_diag = dict(global_diag_map)
        for item in tr.findall(".//Property[@name='DiagramCollection']/Items/Item") + tr.findall(".//Property[@name='DiagramWorkingSet']/Items/Item"):
            cid = item.get("id")
            cname = item.get("name") or (item.findtext("Name") or "").strip()
            if cid and cname:
                tr_diag[cid] = cname.strip()

        tracks_meta.append({
            "index": t_idx,
            "name": tname_display,
            "isPercussion": is_perc,
            "tuning": tr_tuning,
        })
        per_track_info.append({
            "idx": t_idx,
            "is_perc": is_perc,
            "tuning": tr_tuning,
            "num_strings": tr_strings,
            "capo": tr_capo,
            "diag_map": tr_diag,
        })

    if tracks and track_index is not None and 0 <= int(track_index) < len(tracks):
        chosen_info = per_track_info[int(track_index)]
    else:
        non_perc = [ti for ti in per_track_info if not ti["is_perc"]]
        chosen_info = non_perc[0] if non_perc else (per_track_info[0] if per_track_info else {
            "idx": 0, "is_perc": False, "tuning": list(DEFAULT_TUNING_MIDIS), "num_strings": 6, "capo": 0, "diag_map": global_diag_map,
        })

    chosen_track_idx = chosen_info["idx"]
    tuning = chosen_info["tuning"]
    num_strings = chosen_info["num_strings"]
    capo_offset = chosen_info["capo"]
    chord_diag_map = chosen_info["diag_map"]

    bars_by_id = {b.get("id"): b for b in root.findall("./Bars/Bar") if b.get("id")}
    voices_by_id = {v.get("id"): v for v in root.findall("./Voices/Voice") if v.get("id")}
    beats_by_id = {b.get("id"): b for b in root.findall("./Beats/Beat") if b.get("id")}
    rhythms_by_id = {r.get("id"): r for r in root.findall("./Rhythms/Rhythm") if r.get("id")}
    notes_by_id = {n.get("id"): n for n in root.findall("./Notes/Note") if n.get("id")}

    note_val_map = {
        "Whole": "1", "Half": "2", "Quarter": "4",
        "Eighth": "8", "16th": "16", "32nd": "32",
    }

    measures_out = []
    chords_out = []
    sections_out = []
    seen_chords = set()
    key_hint = None
    cur_bpm = init_bpm
    master_bars = root.findall("./MasterBars/MasterBar")
    if not master_bars:
        raise SoloParseError("Arquivo .gp/.gpx não contém MasterBars válidos.")

    for m_idx, mb in enumerate(master_bars, start=1):
        if (m_idx - 1) in tempo_by_bar and not bpm_override:
            cur_bpm = tempo_by_bar[m_idx - 1]
        if key_hint is None:
            key_el = mb.find("Key")
            if key_el is not None:
                acc_el = key_el.find("AccidentalCount")
                mode_el = key_el.find("Mode")
                if acc_el is not None and acc_el.text is not None:
                    key_hint = _key_sig_to_hint(acc_el.text, mode_el.text if mode_el is not None else "Major")
        sec_el = mb.find("Section")
        if sec_el is not None:
            sec_txt = (sec_el.findtext("Text") or "").strip()
            sec_let = (sec_el.findtext("Letter") or "").strip()
            lbl = f"{sec_let}: {sec_txt}" if (sec_let and sec_txt) else (sec_txt or sec_let)
            if lbl:
                sections_out.append({"bar": m_idx, "label": lbl})

        time_el = mb.find("Time")
        ts_str = (time_el.text or "4/4").strip() if time_el is not None else "4/4"
        rep_el = mb.find("Repeat")
        rep_start = bool(rep_el is not None and rep_el.get("start") == "true")
        rep_end = bool(rep_el is not None and rep_el.get("end") == "true")
        rep_cnt = int(rep_el.get("count") or 2) if rep_end else 2

        bars_el = mb.find("Bars")
        bar_ids = (bars_el.text or "").strip().split() if bars_el is not None and bars_el.text else []
        bar_id = bar_ids[chosen_track_idx] if chosen_track_idx < len(bar_ids) else (bar_ids[0] if bar_ids else None)
        bar_el = bars_by_id.get(bar_id)
        beats_out = []

        if bar_el is not None:
            v_el = bar_el.find("Voices")
            v_ids = [vid for vid in ((v_el.text or "").split() if v_el is not None and v_el.text else []) if vid != "-1"]
            voice_beats_by_q = []  # collect primary voice + merge Voice 2+ notes

            for v_pos, vid in enumerate(v_ids):
                voice_el = voices_by_id.get(vid)
                if voice_el is None:
                    continue
                b_el = voice_el.find("Beats")
                beat_ids = (b_el.text or "").split() if b_el is not None and b_el.text else []
                cum_q = 0.0
                for bid in beat_ids:
                    beat_el = beats_by_id.get(bid)
                    if beat_el is None:
                        continue
                    r_ref = beat_el.find("Rhythm")
                    r_id = r_ref.get("ref") if r_ref is not None else None
                    rhythm_el = rhythms_by_id.get(r_id)
                    dur_str = "8"
                    dotted = False
                    tuplet = None
                    if rhythm_el is not None:
                        nv = rhythm_el.find("NoteValue")
                        if nv is not None and nv.text:
                            dur_str = note_val_map.get(nv.text.strip(), "8")
                        aug_dot = rhythm_el.find("AugmentationDot")
                        dotted = aug_dot is not None
                        ptup = rhythm_el.find("PrimaryTuplet")
                        if ptup is not None and ptup.get("num"):
                            tnum = int(ptup.get("num"))
                            if tnum in TUPLET_RATIOS:
                                tuplet = tnum

                    ch_name = ""
                    ch_el = beat_el.find("Chord")
                    if ch_el is not None:
                        ref_val = ch_el.get("ref") or (ch_el.text.strip() if ch_el.text else "")
                        if ref_val and ref_val in chord_diag_map:
                            ch_name = chord_diag_map[ref_val]
                        elif ch_el.text and ch_el.text.strip() and not ch_el.text.strip().isdigit():
                            ch_name = ch_el.text.strip()
                    if not ch_name:
                        ft_el = beat_el.find("FreeText")
                        if ft_el is not None and ft_el.text and _is_chord_token(ft_el.text.strip()):
                            ch_name = ft_el.text.strip()
                    if ch_name:
                        ch_key = (m_idx, round(1.0 + cum_q, 2), ch_name)
                        if ch_key not in seen_chords:
                            seen_chords.add(ch_key)
                            chords_out.append({
                                "bar": m_idx,
                                "beatStart": round(1.0 + cum_q, 3),
                                "startSec": None,
                                "endSec": None,
                                "symbol": ch_name,
                            })

                    beat_pm = beat_el.find("./Properties/Property[@name='PalmMuted']/Enable") is not None
                    beat_lr = beat_el.find("./Properties/Property[@name='LetRing']/Enable") is not None
                    beat_vib = beat_el.find("Vibrato") is not None

                    n_el = beat_el.find("Notes")
                    note_ids = (n_el.text or "").split() if n_el is not None and n_el.text else []
                    notes_out = []
                    for nid in note_ids:
                        nel = notes_by_id.get(nid)
                        if nel is None:
                            continue
                        props = {}
                        for p in nel.findall("./Properties/Property"):
                            pname = p.get("name")
                            if pname:
                                props[pname] = p

                        str_p = props.get("String")
                        fret_p = props.get("Fret")
                        if str_p is not None and str_p.find("String") is not None:
                            gp_str_idx = int((str_p.find("String").text or "0").strip())
                            s_num = max(1, min(6, num_strings - gp_str_idx))
                        else:
                            s_num = 1
                        fret = 0
                        if fret_p is not None and fret_p.find("Fret") is not None:
                            fret = max(0, min(24, int((fret_p.find("Fret").text or "0").strip())))

                        is_dead = "Muted" in props and props["Muted"].find("Enable") is not None
                        is_tap = "Tapped" in props and props["Tapped"].find("Enable") is not None
                        is_vib = beat_vib or (nel.find("Vibrato") is not None)
                        tie_el = nel.find("Tie")
                        is_tie = bool(tie_el is not None and tie_el.get("destination") == "true")
                        hopo_orig = "HopoOrigin" in props
                        hopo_dest = "HopoDestination" in props

                        bend_dict = None
                        if "Bended" in props and props["Bended"].find("Enable") is not None:
                            b_dest = 100
                            if "BendDestinationValue" in props and props["BendDestinationValue"].find("Float") is not None:
                                b_dest = float(props["BendDestinationValue"].find("Float").text or 100)
                            qt = max(1, min(12, int(round(b_dest / 25.0))))
                            bend_dict = {"type": "bend", "points": [[0, 0], [60, qt]]}

                        slide_str = ""
                        if "Slide" in props and props["Slide"].find("Flags") is not None:
                            slide_str = "legato"

                        harm_str = ""
                        if "HarmonicType" in props and props["HarmonicType"].find("HType") is not None:
                            ht = (props["HarmonicType"].find("HType").text or "").lower()
                            harm_str = "pinch" if "pinch" in ht else "natural"

                        tech = ""
                        if is_dead:
                            tech = "dead_note"
                        elif bend_dict:
                            tech = "bend"
                        elif is_tap:
                            tech = "tapping"
                        elif harm_str:
                            tech = f"harmonic_{harm_str}"
                        elif hopo_dest:
                            tech = "hammer_on"
                        elif slide_str:
                            tech = "slide"
                        elif is_vib:
                            tech = "vibrato"
                        elif beat_pm:
                            tech = "palm_mute"

                        midi = tuning[s_num - 1] + fret + capo_offset
                        notes_out.append({
                            "string": s_num,
                            "fret": fret,
                            "midi": midi,
                            "technique": tech,
                            "dead": is_dead,
                            "ghost": False,
                            "tie": is_tie,
                            "hammerPull": hopo_orig,
                            "slide": slide_str,
                            "harmonic": harm_str,
                            "tap": is_tap,
                            "vibrato": is_vib,
                            "bend": bend_dict,
                        })

                    is_rest = len(notes_out) == 0
                    beat_obj = {
                        "dur": dur_str,
                        "dotted": dotted,
                        "tuplet": tuplet,
                        "isRest": is_rest,
                        "startSec": None,
                        "durSec": None,
                        "chord": ch_name,
                        "palmMute": beat_pm,
                        "letRing": beat_lr,
                        "vibrato": beat_vib,
                        "tremoloPicking": "",
                        "pickStroke": "",
                        "whammyBar": None,
                        "notes": [] if is_rest else notes_out,
                    }
                    if v_pos == 0:
                        voice_beats_by_q.append([cum_q, beat_obj])
                    elif not is_rest:
                        # Merge non-rest secondary voice notes (e.g. bass notes in chord-melody)
                        matched = next((vb[1] for vb in voice_beats_by_q if abs(vb[0] - cum_q) < 0.04), None)
                        if matched is not None:
                            existing_sf = {(n["string"], n["fret"]) for n in matched["notes"]}
                            for nn in notes_out:
                                if (nn["string"], nn["fret"]) not in existing_sf:
                                    matched["notes"].append(nn)
                                    existing_sf.add((nn["string"], nn["fret"]))
                            if matched["isRest"] and matched["notes"]:
                                matched["isRest"] = False
                            if ch_name and not matched["chord"]:
                                matched["chord"] = ch_name
                        else:
                            voice_beats_by_q.append([cum_q, beat_obj])

                    cum_q += float(_beat_duration_fraction(dur_str, dotted, tuplet)) * 4.0

            voice_beats_by_q.sort(key=lambda x: x[0])
            beats_out = [vb[1] for vb in voice_beats_by_q]

        if not beats_out:
            beats_out.append({
                "dur": "4", "dotted": False, "tuplet": None, "isRest": True,
                "startSec": None, "durSec": None, "chord": "",
                "palmMute": False, "letRing": False, "vibrato": False,
                "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": [],
            })

        measures_out.append({
            "number": m_idx,
            "timeSignature": ts_str,
            "bpm": cur_bpm,
            "repeatStart": rep_start,
            "repeatEnd": rep_end,
            "repeatCount": rep_cnt,
            "beats": beats_out,
        })

    if not any(not b["isRest"] for m in measures_out for b in m["beats"]):
        raise SoloParseError("Nenhuma nota encontrada no arquivo .gp/.gpx.")

    companion_chords_used = False
    if not chords_out and len(per_track_info) > 1:
        companion_by_bar = {}
        for m_idx, mb in enumerate(master_bars, start=1):
            bars_el = mb.find("Bars")
            bar_ids = (bars_el.text or "").strip().split() if bars_el is not None and bars_el.text else []
            for t_info in per_track_info:
                if t_info["is_perc"] or t_info["idx"] == chosen_track_idx or t_info["idx"] >= len(bar_ids):
                    continue
                comp_bar = bars_by_id.get(bar_ids[t_info["idx"]])
                if comp_bar is None:
                    continue
                v_el = comp_bar.find("Voices")
                v_ids = [vid for vid in ((v_el.text or "").split() if v_el is not None and v_el.text else []) if vid != "-1"]
                for vid in v_ids:
                    v_node = voices_by_id.get(vid)
                    if v_node is None:
                        continue
                    b_txt = (v_node.findtext("Beats") or "").split()
                    for bid in b_txt:
                        bel = beats_by_id.get(bid)
                        if bel is None:
                            continue
                        for nid in (bel.findtext("Notes") or "").split():
                            nel = notes_by_id.get(nid)
                            if nel is None:
                                continue
                            s_node = nel.find("./Properties/Property[@name='String']/String")
                            f_node = nel.find("./Properties/Property[@name='Fret']/Fret")
                            if s_node is None or f_node is None:
                                continue
                            gp_si = int((s_node.text or "0").strip())
                            s_num = max(1, min(6, t_info["num_strings"] - gp_si))
                            fret = max(0, min(24, int((f_node.text or "0").strip())))
                            midi = t_info["tuning"][s_num - 1] + fret + t_info["capo"]
                            bkt = companion_by_bar.setdefault(m_idx, {"bass_pc": None, "min_midi": 999, "pc_weights": {}})
                            pc = midi % 12
                            bkt["pc_weights"][pc] = bkt["pc_weights"].get(pc, 0.0) + 1.0
                            if midi < bkt["min_midi"]:
                                bkt["min_midi"] = midi
                                bkt["bass_pc"] = pc
        comp_chords = _infer_chords_from_companion_harmony(companion_by_bar, len(measures_out))
        if comp_chords:
            chords_out = comp_chords
            companion_chords_used = True

    chords_out.sort(key=lambda c: (c["bar"], c["beatStart"]))
    _populate_beat_timings(measures_out, default_bpm=init_bpm)
    warnings = [f"Capotraste detectado na casa {capo_offset}; alturas MIDI ajustadas."] if capo_offset else []
    return {
        "title": title,
        "artist": artist,
        "sourceFormat": source_format,
        "bpm": init_bpm,
        "timeSignature": measures_out[0]["timeSignature"],
        "tuning": tuning,
        "keyHint": key_hint,
        "chords": chords_out,
        "companionChordsUsed": companion_chords_used,
        "tracks": tracks_meta,
        "selectedTrackIndex": chosen_track_idx,
        "sections": sections_out,
        "warnings": warnings,
        "measures": measures_out,
    }


def parse_gp7_zip(raw_bytes, filename="Solo.gp", bpm_override=None, track_index=None):
    try:
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            names = zf.namelist()
            target = "Content/score.gpif" if "Content/score.gpif" in names else next(
                (n for n in names if n.lower().endswith("score.gpif")), None
            )
            if not target:
                raise SoloParseError("Arquivo .gp não contém Content/score.gpif.")
            xml_text = zf.read(target).decode("utf-8", errors="replace")
    except zipfile.BadZipFile as exc:
        raise SoloParseError(f"Arquivo .gp inválido (ZIP corrompido): {exc}")
    return parse_gpif_xml(xml_text, filename=filename, source_format="gp", bpm_override=bpm_override, track_index=track_index)


def _decompress_bcfz(raw_bytes):
    if len(raw_bytes) < 8 or raw_bytes[:4] != b"BCFZ":
        raise SoloParseError("Cabeçalho BCFZ inválido no arquivo .gpx.")
    expected_len = struct.unpack_from("<I", raw_bytes, 4)[0]
    if expected_len <= 0 or expected_len > 32 * 1024 * 1024:
        raise SoloParseError("Tamanho descomprimido inválido no arquivo .gpx.")

    data = raw_bytes[8:]
    byte_pos = 0
    bit_pos = 0

    def read_bit():
        nonlocal byte_pos, bit_pos
        if byte_pos >= len(data):
            raise EOFError("Fim inesperado do stream BCFZ")
        b = (data[byte_pos] >> (7 - bit_pos)) & 1
        bit_pos += 1
        if bit_pos == 8:
            bit_pos = 0
            byte_pos += 1
        return b

    def read_bits(n):
        val = 0
        for _ in range(n):
            val = (val << 1) | read_bit()
        return val

    def read_bits_rev(n):
        val = 0
        for i in range(n):
            val |= (read_bit() << i)
        return val

    out = bytearray()
    try:
        while len(out) < expected_len and byte_pos < len(data):
            flag = read_bit()
            if flag == 1:
                word_size = read_bits(4)
                offset = read_bits_rev(word_size)
                length = read_bits_rev(word_size)
                if offset <= 0 or offset > len(out):
                    raise SoloParseError("Referência LZ inválida durante descompressão .gpx BCFZ.")
                for _ in range(length):
                    out.append(out[-offset])
                    if len(out) >= expected_len:
                        break
            else:
                length = read_bits_rev(2)
                for _ in range(length):
                    out.append(read_bits(8))
                    if len(out) >= expected_len:
                        break
    except EOFError:
        pass
    return bytes(out)


def _extract_gpif_from_bcfs(bcfs_bytes):
    if len(bcfs_bytes) < 4096 or bcfs_bytes[:4] != b"BCFS":
        raise SoloParseError("Sistema de arquivos BCFS inválido no arquivo .gpx.")
    sector_size = 4096
    n_sectors = len(bcfs_bytes) // sector_size
    for sec in range(1, n_sectors):
        off = sec * sector_size
        entry_type = struct.unpack_from("<I", bcfs_bytes, off)[0]
        if entry_type == 2:
            raw_name = bcfs_bytes[off + 4 : off + 131]
            fname = raw_name.split(b"\x00", 1)[0].decode("utf-8", errors="ignore").strip()
            fsize = struct.unpack_from("<I", bcfs_bytes, off + 0x8C)[0]
            if fname.lower().endswith("score.gpif"):
                chunks = []
                idx_off = off + 0x94
                while idx_off + 4 <= off + sector_size:
                    sec_idx = struct.unpack_from("<I", bcfs_bytes, idx_off)[0]
                    if sec_idx == 0:
                        break
                    if sec_idx < n_sectors:
                        chunks.append(bcfs_bytes[sec_idx * sector_size : (sec_idx + 1) * sector_size])
                    idx_off += 4
                blob = b"".join(chunks)[:fsize]
                if blob:
                    return blob.decode("utf-8", errors="replace")
    raise SoloParseError("Arquivo score.gpif não encontrado dentro do contêiner .gpx BCFS.")


def parse_gpx_container(raw_bytes, filename="Solo.gpx", bpm_override=None, track_index=None):
    if raw_bytes.startswith(b"BCFZ"):
        bcfs = _decompress_bcfz(raw_bytes)
        xml_text = _extract_gpif_from_bcfs(bcfs)
        return parse_gpif_xml(xml_text, filename=filename, source_format="gpx", bpm_override=bpm_override, track_index=track_index)
    if raw_bytes.startswith(b"BCFS"):
        xml_text = _extract_gpif_from_bcfs(raw_bytes)
        return parse_gpif_xml(xml_text, filename=filename, source_format="gpx", bpm_override=bpm_override, track_index=track_index)
    if raw_bytes.startswith(b"PK\x03\x04"):
        return parse_gp7_zip(raw_bytes, filename=filename, bpm_override=bpm_override, track_index=track_index)
    raise SoloParseError(
        "Formato .gpx não reconhecido ou variante proprietária sem score.gpif legível. "
        "Exporte para .gp, .gp5, MusicXML ou AlphaTex."
    )


# =============================================================================
# PARSER 4: MUSICXML (.xml / .musicxml / .mxl) + VITERBI FALLBACK
# =============================================================================
def parse_musicxml(content_text=None, raw_bytes=None, filename="Solo.musicxml", bpm_override=None):
    xml_text = content_text
    if raw_bytes and raw_bytes[:4] == b"PK\x03\x04":
        try:
            with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
                names = zf.namelist()
                target = None
                if "META-INF/container.xml" in names:
                    croot = _strip_xml_ns(ET.fromstring(zf.read("META-INF/container.xml")))
                    rf = croot.find(".//rootfile")
                    if rf is not None and rf.get("full-path") in names:
                        target = rf.get("full-path")
                if not target:
                    target = next((n for n in names if n.lower().endswith((".musicxml", ".xml")) and "container" not in n.lower()), None)
                if not target:
                    raise SoloParseError("Arquivo .mxl não contém documento MusicXML.")
                xml_text = zf.read(target).decode("utf-8", errors="replace")
        except zipfile.BadZipFile as exc:
            raise SoloParseError(f"Arquivo .mxl inválido: {exc}")
    elif raw_bytes and not xml_text:
        xml_text = raw_bytes.decode("utf-8", errors="replace")

    try:
        root = ET.fromstring(xml_text or "")
    except ET.ParseError as exc:
        raise SoloParseError(f"MusicXML inválido: {exc}")
    _strip_xml_ns(root)

    wt = root.find("./work/work-title")
    mt = root.find("./movement-title")
    title = ((wt.text if wt is not None else None) or (mt.text if mt is not None else None) or os.path.splitext(os.path.basename(filename))[0] or "Solo MusicXML").strip()

    parts = root.findall("./part")
    if not parts:
        raise SoloParseError("Nenhuma parte (<part>) encontrada no MusicXML.")

    # Prefer part with TAB tuning or <technical><string>
    chosen_part = parts[0]
    for p in parts:
        if p.find(".//staff-tuning") is not None or p.find(".//technical/string") is not None:
            chosen_part = p
            break

    tuning = list(DEFAULT_TUNING_MIDIS)
    st_els = chosen_part.findall(".//attributes/staff-details/staff-tuning")
    if len(st_els) >= 6:
        line_midis = {}
        for st in st_els:
            line = int(st.get("line") or 1)
            step = (st.findtext("tuning-step") or "E").strip().upper()
            alter = int(float(st.findtext("tuning-alter") or 0))
            octv = int(float(st.findtext("tuning-octave") or 4))
            pc = NOTE_TO_PC.get(step, 4)
            line_midis[line] = (octv + 1) * 12 + pc + alter
        # MusicXML line=1 is lowest string (6th) .. line=6 is highest (1st)
        ordered = [line_midis.get(ln, DEFAULT_TUNING_MIDIS[6 - ln]) for ln in range(6, 0, -1)]
        if ordered[0] > ordered[-1]:
            tuning = ordered

    type_to_dur = {"whole": "1", "half": "2", "quarter": "4", "eighth": "8", "16th": "16", "32nd": "32"}
    kind_to_suffix = {
        "major": "", "minor": "m", "dominant": "7", "major-seventh": "maj7",
        "minor-seventh": "m7", "half-diminished": "m7b5", "diminished-seventh": "dim7",
        "diminished": "dim", "augmented": "aug", "suspended-fourth": "sus4",
        "suspended-second": "sus2", "power": "5", "major-sixth": "6", "minor-sixth": "m6",
        "dominant-ninth": "9", "major-ninth": "maj9", "minor-ninth": "m9",
    }

    divisions = 4
    cur_ts = "4/4"
    cur_bpm = max(30, min(300, int(bpm_override or 110)))
    init_bpm = cur_bpm
    found_first_tempo = bool(bpm_override)

    measures_out = []
    chords_out = []
    missing_tab_refs = []  # (m_idx, b_idx, n_idx, midi, is_legato)

    for m_idx, mel in enumerate(chosen_part.findall("./measure"), start=1):
        cursor_div = 0
        beats_out = []
        pending_chord = ""

        for child in list(mel):
            tag = child.tag
            if tag == "attributes":
                div_txt = child.findtext("divisions")
                if div_txt:
                    divisions = max(1, int(float(div_txt)))
                t_el = child.find("time")
                if t_el is not None:
                    b_num = t_el.findtext("beats")
                    b_den = t_el.findtext("beat-type")
                    if b_num and b_den:
                        cur_ts = f"{int(b_num)}/{int(b_den)}"
            elif tag == "direction":
                snd = child.find("sound")
                if snd is not None and snd.get("tempo") and not bpm_override:
                    cur_bpm = max(30, min(300, int(round(float(snd.get("tempo"))))))
                    if not found_first_tempo:
                        init_bpm = cur_bpm
                        found_first_tempo = True
                pm = child.findtext(".//per-minute")
                if pm and not bpm_override:
                    try:
                        cur_bpm = max(30, min(300, int(round(float(pm)))))
                        if not found_first_tempo:
                            init_bpm = cur_bpm
                            found_first_tempo = True
                    except Exception:
                        pass
            elif tag == "harmony":
                r_step = (child.findtext("./root/root-step") or "C").strip().upper()
                r_alt = int(float(child.findtext("./root/root-alter") or 0))
                alt_s = "#" if r_alt > 0 else ("b" if r_alt < 0 else "")
                k_txt = (child.findtext("kind") or "major").strip().lower()
                suf = kind_to_suffix.get(k_txt, "")
                sym = f"{r_step}{alt_s}{suf}"
                b_step = child.findtext("./bass/bass-step")
                if b_step:
                    b_alt = int(float(child.findtext("./bass/bass-alter") or 0))
                    ba_s = "#" if b_alt > 0 else ("b" if b_alt < 0 else "")
                    sym += f"/{b_step.strip().upper()}{ba_s}"
                beat_pos = 1.0 + (cursor_div / max(1, divisions))
                chords_out.append({
                    "bar": m_idx, "beatStart": round(beat_pos, 3),
                    "startSec": None, "endSec": None, "symbol": sym,
                })
                pending_chord = sym
            elif tag == "backup":
                d = int(float(child.findtext("duration") or 0))
                cursor_div = max(0, cursor_div - d)
            elif tag == "forward":
                d = int(float(child.findtext("duration") or 0))
                cursor_div += d
            elif tag == "note":
                voice_id = (child.findtext("voice") or "1").strip()
                if voice_id not in ("1", ""):
                    continue
                is_chord_note = child.find("chord") is not None
                is_rest = child.find("rest") is not None
                dur_divs = int(float(child.findtext("duration") or divisions))
                if not is_chord_note:
                    cursor_div += dur_divs

                n_type = (child.findtext("type") or "").strip().lower()
                dotted = child.find("dot") is not None
                tm = child.find("time-modification")
                tuplet = int(tm.findtext("actual-notes") or 0) if tm is not None else None
                if tuplet not in TUPLET_RATIOS:
                    tuplet = None

                if n_type in type_to_dur:
                    dur_str = type_to_dur[n_type]
                else:
                    dur_str, dotted, tuplet = _snap_quarter_beats_to_rhythm(dur_divs / max(1, divisions))

                if is_rest:
                    if not is_chord_note:
                        beats_out.append({
                            "dur": dur_str, "dotted": dotted, "tuplet": tuplet, "isRest": True,
                            "startSec": None, "durSec": None, "chord": pending_chord,
                            "palmMute": False, "letRing": False, "vibrato": False,
                            "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": [],
                        })
                        pending_chord = ""
                    continue

                pitch_el = child.find("pitch")
                if pitch_el is not None:
                    step = (pitch_el.findtext("step") or "E").strip().upper()
                    alter = int(float(pitch_el.findtext("alter") or 0))
                    octv = int(float(pitch_el.findtext("octave") or 4))
                    midi = (octv + 1) * 12 + NOTE_TO_PC.get(step, 4) + alter
                else:
                    midi = 64

                tech_el = child.find("./notations/technical")
                s_num = None
                fret = None
                bend_dict = None
                harm_str = ""
                is_tap = False
                is_hammer_on = False
                is_pull_off = False
                slide_str = ""
                is_pm = False
                is_vib = child.find("./notations/ornaments/wavy-line") is not None

                if tech_el is not None:
                    s_txt = tech_el.findtext("string")
                    f_txt = tech_el.findtext("fret")
                    if s_txt and f_txt:
                        s_num = max(1, min(6, int(float(s_txt))))
                        fret = max(0, min(24, int(float(f_txt))))
                    if tech_el.find("bend") is not None:
                        ba = float(tech_el.findtext("./bend/bend-alter") or 2)
                        qt = max(1, min(12, int(round(ba * 2))))
                        bend_dict = {"type": "bend", "points": [[0, 0], [60, qt]]}
                    if tech_el.find("hammer-on") is not None:
                        is_hammer_on = True
                    if tech_el.find("pull-off") is not None:
                        is_pull_off = True
                    if tech_el.find("tap") is not None:
                        is_tap = True
                    if tech_el.find("harmonic") is not None:
                        harm_str = "natural"

                if child.find("./notations/slide") is not None or child.find("./notations/glissando") is not None:
                    slide_str = "legato"
                tie_el = child.find("tie")
                is_tie = bool(tie_el is not None and tie_el.get("type") == "stop")

                tech_tag = ""
                if bend_dict:
                    tech_tag = "bend"
                elif is_tap:
                    tech_tag = "tapping"
                elif harm_str:
                    tech_tag = "harmonic_natural"
                elif is_hammer_on:
                    tech_tag = "hammer_on"
                elif is_pull_off:
                    tech_tag = "pull_off"
                elif slide_str:
                    tech_tag = "slide"
                elif is_vib:
                    tech_tag = "vibrato"

                note_obj = {
                    "string": s_num if s_num is not None else 1,
                    "fret": fret if fret is not None else 0,
                    "midi": midi,
                    "technique": tech_tag,
                    "dead": False, "ghost": False, "tie": is_tie,
                    "hammerPull": is_hammer_on or is_pull_off,
                    "slide": slide_str, "harmonic": harm_str,
                    "tap": is_tap, "vibrato": is_vib, "bend": bend_dict,
                }

                if is_chord_note and beats_out and not beats_out[-1]["isRest"]:
                    beats_out[-1]["notes"].append(note_obj)
                    b_idx = len(beats_out) - 1
                else:
                    beats_out.append({
                        "dur": dur_str, "dotted": dotted, "tuplet": tuplet, "isRest": False,
                        "startSec": None, "durSec": None, "chord": pending_chord,
                        "palmMute": is_pm, "letRing": False, "vibrato": is_vib,
                        "tremoloPicking": "", "pickStroke": "", "whammyBar": None,
                        "notes": [note_obj],
                    })
                    pending_chord = ""
                    b_idx = len(beats_out) - 1

                if s_num is None or fret is None:
                    missing_tab_refs.append((len(measures_out), b_idx, len(beats_out[b_idx]["notes"]) - 1, midi, is_hammer_on or is_pull_off))

        if beats_out:
            measures_out.append({
                "number": m_idx, "timeSignature": cur_ts, "bpm": cur_bpm,
                "repeatStart": False, "repeatEnd": False, "repeatCount": 2,
                "beats": beats_out,
            })

    if not measures_out or not any(not b["isRest"] for m in measures_out for b in m["beats"]):
        raise SoloParseError("Nenhuma nota encontrada no arquivo MusicXML.")

    # Viterbi fallback for standard-notation MusicXML missing <technical><string><fret>
    if missing_tab_refs:
        v_items = [{"midi": m, "is_legato": leg} for (_, _, _, m, leg) in missing_tab_refs]
        mapped = optimize_fingering_viterbi(v_items, tuning=tuning)
        for (mi, bi, ni, _, _), (s_val, f_val) in zip(missing_tab_refs, mapped):
            measures_out[mi]["beats"][bi]["notes"][ni]["string"] = s_val
            measures_out[mi]["beats"][bi]["notes"][ni]["fret"] = f_val

    _populate_beat_timings(measures_out, default_bpm=init_bpm)
    return {
        "title": title,
        "sourceFormat": "musicxml",
        "bpm": init_bpm,
        "timeSignature": measures_out[0]["timeSignature"],
        "tuning": tuning,
        "keyHint": None,
        "chords": chords_out,
        "warnings": [],
        "measures": measures_out,
    }


# =============================================================================
# PARSER 5: PURE-PYTHON SMF MIDI (.mid / .midi) + VITERBI
# =============================================================================
def _read_vlq(buf, pos):
    val = 0
    while pos < len(buf):
        b = buf[pos]
        pos += 1
        val = (val << 7) | (b & 0x7F)
        if not (b & 0x80):
            break
    return val, pos


def parse_midi(raw_bytes, filename="Solo.mid", bpm_override=None):
    if len(raw_bytes) < 14 or raw_bytes[:4] != b"MThd":
        raise SoloParseError("Arquivo MIDI inválido (cabeçalho MThd ausente).")
    hdr_len = struct.unpack_from(">I", raw_bytes, 4)[0]
    if hdr_len < 6 or 8 + hdr_len > len(raw_bytes):
        raise SoloParseError("Cabeçalho MThd MIDI truncado.")
    fmt, ntrks, division = struct.unpack_from(">HHH", raw_bytes, 8)
    if division & 0x8000:
        # SMPTE fallback
        fps = 256 - (division >> 8)
        tpf = division & 0xFF
        division = max(96, fps * tpf // 2)
    division = max(1, division)

    pos = 8 + hdr_len
    tempo_events = []  # (tick, bpm)
    ts_events = []     # (tick, num, den)
    chord_markers = [] # (tick, symbol)
    tracks_notes = []  # list of (track_name, list_of_notes)

    for _ in range(ntrks):
        if pos + 8 > len(raw_bytes) or raw_bytes[pos : pos + 4] != b"MTrk":
            break
        trk_len = struct.unpack_from(">I", raw_bytes, pos + 4)[0]
        trk_end = min(len(raw_bytes), pos + 8 + trk_len)
        p = pos + 8
        pos = trk_end

        abs_tick = 0
        running_status = 0
        track_name = ""
        open_notes = {}  # (ch, pitch) -> (start_tick, vel)
        finished = []    # (start_tick, dur_tick, pitch, vel, ch)

        while p < trk_end:
            delta, p = _read_vlq(raw_bytes, p)
            abs_tick += delta
            if p >= trk_end:
                break
            status = raw_bytes[p]
            if status < 0x80:
                if running_status == 0:
                    break
                status = running_status
            else:
                p += 1
                if 0x80 <= status <= 0xEF:
                    running_status = status
                else:
                    running_status = 0

            if status == 0xFF:
                if p >= trk_end:
                    break
                mtype = raw_bytes[p]
                p += 1
                mlen, p = _read_vlq(raw_bytes, p)
                payload = raw_bytes[p : min(trk_end, p + mlen)]
                p = min(trk_end, p + mlen)
                if mtype == 0x51 and len(payload) >= 3:
                    us_per_q = (payload[0] << 16) | (payload[1] << 8) | payload[2]
                    if us_per_q > 0:
                        tempo_events.append((abs_tick, max(30, min(300, int(round(60_000_000 / us_per_q))))))
                elif mtype == 0x58 and len(payload) >= 2:
                    ts_events.append((abs_tick, max(1, payload[0]), 1 << payload[1]))
                elif mtype == 0x03:
                    track_name = payload.decode("utf-8", errors="ignore").strip()
                elif mtype in (0x01, 0x06):
                    txt = payload.decode("utf-8", errors="ignore").strip()
                    if _is_chord_token(txt):
                        chord_markers.append((abs_tick, txt))
            elif status in (0xF0, 0xF7):
                slen, p = _read_vlq(raw_bytes, p)
                p = min(trk_end, p + slen)
            else:
                cmd = status & 0xF0
                ch = status & 0x0F
                if cmd in (0xC0, 0xD0):
                    p = min(trk_end, p + 1)
                    continue
                if p + 2 > trk_end:
                    break
                d1, d2 = raw_bytes[p], raw_bytes[p + 1]
                p += 2

                if ch == 9:
                    # Skip percussion channel 10 (0-indexed 9)
                    continue
                if cmd == 0x90 and d2 > 0:
                    if (ch, d1) in open_notes:
                        st_t, st_v = open_notes.pop((ch, d1))
                        finished.append((st_t, max(1, abs_tick - st_t), d1, st_v, ch))
                    open_notes[(ch, d1)] = (abs_tick, d2)
                elif cmd == 0x80 or (cmd == 0x90 and d2 == 0):
                    if (ch, d1) in open_notes:
                        st_t, st_v = open_notes.pop((ch, d1))
                        finished.append((st_t, max(1, abs_tick - st_t), d1, st_v, ch))

        for (ch, pitch), (st_t, st_v) in open_notes.items():
            finished.append((st_t, division // 2, pitch, st_v, ch))

        if finished:
            tracks_notes.append((track_name, finished))

    if not tracks_notes:
        raise SoloParseError("Nenhuma nota melódica encontrada no arquivo MIDI.")

    # Select best lead/guitar track
    def score_track(item):
        tname, notes = item
        bonus = 50 if any(k in tname.lower() for k in ("solo", "lead", "guitar", "gtr", "melody")) else 0
        return len(notes) + bonus

    chosen_name, raw_notes = max(tracks_notes, key=score_track)
    raw_notes.sort(key=lambda x: (x[0], -x[2]))

    init_bpm = int(bpm_override or (tempo_events[0][1] if tempo_events else 120))
    init_bpm = max(30, min(300, init_bpm))
    ts_num, ts_den = (ts_events[0][1], ts_events[0][2]) if ts_events else (4, 4)
    ts_str = f"{ts_num}/{ts_den}"
    ticks_per_bar = max(1, int(round(division * 4.0 * (ts_num / ts_den))))

    # Group simultaneous NoteOns into beats
    sim_thresh = max(1, int(round(division * 0.08)))
    grouped_beats = []  # (start_tick, dur_tick, [midi...])
    for st_t, dur_t, pitch, _, _ in raw_notes:
        if grouped_beats and abs(st_t - grouped_beats[-1][0]) <= sim_thresh:
            grouped_beats[-1][2].append(pitch)
        else:
            grouped_beats.append([st_t, dur_t, [pitch]])

    # Run Viterbi fingering across all beats
    tuning = list(DEFAULT_TUNING_MIDIS)
    v_items = []
    for _, _, pitches in grouped_beats:
        if len(pitches) == 1:
            v_items.append({"midi": pitches[0], "is_legato": False})
        else:
            v_items.append({"chord_midis": pitches, "is_legato": False})
    fingered = optimize_fingering_viterbi(v_items, tuning=tuning)

    measures_dict = {}
    chords_out = []
    for tick, sym in chord_markers:
        bar_num = tick // ticks_per_bar + 1
        beat_in_bar = 1.0 + ((tick % ticks_per_bar) / division)
        chords_out.append({
            "bar": bar_num, "beatStart": round(beat_in_bar, 3),
            "startSec": None, "endSec": None, "symbol": sym,
        })

    for idx, (st_t, dur_t, pitches) in enumerate(grouped_beats):
        bar_num = st_t // ticks_per_bar + 1
        q_dur = dur_t / float(division)
        dur_str, dotted, tup = _snap_quarter_beats_to_rhythm(q_dur)
        start_sec = (st_t / float(division)) * (60.0 / init_bpm)
        dur_sec = max(0.05, (dur_t / float(division)) * (60.0 / init_bpm))

        sf_res = fingered[idx]
        sf_list = sf_res if isinstance(sf_res, list) else [sf_res]
        notes_out = []
        for s_val, f_val in sf_list:
            notes_out.append({
                "string": s_val, "fret": f_val, "midi": tuning[s_val - 1] + f_val,
                "technique": "", "dead": False, "ghost": False, "tie": False,
                "hammerPull": False, "slide": "", "harmonic": "", "tap": False,
                "vibrato": False, "bend": None,
            })

        measures_dict.setdefault(bar_num, []).append({
            "dur": dur_str, "dotted": dotted, "tuplet": tup, "isRest": False,
            "startSec": round(start_sec, 4), "durSec": round(dur_sec, 4),
            "chord": "", "palmMute": False, "letRing": False, "vibrato": False,
            "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": notes_out,
        })

    max_bar = max(measures_dict.keys())
    measures_out = []
    for bnum in range(1, max_bar + 1):
        blist = measures_dict.get(bnum) or [{
            "dur": "1", "dotted": False, "tuplet": None, "isRest": True,
            "startSec": None, "durSec": None, "chord": "",
            "palmMute": False, "letRing": False, "vibrato": False,
            "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": [],
        }]
        measures_out.append({
            "number": bnum, "timeSignature": ts_str, "bpm": init_bpm,
            "repeatStart": False, "repeatEnd": False, "repeatCount": 2,
            "beats": blist,
        })

    _populate_beat_timings(measures_out, default_bpm=init_bpm)
    title = chosen_name or os.path.splitext(os.path.basename(filename))[0] or "Solo MIDI"
    return {
        "title": title,
        "sourceFormat": "midi",
        "bpm": init_bpm,
        "timeSignature": ts_str,
        "tuning": tuning,
        "keyHint": None,
        "chords": chords_out,
        "warnings": [],
        "measures": measures_out,
    }


# =============================================================================
# PARSER 6: AUDIO + CHORDS (soundfile / ffmpeg + Spectral-Flux + Vectorized YIN)
# =============================================================================
def _decode_audio_to_pcm(raw_bytes=None, filepath=None, sample_rate=22050):
    if raw_bytes is not None:
        try:
            import soundfile as sf
            data, sr = sf.read(io.BytesIO(raw_bytes), dtype="float32", always_2d=False)
            if data.ndim > 1:
                data = np.mean(data, axis=1)
            if sr != sample_rate and data.size > 0:
                new_len = max(1, int(round(len(data) * sample_rate / float(sr))))
                x_old = np.linspace(0.0, 1.0, len(data), endpoint=False)
                x_new = np.linspace(0.0, 1.0, new_len, endpoint=False)
                data = np.interp(x_new, x_old, data).astype(np.float32)
            return np.asarray(data, dtype=np.float32), sample_rate
        except Exception:
            pass

        ffmpeg = find_ffmpeg_exe()
        if not ffmpeg:
            raise SoloParseError("FFmpeg não disponível para decodificar este formato de áudio.")
        proc = subprocess.run(
            [ffmpeg, "-v", "error", "-i", "pipe:0", "-vn", "-ac", "1", "-ar", str(sample_rate), "-f", "f32le", "pipe:1"],
            input=raw_bytes,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=25,
        )
        if proc.returncode != 0 or len(proc.stdout) < 2048:
            raise SoloParseError("Falha ao decodificar arquivo de áudio enviado.")
        n_b = len(proc.stdout) - (len(proc.stdout) % 4)
        return np.frombuffer(proc.stdout[:n_b], dtype=np.float32).copy(), sample_rate

    if filepath:
        try:
            import soundfile as sf
            data, sr = sf.read(filepath, dtype="float32", always_2d=False)
            if data.ndim > 1:
                data = np.mean(data, axis=1)
            if sr != sample_rate and data.size > 0:
                new_len = max(1, int(round(len(data) * sample_rate / float(sr))))
                x_old = np.linspace(0.0, 1.0, len(data), endpoint=False)
                x_new = np.linspace(0.0, 1.0, new_len, endpoint=False)
                data = np.interp(x_new, x_old, data).astype(np.float32)
            return np.asarray(data, dtype=np.float32), sample_rate
        except Exception:
            from .audio_analyzer import _decode_mono_pcm
            return _decode_mono_pcm(filepath, sample_rate=sample_rate), sample_rate

    raise SoloParseError("Nenhum arquivo de áudio informado.")


def _yin_pitch_frame(frame, sr):
    """Vectorized YIN fundamental estimator with 2*tau / 3*tau sub-harmonic octave guard."""
    n = frame.size
    if n < 256:
        return None
    rms = float(np.sqrt(np.mean(frame * frame)))
    if rms < 0.008:
        return None

    half = n // 2
    tau_min = max(4, int(sr // 1400))
    tau_max = min(half - 2, int(sr // 65))
    if tau_max <= tau_min + 2:
        return None

    # Difference function d[tau] via sliding vector slices (fast for N=1024)
    w = frame[:half]
    e0 = float(np.sum(w * w))
    taus = np.arange(0, tau_max + 1)
    # Build matrix of shifted windows (tau_max+1, half)
    idx = taus[:, None] + np.arange(half)[None, :]
    shifted = frame[idx]
    diff = e0 + np.sum(shifted * shifted, axis=1) - 2.0 * (shifted @ w)
    diff[0] = 0.0

    # Cumulative mean normalized difference function
    cmndf = np.ones_like(diff, dtype=np.float32)
    running = np.cumsum(diff[1:])
    cmndf[1:] = diff[1:] * np.arange(1, diff.size, dtype=np.float32) / np.maximum(1e-9, running)

    sub = cmndf[tau_min:tau_max]
    below = np.where(sub < 0.15)[0]
    if below.size > 0:
        tau = int(below[0]) + tau_min
        while tau + 1 < tau_max and cmndf[tau + 1] < cmndf[tau]:
            tau += 1
    else:
        tau = int(np.argmin(sub)) + tau_min
        if cmndf[tau] >= 0.28:
            return None

    # Sub-harmonic octave guard (2*tau and 3*tau)
    t2 = tau * 2
    if t2 < tau_max and cmndf[t2] < cmndf[tau] * 0.62:
        tau = t2
        while tau + 1 < tau_max and cmndf[tau + 1] < cmndf[tau]:
            tau += 1
    else:
        t3 = tau * 3
        if t3 < tau_max and cmndf[t3] < cmndf[tau] * 0.55:
            tau = t3

    # Parabolic refinement
    if 1 <= tau < tau_max - 1:
        y0, y1, y2 = float(cmndf[tau - 1]), float(cmndf[tau]), float(cmndf[tau + 1])
        denom = 2.0 * (2.0 * y1 - y2 - y0)
        if abs(denom) > 1e-9:
            tau_f = tau + (y2 - y0) / denom
        else:
            tau_f = float(tau)
    else:
        tau_f = float(tau)

    if tau_f <= 0:
        return None
    freq = sr / tau_f
    if freq < 65.0 or freq > 1400.0:
        return None
    midi_f = 69.0 + 12.0 * math.log2(freq / 440.0)
    return midi_f, float(1.0 - min(1.0, cmndf[tau]))


def parse_audio_pcm_solo(pcm, sample_rate=22050, title="Solo Audio", bpm_override=None, has_explicit_chords=False):
    pcm = np.asarray(pcm, dtype=np.float32)
    if pcm.size < sample_rate // 4:
        raise SoloParseError("Áudio muito curto para segmentação de notas.")

    win = 1024
    hop = 256
    n_frames = max(0, (pcm.size - win) // hop + 1)
    if n_frames < 4:
        raise SoloParseError("Áudio insuficiente para análise espectral.")

    hann = np.hanning(win).astype(np.float32)
    starts = np.arange(n_frames, dtype=np.int64) * hop
    idx = np.arange(win)[None, :] + starts[:, None]
    frames = pcm[idx] * hann[None, :]
    rms_arr = np.sqrt(np.mean(frames * frames, axis=1))

    mag = np.abs(np.fft.rfft(frames, axis=1))
    log_spec = np.log1p(mag * 12.0)
    flux = np.zeros(n_frames, dtype=np.float32)
    flux[1:] = np.mean(np.maximum(0.0, log_spec[1:] - log_spec[:-1]), axis=1)

    peak_rms = float(np.max(rms_arr))
    rms_floor = max(0.008, peak_rms * 0.08)
    flux_std = float(np.std(flux))
    max_flux = float(np.max(flux)) if flux.size else 0.0

    # Local moving median threshold + peak picking (>= 7 frames ~ 81ms apart)
    onset_frames = []
    min_gap = 7
    # Capture attack at frame 0 if audio starts immediately with a note
    if rms_arr[0] >= rms_floor and (n_frames < 3 or rms_arr[min(2, n_frames - 1)] >= rms_floor):
        onset_frames.append(0)

    for t in range(1, n_frames - 1):
        rms_after = float(np.max(rms_arr[t + 1 : min(n_frames, t + 4)]))
        if rms_after < rms_floor:
            # Reject note-offset / tail decay transients
            continue
        w0 = max(0, t - 7)
        w1 = min(n_frames, t + 8)
        thresh = max(float(np.median(flux[w0:w1])) + 0.35 * flux_std, max_flux * 0.12)
        prev_min_rms = float(np.min(rms_arr[max(0, t - 4) : t + 1]))
        rms_attack = (rms_after > prev_min_rms * 1.20) or (flux[t] >= max_flux * 0.25 and rms_after >= rms_arr[t] * 0.85)
        if rms_attack and flux[t] > thresh and flux[t] >= flux[t - 1] and flux[t] >= flux[t + 1]:
            if not onset_frames or (t - onset_frames[-1]) >= min_gap:
                onset_frames.append(t)

    # Also ensure first audible segment is captured if attack happened at frame 0
    if not onset_frames:
        audible = np.where(rms_arr >= rms_floor)[0]
        if audible.size > 0:
            onset_frames.append(int(audible[0]))

    if not onset_frames:
        raise SoloParseError("Nenhuma nota audível detectada no áudio enviado.")

    # High-pass (>1100 Hz) energy ratio for legato detection
    freqs = np.fft.rfftfreq(win, d=1.0 / sample_rate)
    hf_mask = freqs >= 1100.0
    hf_ratio = np.sum(mag[:, hf_mask], axis=1) / np.maximum(1e-6, np.sum(mag, axis=1))

    # Downsample to 11025 Hz for BPM & chord timeline fallback
    pcm_11k = pcm[::2] if sample_rate >= 20000 else pcm
    sr_11k = sample_rate // 2 if sample_rate >= 20000 else sample_rate
    chords_out = []
    if bpm_override:
        eff_bpm = max(30, min(300, int(round(float(bpm_override)))))
    else:
        try:
            kres = analyze_pcm_key_and_bpm(pcm_11k, sample_rate=sr_11k)
            eff_bpm = max(30, min(300, int(kres.get("bpm") or 110)))
            if not has_explicit_chords:
                for c in (kres.get("chords") or []):
                    chords_out.append({
                        "bar": max(1, int(c["start"] / (4.0 * 60.0 / eff_bpm)) + 1),
                        "beatStart": 1.0,
                        "startSec": float(c["start"]),
                        "endSec": float(c["end"]),
                        "symbol": str(c["chord"]),
                    })
        except Exception:
            eff_bpm = 110

    if not has_explicit_chords and not chords_out and pcm_11k.size >= 4096:
        try:
            tl = extract_chord_timeline(pcm_11k, sample_rate=sr_11k, bpm=eff_bpm)
            for c in (tl.get("chords") or []):
                chords_out.append({
                    "bar": max(1, int(c["start"] / (4.0 * 60.0 / eff_bpm)) + 1),
                    "beatStart": 1.0,
                    "startSec": float(c["start"]),
                    "endSec": float(c["end"]),
                    "symbol": str(c["chord"]),
                })
        except Exception:
            pass

    # Segment notes and track pitch contour via YIN
    detected_notes = []
    skip_offset = max(1, int(round(0.012 * sample_rate)))
    for i_on, f_start in enumerate(onset_frames):
        s_samp = f_start * hop
        f_end_bound = onset_frames[i_on + 1] if i_on + 1 < len(onset_frames) else n_frames
        seg_peak_rms = float(np.max(rms_arr[f_start:f_end_bound])) if f_end_bound > f_start else float(rms_arr[f_start])
        f_end = f_end_bound
        for ft in range(f_start + 1, f_end_bound):
            if rms_arr[ft] < max(rms_floor * 0.7, seg_peak_rms * 0.16):
                f_end = ft
                break
        e_samp = min(pcm.size, max(s_samp + win, f_end * hop))

        midi_floats = []
        scan_pos = min(s_samp + skip_offset, max(0, e_samp - win))
        if scan_pos + win > pcm.size:
            scan_pos = max(0, pcm.size - win)
        while scan_pos + win <= e_samp and scan_pos + win <= pcm.size:
            res = _yin_pitch_frame(pcm[scan_pos : scan_pos + win], sample_rate)
            if res is not None:
                midi_floats.append(res[0])
            scan_pos += hop
        if not midi_floats and s_samp + win <= pcm.size:
            res = _yin_pitch_frame(pcm[s_samp : s_samp + win], sample_rate)
            if res is not None:
                midi_floats.append(res[0])
        if not midi_floats:
            continue

        head_slice = midi_floats[: max(1, min(4, len(midi_floats)))]
        base_midi = int(round(float(np.median(head_slice))))
        bend_dict = None
        tech = ""
        excursion = max(midi_floats) - midi_floats[0]
        ptp = max(midi_floats) - min(midi_floats)
        if excursion >= 0.75:
            qt = max(2, min(8, int(round(excursion * 2))))
            if midi_floats[-1] <= midi_floats[0] + 0.4:
                tech = "bend_release"
                bend_dict = {"type": "bend_release", "points": [[0, 0], [30, qt], [60, 0]]}
            else:
                tech = "bend"
                bend_dict = {"type": "bend", "points": [[0, 0], [60, qt]]}
        elif len(midi_floats) >= 3 and ptp >= 0.28:
            tech = "vibrato"

        onset_hf = float(hf_ratio[f_start]) if f_start < hf_ratio.size else 0.5
        is_legato = False
        if detected_notes and onset_hf < 0.12 and abs(base_midi - detected_notes[-1]["midi"]) <= 4:
            is_legato = True
            if not tech:
                tech = "hammer_on" if base_midi >= detected_notes[-1]["midi"] else "pull_off"

        start_sec = round(s_samp / float(sample_rate), 4)
        dur_sec = round(max(0.06, (e_samp - s_samp) / float(sample_rate)), 4)
        detected_notes.append({
            "startSec": start_sec,
            "durSec": dur_sec,
            "midi": base_midi,
            "technique": tech,
            "bend": bend_dict,
            "vibrato": tech == "vibrato",
            "is_legato": is_legato,
        })

    if not detected_notes:
        raise SoloParseError("Não foi possível extrair alturas (pitch) claras do áudio.")

    tuning = list(DEFAULT_TUNING_MIDIS)
    fingered = optimize_fingering_viterbi(
        [{"midi": n["midi"], "is_legato": n["is_legato"]} for n in detected_notes],
        tuning=tuning,
    )

    sec_per_q = 60.0 / eff_bpm
    sec_per_bar = 4.0 * sec_per_q
    measures_dict = {}
    for idx, dn in enumerate(detected_notes):
        s_val, f_val = fingered[idx]
        bar_num = max(1, int(dn["startSec"] / sec_per_bar) + 1)
        dur_str, dotted, tup = _snap_quarter_beats_to_rhythm(dn["durSec"] / sec_per_q)
        note_obj = {
            "string": s_val, "fret": f_val, "midi": tuning[s_val - 1] + f_val,
            "technique": dn["technique"], "dead": False, "ghost": False, "tie": False,
            "hammerPull": dn["is_legato"], "slide": "", "harmonic": "", "tap": False,
            "vibrato": dn["vibrato"], "bend": dn["bend"],
        }
        measures_dict.setdefault(bar_num, []).append({
            "dur": dur_str, "dotted": dotted, "tuplet": tup, "isRest": False,
            "startSec": dn["startSec"], "durSec": dn["durSec"],
            "chord": "", "palmMute": False, "letRing": False, "vibrato": dn["vibrato"],
            "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": [note_obj],
        })

    measures_out = []
    for bnum in range(1, max(measures_dict.keys()) + 1):
        blist = measures_dict.get(bnum) or [{
            "dur": "1", "dotted": False, "tuplet": None, "isRest": True,
            "startSec": round((bnum - 1) * sec_per_bar, 4), "durSec": round(sec_per_bar, 4),
            "chord": "", "palmMute": False, "letRing": False, "vibrato": False,
            "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": [],
        }]
        measures_out.append({
            "number": bnum, "timeSignature": "4/4", "bpm": eff_bpm,
            "repeatStart": False, "repeatEnd": False, "repeatCount": 2,
            "beats": blist,
        })

    return {
        "title": title or "Solo Audio",
        "sourceFormat": "audio",
        "bpm": eff_bpm,
        "timeSignature": "4/4",
        "tuning": tuning,
        "keyHint": None,
        "chords": chords_out,
        "warnings": [],
        "measures": measures_out,
    }


def parse_audio_solo(raw_bytes=None, filepath=None, filename="Solo.wav", bpm_override=None, has_explicit_chords=False):
    pcm, sr = _decode_audio_to_pcm(raw_bytes=raw_bytes, filepath=filepath, sample_rate=22050)
    title = os.path.splitext(os.path.basename(filename or "Solo Audio"))[0] or "Solo Audio"
    return parse_audio_pcm_solo(
        pcm, sample_rate=sr, title=title, bpm_override=bpm_override, has_explicit_chords=has_explicit_chords
    )


# =============================================================================
# PARSER 7: ALPHATEX & JSON SCORE
# =============================================================================
def parse_alphatex(text, title="Solo AlphaTex", bpm_override=None):
    raw = str(text or "").strip()
    if not raw:
        raise SoloParseError("Conteúdo AlphaTex vazio.")

    header_part, _, body_part = raw.partition(".")
    if not body_part.strip():
        body_part = raw
        header_part = ""

    parsed_title = title
    bpm = int(bpm_override or 110)
    tuning = list(DEFAULT_TUNING_MIDIS)
    for ln in header_part.splitlines():
        ln = ln.strip()
        m_t = re.match(r'^\\title\s+"([^"]+)"', ln)
        if m_t:
            parsed_title = m_t.group(1)
        m_bpm = re.match(r"^\\tempo\s+(\d+)", ln)
        if m_bpm and not bpm_override:
            bpm = max(30, min(300, int(m_bpm.group(1))))
        m_tun = re.match(r"^\\tuning\s+(.+)$", ln)
        if m_tun:
            tuning = _normalize_tuning_midis(m_tun.group(1).split())

    cur_ts = "4/4"
    measures_out = []
    chords_out = []

    raw_bars = [b.strip() for b in body_part.split("|") if b.strip()]
    for m_idx, bar_str in enumerate(raw_bars, start=1):
        m_ts = re.search(r"\\ts\s+(\d+)\s+(\d+)", bar_str)
        if m_ts:
            cur_ts = f"{m_ts.group(1)}/{m_ts.group(2)}"
        rep_start = "\\ro" in bar_str
        rep_end = "\\rc" in bar_str
        cleaned = re.sub(r"\\(?:ts\s+\d+\s+\d+|ro|rc\s*\d*)", " ", bar_str).strip()

        # Tokenize beats: either (...) .dur{fx} or single.dur{fx} (preserving spaces inside {...})
        tokens = re.findall(r"(?:\([^)]+\)(?:\.\d+)?|[^\s{}]+)(?:\{[^}]*\})?", cleaned)
        beats_out = []
        cum_q = 0.0
        for tok in tokens:
            if not tok or tok.startswith("\\"):
                continue
            bfx = ""
            m_bfx = re.search(r"\{([^}]*)\}$", tok)
            if m_bfx:
                bfx = m_bfx.group(1)
                core = tok[: m_bfx.start()]
            else:
                core = tok

            # Chord inside beat fx: ch "Am7"
            ch_name = ""
            m_ch = re.search(r'ch\s+"([^"]+)"', bfx)
            if m_ch:
                ch_name = m_ch.group(1).strip()
                chords_out.append({
                    "bar": m_idx, "beatStart": round(1.0 + cum_q, 3),
                    "startSec": None, "endSec": None, "symbol": ch_name,
                })

            dotted = bool(re.search(r"\bd\b", bfx))
            m_tu = re.search(r"\btu\s+(\d+)", bfx)
            tuplet = int(m_tu.group(1)) if m_tu and int(m_tu.group(1)) in TUPLET_RATIOS else None
            beat_vib = bool(re.search(r"\b(?:v|vw)\b", bfx))
            beat_lr = bool(re.search(r"\blr\b", bfx))

            # Split duration suffix
            dur_str = "8"
            m_dur = re.search(r"\.(\d+)$", core)
            if m_dur and m_dur.group(1) in ("1", "2", "4", "8", "16", "32"):
                dur_str = m_dur.group(1)
                core = core[: m_dur.start()]

            if core.startswith("r"):
                beats_out.append({
                    "dur": dur_str, "dotted": dotted, "tuplet": tuplet, "isRest": True,
                    "startSec": None, "durSec": None, "chord": ch_name,
                    "palmMute": False, "letRing": beat_lr, "vibrato": beat_vib,
                    "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": [],
                })
                cum_q += float(_beat_duration_fraction(dur_str, dotted, tuplet)) * 4.0
                continue

            if core.startswith("(") and core.endswith(")"):
                # Split note items inside parentheses preserving {...}
                inner = core[1:-1].strip()
                note_tokens = re.findall(r"[^\s{}]+(?:\{[^}]*\})?", inner)
            else:
                note_tokens = [core]

            notes_out = []
            beat_pm = False
            for nt in note_tokens:
                nfx = ""
                m_nfx = re.search(r"\{([^}]*)\}$", nt)
                if m_nfx:
                    nfx = m_nfx.group(1)
                    ncore = nt[: m_nfx.start()]
                else:
                    ncore = nt
                parts = ncore.split(".")
                if len(parts) < 2:
                    continue
                f_raw, s_raw = parts[0], parts[1]
                if not s_raw.isdigit():
                    continue
                s_num = max(1, min(6, int(s_raw)))
                is_dead = (f_raw.lower() == "x")
                is_tie = (f_raw == "-")
                fret = max(0, min(24, int(f_raw))) if f_raw.isdigit() else 0

                is_ghost = bool(re.search(r"\bg\b", nfx))
                is_hp = bool(re.search(r"\bh\b", nfx))
                is_tap = bool(re.search(r"\bt\b", nfx))
                is_vib = beat_vib or bool(re.search(r"\bv\b", nfx))
                if re.search(r"\bpm\b", nfx):
                    beat_pm = True
                harm = "natural" if re.search(r"\bnh\b", nfx) else ("pinch" if re.search(r"\bph\b", nfx) else "")
                slide = "legato" if re.search(r"\b(?:sl|ss)\b", nfx) else ""
                bend_dict = {"type": "bend", "points": [[0, 0], [60, 4]]} if re.search(r"\bb\b", nfx) else None

                tech = ""
                if is_dead:
                    tech = "dead_note"
                elif bend_dict:
                    tech = "bend"
                elif is_tap:
                    tech = "tapping"
                elif harm:
                    tech = f"harmonic_{harm}"
                elif is_hp:
                    tech = "hammer_on"
                elif slide:
                    tech = "slide"
                elif is_vib:
                    tech = "vibrato"
                elif beat_pm:
                    tech = "palm_mute"

                notes_out.append({
                    "string": s_num, "fret": fret, "midi": tuning[s_num - 1] + fret,
                    "technique": tech, "dead": is_dead, "ghost": is_ghost, "tie": is_tie,
                    "hammerPull": is_hp, "slide": slide, "harmonic": harm,
                    "tap": is_tap, "vibrato": is_vib, "bend": bend_dict,
                })

            beats_out.append({
                "dur": dur_str, "dotted": dotted, "tuplet": tuplet, "isRest": len(notes_out) == 0,
                "startSec": None, "durSec": None, "chord": ch_name,
                "palmMute": beat_pm, "letRing": beat_lr, "vibrato": beat_vib,
                "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": notes_out,
            })
            cum_q += float(_beat_duration_fraction(dur_str, dotted, tuplet)) * 4.0

        if beats_out:
            measures_out.append({
                "number": m_idx, "timeSignature": cur_ts, "bpm": bpm,
                "repeatStart": rep_start, "repeatEnd": rep_end, "repeatCount": 2,
                "beats": beats_out,
            })

    if not measures_out or not any(not b["isRest"] for m in measures_out for b in m["beats"]):
        raise SoloParseError("Nenhuma nota encontrada no conteúdo AlphaTex.")

    _populate_beat_timings(measures_out, default_bpm=bpm)
    return {
        "title": parsed_title,
        "sourceFormat": "alphatex",
        "bpm": bpm,
        "timeSignature": measures_out[0]["timeSignature"],
        "tuning": tuning,
        "keyHint": None,
        "chords": chords_out,
        "warnings": [],
        "measures": measures_out,
    }


def parse_json_score(data_or_text, title="Solo JSON", bpm_override=None):
    if isinstance(data_or_text, str):
        try:
            data = json.loads(data_or_text)
        except Exception as exc:
            raise SoloParseError(f"JSON inválido: {exc}")
    else:
        data = data_or_text

    if isinstance(data, list):
        data = {"title": title, "bpm": bpm_override or 110, "beats": data}
    if not isinstance(data, dict):
        raise SoloParseError("Estrutura JSON de solo inválida.")

    parsed_title = str(data.get("title") or title or "Solo JSON").strip()
    bpm = max(30, min(300, int(round(float(bpm_override or data.get("bpm") or 110)))))
    tuning = _normalize_tuning_midis(data.get("tuning"))
    chords_out = list(data.get("chords") or [])

    # Case A: Re-imported analyzed SoloScore with events[]
    if isinstance(data.get("events"), list) and data["events"]:
        measures_dict = {}
        for ev in data["events"]:
            m_num = max(1, int(ev.get("measure") or 1))
            is_rest = bool(ev.get("isRest", False))
            s_num = max(1, min(6, int(ev.get("string") or 1)))
            fret = max(0, min(24, int(ev.get("fret") or 0)))
            midi = int(ev.get("midi") or (tuning[s_num - 1] + fret))
            tech = str(ev.get("technique") or "")
            note_obj = {
                "string": s_num, "fret": fret, "midi": midi, "technique": tech,
                "dead": tech == "dead_note", "ghost": tech == "ghost_note",
                "tie": False, "hammerPull": tech in ("hammer_on", "pull_off"),
                "slide": "legato" if "slide" in tech else "",
                "harmonic": "natural" if "harmonic" in tech else "",
                "tap": tech == "tapping", "vibrato": tech == "vibrato",
                "bend": {"type": "bend", "points": [[0, 0], [60, 4]]} if "bend" in tech else None,
            }
            measures_dict.setdefault(m_num, []).append({
                "dur": str(ev.get("dur") or "8"),
                "dotted": bool(ev.get("dotted", False)),
                "tuplet": ev.get("tuplet"),
                "isRest": is_rest,
                "startSec": ev.get("startSec"),
                "durSec": ev.get("durSec"),
                "chord": (ev.get("activeChord") or {}).get("symbol", ""),
                "palmMute": tech == "palm_mute", "letRing": False,
                "vibrato": tech == "vibrato", "tremoloPicking": "",
                "pickStroke": "", "whammyBar": None,
                "notes": [] if is_rest else [note_obj],
            })
        measures_out = [
            {
                "number": m_num, "timeSignature": str(data.get("timeSignature") or "4/4"),
                "bpm": bpm, "repeatStart": False, "repeatEnd": False, "repeatCount": 2,
                "beats": measures_dict[m_num],
            }
            for m_num in sorted(measures_dict.keys())
        ]
        _populate_beat_timings(measures_out, default_bpm=bpm)
        return {
            "title": parsed_title, "sourceFormat": "json", "bpm": bpm,
            "timeSignature": measures_out[0]["timeSignature"], "tuning": tuning,
            "keyHint": data.get("keyHint"), "chords": chords_out, "warnings": [], "measures": measures_out,
        }

    # Case B: pdf_tab_converter score JSON with measures[]
    if isinstance(data.get("measures"), list) and data["measures"]:
        measures_out = []
        for idx, rm in enumerate(data["measures"], start=1):
            ts_str = str(rm.get("timeSignature") or data.get("timeSignature") or "4/4")
            beats_out = []
            cum_q = 0.0
            for rb in (rm.get("beats") or []):
                dur_str = str(rb.get("duration") or rb.get("dur") or "8").replace(".", "")
                if dur_str not in ("1", "2", "4", "8", "16", "32"):
                    dur_str = "8"
                dotted = bool(rb.get("dotted", False))
                tuplet = rb.get("tuplet")
                ch_sym = str(rb.get("chord") or "").strip()
                if ch_sym:
                    chords_out.append({
                        "bar": idx, "beatStart": round(1.0 + cum_q, 3),
                        "startSec": None, "endSec": None, "symbol": ch_sym,
                    })
                notes_out = []
                for rn in (rb.get("notes") or []):
                    s_num = max(1, min(6, int(rn.get("string") or rn.get("s") or 1)))
                    fret = max(0, min(24, int(rn.get("fret") if "fret" in rn else rn.get("f", 0))))
                    tech = str(rn.get("technique") or rb.get("tech") or "")
                    if not tech:
                        if rn.get("bend"):
                            tech = str(rn["bend"].get("type") or "bend")
                        elif rn.get("tap"):
                            tech = "tapping"
                        elif rn.get("harmonic"):
                            tech = f"harmonic_{rn['harmonic']}"
                        elif rn.get("hammerPull"):
                            tech = "hammer_on"
                        elif rn.get("slide"):
                            tech = "slide"
                        elif rn.get("vibrato") or rb.get("vibrato"):
                            tech = "vibrato"
                        elif rb.get("palmMute"):
                            tech = "palm_mute"
                    notes_out.append({
                        "string": s_num, "fret": fret, "midi": int(rn.get("midi") or (tuning[s_num - 1] + fret)),
                        "technique": tech, "dead": bool(rn.get("dead", False)),
                        "ghost": bool(rn.get("ghost", False)), "tie": bool(rn.get("tie", False)),
                        "hammerPull": bool(rn.get("hammerPull", False)), "slide": str(rn.get("slide") or ""),
                        "harmonic": str(rn.get("harmonic") or ""), "tap": bool(rn.get("tap", False)),
                        "vibrato": bool(rn.get("vibrato", False)), "bend": rn.get("bend"),
                    })
                is_rest = bool(rb.get("rest", rb.get("isRest", False))) or len(notes_out) == 0
                beats_out.append({
                    "dur": dur_str, "dotted": dotted, "tuplet": tuplet, "isRest": is_rest,
                    "startSec": rb.get("startSec"), "durSec": rb.get("durSec"), "chord": ch_sym,
                    "palmMute": bool(rb.get("palmMute", False)), "letRing": bool(rb.get("letRing", False)),
                    "vibrato": bool(rb.get("vibrato", False)), "tremoloPicking": str(rb.get("tremoloPicking") or ""),
                    "pickStroke": str(rb.get("pickStroke") or ""), "whammyBar": rb.get("whammyBar"),
                    "notes": [] if is_rest else notes_out,
                })
                cum_q += float(_beat_duration_fraction(dur_str, dotted, tuplet)) * 4.0
            measures_out.append({
                "number": idx, "timeSignature": ts_str, "bpm": bpm,
                "repeatStart": bool(rm.get("repeatStart", False)),
                "repeatEnd": bool(rm.get("repeatEnd", False)),
                "repeatCount": int(rm.get("repeatCount") or 2),
                "beats": beats_out,
            })
        _populate_beat_timings(measures_out, default_bpm=bpm)
        return {
            "title": parsed_title, "sourceFormat": "json", "bpm": bpm,
            "timeSignature": measures_out[0]["timeSignature"], "tuning": tuning,
            "keyHint": data.get("keyHint"), "chords": chords_out, "warnings": [], "measures": measures_out,
        }

    # Case C: Flat StudyBeat[] or ExportGp5Beat[]
    raw_beats = data.get("beats") or []
    if not raw_beats:
        raise SoloParseError("JSON não possui measures[], events[] nem beats[].")

    ts_str = str(data.get("timeSignature") or "4/4")
    num, den = _parse_ts(ts_str)
    expected_frac = Fraction(num, den)
    measures_out = []
    cur_beats = []
    cur_frac = Fraction(0, 1)
    m_num = 1

    for rb in raw_beats:
        dur_raw = str(rb.get("dur") or rb.get("duration") or "8")
        dotted = bool(rb.get("dotted", False)) or dur_raw.endswith(".")
        dur_str = dur_raw.replace(".", "")
        if dur_str not in ("1", "2", "4", "8", "16", "32"):
            dur_str = "8"
        tuplet = rb.get("tuplet")
        ch_sym = str(rb.get("chord") or "").strip()
        tech = str(rb.get("technique") or rb.get("tech") or "").strip()

        notes_out = []
        if isinstance(rb.get("notes"), list) and rb["notes"]:
            for rn in rb["notes"]:
                s_num = max(1, min(6, int(rn.get("s") or rn.get("string") or 1)))
                fret = max(0, min(24, int(rn.get("f") if "f" in rn else rn.get("fret", 0))))
                notes_out.append({
                    "string": s_num, "fret": fret, "midi": tuning[s_num - 1] + fret,
                    "technique": str(rn.get("technique") or tech),
                    "dead": False, "ghost": False, "tie": False,
                    "hammerPull": tech in ("hammer_on", "pull_off", "hammer", "pull"),
                    "slide": "legato" if "slide" in tech else "",
                    "harmonic": "natural" if "harmonic" in tech else "",
                    "tap": "tap" in tech, "vibrato": "vibrato" in tech,
                    "bend": {"type": "bend", "points": [[0, 0], [60, 4]]} if "bend" in tech else None,
                })
        elif "string" in rb or "s" in rb:
            s_num = max(1, min(6, int(rb.get("string") or rb.get("s") or 1)))
            fret = max(0, min(24, int(rb.get("fret") if "fret" in rb else rb.get("f", 0))))
            notes_out.append({
                "string": s_num, "fret": fret, "midi": tuning[s_num - 1] + fret,
                "technique": tech, "dead": False, "ghost": False, "tie": False,
                "hammerPull": tech in ("hammer_on", "pull_off", "hammer", "pull"),
                "slide": "legato" if "slide" in tech else "",
                "harmonic": "natural" if "harmonic" in tech else "",
                "tap": "tap" in tech, "vibrato": "vibrato" in tech,
                "bend": {"type": "bend", "points": [[0, 0], [60, 4]]} if "bend" in tech else None,
            })

        bf = _beat_duration_fraction(dur_str, dotted, tuplet)
        if cur_beats and cur_frac + bf > expected_frac + Fraction(1, 64):
            measures_out.append({
                "number": m_num, "timeSignature": ts_str, "bpm": bpm,
                "repeatStart": False, "repeatEnd": False, "repeatCount": 2,
                "beats": cur_beats,
            })
            m_num += 1
            cur_beats = []
            cur_frac = Fraction(0, 1)

        if ch_sym:
            chords_out.append({
                "bar": m_num, "beatStart": round(1.0 + float(cur_frac) * 4.0, 3),
                "startSec": None, "endSec": None, "symbol": ch_sym,
            })

        cur_beats.append({
            "dur": dur_str, "dotted": dotted, "tuplet": tuplet, "isRest": len(notes_out) == 0,
            "startSec": None, "durSec": None, "chord": ch_sym,
            "palmMute": "palm" in tech, "letRing": "ring" in tech, "vibrato": "vibrato" in tech,
            "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": notes_out,
        })
        cur_frac += bf

    if cur_beats:
        measures_out.append({
            "number": m_num, "timeSignature": ts_str, "bpm": bpm,
            "repeatStart": False, "repeatEnd": False, "repeatCount": 2,
            "beats": cur_beats,
        })

    if not any(not b["isRest"] for m in measures_out for b in m["beats"]):
        raise SoloParseError("Nenhuma nota válida encontrada no JSON enviado.")

    _populate_beat_timings(measures_out, default_bpm=bpm)
    return {
        "title": parsed_title, "sourceFormat": "json", "bpm": bpm,
        "timeSignature": ts_str, "tuning": tuning,
        "keyHint": data.get("keyHint"), "chords": chords_out, "warnings": [], "measures": measures_out,
    }


# =============================================================================
# UNIFIED DISPATCHER
# =============================================================================
def parse_solo(
    format_hint="auto",
    content_text=None,
    file_base64=None,
    raw_bytes=None,
    filename=None,
    title=None,
    bpm_override=None,
    has_explicit_chords=False,
    track_index=None,
):
    if raw_bytes is None and file_base64:
        b64_payload = str(file_base64).split(",")[-1].strip()
        try:
            raw_bytes = base64.b64decode(b64_payload)
        except Exception as exc:
            raise SoloParseError(f"Base64 inválido: {exc}")

    fmt = detect_solo_format(
        content_text=content_text,
        raw_bytes=raw_bytes,
        filename=filename,
        format_hint=format_hint,
    )
    eff_title = (title or (os.path.splitext(os.path.basename(filename))[0] if filename else None) or "Solo Analisado").strip()

    if fmt == "gp5":
        if not raw_bytes:
            raise SoloParseError("Conteúdo binário ausente para arquivo Guitar Pro (.gp3/.gp4/.gp5).")
        return parse_guitarpro(raw_bytes, filename=filename or "solo.gp5", bpm_override=bpm_override, track_index=track_index)
    if fmt == "gp":
        if not raw_bytes:
            raise SoloParseError("Conteúdo binário ausente para arquivo .gp.")
        return parse_gp7_zip(raw_bytes, filename=filename or "solo.gp", bpm_override=bpm_override, track_index=track_index)
    if fmt == "gpx":
        if not raw_bytes:
            raise SoloParseError("Conteúdo binário ausente para arquivo .gpx.")
        return parse_gpx_container(raw_bytes, filename=filename or "solo.gpx", bpm_override=bpm_override, track_index=track_index)
    if fmt == "musicxml":
        return parse_musicxml(content_text=content_text, raw_bytes=raw_bytes, filename=filename or "solo.musicxml", bpm_override=bpm_override)
    if fmt == "midi":
        if not raw_bytes:
            raise SoloParseError("Conteúdo binário ausente para arquivo MIDI.")
        return parse_midi(raw_bytes, filename=filename or "solo.mid", bpm_override=bpm_override)
    if fmt == "audio":
        return parse_audio_solo(raw_bytes=raw_bytes, filename=filename or "solo.wav", bpm_override=bpm_override, has_explicit_chords=has_explicit_chords)
    if fmt == "alphatex":
        txt = content_text or (raw_bytes.decode("utf-8", errors="replace") if raw_bytes else "")
        return parse_alphatex(txt, title=eff_title, bpm_override=bpm_override)
    if fmt == "json":
        txt = content_text or (raw_bytes.decode("utf-8", errors="replace") if raw_bytes else "")
        return parse_json_score(txt, title=eff_title, bpm_override=bpm_override)

    # Default: ascii_tab
    txt = content_text or (raw_bytes.decode("utf-8", errors="replace") if raw_bytes else "")
    return parse_ascii_tab(txt, title=eff_title, bpm_override=bpm_override)
