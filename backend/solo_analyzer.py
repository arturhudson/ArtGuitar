r"""
ArtGuitar — Solo Deconstructor Harmonic & Idiomatic Analyzer
Produces the full PROJECT.md § Interface Contracts #1 payload covering 100% of
parsed notes: enharmonic note spelling, chord progression sync, degree/interval
over chord & key, 10-class harmonic function classification with Portuguese
rationales, phrase segmentation, DNA/scale/arpeggio inference, 12-key
transposition, variations, and built-in demo solos.
"""
import copy
import math
import re
from fractions import Fraction

from .solo_parsers import (
    DEFAULT_TUNING_MIDIS,
    _beat_duration_fraction,
    _normalize_tuning_midis,
    _parse_ts,
    optimize_fingering_viterbi,
    parse_json_score,
)

# =============================================================================
# THEORY TABLES ALIGNED WITH frontend/src/theory/notes.ts, scales.ts, voicings.ts
# =============================================================================
LETTERS = ["C", "D", "E", "F", "G", "A", "B"]
LETTER_PC = [0, 2, 4, 5, 7, 9, 11]
SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]

MAJOR_ROOTS = [
    {"pc": 0, "name": "C", "letter": 0, "acc": 0, "preferFlats": False},
    {"pc": 1, "name": "Db", "letter": 1, "acc": -1, "preferFlats": True},
    {"pc": 2, "name": "D", "letter": 1, "acc": 0, "preferFlats": False},
    {"pc": 3, "name": "Eb", "letter": 2, "acc": -1, "preferFlats": True},
    {"pc": 4, "name": "E", "letter": 2, "acc": 0, "preferFlats": False},
    {"pc": 5, "name": "F", "letter": 3, "acc": 0, "preferFlats": True},
    {"pc": 6, "name": "F#", "letter": 3, "acc": 1, "preferFlats": False},
    {"pc": 7, "name": "G", "letter": 4, "acc": 0, "preferFlats": False},
    {"pc": 8, "name": "Ab", "letter": 5, "acc": -1, "preferFlats": True},
    {"pc": 9, "name": "A", "letter": 5, "acc": 0, "preferFlats": False},
    {"pc": 10, "name": "Bb", "letter": 6, "acc": -1, "preferFlats": True},
    {"pc": 11, "name": "B", "letter": 6, "acc": 0, "preferFlats": False},
]

MINOR_ROOTS = [
    {"pc": 0, "name": "C", "letter": 0, "acc": 0, "preferFlats": True},
    {"pc": 1, "name": "C#", "letter": 0, "acc": 1, "preferFlats": False},
    {"pc": 2, "name": "D", "letter": 1, "acc": 0, "preferFlats": True},
    {"pc": 3, "name": "Eb", "letter": 2, "acc": -1, "preferFlats": True},
    {"pc": 4, "name": "E", "letter": 2, "acc": 0, "preferFlats": False},
    {"pc": 5, "name": "F", "letter": 3, "acc": 0, "preferFlats": True},
    {"pc": 6, "name": "F#", "letter": 3, "acc": 1, "preferFlats": False},
    {"pc": 7, "name": "G", "letter": 4, "acc": 0, "preferFlats": True},
    {"pc": 8, "name": "G#", "letter": 4, "acc": 1, "preferFlats": False},
    {"pc": 9, "name": "A", "letter": 5, "acc": 0, "preferFlats": False},
    {"pc": 10, "name": "Bb", "letter": 6, "acc": -1, "preferFlats": True},
    {"pc": 11, "name": "B", "letter": 6, "acc": 0, "preferFlats": False},
]

NOTE_PC_MAP = {
    "C": 0, "B#": 0, "C#": 1, "DB": 1, "D": 2, "D#": 3, "EB": 3,
    "E": 4, "FB": 4, "F": 5, "E#": 5, "F#": 6, "GB": 6, "G": 7,
    "G#": 8, "AB": 8, "A": 9, "A#": 10, "BB": 10, "B": 11, "CB": 11,
}

DEG_BASE = {1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 8: 0, 9: 2, 10: 4, 11: 5, 12: 7, 13: 9}

# Canonical scale definitions matching frontend/src/theory/scales.ts
SCALES_CATALOG = {
    "major":           {"name": "Escala Maior (Jônio)",         "formula": "1 2 3 4 5 6 7",         "isMinor": False},
    "dorian":          {"name": "Modo Dórico",                  "formula": "1 2 b3 4 5 6 b7",       "isMinor": True},
    "phrygian":        {"name": "Modo Frígio",                  "formula": "1 b2 b3 4 5 b6 b7",     "isMinor": True},
    "lydian":          {"name": "Modo Lídio",                   "formula": "1 2 3 #4 5 6 7",        "isMinor": False},
    "mixolydian":      {"name": "Modo Mixolídio",               "formula": "1 2 3 4 5 6 b7",        "isMinor": False},
    "minor":           {"name": "Menor Natural (Eólio)",        "formula": "1 2 b3 4 5 b6 b7",      "isMinor": True},
    "locrian":         {"name": "Modo Lócrio",                  "formula": "1 b2 b3 4 b5 b6 b7",    "isMinor": True},
    "penta_minor":     {"name": "Pentatônica Menor",            "formula": "1 b3 4 5 b7",           "isMinor": True},
    "penta_major":     {"name": "Pentatônica Maior",            "formula": "1 2 3 5 6",             "isMinor": False},
    "blues_minor":     {"name": "Escala Blues Menor",           "formula": "1 b3 4 b5 5 b7",        "isMinor": True},
    "blues_major":     {"name": "Escala Blues Maior",           "formula": "1 2 b3 3 5 6",          "isMinor": False},
    "pent_dom":        {"name": "Pentatônica Dominante",        "formula": "1 2 3 5 b7",            "isMinor": False},
    "pent_minor6":     {"name": "Pentatônica Menor 6",          "formula": "1 b3 4 5 6",            "isMinor": True},
    "pent_lydian":     {"name": "Pentatônica Lídia",            "formula": "1 3 #4 5 7",            "isMinor": False},
    "blues_composite": {"name": "Blues Híbrida Composta",       "formula": "1 2 b3 3 4 b5 5 6 b7",  "isMinor": False},
    "harmonic_min":    {"name": "Menor Harmônica",              "formula": "1 2 b3 4 5 b6 7",       "isMinor": True},
    "locrian_6":       {"name": "Lócrio 6 Natural",             "formula": "1 b2 b3 4 b5 6 b7",     "isMinor": True},
    "ionian_aug":      {"name": "Jônio #5",                     "formula": "1 2 3 4 #5 6 7",        "isMinor": False},
    "dorian_sharp4":   {"name": "Dórico #4",                    "formula": "1 2 b3 #4 5 6 b7",      "isMinor": True},
    "phrygian_dom":    {"name": "Frígio Dominante",             "formula": "1 b2 3 4 5 b6 b7",      "isMinor": False},
    "lydian_sharp2":   {"name": "Lídio #2",                     "formula": "1 #2 3 #4 5 6 7",       "isMinor": False},
    "ultralocrian":    {"name": "Ultralócrio",                  "formula": "1 b2 b3 b4 b5 b6 bb7",  "isMinor": True},
    "melodic_min":     {"name": "Menor Melódica",               "formula": "1 2 b3 4 5 6 7",        "isMinor": True},
    "dorian_b2":       {"name": "Dórico b2",                    "formula": "1 b2 b3 4 5 6 b7",      "isMinor": True},
    "lydian_aug":      {"name": "Lídio Aumentado",              "formula": "1 2 3 #4 #5 6 7",       "isMinor": False},
    "lydian_dom":      {"name": "Lídio Dominante",              "formula": "1 2 3 #4 5 6 b7",       "isMinor": False},
    "mixolydian_b6":   {"name": "Mixolídio b6",                 "formula": "1 2 3 4 5 b6 b7",       "isMinor": False},
    "locrian_nat2":    {"name": "Lócrio #2",                    "formula": "1 2 b3 4 b5 b6 b7",     "isMinor": True},
    "altered":         {"name": "Escala Alterada (7alt)",       "formula": "1 b2 #2 3 #4 b6 b7",    "isMinor": False},
    "bebop_dom":       {"name": "Bebop Dominante",              "formula": "1 2 3 4 5 6 b7 7",      "isMinor": False},
    "bebop_maj":       {"name": "Bebop Maior (Barry Harris)",   "formula": "1 2 3 4 5 #5 6 7",      "isMinor": False},
    "bebop_dorian":    {"name": "Bebop Dórica",                 "formula": "1 2 b3 3 4 5 6 b7",     "isMinor": True},
    "dim_hw":          {"name": "Diminuta Semitom-Tom",         "formula": "1 b2 #2 3 #4 5 6 b7",   "isMinor": False},
    "dim_wh":          {"name": "Diminuta Tom-Semitom",         "formula": "1 2 b3 4 b5 b6 6 7",    "isMinor": True},
    "whole_tone":      {"name": "Tons Inteiros",                "formula": "1 2 3 #4 #5 b7",        "isMinor": False},
    "augmented":       {"name": "Aumentada Simétrica",          "formula": "1 #2 3 5 #5 7",         "isMinor": False},
    "harm_major":      {"name": "Maior Harmônica",              "formula": "1 2 3 4 5 b6 7",        "isMinor": False},
    "double_harmonic": {"name": "Dupla Harmônica Maior",        "formula": "1 b2 3 4 5 b6 7",       "isMinor": False},
    "hungarian_min":   {"name": "Menor Húngara",                "formula": "1 2 b3 #4 5 b6 7",      "isMinor": True},
    "jp_hirajoshi":    {"name": "Hirajoshi",                    "formula": "1 2 b3 5 b6",           "isMinor": True},
    "jp_in_sen":       {"name": "In Sen",                       "formula": "1 b2 4 5 b7",           "isMinor": True},
}

SCALE_ID_ALIASES = {
    "pentatonic_minor": "penta_minor",
    "pentatonic_major": "penta_major",
    "harmonic_minor": "harmonic_min",
    "melodic_minor": "melodic_min",
    "phrygian_dominant": "phrygian_dom",
    "lydian_dominant": "lydian_dom",
    "aeolian": "minor",
    "ionian": "major",
}

ROMAN_BASE = {
    0: "I", 1: "bII", 2: "II", 3: "bIII", 4: "III", 5: "IV",
    6: "#IV", 7: "V", 8: "bVI", 9: "VI", 10: "bVII", 11: "VII",
}

CHORD_SPECS = {
    "Maj":     {"intervals": (0, 4, 7),         "3rd": 4,    "5th": 7,    "7th": None, "isMinor": False, "suffix": ""},
    "m":       {"intervals": (0, 3, 7),         "3rd": 3,    "5th": 7,    "7th": None, "isMinor": True,  "suffix": "m"},
    "dim":     {"intervals": (0, 3, 6),         "3rd": 3,    "5th": 6,    "7th": None, "isMinor": True,  "suffix": "°"},
    "aug":     {"intervals": (0, 4, 8),         "3rd": 4,    "5th": 8,    "7th": None, "isMinor": False, "suffix": "+"},
    "5":       {"intervals": (0, 7),            "3rd": None, "5th": 7,    "7th": None, "isMinor": False, "suffix": "5"},
    "sus2":    {"intervals": (0, 2, 7),         "3rd": None, "5th": 7,    "7th": None, "isMinor": False, "suffix": "sus2"},
    "sus4":    {"intervals": (0, 5, 7),         "3rd": None, "5th": 7,    "7th": None, "isMinor": False, "suffix": "sus4"},
    "Maj7":    {"intervals": (0, 4, 7, 11),     "3rd": 4,    "5th": 7,    "7th": 11,   "isMinor": False, "suffix": "maj7"},
    "m7":      {"intervals": (0, 3, 7, 10),     "3rd": 3,    "5th": 7,    "7th": 10,   "isMinor": True,  "suffix": "m7"},
    "7":       {"intervals": (0, 4, 7, 10),     "3rd": 4,    "5th": 7,    "7th": 10,   "isMinor": False, "suffix": "7"},
    "m7b5":    {"intervals": (0, 3, 6, 10),     "3rd": 3,    "5th": 6,    "7th": 10,   "isMinor": True,  "suffix": "m7b5"},
    "dim7":    {"intervals": (0, 3, 6, 9),      "3rd": 3,    "5th": 6,    "7th": 9,    "isMinor": True,  "suffix": "dim7"},
    "mMaj7":   {"intervals": (0, 3, 7, 11),     "3rd": 3,    "5th": 7,    "7th": 11,   "isMinor": True,  "suffix": "m(maj7)"},
    "Maj7#5":  {"intervals": (0, 4, 8, 11),     "3rd": 4,    "5th": 8,    "7th": 11,   "isMinor": False, "suffix": "maj7#5"},
    "6":       {"intervals": (0, 4, 7, 9),      "3rd": 4,    "5th": 7,    "7th": 9,    "isMinor": False, "suffix": "6"},
    "m6":      {"intervals": (0, 3, 7, 9),      "3rd": 3,    "5th": 7,    "7th": 9,    "isMinor": True,  "suffix": "m6"},
    "add9":    {"intervals": (0, 2, 4, 7),      "3rd": 4,    "5th": 7,    "7th": None, "isMinor": False, "suffix": "add9"},
    "Maj9":    {"intervals": (0, 2, 4, 7, 11),  "3rd": 4,    "5th": 7,    "7th": 11,   "isMinor": False, "suffix": "maj9"},
    "m9":      {"intervals": (0, 2, 3, 7, 10),  "3rd": 3,    "5th": 7,    "7th": 10,   "isMinor": True,  "suffix": "m9"},
    "9":       {"intervals": (0, 2, 4, 7, 10),  "3rd": 4,    "5th": 7,    "7th": 10,   "isMinor": False, "suffix": "9"},
    "7b9":     {"intervals": (0, 1, 4, 7, 10),  "3rd": 4,    "5th": 7,    "7th": 10,   "isMinor": False, "suffix": "7b9"},
    "7#9":     {"intervals": (0, 3, 4, 7, 10),  "3rd": 4,    "5th": 7,    "7th": 10,   "isMinor": False, "suffix": "7#9"},
    "7#11":    {"intervals": (0, 4, 6, 7, 10),  "3rd": 4,    "5th": 7,    "7th": 10,   "isMinor": False, "suffix": "7#11"},
    "7b13":    {"intervals": (0, 4, 7, 8, 10),  "3rd": 4,    "5th": 7,    "7th": 10,   "isMinor": False, "suffix": "7b13"},
    "7alt":    {"intervals": (0, 1, 4, 8, 10),  "3rd": 4,    "5th": 8,    "7th": 10,   "isMinor": False, "suffix": "7alt"},
    "7sus4":   {"intervals": (0, 5, 7, 10),     "3rd": None, "5th": 7,    "7th": 10,   "isMinor": False, "suffix": "7sus4"},
    "13":      {"intervals": (0, 4, 7, 9, 10),  "3rd": 4,    "5th": 7,    "7th": 10,   "isMinor": False, "suffix": "13"},
    "Maj7#11": {"intervals": (0, 4, 6, 7, 11),  "3rd": 4,    "5th": 7,    "7th": 11,   "isMinor": False, "suffix": "maj7#11"},
}


def resolve_scale_id(scale_id):
    s = str(scale_id or "major").strip().lower()
    s = SCALE_ID_ALIASES.get(s, s)
    return s if s in SCALES_CATALOG else "major"


def _parse_formula_degrees(formula):
    acc_map = {"bb": -2, "b": -1, "#": 1, "##": 2}
    degs = []
    seen = set()
    for tok in formula.strip().split():
        m = re.match(r"^(bb|b|##|#)?(\d+)$", tok)
        if not m:
            continue
        acc = acc_map.get(m.group(1), 0)
        raw_num = int(m.group(2))
        base = DEG_BASE.get(raw_num)
        if base is None:
            continue
        semi = (base + acc) % 12
        if semi in seen:
            continue
        seen.add(semi)
        degs.append({"semi": semi, "label": tok, "degreeNum": ((raw_num - 1) % 7) + 1})
    return degs


SCALE_DEGREES_CACHE = {
    sid: _parse_formula_degrees(meta["formula"])
    for sid, meta in SCALES_CATALOG.items()
}


def _get_root_spec(pc, is_minor=False):
    idx = int(pc) % 12
    return MINOR_ROOTS[idx] if is_minor else MAJOR_ROOTS[idx]


def _spell_degree(root_spec, semi, degree_num):
    letter_idx = (root_spec["letter"] + degree_num - 1) % 7
    target_pc = (root_spec["pc"] + semi) % 12
    diff = ((target_pc - LETTER_PC[letter_idx]) % 12 + 12) % 12
    if diff > 6:
        diff -= 12
    if abs(diff) > 2:
        return FLAT_NAMES[target_pc] if root_spec["preferFlats"] else SHARP_NAMES[target_pc]
    acc_str = "#" * diff if diff > 0 else ("b" * (-diff) if diff < 0 else "")
    return LETTERS[letter_idx] + acc_str


def _spell_scale_map(root_pc, scale_id):
    sid = resolve_scale_id(scale_id)
    meta = SCALES_CATALOG[sid]
    rspec = _get_root_spec(root_pc, meta["isMinor"])
    by_pc = {}
    for d in SCALE_DEGREES_CACHE[sid]:
        pc = (rspec["pc"] + d["semi"]) % 12
        by_pc[pc] = {"name": _spell_degree(rspec, d["semi"], d["degreeNum"]), "label": d["label"], "semi": d["semi"]}
    return rspec, by_pc


def _spell_chord_root(root_pc, quality, raw_symbol=None):
    if raw_symbol:
        m = re.match(r"^\s*([A-G](?:#|b)?)", raw_symbol)
        if m:
            nm = m.group(1)
            letter = LETTERS.index(nm[0])
            acc = 1 if "#" in nm else (-1 if "b" in nm else 0)
            return {
                "pc": int(root_pc) % 12,
                "name": nm,
                "letter": letter,
                "acc": acc,
                "preferFlats": "b" in nm or (nm == "F"),
            }
    spec = CHORD_SPECS.get(quality, CHORD_SPECS["Maj"])
    return _get_root_spec(root_pc, spec["isMinor"])


def parse_chord_symbol(symbol):
    s = str(symbol or "").strip()
    m = re.match(r"^([A-G])([#b]?)(.*?)(?:/([A-G][#b]?))?$", s)
    if not m:
        return {
            "symbol": s or "C",
            "rootPc": 0,
            "quality": "Maj",
            "chordPcs": [0, 4, 7],
            "guideTonePcs": [4],
        }
    root_str = m.group(1) + m.group(2)
    root_pc = NOTE_PC_MAP.get(root_str.upper(), 0)
    rest = (m.group(3) or "").strip()
    rl = rest.lower().replace("(", "").replace(")", "")

    if rl in ("", "maj", "ma"):
        qual = "Maj"
    elif rl in ("m", "min", "-"):
        qual = "m"
    elif rl in ("5",):
        qual = "5"
    elif rl in ("dim", "°", "o"):
        qual = "dim"
    elif rl in ("aug", "+"):
        qual = "aug"
    elif rl in ("sus2",):
        qual = "sus2"
    elif rl in ("sus4", "sus"):
        qual = "sus4"
    elif rl in ("m7b5", "ø", "ø7", "m7-5"):
        qual = "m7b5"
    elif rl in ("dim7", "°7", "o7"):
        qual = "dim7"
    elif rl in ("mmaj7", "m/maj7", "m+7", "m7m", "minmaj7", "mm7", "mmaj9"):
        qual = "mMaj7"
    elif rl in ("maj7#11", "maj9#11"):
        qual = "Maj7#11"
    elif rl in ("maj7#5", "maj7+5"):
        qual = "Maj7#5"
    elif rl in ("maj7", "m7+", "Δ7", "Δ") or rest.startswith(("Maj7", "M7")):
        qual = "Maj7"
    elif rl in ("maj9", "M9") or rest.startswith(("Maj9", "M9")):
        qual = "Maj9"
    elif rl in ("m9", "min9"):
        qual = "m9"
    elif rl in ("m6", "min6"):
        qual = "m6"
    elif rl in ("m7", "min7", "m11", "m13"):
        qual = "m7"
    elif rl in ("6", "6/9"):
        qual = "6"
    elif rl in ("add9",):
        qual = "add9"
    elif rl in ("7b9", "7-9", "13b9"):
        qual = "7b9"
    elif rl in ("7#9", "7+9"):
        qual = "7#9"
    elif rl in ("7#11", "9#11", "13#11"):
        qual = "7#11"
    elif rl in ("7b13", "7-13"):
        qual = "7b13"
    elif rl in ("7alt", "alt"):
        qual = "7alt"
    elif rl in ("7sus4", "9sus4"):
        qual = "7sus4"
    elif rl in ("9",):
        qual = "9"
    elif rl in ("13",):
        qual = "13"
    elif "7" in rl:
        qual = "7"
    else:
        qual = "Maj"

    spec = CHORD_SPECS[qual]
    chord_pcs = [(root_pc + iv) % 12 for iv in spec["intervals"]]
    guide_pcs = []
    if spec["3rd"] is not None:
        guide_pcs.append((root_pc + spec["3rd"]) % 12)
    if spec["7th"] is not None:
        guide_pcs.append((root_pc + spec["7th"]) % 12)
    elif spec["5th"] is not None:
        guide_pcs.append((root_pc + spec["5th"]) % 12)

    return {
        "symbol": s,
        "rootPc": root_pc,
        "quality": qual,
        "chordPcs": chord_pcs,
        "guideTonePcs": guide_pcs,
    }


def _roman_for_chord(root_pc, quality, key_root_pc):
    semi = (root_pc - key_root_pc) % 12
    base = ROMAN_BASE.get(semi, "I")
    spec = CHORD_SPECS.get(quality, CHORD_SPECS["Maj"])
    if quality == "m7b5":
        return f"{base.lower()}ø"
    if quality in ("dim", "dim7"):
        return f"{base.lower()}°{'7' if quality == 'dim7' else ''}"
    if spec["isMinor"]:
        return f"{base.lower()}{spec['suffix'][1:]}"
    return f"{base}{spec['suffix']}"


def _format_chord_symbol(root_pc, quality, prefer_flats=False):
    spec = CHORD_SPECS.get(quality, CHORD_SPECS["Maj"])
    r_name = FLAT_NAMES[root_pc % 12] if prefer_flats else SHARP_NAMES[root_pc % 12]
    return f"{r_name}{spec['suffix']}"


def parse_chords_text(chords_text, total_bars=1, beats_per_bar=4.0):
    raw = str(chords_text or "").strip()
    if not raw:
        return []
    bars_raw = [b.strip() for b in re.split(r"[|;\n→]|->", raw) if b.strip()]
    if not bars_raw:
        return []

    parsed_bars = []
    for bar_chunk in bars_raw:
        tokens = [t.strip(",") for t in bar_chunk.split() if t.strip(",")]
        parsed_bars.append(tokens or ["C"])

    out = []
    for b_idx in range(1, max(total_bars, len(parsed_bars)) + 1):
        tokens = parsed_bars[(b_idx - 1) % len(parsed_bars)]
        step = beats_per_bar / max(1, len(tokens))
        for ti, sym in enumerate(tokens):
            info = parse_chord_symbol(sym)
            out.append({
                "bar": b_idx,
                "beatStart": round(1.0 + ti * step, 3),
                "startSec": None,
                "endSec": None,
                **info,
            })
    return out


# =============================================================================
# KEY & CHORD PROGRESSION INFERENCE
# =============================================================================
_KEY_CANDIDATES = ["major", "minor", "harmonic_min", "dorian", "mixolydian", "phrygian_dom", "melodic_min", "blues_minor", "penta_minor"]


def _parse_key_hint(key_hint):
    if not key_hint:
        return None
    s = str(key_hint).strip()
    m = re.match(r"^([A-G](?:#|b)?)\s*(.*)$", s, re.I)
    if not m:
        return None
    r_str = m.group(1)[0].upper() + (m.group(1)[1:].lower() if len(m.group(1)) > 1 else "")
    rpc = NOTE_PC_MAP.get(r_str.upper())
    if rpc is None:
        return None
    rest = (m.group(2) or "").strip().lower()
    if not rest or rest in ("maj", "major", "maior", "jônio", "ionian"):
        return rpc, "major"
    if rest in ("m", "min", "minor", "menor", "aeolian", "eólio"):
        return rpc, "minor"
    if "harmonic" in rest or "harmônica" in rest:
        return rpc, "harmonic_min"
    if "melodic" in rest or "melódica" in rest:
        return rpc, "melodic_min"
    if "phrygian_dom" in rest or "frígio dom" in rest or "phrygian dom" in rest:
        return rpc, "phrygian_dom"
    if "dorian" in rest or "dórico" in rest:
        return rpc, "dorian"
    if "mixolydian" in rest or "mixolídio" in rest:
        return rpc, "mixolydian"
    if "lydian" in rest or "lídio" in rest:
        return rpc, "lydian"
    if "blues" in rest:
        return rpc, "blues_minor"
    sid = resolve_scale_id(rest.replace(" ", "_"))
    return rpc, sid


def _infer_key_from_data(raw_events, chords_list):
    # Weight pitch classes from melody notes + chord roots/tones
    pc_weights = [0.0] * 12
    for ev in raw_events:
        if ev.get("isRest"):
            continue
        pc = ev["midi"] % 12
        w = max(0.25, float(ev.get("durSec") or 0.25))
        if ev.get("beatInBar", 1.0) <= 1.25:
            w *= 1.35
        pc_weights[pc] += w

    for ch in chords_list:
        pc_weights[ch["rootPc"]] += 2.2
        for cpc in ch["chordPcs"]:
            pc_weights[cpc] += 0.8

    total_w = sum(pc_weights) or 1.0
    first_chord_root = chords_list[0]["rootPc"] if chords_list else (raw_events[0]["midi"] % 12 if raw_events else 0)
    last_note_pc = raw_events[-1]["midi"] % 12 if raw_events else first_chord_root

    best_score = -1e9
    best_pair = (first_chord_root, "minor")
    for rpc in range(12):
        for sid in _KEY_CANDIDATES:
            scale_pcs = {(rpc + d["semi"]) % 12 for d in SCALE_DEGREES_CACHE[sid]}
            in_scale_w = sum(pc_weights[p] for p in scale_pcs)
            out_scale_w = total_w - in_scale_w
            score = (in_scale_w - out_scale_w * 1.45) / total_w

            # Bonus if chords fit diatonically / cadentially
            if chords_list:
                ch_fit = 0.0
                for ci, ch in enumerate(chords_list):
                    if set(ch["chordPcs"]).issubset(scale_pcs):
                        ch_fit += 1.0
                    elif ch["rootPc"] == (rpc + 7) % 12 and ch["quality"] in ("7", "7b9", "Maj"):
                        # Dominant V7 in harmonic minor!
                        ch_fit += 1.15 if sid == "harmonic_min" else 0.7
                    elif set(ch["chordPcs"][:3]).issubset(scale_pcs):
                        ch_fit += 0.55
                score += (ch_fit / len(chords_list)) * 0.95

            if rpc == first_chord_root:
                score += 0.14
                if chords_list and CHORD_SPECS.get(chords_list[0]["quality"], {}).get("isMinor") == SCALES_CATALOG[sid]["isMinor"]:
                    score += 0.10
            if rpc == last_note_pc:
                score += 0.08
            # Tie-break against pentatonic/blues unless notes strongly cluster there
            if sid in ("penta_minor", "blues_minor") and len(set(ev["midi"] % 12 for ev in raw_events if not ev.get("isRest"))) > 5:
                score -= 0.08
            if score > best_score:
                best_score = score
                best_pair = (rpc, sid)

    return best_pair


def _infer_chords_from_notes(raw_events, total_bars, key_root_pc, key_scale_id):
    meta = SCALES_CATALOG[resolve_scale_id(key_scale_id)]
    rspec = _get_root_spec(key_root_pc, meta["isMinor"])
    scale_pcs = {(key_root_pc + d["semi"]) % 12 for d in SCALE_DEGREES_CACHE[resolve_scale_id(key_scale_id)]}
    is_minor_key = meta["isMinor"]

    # Build candidate diatonic triads + V7
    candidates = []
    for deg_pc in sorted(scale_pcs):
        if {(deg_pc + 4) % 12, (deg_pc + 7) % 12}.issubset(scale_pcs):
            candidates.append((deg_pc, "Maj"))
        if {(deg_pc + 3) % 12, (deg_pc + 7) % 12}.issubset(scale_pcs):
            candidates.append((deg_pc, "m"))
    v_pc = (key_root_pc + 7) % 12
    candidates.append((v_pc, "7"))
    home_qual = "m" if is_minor_key else "Maj"
    if (key_root_pc, home_qual) not in candidates:
        candidates.insert(0, (key_root_pc, home_qual))

    chords = []
    for bar in range(1, total_bars + 1):
        bar_notes = [ev for ev in raw_events if ev["measure"] == bar and not ev.get("isRest")]
        if not bar_notes:
            rpc, qual = key_root_pc, home_qual
        else:
            best_c = (key_root_pc, home_qual)
            best_s = -1e9
            for rpc, qual in candidates:
                cpcs = {(rpc + iv) % 12 for iv in CHORD_SPECS[qual]["intervals"]}
                sc = 0.0
                for ni, ev in enumerate(bar_notes):
                    pc = ev["midi"] % 12
                    w = 1.6 if ni == 0 else 1.0
                    if pc == rpc:
                        sc += 1.4 * w
                    elif pc in cpcs:
                        sc += 1.0 * w
                if rpc == key_root_pc and bar in (1, total_bars):
                    sc += 0.5
                if sc > best_s:
                    best_s = sc
                    best_c = (rpc, qual)
            rpc, qual = best_c

        sym = _format_chord_symbol(rpc, qual, prefer_flats=rspec["preferFlats"])
        info = parse_chord_symbol(sym)
        chords.append({
            "bar": bar, "beatStart": 1.0,
            "startSec": None, "endSec": None,
            **info,
        })
    return chords


def _attach_chord_timings(chords, measures, default_bpm):
    if not chords:
        return []
    # Build bar start/end sec map
    bar_bounds = {}
    for m in measures:
        beats = m.get("beats") or []
        if beats:
            s0 = float(beats[0].get("startSec") or 0.0)
            last_b = beats[-1]
            e0 = float(last_b.get("startSec") or s0) + float(last_b.get("durSec") or 0.5)
        else:
            s0, e0 = 0.0, 2.0
        bar_bounds[m["number"]] = (s0, e0, max(30, int(m.get("bpm") or default_bpm)))

    # Sort chords by (startSec or (bar, beatStart))
    def sort_key(c):
        if c.get("startSec") is not None:
            return (0, float(c["startSec"]), 0.0)
        return (1, float(c.get("bar", 1)), float(c.get("beatStart", 1.0)))

    ordered = sorted(chords, key=sort_key)
    for idx, ch in enumerate(ordered):
        if ch.get("startSec") is None:
            bnum = int(ch.get("bar") or 1)
            s0, e0, m_bpm = bar_bounds.get(bnum, (0.0, 2.0, default_bpm))
            sec_per_q = 60.0 / m_bpm
            ch["startSec"] = round(s0 + max(0.0, float(ch.get("beatStart", 1.0)) - 1.0) * sec_per_q, 4)
        if ch.get("endSec") is None:
            if idx + 1 < len(ordered) and ordered[idx + 1].get("startSec") is not None:
                ch["endSec"] = round(max(ch["startSec"] + 0.1, float(ordered[idx + 1]["startSec"])), 4)
            else:
                bnum = int(ch.get("bar") or 1)
                _, e0, _ = bar_bounds.get(bnum, (0.0, ch["startSec"] + 2.0, default_bpm))
                ch["endSec"] = round(max(ch["startSec"] + 0.25, e0), 4)
    return ordered


def _find_active_chord(ev, chords_list):
    if not chords_list:
        return {"symbol": "C", "rootPc": 0, "quality": "Maj", "chordPcs": [0, 4, 7], "guideTonePcs": [4], "roman": "I"}
    t_sec = ev.get("startSec")
    # If chords came with explicit audio timestamps, match by time first
    has_audio_times = any(c.get("bar", 1) == 1 and c.get("beatStart", 1.0) == 1.0 and c.get("startSec", 0) > 0 for c in chords_list)
    if has_audio_times and t_sec is not None:
        for ch in reversed(chords_list):
            if ch["startSec"] <= t_sec + 0.04:
                return ch
        return chords_list[0]

    ev_pos = (ev["measure"], ev["beatInBar"])
    best = chords_list[0]
    for ch in chords_list:
        ch_pos = (ch["bar"], ch["beatStart"])
        if ch_pos <= (ev_pos[0], ev_pos[1] + 0.02):
            best = ch
        else:
            break
    return best


# =============================================================================
# ENHARMONIC NOTE SPELLING & DEGREE LABELS
# =============================================================================
def _spell_note_in_context(midi, key_root_pc, key_scale_id, active_chord, next_midi=None):
    pc = int(midi) % 12
    # 1. Chord tone spelling using active chord's root & degree
    if active_chord and pc in (active_chord.get("chordPcs") or []):
        semi = (pc - active_chord["rootPc"]) % 12
        semi_to_deg = {0: 1, 1: 2, 2: 2, 3: 3, 4: 3, 5: 4, 6: 5, 7: 5, 8: 6, 9: 6, 10: 7, 11: 7}
        if active_chord["quality"] == "dim7" and semi == 9:
            deg_num = 7
        elif active_chord["quality"] in ("aug", "Maj7#5") and semi == 8:
            deg_num = 5
        elif active_chord["quality"] in ("7#11", "Maj7#11") and semi == 6:
            deg_num = 4
        else:
            deg_num = semi_to_deg.get(semi, 1)
        crspec = _spell_chord_root(active_chord["rootPc"], active_chord["quality"], active_chord["symbol"])
        return _spell_degree(crspec, semi, deg_num)

    # 2. Key/scale spelling
    rspec, scale_map = _spell_scale_map(key_root_pc, key_scale_id)
    if pc in scale_map:
        return scale_map[pc]["name"]

    # 3. Chromatic passing/approach directional spelling
    crspec = _spell_chord_root(active_chord["rootPc"], active_chord["quality"], active_chord["symbol"]) if active_chord else None
    chord_prefers_flats = bool(crspec and crspec.get("preferFlats")) and rspec.get("acc", 0) <= 0
    prefer_flats_ctx = bool(rspec.get("preferFlats")) or chord_prefers_flats
    if next_midi is not None:
        if next_midi > midi and (next_midi - midi) == 1:
            return SHARP_NAMES[pc]
        if next_midi < midi and (midi - next_midi) == 1 and prefer_flats_ctx:
            return FLAT_NAMES[pc]

    return FLAT_NAMES[pc] if prefer_flats_ctx else SHARP_NAMES[pc]


def _degree_over_chord(semi, quality):
    if semi == 0:
        return "1"
    if semi == 1:
        return "b9" if quality in ("7", "7b9", "7alt", "9") else "b2"
    if semi == 2:
        return "9" if quality in ("Maj7", "m7", "7", "Maj9", "m9", "9", "add9") else "2"
    if semi == 3:
        return "#9" if quality in ("7#9", "7alt") else "b3"
    if semi == 4:
        return "3"
    if semi == 5:
        return "11" if quality in ("m7", "7", "m9", "9") else "4"
    if semi == 6:
        return "#11" if quality in ("7#11", "Maj7#11") else "b5"
    if semi == 7:
        return "5"
    if semi == 8:
        if quality in ("aug", "Maj7#5"):
            return "#5"
        if quality in ("7", "7b13", "7alt"):
            return "b13"
        return "b6"
    if semi == 9:
        if quality == "dim7":
            return "bb7"
        if quality in ("6", "m6"):
            return "6"
        return "13" if quality in ("7", "Maj7", "m7", "9", "13") else "6"
    if semi == 10:
        return "b7"
    return "7M"


_DEGREE_KEY_LABELS = ["1", "b2", "2", "b3", "3", "4", "b5", "5", "b6", "6", "b7", "7M"]


# =============================================================================
# HARMONIC FUNCTION CLASSIFICATION (10 EXACT CLASSES) + PORTUGUESE REASONS
# =============================================================================
def _classify_events(events, key_root_pc, key_scale_id):
    """
    Runs multi-pass harmonic analysis across all non-rest events:
      1. Chord tone identification
      2. Pre-pass 1: 2-note & 3-note Enclosures
      3. Pre-pass 2: Alternating & cross-chord Pedal Points
      4. Per-event classification for remaining notes (blue_note, chromatic_approach, passing_tone, tension)
    """
    note_indices = [i for i, e in enumerate(events) if not e.get("isRest")]
    if not note_indices:
        return

    scale_pcs = {(key_root_pc + d["semi"]) % 12 for d in SCALE_DEGREES_CACHE[resolve_scale_id(key_scale_id)]}

    def is_chord_tone(ev):
        pc = ev["midi"] % 12
        return pc in ev["activeChord"]["chordPcs"]

    def chord_tone_role(ev):
        semi = ev["semitonesFromChordRoot"]
        qual = ev["activeChord"]["quality"]
        spec = CHORD_SPECS.get(qual, CHORD_SPECS["Maj"])
        if semi == 0:
            return "chord_tone_root"
        if spec["3rd"] is not None and semi == spec["3rd"]:
            return "chord_tone_3rd"
        if spec["5th"] is not None and semi == spec["5th"]:
            return "chord_tone_5th"
        if spec["7th"] is not None and semi == spec["7th"]:
            return "chord_tone_7th"
        if semi in (3, 4) and (ev["midi"] % 12) in ev["activeChord"]["chordPcs"]:
            return "chord_tone_3rd"
        if semi in (6, 7, 8) and (ev["midi"] % 12) in ev["activeChord"]["chordPcs"]:
            return "chord_tone_5th"
        if semi in (9, 10, 11) and (ev["midi"] % 12) in ev["activeChord"]["chordPcs"]:
            return "chord_tone_7th"
        return None

    # Identify simultaneous onset timestamps so polyphonic double-stops/chords aren't misread as enclosures/pedals
    time_counts = {}
    for idx in note_indices:
        tk = round(float(events[idx]["startSec"]), 3)
        time_counts[tk] = time_counts.get(tk, 0) + 1

    def is_simultaneous(ev):
        return time_counts.get(round(float(ev["startSec"]), 3), 1) > 1

    # Pre-pass 1: Enclosure detection (2-note and 3-note monophonic melodic cells)
    enclosure_targets = {}  # event_idx -> target_event_idx
    n_notes = len(note_indices)
    for k in range(n_notes - 2):
        i0, i1, i2 = note_indices[k], note_indices[k + 1], note_indices[k + 2]
        if i0 in enclosure_targets or i1 in enclosure_targets:
            continue
        e0, e1, e2 = events[i0], events[i1], events[i2]
        if is_simultaneous(e0) or is_simultaneous(e1):
            continue
        if (e1["startSec"] - e0["startSec"]) <= 0.01 or (e2["startSec"] - e1["startSec"]) <= 0.01:
            continue
        if not is_chord_tone(e2):
            continue
        # Require temporal continuity (same phrase or adjacent beat)
        if e2["startSec"] - e0["startSec"] > 2.2:
            continue
        d1 = e0["midi"] - e2["midi"]
        d2 = e1["midi"] - e2["midi"]
        if 1 <= abs(d1) <= 3 and 1 <= abs(d2) <= 3 and (d1 * d2 < 0):
            if (not is_chord_tone(e0)) or (not is_chord_tone(e1)):
                enclosure_targets[i0] = i2
                enclosure_targets[i1] = i2
                continue

        # 3-note enclosure: [k, k+1, k+2] -> target[k+3]
        if k + 3 < n_notes:
            i3 = note_indices[k + 3]
            e3 = events[i3]
            if not is_simultaneous(e2) and (e3["startSec"] - e2["startSec"]) > 0.01 and is_chord_tone(e3) and (e3["startSec"] - e0["startSec"] <= 2.6):
                da = e0["midi"] - e3["midi"]
                db = e1["midi"] - e3["midi"]
                dc = e2["midi"] - e3["midi"]
                if (1 <= abs(da) <= 3 and 1 <= abs(db) <= 3 and 1 <= abs(dc) <= 3
                        and (da * db > 0) and (db * dc < 0) and abs(da) >= abs(db)):
                    enclosure_targets[i0] = i3
                    enclosure_targets[i1] = i3
                    enclosure_targets[i2] = i3

    # Pre-pass 2: Pedal Point detection (strictly sequential alternating or contiguous drone)
    pedal_indices = set()
    # Pattern A: Alternating P - X - P - Y - P on strictly sequential single-note attacks
    for k in range(n_notes - 4):
        i0, i1, i2, i3, i4 = (note_indices[k + j] for j in range(5))
        if any(is_simultaneous(events[ix]) for ix in (i0, i2, i4)):
            continue
        t_seq = [events[ix]["startSec"] for ix in (i0, i1, i2, i3, i4)]
        if any(t_seq[j + 1] - t_seq[j] <= 0.01 for j in range(4)):
            continue
        if (t_seq[4] - t_seq[0]) > 3.5:
            continue
        p = events[i0]["midi"]
        if events[i2]["midi"] == p and events[i4]["midi"] == p:
            x, y = events[i1]["midi"], events[i3]["midi"]
            if x != p and y != p and (abs(x - p) >= 2 or abs(y - p) >= 2) and (x != y or abs(x - p) >= 3):
                if chord_tone_role(events[i0]) != "chord_tone_root":
                    pedal_indices.add(i0)
                pedal_indices.add(i2)
                pedal_indices.add(i4)
                m_k = k + 6
                while m_k < n_notes:
                    ix = note_indices[m_k]
                    if events[ix]["midi"] == p and not is_simultaneous(events[ix]) and (events[ix]["startSec"] - events[note_indices[m_k - 1]]["startSec"]) > 0.01:
                        pedal_indices.add(ix)
                        m_k += 2
                    else:
                        break

    # Pattern B: Local contiguous drone pitch repeating across >= 2 distinct chords (adjacent gap <= 1.6s)
    midi_pos = {}
    for pos, idx in enumerate(note_indices):
        midi_pos.setdefault(events[idx]["midi"], []).append((pos, idx))
    for midi_val, items in midi_pos.items():
        if len(items) < 3:
            continue
        # Split into contiguous local runs
        runs = [[items[0]]]
        for prev_it, cur_it in zip(items, items[1:]):
            pos_gap = cur_it[0] - prev_it[0]
            time_gap = events[cur_it[1]]["startSec"] - events[prev_it[1]]["startSec"]
            if pos_gap <= 2 and time_gap <= 1.6:
                runs[-1].append(cur_it)
            else:
                runs.append([cur_it])
        for run in runs:
            if len(run) >= 3:
                idxs = [r[1] for r in run]
                ch_syms = {events[i]["activeChord"]["symbol"] for i in idxs}
                if len(ch_syms) >= 2 and any(not is_chord_tone(events[i]) for i in idxs):
                    for i in idxs:
                        if not is_chord_tone(events[i]):
                            pedal_indices.add(i)

    # Pass 3: Classify each non-rest event
    for pos, idx in enumerate(note_indices):
        ev = events[idx]
        prev_ev = events[note_indices[pos - 1]] if pos > 0 else None
        next_ev = events[note_indices[pos + 1]] if pos + 1 < n_notes else None
        semi = ev["semitonesFromChordRoot"]
        qual = ev["activeChord"]["quality"]
        sym = ev["activeChord"]["symbol"]
        roman = ev["activeChord"]["roman"]
        deg = ev["degreeOverChord"]
        note_name = ev["noteName"]
        scale_name = SCALES_CATALOG[resolve_scale_id(key_scale_id)]["name"]

        if idx in enclosure_targets:
            t_ev = events[enclosure_targets[idx]]
            ev["harmonicFunction"] = "enclosure"
            ev["functionReasonPt"] = (
                f"Enclosure cercando a nota-alvo {t_ev['noteName']} ({t_ev['degreeOverChord']} de {t_ev['activeChord']['symbol']}) "
                f"por cima e por baixo antes da resolução."
            )
            continue

        if idx in pedal_indices:
            ev["harmonicFunction"] = "pedal_point"
            ev["functionReasonPt"] = (
                f"Pedal point em {note_name} ({deg} de {sym}), mantendo âncora rítmico-harmônica constante enquanto a melodia/harmonia se desloca."
            )
            continue

        ct_role = chord_tone_role(ev)
        if ct_role is not None:
            ev["harmonicFunction"] = ct_role
            if ct_role == "chord_tone_root":
                ev["functionReasonPt"] = f"Tônica (1) de {sym} ({roman}) — ancora o fraseado com estabilidade absoluta sobre o acorde."
            elif ct_role == "chord_tone_3rd":
                g_txt = "menor (b3)" if semi == 3 else "maior (3)"
                ev["functionReasonPt"] = f"Nota-guia: 3ª {g_txt} de {sym} ({roman}) — define imediatamente o caráter harmônico do acorde."
            elif ct_role == "chord_tone_5th":
                q_txt = "diminuta (b5)" if semi == 6 else ("aumentada (#5)" if semi == 8 else "justa (5)")
                ev["functionReasonPt"] = f"5ª {q_txt} de {sym} — reforça a tríade estrutural com firmeza melódica."
            else:
                ev["functionReasonPt"] = f"Nota-guia: 7ª ({deg}) de {sym} ({roman}) — confere cor harmônica e prepara a condução de vozes."
            continue

        # Blue note: b5 over non-dim/non-lydian chord, or b3 over major/dominant chord
        is_dim_or_lyd = qual in ("dim", "m7b5", "dim7", "7#11", "Maj7#11")
        has_maj3 = 4 in CHORD_SPECS.get(qual, {}).get("intervals", ())
        if (semi == 6 and not is_dim_or_lyd) or (semi == 3 and has_maj3 and (next_ev is None or abs(next_ev["midi"] - ev["midi"]) <= 3)):
            ev["harmonicFunction"] = "blue_note"
            ev["functionReasonPt"] = (
                f"Blue note ({deg}) em {note_name}, injetando fricção vocálica típica de Blues/Rock sobre {sym}."
            )
            continue

        # Stepwise passing tone vs chromatic approach
        in_key = (ev["midi"] % 12) in scale_pcs
        is_step_passing = False
        if prev_ev is not None and next_ev is not None:
            d_prev = ev["midi"] - prev_ev["midi"]
            d_next = next_ev["midi"] - ev["midi"]
            if 1 <= abs(d_prev) <= 2 and 1 <= abs(d_next) <= 2 and (d_prev * d_next > 0):
                if in_key or (abs(d_prev) == 1 and abs(d_next) == 1):
                    is_step_passing = True

        if is_step_passing and not (not in_key and abs(next_ev["midi"] - ev["midi"]) == 1 and is_chord_tone(next_ev) and abs(ev["midi"] - prev_ev["midi"]) > 1):
            ev["harmonicFunction"] = "passing_tone"
            ev["functionReasonPt"] = (
                f"Nota de passagem melódica ({deg}) em {note_name}, conectando {prev_ev['noteName']} → {next_ev['noteName']} por grau conjunto."
            )
            continue

        if next_ev is not None and abs(next_ev["midi"] - ev["midi"]) == 1 and is_chord_tone(next_ev):
            ev["harmonicFunction"] = "chromatic_approach"
            dir_pt = "ascendente" if next_ev["midi"] > ev["midi"] else "descendente"
            ev["functionReasonPt"] = (
                f"Aproximação cromática {dir_pt} de ½ tom ({note_name} → {next_ev['noteName']}), resolvendo na {next_ev['degreeOverChord']} de {next_ev['activeChord']['symbol']}."
            )
            continue

        if prev_ev is not None and next_ev is not None:
            d_next = abs(next_ev["midi"] - ev["midi"])
            if d_next in (1, 2) and (ev["beatInBar"] % 1.0) > 0.05 and in_key:
                ev["harmonicFunction"] = "passing_tone"
                ev["functionReasonPt"] = (
                    f"Nota de passagem diatônica ({deg}) em {note_name}, preparando o movimento até {next_ev['noteName']} sobre {sym}."
                )
                continue

        ev["harmonicFunction"] = "tension"
        ev["functionReasonPt"] = (
            f"Tensão melódica ({deg}) em {note_name} sobre {sym} ({roman}) — cor expressiva extraída de {scale_name}."
        )


# =============================================================================
# PHRASE SEGMENTATION, CONTEXT INFERENCE & VARIATIONS
# =============================================================================
def _segment_phrases_and_context(events, key_root_pc, key_scale_id, bpm, sections=None):
    note_indices = [i for i, e in enumerate(events) if not e.get("isRest")]
    if not note_indices:
        return []

    sec_per_beat = 60.0 / max(30, int(bpm or 100))
    total_bars = max((e["measure"] for e in events), default=1)
    section_bars = {int(s["bar"]): str(s["label"]) for s in (sections or []) if s.get("bar")}
    time_counts = {}
    for idx in note_indices:
        tk = round(float(events[idx]["startSec"]), 3)
        time_counts[tk] = time_counts.get(tk, 0) + 1

    # Identify musical phrases (avoid fragmenting 36-bar songs into 37 single-bar boxes)
    groups = []
    cur = [events[0]["index"]]
    for i in range(1, len(events)):
        prev_e = events[i - 1]
        cur_e = events[i]
        cur_start_bar = events[cur[0]]["measure"]
        split = False
        if cur_e["measure"] != prev_e["measure"] and cur_e["measure"] in section_bars:
            split = True
        elif total_bars > 8:
            # Musical 2-4 bar periods for longer pieces
            bars_spanned = cur_e["measure"] - cur_start_bar + 1
            if prev_e.get("isRest") and prev_e["durSec"] >= sec_per_beat * 1.5 and cur_e["measure"] > cur_start_bar:
                split = True
            elif bars_spanned > 4 and cur_e["measure"] != prev_e["measure"]:
                split = True
        else:
            if prev_e.get("isRest") and prev_e["durSec"] >= sec_per_beat * 0.8:
                split = True
            elif not cur_e.get("isRest") and not prev_e.get("isRest"):
                gap = cur_e["startSec"] - (prev_e["startSec"] + prev_e["durSec"])
                jump = abs(cur_e["midi"] - prev_e["midi"])
                if gap >= sec_per_beat * 0.9:
                    split = True
                elif prev_e["durSec"] >= sec_per_beat * 1.45 and jump >= 5:
                    split = True
                elif len([x for x in cur if not events[x].get("isRest")]) >= 8 and cur_e["measure"] > cur_start_bar + 1 and cur_e["beatInBar"] <= 1.1:
                    split = True
        if split and cur:
            groups.append(cur)
            cur = [cur_e["index"]]
        else:
            cur.append(cur_e["index"])
    if cur:
        groups.append(cur)

    phrases = []
    for p_num, idxs in enumerate(groups, start=1):
        p_notes = [events[i] for i in idxs if not events[i].get("isRest")]
        if not p_notes:
            continue
        ch_counts = {}
        for e in p_notes:
            ch_counts[e["activeChord"]["symbol"]] = ch_counts.get(e["activeChord"]["symbol"], 0) + 1
        dom_ch_sym = max(ch_counts.items(), key=lambda kv: kv[1])[0]
        dom_ch = next(e["activeChord"] for e in p_notes if e["activeChord"]["symbol"] == dom_ch_sym)

        # Infer best local scale for this phrase
        best_sid = resolve_scale_id(key_scale_id)
        best_sc = -1.0
        cand_scales = [resolve_scale_id(key_scale_id), "major", "minor", "dorian", "lydian", "mixolydian", "harmonic_min", "phrygian_dom", "blues_minor", "penta_minor", "penta_major", "melodic_min", "dim_wh", "altered"]
        for sid in dict.fromkeys(cand_scales):
            for test_root in (key_root_pc, dom_ch["rootPc"]):
                spcs = {(test_root + d["semi"]) % 12 for d in SCALE_DEGREES_CACHE[sid]}
                hit = sum(1 for e in p_notes if (e["midi"] % 12) in spcs)
                sc = hit / float(len(p_notes))
                if sid == resolve_scale_id(key_scale_id) and test_root == key_root_pc:
                    sc += 0.08
                if sc > best_sc:
                    best_sc = sc
                    best_sid = sid

        scale_name = SCALES_CATALOG[best_sid]["name"]

        # Objective Arpeggio & Musical Technique Inference (ZERO fake celebrity guesses!)
        funcs = [e["harmonicFunction"] for e in p_notes]
        techs = [e["technique"] for e in p_notes]
        midis = [e["midi"] for e in p_notes]
        dim7_hits = sum(1 for i in range(len(midis) - 2) if abs(midis[i + 1] - midis[i]) == 3 and abs(midis[i + 2] - midis[i + 1]) == 3)
        skip_hits = sum(1 for i in range(len(p_notes) - 1) if abs(p_notes[i + 1]["string"] - p_notes[i]["string"]) >= 2)
        poly_hits = sum(1 for e in p_notes if time_counts.get(round(float(e["startSec"]), 3), 1) > 1)
        poly_ratio = poly_hits / float(len(p_notes))
        bend_hits = sum(1 for t in techs if "bend" in t)
        ct_hits = sum(1 for f in funcs if f.startswith("chord_tone_"))
        ct_ratio = ct_hits / float(len(p_notes))

        arp_tag = f"Arpejo {dom_ch['symbol']}"
        if dim7_hits >= 1 or dom_ch["quality"] == "dim7":
            arp_tag = "Diminuto Simétrico (dim7)"
        elif poly_ratio >= 0.35:
            arp_tag = f"Voicing / Acorde {dom_ch['symbol']}"

        if poly_ratio >= 0.30:
            dna_tag = "Acorde-Melodia & Double-Stops"
        elif "enclosure" in funcs or dim7_hits >= 1:
            dna_tag = "Enclosures Cromáticos & Diminuto"
        elif "pedal_point" in funcs:
            dna_tag = "Pedal Point & Motivo Ostinato"
        elif best_sid in ("harmonic_min", "phrygian_dom"):
            dna_tag = "Menor Harmônica / Frígio Dominante"
        elif bend_hits >= 2 or (len(p_notes) > 0 and bend_hits / float(len(p_notes)) >= 0.25):
            dna_tag = "Expressão Vocal & Bends"
        elif "blue_note" in funcs or best_sid in ("penta_minor", "blues_minor", "penta_major"):
            dna_tag = "Pentatônica & Fraseado Blues"
        elif skip_hits >= 2:
            dna_tag = "Saltos de Corda & Intervalos Abertos"
        elif ct_ratio >= 0.65:
            dna_tag = "Arpejos & Notas-Alvo do Acorde"
        else:
            dna_tag = "Fraseado Diatônico & Condução de Vozes"

        for i in idxs:
            events[i]["phraseId"] = p_num
            events[i]["inferredContext"] = {
                "scaleId": best_sid,
                "scaleName": scale_name,
                "arpeggioTag": arp_tag,
                "dnaTag": dna_tag,
            }

        s_bar = events[idxs[0]]["measure"]
        e_bar = events[idxs[-1]]["measure"]
        sec_lbl = section_bars.get(s_bar)
        base_lbl = f"Frase {p_num} (c.{s_bar}" + (f"–{e_bar}" if e_bar != s_bar else "") + ")"
        phrases.append({
            "phraseId": p_num,
            "label": f"{sec_lbl} • {base_lbl}" if sec_lbl else base_lbl,
            "startBar": s_bar,
            "endBar": e_bar,
            "startEventIndex": idxs[0],
            "endEventIndex": idxs[-1],
            "primaryScale": scale_name,
            "primaryArpeggio": arp_tag,
            "dnaPattern": dna_tag,
            "summaryPt": (
                f"Centrada em {dom_ch['symbol']} ({dom_ch['roman']}) usando {scale_name} e {arp_tag}, "
                f"com abordagem {dna_tag}."
            ),
        })

    return phrases


_INTERVAL_NAMES_PT = {
    1: "2ª menor",
    2: "2ª maior",
    3: "3ª menor",
    4: "3ª maior",
    5: "4ª justa",
    6: "trítono",
    7: "5ª justa",
    8: "6ª menor",
    9: "6ª maior",
    10: "7ª menor",
    11: "7ª maior",
    12: "oitava",
}

_UPPER_CANDIDATES = (
    ("m7", (0, 3, 7, 10)),
    ("Maj7", (0, 4, 7, 11)),
    ("7", (0, 4, 7, 10)),
    ("m", (0, 3, 7)),
    ("Maj", (0, 4, 7)),
    ("dim", (0, 3, 6)),
)


def _classify_chord_origin(ch, key_root_pc, key_scale_id):
    meta = SCALES_CATALOG[resolve_scale_id(key_scale_id)]
    scale_pcs = {(key_root_pc + d["semi"]) % 12 for d in SCALE_DEGREES_CACHE[resolve_scale_id(key_scale_id)]}
    ch_pcs = set(ch.get("chordPcs") or [])
    semi = (ch["rootPc"] - key_root_pc) % 12
    qual = ch.get("quality") or "Maj"
    is_minor_key = meta["isMinor"]

    if ch_pcs.issubset(scale_pcs):
        return {
            "originType": "diatonic",
            "originLabelPt": "Diatônico ao tom",
            "originDetailPt": f"Acorde {ch.get('roman') or ''} formado 100% pelas notas naturais da tonalidade.",
        }

    if qual in ("dim", "dim7"):
        return {
            "originType": "passing_dim",
            "originLabelPt": "Diminuto de Passagem / Simétrico",
            "originDetailPt": f"{ch['symbol']} atua como dominante sem tônica / aproximação cromática de passagem.",
        }

    if qual in ("7", "7b9", "7#9", "7alt", "9", "13") and not is_minor_key:
        if semi == 1:
            return {
                "originType": "tritone_sub",
                "originLabelPt": "Substituto Tritonal (SubV7)",
                "originDetailPt": f"{ch['symbol']} (bII7) compartilha o trítono de V7 resolvendo por semitom descendente na tônica.",
            }
        sec_targets = {2: "V7/V", 4: "V7/vi", 9: "V7/ii", 11: "V7/iii", 0: "V7/IV"}
        if semi in sec_targets:
            lbl = sec_targets[semi]
            return {
                "originType": "secondary_dominant",
                "originLabelPt": f"Dominante Secundário ({lbl})",
                "originDetailPt": f"{ch['symbol']} cria cadência dominante direcionada temporariamente para o grau alvo ({lbl}).",
            }

    if not is_minor_key:
        borrowed_labels = {
            (0, "m"): ("Empréstimo Modal (i menor paralelo)", "Traz a 3ª menor da escala menor paralela no lugar da 3ª maior."),
            (0, "m7"): ("Empréstimo Modal (i7 menor paralelo)", "Coloração menor na tônica emprestada do modo Eólio."),
            (0, "mMaj7"): ("Empréstimo Modal (i(maj7) menor melódica/harmônica)", "Tensão dramática: a 3ª cai ½ tom (3→b3) mantendo a 7ª maior."),
            (5, "m"): ("Empréstimo Modal (iv da menor paralela)", "Subdominante menor nostálgica (b6 resolvendo na 5ª do acorde I)."),
            (5, "m6"): ("Empréstimo Modal (iv6 da menor paralela)", "Subdominante menor com 6ª típica de baladas e Neo-Soul."),
            (5, "m7"): ("Empréstimo Modal (iv7 da menor paralela)", "Subdominante menor emprestada criando cadência plagal emotiva."),
            (8, "Maj"): ("Empréstimo Modal (bVI Eólio)", "Acorde bVI épico emprestado da tonalidade menor paralela."),
            (8, "Maj7"): ("Empréstimo Modal (bVI7M Eólio)", "Acorde bVI7M amplo emprestado da menor paralela."),
            (10, "Maj"): ("Empréstimo Modal (bVII Mixolídio/Eólio)", "Subtônica bVII gerando cadência backdoor / rock clássico."),
            (10, "7"): ("Empréstimo Modal (bVII7 Backdoor)", "Dominante bVII7 voltando para a tônica sem trítono V→I."),
            (3, "Maj"): ("Empréstimo Modal (bIII Eólio)", "Mediante bemol emprestada da menor paralela."),
            (3, "Maj7"): ("Empréstimo Modal (bIII7M Eólio)", "Mediante bemol com 7ª maior vinda do modo Eólio paralelo."),
            (2, "m7b5"): ("Empréstimo Modal (iiø7 Menor Harmônica/Eólio)", "Pré-dominante meio-diminuto emprestado."),
        }
        if (semi, qual) in borrowed_labels:
            lbl, det = borrowed_labels[(semi, qual)]
            return {"originType": "modal_interchange", "originLabelPt": lbl, "originDetailPt": det}
        if semi in (3, 8, 10) or qual in ("m", "m7", "mMaj7", "m7b5"):
            return {
                "originType": "modal_interchange",
                "originLabelPt": "Empréstimo Modal (Menor Paralela)",
                "originDetailPt": f"{ch['symbol']} mistura cores do modo menor paralelo dentro do campo maior.",
            }
    else:
        if semi == 7 and qual in ("7", "Maj", "7b9"):
            return {
                "originType": "harmonic_minor_v",
                "originLabelPt": "Dominante V7 (Menor Harmônica)",
                "originDetailPt": f"{ch['symbol']} introduz a sensível (7M do tom) criando tensão forte rumo ao acorde i.",
            }
        if semi == 5 and qual in ("7", "Maj", "Maj7"):
            return {
                "originType": "modal_interchange",
                "originLabelPt": "Empréstimo Dórico (IV maior em tom menor)",
                "originDetailPt": f"{ch['symbol']} traz a 6ª maior característica do modo Dórico.",
            }

    return {
        "originType": "chromatic_color",
        "originLabelPt": "Acorde de Cor / Modulação Passageira",
        "originDetailPt": f"{ch['symbol']} injeta notas fora da armadura para ampliar a cor harmônica do trecho.",
    }


def _annotate_double_stops(events):
    non_rest = [e for e in events if not e.get("isRest")]
    groups = []
    for ev in non_rest:
        if groups and ev["measure"] == groups[-1][0]["measure"] and abs(ev["startSec"] - groups[-1][0]["startSec"]) <= 0.015:
            groups[-1].append(ev)
        else:
            groups.append([ev])

    for grp in groups:
        if len(grp) < 2:
            ev0 = grp[0]
            ev0["doubleStopLabel"] = ""
            ev0["simultaneousNotes"] = []
            continue
        sorted_grp = sorted(grp, key=lambda x: x["midi"])
        iv_semi = sorted_grp[-1]["midi"] - sorted_grp[0]["midi"]
        if len(sorted_grp) == 2:
            if iv_semi == 0:
                ds_label = "uníssono"
            elif iv_semi <= 12:
                ds_label = _INTERVAL_NAMES_PT.get(iv_semi, f"{iv_semi} semitons")
            else:
                comp = iv_semi % 12
                ds_label = f"intervalo composto ({_INTERVAL_NAMES_PT.get(comp, 'oitava+')})"
        elif len(sorted_grp) == 3:
            spread = sorted_grp[-1]["midi"] - sorted_grp[0]["midi"]
            ds_label = "tríade aberta (spread)" if spread > 12 else "tríade em bloco"
        else:
            ds_label = f"voicing de {len(sorted_grp)} notas"

        combo_notes = [{"noteName": x["noteName"], "degreeOverChord": x["degreeOverChord"]} for x in sorted_grp]
        names_joined = " + ".join(x["noteName"] for x in sorted_grp)
        degs_joined = " + ".join(x["degreeOverChord"] for x in sorted_grp)
        ch_sym = sorted_grp[0]["activeChord"]["symbol"]

        for x in grp:
            x["doubleStopLabel"] = ds_label
            x["simultaneousNotes"] = combo_notes
            if len(sorted_grp) == 2:
                x["functionReasonPt"] = (
                    f"Double-stop em {ds_label} ({names_joined}) = graus {degs_joined} sobre {ch_sym}. "
                    + x["functionReasonPt"]
                )
            else:
                x["functionReasonPt"] = (
                    f"{ds_label.capitalize()} ({names_joined}) formando {degs_joined} sobre {ch_sym}."
                )


def _detect_upper_structure(bar_events, active_chord, prefer_flats=False):
    pcs = {(e["midi"] % 12) for e in bar_events if not e.get("isRest")}
    if len(pcs) < 3 or not active_chord:
        return ""
    c_root = active_chord["rootPc"]
    sharp_names = SHARP_NAMES
    flat_names = FLAT_NAMES
    best = None
    best_score = -1.0
    for r_pc in range(12):
        if r_pc == c_root:
            continue
        for qual, ivs in _UPPER_CANDIDATES:
            apcs = {(r_pc + iv) % 12 for iv in ivs}
            if not apcs.issubset(pcs):
                continue
            ext_count = len(apcs - set(active_chord.get("chordPcs") or []))
            sc = len(ivs) + ext_count * 0.8
            if sc > best_score:
                best_score = sc
                r_lbl = flat_names[r_pc] if prefer_flats else sharp_names[r_pc]
                suf = "" if qual == "Maj" else qual
                degs = "–".join(_degree_over_chord((p - c_root) % 12, active_chord["quality"]) for p in sorted(apcs))
                best = f"Arpejo sobreposto {r_lbl}{suf} sobre {active_chord['symbol']} (desenha {degs})"
    return best or ""


def _compute_voice_leading(chords_list, events):
    by_bar_chord = {}
    for ch in chords_list:
        by_bar_chord.setdefault(int(ch["bar"]), ch)
    by_bar_pcs = {}
    for e in events:
        if not e.get("isRest"):
            by_bar_pcs.setdefault(e["measure"], []).append(e)

    vl_by_bar = {}
    bars = sorted(by_bar_chord.keys())
    for i in range(len(bars) - 1):
        b1, b2 = bars[i], bars[i + 1]
        c1, c2 = by_bar_chord[b1], by_bar_chord[b2]
        if c1["symbol"] == c2["symbol"]:
            continue
        pcs1 = set(c1.get("chordPcs") or [])
        pcs2 = set(c2.get("chordPcs") or [])
        # Prefer actual played notes in b1/b2 if present
        p1_map = {e["midi"] % 12: e["noteName"] for e in by_bar_pcs.get(b1, [])}
        p2_map = {e["midi"] % 12: e["noteName"] for e in by_bar_pcs.get(b2, [])}
        hint = ""
        # Check half-step guide-tone shift (e.g., G# -> G from Emaj7 -> Em7M)
        for g1 in (c1.get("guideTonePcs") or list(pcs1)):
            for step, arrow in ((-1, "↓½ tom"), (1, "↑½ tom")):
                g2 = (g1 + step) % 12
                if g2 in pcs2 and g2 not in pcs1 and g1 not in pcs2:
                    n1 = p1_map.get(g1, SHARP_NAMES[g1])
                    n2 = p2_map.get(g2, SHARP_NAMES[g2])
                    hint = f"Condução cromática {n1} → {n2} ({arrow} ligando {c1['symbol']} → {c2['symbol']})"
                    break
            if hint:
                break
        if not hint:
            pivots = [p for p in pcs1.intersection(pcs2)]
            if pivots:
                p0 = next((p for p in pivots if p in p1_map), pivots[0])
                p_name = p1_map.get(p0, SHARP_NAMES[p0])
                hint = f"Nota comum {p_name} como pivô entre {c1['symbol']} e {c2['symbol']}"
        if hint:
            vl_by_bar[b1] = hint
    return vl_by_bar


def _build_variations(parsed_solo, analyzed_events, key_root_pc, key_scale_id, tuning):
    non_rest = [e for e in analyzed_events if not e.get("isRest")]
    if not non_rest:
        return []

    preview_slice = non_rest[: min(8, len(non_rest))]
    is_min = SCALES_CATALOG[resolve_scale_id(key_scale_id)]["isMinor"]
    suf = "m" if is_min else ""

    # 1. Transposition to IV / V degree (+5 semitones)
    v1_root = (key_root_pc + 5) % 12
    v1_rspec = _get_root_spec(v1_root, is_min)
    v1_midis = [e["midi"] + 5 for e in preview_slice]
    v1_sf = optimize_fingering_viterbi([{"midi": m} for m in v1_midis], tuning=tuning)
    v1_prev = [
        {
            "string": s, "fret": f, "midi": tuning[s - 1] + f,
            "noteName": SHARP_NAMES[(tuning[s - 1] + f) % 12] if not v1_rspec["preferFlats"] else FLAT_NAMES[(tuning[s - 1] + f) % 12],
            "degreeOverChord": e["degreeOverChord"],
        }
        for e, (s, f) in zip(preview_slice, v1_sf)
    ]

    # 2. High-register remapping (frets 12..17)
    v2_sf = optimize_fingering_viterbi([{"midi": e["midi"]} for e in preview_slice], tuning=tuning, position_range=(12, 17))
    v2_prev = [
        {
            "string": s, "fret": f, "midi": tuning[s - 1] + f,
            "noteName": e["noteName"],
            "degreeOverChord": e["degreeOverChord"],
        }
        for e, (s, f) in zip(preview_slice, v2_sf)
    ]

    # 3. Modal mutation (Minor <-> Harmonic Minor/Dorian; Major <-> Lydian)
    alt_sid = "dorian" if key_scale_id == "minor" else ("harmonic_min" if is_min else "lydian")
    alt_pcs = sorted((key_root_pc + d["semi"]) % 12 for d in SCALE_DEGREES_CACHE[alt_sid])
    v3_midis = []
    for e in preview_slice:
        pc = e["midi"] % 12
        best_pc = min(alt_pcs, key=lambda apc: min((apc - pc) % 12, (pc - apc) % 12))
        diff = best_pc - pc
        if diff > 6:
            diff -= 12
        elif diff < -6:
            diff += 12
        v3_midis.append(e["midi"] + diff)
    v3_sf = optimize_fingering_viterbi([{"midi": m} for m in v3_midis], tuning=tuning)
    v3_prev = [
        {
            "string": s, "fret": f, "midi": tuning[s - 1] + f,
            "noteName": _spell_note_in_context(tuning[s - 1] + f, key_root_pc, alt_sid, e["activeChord"]),
            "degreeOverChord": _degree_over_chord(((tuning[s - 1] + f) - e["activeChord"]["rootPc"]) % 12, e["activeChord"]["quality"]),
        }
        for e, (s, f) in zip(preview_slice, v3_sf)
    ]

    # 4. Chromatic enclosure embellishment on target final note
    target_e = preview_slice[-1]
    enc_midis = [e["midi"] for e in preview_slice[:-1]] + [target_e["midi"] + 1, target_e["midi"] - 1, target_e["midi"]]
    v4_sf = optimize_fingering_viterbi([{"midi": m} for m in enc_midis], tuning=tuning)
    v4_prev = [
        {
            "string": s, "fret": f, "midi": tuning[s - 1] + f,
            "noteName": _spell_note_in_context(tuning[s - 1] + f, key_root_pc, key_scale_id, target_e["activeChord"], target_e["midi"]),
            "degreeOverChord": _degree_over_chord(((tuning[s - 1] + f) - target_e["activeChord"]["rootPc"]) % 12, target_e["activeChord"]["quality"]),
        }
        for (s, f) in v4_sf
    ]

    cur_rspec = _get_root_spec(key_root_pc, is_min)
    return [
        {
            "id": "var_iv_transpose",
            "title": f"Transposição para o IV Grau ({v1_rspec['name']}{suf})",
            "descriptionPt": f"Desloca toda a frase +5 semitons mantendo as relações intervalares em {v1_rspec['name']}{suf}.",
            "targetKeyName": f"{v1_rspec['name']} {'Menor' if is_min else 'Maior'}",
            "eventsPreview": v1_prev,
        },
        {
            "id": "var_high_register",
            "title": "Região Aguda (Casas 12–17)",
            "descriptionPt": "Mesmas alturas remapeadas via Viterbi para a região aguda do braço, favorecendo bends e vibratos amplos.",
            "targetKeyName": f"{cur_rspec['name']} {'Menor' if is_min else 'Maior'}",
            "eventsPreview": v2_prev,
        },
        {
            "id": "var_modal_mutation",
            "title": f"Mutação Modal ({SCALES_CATALOG[alt_sid]['name']})",
            "descriptionPt": f"Adapta os graus característicos da frase para {SCALES_CATALOG[alt_sid]['name']}.",
            "targetKeyName": f"{cur_rspec['name']} {SCALES_CATALOG[alt_sid]['name']}",
            "eventsPreview": v3_prev,
        },
        {
            "id": "var_enclosure",
            "title": f"Enclosure Cromático na Nota-Alvo ({target_e['noteName']})",
            "descriptionPt": f"Insere cercamento cromático (+1 / -1 semitom) resolvendo magneticamente em {target_e['noteName']}.",
            "targetKeyName": f"{cur_rspec['name']} {'Menor' if is_min else 'Maior'}",
            "eventsPreview": v4_prev,
        },
    ]


# =============================================================================
# MAIN ANALYZER ENTRY POINT
# =============================================================================
def analyze_solo(parsed_solo, chords_override=None, chords_text=None, key_hint=None, bpm_override=None):
    score = copy.deepcopy(parsed_solo)
    bpm = max(30, min(300, int(round(float(bpm_override or score.get("bpm") or 110)))))
    tuning = _normalize_tuning_midis(score.get("tuning"))
    measures = score.get("measures") or []
    ts_str = str(score.get("timeSignature") or (measures[0]["timeSignature"] if measures else "4/4"))
    ts_num, ts_den = _parse_ts(ts_str)
    beats_per_bar = float(Fraction(ts_num, ts_den) * 4)

    # Flatten every parsed note into raw events first (preserving 100% of notes, merging tied continuations)
    raw_events = []
    t_cursor = 0.0
    last_event_by_string = {}
    for m in measures:
        m_num = int(m.get("number") or 1)
        m_bpm = max(30, min(300, int(bpm_override or m.get("bpm") or bpm)))
        sec_per_whole = 4.0 * (60.0 / m_bpm)
        beat_in_bar = 1.0
        for b in (m.get("beats") or []):
            dur_str = str(b.get("dur") or "8")
            dotted = bool(b.get("dotted", False))
            tuplet = b.get("tuplet")
            frac = _beat_duration_fraction(dur_str, dotted, tuplet)
            calc_dur = float(frac) * sec_per_whole
            b_start = float(b["startSec"]) if b.get("startSec") is not None else t_cursor
            b_dur = float(b["durSec"]) if (b.get("durSec") is not None and float(b.get("durSec") or 0) > 0) else calc_dur
            notes = b.get("notes") or []

            if b.get("isRest") or not notes:
                raw_events.append({
                    "index": len(raw_events),
                    "measure": m_num,
                    "beatInBar": round(beat_in_bar, 3),
                    "startSec": round(b_start, 4),
                    "durSec": round(b_dur, 4),
                    "dur": dur_str,
                    "dotted": dotted,
                    "tuplet": tuplet,
                    "string": 1,
                    "fret": 0,
                    "midi": tuning[0],
                    "technique": "",
                    "isRest": True,
                })
            else:
                for n in notes:
                    s_num = max(1, min(6, int(n.get("string") or 1)))
                    fret = max(0, min(24, int(n.get("fret") or 0)))
                    midi = int(n.get("midi") or (tuning[s_num - 1] + fret))
                    if n.get("tie") and s_num in last_event_by_string and last_event_by_string[s_num]["midi"] == midi:
                        prev_ev = last_event_by_string[s_num]
                        prev_ev["durSec"] = round(prev_ev["durSec"] + b_dur, 4)
                        continue
                    ev_obj = {
                        "index": len(raw_events),
                        "measure": m_num,
                        "beatInBar": round(beat_in_bar, 3),
                        "startSec": round(b_start, 4),
                        "durSec": round(b_dur, 4),
                        "dur": dur_str,
                        "dotted": dotted,
                        "tuplet": tuplet,
                        "string": s_num,
                        "fret": fret,
                        "midi": midi,
                        "technique": str(n.get("technique") or ""),
                        "isRest": False,
                    }
                    raw_events.append(ev_obj)
                    last_event_by_string[s_num] = ev_obj

            t_cursor = b_start + b_dur
            beat_in_bar += float(frac) * 4.0

    # Resolve chords from priority sources
    total_bars = max([m.get("number", 1) for m in measures] or [1])
    chords_list = []
    if chords_override and isinstance(chords_override, list):
        for ci, c in enumerate(chords_override):
            if isinstance(c, dict) and c.get("symbol"):
                info = parse_chord_symbol(c["symbol"])
                chords_list.append({
                    "bar": int(c.get("bar") or (ci + 1)),
                    "beatStart": float(c.get("beatStart") or 1.0),
                    "startSec": c.get("startSec"),
                    "endSec": c.get("endSec"),
                    **info,
                })
    elif chords_text and str(chords_text).strip():
        chords_list = parse_chords_text(chords_text, total_bars=total_bars, beats_per_bar=beats_per_bar)
    elif score.get("chords"):
        for c in score["chords"]:
            if c.get("symbol"):
                info = parse_chord_symbol(c["symbol"])
                chords_list.append({
                    "bar": int(c.get("bar") or 1),
                    "beatStart": float(c.get("beatStart") or 1.0),
                    "startSec": c.get("startSec"),
                    "endSec": c.get("endSec"),
                    **info,
                })

    # Resolve key
    hint_parsed = _parse_key_hint(key_hint or score.get("keyHint"))
    if hint_parsed:
        key_root_pc, key_scale_id = hint_parsed
    else:
        key_root_pc, key_scale_id = _infer_key_from_data(raw_events, chords_list)

    key_scale_id = resolve_scale_id(key_scale_id)
    if not chords_list:
        chords_list = _infer_chords_from_notes(raw_events, total_bars, key_root_pc, key_scale_id)

    for ch in chords_list:
        ch["roman"] = _roman_for_chord(ch["rootPc"], ch["quality"], key_root_pc)
        ch["harmonicOrigin"] = _classify_chord_origin(ch, key_root_pc, key_scale_id)
    chords_list = _attach_chord_timings(chords_list, measures, bpm)

    # Populate event fields before multi-pass classification
    note_only = [i for i, e in enumerate(raw_events) if not e["isRest"]]
    next_midi_map = {}
    for pos, idx in enumerate(note_only):
        if pos + 1 < len(note_only):
            next_midi_map[idx] = raw_events[note_only[pos + 1]]["midi"]

    for ev in raw_events:
        ch = _find_active_chord(ev, chords_list)
        ev["activeChord"] = {
            "symbol": ch["symbol"],
            "rootPc": ch["rootPc"],
            "quality": ch["quality"],
            "roman": ch["roman"],
            "chordPcs": ch["chordPcs"],
            "harmonicOrigin": ch.get("harmonicOrigin"),
        }
        if ev["isRest"]:
            ev["noteName"] = "—"
            ev["octave"] = 0
            ev["semitonesFromChordRoot"] = 0
            ev["degreeOverChord"] = "—"
            ev["degreeOverKey"] = "—"
            ev["harmonicFunction"] = "passing_tone"
            ev["functionReasonPt"] = "Pausa rítmica estrutural separando motivos."
            ev["inferredContext"] = {
                "scaleId": key_scale_id,
                "scaleName": SCALES_CATALOG[key_scale_id]["name"],
                "arpeggioTag": f"Arpejo {ch['symbol']}",
                "dnaTag": "Fraseado",
            }
            ev["phraseId"] = 1
        else:
            semi_ch = (ev["midi"] - ch["rootPc"]) % 12
            semi_key = (ev["midi"] - key_root_pc) % 12
            ev["noteName"] = _spell_note_in_context(
                ev["midi"], key_root_pc, key_scale_id, ch, next_midi=next_midi_map.get(ev["index"])
            )
            ev["octave"] = ev["midi"] // 12 - 1
            ev["semitonesFromChordRoot"] = semi_ch
            ev["degreeOverChord"] = _degree_over_chord(semi_ch, ch["quality"])
            ev["degreeOverKey"] = _DEGREE_KEY_LABELS[semi_key]
            ev["harmonicFunction"] = "tension"
            ev["functionReasonPt"] = ""
            ev["inferredContext"] = {
                "scaleId": key_scale_id,
                "scaleName": SCALES_CATALOG[key_scale_id]["name"],
                "arpeggioTag": f"Arpejo {ch['symbol']}",
                "dnaTag": "Fraseado",
            }
            ev["phraseId"] = 1

    _classify_events(raw_events, key_root_pc, key_scale_id)
    _annotate_double_stops(raw_events)
    phrases = _segment_phrases_and_context(raw_events, key_root_pc, key_scale_id, bpm, sections=score.get("sections"))

    is_min = SCALES_CATALOG[key_scale_id]["isMinor"]
    krspec = _get_root_spec(key_root_pc, is_min)
    vl_by_bar = _compute_voice_leading(chords_list, raw_events)

    # Build rich harmonic summary per bar (chord origin, upper-structure overlay, double-stops, voice leading)
    bar_summaries = []
    for b_num in range(1, total_bars + 1):
        b_evs = [e for e in raw_events if e["measure"] == b_num and not e["isRest"]]
        b_ch = next((c for c in chords_list if int(c["bar"]) == b_num), chords_list[0] if chords_list else None)
        upper_str = _detect_upper_structure(b_evs, b_ch, prefer_flats=krspec["preferFlats"]) if b_evs and b_ch else ""
        ds_labels = list(dict.fromkeys(e["doubleStopLabel"] for e in b_evs if e.get("doubleStopLabel")))
        bar_summaries.append({
            "bar": b_num,
            "chordSymbol": b_ch["symbol"] if b_ch else "—",
            "roman": b_ch["roman"] if b_ch else "—",
            "harmonicOrigin": b_ch.get("harmonicOrigin") if b_ch else None,
            "upperStructure": upper_str,
            "voiceLeadingToNext": vl_by_bar.get(b_num, ""),
            "doubleStops": ds_labels,
            "scaleName": b_evs[0]["inferredContext"]["scaleName"] if b_evs else SCALES_CATALOG[key_scale_id]["name"],
        })

    bar_sum_map = {bs["bar"]: bs for bs in bar_summaries}
    for ph in phrases:
        ph_uppers = [bar_sum_map[b]["upperStructure"] for b in range(ph["startBar"], ph["endBar"] + 1) if b in bar_sum_map and bar_sum_map[b]["upperStructure"]]
        ph_vls = [bar_sum_map[b]["voiceLeadingToNext"] for b in range(ph["startBar"], ph["endBar"] + 1) if b in bar_sum_map and bar_sum_map[b]["voiceLeadingToNext"]]
        ph["upperStructure"] = ph_uppers[0] if ph_uppers else ""
        ph["voiceLeadingPt"] = ph_vls[0] if ph_vls else ""

    non_rest_events = [e for e in raw_events if not e["isRest"]]
    total_notes = len(non_rest_events)
    ct_count = sum(1 for e in non_rest_events if e["harmonicFunction"].startswith("chord_tone_"))
    chr_count = sum(1 for e in non_rest_events if e["harmonicFunction"] in ("chromatic_approach", "enclosure", "blue_note"))
    tens_count = max(0, total_notes - ct_count - chr_count)

    if total_notes > 0:
        ct_pct = round(100.0 * ct_count / total_notes, 1)
        chr_pct = round(100.0 * chr_count / total_notes, 1)
        tens_pct = round(max(0.0, 100.0 - ct_pct - chr_pct), 1)
    else:
        ct_pct = tens_pct = chr_pct = 0.0

    dna_counts = {}
    for p in phrases:
        dna_counts[p["dnaPattern"]] = dna_counts.get(p["dnaPattern"], 0) + 1
    dominant_dna = max(dna_counts.items(), key=lambda kv: kv[1])[0] if dna_counts else "Fraseado Melódico"

    key_name = f"{krspec['name']} {SCALES_CATALOG[key_scale_id]['name']}"
    variations = _build_variations(score, raw_events, key_root_pc, key_scale_id, tuning)

    # Strip internal chordPcs helper from event.activeChord after variations are built
    for ev in raw_events:
        ev["activeChord"].pop("chordPcs", None)

    return {
        "ok": True,
        "title": str(score.get("title") or "Solo Analisado"),
        "artist": str(score.get("artist") or ""),
        "sourceFormat": str(score.get("sourceFormat") or "ascii_tab"),
        "bpm": bpm,
        "timeSignature": ts_str,
        "tuning": tuning,
        "tracks": score.get("tracks") or [],
        "selectedTrackIndex": int(score.get("selectedTrackIndex") or 0),
        "companionChordsUsed": bool(score.get("companionChordsUsed", False)),
        "sections": score.get("sections") or [],
        "keyRootPc": key_root_pc,
        "keyName": key_name,
        "keyScaleId": key_scale_id,
        "chords": chords_list,
        "barSummaries": bar_summaries,
        "phrases": phrases,
        "events": raw_events,
        "variations": variations,
        "stats": {
            "totalNotes": total_notes,
            "totalMeasures": total_bars,
            "totalPhrases": len(phrases),
            "chordTonePct": ct_pct,
            "tensionPct": tens_pct,
            "chromaticPct": chr_pct,
            "dominantDna": dominant_dna,
        },
    }


# =============================================================================
# 12-KEY TRANSPOSITION
# =============================================================================
def transpose_solo_score(score_or_payload, target_root_pc, shift_position=True):
    payload = copy.deepcopy(score_or_payload)
    if isinstance(payload, dict) and isinstance(payload.get("score"), dict):
        payload = payload["score"]

    target_pc = int(target_root_pc) % 12
    old_root_pc = int(payload.get("keyRootPc") or 0) % 12
    scale_id = resolve_scale_id(payload.get("keyScaleId") or "minor")
    is_min = SCALES_CATALOG[scale_id]["isMinor"]
    tuning = _normalize_tuning_midis(payload.get("tuning"))

    delta = ((target_pc - old_root_pc + 6) % 12) - 6  # -6 .. +5

    # Convert analyzed SoloScore (events[]) or ParsedSoloScore (measures[]) to canonical ParsedSoloScore
    if isinstance(payload.get("events"), list) and payload["events"] and "measures" not in payload:
        parsed = parse_json_score(payload, title=payload.get("title") or "Solo Transposto", bpm_override=payload.get("bpm"))
    else:
        parsed = payload

    # Transpose chord track
    target_rspec = _get_root_spec(target_pc, is_min)
    new_chords = []
    for ch in (parsed.get("chords") or []):
        info = parse_chord_symbol(ch["symbol"])
        new_rpc = (info["rootPc"] + delta) % 12
        new_sym = _format_chord_symbol(new_rpc, info["quality"], prefer_flats=target_rspec["preferFlats"])
        new_chords.append({
            "bar": ch.get("bar", 1),
            "beatStart": ch.get("beatStart", 1.0),
            "startSec": ch.get("startSec"),
            "endSec": ch.get("endSec"),
            "symbol": new_sym,
        })
    parsed["chords"] = new_chords

    # Collect notes to transpose
    flat_notes = []
    for m in (parsed.get("measures") or []):
        for b in (m.get("beats") or []):
            if b.get("chord"):
                b_info = parse_chord_symbol(b["chord"])
                b["chord"] = _format_chord_symbol((b_info["rootPc"] + delta) % 12, b_info["quality"], prefer_flats=target_rspec["preferFlats"])
            if b.get("isRest"):
                continue
            for n in (b.get("notes") or []):
                old_midi = int(n.get("midi") or (tuning[int(n.get("string", 1)) - 1] + int(n.get("fret", 0))))
                new_midi = old_midi + delta
                while new_midi < tuning[5]:
                    new_midi += 12
                while new_midi > tuning[0] + 24:
                    new_midi -= 12
                flat_notes.append((n, new_midi))

    if flat_notes:
        v_mapped = optimize_fingering_viterbi(
            [{"midi": nm, "is_legato": bool(n.get("hammerPull"))} for n, nm in flat_notes],
            tuning=tuning,
        )
        for (n, new_midi), (vs, vf) in zip(flat_notes, v_mapped):
            old_s = max(1, min(6, int(n.get("string") or 1)))
            old_f = max(0, min(24, int(n.get("fret") or 0)))
            cand_f = old_f + delta
            if shift_position and old_f > 0 and 0 <= cand_f <= 24 and (tuning[old_s - 1] + cand_f) == new_midi:
                n["string"] = old_s
                n["fret"] = cand_f
                n["midi"] = new_midi
            else:
                n["string"] = vs
                n["fret"] = vf
                n["midi"] = tuning[vs - 1] + vf

    key_hint_str = f"{target_rspec['name']} {scale_id}"
    return analyze_solo(parsed, key_hint=key_hint_str, bpm_override=parsed.get("bpm"))


# =============================================================================
# BUILT-IN DEMO SOLOS (4 RICH DNA SAMPLES)
# =============================================================================
def get_built_in_samples():
    return [
        {
            "id": "kiko_neoclassical_am",
            "title": "Etude Neoclássico em Lá Menor (Pedal Point)",
            "artistStyle": "Neoclássico / Power Metal",
            "dnaTag": "Pedal Point & Menor Harmônica",
            "bpm": 124,
            "keyHint": "A harmonic_min",
            "chordsText": "Am | F | Dm | E7",
            "format": "ascii_tab",
            "contentText": (
                "BPM=124 4/4\n"
                "Am                      F                       Dm                      E7\n"
                "e|-5-12-5-10-5-8-5-7---|-5-13-5-12-5-10-5-8----|-10p5---6h10-13p10-----|-12-10-8-7-10-8-7-4--|\n"
                "B|---------------------|-----------------------|------6------------10--|-------------------5-|\n"
                "G|---------------------|-----------------------|-----------------------|---------------------|\n"
                "D|---------------------|-----------------------|-----------------------|---------------------|\n"
                "A|---------------------|-----------------------|-----------------------|---------------------|\n"
                "E|---------------------|-----------------------|-----------------------|---------------------|\n"
            ),
        },
        {
            "id": "synyster_fusion_251",
            "title": "Cadência II–V–I com Enclosures & Dim7 (Dó Maior)",
            "artistStyle": "Bebop / Fusion Moderno",
            "dnaTag": "Enclosures Cromáticos & Dim7 Simétrico",
            "bpm": 108,
            "keyHint": "C major",
            "chordsText": "Dm7 | G7 | Cmaj7 | A7b9",
            "format": "ascii_tab",
            "contentText": (
                "BPM=108 4/4\n"
                "Dm7                  G7                   Cmaj7                A7b9\n"
                "e|------------------|--------------------|--------------------|--------------------|\n"
                "B|---6-5-8-6--------|-6-4-5---8-7-6-5----|-5~-----------------|-------8-11-14-17~--|\n"
                "G|-7---------7-5----|-------7---------7--|---5-4-6-5----------|---6-9--------------|\n"
                "D|------------------|--------------------|-----------7-5------|-7------------------|\n"
                "A|------------------|--------------------|--------------------|--------------------|\n"
                "E|------------------|--------------------|--------------------|--------------------|\n"
            ),
        },
        {
            "id": "eric_johnson_pentatonic",
            "title": "Pentatônica Blues-Rock & Blue Note (G7)",
            "artistStyle": "Blues-Rock / Fusion",
            "dnaTag": "Pentatônica & String Skipping",
            "bpm": 112,
            "keyHint": "G blues_minor",
            "chordsText": "G7 | C7 | G7 | D7",
            "format": "ascii_tab",
            "contentText": (
                "BPM=112 4/4\n"
                "G7                   C7                   G7                   D7\n"
                "e|---6-3------------|-8-6----------------|--------------------|--------------------|\n"
                "B|-6-----6-3--------|-----8-5-6b8--------|-6-3----------------|--------------------|\n"
                "G|-----------6-5-3--|-------------5------|-----6-5-3----------|---7b9r7-5-7~-------|\n"
                "D|------------------|---------------5----|-----------5-3-5----|-7------------------|\n"
                "A|------------------|--------------------|--------------------|--------------------|\n"
                "E|------------------|--------------------|--------------------|--------------------|\n"
            ),
        },
        {
            "id": "jeff_beck_vocal",
            "title": "Fraseado Vocal com Bends & Pre-Bends (Em Dórico)",
            "artistStyle": "Fusion Lírico",
            "dnaTag": "Pre-Bends, Bends & Vibrato Lírico",
            "bpm": 88,
            "keyHint": "E dorian",
            "chordsText": "Em7 | A7 | Cmaj7 | B7",
            "format": "ascii_tab",
            "contentText": (
                "BPM=88 4/4\n"
                "Em7                  A7                   Cmaj7                B7\n"
                "e|------------------|--------------------|--------------------|--------------------|\n"
                "B|-12b14~---12-10---|-pb10r8---10~-------|-12-13-12-10-8~-----|-10-8-7-8/12~-------|\n"
                "G|------------------|--------9-----------|--------------------|--------------------|\n"
                "D|------------------|--------------------|--------------------|--------------------|\n"
                "A|------------------|--------------------|--------------------|--------------------|\n"
                "E|------------------|--------------------|--------------------|--------------------|\n"
            ),
        },
    ]


def get_solo_samples():
    return get_built_in_samples()
