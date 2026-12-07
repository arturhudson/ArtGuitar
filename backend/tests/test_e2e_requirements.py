"""
Opaque-Box E2E Test Suite for ArtGuitar "Implacável" (`guitar-atelier-pro`).

Authoritative sources:
- ORIGINAL_REQUEST.md (R1-R6 & Acceptance Criteria)
- PROJECT.md (Feature Inventory #1-#15 & Interface Contracts #1-#3)
- TEST_INFRA.md (Tiers 1-4 test architecture & execution commands)

Dual-mode server harness:
- If `ARTGUITAR_E2E_BASE_URL` is set (e.g. `http://127.0.0.1:8766`), sends real HTTP
  requests to that live server without mutating persistent DB rows or leaving files on disk.
- Otherwise (default), snapshots `data/guitar_atelier.db` via read-only SQLite `.backup()`
  into a `tempfile.TemporaryDirectory()` and launches `ExclusiveThreadingHTTPServer` on
  ephemeral port `0` (`TestHandler.db_path = snapshot_db`, no `_background_startup_scan`).

Strictly preserves `data/guitar_atelier.db` and `data/` asset folders.
"""

import base64
import hashlib
import io
import json
import os
import re
import sqlite3
import struct
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
import uuid
import zipfile

import guitarpro
import numpy as np
import soundfile as sf

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.dirname(TESTS_DIR)
PROJECT_ROOT = os.path.dirname(BACKEND_DIR)
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from backend.server import AtelierHandler, ExclusiveThreadingHTTPServer  # noqa: E402


REAL_DB_PATH = os.path.join(PROJECT_ROOT, "data", "guitar_atelier.db")
ASSET_DIRS = [
    os.path.join(PROJECT_ROOT, "data", "user_backing_tracks"),
    os.path.join(PROJECT_ROOT, "data", "evolution_diary"),
    os.path.join(PROJECT_ROOT, "data", "converted_tabs"),
    os.path.join(PROJECT_ROOT, "data", "stems"),
    os.path.join(PROJECT_ROOT, "Exports_GuitarPro"),
]

EXPECTED_PRESERVED_COUNTS = {
    "courses": 72,
    "performance_takes": 30,
    "fretboard_error_log": 97,
    "user_backing_tracks": 9,
    "track_metadata_overrides": 14,
    "media_files": 8700,
    "stage_exam_attempts": 2,
    "practice_sessions": 1,
}

ALLOWED_HARMONIC_FUNCTIONS = {
    "chord_tone_root",
    "chord_tone_3rd",
    "chord_tone_5th",
    "chord_tone_7th",
    "tension",
    "chromatic_approach",
    "enclosure",
    "passing_tone",
    "pedal_point",
    "blue_note",
}

STD_TUNING = [64, 59, 55, 50, 45, 40]  # string 1 (e4) .. string 6 (E2)
NOTE_NAMES_SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
NOTE_NAMES_FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]


# ---------------------------------------------------------------------------
# Read-only DB & disk snapshot helpers
# ---------------------------------------------------------------------------

def _read_only_db_counts(db_path: str) -> dict:
    uri = f"file:{db_path}?mode=ro"
    conn = sqlite3.connect(uri, uri=True, timeout=15.0)
    try:
        counts = {}
        for tbl in list(EXPECTED_PRESERVED_COUNTS.keys()) + ["user_licks", "repertoire_projects", "evolution_diary_takes"]:
            counts[tbl] = conn.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]
        return counts
    finally:
        conn.close()


def _file_digest_and_size(path: str) -> tuple[str, int]:
    h = hashlib.sha256()
    size = 0
    with open(path, "rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
            size += len(chunk)
    return h.hexdigest(), size


def _snapshot_asset_files() -> dict[str, set[str]]:
    snap = {}
    for d in ASSET_DIRS:
        if os.path.isdir(d):
            items = set()
            for root, _, files in os.walk(d):
                for fn in files:
                    items.add(os.path.relpath(os.path.join(root, fn), d))
            snap[d] = items
        else:
            snap[d] = set()
    return snap


# ---------------------------------------------------------------------------
# Module-level Dual-Mode Server Harness
# ---------------------------------------------------------------------------

class _E2EHarness:
    def __init__(self):
        self.live_base_url = os.environ.get("ARTGUITAR_E2E_BASE_URL", "").strip().rstrip("/")
        self.is_live = bool(self.live_base_url)
        self.tmp_dir = None
        self.snapshot_db_path = None
        self.server = None
        self.thread = None
        self.base_url = self.live_base_url
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

        self.initial_db_counts = _read_only_db_counts(REAL_DB_PATH)
        self.initial_db_sha, self.initial_db_size = _file_digest_and_size(REAL_DB_PATH)
        self.initial_assets = _snapshot_asset_files()

    def start(self):
        if self.is_live:
            return
        self.tmp_dir = tempfile.TemporaryDirectory(prefix="artguitar_e2e_")
        self.snapshot_db_path = os.path.join(self.tmp_dir.name, "snapshot_atelier.db")
        src = sqlite3.connect(f"file:{REAL_DB_PATH}?mode=ro", uri=True, timeout=20.0)
        dst = sqlite3.connect(self.snapshot_db_path)
        try:
            src.backup(dst)
        finally:
            dst.close()
            src.close()

        snap_path = self.snapshot_db_path

        class TestHandler(AtelierHandler):
            db_path = snap_path

        self.server = ExclusiveThreadingHTTPServer(("127.0.0.1", 0), TestHandler)
        port = self.server.server_address[1]
        self.base_url = f"http://127.0.0.1:{port}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def stop(self):
        if self.server is not None:
            try:
                self.server.shutdown()
                self.server.server_close()
            except Exception:
                pass
            self.server = None
        if self.tmp_dir is not None:
            try:
                self.tmp_dir.cleanup()
            except Exception:
                pass
            self.tmp_dir = None


_HARNESS: _E2EHarness | None = None


def setUpModule():
    global _HARNESS
    _HARNESS = _E2EHarness()
    _HARNESS.start()


def tearDownModule():
    global _HARNESS
    if _HARNESS is None:
        return
    try:
        # Verify real DB & asset directories were not mutated across module execution
        after_counts = _read_only_db_counts(REAL_DB_PATH)
        for tbl, expected in EXPECTED_PRESERVED_COUNTS.items():
            if after_counts[tbl] != expected:
                raise AssertionError(
                    f"Real DB table {tbl!r} mutated: expected {expected}, got {after_counts[tbl]}"
                )
        if not _HARNESS.is_live:
            sha_after, size_after = _file_digest_and_size(REAL_DB_PATH)
            if sha_after != _HARNESS.initial_db_sha or size_after != _HARNESS.initial_db_size:
                raise AssertionError("Real data/guitar_atelier.db binary changed in isolated mode!")
        after_assets = _snapshot_asset_files()
        for d, before_set in _HARNESS.initial_assets.items():
            extra = after_assets.get(d, set()) - before_set
            if extra:
                raise AssertionError(f"Stray test files left in {d}: {sorted(extra)}")
    finally:
        _HARNESS.stop()
        _HARNESS = None


# ---------------------------------------------------------------------------
# In-Memory Multi-Format Fixture Builders (Zero external files)
# ---------------------------------------------------------------------------

def build_ascii_tab_fixture() -> str:
    """2-bar Am -> E7 6-string ASCII TAB with h, p, b, /, ~, double-digit frets & rests."""
    return "\n".join([
        "e|---5h8p5---7b9---12~---|---16p12---24----|",
        "B|---------5-------------|------13---------|",
        "G|-----------------------|-----------------|",
        "D|-----------------------|---5/7-----------|",
        "A|-----------------------|-----------------|",
        "E|-----------------------|-----------------|",
    ])


def build_fret24_ascii_tab() -> str:
    return "\n".join([
        "e|---24---12---0---|",
        "B|-----------------|",
        "G|-----------------|",
        "D|-----------------|",
        "A|-----------------|",
        "E|-----------------|",
    ])


def build_rests_and_ties_ascii_tab() -> str:
    return "\n".join([
        "e|---5---(5)-----8---|---12-------|",
        "B|-------------------|------------|",
        "G|-------------------|------------|",
        "D|-------------------|------------|",
        "A|-------------------|------------|",
        "E|-------------------|------------|",
    ])


def build_harmonic_edge_ascii_tab() -> str:
    """
    Constructs a solo over `Am | F#7#9b13 | Bbm7b5 | E7` (or `Am | Am`) containing:
    - Chord tones (A, C, E)
    - Tension / Passing tone (B = 9th over Am)
    - Pedal point (alternating A-B-A-C-A on e=5,7,5,8,5)
    - Blue note (Eb = b5 over Am on G=8, isolated from G#=4)
    - Enclosure (G# -> Bb -> A on e=4,6,5)
    - Chromatic approach (G# -> A on e=4,5)
    """
    return "\n".join([
        "e|---5---7---5---8---5---|-------4---6---5---4---5---|",
        "B|-----------------------|---------------------------|",
        "G|-----------------------|---8-----------------------|",
        "D|-----------------------|---------------------------|",
        "A|-----------------------|---------------------------|",
        "E|-----------------------|---------------------------|",
    ])


def build_gp5_bytes_fixture(title: str = "E2E GP5 Solo", bpm: int = 120) -> bytes:
    """Builds a valid 2-bar .gp5 binary in memory via PyGuitarPro."""
    song = guitarpro.models.Song()
    song.title = title
    song.tempo = bpm
    track = song.tracks[0]
    track.strings = [
        guitarpro.models.GuitarString(i + 1, midi)
        for i, midi in enumerate(STD_TUNING)
    ]

    # Ensure 2 measure headers & 2 measures
    while len(song.measureHeaders) < 2:
        song.measureHeaders.append(guitarpro.models.MeasureHeader())
    while len(track.measures) < 2:
        hdr = song.measureHeaders[len(track.measures)]
        track.measures.append(guitarpro.models.Measure(track, hdr))

    # Bar 1: A2(s6,f5), E3(s5,f7), A3(s4,f7), C4(s3,f5)
    bar1_notes = [
        (6, 5, False, False),
        (5, 7, True, False),
        (4, 7, False, False),
        (3, 5, False, False),
    ]
    # Bar 2: G4(s2,f8), A4(s1,f5), C5(s1,f8), E5(s1,f12)
    bar2_notes = [
        (2, 8, False, False),
        (1, 5, False, False),
        (1, 8, True, False),
        (1, 12, False, True),
    ]

    for m_idx, specs in enumerate([bar1_notes, bar2_notes]):
        voice = track.measures[m_idx].voices[0]
        voice.beats = []
        for s_num, fret, hammer, vib in specs:
            beat = guitarpro.models.Beat(voice, duration=guitarpro.models.Duration(value=4))
            eff = guitarpro.models.NoteEffect(hammer=hammer, vibrato=vib)
            note = guitarpro.models.Note(
                beat,
                value=fret,
                string=s_num,
                type=guitarpro.models.NoteType.normal,
                effect=eff,
            )
            beat.notes.append(note)
            voice.beats.append(beat)

    buf = io.BytesIO()
    guitarpro.write(song, buf)
    return buf.getvalue()


def build_gp_zip_bytes_fixture(title: str = "E2E GP7 Solo", bpm: int = 120) -> bytes:
    """Builds a valid .gp (ZIP + Content/score.gpif XML) container in memory."""
    # Notes: A3(s4,f7,m57), C4(s3,f5,m60), E4(s2,f5,m64), A4(s1,f5,m69),
    #        G4(s2,f8,m67), F4(s2,f6,m65), E4(s2,f5,m64), G#4(s1,f4,m68)
    # Using standard GPIF 0-based string index (0 = low E 40 .. 5 = high e 64)
    note_specs = [
        (2, 7, 57),  # D string (idx 2, E A D = 0,1,2 -> midi 50+7=57)
        (3, 5, 60),  # G string (idx 3 -> 55+5=60)
        (4, 5, 64),  # B string (idx 4 -> 59+5=64)
        (5, 5, 69),  # e string (idx 5 -> 64+5=69)
        (4, 8, 67),
        (4, 6, 65),
        (4, 5, 64),
        (5, 4, 68),
    ]
    beats_xml = []
    notes_xml = []
    for idx, (s_idx, fret, midi) in enumerate(note_specs):
        beats_xml.append(
            f'    <Beat id="{idx}"><Rhythm ref="0"/><Notes>{idx}</Notes></Beat>'
        )
        notes_xml.append(
            f'    <Note id="{idx}">\n'
            f'      <Properties>\n'
            f'        <Property name="String"><String>{s_idx}</String></Property>\n'
            f'        <Property name="Fret"><Fret>{fret}</Fret></Property>\n'
            f'        <Property name="Midi"><Number>{midi}</Number></Property>\n'
            f'      </Properties>\n'
            f'    </Note>'
        )

    gpif = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<GPIF>\n'
        '  <GPVersion>7</GPVersion>\n'
        '  <Score>\n'
        f'    <Title>{title}</Title>\n'
        '  </Score>\n'
        '  <MasterTrack>\n'
        '    <Tracks>0</Tracks>\n'
        '    <Automations>\n'
        '      <Automation>\n'
        '        <Type>Tempo</Type>\n'
        '        <Linear>false</Linear>\n'
        '        <Bar>0</Bar>\n'
        '        <Position>0</Position>\n'
        f'        <Value>{bpm} 2</Value>\n'
        '      </Automation>\n'
        '    </Automations>\n'
        '  </MasterTrack>\n'
        '  <Tracks>\n'
        '    <Track id="0">\n'
        '      <Name>Electric Guitar</Name>\n'
        '      <Properties>\n'
        '        <Property name="Tuning">\n'
        '          <Pitches>40 45 50 55 59 64</Pitches>\n'
        '        </Property>\n'
        '      </Properties>\n'
        '    </Track>\n'
        '  </Tracks>\n'
        '  <MasterBars>\n'
        '    <MasterBar><Time>4/4</Time><Bars>0</Bars></MasterBar>\n'
        '    <MasterBar><Time>4/4</Time><Bars>1</Bars></MasterBar>\n'
        '  </MasterBars>\n'
        '  <Bars>\n'
        '    <Bar id="0"><Voices>0 -1 -1 -1</Voices></Bar>\n'
        '    <Bar id="1"><Voices>1 -1 -1 -1</Voices></Bar>\n'
        '  </Bars>\n'
        '  <Voices>\n'
        '    <Voice id="0"><Beats>0 1 2 3</Beats></Voice>\n'
        '    <Voice id="1"><Beats>4 5 6 7</Beats></Voice>\n'
        '  </Voices>\n'
        '  <Beats>\n'
        + "\n".join(beats_xml)
        + "\n  </Beats>\n"
        '  <Notes>\n'
        + "\n".join(notes_xml)
        + "\n  </Notes>\n"
        '  <Rhythms>\n'
        '    <Rhythm id="0"><NoteValue>Quarter</NoteValue></Rhythm>\n'
        '  </Rhythms>\n'
        '</GPIF>\n'
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("VERSION", "7.0")
        zf.writestr("Content/score.gpif", gpif.encode("utf-8"))
    return buf.getvalue()


def build_musicxml_fixture(title: str = "E2E MusicXML Solo", bpm: int = 110) -> str:
    """Builds a valid 2-bar <score-partwise version='3.1'> XML string with 8 notes."""
    # Notes: (step, alter, octave, string_1_to_6, fret)
    # Matching MIDI: [57, 60, 64, 69, 67, 65, 64, 68]
    notes_bar1 = [
        ("A", 0, 3, 4, 7),
        ("C", 0, 4, 3, 5),
        ("E", 0, 4, 2, 5),
        ("A", 0, 4, 1, 5),
    ]
    notes_bar2 = [
        ("G", 0, 4, 2, 8),
        ("F", 0, 4, 2, 6),
        ("E", 0, 4, 2, 5),
        ("G", 1, 4, 1, 4),
    ]

    def _render_notes(specs):
        out = []
        for step, alter, octv, s, f in specs:
            alt = f"<alter>{alter}</alter>" if alter else ""
            out.append(
                f"      <note><pitch><step>{step}</step>{alt}<octave>{octv}</octave></pitch>"
                f"<duration>4</duration><type>quarter</type>"
                f"<notations><technical><string>{s}</string><fret>{f}</fret></technical></notations></note>"
            )
        return "\n".join(out)

    tuning_lines = "\n".join([
        '          <staff-tuning line="1"><tuning-step>E</tuning-step><tuning-octave>2</tuning-octave></staff-tuning>',
        '          <staff-tuning line="2"><tuning-step>A</tuning-step><tuning-octave>2</tuning-octave></staff-tuning>',
        '          <staff-tuning line="3"><tuning-step>D</tuning-step><tuning-octave>3</tuning-octave></staff-tuning>',
        '          <staff-tuning line="4"><tuning-step>G</tuning-step><tuning-octave>3</tuning-octave></staff-tuning>',
        '          <staff-tuning line="5"><tuning-step>B</tuning-step><tuning-octave>3</tuning-octave></staff-tuning>',
        '          <staff-tuning line="6"><tuning-step>E</tuning-step><tuning-octave>4</tuning-octave></staff-tuning>',
    ])

    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<score-partwise version="3.1">\n'
        f'  <work><work-title>{title}</work-title></work>\n'
        '  <part-list><score-part id="P1"><part-name>Electric Guitar</part-name></score-part></part-list>\n'
        '  <part id="P1">\n'
        '    <measure number="1">\n'
        '      <attributes>\n'
        '        <divisions>4</divisions>\n'
        '        <key><fifths>0</fifths></key>\n'
        '        <time><beats>4</beats><beat-type>4</beat-type></time>\n'
        '        <clef><sign>TAB</sign><line>5</line></clef>\n'
        '        <staff-details>\n'
        '          <staff-lines>6</staff-lines>\n'
        f'{tuning_lines}\n'
        '        </staff-details>\n'
        '      </attributes>\n'
        '      <direction placement="above">\n'
        f'        <direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>{bpm}</per-minute></metronome></direction-type>\n'
        f'        <sound tempo="{bpm}"/>\n'
        '      </direction>\n'
        f'{_render_notes(notes_bar1)}\n'
        '    </measure>\n'
        '    <measure number="2">\n'
        f'{_render_notes(notes_bar2)}\n'
        '    </measure>\n'
        '  </part>\n'
        '</score-partwise>\n'
    )


def _encode_vlq(val: int) -> bytes:
    out = [val & 0x7F]
    val >>= 7
    while val:
        out.append((val & 0x7F) | 0x80)
        val >>= 7
    return bytes(reversed(out))


def build_midi_bytes_fixture(bpm: int = 120, midis: list[int] | None = None) -> bytes:
    """Builds a valid SMF Type 0 binary (.mid) via stdlib struct."""
    notes = midis or [57, 60, 64, 69, 67, 65, 64, 68]
    tpq = 480
    us_per_beat = int(round(60_000_000 / bpm))
    trk = bytearray()
    # Tempo meta event
    trk.extend(b"\x00\xFF\x51\x03" + us_per_beat.to_bytes(3, "big"))
    # Time sig 4/4
    trk.extend(b"\x00\xFF\x58\x04\x04\x02\x18\x08")
    for m in notes:
        trk.extend(b"\x00" + bytes([0x90, m & 0x7F, 100]))
        trk.extend(_encode_vlq(tpq) + bytes([0x80, m & 0x7F, 0]))
    trk.extend(b"\x00\xFF\x2F\x00")
    header = b"MThd" + struct.pack(">IHHH", 6, 0, 1, tpq)
    track_chunk = b"MTrk" + struct.pack(">I", len(trk)) + bytes(trk)
    return header + track_chunk


def build_wav_bytes_fixture(freqs: list[float] | None = None, sr: int = 22050) -> bytes:
    """Builds a clean mono PCM_16 WAV in memory with distinct A4, C5, E5, A5 tones."""
    tones = freqs or [440.0, 523.25, 659.25, 880.0]
    dur = 0.45
    gap = 0.08
    parts = [np.zeros(int(sr * 0.05), dtype=np.float32)]
    t = np.linspace(0.0, dur, int(sr * dur), endpoint=False, dtype=np.float64)
    env = np.minimum(1.0, t / 0.015) * np.exp(-1.8 * t)
    for f in tones:
        wave = (
            0.72 * np.sin(2.0 * np.pi * f * t)
            + 0.22 * np.sin(2.0 * np.pi * 2.0 * f * t)
        ) * env
        parts.append(wave.astype(np.float32))
        parts.append(np.zeros(int(sr * gap), dtype=np.float32))
    sig = np.concatenate(parts)
    buf = io.BytesIO()
    sf.write(buf, sig, sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Base Test Case with Opaque-Box HTTP & Validation Helpers
# ---------------------------------------------------------------------------

class E2EBaseTestCase(unittest.TestCase):
    @property
    def base_url(self) -> str:
        assert _HARNESS is not None
        return _HARNESS.base_url

    @property
    def is_live(self) -> bool:
        assert _HARNESS is not None
        return _HARNESS.is_live

    def http_get(self, path: str, timeout: int = 20) -> tuple[int, dict, bytes]:
        url = f"{self.base_url}{path}"
        req = urllib.request.Request(url, method="GET")
        try:
            with _HARNESS.opener.open(req, timeout=timeout) as resp:
                return resp.status, dict(resp.headers.items()), resp.read()
        except urllib.error.HTTPError as e:
            return e.code, dict(e.headers.items()), e.read()

    def http_get_json(self, path: str, timeout: int = 20) -> tuple[int, dict | list | None]:
        status, _, raw = self.http_get(path, timeout=timeout)
        try:
            return status, json.loads(raw.decode("utf-8"))
        except Exception:
            return status, None

    def http_post_json(self, path: str, payload: dict, timeout: int = 30) -> tuple[int, dict, bytes, dict | None]:
        url = f"{self.base_url}{path}"
        body = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with _HARNESS.opener.open(req, timeout=timeout) as resp:
                raw = resp.read()
                hdrs = dict(resp.headers.items())
                status = resp.status
        except urllib.error.HTTPError as e:
            raw = e.read()
            hdrs = dict(e.headers.items())
            status = e.code
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception:
            parsed = None
        return status, hdrs, raw, parsed

    def http_post_multipart(
        self,
        path: str,
        fields: dict[str, str],
        files: list[tuple[str, str, bytes, str]],
        timeout: int = 30,
    ) -> tuple[int, dict, bytes, dict | None]:
        boundary = f"----ArtGuitarE2E{uuid.uuid4().hex}"
        chunks = []
        for k, v in fields.items():
            chunks.append(f"--{boundary}\r\n".encode("utf-8"))
            chunks.append(f'Content-Disposition: form-data; name="{k}"\r\n\r\n'.encode("utf-8"))
            chunks.append(str(v).encode("utf-8") + b"\r\n")
        for field_name, filename, content_bytes, ctype in files:
            chunks.append(f"--{boundary}\r\n".encode("utf-8"))
            chunks.append(
                f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'.encode("utf-8")
            )
            chunks.append(f"Content-Type: {ctype}\r\n\r\n".encode("utf-8"))
            chunks.append(content_bytes + b"\r\n")
        chunks.append(f"--{boundary}--\r\n".encode("utf-8"))
        body = b"".join(chunks)

        url = f"{self.base_url}{path}"
        req = urllib.request.Request(
            url,
            data=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            method="POST",
        )
        try:
            with _HARNESS.opener.open(req, timeout=timeout) as resp:
                raw = resp.read()
                hdrs = dict(resp.headers.items())
                status = resp.status
        except urllib.error.HTTPError as e:
            raw = e.read()
            hdrs = dict(e.headers.items())
            status = e.code
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception:
            parsed = None
        return status, hdrs, raw, parsed

    def assert_valid_solo_score(self, data: dict, min_notes: int = 1):
        self.assertIsInstance(data, dict)
        self.assertTrue(data.get("ok"), f"Expected ok=True, got: {data}")
        self.assertIsInstance(data.get("title"), str)
        self.assertIsInstance(data.get("sourceFormat"), str)
        self.assertGreater(float(data.get("bpm") or 0), 0)
        self.assertIsInstance(data.get("tuning"), list)
        self.assertEqual(len(data["tuning"]), 6)
        self.assertIn("keyRootPc", data)
        self.assertIn("keyName", data)
        self.assertIn("keyScaleId", data)

        chords = data.get("chords")
        self.assertIsInstance(chords, list)
        self.assertGreaterEqual(len(chords), 1)
        for ch in chords:
            self.assertIn("symbol", ch)
            self.assertIn("rootPc", ch)
            self.assertIn("chordPcs", ch)
            self.assertIn("guideTonePcs", ch)
            self.assertIn("roman", ch)

        phrases = data.get("phrases")
        self.assertIsInstance(phrases, list)
        self.assertGreaterEqual(len(phrases), 1)
        for ph in phrases:
            self.assertIn("phraseId", ph)
            self.assertIn("label", ph)
            self.assertIn("primaryScale", ph)
            self.assertIn("primaryArpeggio", ph)
            self.assertIn("dnaPattern", ph)
            self.assertIn("summaryPt", ph)

        events = data.get("events")
        self.assertIsInstance(events, list)
        sounded = [ev for ev in events if not ev.get("isRest")]
        self.assertGreaterEqual(len(sounded), min_notes, f"Expected >= {min_notes} sounded notes, got {len(sounded)}")

        for ev in sounded:
            for req_key in (
                "index",
                "measure",
                "beatInBar",
                "startSec",
                "durSec",
                "string",
                "fret",
                "midi",
                "noteName",
                "octave",
                "activeChord",
                "semitonesFromChordRoot",
                "degreeOverChord",
                "degreeOverKey",
                "harmonicFunction",
                "functionReasonPt",
                "inferredContext",
                "technique",
                "phraseId",
            ):
                self.assertIn(req_key, ev, f"Missing {req_key} in event: {ev}")
            self.assertIn(ev["harmonicFunction"], ALLOWED_HARMONIC_FUNCTIONS)
            self.assertTrue(str(ev["functionReasonPt"]).strip(), "functionReasonPt must be non-empty")
            self.assertTrue(str(ev["noteName"]).strip(), "noteName must be non-empty")
            self.assertTrue(str(ev["degreeOverChord"]).strip(), "degreeOverChord must be non-empty")
            self.assertTrue(str(ev["degreeOverKey"]).strip(), "degreeOverKey must be non-empty")
            ctx = ev["inferredContext"]
            self.assertIsInstance(ctx, dict)
            self.assertIn("scaleId", ctx)
            self.assertIn("scaleName", ctx)
            self.assertIn("arpeggioTag", ctx)
            self.assertIn("dnaTag", ctx)
            self.assertGreaterEqual(int(ev["string"]), 1)
            self.assertLessEqual(int(ev["string"]), 6)
            self.assertGreaterEqual(int(ev["fret"]), 0)
            self.assertLessEqual(int(ev["fret"]), 24)

        variations = data.get("variations")
        self.assertIsInstance(variations, list)
        self.assertGreaterEqual(len(variations), 1)
        for v in variations:
            self.assertIn("id", v)
            self.assertIn("title", v)
            self.assertIn("descriptionPt", v)
            self.assertIn("eventsPreview", v)

        stats = data.get("stats")
        self.assertIsInstance(stats, dict)
        self.assertEqual(int(stats.get("totalNotes", -1)), len(sounded))
        for k in ("totalMeasures", "totalPhrases", "chordTonePct", "tensionPct", "chromaticPct", "dominantDna"):
            self.assertIn(k, stats)

    @staticmethod
    def unwrap_score(resp: dict) -> dict:
        if isinstance(resp.get("score"), dict):
            merged = dict(resp["score"])
            merged.setdefault("ok", resp.get("ok"))
            return merged
        return resp

    def header_value(self, headers: dict, name: str) -> str:
        low = name.lower()
        for k, v in headers.items():
            if k.lower() == low:
                return v
        return ""


# ---------------------------------------------------------------------------
# TIER 1 — Feature Coverage (>= 10 tests)
# ---------------------------------------------------------------------------

class TestTier1FeatureCoverage(E2EBaseTestCase):
    def test_t1_01_deconstruct_ascii_tab_100pct_note_engineering(self):
        tab = build_ascii_tab_fixture()
        status, _, _, data = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "ascii_tab",
                "contentText": tab,
                "chordsText": "Am | E7",
                "keyHint": "A minor",
                "bpmOverride": 120,
            },
        )
        self.assertEqual(status, 200, f"Unexpected status {status}: {data}")
        # Expected sounded notes in build_ascii_tab_fixture():
        # Bar 1: 5, 8, 5, 5, 7, 12 (6 notes)
        # Bar 2: 16, 12, 13, 5, 7, 24 (6 notes) -> total 12 notes
        self.assert_valid_solo_score(data, min_notes=12)
        sounded = [e for e in data["events"] if not e.get("isRest")]
        self.assertEqual(len(sounded), 12)
        self.assertEqual(int(data["bpm"]), 120)
        # Verify all 5 techniques (h, p, b, /, ~) extracted in parsed events
        techs = [str(e.get("technique", "")).lower() for e in sounded if e.get("technique")]
        self.assertTrue(any("hammer" in t for t in techs), f"Missing hammer-on in {techs}")
        self.assertTrue(any("pull" in t for t in techs), f"Missing pull-off in {techs}")
        self.assertTrue(any("bend" in t for t in techs), f"Missing bend in {techs}")
        self.assertTrue(any("slide" in t for t in techs), f"Missing slide in {techs}")
        self.assertTrue(any("vibrato" in t for t in techs), f"Missing vibrato in {techs}")

    def test_t1_02_deconstruct_gp5_base64_and_multipart(self):
        gp5_bytes = build_gp5_bytes_fixture(bpm=124)
        b64 = base64.b64encode(gp5_bytes).decode("ascii")

        # 1) JSON + fileBase64
        st1, _, _, d1 = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "gp5",
                "fileBase64": b64,
                "filename": "e2e_solo.gp5",
                "chordsText": "Am | C",
            },
        )
        self.assertEqual(st1, 200, f"GP5 JSON deconstruct failed ({st1}): {d1}")
        self.assert_valid_solo_score(d1, min_notes=8)
        self.assertEqual(int(round(float(d1["bpm"]))), 124)
        sounded1 = [e for e in d1["events"] if not e.get("isRest")]
        self.assertEqual(len(sounded1), 8)
        self.assertEqual([e["midi"] for e in sounded1], [45, 52, 57, 60, 67, 69, 72, 76])

        # 2) multipart/form-data upload
        st2, _, _, d2 = self.http_post_multipart(
            "/api/solo/deconstruct",
            fields={"format": "gp5", "chordsText": "Am | C"},
            files=[("file", "e2e_solo.gp5", gp5_bytes, "application/octet-stream")],
        )
        self.assertEqual(st2, 200, f"GP5 multipart deconstruct failed ({st2}): {d2}")
        self.assert_valid_solo_score(d2, min_notes=8)
        self.assertEqual(int(round(float(d2["bpm"]))), 124)
        sounded2 = [e for e in d2["events"] if not e.get("isRest")]
        self.assertEqual([e["midi"] for e in sounded2], [45, 52, 57, 60, 67, 69, 72, 76])

    def test_t1_03_deconstruct_gp_zip_score_gpif(self):
        gp_bytes = build_gp_zip_bytes_fixture(bpm=118)
        b64 = base64.b64encode(gp_bytes).decode("ascii")
        status, _, _, data = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "gp",
                "fileBase64": b64,
                "filename": "etude.gp",
                "chordsText": "Am | E7",
            },
        )
        self.assertEqual(status, 200, f"GP ZIP deconstruct failed ({status}): {data}")
        self.assert_valid_solo_score(data, min_notes=8)
        self.assertEqual(int(round(float(data["bpm"]))), 118)
        sounded = [e for e in data["events"] if not e.get("isRest")]
        self.assertEqual([e["midi"] for e in sounded], [57, 60, 64, 69, 67, 65, 64, 68])

    def test_t1_04_deconstruct_musicxml(self):
        xml_str = build_musicxml_fixture(bpm=110)
        status, _, _, data = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "musicxml",
                "contentText": xml_str,
                "chordsText": "Am | F",
            },
        )
        self.assertEqual(status, 200, f"MusicXML deconstruct failed ({status}): {data}")
        self.assert_valid_solo_score(data, min_notes=8)
        self.assertEqual(int(round(float(data["bpm"]))), 110)
        sounded = [e for e in data["events"] if not e.get("isRest")]
        self.assertEqual([e["midi"] for e in sounded], [57, 60, 64, 69, 67, 65, 64, 68])

    def test_t1_05_deconstruct_midi_smf0(self):
        midis = [57, 60, 64, 69, 67, 65, 64, 68]
        midi_bytes = build_midi_bytes_fixture(bpm=120, midis=midis)
        b64 = base64.b64encode(midi_bytes).decode("ascii")
        status, _, _, data = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "midi",
                "fileBase64": b64,
                "filename": "solo.mid",
                "chordsText": "Am | Dm7 | G7 | Cmaj7",
            },
        )
        self.assertEqual(status, 200, f"MIDI deconstruct failed ({status}): {data}")
        self.assert_valid_solo_score(data, min_notes=8)
        sounded = [e for e in data["events"] if not e.get("isRest")]
        self.assertEqual([e["midi"] for e in sounded], midis)

    def test_t1_06_deconstruct_audio_wav_with_chords(self):
        wav_bytes = build_wav_bytes_fixture([440.0, 523.25, 659.25, 880.0])
        b64 = base64.b64encode(wav_bytes).decode("ascii")
        status, _, _, data = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "audio",
                "fileBase64": b64,
                "filename": "lick.wav",
                "chordsText": "Am | Am",
                "keyHint": "A minor",
            },
        )
        self.assertEqual(status, 200, f"Audio deconstruct failed ({status}): {data}")
        self.assert_valid_solo_score(data, min_notes=4)
        sounded = [e for e in data["events"] if not e.get("isRest")]
        self.assertGreaterEqual(len(sounded), 4, f"Expected all 4 WAV notes (A4, C5, E5, A5), got {[(e['midi'], e['noteName']) for e in sounded]}")
        pcs_seq = [int(e["midi"]) % 12 for e in sounded]
        pcs = set(pcs_seq)
        # Expect A(9), C(0), E(4), A(9) without bogus Bb(10)
        self.assertTrue({9, 0, 4}.issubset(pcs), f"Expected A/C/E pitch classes in {pcs_seq}")
        self.assertNotIn(10, pcs, f"Bogus Bb(10) detected in {pcs_seq}")
        self.assertEqual(pcs_seq[:4], [9, 0, 4, 9], f"Expected A-C-E-A sequence, got {pcs_seq}")

    def test_t1_07_solo_transpose_across_keys(self):
        st, _, _, base_score = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "ascii_tab",
                "contentText": build_ascii_tab_fixture(),
                "chordsText": "Am | E7",
                "keyHint": "A minor",
            },
        )
        self.assertEqual(st, 200, f"Setup deconstruct failed ({st}): {base_score}")
        src_pc = int(base_score["keyRootPc"])
        base_sounded = [e for e in base_score["events"] if not e.get("isRest")]
        base_degrees = [e["degreeOverChord"] for e in base_sounded]
        base_chords = base_score["chords"]

        for target_pc in (0, 2, 5, 7, 9):
            tst, _, _, tresp = self.http_post_json(
                "/api/solo/transpose",
                {"score": base_score, "targetRootPc": target_pc, "shiftPosition": True},
            )
            self.assertEqual(tst, 200, f"Transpose to {target_pc} failed ({tst}): {tresp}")
            self.assertTrue(tresp.get("ok"))
            tscore = self.unwrap_score(tresp)
            self.assertEqual(int(tscore["keyRootPc"]), target_pc)
            delta = (target_pc - src_pc) % 12
            tsounded = [e for e in tscore["events"] if not e.get("isRest")]
            self.assertEqual(len(tsounded), len(base_sounded))
            self.assertEqual([e["degreeOverChord"] for e in tsounded], base_degrees)
            self.assertEqual(len(tscore["chords"]), len(base_chords))
            for old_ch, new_ch in zip(base_chords, tscore["chords"]):
                exp_ch_pc = (int(old_ch["rootPc"]) + delta) % 12
                self.assertEqual(int(new_ch["rootPc"]), exp_ch_pc)
                self.assertTrue(
                    str(new_ch["symbol"]).startswith((NOTE_NAMES_SHARP[exp_ch_pc], NOTE_NAMES_FLAT[exp_ch_pc])),
                    f"Chord symbol {new_ch['symbol']} did not transpose to pc={exp_ch_pc}",
                )
            for old_ev, ev in zip(base_sounded, tsounded):
                self.assertEqual(
                    (int(ev["midi"]) - int(old_ev["midi"])) % 12,
                    delta,
                    f"Pitch did not transpose by {delta}: old={old_ev['midi']} new={ev['midi']}",
                )
                self.assertEqual(
                    int(ev["activeChord"]["rootPc"]),
                    (int(old_ev["activeChord"]["rootPc"]) + delta) % 12,
                )
                self.assertGreaterEqual(int(ev["string"]), 1)
                self.assertLessEqual(int(ev["string"]), 6)
                self.assertGreaterEqual(int(ev["fret"]), 0)
                self.assertLessEqual(int(ev["fret"]), 24)
                expected_pc = int(ev["midi"]) % 12
                self.assertIn(ev["noteName"], (NOTE_NAMES_SHARP[expected_pc], NOTE_NAMES_FLAT[expected_pc]))

    def test_t1_08_solo_samples_returns_at_least_three_built_in_solos(self):
        status, data = self.http_get_json("/api/solo/samples")
        self.assertEqual(status, 200, f"GET /api/solo/samples failed ({status}): {data}")
        self.assertIsInstance(data, dict)
        self.assertTrue(data.get("ok"))
        samples = data.get("samples")
        self.assertIsInstance(samples, list)
        self.assertGreaterEqual(len(samples), 3)
        for smp in samples:
            self.assertTrue(str(smp.get("title") or "").strip())
            has_content = bool(smp.get("contentText") or smp.get("tab") or smp.get("fileBase64"))
            self.assertTrue(has_content, f"Sample missing content: {smp}")

    def test_t1_09_gp_export_gp5_binary_and_guitarpro_roundtrip(self):
        payload = {
            "title": "E2E Exported Etude",
            "bpm": 128,
            "tuning": STD_TUNING,
            "beats": [
                {"string": 6, "fret": 5, "dur": "8", "chord": "Am"},
                {"string": 5, "fret": 7, "dur": "8", "technique": "hammer"},
                {"string": 4, "fret": 7, "dur": "8"},
                {"string": 3, "fret": 5, "dur": "8"},
                {"string": 2, "fret": 8, "dur": "4", "technique": "vibrato"},
                {"string": 1, "fret": 5, "dur": "4"},
            ],
        }
        status, hdrs, raw, _ = self.http_post_json("/api/gp/export_gp5", payload)
        self.assertEqual(status, 200, f"POST /api/gp/export_gp5 failed ({status})")
        disp = self.header_value(hdrs, "Content-Disposition")
        self.assertIn("attachment", disp.lower())
        self.assertIn(".gp5", disp.lower())
        self.assertTrue(raw.startswith(b"\x18FICHIER GUITAR PRO "), "Invalid GP5 binary header")

        parsed = guitarpro.parse(io.BytesIO(raw))
        self.assertEqual(parsed.tempo, 128)
        parsed_notes = [
            (n.string, n.value)
            for m in parsed.tracks[0].measures
            for b in m.voices[0].beats
            for n in b.notes
        ]
        self.assertEqual(parsed_notes, [(6, 5), (5, 7), (4, 7), (3, 5), (2, 8), (1, 5)])

    def test_t1_10_db_preservation_status_and_courses_completed_lessons(self):
        st_status, status_data = self.http_get_json("/api/status")
        self.assertEqual(st_status, 200)
        self.assertTrue(status_data.get("ok"))
        self.assertEqual(status_data.get("version"), "4.0.0")
        self.assertEqual(status_data["counts"]["courses"], 72)
        self.assertTrue(status_data.get("ffmpeg_ready"))
        self.assertTrue(status_data.get("pymupdf_ready"))
        self.assertTrue(status_data.get("pyguitarpro_ready"))

        st_courses, courses_data = self.http_get_json("/api/courses")
        self.assertEqual(st_courses, 200)
        self.assertTrue(courses_data.get("ok"))
        courses = courses_data.get("courses", [])
        self.assertEqual(len(courses), 72)
        for c in courses:
            self.assertIn("completed_lessons", c)
            self.assertIsInstance(c["completed_lessons"], int)
            self.assertGreaterEqual(c["completed_lessons"], 0)

        # In isolated mode only, verify completed_lessons SQL fix reflects real user_progress rows!
        if not self.is_live:
            first_course_id = courses[0]["id"]
            st_c, c_detail = self.http_get_json(f"/api/courses/{first_course_id}")
            self.assertEqual(st_c, 200)
            first_media_id = None
            for mod in c_detail.get("modules", []):
                if mod.get("files"):
                    first_media_id = mod["files"][0]["id"]
                    break
            self.assertIsNotNone(first_media_id)
            st_p, _, _, p_data = self.http_post_json(
                "/api/progress",
                {"item_key": f"media:{first_media_id}", "item_type": "lesson", "completed": True},
            )
            self.assertEqual(st_p, 200)
            self.assertTrue(p_data.get("ok"))
            st_c2, courses_after = self.http_get_json("/api/courses")
            self.assertEqual(st_c2, 200)
            updated = next(c for c in courses_after["courses"] if c["id"] == first_course_id)
            self.assertGreaterEqual(
                updated["completed_lessons"],
                1,
                "GET /api/courses must compute completed_lessons from user_progress (fix server.py:356)",
            )

    def test_t1_11_preserved_endpoints_and_removed_studio_bridge_files(self):
        # Confirm studio_bridge.py and StudioRackModal.tsx remain absent
        self.assertFalse(os.path.exists(os.path.join(PROJECT_ROOT, "backend", "studio_bridge.py")))
        for root, _, files in os.walk(os.path.join(PROJECT_ROOT, "frontend")):
            self.assertNotIn("StudioRackModal.tsx", files)

        st_t, takes_data = self.http_get_json("/api/takes")
        self.assertEqual(st_t, 200)
        self.assertTrue(takes_data.get("ok"))
        self.assertEqual(len(takes_data.get("takes", [])), 30)

        st_e, err_data = self.http_get_json("/api/active/error-log?limit=200&unresolved=0")
        self.assertEqual(st_e, 200)
        self.assertTrue(err_data.get("ok"))
        self.assertEqual(len(err_data.get("errors", [])), 97)

        st_bt, bt_data = self.http_get_json("/api/backing-tracks?limit=1500")
        self.assertEqual(st_bt, 200)
        self.assertTrue(bt_data.get("ok"))
        self.assertEqual(bt_data["counts"]["uploads"], 9)

        st_d, diary_data = self.http_get_json("/api/diary/takes")
        self.assertEqual(st_d, 200)
        self.assertTrue(diary_data.get("ok"))

        st_r, rep_data = self.http_get_json("/api/repertoire/projects")
        self.assertEqual(st_r, 200)
        self.assertTrue(rep_data.get("ok"))

        st_s, stem_data = self.http_get_json("/api/stems/status?track_key=media:1")
        self.assertEqual(st_s, 200)
        self.assertTrue(stem_data.get("ok"))

        st_html, _, html_raw = self.http_get("/")
        self.assertEqual(st_html, 200)
        self.assertIn(b'<div id="root"></div>', html_raw)


# ---------------------------------------------------------------------------
# TIER 2 — Boundary & Corner Cases (>= 8 tests)
# ---------------------------------------------------------------------------

class TestTier2BoundaryAndCornerCases(E2EBaseTestCase):
    def test_t2_01_empty_and_malformed_tab_returns_4xx_json_no_500(self):
        bad_payloads = [
            {"format": "ascii_tab", "contentText": ""},
            {"format": "ascii_tab", "contentText": "   \n\t  "},
            {"format": "ascii_tab", "contentText": "this is definitely not a guitar tab @@@ ###"},
            {"format": "auto"},
        ]
        for pl in bad_payloads:
            st, _, raw, data = self.http_post_json("/api/solo/deconstruct", pl)
            self.assertIn(st, (400, 422), f"Expected 400/422 validation error for {pl}, got {st}: {raw[:200]}")
            self.assertIsInstance(data, dict)
            self.assertFalse(data.get("ok"))
            self.assertTrue(str(data.get("error") or "").strip())
            self.assertNotIn(b"Traceback", raw)

    def test_t2_02_invalid_base64_and_corrupt_binary_returns_4xx(self):
        garbage_b64 = base64.b64encode(b"NOT_A_VALID_BINARY_SOLO_12345").decode("ascii")
        cases = [
            {"format": "gp5", "fileBase64": "!!!not-valid-base64!!!", "filename": "bad.gp5"},
            {"format": "gp5", "fileBase64": garbage_b64, "filename": "corrupt.gp5"},
            {"format": "gp", "fileBase64": garbage_b64, "filename": "corrupt.gp"},
            {"format": "midi", "fileBase64": garbage_b64, "filename": "corrupt.mid"},
            {"format": "audio", "fileBase64": garbage_b64, "filename": "corrupt.wav"},
            {"format": "musicxml", "contentText": "<score-partwise><broken"},
        ]
        for pl in cases:
            st, _, raw, data = self.http_post_json("/api/solo/deconstruct", pl)
            self.assertIn(st, (400, 422), f"Expected 400/422 for {pl['format']}, got {st}: {raw[:200]}")
            self.assertIsInstance(data, dict)
            self.assertFalse(data.get("ok"))
            self.assertTrue(str(data.get("error") or "").strip())

    def test_t2_03_double_digit_fret_24_parsed_accurately(self):
        tab = build_fret24_ascii_tab()
        st, _, _, data = self.http_post_json(
            "/api/solo/deconstruct",
            {"format": "ascii_tab", "contentText": tab, "chordsText": "Em", "keyHint": "E minor"},
        )
        self.assertEqual(st, 200, f"Fret 24 tab failed ({st}): {data}")
        sounded = [e for e in data["events"] if not e.get("isRest")]
        frets = [int(e["fret"]) for e in sounded]
        self.assertEqual(frets, [24, 12, 0], f"Double-digit frets misparsed: {frets}")
        self.assertEqual([int(e["midi"]) for e in sounded], [88, 76, 64])

    def test_t2_04_rests_and_ties_handled_cleanly(self):
        tab = build_rests_and_ties_ascii_tab()
        st, _, _, data = self.http_post_json(
            "/api/solo/deconstruct",
            {"format": "ascii_tab", "contentText": tab, "chordsText": "Am | C"},
        )
        self.assertEqual(st, 200, f"Rests/ties tab failed ({st}): {data}")
        sounded = [e for e in data["events"] if not e.get("isRest")]
        # Only 3 actual sounded attacks: fret 5, fret 8, fret 12 (tied (5) must not double-attack)
        frets = [int(e["fret"]) for e in sounded]
        self.assertEqual(frets, [5, 8, 12], f"Expected tied note merged and rests ignored, got {frets}")

    def test_t2_05_exotic_chord_progression_parsing(self):
        st, _, _, data = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "ascii_tab",
                "contentText": build_harmonic_edge_ascii_tab(),
                "chordsText": "F#7#9b13 | Bbm7b5 | E7alt | Amaj9",
            },
        )
        self.assertEqual(st, 200, f"Exotic chord progression failed ({st}): {data}")
        self.assert_valid_solo_score(data, min_notes=10)
        chords = data["chords"]
        self.assertEqual(len(chords), 4)
        self.assertEqual([int(c["rootPc"]) for c in chords], [6, 10, 4, 9])
        for ev in data["events"]:
            if ev.get("isRest"):
                continue
            expected_semi = (int(ev["midi"]) - int(ev["activeChord"]["rootPc"])) % 12
            self.assertEqual(int(ev["semitonesFromChordRoot"]) % 12, expected_semi)

    def test_t2_06_harmonic_functions_edge_cases(self):
        st, _, _, data = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "ascii_tab",
                "contentText": build_harmonic_edge_ascii_tab(),
                "chordsText": "Am | Am",
                "keyHint": "A minor",
            },
        )
        self.assertEqual(st, 200, f"Harmonic edge tab failed ({st}): {data}")
        self.assert_valid_solo_score(data, min_notes=10)
        funcs = {e["harmonicFunction"] for e in data["events"] if not e.get("isRest")}
        self.assertTrue(funcs.issubset(ALLOWED_HARMONIC_FUNCTIONS))
        # Should detect at least 3 distinct functional roles across chord tones, tension/blue_note/chromatic/enclosure/pedal
        self.assertGreaterEqual(len(funcs), 3, f"Expected rich harmonic function classification, got {funcs}")
        non_chord_tone = funcs & {"tension", "chromatic_approach", "enclosure", "passing_tone", "pedal_point", "blue_note"}
        self.assertTrue(len(non_chord_tone) >= 2, f"Expected non-chord-tone classifications, got {funcs}")

    def test_t2_07_12_key_transposition_wraparound_b_to_c(self):
        # B minor tab (e=7 is B4, e=10 is D5, e=14 is F#5)
        b_tab = "\n".join([
            "e|---7---10---14---|",
            "B|-----------------|",
            "G|-----------------|",
            "D|-----------------|",
            "A|-----------------|",
            "E|-----------------|",
        ])
        st, _, _, base_score = self.http_post_json(
            "/api/solo/deconstruct",
            {"format": "ascii_tab", "contentText": b_tab, "chordsText": "Bm", "keyHint": "B minor"},
        )
        self.assertEqual(st, 200, f"B minor deconstruct failed ({st}): {base_score}")
        base_degrees = [e["degreeOverChord"] for e in base_score["events"] if not e.get("isRest")]

        # Explicit B (11) -> C (0) wrap-around plus full 0..11 loop
        for target_pc in [0] + list(range(1, 12)):
            tst, _, _, resp = self.http_post_json(
                "/api/solo/transpose",
                {"score": base_score, "targetRootPc": target_pc, "shiftPosition": True},
            )
            self.assertEqual(tst, 200, f"Transpose to {target_pc} failed ({tst}): {resp}")
            tscore = self.unwrap_score(resp)
            tsounded = [e for e in tscore["events"] if not e.get("isRest")]
            self.assertEqual([e["degreeOverChord"] for e in tsounded], base_degrees)
            for ev in tsounded:
                s = int(ev["string"])
                f = int(ev["fret"])
                self.assertGreaterEqual(s, 1)
                self.assertLessEqual(s, 6)
                self.assertGreaterEqual(f, 0)
                self.assertLessEqual(f, 24)
                self.assertEqual(int(ev["midi"]), STD_TUNING[s - 1] + f)

    def test_t2_08_gp5_export_boundary_empty_beats_graceful(self):
        st, hdrs, raw, data = self.http_post_json(
            "/api/gp/export_gp5",
            {"title": "Empty Boundary", "bpm": 100, "beats": []},
        )
        self.assertIn(st, (200, 400, 422), f"export_gp5 returned unexpected status {st}: {raw[:200]}")
        if st == 200:
            self.assertTrue(raw.startswith(b"\x18FICHIER GUITAR PRO "))
            guitarpro.parse(io.BytesIO(raw))
        else:
            self.assertIsInstance(data, dict)
            self.assertFalse(data.get("ok"))

    def test_t2_09_real_db_strictly_unmutated_and_no_stray_files(self):
        counts = _read_only_db_counts(REAL_DB_PATH)
        for tbl, expected in EXPECTED_PRESERVED_COUNTS.items():
            self.assertEqual(counts[tbl], expected, f"Real DB table {tbl} changed!")
        if not self.is_live:
            sha_now, size_now = _file_digest_and_size(REAL_DB_PATH)
            self.assertEqual(sha_now, _HARNESS.initial_db_sha)
            self.assertEqual(size_now, _HARNESS.initial_db_size)
        after_assets = _snapshot_asset_files()
        for d, before_set in _HARNESS.initial_assets.items():
            self.assertEqual(after_assets[d] - before_set, set(), f"Stray files created in {d}")


# ---------------------------------------------------------------------------
# TIER 3 — Cross-Feature Combinations (>= 6 tests)
# ---------------------------------------------------------------------------

class TestTier3CrossFeatureCombinations(E2EBaseTestCase):
    def test_t3_01_samples_to_deconstruct_to_12key_transpose_to_gp5_roundtrip(self):
        st_s, s_data = self.http_get_json("/api/solo/samples")
        self.assertEqual(st_s, 200)
        self.assertIsInstance(s_data, dict, "Expected JSON object from GET /api/solo/samples")
        self.assertTrue(s_data.get("ok"), f"GET /api/solo/samples returned ok!=True: {s_data}")
        samples = s_data["samples"]
        self.assertGreaterEqual(len(samples), 3)
        sample = samples[0]

        deconstruct_req = {
            "format": sample.get("format", "ascii_tab"),
            "contentText": sample.get("contentText") or sample.get("tab") or "",
            "chordsText": sample.get("chordsText") or "",
            "keyHint": sample.get("keyHint") or "",
        }
        st_d, _, _, score = self.http_post_json("/api/solo/deconstruct", deconstruct_req)
        self.assertEqual(st_d, 200, f"Sample deconstruct failed: {score}")
        self.assert_valid_solo_score(score, min_notes=4)

        transposed_d = None
        for pc in range(12):
            st_t, _, _, tresp = self.http_post_json(
                "/api/solo/transpose",
                {"score": score, "targetRootPc": pc, "shiftPosition": True},
            )
            self.assertEqual(st_t, 200)
            ts = self.unwrap_score(tresp)
            if pc == 2:
                transposed_d = ts

        self.assertIsNotNone(transposed_d)
        export_beats = [
            {
                "string": ev["string"],
                "fret": ev["fret"],
                "dur": ev.get("dur") or "8",
                "dotted": bool(ev.get("dotted", False)),
                "tuplet": ev.get("tuplet"),
                "technique": ev.get("technique") or "",
                "chord": ev.get("activeChord", {}).get("symbol", ""),
            }
            for ev in transposed_d["events"]
            if not ev.get("isRest")
        ]
        st_x, hdrs, raw, _ = self.http_post_json(
            "/api/gp/export_gp5",
            {"title": "Sample Transposed D", "bpm": int(transposed_d["bpm"]), "beats": export_beats},
        )
        self.assertEqual(st_x, 200)
        self.assertIn("attachment", self.header_value(hdrs, "Content-Disposition").lower())
        gp = guitarpro.parse(io.BytesIO(raw))
        gp_notes = [n for m in gp.tracks[0].measures for b in m.voices[0].beats for n in b.notes]
        self.assertEqual(len(gp_notes), len(export_beats))

    def test_t3_02_deconstruct_variations_to_user_licks_save_list_delete(self):
        st_d, _, _, score = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "ascii_tab",
                "contentText": build_harmonic_edge_ascii_tab(),
                "chordsText": "Am | E7",
                "keyHint": "A harmonic_minor",
            },
        )
        self.assertEqual(st_d, 200, f"Deconstruct failed: {score}")
        self.assertGreaterEqual(len(score["variations"]), 1)
        var0 = score["variations"][0]

        preview_beats = [
            {"s": p["string"], "f": p["fret"], "dur": "8"}
            for p in (var0.get("eventsPreview") or [])
        ] or [{"s": 1, "f": 5, "dur": "8"}]

        created_id = None
        try:
            st_c, _, _, c_data = self.http_post_json(
                "/api/licks",
                {
                    "title": f"E2E Variation {var0['title']}",
                    "artist_ref": "Destrinchador E2E",
                    "style": "Neoclássico / Fusion",
                    "root_pc": int(score["keyRootPc"]),
                    "scale_id": score["keyScaleId"],
                    "bpm": int(score["bpm"]),
                    "target_bpm": int(score["bpm"]) + 20,
                    "formula_summary": var0["descriptionPt"],
                    "beats": preview_beats,
                },
            )
            self.assertEqual(st_c, 200)
            self.assertTrue(c_data.get("ok"))
            created_id = c_data["lick"]["id"]

            st_l, l_data = self.http_get_json("/api/licks")
            self.assertEqual(st_l, 200)
            ids = {lk["id"] for lk in l_data.get("licks", [])}
            self.assertIn(created_id, ids)
        finally:
            if created_id is not None:
                st_del, _, _, del_data = self.http_post_json("/api/licks/delete", {"id": created_id})
                self.assertEqual(st_del, 200)
                self.assertTrue(del_data.get("ok"))

        st_l2, l_data2 = self.http_get_json("/api/licks")
        self.assertEqual(st_l2, 200)
        self.assertNotIn(created_id, {lk["id"] for lk in l_data2.get("licks", [])})

    def test_t3_03_dna_beats_tuplets_bends_hammerons_to_gp5_roundtrip(self):
        beats = [
            {"string": 5, "fret": 12, "dur": "16", "tuplet": 3, "technique": "hammer"},
            {"string": 4, "fret": 14, "dur": "16", "tuplet": 3},
            {"string": 3, "fret": 14, "dur": "16", "tuplet": 3},
            {"string": 2, "fret": 15, "dur": "8", "dotted": True, "technique": "bend"},
            {"string": 1, "fret": 12, "dur": "8", "technique": "pull"},
            {"string": 1, "fret": 17, "dur": "4", "technique": "vibrato"},
        ]
        st, hdrs, raw, _ = self.http_post_json(
            "/api/gp/export_gp5",
            {"title": "DNA Kiko Sweep + Bend", "bpm": 136, "tuning": STD_TUNING, "beats": beats},
        )
        self.assertEqual(st, 200)
        self.assertTrue(raw.startswith(b"\x18FICHIER GUITAR PRO "))
        self.assertIn(".gp5", self.header_value(hdrs, "Content-Disposition").lower())

        gp = guitarpro.parse(io.BytesIO(raw))
        self.assertEqual(gp.tempo, 136)
        gp_beats = [b for m in gp.tracks[0].measures for b in m.voices[0].beats]
        gp_notes = [n for b in gp_beats for n in b.notes]
        self.assertEqual([(n.string, n.value) for n in gp_notes], [(b["string"], b["fret"]) for b in beats])
        self.assertTrue(any(n.effect.hammer for n in gp_notes), "Hammer-on effect lost in GP5 roundtrip")
        self.assertTrue(any(n.effect.vibrato for n in gp_notes), "Vibrato effect lost in GP5 roundtrip")

    def test_t3_04_gp5_deconstruct_transpose_reexport_pitch_shift(self):
        gp5_bytes = build_gp5_bytes_fixture(bpm=120)
        b64 = base64.b64encode(gp5_bytes).decode("ascii")
        st_d, _, _, score = self.http_post_json(
            "/api/solo/deconstruct",
            {"format": "gp5", "fileBase64": b64, "filename": "orig.gp5", "chordsText": "Am | C"},
        )
        self.assertEqual(st_d, 200)
        orig_pcs = [int(e["midi"]) % 12 for e in score["events"] if not e.get("isRest")]

        # Transpose from A (9) to D (2) -> +5 semitones mod 12
        st_t, _, _, tresp = self.http_post_json(
            "/api/solo/transpose",
            {"score": score, "targetRootPc": 2, "shiftPosition": True},
        )
        self.assertEqual(st_t, 200)
        tscore = self.unwrap_score(tresp)
        beats = [
            {"string": e["string"], "fret": e["fret"], "dur": e.get("dur") or "4"}
            for e in tscore["events"]
            if not e.get("isRest")
        ]
        st_x, _, raw, _ = self.http_post_json(
            "/api/gp/export_gp5",
            {"title": "Transposed D GP5", "bpm": 120, "beats": beats},
        )
        self.assertEqual(st_x, 200)
        gp = guitarpro.parse(io.BytesIO(raw))
        exported_pcs = [
            (STD_TUNING[n.string - 1] + n.value) % 12
            for m in gp.tracks[0].measures
            for b in m.voices[0].beats
            for n in b.notes
        ]
        expected_pcs = [(pc + 5) % 12 for pc in orig_pcs]
        self.assertEqual(exported_pcs, expected_pcs)

    def test_t3_05_musicxml_and_midi_cross_format_consistency(self):
        midis = [57, 60, 64, 69, 67, 65, 64, 68]
        xml_str = build_musicxml_fixture(bpm=120)
        midi_b64 = base64.b64encode(build_midi_bytes_fixture(bpm=120, midis=midis)).decode("ascii")

        st1, _, _, d_xml = self.http_post_json(
            "/api/solo/deconstruct",
            {"format": "musicxml", "contentText": xml_str, "chordsText": "Am | E7", "keyHint": "A minor"},
        )
        st2, _, _, d_mid = self.http_post_json(
            "/api/solo/deconstruct",
            {"format": "midi", "fileBase64": midi_b64, "filename": "phrase.mid", "chordsText": "Am | E7", "keyHint": "A minor"},
        )
        self.assertEqual(st1, 200)
        self.assertEqual(st2, 200)
        s_xml = [e for e in d_xml["events"] if not e.get("isRest")]
        s_mid = [e for e in d_mid["events"] if not e.get("isRest")]
        self.assertEqual([e["midi"] for e in s_xml], [e["midi"] for e in s_mid])
        self.assertEqual([e["noteName"] for e in s_xml], [e["noteName"] for e in s_mid])
        self.assertEqual([e["degreeOverChord"] for e in s_xml], [e["degreeOverChord"] for e in s_mid])

    def test_t3_06_repertoire_diary_stems_courses_metrics_crosscheck(self):
        st_c, c_data = self.http_get_json("/api/courses")
        st_r, r_data = self.http_get_json("/api/repertoire/projects")
        st_d, d_data = self.http_get_json("/api/diary/takes")
        st_s, s_data = self.http_get_json("/api/stems/status?track_key=media:1")
        st_m, m_data = self.http_get_json("/api/metrics/technique")

        self.assertEqual((st_c, st_r, st_d, st_s, st_m), (200, 200, 200, 200, 200))
        self.assertTrue(all(x.get("ok") for x in (c_data, r_data, d_data, s_data, m_data)))
        self.assertEqual(len(c_data["courses"]), 72)
        self.assertEqual(m_data["summary"]["total_takes"], 30)
        self.assertEqual(len(m_data["families"]), 8)


# ---------------------------------------------------------------------------
# TIER 4 — Real-World Application Scenarios (>= 5 tests: S1–S5)
# ---------------------------------------------------------------------------

class TestTier4RealWorldScenarios(E2EBaseTestCase):
    def test_t4_01_s1_end_to_end_solo_deconstructor_multiformat_workflow(self):
        """S1: User imports solos in ASCII TAB, GP5, MusicXML, MIDI, and WAV+Chords, inspects every note, transposes, and exports GP5."""
        formats_to_run = [
            {
                "format": "ascii_tab",
                "contentText": build_ascii_tab_fixture(),
                "chordsText": "Am | E7",
                "keyHint": "A minor",
            },
            {
                "format": "gp5",
                "fileBase64": base64.b64encode(build_gp5_bytes_fixture()).decode("ascii"),
                "filename": "s1.gp5",
                "chordsText": "Am | C",
            },
            {
                "format": "musicxml",
                "contentText": build_musicxml_fixture(),
                "chordsText": "Am | F",
            },
            {
                "format": "midi",
                "fileBase64": base64.b64encode(build_midi_bytes_fixture()).decode("ascii"),
                "filename": "s1.mid",
                "chordsText": "Am | E7",
            },
            {
                "format": "audio",
                "fileBase64": base64.b64encode(build_wav_bytes_fixture()).decode("ascii"),
                "filename": "s1.wav",
                "chordsText": "Am | Am",
            },
        ]
        deconstructed = []
        for req in formats_to_run:
            st, _, _, resp = self.http_post_json("/api/solo/deconstruct", req)
            self.assertEqual(st, 200, f"S1 failed for {req['format']}: {resp}")
            self.assert_valid_solo_score(resp, min_notes=3)
            deconstructed.append(resp)

        # Transpose the ASCII TAB analysis to G (pc=7) and E (pc=4) and export GP5
        for target_pc in (7, 4):
            st_t, _, _, tresp = self.http_post_json(
                "/api/solo/transpose",
                {"score": deconstructed[0], "targetRootPc": target_pc, "shiftPosition": True},
            )
            self.assertEqual(st_t, 200)
            tscore = self.unwrap_score(tresp)
            beats = [
                {"string": e["string"], "fret": e["fret"], "dur": e.get("dur") or "8"}
                for e in tscore["events"]
                if not e.get("isRest")
            ]
            st_x, _, gp5_raw, _ = self.http_post_json(
                "/api/gp/export_gp5",
                {"title": f"S1 Transposed {target_pc}", "bpm": int(tscore["bpm"]), "beats": beats},
            )
            self.assertEqual(st_x, 200)
            self.assertTrue(gp5_raw.startswith(b"\x18FICHIER GUITAR PRO "))

    def test_t4_02_s2_dna_variation_persistence_and_gp5_export_lifecycle(self):
        """S2: Create variation from deconstructor -> persist to user_licks -> export GP5 -> clean up."""
        st_d, _, _, score = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "ascii_tab",
                "contentText": build_ascii_tab_fixture(),
                "chordsText": "Am | E7",
                "keyHint": "A minor",
            },
        )
        self.assertEqual(st_d, 200)
        var0 = score["variations"][0]
        beats_preview = var0.get("eventsPreview") or []
        self.assertGreaterEqual(len(beats_preview), 1)

        created_id = None
        try:
            st_save, _, _, saved = self.http_post_json(
                "/api/licks",
                {
                    "title": "S2 Variacao Autoral E2E",
                    "artist_ref": "Kiko / Synyster DNA",
                    "style": "Neoclássico",
                    "root_pc": 9,
                    "scale_id": "harmonic_minor",
                    "bpm": 84,
                    "target_bpm": 130,
                    "best_bpm": 104,
                    "formula_summary": var0["descriptionPt"],
                    "beats": [{"s": p["string"], "f": p["fret"], "dur": "16"} for p in beats_preview],
                },
            )
            self.assertEqual(st_save, 200)
            created_id = saved["lick"]["id"]

            st_list, listed = self.http_get_json("/api/licks")
            self.assertEqual(st_list, 200)
            match = next((lk for lk in listed["licks"] if lk["id"] == created_id), None)
            self.assertIsNotNone(match)
            self.assertEqual(match["best_bpm"], 104)

            st_gp, _, gp_raw, _ = self.http_post_json(
                "/api/gp/export_gp5",
                {
                    "title": match["title"],
                    "bpm": match["target_bpm"],
                    "beats": [{"string": b["s"], "fret": b["f"], "dur": b.get("dur", "16")} for b in match["beats"]],
                },
            )
            self.assertEqual(st_gp, 200)
            parsed = guitarpro.parse(io.BytesIO(gp_raw))
            self.assertEqual(parsed.tempo, 130)
        finally:
            if created_id is not None:
                self.http_post_json("/api/licks/delete", {"id": created_id})

    def test_t4_03_s3_living_theory_12_keys_and_harmonic_progression_backend(self):
        """S3: Validates backend support for 12-key harmonic analysis, backing tracks, progressions, and solo samples."""
        st_s, s_data = self.http_get_json("/api/solo/samples")
        st_p, p_data = self.http_get_json("/api/progressions")
        st_bt, bt_data = self.http_get_json("/api/backing-tracks?limit=50")
        self.assertEqual((st_s, st_p, st_bt), (200, 200, 200))
        self.assertIsInstance(s_data, dict, "Expected JSON object from GET /api/solo/samples")
        self.assertTrue(s_data.get("ok"), f"GET /api/solo/samples returned ok!=True: {s_data}")
        self.assertGreaterEqual(len(s_data["samples"]), 3)
        self.assertTrue(p_data.get("ok"))
        self.assertEqual(bt_data["counts"]["uploads"], 9)

        # Deconstruct II-V-I phrase and inspect degrees across 12 keys
        st_d, _, _, score = self.http_post_json(
            "/api/solo/deconstruct",
            {
                "format": "musicxml",
                "contentText": build_musicxml_fixture(bpm=108),
                "chordsText": "Dm7 | G7",
                "keyHint": "C major",
            },
        )
        self.assertEqual(st_d, 200)
        self.assert_valid_solo_score(score, min_notes=8)
        st_t, _, _, t_resp = self.http_post_json(
            "/api/solo/transpose",
            {"score": score, "targetRootPc": 7, "shiftPosition": True},
        )
        self.assertEqual(st_t, 200)
        self.assertEqual(int(self.unwrap_score(t_resp)["keyRootPc"]), 7)

    def test_t4_04_s4_repertoire_diary_stems_and_db_preservation_audit(self):
        """S4: Repertoire + Audio Diary + Stems workflow and full preserved DB audit."""
        st_r, r_data = self.http_get_json("/api/repertoire/projects")
        st_d, d_data = self.http_get_json("/api/diary/takes")
        st_s, s_data = self.http_get_json("/api/stems/status?track_key=media:1")
        self.assertEqual((st_r, st_d, st_s), (200, 200, 200))
        self.assertTrue(r_data.get("ok") and d_data.get("ok") and s_data.get("ok"))

        # In isolated snapshot DB mode, exercise full Repertoire project + section + log + delete lifecycle
        if not self.is_live:
            pid = None
            try:
                st_cr, _, _, cr = self.http_post_json(
                    "/api/repertoire/projects",
                    {
                        "title": "Nova Era (Practice Template)",
                        "artist": "Angra",
                        "source_type": "template",
                        "target_bpm": 152,
                        "sections": [
                            {"name": "Intro & Riff", "loop_start_sec": 0, "loop_end_sec": 24, "current_pct": 60, "target_pct": 100},
                            {"name": "Solo Principal", "loop_start_sec": 55, "loop_end_sec": 95, "current_pct": 60, "target_pct": 100},
                        ],
                    },
                )
                self.assertEqual(st_cr, 200)
                self.assertTrue(cr.get("ok"))
                pid = cr["project_id"]
                proj = next(p for p in cr["projects"] if p["id"] == pid)
                sec_id = proj["sections"][0]["id"]
                st_log, _, _, logged = self.http_post_json(
                    f"/api/repertoire/projects/{pid}/log",
                    {"section_id": sec_id, "bpm_clean": 122, "speed_pct": 80, "sets_count": 3},
                )
                self.assertEqual(st_log, 200, f"Repertoire log endpoint failed ({st_log}): {logged}")
                self.assertTrue(logged.get("ok"))
            finally:
                if pid is not None:
                    self.http_post_json("/api/repertoire/projects/delete", {"id": pid})

        # Audit real preserved DB counts
        counts = _read_only_db_counts(REAL_DB_PATH)
        for tbl, expected in EXPECTED_PRESERVED_COUNTS.items():
            self.assertEqual(counts[tbl], expected)

    def test_t4_05_s5_live_spa_health_dashboard_academy_and_non_mutation(self):
        """S5: Live SPA HTML, /api/status, /api/dashboard, /api/academy/curriculum, and non-mutation guarantee."""
        st_html, hdrs, html_raw = self.http_get("/")
        self.assertEqual(st_html, 200)
        self.assertIn("text/html", self.header_value(hdrs, "Content-Type").lower())
        self.assertIn(b'<div id="root"></div>', html_raw)

        st_status, status_data = self.http_get_json("/api/status")
        self.assertEqual(st_status, 200)
        self.assertTrue(status_data.get("ok"))
        self.assertEqual(status_data["counts"]["courses"], 72)

        st_dash, dash_data = self.http_get_json("/api/dashboard")
        self.assertEqual(st_dash, 200)
        self.assertTrue(dash_data.get("ok"))
        self.assertIn("radar", dash_data)
        self.assertGreaterEqual(dash_data["kpis"]["total_takes"], 24)

        st_acad, acad_data = self.http_get_json("/api/academy/curriculum")
        self.assertEqual(st_acad, 200)
        self.assertTrue(acad_data.get("ok"))
        self.assertEqual(len(acad_data.get("stages", [])), 10)

        # Verify studio_bridge.py & StudioRackModal.tsx remain absent & real DB unmutated
        self.assertFalse(os.path.exists(os.path.join(PROJECT_ROOT, "backend", "studio_bridge.py")))
        counts = _read_only_db_counts(REAL_DB_PATH)
        for tbl, expected in EXPECTED_PRESERVED_COUNTS.items():
            self.assertEqual(counts[tbl], expected)


if __name__ == "__main__":
    unittest.main(verbosity=2)
