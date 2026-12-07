import base64
import io
import json
import os
import pathlib
import sqlite3
import struct
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
import zipfile
from http.server import ThreadingHTTPServer

import guitarpro
import guitarpro.models as gm
import numpy as np
import soundfile as sf

from backend.database import get_conn, init_db, save_progress
from backend.guitarpro_bridge import compile_score_to_gp5_bytes, normalize_beats_to_score
from backend.pdf_tab_converter import compile_score_to_gp5, sanitize_and_validate_score
from backend.server import AtelierHandler
from backend.solo_analyzer import (
    analyze_solo,
    get_built_in_samples,
    transpose_solo_score,
)
from backend.solo_parsers import (
    SoloParseError,
    detect_solo_format,
    optimize_fingering_viterbi,
    parse_solo,
)


def _encode_vlq(val: int) -> bytes:
    parts = [val & 0x7F]
    val >>= 7
    while val:
        parts.append((val & 0x7F) | 0x80)
        val >>= 7
    return bytes(reversed(parts))


def _build_synthetic_bcfz_gpx(gpif_xml: str) -> bytes:
    """Builds a genuine BCFS + BCFZ-compressed .gpx binary container for testing."""
    gpif_bytes = gpif_xml.encode("utf-8")
    sec_size = 4096
    data_sectors = max(1, (len(gpif_bytes) + sec_size - 1) // sec_size)
    total_sectors = 2 + data_sectors
    bcfs = bytearray(total_sectors * sec_size)
    bcfs[0:4] = b"BCFS"

    # Sector 1: directory entry for score.gpif
    dir_off = sec_size
    struct.pack_into("<I", bcfs, dir_off, 2)
    name_b = b"score.gpif"
    bcfs[dir_off + 4 : dir_off + 4 + len(name_b)] = name_b
    struct.pack_into("<I", bcfs, dir_off + 0x8C, len(gpif_bytes))
    for i in range(data_sectors):
        sec_idx = 2 + i
        struct.pack_into("<I", bcfs, dir_off + 0x94 + i * 4, sec_idx)
        chunk = gpif_bytes[i * sec_size : (i + 1) * sec_size]
        bcfs[sec_idx * sec_size : sec_idx * sec_size + len(chunk)] = chunk

    # Encode bcfs bytes using BCFZ literal blocks (flag=0, 2-bit reversed length=3, 3 raw bytes)
    bits = []
    pos = 0
    while pos < len(bcfs):
        take = min(3, len(bcfs) - pos)
        bits.append(0)  # literal flag
        # reversed 2-bit length
        bits.append(take & 1)
        bits.append((take >> 1) & 1)
        for b in bcfs[pos : pos + take]:
            for sh in range(7, -1, -1):
                bits.append((b >> sh) & 1)
        pos += take

    while len(bits) % 8 != 0:
        bits.append(0)
    packed = bytearray()
    for i in range(0, len(bits), 8):
        byte_val = 0
        for j in range(8):
            byte_val = (byte_val << 1) | bits[i + j]
        packed.append(byte_val)

    return b"BCFZ" + struct.pack("<I", len(bcfs)) + bytes(packed)


class SoloDeconstructorTestSuite(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp.name, "test_solo.db")
        init_db(self.db_path)

    def tearDown(self):
        self.tmp.cleanup()

    # 1. ASCII / Pasted TAB (multi-system, double-digits, techniques, rests, chords, P.M.)
    def test_ascii_tab_multisystem_techniques_and_double_digits(self):
        tab_text = (
            "BPM=120 4/4\n"
            "Am                    F\n"
            "P.M.-------\n"
            "e|---10h12p10-13/15\\13-|-17b19r17~---<12>---|\n"
            "B|-x-------------------|---------------------|\n"
            "G|---------------------|-14--------r---------|\n"
            "D|---------------------|---------------------|\n"
            "A|---------------------|-------------T12-----|\n"
            "E|-5-------------------|---------------------|\n\n"
            "G                     E7\n"
            "e|-15-13-12-10---------|---------------------|\n"
            "B|-------------13-12---|-pb10r8---(9)---9~---|\n"
            "G|---------------------|---------------------|\n"
            "D|---------------------|---------------------|\n"
            "A|---------------------|---------------------|\n"
            "E|---------------------|---------------------|\n"
        )
        parsed = parse_solo(format_hint="ascii_tab", content_text=tab_text)
        self.assertEqual(parsed["sourceFormat"], "ascii_tab")
        self.assertEqual(parsed["bpm"], 120)
        self.assertEqual(len(parsed["measures"]), 4)

        analyzed = analyze_solo(parsed)
        self.assertTrue(analyzed["ok"])
        events = analyzed["events"]
        non_rest = [e for e in events if not e["isRest"]]
        self.assertEqual(analyzed["stats"]["totalNotes"], len(non_rest))

        frets = [e["fret"] for e in non_rest]
        for expected_fret in (10, 12, 13, 15, 17, 14):
            self.assertIn(expected_fret, frets)
        # Ensure '12' was NOT split into 1 and 2
        self.assertNotIn(1, frets)

        techs = {e["technique"] for e in non_rest}
        self.assertIn("hammer_on", techs)
        self.assertIn("pull_off", techs)
        self.assertIn("slide_up", techs)
        self.assertIn("slide_down", techs)
        self.assertIn("bend_release", techs)
        self.assertIn("harmonic_natural", techs)
        self.assertIn("tapping", techs)
        self.assertIn("prebend_release", techs)
        self.assertIn("ghost_note", techs)
        self.assertIn("dead_note", techs)
        self.assertTrue(any(e["isRest"] for e in events))

        chord_syms = [c["symbol"] for c in analyzed["chords"]]
        self.assertEqual(chord_syms[:4], ["Am", "F", "G", "E7"])

    # 2. .gp5 / .gp3 roundtrip + ties + capo + effects
    def test_gp5_and_gp3_roundtrip_ties_capo_and_effects(self):
        raw_score = {
            "title": "GP5 Solo Roundtrip",
            "bpm": 132,
            "tuning": ["E4", "B3", "G3", "D3", "A2", "E2"],
            "measures": [
                {
                    "number": 1,
                    "timeSignature": "4/4",
                    "beats": [
                        {
                            "duration": "4", "chord": "Am7", "palmMute": True,
                            "notes": [{"string": 1, "fret": 5, "hammerPull": True}],
                        },
                        {
                            "duration": "4",
                            "notes": [{"string": 1, "fret": 8, "vibrato": True}],
                        },
                        {
                            "duration": "4",
                            "notes": [{"string": 2, "fret": 10, "bend": {"type": "bend", "quarterTones": 4}}],
                        },
                        {
                            "duration": "4",
                            "notes": [{"string": 2, "fret": 0, "tie": True}],  # GP tie holding fret 10!
                        },
                    ],
                }
            ],
        }
        clean_score, _, _ = sanitize_and_validate_score(raw_score)
        gp5_bytes = compile_score_to_gp5_bytes(clean_score)
        self.assertTrue(gp5_bytes.startswith(b"\x18FICHIER GUITAR PRO v5"))

        parsed = parse_solo(format_hint="auto", raw_bytes=gp5_bytes, filename="etude.gp5")
        self.assertEqual(parsed["sourceFormat"], "gp5")
        self.assertEqual(parsed["bpm"], 132)
        notes = [n for b in parsed["measures"][0]["beats"] for n in b["notes"]]
        self.assertEqual(len(notes), 4)
        self.assertEqual(notes[1]["technique"], "hammer_on")
        self.assertEqual(notes[2]["technique"], "bend")
        # Tie with fret=0 resolved to previous fret 10 on string 2!
        self.assertEqual(notes[3]["fret"], 10)
        self.assertTrue(notes[3]["tie"])
        self.assertEqual(parsed["chords"][0]["symbol"], "Am7")

        # Also test track.offset (capo=2) and GP3 write/parse
        song = guitarpro.parse(io.BytesIO(gp5_bytes))
        song.tracks[0].offset = 2
        buf_gp3 = io.BytesIO()
        guitarpro.write(song, buf_gp3, version=(3, 0, 0))
        parsed_gp3 = parse_solo(format_hint="auto", raw_bytes=buf_gp3.getvalue(), filename="capo_test.gp3")
        self.assertEqual(parsed_gp3["sourceFormat"], "gp3")
        # String 1 fret 5 + capo 2 = E4(64) + 5 + 2 = 71 (B4)
        self.assertEqual(parsed_gp3["measures"][0]["beats"][0]["notes"][0]["midi"], 71)

    # 3. .gp ZIP score.gpif + .gpx BCFZ/BCFS container + fallback
    def test_gp7_zip_and_gpx_container_and_fallback(self):
        gpif_xml = """<?xml version="1.0" encoding="utf-8"?>
<GPIF>
  <Score><Title>GP7 GPIF Test</Title></Score>
  <MasterTrack>
    <Automations>
      <Automation><Type>Tempo</Type><Bar>0</Bar><Value>128 2</Value></Automation>
    </Automations>
  </MasterTrack>
  <Tracks>
    <Track id="0">
      <Name>Lead Guitar</Name>
      <Properties>
        <Property name="Tuning"><Pitches>40 45 50 55 59 64</Pitches></Property>
      </Properties>
    </Track>
  </Tracks>
  <MasterBars>
    <MasterBar><Time>4/4</Time><Bars>0</Bars></MasterBar>
  </MasterBars>
  <Bars><Bar id="0"><Voices>0 -1 -1 -1</Voices></Bar></Bars>
  <Voices><Voice id="0"><Beats>0 1</Beats></Voice></Voices>
  <Beats>
    <Beat id="0"><Rhythm ref="r0"/><Chord>Em</Chord><Notes>0</Notes></Beat>
    <Beat id="1"><Rhythm ref="r0"/><Notes>1</Notes></Beat>
  </Beats>
  <Rhythms>
    <Rhythm id="r0"><NoteValue>Quarter</NoteValue><PrimaryTuplet num="3" den="2"/></Rhythm>
  </Rhythms>
  <Notes>
    <Note id="0">
      <Properties>
        <Property name="String"><String>0</String></Property>
        <Property name="Fret"><Fret>7</Fret></Property>
        <Property name="Slide"><Flags>1</Flags></Property>
      </Properties>
    </Note>
    <Note id="1">
      <Properties>
        <Property name="String"><String>5</String></Property>
        <Property name="Fret"><Fret>12</Fret></Property>
        <Property name="Bended"><Enable/></Property>
        <Property name="BendDestinationValue"><Float>100</Float></Property>
      </Properties>
    </Note>
  </Notes>
</GPIF>"""
        gp_buf = io.BytesIO()
        with zipfile.ZipFile(gp_buf, "w") as zf:
            zf.writestr("Content/score.gpif", gpif_xml)

        parsed_gp = parse_solo(format_hint="auto", raw_bytes=gp_buf.getvalue(), filename="solo.gp")
        self.assertEqual(parsed_gp["sourceFormat"], "gp")
        self.assertEqual(parsed_gp["bpm"], 128)
        self.assertEqual(parsed_gp["tuning"], [64, 59, 55, 50, 45, 40])
        b0_n = parsed_gp["measures"][0]["beats"][0]["notes"][0]
        b1_n = parsed_gp["measures"][0]["beats"][1]["notes"][0]
        # GP7 String=0 (lowest) -> s=6; String=5 (highest) -> s=1
        self.assertEqual((b0_n["string"], b0_n["fret"]), (6, 7))
        self.assertEqual((b1_n["string"], b1_n["fret"]), (1, 12))
        self.assertEqual(b1_n["technique"], "bend")
        self.assertEqual(parsed_gp["measures"][0]["beats"][0]["tuplet"], 3)

        # Now wrap same score.gpif in BCFZ + BCFS .gpx container
        gpx_bytes = _build_synthetic_bcfz_gpx(gpif_xml)
        parsed_gpx = parse_solo(format_hint="auto", raw_bytes=gpx_bytes, filename="solo.gpx")
        self.assertEqual(parsed_gpx["sourceFormat"], "gpx")
        self.assertEqual(parsed_gpx["measures"][0]["beats"][1]["notes"][0]["fret"], 12)

        # Corrupted .gpx raises clean SoloParseError
        with self.assertRaises(SoloParseError):
            parse_solo(format_hint="gpx", raw_bytes=b"BAD_GPX_BYTES", filename="bad.gpx")

    # 4. MusicXML & .mxl + Viterbi fallback
    def test_musicxml_and_mxl_with_harmony_and_viterbi_fallback(self):
        mxl_xml = """<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1" xmlns="http://www.musicxml.org/ns/musicxml">
  <work><work-title>MusicXML Etude</work-title></work>
  <part-list><score-part id="P1"><part-name>Guitar</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>4</divisions>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <staff-details>
          <staff-lines>6</staff-lines>
          <staff-tuning line="1"><tuning-step>E</tuning-step><tuning-octave>2</tuning-octave></staff-tuning>
          <staff-tuning line="2"><tuning-step>A</tuning-step><tuning-octave>2</tuning-octave></staff-tuning>
          <staff-tuning line="3"><tuning-step>D</tuning-step><tuning-octave>3</tuning-octave></staff-tuning>
          <staff-tuning line="4"><tuning-step>G</tuning-step><tuning-octave>3</tuning-octave></staff-tuning>
          <staff-tuning line="5"><tuning-step>B</tuning-step><tuning-octave>3</tuning-octave></staff-tuning>
          <staff-tuning line="6"><tuning-step>E</tuning-step><tuning-octave>4</tuning-octave></staff-tuning>
        </staff-details>
      </attributes>
      <direction><sound tempo="116"/></direction>
      <harmony><root><root-step>A</root-step></root><kind>minor</kind></harmony>
      <note><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration><type>quarter</type></note>
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><type>quarter</type></note>
      <note><pitch><step>E</step><octave>5</octave></pitch><duration>4</duration><type>quarter</type>
        <notations><technical><string>1</string><fret>12</fret><bend><bend-alter>2</bend-alter></bend></technical></notations>
      </note>
      <note><pitch><step>G</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><type>quarter</type>
        <notations><technical><hammer-on/></technical></notations>
      </note>
    </measure>
  </part>
</score-partwise>"""
        # Test plain MusicXML (with missing <technical> on notes 1,2,4 -> Viterbi synthesis!)
        parsed = parse_solo(format_hint="auto", content_text=mxl_xml)
        self.assertEqual(parsed["sourceFormat"], "musicxml")
        self.assertEqual(parsed["bpm"], 116)
        self.assertEqual(parsed["chords"][0]["symbol"], "Am")
        notes = [n for b in parsed["measures"][0]["beats"] for n in b["notes"]]
        self.assertEqual(len(notes), 4)
        self.assertEqual((notes[2]["string"], notes[2]["fret"]), (1, 12))
        self.assertEqual(notes[2]["technique"], "bend")
        # Notes 0,1,3 synthesized by Viterbi must produce exact MIDI pitches
        self.assertEqual(notes[0]["midi"], 69)
        self.assertEqual(notes[1]["midi"], 72)
        self.assertEqual(notes[3]["midi"], 68)
        for n in notes:
            self.assertTrue(1 <= n["string"] <= 6)
            self.assertTrue(0 <= n["fret"] <= 24)

        # Test .mxl ZIP container
        mxl_buf = io.BytesIO()
        with zipfile.ZipFile(mxl_buf, "w") as zf:
            zf.writestr("META-INF/container.xml", '<container><rootfiles><rootfile full-path="score.musicxml"/></rootfiles></container>')
            zf.writestr("score.musicxml", mxl_xml)
        parsed_mxl = parse_solo(format_hint="auto", raw_bytes=mxl_buf.getvalue(), filename="etude.mxl")
        self.assertEqual(parsed_mxl["sourceFormat"], "musicxml")
        self.assertEqual(len(parsed_mxl["measures"][0]["beats"]), 4)

    # 5. Pure-Python SMF MIDI + Viterbi ergonomics
    def test_midi_smf_parser_and_viterbi_ergonomics(self):
        tpq = 480
        # Track 0: Tempo 115 BPM + TimeSig 4/4
        us_per_q = round(60_000_000 / 115)
        t0 = (
            b"\x00\xFF\x51\x03" + us_per_q.to_bytes(3, "big")
            + b"\x00\xFF\x58\x04\x04\x02\x18\x08"
            + b"\x00\xFF\x2F\x00"
        )
        # Track 1: Drum channel 9 (must be ignored!)
        t1 = b"\x00\x99\x24\x64" + _encode_vlq(240) + b"\x89\x24\x00\x00\xFF\x2F\x00"
        # Track 2: Guitar Lead (A3=57, C4=60, E4=64, A4=69, E5=76) with running status
        t2_events = bytearray(b"\x00\xFF\x03\x0BLead Guitar")
        pitches = [57, 60, 64, 69, 76]
        t2_events.extend(b"\x00\x90" + bytes([pitches[0], 90]))
        t2_events.extend(_encode_vlq(240) + bytes([pitches[0], 0]))  # running status NoteOn vel=0
        for p in pitches[1:]:
            t2_events.extend(b"\x00" + bytes([p, 95]))
            t2_events.extend(_encode_vlq(240) + bytes([p, 0]))
        t2_events.extend(b"\x00\xFF\x2F\x00")

        def chunk(tag, data):
            return tag + struct.pack(">I", len(data)) + data

        smf = b"MThd" + struct.pack(">IHHH", 6, 1, 3, tpq) + chunk(b"MTrk", t0) + chunk(b"MTrk", t1) + chunk(b"MTrk", bytes(t2_events))
        parsed = parse_solo(format_hint="auto", raw_bytes=smf, filename="lead.mid")
        self.assertEqual(parsed["sourceFormat"], "midi")
        self.assertEqual(parsed["bpm"], 115)
        notes = [n for m in parsed["measures"] for b in m["beats"] for n in b["notes"]]
        self.assertEqual([n["midi"] for n in notes], pitches)
        for n in notes:
            if n["string"] >= 5:
                self.assertLessEqual(n["fret"], 12)
            else:
                self.assertLessEqual(n["fret"], 16)

    # 6. Audio WAV YIN + spectral-flux + chord timeline fallback
    def test_audio_yin_onset_and_chord_timeline_fallback(self):
        sr = 22050
        seg_len = int(0.65 * sr)
        gap_len = int(0.08 * sr)
        # 4 clear melodic notes: A3 (220Hz), C4 (261.63Hz), E4 (329.63Hz), G#4->A4 bend (415.3 -> 440Hz)
        chunks = []
        freqs = [220.0, 261.6256, 329.6276, None]
        for idx, f0 in enumerate(freqs):
            t = np.arange(seg_len, dtype=np.float32) / sr
            env = np.minimum(1.0, t / 0.015) * np.exp(-t * 2.2)
            if f0 is not None:
                sig = 0.65 * np.sin(2 * np.pi * f0 * t) + 0.25 * np.sin(4 * np.pi * f0 * t)
            else:
                # Smooth pitch bend G#4 (415.3Hz) -> A4 (440.0Hz)
                f_curve = np.where(t < 0.15, 415.30, np.where(t < 0.35, 415.30 + (440.0 - 415.30) * ((t - 0.15) / 0.20), 440.0))
                phase = 2 * np.pi * np.cumsum(f_curve) / sr
                sig = 0.65 * np.sin(phase) + 0.22 * np.sin(2 * phase)
            chunks.append((sig * env).astype(np.float32))
            chunks.append(np.zeros(gap_len, dtype=np.float32))

        audio = np.concatenate(chunks)
        wav_buf = io.BytesIO()
        sf.write(wav_buf, audio, sr, format="WAV", subtype="PCM_16")
        wav_bytes = wav_buf.getvalue()

        # Case A: with explicit chordsText
        parsed_a = parse_solo(format_hint="auto", raw_bytes=wav_bytes, filename="solo.wav", has_explicit_chords=True)
        self.assertEqual(parsed_a["sourceFormat"], "audio")
        analyzed_a = analyze_solo(parsed_a, chords_text="Am | E7", bpm_override=100)
        non_rest_a = [e for e in analyzed_a["events"] if not e["isRest"]]
        self.assertEqual(len(non_rest_a), 4)
        expected_midis = [57, 60, 64, 68]
        for ev, exp_m in zip(non_rest_a, expected_midis):
            self.assertLessEqual(abs(ev["midi"] - exp_m), 1)
        self.assertEqual(non_rest_a[-1]["technique"], "bend")

        # Case B: without chordsText (extract_chord_timeline fallback)
        parsed_b = parse_solo(format_hint="audio", raw_bytes=wav_bytes, filename="solo.wav", has_explicit_chords=False)
        analyzed_b = analyze_solo(parsed_b)
        self.assertTrue(len(analyzed_b["chords"]) >= 1)
        self.assertEqual(analyzed_b["stats"]["totalNotes"], 4)

    # 7. AlphaTex, JSON & Auto Format Detection
    def test_alphatex_json_and_auto_format_detection(self):
        atex = '\\title "Alpha Solo"\n\\tempo 126\n\\tuning E4 B3 G3 D3 A2 E2\n.\n\\ts 4 4 5.1.4{ch "Am"} 8.1.4 7.2.4{b (0 4)} 5.1.4'
        self.assertEqual(detect_solo_format(content_text=atex), "alphatex")
        p_atex = parse_solo(format_hint="auto", content_text=atex)
        self.assertEqual(p_atex["sourceFormat"], "alphatex")
        self.assertEqual(p_atex["bpm"], 126)
        self.assertEqual(len(p_atex["measures"][0]["beats"]), 4)

        study_json = json.dumps({
            "title": "StudyBeat JSON",
            "bpm": 112,
            "beats": [
                {"dur": "4", "tech": "hammer", "notes": [{"s": 1, "f": 5}]},
                {"dur": "4", "tech": "", "notes": [{"s": 1, "f": 8}]},
                {"dur": "2", "tech": "vibrato", "notes": [{"s": 2, "f": 5}]},
            ],
        })
        self.assertEqual(detect_solo_format(content_text=study_json), "json")
        p_json = parse_solo(format_hint="auto", content_text=study_json)
        self.assertEqual(p_json["sourceFormat"], "json")
        a_json = analyze_solo(p_json, chords_text="Am")
        self.assertEqual(a_json["stats"]["totalNotes"], 3)

    # 8. All 10 harmonicFunction classes, enharmonics (Bb, G#), Portuguese rationales & stats
    def test_harmonic_functions_all_10_classes_and_enharmonics(self):
        # Craft a multi-bar solo in Am / F / G7 / E7 explicitly exercising all 10 harmonicFunction classes:
        # Bar 1 (Am): A4(s1f5 root), C5(s1f8 b3), E5(s1f12 5th), G4(s2f8 b7), B4(s1f7 tension 9),
        #             Bb4(s1f6 passing), A4(s1f5), Eb5(s1f11 blue_note b5)
        # Bar 2 (Am): Pedal point A4(s1f5) - E5(12) - A4(5) - D5(10) - A4(5) - C5(8)
        # Bar 3 (F):  D5(s2f15) -> B4(s2f12) -> C5(s2f13) [enclosure around C5 (5th of F)], Bb4(s3f15 enharmonic Bb!)
        # Bar 4 (E7): G#4(s1f4 3rd of E7, G#!), D#5(s1f11 chromatic approach -> E5), E5(s1f12)
        beats = [
            # Bar 1 (Am)
            {"dur": "8", "chord": "Am7", "notes": [{"s": 1, "f": 5}]},   # A4 -> root
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 8}]},   # C5 -> b3
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 12}]},  # E5 -> 5th
            {"dur": "8", "chord": "",    "notes": [{"s": 2, "f": 8}]},   # G4 -> b7
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 7}]},   # B4 -> tension (9)
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 6}]},   # Bb4 -> passing_tone (B4->Bb4->A4) or chromatic
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 5}]},   # A4 -> root
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 11}]},  # Eb5 -> blue_note (b5)
            # Bar 2 (Am) Pedal Point: A4 - E5 - A4 - D5 - A4 - C5
            {"dur": "8", "chord": "Am",  "notes": [{"s": 1, "f": 5}]},
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 12}]},
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 5}]},   # pedal_point
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 10}]},
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 5}]},   # pedal_point
            {"dur": "8", "chord": "",    "notes": [{"s": 1, "f": 8}]},
            {"dur": "4", "chord": "",    "notes": [{"s": 1, "f": 7}]},   # B4 -> tension (9)
            # Bar 3 (F): D5(62) -> B4(59) -> C5(60) enclosure, then Bb4(58)
            {"dur": "4", "chord": "F",   "notes": [{"s": 2, "f": 15}]},  # D5 (enclosure +2)
            {"dur": "4", "chord": "",    "notes": [{"s": 2, "f": 12}]},  # B4 (enclosure -1)
            {"dur": "4", "chord": "",    "notes": [{"s": 2, "f": 13}]},  # C5 (target 5th of F)
            {"dur": "4", "chord": "",    "notes": [{"s": 3, "f": 15}]},  # Bb4 (tension 4th over F, spelled Bb)
            # Bar 4 (E7): G#4, D#5 -> E5 (chromatic_approach)
            {"dur": "4", "chord": "E7",  "notes": [{"s": 1, "f": 4}]},   # G#4 (3rd of E7!)
            {"dur": "4", "chord": "",    "notes": [{"s": 1, "f": 11}]},  # D#5 (chromatic_approach -> E5)
            {"dur": "2", "chord": "",    "notes": [{"s": 1, "f": 12}]},  # E5 (root of E7)
        ]
        parsed = parse_solo(
            format_hint="json",
            content_text=json.dumps({"title": "All 10 Functions", "bpm": 120, "beats": beats}),
        )
        analyzed = analyze_solo(parsed, key_hint="A harmonic_min")
        funcs = {e["harmonicFunction"] for e in analyzed["events"] if not e["isRest"]}
        expected_10 = {
            "chord_tone_root", "chord_tone_3rd", "chord_tone_5th", "chord_tone_7th",
            "tension", "chromatic_approach", "enclosure", "passing_tone",
            "pedal_point", "blue_note",
        }
        self.assertEqual(funcs, expected_10)

        # Enharmonic verification: Bb over F and G# over E7
        note_names = [e["noteName"] for e in analyzed["events"]]
        self.assertIn("Bb", note_names)
        self.assertIn("G#", note_names)
        for ev in analyzed["events"]:
            self.assertTrue(len(ev["functionReasonPt"]) > 10)
            self.assertIn("scaleId", ev["inferredContext"])
        self.assertEqual(analyzed["keyScaleId"], "harmonic_min")
        self.assertGreaterEqual(len(analyzed["phrases"]), 1)
        self.assertGreaterEqual(len(analyzed["variations"]), 3)
        st = analyzed["stats"]
        self.assertAlmostEqual(st["chordTonePct"] + st["tensionPct"] + st["chromaticPct"], 100.0, delta=0.3)

    # 9. 12-key transposition (shiftPosition=True and False)
    def test_12_key_transposition_shift_and_viterbi(self):
        sample = get_built_in_samples()[0]
        parsed = parse_solo(format_hint=sample["format"], content_text=sample["contentText"])
        base = analyze_solo(parsed, chords_text=sample["chordsText"], key_hint=sample["keyHint"])

        for target_pc in (0, 2, 4, 7, 10):
            t_shift = transpose_solo_score(base, target_pc, shift_position=True)
            t_vit = transpose_solo_score(base, target_pc, shift_position=False)
            for res in (t_shift, t_vit):
                self.assertTrue(res["ok"])
                self.assertEqual(res["keyRootPc"], target_pc)
                self.assertEqual(res["stats"]["totalNotes"], base["stats"]["totalNotes"])
                for ev in res["events"]:
                    self.assertTrue(1 <= ev["string"] <= 6)
                    self.assertTrue(0 <= ev["fret"] <= 24)
                # Degree over chord preserved across pure transposition!
                self.assertEqual(
                    [e["degreeOverChord"] for e in res["events"]],
                    [e["degreeOverChord"] for e in base["events"]],
                )

    # 10. HTTP API endpoints (samples, deconstruct JSON + multipart, transpose, export_gp5, courses completed_lessons)
    def test_http_api_solo_endpoints_multipart_gp5_export_and_courses(self):
        # Seed one course + media + user_progress row in temporary DB
        conn = get_conn(self.db_path)
        conn.execute(
            "INSERT INTO courses (id, slug, title, video_count, gp_count, pdf_count, audio_count) VALUES (1, 'curso-1', 'Curso Teste', 1, 0, 0, 0)"
        )
        conn.execute(
            "INSERT INTO media_files (id, course_id, display_name, filename, ext, media_type, full_path, is_duplicate) "
            "VALUES (101, 1, 'Aula 1', 'aula1.mp4', '.mp4', 'video', 'C:/fake/aula1.mp4', 0)"
        )
        conn.commit()
        conn.close()
        save_progress("media:101", "course_lesson", completed=True, db_path=self.db_path)

        class SoloTestHandler(AtelierHandler):
            db_path = self.db_path

        srv = ThreadingHTTPServer(("127.0.0.1", 0), SoloTestHandler)
        port = srv.server_address[1]
        th = threading.Thread(target=srv.serve_forever, daemon=True)
        th.start()
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        base_url = f"http://127.0.0.1:{port}"

        try:
            # 1) GET /api/courses -> completed_lessons == 1
            with opener.open(f"{base_url}/api/courses") as r:
                courses_res = json.loads(r.read().decode("utf-8"))
            self.assertTrue(courses_res["ok"])
            self.assertEqual(courses_res["courses"][0]["completed_lessons"], 1)

            # 2) GET /api/solo/samples
            with opener.open(f"{base_url}/api/solo/samples") as r:
                samples_res = json.loads(r.read().decode("utf-8"))
            self.assertTrue(samples_res["ok"])
            self.assertGreaterEqual(len(samples_res["samples"]), 4)
            s0 = samples_res["samples"][0]

            # 3) POST /api/solo/deconstruct (JSON)
            req_json = urllib.request.Request(
                f"{base_url}/api/solo/deconstruct",
                data=json.dumps({
                    "format": s0["format"],
                    "contentText": s0["contentText"],
                    "chordsText": s0["chordsText"],
                    "keyHint": s0["keyHint"],
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(req_json) as r:
                dec_res = json.loads(r.read().decode("utf-8"))
            self.assertTrue(dec_res["ok"])
            self.assertGreater(dec_res["stats"]["totalNotes"], 10)

            # 4) POST /api/solo/transpose
            req_tr = urllib.request.Request(
                f"{base_url}/api/solo/transpose",
                data=json.dumps({"score": dec_res, "targetRootPc": 4, "shiftPosition": True}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(req_tr) as r:
                tr_res = json.loads(r.read().decode("utf-8"))
            self.assertTrue(tr_res["ok"])
            self.assertEqual(tr_res["keyRootPc"], 4)

            # 5) POST /api/gp/export_gp5 -> binary .gp5 + PyGuitarPro roundtrip
            exp_payload = {
                "title": "DNA Kiko Export",
                "bpm": 124,
                "beats": [
                    {"string": 1, "fret": 5, "dur": "8", "technique": "palm_mute", "chord": "Am"},
                    {"string": 1, "fret": 12, "dur": "8", "technique": "hammer_on"},
                    {"string": 2, "fret": 10, "dur": "4", "technique": "bend"},
                    {"string": 1, "fret": 8, "dur": "2", "technique": "vibrato"},
                ],
            }
            req_exp = urllib.request.Request(
                f"{base_url}/api/gp/export_gp5",
                data=json.dumps(exp_payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(req_exp) as r:
                ctype_hdr = r.headers.get("Content-Type", "")
                cdisp_hdr = r.headers.get("Content-Disposition", "")
                gp5_bin = r.read()
            self.assertIn("audio/x-guitar-pro", ctype_hdr)
            self.assertIn("attachment", cdisp_hdr)
            parsed_song = guitarpro.parse(io.BytesIO(gp5_bin))
            self.assertEqual(parsed_song.tempo, 124)

            # 6) POST /api/solo/deconstruct via multipart/form-data uploading that exact .gp5!
            boundary = "----ArtGuitarTestBoundary99"
            mp_body = (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="format"\r\n\r\nauto\r\n'
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="chordsText"\r\n\r\nAm | E7\r\n'
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="file"; filename="uploaded.gp5"\r\n'
                f"Content-Type: audio/x-guitar-pro\r\n\r\n"
            ).encode("utf-8") + gp5_bin + f"\r\n--{boundary}--\r\n".encode("utf-8")

            req_mp = urllib.request.Request(
                f"{base_url}/api/solo/deconstruct",
                data=mp_body,
                headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
                method="POST",
            )
            with opener.open(req_mp) as r:
                mp_res = json.loads(r.read().decode("utf-8"))
            self.assertTrue(mp_res["ok"])
            self.assertEqual(mp_res["sourceFormat"], "gp5")
            self.assertEqual(mp_res["stats"]["totalNotes"], 4)

            # 7) Bad input returns HTTP 400 JSON {ok: False, error: ...}
            req_bad = urllib.request.Request(
                f"{base_url}/api/solo/deconstruct",
                data=json.dumps({"format": "gpx", "fileBase64": base64.b64encode(b"INVALID").decode("ascii")}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                opener.open(req_bad)
            self.assertEqual(ctx.exception.code, 400)
            err_body = json.loads(ctx.exception.read().decode("utf-8"))
            self.assertFalse(err_body["ok"])
        finally:
            srv.shutdown()
            srv.server_close()

    def test_viterbi_direct_comfort_and_live_db_preservation(self):
        # High-pitched run shouldn't choose fret 22 on low E string
        mapped = optimize_fingering_viterbi([64, 67, 69, 72, 76], tuning=[64, 59, 55, 50, 45, 40])
        for s, f in mapped:
            self.assertLessEqual(s, 3)
            self.assertLessEqual(f, 15)

        # Verify live DB counts remain untouched (read-only check)
        live_db = pathlib.Path(__file__).resolve().parents[2] / "data" / "guitar_atelier.db"
        if live_db.is_file():
            con = sqlite3.connect(live_db.as_uri() + "?mode=ro", uri=True, timeout=25.0)
            try:
                counts = {
                    t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
                    for t in ("courses", "media_files", "performance_takes", "fretboard_error_log", "user_backing_tracks")
                }
            finally:
                con.close()
            self.assertEqual(
                counts,
                {"courses": 72, "media_files": 8700, "performance_takes": 30, "fretboard_error_log": 97, "user_backing_tracks": 9},
            )

    def test_gp8_polyphonic_chord_melody_key_signature_and_no_fake_dna(self):
        import io
        import zipfile
        from backend.solo_parsers import parse_solo
        from backend.solo_analyzer import analyze_solo

        gpif = """<?xml version="1.0" encoding="utf-8"?>
<GPIF>
  <GPVersion>8</GPVersion>
  <Score>
    <Title>Golden Hour</Title>
    <Artist>Mateus Asato</Artist>
  </Score>
  <MasterTrack>
    <Tracks>0</Tracks>
    <Automations>
      <Automation>
        <Type>Tempo</Type>
        <Linear>false</Linear>
        <Bar>0</Bar>
        <Position>0</Position>
        <Value>87 2</Value>
      </Automation>
    </Automations>
  </MasterTrack>
  <Tracks>
    <Track id="0">
      <Name>Clean Guitar</Name>
      <Staves>
        <Staff>
          <Properties>
            <Property name="Tuning">
              <Pitches>40 45 50 55 59 64</Pitches>
            </Property>
            <Property name="DiagramCollection">
              <Items>
                <Item id="0" name="Amaj7" />
                <Item id="1" name="Emaj7" />
                <Item id="2" name="Em7M" />
                <Item id="3" name="F#m7" />
              </Items>
            </Property>
          </Properties>
        </Staff>
      </Staves>
    </Track>
  </Tracks>
  <MasterBars>
    <MasterBar>
      <Key><AccidentalCount>4</AccidentalCount><Mode>Major</Mode></Key>
      <Time>6/8</Time>
      <Bars>0</Bars>
    </MasterBar>
    <MasterBar>
      <Key><AccidentalCount>4</AccidentalCount><Mode>Major</Mode></Key>
      <Time>6/8</Time>
      <Bars>1</Bars>
    </MasterBar>
    <MasterBar>
      <Key><AccidentalCount>4</AccidentalCount><Mode>Major</Mode></Key>
      <Time>6/8</Time>
      <Bars>2</Bars>
    </MasterBar>
    <MasterBar>
      <Key><AccidentalCount>4</AccidentalCount><Mode>Major</Mode></Key>
      <Time>6/8</Time>
      <Bars>3</Bars>
    </MasterBar>
  </MasterBars>
  <Bars>
    <Bar id="0"><Voices>0 10</Voices></Bar>
    <Bar id="1"><Voices>1 -1</Voices></Bar>
    <Bar id="2"><Voices>2 -1</Voices></Bar>
    <Bar id="3"><Voices>3 -1</Voices></Bar>
  </Bars>
  <Voices>
    <Voice id="0"><Beats>0 1 2 3</Beats></Voice>
    <Voice id="10"><Beats>10</Beats></Voice>
    <Voice id="1"><Beats>4 5</Beats></Voice>
    <Voice id="2"><Beats>6 7</Beats></Voice>
    <Voice id="3"><Beats>8 9</Beats></Voice>
  </Voices>
  <Beats>
    <Beat id="0"><Chord>0</Chord><Rhythm ref="0" /><Notes>0 1</Notes></Beat>
    <Beat id="1"><Rhythm ref="0" /><Notes>2 3</Notes></Beat>
    <Beat id="2"><Rhythm ref="0" /><Notes>4 5</Notes></Beat>
    <Beat id="3"><Rhythm ref="0" /><Notes>6 7</Notes></Beat>
    <Beat id="10"><Rhythm ref="1" /><Notes>8</Notes></Beat>
    <Beat id="4"><Chord>1</Chord><Rhythm ref="0" /><Notes>2 3</Notes></Beat>
    <Beat id="5"><Rhythm ref="0" /><Notes>4 5</Notes></Beat>
    <Beat id="6"><Chord>2</Chord><Rhythm ref="0" /><Notes>2 3</Notes></Beat>
    <Beat id="7"><Rhythm ref="0" /><Notes>4 5</Notes></Beat>
    <Beat id="8"><Chord>3</Chord><Rhythm ref="0" /><Notes>0 1</Notes></Beat>
    <Beat id="9"><Rhythm ref="0" /><Notes>6 7</Notes></Beat>
  </Beats>
  <Notes>
    <Note id="0"><Properties><Property name="String"><String>3</String></Property><Property name="Fret"><Fret>6</Fret></Property></Properties></Note>
    <Note id="1"><Properties><Property name="String"><String>4</String></Property><Property name="Fret"><Fret>7</Fret></Property></Properties></Note>
    <Note id="2"><Properties><Property name="String"><String>3</String></Property><Property name="Fret"><Fret>9</Fret></Property></Properties></Note>
    <Note id="3"><Properties><Property name="String"><String>4</String></Property><Property name="Fret"><Fret>9</Fret></Property></Properties></Note>
    <Note id="4"><Properties><Property name="String"><String>5</String></Property><Property name="Fret"><Fret>7</Fret></Property></Properties></Note>
    <Note id="5"><Properties><Property name="String"><String>4</String></Property><Property name="Fret"><Fret>7</Fret></Property></Properties></Note>
    <Note id="6"><Properties><Property name="String"><String>5</String></Property><Property name="Fret"><Fret>9</Fret></Property></Properties></Note>
    <Note id="7"><Properties><Property name="String"><String>4</String></Property><Property name="Fret"><Fret>9</Fret></Property></Properties></Note>
    <Note id="8"><Properties><Property name="String"><String>1</String></Property><Property name="Fret"><Fret>0</Fret></Property></Properties></Note>
  </Notes>
  <Rhythms>
    <Rhythm id="0"><NoteValue>Eighth</NoteValue></Rhythm>
    <Rhythm id="1"><NoteValue>Half</NoteValue><AugmentationDot count="1" /></Rhythm>
  </Rhythms>
</GPIF>
"""
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("Content/score.gpif", gpif.encode("utf-8"))

        parsed = parse_solo(raw_bytes=buf.getvalue(), filename="Mateus_Asato_-_Golden_Hour.gp")
        analyzed = analyze_solo(parsed)

        self.assertIn("Golden Hour", analyzed.get("title", ""))
        self.assertEqual(analyzed.get("artist"), "Mateus Asato")
        self.assertEqual(analyzed.get("bpm"), 87)
        self.assertEqual(analyzed.get("keyRootPc"), 4)
        self.assertEqual(analyzed.get("keyScaleId"), "major")
        self.assertTrue(str(analyzed.get("keyName", "")).startswith("E "))

        chord_symbols = [c.get("symbol") for c in analyzed.get("chords", [])]
        for expected in ("Amaj7", "Emaj7", "Em7M", "F#m7"):
            self.assertIn(expected, chord_symbols)
        em7m = next(c for c in analyzed["chords"] if c.get("symbol") == "Em7M")
        self.assertEqual(em7m.get("quality"), "mMaj7")

        note_names = [ev.get("noteName") for ev in analyzed.get("events", [])]
        self.assertIn("F#", note_names)
        self.assertNotIn("Gb", note_names)
        self.assertGreaterEqual(float(analyzed.get("stats", {}).get("chordTonePct", 0.0)), 50.0)

        serialized = json.dumps(
            {
                "dominantDna": analyzed.get("dominantDna"),
                "phrases": analyzed.get("phrases"),
                "events": analyzed.get("events"),
            },
            ensure_ascii=False,
        )
        for forbidden in ("Kiko", "Synyster", "Eric Johnson", "Jeff Beck"):
            self.assertNotIn(forbidden, serialized)

        # Simultaneous double-stops must never be misclassified as enclosure or pedal_point
        by_start = {}
        for ev in analyzed.get("events", []):
            by_start.setdefault(round(float(ev.get("startSec", 0.0)), 3), []).append(ev)
        for group in by_start.values():
            if len(group) > 1:
                for ev in group:
                    self.assertNotIn(ev.get("technique"), ("enclosure", "pedal_point"))

    def test_gp8_multitrack_companion_harmony_and_deep_musical_analysis(self):
        import io
        import zipfile
        from backend.solo_parsers import parse_solo
        from backend.solo_analyzer import analyze_solo

        gpif = """<?xml version="1.0" encoding="utf-8"?>
<GPIF>
  <GPVersion>8</GPVersion>
  <Score>
    <Title>MultiTrack Harmony Study</Title>
    <Artist>ArtGuitar Lab</Artist>
  </Score>
  <MasterTrack>
    <Tracks>0 1</Tracks>
    <Automations>
      <Automation><Type>Tempo</Type><Linear>false</Linear><Bar>0</Bar><Position>0</Position><Value>87 2</Value></Automation>
    </Automations>
  </MasterTrack>
  <Tracks>
    <Track id="0">
      <Name>Lead Guitar</Name>
      <Staves><Staff><Properties><Property name="Tuning"><Pitches>40 45 50 55 59 64</Pitches></Property></Properties></Staff></Staves>
    </Track>
    <Track id="1">
      <Name>Rhythm Guitar</Name>
      <Staves><Staff><Properties><Property name="Tuning"><Pitches>40 45 50 55 59 64</Pitches></Property></Properties></Staff></Staves>
    </Track>
  </Tracks>
  <MasterBars>
    <MasterBar><Key><AccidentalCount>4</AccidentalCount><Mode>Major</Mode></Key><Time>4/4</Time><Bars>0 10</Bars></MasterBar>
    <MasterBar><Key><AccidentalCount>4</AccidentalCount><Mode>Major</Mode></Key><Time>4/4</Time><Bars>1 11</Bars></MasterBar>
    <MasterBar><Key><AccidentalCount>4</AccidentalCount><Mode>Major</Mode></Key><Time>4/4</Time><Bars>2 12</Bars></MasterBar>
    <MasterBar><Key><AccidentalCount>4</AccidentalCount><Mode>Major</Mode></Key><Time>4/4</Time><Bars>3 13</Bars></MasterBar>
  </MasterBars>
  <Bars>
    <Bar id="0"><Voices>0 -1</Voices></Bar>
    <Bar id="1"><Voices>1 -1</Voices></Bar>
    <Bar id="2"><Voices>2 -1</Voices></Bar>
    <Bar id="3"><Voices>3 -1</Voices></Bar>
    <Bar id="10"><Voices>10 -1</Voices></Bar>
    <Bar id="11"><Voices>11 -1</Voices></Bar>
    <Bar id="12"><Voices>12 -1</Voices></Bar>
    <Bar id="13"><Voices>13 -1</Voices></Bar>
  </Bars>
  <Voices>
    <Voice id="0"><Beats>0 1 2 3</Beats></Voice>
    <Voice id="1"><Beats>4 5</Beats></Voice>
    <Voice id="2"><Beats>6 7</Beats></Voice>
    <Voice id="3"><Beats>8 9</Beats></Voice>
    <Voice id="10"><Beats>10</Beats></Voice>
    <Voice id="11"><Beats>11</Beats></Voice>
    <Voice id="12"><Beats>12</Beats></Voice>
    <Voice id="13"><Beats>13</Beats></Voice>
  </Voices>
  <Beats>
    <Beat id="0"><Rhythm ref="0" /><Notes>0 1</Notes></Beat>
    <Beat id="1"><Rhythm ref="0" /><Notes>2</Notes></Beat>
    <Beat id="2"><Rhythm ref="0" /><Notes>3</Notes></Beat>
    <Beat id="3"><Rhythm ref="0" /><Notes>4</Notes></Beat>
    <Beat id="4"><Rhythm ref="1" /><Notes>2 3</Notes></Beat>
    <Beat id="5"><Rhythm ref="1" /><Notes>5</Notes></Beat>
    <Beat id="6"><Rhythm ref="1" /><Notes>2 6</Notes></Beat>
    <Beat id="7"><Rhythm ref="1" /><Notes>5</Notes></Beat>
    <Beat id="8"><Rhythm ref="1" /><Notes>0 1</Notes></Beat>
    <Beat id="9"><Rhythm ref="1" /><Notes>7</Notes></Beat>
    <Beat id="10"><Rhythm ref="2" /><Notes>20 21 22 23</Notes></Beat>
    <Beat id="11"><Rhythm ref="2" /><Notes>24 25 26 27</Notes></Beat>
    <Beat id="12"><Rhythm ref="2" /><Notes>28 29 30 31</Notes></Beat>
    <Beat id="13"><Rhythm ref="2" /><Notes>32 33 34 35</Notes></Beat>
  </Beats>
  <Notes>
    <Note id="0"><Properties><Property name="String"><String>3</String></Property><Property name="Fret"><Fret>6</Fret></Property></Properties></Note>
    <Note id="1"><Properties><Property name="String"><String>4</String></Property><Property name="Fret"><Fret>7</Fret></Property></Properties></Note>
    <Note id="2"><Properties><Property name="String"><String>3</String></Property><Property name="Fret"><Fret>9</Fret></Property></Properties></Note>
    <Note id="3"><Properties><Property name="String"><String>4</String></Property><Property name="Fret"><Fret>9</Fret></Property></Properties></Note>
    <Note id="4"><Properties><Property name="String"><String>5</String></Property><Property name="Fret"><Fret>7</Fret></Property></Properties></Note>
    <Note id="5"><Properties><Property name="String"><String>4</String></Property><Property name="Fret"><Fret>4</Fret></Property></Properties></Note>
    <Note id="6"><Properties><Property name="String"><String>4</String></Property><Property name="Fret"><Fret>8</Fret></Property></Properties></Note>
    <Note id="7"><Properties><Property name="String"><String>4</String></Property><Property name="Fret"><Fret>10</Fret></Property></Properties></Note>

    <Note id="20"><Properties><Property name="String"><String>1</String></Property><Property name="Fret"><Fret>0</Fret></Property></Properties></Note>
    <Note id="21"><Properties><Property name="String"><String>2</String></Property><Property name="Fret"><Fret>2</Fret></Property></Properties></Note>
    <Note id="22"><Properties><Property name="String"><String>3</String></Property><Property name="Fret"><Fret>1</Fret></Property></Properties></Note>
    <Note id="23"><Properties><Property name="String"><String>4</String></Property><Property name="Fret"><Fret>2</Fret></Property></Properties></Note>

    <Note id="24"><Properties><Property name="String"><String>0</String></Property><Property name="Fret"><Fret>0</Fret></Property></Properties></Note>
    <Note id="25"><Properties><Property name="String"><String>1</String></Property><Property name="Fret"><Fret>2</Fret></Property></Properties></Note>
    <Note id="26"><Properties><Property name="String"><String>2</String></Property><Property name="Fret"><Fret>1</Fret></Property></Properties></Note>
    <Note id="27"><Properties><Property name="String"><String>3</String></Property><Property name="Fret"><Fret>1</Fret></Property></Properties></Note>

    <Note id="28"><Properties><Property name="String"><String>0</String></Property><Property name="Fret"><Fret>0</Fret></Property></Properties></Note>
    <Note id="29"><Properties><Property name="String"><String>1</String></Property><Property name="Fret"><Fret>2</Fret></Property></Properties></Note>
    <Note id="30"><Properties><Property name="String"><String>2</String></Property><Property name="Fret"><Fret>1</Fret></Property></Properties></Note>
    <Note id="31"><Properties><Property name="String"><String>3</String></Property><Property name="Fret"><Fret>0</Fret></Property></Properties></Note>

    <Note id="32"><Properties><Property name="String"><String>0</String></Property><Property name="Fret"><Fret>2</Fret></Property></Properties></Note>
    <Note id="33"><Properties><Property name="String"><String>1</String></Property><Property name="Fret"><Fret>4</Fret></Property></Properties></Note>
    <Note id="34"><Properties><Property name="String"><String>2</String></Property><Property name="Fret"><Fret>2</Fret></Property></Properties></Note>
    <Note id="35"><Properties><Property name="String"><String>3</String></Property><Property name="Fret"><Fret>2</Fret></Property></Properties></Note>
  </Notes>
  <Rhythms>
    <Rhythm id="0"><NoteValue>Quarter</NoteValue></Rhythm>
    <Rhythm id="1"><NoteValue>Half</NoteValue></Rhythm>
    <Rhythm id="2"><NoteValue>Whole</NoteValue></Rhythm>
  </Rhythms>
</GPIF>
"""
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("Content/score.gpif", gpif.encode("utf-8"))

        parsed = parse_solo(raw_bytes=buf.getvalue(), filename="MultiTrack_Harmony.gp")
        self.assertTrue(parsed.get("companionChordsUsed"))
        analyzed = analyze_solo(parsed)
        self.assertTrue(analyzed.get("companionChordsUsed"))
        self.assertEqual(analyzed.get("keyRootPc"), 4)

        ch_syms = [c.get("symbol") for c in analyzed.get("chords", [])]
        self.assertIn("AMaj7", ch_syms)
        self.assertIn("EMaj7", ch_syms)
        self.assertTrue(any(s.startswith("EmMaj7") for s in ch_syms))
        self.assertIn("F#m7", ch_syms)

        emmaj = next(c for c in analyzed["chords"] if c.get("symbol", "").startswith("EmMaj7"))
        self.assertEqual((emmaj.get("harmonicOrigin") or {}).get("originType"), "modal_interchange")

        ds_labels = [e.get("doubleStopLabel") for e in analyzed.get("events", []) if e.get("doubleStopLabel")]
        self.assertIn("4ª justa", ds_labels)

        bar_sums = analyzed.get("barSummaries") or []
        self.assertEqual(len(bar_sums), 4)
        self.assertTrue(any("C#m7" in (b.get("upperStructure") or "") for b in bar_sums))
        self.assertTrue(any((b.get("voiceLeadingToNext") or "") for b in bar_sums))


if __name__ == "__main__":
    unittest.main()
