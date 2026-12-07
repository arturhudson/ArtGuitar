r"""
ArtGuitar — Guitar Pro 8 Native Desktop Bridge
Launches GuitarPro.exe with local .gp/.gpx/.gp5 files and exports internal
beats (scales, arpeggios, mixed arpeggios, Academy exercises, licks) to valid
MusicXML with exact string/fret technical notation and custom tunings!
"""
import os
import subprocess
import time
from xml.sax.saxutils import escape
from .database import APP_DIR, get_setting
from .pdf_tab_converter import (
    compile_score_to_gp5,
    compile_score_to_gp5_bytes,
    normalize_beats_to_score,
)

EXPORT_DIR = os.path.join(APP_DIR, "Exports_GuitarPro")
os.makedirs(EXPORT_DIR, exist_ok=True)

CANDIDATE_GP_PATHS = [
    r"C:\Program Files\Arobas Music\Guitar Pro 8\GuitarPro.exe",
    r"C:\Program Files\Arobas Music\Guitar Pro 7\GuitarPro7.exe",
    r"C:\Program Files (x86)\Arobas Music\Guitar Pro 8\GuitarPro.exe",
    r"C:\Program Files (x86)\Arobas Music\Guitar Pro 7\GuitarPro7.exe",
]

NOTE_STEPS = [
    ("C", 0), ("C", 1), ("D", 0), ("D", 1), ("E", 0), ("F", 0),
    ("F", 1), ("G", 0), ("G", 1), ("A", 0), ("A", 1), ("B", 0),
]
STD_STR_MIDIS = [64, 59, 55, 50, 45, 40]  # string 1 (high e) .. string 6 (low E)


def find_guitar_pro_exe(db_path=None):
    try:
        configured = get_setting("guitar_pro_path", "", db_path=db_path)
    except Exception:
        configured = ""
    if configured and os.path.exists(configured):
        return configured
    for p in CANDIDATE_GP_PATHS:
        if os.path.exists(p):
            return p
    return ""


def open_in_guitar_pro(filepath, db_path=None):
    if not filepath or not os.path.exists(filepath):
        return {"ok": False, "error": f"Arquivo não encontrado: {filepath}"}
    gp_exe = find_guitar_pro_exe(db_path=db_path)
    try:
        if gp_exe:
            subprocess.Popen([gp_exe, filepath], close_fds=True)
            return {"ok": True, "launched": gp_exe, "file": filepath}
        os.startfile(filepath)
        return {"ok": True, "launched": "Windows Padrão", "file": filepath}
    except Exception as e:
        return {"ok": False, "error": str(e)}


def build_musicxml(title, bpm, beats, tuning_midis=None):
    str_midis = list(tuning_midis) if (tuning_midis and len(tuning_midis) == 6) else list(STD_STR_MIDIS)
    divisions = 4
    dur_map = {"16": 1, "8": 2, "4": 4, "2": 8, "1": 16}
    type_map = {"16": "16th", "8": "eighth", "4": "quarter", "2": "half", "1": "whole"}

    # MusicXML staff-tuning line 1 = lowest string (6th) .. line 6 = highest (1st)
    tuning_xml = []
    for line_idx, m in enumerate(reversed(str_midis), start=1):
        step, alter = NOTE_STEPS[int(m) % 12]
        octv = int(m) // 12 - 1
        alt_tag = f"<tuning-alter>{alter}</tuning-alter>" if alter else ""
        tuning_xml.append(
            f'          <staff-tuning line="{line_idx}"><tuning-step>{step}</tuning-step>{alt_tag}<tuning-octave>{octv}</tuning-octave></staff-tuning>'
        )

    measures = []
    cur_notes = []
    cur_div = 0
    mnum = 1

    def flush():
        nonlocal cur_notes, cur_div, mnum
        if not cur_notes:
            return
        attrs = ""
        if mnum == 1:
            attrs = (
                f"\n      <attributes>\n"
                f"        <divisions>{divisions}</divisions>\n"
                f"        <key><fifths>0</fifths></key>\n"
                f"        <time><beats>4</beats><beat-type>4</beat-type></time>\n"
                f"        <clef><sign>TAB</sign><line>5</line></clef>\n"
                f"        <staff-details>\n"
                f"          <staff-lines>6</staff-lines>\n"
                + "\n".join(tuning_xml)
                + "\n        </staff-details>\n"
                f"      </attributes>\n"
                f"      <direction placement=\"above\">\n"
                f"        <direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>{int(bpm or 100)}</per-minute></metronome></direction-type>\n"
                f"        <sound tempo=\"{int(bpm or 100)}\"/>\n"
                f"      </direction>"
            )
        measures.append(f'    <measure number="{mnum}">{attrs}\n' + "\n".join(cur_notes) + "\n    </measure>")
        cur_notes = []
        cur_div = 0
        mnum += 1

    for b in (beats or []):
        d_str = str(b.get("dur", "8")).replace(".", "")
        d_val = dur_map.get(d_str, 2)
        t_val = type_map.get(d_str, "eighth")
        notes = b.get("notes") or []

        if cur_div + d_val > 16 and cur_notes:
            flush()

        if not notes:
            cur_notes.append(f"      <note><rest/><duration>{d_val}</duration><type>{t_val}</type></note>")
        else:
            for ni, n in enumerate(notes):
                s = max(1, min(6, int(n.get("s", 1))))
                f = max(0, min(24, int(n.get("f", 0))))
                midi = int(str_midis[s - 1]) + f
                step, alter = NOTE_STEPS[midi % 12]
                octv = midi // 12 - 1
                chord_tag = "<chord/>" if ni > 0 else ""
                alt_tag = f"<alter>{alter}</alter>" if alter else ""
                cur_notes.append(
                    f"      <note>{chord_tag}<pitch><step>{step}</step>{alt_tag}<octave>{octv}</octave></pitch>"
                    f"<duration>{d_val}</duration><type>{t_val}</type>"
                    f"<notations><technical><string>{s}</string><fret>{f}</fret></technical></notations></note>"
                )
        cur_div += d_val

    flush()
    if not measures:
        measures.append('    <measure number="1"><note><rest/><duration>16</duration><type>whole</type></note></measure>')

    safe_t = escape(str(title or "ArtGuitar"))
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n'
        '<score-partwise version="3.1">\n'
        f'  <work><work-title>{safe_t}</work-title></work>\n'
        '  <part-list><score-part id="P1"><part-name>Electric Guitar</part-name></score-part></part-list>\n'
        '  <part id="P1">\n'
        + "\n".join(measures)
        + "\n  </part>\n</score-partwise>\n"
    )


def export_beats_to_musicxml_and_open(title, bpm, beats, tuning_midis=None, launch_gp=True):
    safe_name = "".join(c if c.isalnum() or c in " -_" else "_" for c in (title or "Estudo")).strip()[:60]
    out_path = os.path.join(EXPORT_DIR, f"{safe_name}_{int(time.time())}.musicxml")
    xml_str = build_musicxml(title, bpm, beats, tuning_midis=tuning_midis)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(xml_str)
    if launch_gp:
        res = open_in_guitar_pro(out_path)
        res["path"] = out_path
        return res
    return {"ok": True, "path": out_path}
