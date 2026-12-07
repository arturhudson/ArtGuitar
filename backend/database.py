r"""
ArtGuitar — Lean SQLite 3 Database Layer (Zero Telegram, Zero Heavy AI Bloat)
Stores sync folders, indexed local/Drive courses & media files, user lesson
progress, daily practice logs, saved modal progressions, converted PDF tabs,
and local app settings.
"""
import os
import re
import json
import sqlite3
import urllib.parse
from datetime import datetime, timedelta, timezone

APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(APP_DIR, "data")
BACKUPS_DIR = os.path.join(DATA_DIR, "backups")
USER_BT_DIR = os.path.join(DATA_DIR, "user_backing_tracks")
EVOLUTION_DIARY_DIR = os.path.join(DATA_DIR, "evolution_diary")
os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(BACKUPS_DIR, exist_ok=True)
os.makedirs(USER_BT_DIR, exist_ok=True)
os.makedirs(EVOLUTION_DIARY_DIR, exist_ok=True)
DB_PATH = os.path.join(DATA_DIR, "guitar_atelier.db")
LEGACY_DB_PATH = os.path.join(
    os.path.dirname(APP_DIR), "guitar-studys-pro-app", "data", "guitar_studys_pro.db"
)


def get_conn(db_path=None):
    conn = sqlite3.connect(db_path or DB_PATH, timeout=25.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db(db_path=None):
    conn = get_conn(db_path)
    cur = conn.cursor()

    cur.executescript("""
    CREATE TABLE IF NOT EXISTS sync_folders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        label TEXT NOT NULL,
        path TEXT NOT NULL UNIQUE,
        source_type TEXT NOT NULL DEFAULT 'local',
        enabled INTEGER NOT NULL DEFAULT 1,
        last_scan TEXT
    );

    CREATE TABLE IF NOT EXISTS courses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        instructor TEXT DEFAULT '',
        category TEXT DEFAULT 'Geral',
        source_type TEXT DEFAULT 'local',
        root_path TEXT DEFAULT '',
        cover_color TEXT DEFAULT '#f59e0b',
        video_count INTEGER DEFAULT 0,
        pdf_count INTEGER DEFAULT 0,
        gp_count INTEGER DEFAULT 0,
        audio_count INTEGER DEFAULT 0,
        image_count INTEGER DEFAULT 0,
        updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS media_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        course_id INTEGER,
        module_name TEXT DEFAULT 'Aulas Principais',
        display_name TEXT NOT NULL,
        filename TEXT NOT NULL,
        ext TEXT NOT NULL,
        media_type TEXT NOT NULL,
        full_path TEXT NOT NULL UNIQUE,
        rel_path TEXT DEFAULT '',
        size_bytes INTEGER DEFAULT 0,
        fingerprint TEXT DEFAULT '',
        is_duplicate INTEGER DEFAULT 0,
        source_type TEXT DEFAULT 'local',
        FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_media_course ON media_files(course_id);
    CREATE INDEX IF NOT EXISTS idx_media_type ON media_files(media_type);

    CREATE TABLE IF NOT EXISTS user_progress (
        item_key TEXT PRIMARY KEY,
        item_type TEXT NOT NULL,
        completed INTEGER DEFAULT 0,
        best_bpm INTEGER DEFAULT 0,
        notes TEXT DEFAULT '',
        updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS practice_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        minutes INTEGER DEFAULT 10,
        start_bpm INTEGER DEFAULT 0,
        end_bpm INTEGER DEFAULT 0,
        notes TEXT DEFAULT '',
        created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS saved_progressions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        tonic_pc INTEGER DEFAULT 0,
        home_mode TEXT DEFAULT 'major',
        chords_json TEXT NOT NULL,
        created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS converted_tabs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_media_id INTEGER,
        source_path TEXT DEFAULT '',
        source_hash TEXT DEFAULT '',
        pages_spec TEXT DEFAULT 'all',
        title TEXT NOT NULL,
        bpm INTEGER DEFAULT 100,
        tuning TEXT DEFAULT 'E4 B3 G3 D3 A2 E2',
        score_json TEXT NOT NULL,
        alphatex TEXT NOT NULL,
        gp5_path TEXT DEFAULT '',
        engine TEXT DEFAULT '',
        warnings_json TEXT DEFAULT '[]',
        created_at TEXT,
        updated_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_converted_media ON converted_tabs(source_media_id);

    CREATE TABLE IF NOT EXISTS performance_takes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_key TEXT NOT NULL,
        title TEXT NOT NULL,
        category TEXT DEFAULT 'lick',
        bpm INTEGER DEFAULT 100,
        overall_score INTEGER DEFAULT 0,
        grade TEXT DEFAULT 'B',
        pitch_score INTEGER DEFAULT 0,
        timing_score INTEGER DEFAULT 0,
        avg_offset_ms REAL DEFAULT 0,
        tendency TEXT DEFAULT 'tight',
        weakest_bar INTEGER DEFAULT 0,
        weak_bars_json TEXT DEFAULT '[]',
        notes_detail_json TEXT DEFAULT '[]',
        created_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_takes_key ON performance_takes(item_key);

    CREATE TABLE IF NOT EXISTS user_licks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        artist_ref TEXT DEFAULT 'Autoral',
        style TEXT DEFAULT 'Fusion / Moderno',
        root_pc INTEGER DEFAULT 9,
        scale_id TEXT DEFAULT 'dorian',
        bpm INTEGER DEFAULT 100,
        target_bpm INTEGER DEFAULT 120,
        best_bpm INTEGER DEFAULT 0,
        formula_summary TEXT DEFAULT '',
        beats_json TEXT NOT NULL,
        notes TEXT DEFAULT '',
        bookmarked INTEGER DEFAULT 0,
        created_at TEXT,
        updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
        item_key TEXT PRIMARY KEY,
        item_type TEXT NOT NULL,
        title TEXT NOT NULL,
        subtitle TEXT DEFAULT '',
        payload_json TEXT DEFAULT '{}',
        created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS fretboard_error_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mode TEXT NOT NULL,
        target_label TEXT NOT NULL,
        expected_pc INTEGER NOT NULL,
        played_pc INTEGER,
        string_idx INTEGER,
        fret INTEGER,
        input_source TEXT DEFAULT 'click',
        resolved INTEGER DEFAULT 0,
        created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_err_resolved ON fretboard_error_log(resolved, expected_pc);

    CREATE TABLE IF NOT EXISTS daily_challenge_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        day_key TEXT NOT NULL UNIQUE,
        score INTEGER NOT NULL,
        total INTEGER NOT NULL DEFAULT 5,
        duration_sec INTEGER DEFAULT 0,
        answers_json TEXT DEFAULT '[]',
        created_at TEXT NOT NULL
    );

    -- ArtGuitar OS Sprint 1: 3-Gate Stage Exams, Evolution Diary & Repertoire Projects
    CREATE TABLE IF NOT EXISTS stage_exam_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stage_id INTEGER NOT NULL UNIQUE,
        gate1_quiz_pct INTEGER DEFAULT 0,
        gate1_passed INTEGER DEFAULT 0,
        gate2_pitch_pct INTEGER DEFAULT 0,
        gate2_spread_ms REAL DEFAULT 999,
        gate2_bpm INTEGER DEFAULT 0,
        gate2_passed INTEGER DEFAULT 0,
        gate3_type TEXT DEFAULT '',
        gate3_score INTEGER DEFAULT 0,
        gate3_diary_id INTEGER,
        gate3_passed INTEGER DEFAULT 0,
        promoted INTEGER DEFAULT 0,
        updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evolution_diary_takes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stage_id INTEGER,
        project_id INTEGER,
        label TEXT NOT NULL,
        bpm INTEGER DEFAULT 0,
        duration_sec REAL DEFAULT 0,
        audio_filename TEXT NOT NULL,
        notes TEXT DEFAULT '',
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS repertoire_projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        artist TEXT DEFAULT '',
        source_type TEXT DEFAULT 'custom',
        source_ref TEXT DEFAULT '',
        target_bpm INTEGER DEFAULT 120,
        current_clean_bpm INTEGER DEFAULT 72,
        status TEXT DEFAULT 'active',
        notes TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS repertoire_sections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        loop_start_sec REAL DEFAULT 0,
        loop_end_sec REAL DEFAULT 0,
        target_pct INTEGER DEFAULT 100,
        current_pct INTEGER DEFAULT 60,
        best_clean_bpm INTEGER DEFAULT 0,
        sets_completed INTEGER DEFAULT 0,
        FOREIGN KEY(project_id) REFERENCES repertoire_projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS repertoire_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        section_id INTEGER,
        bpm_clean INTEGER NOT NULL,
        speed_pct INTEGER DEFAULT 100,
        sets_count INTEGER DEFAULT 3,
        notes TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        FOREIGN KEY(project_id) REFERENCES repertoire_projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_backing_tracks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        filename TEXT NOT NULL,
        ext TEXT NOT NULL,
        full_path TEXT NOT NULL UNIQUE,
        size_bytes INTEGER DEFAULT 0,
        source TEXT DEFAULT 'upload',
        root_pc INTEGER,
        scale_id TEXT DEFAULT '',
        bpm INTEGER DEFAULT 0,
        favorite INTEGER DEFAULT 0,
        created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS track_metadata_overrides (
        track_key TEXT PRIMARY KEY,
        title TEXT,
        root_pc INTEGER,
        scale_id TEXT,
        bpm INTEGER,
        favorite INTEGER DEFAULT 0,
        loop_a REAL,
        loop_b REAL,
        waveform_json TEXT DEFAULT '',
        candidates_json TEXT DEFAULT '',
        chords_json TEXT DEFAULT '',
        progressions_json TEXT DEFAULT '',
        chord_stats_json TEXT DEFAULT '',
        analyzed INTEGER DEFAULT 0,
        updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
    """)

    # Safe schema migration for existing DBs missing new analysis columns
    existing_ov_cols = {r["name"] for r in cur.execute("PRAGMA table_info(track_metadata_overrides)").fetchall()}
    if "waveform_json" not in existing_ov_cols:
        cur.execute("ALTER TABLE track_metadata_overrides ADD COLUMN waveform_json TEXT DEFAULT ''")
    if "candidates_json" not in existing_ov_cols:
        cur.execute("ALTER TABLE track_metadata_overrides ADD COLUMN candidates_json TEXT DEFAULT ''")
    if "chords_json" not in existing_ov_cols:
        cur.execute("ALTER TABLE track_metadata_overrides ADD COLUMN chords_json TEXT DEFAULT ''")
    if "progressions_json" not in existing_ov_cols:
        cur.execute("ALTER TABLE track_metadata_overrides ADD COLUMN progressions_json TEXT DEFAULT ''")
    if "chord_stats_json" not in existing_ov_cols:
        cur.execute("ALTER TABLE track_metadata_overrides ADD COLUMN chord_stats_json TEXT DEFAULT ''")
    if "analyzed" not in existing_ov_cols:
        cur.execute("ALTER TABLE track_metadata_overrides ADD COLUMN analyzed INTEGER DEFAULT 0")

    existing_take_cols = {r["name"] for r in cur.execute("PRAGMA table_info(performance_takes)").fetchall()}
    if "technique_family" not in existing_take_cols:
        cur.execute("ALTER TABLE performance_takes ADD COLUMN technique_family TEXT DEFAULT 'general'")

    tabs_dl = os.path.join(APP_DIR, "Tabs_Baixadas")
    os.makedirs(tabs_dl, exist_ok=True)

    default_folders = [
        ("Acervo Principal (Estudo Guitarra)", r"C:\Users\Artur\Desktop\Guitar\Estudo Guitarra", "local"),
        ("Meu Drive — Estudos Música", r"G:\Meu Drive\Estudos Música", "gdrive"),
        ("Biblioteca Google Drive (Guitarra e Violão)", r"G:\.shortcut-targets-by-id\1QxC7qEmPlFagdXbeckxZRDGggIaC5gvh\Guitarra e Violão", "gdrive"),
        ("Drive Plus — Cursos Completos de Guitarra", r"G:\.shortcut-targets-by-id\1LEGnYCvASuXJJHC2eV_-3i9RxnzHgo86\💎𝐃𝐑𝐈𝐕𝐄 𝐏𝐋𝐔𝐒 𝐌𝐔𝐒𝐈𝐂𝐀𝐒 𝐄 𝐄𝐒𝐓𝐑𝐔💎\Guitarra", "drive_plus"),
        ("Tabs Convertidas (Área de Trabalho)", r"C:\Users\Artur\Desktop\Tabs Convertidas", "converted"),
        ("Tabs Online Baixadas", tabs_dl, "local"),
    ]
    for lbl, fpath, stype in default_folders:
        cur.execute(
            "INSERT OR IGNORE INTO sync_folders (label, path, source_type, enabled) VALUES (?, ?, ?, 1)",
            (lbl, fpath, stype),
        )

    defaults = {
        "guitar_pro_path": r"C:\Program Files\Arobas Music\Guitar Pro 8\GuitarPro.exe",
        "ai_provider": "gemini",
        "ai_model": "gemini-2.5-pro",
        "video_cache_gb": "4",
    }
    for k, v in defaults.items():
        cur.execute("INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)", (k, v))

    from .curriculum_curator import init_conservatory_schema
    init_conservatory_schema(conn)

    conn.commit()
    conn.close()


def get_setting(key, default="", db_path=None):
    conn = get_conn(db_path)
    row = conn.execute("SELECT value FROM app_settings WHERE key=?", (key,)).fetchone()
    conn.close()
    return row["value"] if row else default


def set_setting(key, value, db_path=None):
    conn = get_conn(db_path)
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        (str(key), str(value if value is not None else "")),
    )
    conn.commit()
    conn.close()


def list_sync_folders(db_path=None):
    conn = get_conn(db_path)
    rows = [dict(r) for r in conn.execute("SELECT * FROM sync_folders ORDER BY id").fetchall()]
    conn.close()
    for r in rows:
        r["exists"] = bool(r.get("path") and os.path.isdir(r["path"]))
    return rows


def add_sync_folder(label, path, source_type="gdrive", db_path=None):
    clean_path = str(path or "").strip().strip('"').strip("'")
    if not clean_path:
        return {"ok": False, "error": "Informe o caminho da pasta (ex.: G:\\Meu Drive\\Estudos Música)."}
    clean_label = str(label or "").strip() or os.path.basename(clean_path.rstrip("\\/")) or "Nova Pasta"
    stype = str(source_type or "gdrive")
    if stype not in ("local", "gdrive", "drive_plus", "converted"):
        stype = "gdrive" if clean_path.upper().startswith("G:") else "local"
    conn = get_conn(db_path)
    conn.execute(
        """INSERT INTO sync_folders (label, path, source_type, enabled)
           VALUES (?, ?, ?, 1)
           ON CONFLICT(path) DO UPDATE SET label=excluded.label, source_type=excluded.source_type, enabled=1""",
        (clean_label, clean_path, stype),
    )
    conn.commit()
    conn.close()
    return {"ok": True, "folders": list_sync_folders(db_path), "exists": os.path.isdir(clean_path)}


def delete_sync_folder(folder_id, db_path=None):
    conn = get_conn(db_path)
    conn.execute("DELETE FROM sync_folders WHERE id=?", (int(folder_id),))
    conn.commit()
    conn.close()
    return {"ok": True, "folders": list_sync_folders(db_path)}


def save_progress(item_key, item_type, completed=None, best_bpm=None, notes=None, db_path=None):
    conn = get_conn(db_path)
    now = datetime.now().isoformat(timespec="seconds")
    existing = conn.execute("SELECT * FROM user_progress WHERE item_key=?", (item_key,)).fetchone()
    if existing:
        comp = existing["completed"] if completed is None else int(bool(completed))
        bpm = existing["best_bpm"] if best_bpm is None else max(int(existing["best_bpm"] or 0), int(best_bpm or 0))
        nt = existing["notes"] if notes is None else str(notes)
        conn.execute(
            "UPDATE user_progress SET completed=?, best_bpm=?, notes=?, updated_at=? WHERE item_key=?",
            (comp, bpm, nt, now, item_key),
        )
    else:
        conn.execute(
            "INSERT INTO user_progress (item_key, item_type, completed, best_bpm, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            (item_key, item_type, int(bool(completed)), int(best_bpm or 0), str(notes or ""), now),
        )
    conn.commit()
    conn.close()


def log_practice_session(title, minutes, start_bpm=0, end_bpm=0, notes="", db_path=None):
    conn = get_conn(db_path)
    now = datetime.now().isoformat(timespec="seconds")
    conn.execute(
        "INSERT INTO practice_sessions (title, minutes, start_bpm, end_bpm, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (str(title or "Sessão"), max(1, int(minutes or 1)), int(start_bpm or 0), int(end_bpm or 0), str(notes or ""), now),
    )
    conn.commit()
    conn.close()


def get_practice_summary(db_path=None):
    conn = get_conn(db_path)
    since = (datetime.now() - timedelta(days=7)).isoformat(timespec="seconds")
    week_min = conn.execute(
        "SELECT COALESCE(SUM(minutes), 0) FROM practice_sessions WHERE created_at >= ?", (since,)
    ).fetchone()[0]
    recent = [
        dict(r)
        for r in conn.execute("SELECT * FROM practice_sessions ORDER BY id DESC LIMIT 25").fetchall()
    ]
    dates = sorted(
        {r["created_at"][:10] for r in conn.execute("SELECT created_at FROM practice_sessions").fetchall() if r["created_at"]},
        reverse=True,
    )
    conn.close()

    streak = 0
    if dates:
        cur_day = datetime.now().date()
        for offset in range(len(dates) + 1):
            d_str = (cur_day - timedelta(days=offset)).isoformat()
            if d_str in dates:
                streak += 1
            elif offset == 0:
                continue  # allow today not practiced yet
            else:
                break

    return {"week_minutes": int(week_min or 0), "streak_days": streak, "recent": recent}


def list_saved_progressions(db_path=None):
    conn = get_conn(db_path)
    rows = conn.execute("SELECT * FROM saved_progressions ORDER BY id DESC LIMIT 60").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def save_progression(title, tonic_pc, home_mode, chords_json, db_path=None):
    conn = get_conn(db_path)
    now = datetime.now().isoformat(timespec="seconds")
    cur = conn.execute(
        "INSERT INTO saved_progressions (title, tonic_pc, home_mode, chords_json, created_at) VALUES (?, ?, ?, ?, ?)",
        (str(title), int(tonic_pc or 0), str(home_mode or "major"), str(chords_json), now),
    )
    pid = cur.lastrowid
    conn.commit()
    conn.close()
    return pid


def delete_progression(pid, db_path=None):
    conn = get_conn(db_path)
    conn.execute("DELETE FROM saved_progressions WHERE id=?", (int(pid),))
    conn.commit()
    conn.close()


def _hydrate_converted_tab(row):
    if not row:
        return None
    d = dict(row)
    try:
        d["warnings"] = json.loads(d.get("warnings_json") or "[]")
    except Exception:
        d["warnings"] = []
    return d


def save_converted_tab(
    title,
    bpm,
    tuning,
    score_json,
    alphatex,
    gp5_path="",
    source_media_id=None,
    source_path="",
    source_hash="",
    pages_spec="all",
    engine="",
    warnings=None,
    db_path=None,
):
    conn = get_conn(db_path)
    now = datetime.now().isoformat(timespec="seconds")
    warn_str = json.dumps(warnings or [], ensure_ascii=False)
    existing = None
    if source_media_id:
        existing = conn.execute(
            "SELECT id FROM converted_tabs WHERE source_media_id=? AND pages_spec=?",
            (int(source_media_id), str(pages_spec or "all")),
        ).fetchone()
    if existing:
        tid = existing["id"]
        conn.execute(
            """UPDATE converted_tabs
               SET title=?, bpm=?, tuning=?, score_json=?, alphatex=?, gp5_path=?,
                   source_path=?, source_hash=?, engine=?, warnings_json=?, updated_at=?
               WHERE id=?""",
            (
                str(title or "Tab Convertida"),
                int(bpm or 100),
                str(tuning or "E4 B3 G3 D3 A2 E2"),
                str(score_json),
                str(alphatex),
                str(gp5_path or ""),
                str(source_path or ""),
                str(source_hash or ""),
                str(engine or ""),
                warn_str,
                now,
                tid,
            ),
        )
    else:
        cur = conn.execute(
            """INSERT INTO converted_tabs
               (source_media_id, source_path, source_hash, pages_spec, title, bpm, tuning,
                score_json, alphatex, gp5_path, engine, warnings_json, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                int(source_media_id) if source_media_id else None,
                str(source_path or ""),
                str(source_hash or ""),
                str(pages_spec or "all"),
                str(title or "Tab Convertida"),
                int(bpm or 100),
                str(tuning or "E4 B3 G3 D3 A2 E2"),
                str(score_json),
                str(alphatex),
                str(gp5_path or ""),
                str(engine or ""),
                warn_str,
                now,
                now,
            ),
        )
        tid = cur.lastrowid
    conn.commit()
    row = conn.execute("SELECT * FROM converted_tabs WHERE id=?", (tid,)).fetchone()
    conn.close()
    return _hydrate_converted_tab(row)


def get_converted_tab(tab_id, db_path=None):
    conn = get_conn(db_path)
    row = conn.execute("SELECT * FROM converted_tabs WHERE id=?", (int(tab_id),)).fetchone()
    conn.close()
    return _hydrate_converted_tab(row)


def get_converted_tab_by_media(media_id, db_path=None):
    conn = get_conn(db_path)
    row = conn.execute(
        "SELECT * FROM converted_tabs WHERE source_media_id=? ORDER BY updated_at DESC LIMIT 1",
        (int(media_id),),
    ).fetchone()
    conn.close()
    return _hydrate_converted_tab(row)


def get_converted_tabs_media_map(db_path=None):
    conn = get_conn(db_path)
    rows = conn.execute(
        "SELECT id, source_media_id FROM converted_tabs WHERE source_media_id IS NOT NULL ORDER BY updated_at ASC"
    ).fetchall()
    conn.close()
    return {int(r["source_media_id"]): int(r["id"]) for r in rows}


def list_converted_tabs(db_path=None):
    conn = get_conn(db_path)
    rows = conn.execute(
        """SELECT id, source_media_id, source_path, pages_spec, title, bpm, tuning,
                  gp5_path, engine, warnings_json, created_at, updated_at
           FROM converted_tabs ORDER BY updated_at DESC LIMIT 120"""
    ).fetchall()
    conn.close()
    return [_hydrate_converted_tab(r) for r in rows]


def update_converted_tab(tab_id, alphatex=None, title=None, bpm=None, gp5_path=None, score_json=None, db_path=None):
    conn = get_conn(db_path)
    row = conn.execute("SELECT * FROM converted_tabs WHERE id=?", (int(tab_id),)).fetchone()
    if not row:
        conn.close()
        return None
    now = datetime.now().isoformat(timespec="seconds")
    conn.execute(
        """UPDATE converted_tabs
           SET title=?, bpm=?, alphatex=?, gp5_path=?, score_json=?, updated_at=?
           WHERE id=?""",
        (
            str(title if title is not None else row["title"]),
            int(bpm if bpm is not None else row["bpm"]),
            str(alphatex if alphatex is not None else row["alphatex"]),
            str(gp5_path if gp5_path is not None else row["gp5_path"]),
            str(score_json if score_json is not None else row["score_json"]),
            now,
            int(tab_id),
        ),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM converted_tabs WHERE id=?", (int(tab_id),)).fetchone()
    conn.close()
    return _hydrate_converted_tab(updated)


def delete_converted_tab(tab_id, db_path=None):
    conn = get_conn(db_path)
    conn.execute("DELETE FROM converted_tabs WHERE id=?", (int(tab_id),))
    conn.commit()
    conn.close()


# =============================================================================
# ARTGUITAR 2.0: PERFORMANCE TAKES, USER LICKS VAULT, BOOKMARKS & DASHBOARD
# =============================================================================
TECHNIQUE_FAMILY_SPECS = [
    {"id": "spider", "label": "Spider & Cromáticos", "tier_bpms": [70, 95, 120, 145]},
    {"id": "alternate_picking", "label": "Palhetada Alternada", "tier_bpms": [80, 105, 130, 160]},
    {"id": "legato", "label": "Ligados (H/P & Trills)", "tier_bpms": [75, 100, 125, 150]},
    {"id": "sweep_arpeggio", "label": "Sweep Picking & Arpejos", "tier_bpms": [70, 95, 120, 145]},
    {"id": "string_skipping", "label": "String Skipping", "tier_bpms": [68, 92, 116, 140]},
    {"id": "rhythm_riff", "label": "Rítmica, Palm Mute & Metal", "tier_bpms": [85, 115, 145, 175]},
    {"id": "tapping", "label": "Tapping 2 Mãos", "tier_bpms": [72, 96, 120, 145]},
    {"id": "enclosures", "label": "Enclosures & Desmecanização", "tier_bpms": [72, 96, 120, 145]},
]

_VALID_TECH_FAMILIES = {f["id"] for f in TECHNIQUE_FAMILY_SPECS} | {"hybrid_picking", "bends_vibrato", "general"}


def infer_technique_family(item_key="", title="", explicit_family=None):
    exp = str(explicit_family or "").strip().lower()
    if exp in _VALID_TECH_FAMILIES and exp != "general":
        return exp
    hay = f"{item_key or ''} {title or ''}".lower()
    if any(k in hay for k in ("spider", "aranha", "cromat", "cal_chromatic", "1-2-3-4")):
        return "spider"
    if any(k in hay for k in ("enclosure", "cerco", "desmec")):
        return "enclosures"
    if any(k in hay for k in ("tapping", "tap ", "pianist")):
        return "tapping"
    if any(k in hay for k in ("skip", "salto de corda", "string_skip")):
        return "string_skipping"
    if any(k in hay for k in ("sweep", "arpej", "arp", "tetrad")):
        return "sweep_arpeggio"
    if any(k in hay for k in ("legato", "hammer", "pull-off", "pulloff", "trill")):
        return "legato"
    if any(k in hay for k in ("gallop", "galope", "palm", "downpick", "riff", "rhythm", "ritm", "thrash", "metal")):
        return "rhythm_riff"
    if any(k in hay for k in ("alternate", "palhet", "3nps", "3-nps", "gilbert", "groups", "terca", "terça", "pent", "cal_pent")):
        return "alternate_picking"
    if any(k in hay for k in ("bend", "vibrato")):
        return "bends_vibrato"
    return exp if exp in _VALID_TECH_FAMILIES else "general"


def _compute_tier_for_bpm(clean_max_bpm, tier_bpms):
    bronze, silver, gold, master = tier_bpms
    if clean_max_bpm >= master:
        return "Mestre", master, 100
    if clean_max_bpm >= gold:
        pct = int(round(((clean_max_bpm - gold) / max(1, master - gold)) * 100))
        return "Ouro", master, max(0, min(99, pct))
    if clean_max_bpm >= silver:
        pct = int(round(((clean_max_bpm - silver) / max(1, gold - silver)) * 100))
        return "Prata", gold, max(0, min(99, pct))
    if clean_max_bpm >= bronze:
        pct = int(round(((clean_max_bpm - bronze) / max(1, silver - bronze)) * 100))
        return "Bronze", silver, max(0, min(99, pct))
    pct = int(round((clean_max_bpm / max(1, bronze)) * 100)) if clean_max_bpm > 0 else 0
    return "Iniciante", bronze, max(0, min(99, pct))


def save_performance_take(
    item_key,
    title,
    category="lick",
    bpm=100,
    overall_score=0,
    grade="B",
    pitch_score=0,
    timing_score=0,
    avg_offset_ms=0.0,
    tendency="tight",
    weakest_bar=0,
    weak_bars=None,
    notes_detail=None,
    technique_family=None,
    db_path=None,
):
    conn = get_conn(db_path)
    now = datetime.now().isoformat(timespec="seconds")
    fam = infer_technique_family(item_key, title, technique_family)
    cur = conn.execute(
        """INSERT INTO performance_takes
           (item_key, title, category, bpm, overall_score, grade, pitch_score, timing_score,
            avg_offset_ms, tendency, weakest_bar, weak_bars_json, notes_detail_json, technique_family, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            str(item_key or "custom"),
            str(title or "Take"),
            str(category or "lick"),
            int(bpm or 100),
            max(0, min(100, int(round(overall_score or 0)))),
            str(grade or "B")[:2],
            max(0, min(100, int(round(pitch_score or 0)))),
            max(0, min(100, int(round(timing_score or 0)))),
            round(float(avg_offset_ms or 0.0), 1),
            str(tendency or "tight"),
            int(weakest_bar or 0),
            json.dumps(weak_bars or [], ensure_ascii=False),
            json.dumps((notes_detail or [])[:120], ensure_ascii=False),
            fam,
            now,
        ),
    )
    tid = cur.lastrowid
    conn.commit()
    row = conn.execute("SELECT * FROM performance_takes WHERE id=?", (tid,)).fetchone()
    conn.close()
    return _hydrate_take(row)


def _hydrate_take(row):
    if not row:
        return None
    d = dict(row)
    d["technique_family"] = infer_technique_family(
        d.get("item_key", ""),
        d.get("title", ""),
        d.get("technique_family"),
    )
    try:
        d["weak_bars"] = json.loads(d.get("weak_bars_json") or "[]")
    except Exception:
        d["weak_bars"] = []
    try:
        d["notes_detail"] = json.loads(d.get("notes_detail_json") or "[]")
    except Exception:
        d["notes_detail"] = []
    return d


def list_performance_takes(item_key=None, limit=30, db_path=None):
    conn = get_conn(db_path)
    if item_key:
        rows = conn.execute(
            "SELECT * FROM performance_takes WHERE item_key=? ORDER BY id DESC LIMIT ?",
            (str(item_key), int(limit)),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM performance_takes ORDER BY id DESC LIMIT ?",
            (int(limit),),
        ).fetchall()
    conn.close()
    return [_hydrate_take(r) for r in rows]


def get_technique_metrics(db_path=None):
    conn = get_conn(db_path)
    rows = conn.execute(
        """SELECT id, item_key, title, bpm, overall_score, pitch_score, timing_score,
                  avg_offset_ms, technique_family, created_at
           FROM performance_takes
           ORDER BY id ASC"""
    ).fetchall()
    conn.close()

    by_family = {spec["id"]: [] for spec in TECHNIQUE_FAMILY_SPECS}
    all_takes = []
    for r in rows:
        fam = infer_technique_family(r["item_key"], r["title"], r["technique_family"])
        item = {
            "id": int(r["id"]),
            "bpm": int(r["bpm"] or 0),
            "score": int(r["overall_score"] or 0),
            "pitch_score": int(r["pitch_score"] or 0),
            "timing_score": int(r["timing_score"] or 0),
            "avg_offset_ms": round(float(r["avg_offset_ms"] or 0.0), 1),
            "created_at": str(r["created_at"] or ""),
        }
        all_takes.append(item)
        if fam in by_family:
            by_family[fam].append(item)

    families = []
    mastered_count = 0
    for spec in TECHNIQUE_FAMILY_SPECS:
        fid = spec["id"]
        takes = by_family[fid]
        cnt = len(takes)
        clean_bpms = [t["bpm"] for t in takes if t["score"] >= 85]
        clean_max = max(clean_bpms) if clean_bpms else 0
        best_score = max((t["score"] for t in takes), default=0)
        avg_score = round(sum(t["score"] for t in takes) / cnt) if cnt else 0
        avg_pitch = round(sum(t["pitch_score"] for t in takes) / cnt) if cnt else 0
        avg_timing = round(sum(t["timing_score"] for t in takes) / cnt) if cnt else 0
        avg_off = round(sum(t["avg_offset_ms"] for t in takes) / cnt, 1) if cnt else 0.0
        tendency = "rush" if avg_off < -12 else ("drag" if avg_off > 12 else "tight")
        tier, next_tier_bpm, progress_pct = _compute_tier_for_bpm(clean_max, spec["tier_bpms"])
        if tier in ("Ouro", "Mestre"):
            mastered_count += 1
        families.append(
            {
                "id": fid,
                "label": spec["label"],
                "tier_bpms": spec["tier_bpms"],
                "takes_count": cnt,
                "clean_max_bpm": clean_max,
                "best_score": best_score,
                "avg_score": avg_score,
                "avg_pitch": avg_pitch,
                "avg_timing": avg_timing,
                "avg_offset_ms": avg_off,
                "tendency": tendency,
                "tier": tier,
                "next_tier_bpm": next_tier_bpm,
                "tier_progress_pct": progress_pct,
                "history": takes[-12:],
            }
        )

    total_takes = len(all_takes)
    avg_overall = round(sum(t["score"] for t in all_takes) / total_takes) if total_takes else 0
    avg_pitch_all = round(sum(t["pitch_score"] for t in all_takes) / total_takes) if total_takes else 0
    avg_timing_all = round(sum(t["timing_score"] for t in all_takes) / total_takes) if total_takes else 0
    avg_off_all = round(sum(t["avg_offset_ms"] for t in all_takes) / total_takes, 1) if total_takes else 0.0
    global_tendency = "rush" if avg_off_all < -12 else ("drag" if avg_off_all > 12 else "tight")
    clean_record = max((t["bpm"] for t in all_takes if t["score"] >= 85), default=0)

    # Identify up to 3 priority bottlenecks (weakest practiced families first, then untried core families)
    tried_fams = sorted([f for f in families if f["takes_count"] > 0], key=lambda x: (x["avg_score"], x["clean_max_bpm"]))
    untried_fams = [f for f in families if f["takes_count"] == 0]
    bottlenecks = []
    for f in tried_fams:
        if len(bottlenecks) >= 3:
            break
        if f["avg_score"] < 88 or f["clean_max_bpm"] < f["tier_bpms"][1]:
            if f["tendency"] == "rush":
                reason = f"Tendência a correr ({f['avg_offset_ms']}ms) • média {f['avg_score']}%"
            elif f["tendency"] == "drag":
                reason = f"Tendência a atrasar (+{f['avg_offset_ms']}ms) • média {f['avg_score']}%"
            else:
                reason = f"Precisão média {f['avg_score']}% • recorde limpo {f['clean_max_bpm']} BPM"
            suggested_bpm = max(60, f["clean_max_bpm"] + 4) if f["clean_max_bpm"] > 0 else f["tier_bpms"][0]
            bottlenecks.append({"id": f["id"], "label": f["label"], "reason": reason, "suggested_bpm": suggested_bpm})
    for f in untried_fams:
        if len(bottlenecks) >= 3:
            break
        bottlenecks.append(
            {
                "id": f["id"],
                "label": f["label"],
                "reason": "Nenhum take calibrado ainda nesta técnica",
                "suggested_bpm": f["tier_bpms"][0],
            }
        )

    return {
        "ok": True,
        "summary": {
            "total_takes": total_takes,
            "avg_overall_score": avg_overall,
            "avg_pitch_score": avg_pitch_all,
            "avg_timing_score": avg_timing_all,
            "avg_offset_ms": avg_off_all,
            "global_tendency": global_tendency,
            "clean_record_bpm": clean_record,
            "mastered_families_count": mastered_count,
        },
        "bottlenecks": bottlenecks,
        "families": families,
    }


def save_user_lick(
    title,
    beats,
    artist_ref="Autoral",
    style="Fusion / Moderno",
    root_pc=9,
    scale_id="dorian",
    bpm=100,
    target_bpm=120,
    best_bpm=0,
    formula_summary="",
    notes="",
    lick_id=None,
    db_path=None,
):
    conn = get_conn(db_path)
    now = datetime.now().isoformat(timespec="seconds")
    beats_str = beats if isinstance(beats, str) else json.dumps(beats or [], ensure_ascii=False)
    if lick_id:
        conn.execute(
            """UPDATE user_licks
               SET title=?, artist_ref=?, style=?, root_pc=?, scale_id=?, bpm=?, target_bpm=?,
                   best_bpm=MAX(best_bpm, ?), formula_summary=?, beats_json=?, notes=?, updated_at=?
               WHERE id=?""",
            (
                str(title or "Meu Lick"),
                str(artist_ref or "Autoral"),
                str(style or "Fusion"),
                int(root_pc or 0),
                str(scale_id or "dorian"),
                int(bpm or 100),
                int(target_bpm or 120),
                int(best_bpm or 0),
                str(formula_summary or ""),
                beats_str,
                str(notes or ""),
                now,
                int(lick_id),
            ),
        )
        lid = int(lick_id)
    else:
        cur = conn.execute(
            """INSERT INTO user_licks
               (title, artist_ref, style, root_pc, scale_id, bpm, target_bpm, best_bpm,
                formula_summary, beats_json, notes, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                str(title or "Meu Lick"),
                str(artist_ref or "Autoral"),
                str(style or "Fusion"),
                int(root_pc or 0),
                str(scale_id or "dorian"),
                int(bpm or 100),
                int(target_bpm or 120),
                int(best_bpm or 0),
                str(formula_summary or ""),
                beats_str,
                str(notes or ""),
                now,
                now,
            ),
        )
        lid = cur.lastrowid
    conn.commit()
    row = conn.execute("SELECT * FROM user_licks WHERE id=?", (lid,)).fetchone()
    conn.close()
    return _hydrate_user_lick(row)


def _hydrate_user_lick(row):
    if not row:
        return None
    d = dict(row)
    try:
        d["beats"] = json.loads(d.get("beats_json") or "[]")
    except Exception:
        d["beats"] = []
    return d


def list_user_licks(db_path=None):
    conn = get_conn(db_path)
    rows = conn.execute("SELECT * FROM user_licks ORDER BY updated_at DESC, id DESC LIMIT 120").fetchall()
    conn.close()
    return [_hydrate_user_lick(r) for r in rows]


def delete_user_lick(lick_id, db_path=None):
    conn = get_conn(db_path)
    conn.execute("DELETE FROM user_licks WHERE id=?", (int(lick_id),))
    conn.commit()
    conn.close()


def toggle_bookmark(item_key, item_type, title, subtitle="", payload=None, db_path=None):
    conn = get_conn(db_path)
    existing = conn.execute("SELECT item_key FROM bookmarks WHERE item_key=?", (str(item_key),)).fetchone()
    if existing:
        conn.execute("DELETE FROM bookmarks WHERE item_key=?", (str(item_key),))
        conn.commit()
        conn.close()
        return {"ok": True, "bookmarked": False}
    now = datetime.now().isoformat(timespec="seconds")
    conn.execute(
        "INSERT INTO bookmarks (item_key, item_type, title, subtitle, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (str(item_key), str(item_type), str(title), str(subtitle or ""), json.dumps(payload or {}, ensure_ascii=False), now),
    )
    conn.commit()
    conn.close()
    return {"ok": True, "bookmarked": True}


def list_bookmarks(db_path=None):
    conn = get_conn(db_path)
    rows = conn.execute("SELECT * FROM bookmarks ORDER BY created_at DESC LIMIT 40").fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        try:
            d["payload"] = json.loads(d.get("payload_json") or "{}")
        except Exception:
            d["payload"] = {}
        out.append(d)
    return out


def get_dashboard_telemetry(db_path=None):
    """Computes real 6-axis Mastery Radar, recent takes, trends, bookmarks & practice stats."""
    practice = get_practice_summary(db_path)
    takes = list_performance_takes(limit=24, db_path=db_path)
    user_licks = list_user_licks(db_path)
    bookmarks = list_bookmarks(db_path)

    conn = get_conn(db_path)
    completed_lessons = conn.execute("SELECT COUNT(*) FROM user_progress WHERE completed=1").fetchone()[0]
    best_bpm_row = conn.execute("SELECT MAX(best_bpm) FROM user_progress").fetchone()[0] or 0
    saved_progs_cnt = conn.execute("SELECT COUNT(*) FROM saved_progressions").fetchone()[0]
    converted_cnt = conn.execute("SELECT COUNT(*) FROM converted_tabs").fetchone()[0]
    courses_cnt = conn.execute("SELECT COUNT(*) FROM courses").fetchone()[0]
    last_progress = conn.execute("SELECT * FROM user_progress ORDER BY updated_at DESC LIMIT 1").fetchone()
    conn.close()

    # Compute 6-axis Skill Radar (0..100) from REAL user telemetry (with sensible baseline)
    recent10 = takes[:10]
    avg_pitch = round(sum(t["pitch_score"] for t in recent10) / len(recent10)) if recent10 else 0
    avg_timing = round(sum(t["timing_score"] for t in recent10) / len(recent10)) if recent10 else 0
    avg_overall = round(sum(t["overall_score"] for t in recent10) / len(recent10)) if recent10 else 0
    max_take_bpm = max((t["bpm"] for t in takes), default=0)
    peak_bpm = max(int(best_bpm_row), int(max_take_bpm))

    technique_speed = min(100, int(round((peak_bpm / 160.0) * 65 + min(35, len(takes) * 4)))) if (peak_bpm or takes) else 18
    timing_precision = avg_timing if recent10 else 20
    pitch_accuracy = avg_pitch if recent10 else 22
    fretboard_mastery = min(100, 15 + int(completed_lessons * 2.2) + len(user_licks) * 4)
    harmony_theory = min(100, 15 + saved_progs_cnt * 10 + int(completed_lessons * 1.5))
    repertoire_courses = min(100, 12 + converted_cnt * 8 + min(40, int(practice["week_minutes"] * 0.4)) + (15 if courses_cnt > 0 else 0))

    avg_offset_ms = round(sum(t["avg_offset_ms"] for t in recent10) / len(recent10), 1) if recent10 else 0.0
    tendency = "tight"
    if avg_offset_ms <= -18:
        tendency = "rush"
    elif avg_offset_ms >= 18:
        tendency = "drag"

    from .curriculum_curator import (
        compute_conservatory_radar,
        get_or_create_today_session,
        get_student_profile,
    )
    conn_c = get_conn(db_path)
    try:
        conservatory_radar = compute_conservatory_radar(conn_c)
        student_profile = get_student_profile(conn_c)
        today_session = get_or_create_today_session(conn_c)
    finally:
        conn_c.close()

    return {
        "ok": True,
        "radar": {
            "technique_speed": technique_speed,
            "timing_precision": timing_precision,
            "pitch_accuracy": pitch_accuracy,
            "fretboard_mastery": fretboard_mastery,
            "harmony_theory": harmony_theory,
            "repertoire_courses": repertoire_courses,
        },
        "conservatory_radar": conservatory_radar,
        "profile": student_profile,
        "today_session": today_session,
        "kpis": {
            "completed_lessons": int(completed_lessons),
            "total_takes": len(takes),
            "avg_score": avg_overall,
            "avg_offset_ms": avg_offset_ms,
            "tendency": tendency,
            "peak_bpm": peak_bpm,
            "week_minutes": practice["week_minutes"],
            "streak_days": practice["streak_days"],
            "user_licks_count": len(user_licks),
            "saved_progressions": int(saved_progs_cnt),
            "converted_tabs": int(converted_cnt),
        },
        "recent_takes": takes[:10],
        "recent_sessions": practice["recent"][:8],
        "bookmarks": bookmarks,
        "last_progress": dict(last_progress) if last_progress else None,
    }


def import_legacy_progress(db_path=None, legacy_path=None):
    src_path = legacy_path or LEGACY_DB_PATH
    if not os.path.isfile(src_path):
        return {"ok": False, "error": "Banco de dados do app anterior não encontrado."}

    src = sqlite3.connect(src_path)
    src.row_factory = sqlite3.Row
    dst = get_conn(db_path)
    imported = 0

    try:
        rows = src.execute("SELECT item_key, item_type, completed, best_bpm, notes, updated_at FROM user_progress").fetchall()
        for r in rows:
            dst.execute(
                """INSERT INTO user_progress (item_key, item_type, completed, best_bpm, notes, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?)
                   ON CONFLICT(item_key) DO UPDATE SET
                     completed=MAX(user_progress.completed, excluded.completed),
                     best_bpm=MAX(user_progress.best_bpm, excluded.best_bpm)""",
                (r["item_key"], r["item_type"], r["completed"], r["best_bpm"] or 0, r["notes"] or "", r["updated_at"] or ""),
            )
            imported += 1

        prows = src.execute("SELECT title, minutes, start_bpm, end_bpm, notes, created_at FROM practice_sessions").fetchall()
        existing_cnt = dst.execute("SELECT COUNT(*) FROM practice_sessions").fetchone()[0]
        if existing_cnt == 0:
            for p in prows:
                dst.execute(
                    "INSERT INTO practice_sessions (title, minutes, start_bpm, end_bpm, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (p["title"], p["minutes"], p["start_bpm"] or 0, p["end_bpm"] or 0, p["notes"] or "", p["created_at"] or ""),
                )
                imported += 1
        dst.commit()
    finally:
        src.close()
        dst.close()

    return {"ok": True, "imported": imported}


# ============================================================================
# BACKING TRACKS LIBRARY (907+ Indexed Audios + Permanent User Uploads/Loops)
# ============================================================================

_NOTE_PC_MAP = {
    "C": 0, "B#": 0,
    "C#": 1, "DB": 1,
    "D": 2,
    "D#": 3, "EB": 3,
    "E": 4, "FB": 4,
    "F": 5, "E#": 5,
    "F#": 6, "GB": 6,
    "G": 7,
    "G#": 8, "AB": 8,
    "A": 9,
    "A#": 10, "BB": 10,
    "B": 11, "CB": 11,
}

_ALLOWED_AUDIO_EXTS = {".mp3", ".wav", ".ogg", ".flac", ".m4a", ".aac", ".webm"}


def _clean_audio_label(raw: str) -> str:
    s = str(raw or "").replace("+", " ").replace("_", " ")
    s = re.sub(r"\s*-\s*By\s+@\S+.*$", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\s+", " ", s).strip(" -")
    return s or str(raw or "Faixa")


def detect_key_and_scale_from_name(name: str):
    """Best-effort musical parser extracting Key (0..11), Scale ID & BPM from filenames."""
    clean = _clean_audio_label(name)
    low = clean.lower()

    is_drum = bool(re.search(r"\b(drum|bateria|click|metronome|metrônomo|beat\s*-?\s*drum)\b", low))

    bpm = 0
    m_bpm = re.search(r"\b(\d{2,3})\s*bpm\b|\bbpm\s*(\d{2,3})\b", low)
    if m_bpm:
        val = int(m_bpm.group(1) or m_bpm.group(2))
        if 40 <= val <= 240:
            bpm = val

    root_pc = None
    scale_id = ""

    # 1) Explicit bracketed/parenthesized key: [C Minor], (E), [Am], (F#m), [G Dorian]
    m_br = re.search(
        r"[\[\(]\s*([A-G](?:#|b)?)\s*(min(?:or)?|maj(?:or)?|m7|m|7|dorian|d[oó]rico|mixolydian|mixol[ií]dio|lydian|l[ií]dio|phrygian|fr[ií]gio|blues|pent)?\s*[\]\)]",
        clean,
        flags=re.IGNORECASE,
    )
    # 2) Explicit chord/key token: "sur C7", "in Am", "em Dm", "C Minor", "F# Dorian", "A7 Backing"
    m_kw = re.search(
        r"(?:^|[\s\-_/(])([A-G](?:#|b)?)(?:\s+(minor|menor|major|maior|dorian|d[oó]rico|mixolydian|mixol[ií]dio|lydian|l[ií]dio|phrygian|fr[ií]gio|blues)|(m7|m|maj7|7))(?=$|[\s\-_/)\]])",
        clean,
        flags=re.IGNORECASE,
    )
    # 3) "in G" / "em E" / "key of D"
    m_in = re.search(r"\b(?:in|em|tom|key(?:\s+of)?)\s+([A-G](?:#|b)?)\b", clean, flags=re.IGNORECASE)

    qual = ""
    note_tok = ""
    if m_br:
        note_tok = m_br.group(1)
        qual = (m_br.group(2) or "").lower()
    elif m_kw:
        note_tok = m_kw.group(1)
        qual = (m_kw.group(2) or m_kw.group(3) or "").lower()
    elif m_in:
        note_tok = m_in.group(1)

    if note_tok:
        norm = note_tok[0].upper() + (note_tok[1].upper() if len(note_tok) > 1 else "")
        root_pc = _NOTE_PC_MAP.get(norm)

    if "dorian" in low or "dórico" in low or "dorico" in low or qual in ("dorian", "dórico", "dorico"):
        scale_id = "dorian"
    elif "mixolydian" in low or "mixolídio" in low or "mixolidio" in low or qual in ("mixolydian", "mixolídio", "mixolidio", "7"):
        scale_id = "mixolydian"
    elif "lydian" in low or "lídio" in low or "lidio" in low or qual in ("lydian", "lídio", "lidio"):
        scale_id = "lydian"
    elif "phrygian" in low or "frígio" in low or "frigio" in low:
        scale_id = "phrygian"
    elif "blues" in low and (qual in ("m", "m7", "min", "minor", "menor") or "minor" in low or "menor" in low):
        scale_id = "blues_minor"
    elif "blues" in low:
        scale_id = "blues_minor"
    elif qual in ("m", "m7", "min", "minor", "menor") or "minor" in low or "menor" in low:
        scale_id = "minor"
    elif qual in ("maj", "maj7", "major", "maior") or "major" in low or "maior" in low:
        scale_id = "major"
    elif root_pc is not None:
        scale_id = "minor"

    return {
        "root_pc": root_pc,
        "scale_id": scale_id,
        "bpm": bpm,
        "is_drum_loop": is_drum,
    }


def list_backing_tracks(q="", course_id=None, kind="all", limit=250, db_path=None):
    conn = get_conn(db_path)
    ov_rows = conn.execute("SELECT * FROM track_metadata_overrides").fetchall()
    overrides = {r["track_key"]: dict(r) for r in ov_rows}

    user_rows = conn.execute("SELECT * FROM user_backing_tracks ORDER BY id DESC").fetchall()
    media_rows = conn.execute(
        """SELECT m.id, m.course_id, m.display_name, m.filename, m.ext, m.full_path,
                  m.rel_path, m.size_bytes, c.title AS course_title
           FROM media_files m
           LEFT JOIN courses c ON c.id = m.course_id
           WHERE m.media_type = 'audio' AND m.is_duplicate = 0"""
    ).fetchall()
    course_rows = conn.execute(
        """SELECT c.id, c.title, COUNT(*) AS cnt
           FROM media_files m
           JOIN courses c ON c.id = m.course_id
           WHERE m.media_type = 'audio' AND m.is_duplicate = 0
           GROUP BY c.id, c.title
           ORDER BY cnt DESC, c.title ASC"""
    ).fetchall()
    conn.close()

    items = []

    for u in user_rows:
        tkey = f"user:{u['id']}"
        ov = overrides.get(tkey, {})
        det = detect_key_and_scale_from_name(u["title"])
        rpc = ov.get("root_pc") if ov.get("root_pc") is not None else (u["root_pc"] if u["root_pc"] is not None else det["root_pc"])
        sc = ov.get("scale_id") or u["scale_id"] or det["scale_id"]
        bpm_val = ov.get("bpm") if ov.get("bpm") else (u["bpm"] or det["bpm"])
        fav = bool(ov.get("favorite") if "favorite" in ov else u["favorite"])
        wf = []
        cands = []
        chords_list = []
        progs_list = []
        cstats_list = []
        try:
            if ov.get("waveform_json"):
                wf = json.loads(ov["waveform_json"])
        except Exception:
            wf = []
        try:
            if ov.get("candidates_json"):
                cands = json.loads(ov["candidates_json"])
        except Exception:
            cands = []
        try:
            if ov.get("chords_json"):
                chords_list = json.loads(ov["chords_json"])
        except Exception:
            chords_list = []
        try:
            if ov.get("progressions_json"):
                progs_list = json.loads(ov["progressions_json"])
        except Exception:
            progs_list = []
        try:
            if ov.get("chord_stats_json"):
                cstats_list = json.loads(ov["chord_stats_json"])
        except Exception:
            cstats_list = []
        items.append({
            "track_key": tkey,
            "id": u["id"],
            "source": u["source"] or "upload",
            "can_delete": True,
            "title": ov.get("title") or u["title"],
            "filename": u["filename"],
            "ext": u["ext"],
            "course_id": None,
            "course_title": "Meu Looper" if u["source"] == "looper" else "Minhas Importadas",
            "full_path": u["full_path"],
            "audio_url": f"/api/file?path={urllib.parse.quote(u['full_path'])}",
            "size_bytes": int(u["size_bytes"] or 0),
            "root_pc": rpc,
            "scale_id": sc,
            "bpm": int(bpm_val or 0),
            "is_drum_loop": det["is_drum_loop"],
            "favorite": fav,
            "loop_a": ov.get("loop_a"),
            "loop_b": ov.get("loop_b"),
            "waveform": wf,
            "candidates": cands,
            "chords": chords_list,
            "progressions": progs_list,
            "chord_stats": cstats_list,
            "analyzed": bool(ov.get("analyzed", 0)) and len(chords_list) > 0,
        })

    for m in media_rows:
        tkey = f"media:{m['id']}"
        ov = overrides.get(tkey, {})
        clean_title = _clean_audio_label(m["display_name"])
        det = detect_key_and_scale_from_name(clean_title + " " + (m["rel_path"] or ""))
        rpc = ov.get("root_pc") if ov.get("root_pc") is not None else det["root_pc"]
        sc = ov.get("scale_id") or det["scale_id"]
        bpm_val = ov.get("bpm") if ov.get("bpm") else det["bpm"]
        fav = bool(ov.get("favorite", 0))
        wf = []
        cands = []
        chords_list = []
        progs_list = []
        cstats_list = []
        try:
            if ov.get("waveform_json"):
                wf = json.loads(ov["waveform_json"])
        except Exception:
            wf = []
        try:
            if ov.get("candidates_json"):
                cands = json.loads(ov["candidates_json"])
        except Exception:
            cands = []
        try:
            if ov.get("chords_json"):
                chords_list = json.loads(ov["chords_json"])
        except Exception:
            chords_list = []
        try:
            if ov.get("progressions_json"):
                progs_list = json.loads(ov["progressions_json"])
        except Exception:
            progs_list = []
        try:
            if ov.get("chord_stats_json"):
                cstats_list = json.loads(ov["chord_stats_json"])
        except Exception:
            cstats_list = []
        items.append({
            "track_key": tkey,
            "id": m["id"],
            "source": "library",
            "can_delete": False,
            "title": ov.get("title") or clean_title,
            "filename": m["filename"],
            "ext": m["ext"],
            "course_id": m["course_id"],
            "course_title": m["course_title"] or "Acervo Local",
            "full_path": m["full_path"],
            "audio_url": f"/api/file?path={urllib.parse.quote(m['full_path'])}",
            "size_bytes": int(m["size_bytes"] or 0),
            "root_pc": rpc,
            "scale_id": sc,
            "bpm": int(bpm_val or 0),
            "is_drum_loop": det["is_drum_loop"],
            "favorite": fav,
            "loop_a": ov.get("loop_a"),
            "loop_b": ov.get("loop_b"),
            "waveform": wf,
            "candidates": cands,
            "chords": chords_list,
            "progressions": progs_list,
            "chord_stats": cstats_list,
            "analyzed": bool(ov.get("analyzed", 0)) and len(chords_list) > 0,
        })

    counts = {
        "total": len(items),
        "uploads": sum(1 for x in items if x["source"] in ("upload", "looper")),
        "favorites": sum(1 for x in items if x["favorite"]),
        "drums": sum(1 for x in items if x["is_drum_loop"]),
        "bt": sum(1 for x in items if not x["is_drum_loop"]),
    }

    q_low = (q or "").strip().lower()
    filtered = []
    for it in items:
        if kind == "uploads" and it["source"] not in ("upload", "looper"):
            continue
        if kind == "favorites" and not it["favorite"]:
            continue
        if kind == "drums" and not it["is_drum_loop"]:
            continue
        if kind == "bt" and it["is_drum_loop"]:
            continue
        if course_id is not None and str(it.get("course_id") or "") != str(course_id):
            continue
        if q_low:
            hay = f"{it['title']} {it['course_title']} {it['scale_id']} {it['bpm']}".lower()
            if q_low not in hay:
                continue
        filtered.append(it)

    filtered.sort(
        key=lambda x: (
            0 if x["favorite"] else 1,
            0 if x["source"] in ("upload", "looper") else 1,
            0 if x["root_pc"] is not None else 1,
            x["title"].lower(),
        )
    )

    return {
        "ok": True,
        "tracks": filtered[: int(limit or 250)],
        "total_matched": len(filtered),
        "counts": counts,
        "courses": [{"id": r["id"], "title": r["title"], "count": r["cnt"]} for r in course_rows],
    }


def save_user_backing_track(
    title,
    filename,
    raw_bytes,
    source="upload",
    root_pc=None,
    scale_id="",
    bpm=0,
    db_path=None,
    storage_dir=None,
):
    ext = os.path.splitext(filename or "")[1].lower() or ".mp3"
    if ext not in _ALLOWED_AUDIO_EXTS:
        return {"ok": False, "error": f"Formato {ext} não suportado. Use MP3, WAV, M4A, OGG ou FLAC."}
    if not raw_bytes:
        return {"ok": False, "error": "Arquivo de áudio vazio."}

    out_dir = storage_dir or USER_BT_DIR
    os.makedirs(out_dir, exist_ok=True)

    stem = re.sub(r"[^a-zA-Z0-9_\-\s]", "", os.path.splitext(title or filename or "BackingTrack")[0]).strip()
    stem = re.sub(r"\s+", "_", stem)[:64] or "BackingTrack"
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe_name = f"{stem}_{stamp}{ext}"
    full_path = os.path.join(out_dir, safe_name)
    idx = 1
    while os.path.exists(full_path):
        safe_name = f"{stem}_{stamp}_{idx}{ext}"
        full_path = os.path.join(out_dir, safe_name)
        idx += 1

    with open(full_path, "wb") as f:
        f.write(raw_bytes)

    clean_title = _clean_audio_label(title or os.path.splitext(filename)[0])
    det = detect_key_and_scale_from_name(clean_title)
    final_rpc = int(root_pc) if root_pc is not None and str(root_pc) != "" else det["root_pc"]
    final_sc = str(scale_id or det["scale_id"] or "")
    final_bpm = int(bpm or det["bpm"] or 0)
    waveform = []
    candidates = []
    chords_list = []
    progs_list = []
    cstats_list = []
    analyzed = False

    # Automatically run real offline DSP Key/Scale/BPM/Waveform/Chords analysis on uploaded tracks!
    if source == "upload" or final_rpc is None:
        try:
            from .audio_analyzer import analyze_audio_file
            dsp = analyze_audio_file(full_path)
            if dsp.get("ok"):
                analyzed = True
                waveform = dsp.get("waveform") or []
                candidates = dsp.get("candidates") or []
                chords_list = dsp.get("chords") or []
                progs_list = dsp.get("progressions") or []
                cstats_list = dsp.get("chord_stats") or []
                if final_rpc is None and dsp.get("root_pc") is not None:
                    final_rpc = int(dsp["root_pc"])
                if not final_sc and dsp.get("scale_id"):
                    final_sc = str(dsp["scale_id"])
                if not final_bpm and dsp.get("bpm"):
                    final_bpm = int(dsp["bpm"])
        except Exception:
            pass

    now = datetime.now().isoformat(timespec="seconds")

    conn = get_conn(db_path)
    cur = conn.execute(
        """INSERT INTO user_backing_tracks
           (title, filename, ext, full_path, size_bytes, source, root_pc, scale_id, bpm, favorite, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)""",
        (
            clean_title,
            safe_name,
            ext,
            full_path,
            len(raw_bytes),
            str(source or "upload"),
            final_rpc,
            final_sc,
            final_bpm,
            now,
        ),
    )
    tid = cur.lastrowid
    if analyzed:
        conn.execute(
            """INSERT INTO track_metadata_overrides
               (track_key, root_pc, scale_id, bpm, favorite, waveform_json, candidates_json,
                chords_json, progressions_json, chord_stats_json, analyzed, updated_at)
               VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 1, ?)
               ON CONFLICT(track_key) DO UPDATE SET
                 root_pc=excluded.root_pc, scale_id=excluded.scale_id, bpm=excluded.bpm,
                 waveform_json=excluded.waveform_json, candidates_json=excluded.candidates_json,
                 chords_json=excluded.chords_json, progressions_json=excluded.progressions_json,
                 chord_stats_json=excluded.chord_stats_json,
                 analyzed=1, updated_at=excluded.updated_at""",
            (
                f"user:{tid}",
                final_rpc,
                final_sc,
                final_bpm,
                json.dumps(waveform),
                json.dumps(candidates, ensure_ascii=False),
                json.dumps(chords_list, ensure_ascii=False),
                json.dumps(progs_list, ensure_ascii=False),
                json.dumps(cstats_list, ensure_ascii=False),
                now,
            ),
        )
    conn.commit()
    conn.close()

    return {
        "ok": True,
        "track": {
            "track_key": f"user:{tid}",
            "id": tid,
            "source": str(source or "upload"),
            "can_delete": True,
            "title": clean_title,
            "filename": safe_name,
            "ext": ext,
            "course_id": None,
            "course_title": "Meu Looper" if source == "looper" else "Minhas Importadas",
            "full_path": full_path,
            "audio_url": f"/api/file?path={urllib.parse.quote(full_path)}",
            "size_bytes": len(raw_bytes),
            "root_pc": final_rpc,
            "scale_id": final_sc,
            "bpm": final_bpm,
            "is_drum_loop": det["is_drum_loop"],
            "favorite": False,
            "loop_a": None,
            "loop_b": None,
            "waveform": waveform,
            "candidates": candidates,
            "chords": chords_list,
            "progressions": progs_list,
            "chord_stats": cstats_list,
            "analyzed": analyzed,
        },
    }


def analyze_backing_track(track_key, force=False, db_path=None):
    """Runs offline DSP Key, Scale/Mode, BPM, Waveform & Viterbi Chord Timeline detection and caches in SQLite."""
    if not track_key or ":" not in str(track_key):
        return {"ok": False, "error": "track_key inválido."}
    kind, raw_id = str(track_key).split(":", 1)
    if not raw_id.isdigit():
        return {"ok": False, "error": "ID inválido."}
    tid = int(raw_id)

    conn = get_conn(db_path)
    ov = conn.execute("SELECT * FROM track_metadata_overrides WHERE track_key=?", (str(track_key),)).fetchone()
    if ov and ov["analyzed"] and ov["chords_json"] and not force:
        conn.close()
        wf = json.loads(ov["waveform_json"] or "[]") if ov["waveform_json"] else []
        cands = json.loads(ov["candidates_json"] or "[]") if ov["candidates_json"] else []
        chords_list = json.loads(ov["chords_json"] or "[]") if ov["chords_json"] else []
        progs_list = json.loads(ov["progressions_json"] or "[]") if ov["progressions_json"] else []
        cstats_list = json.loads(ov["chord_stats_json"] or "[]") if ov["chord_stats_json"] else []
        return {
            "ok": True,
            "cached": True,
            "track_key": str(track_key),
            "root_pc": ov["root_pc"],
            "scale_id": ov["scale_id"] or "",
            "bpm": int(ov["bpm"] or 0),
            "waveform": wf,
            "candidates": cands,
            "chords": chords_list,
            "progressions": progs_list,
            "chord_stats": cstats_list,
            "analyzed": True,
        }

    if kind == "user":
        row = conn.execute("SELECT full_path FROM user_backing_tracks WHERE id=?", (tid,)).fetchone()
    else:
        row = conn.execute("SELECT full_path FROM media_files WHERE id=?", (tid,)).fetchone()
    conn.close()

    if not row or not row["full_path"]:
        return {"ok": False, "error": "Faixa não encontrada."}

    from .audio_analyzer import analyze_audio_file
    dsp = analyze_audio_file(row["full_path"])
    if not dsp.get("ok"):
        return dsp

    now = datetime.now().isoformat(timespec="seconds")
    rpc = int(dsp["root_pc"])
    sc = str(dsp["scale_id"])
    bpm_val = int(dsp.get("bpm") or 0)
    wf = dsp.get("waveform") or []
    cands = dsp.get("candidates") or []
    chords_list = dsp.get("chords") or []
    progs_list = dsp.get("progressions") or []
    cstats_list = dsp.get("chord_stats") or []

    conn = get_conn(db_path)
    prev = conn.execute("SELECT * FROM track_metadata_overrides WHERE track_key=?", (str(track_key),)).fetchone()
    p = dict(prev) if prev else {}
    conn.execute(
        """INSERT INTO track_metadata_overrides
           (track_key, title, root_pc, scale_id, bpm, favorite, loop_a, loop_b,
            waveform_json, candidates_json, chords_json, progressions_json, chord_stats_json, analyzed, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
           ON CONFLICT(track_key) DO UPDATE SET
             root_pc=excluded.root_pc, scale_id=excluded.scale_id, bpm=excluded.bpm,
             waveform_json=excluded.waveform_json, candidates_json=excluded.candidates_json,
             chords_json=excluded.chords_json, progressions_json=excluded.progressions_json,
             chord_stats_json=excluded.chord_stats_json,
             analyzed=1, updated_at=excluded.updated_at""",
        (
            str(track_key),
            p.get("title"),
            rpc,
            sc,
            bpm_val or p.get("bpm") or 0,
            int(p.get("favorite") or 0),
            p.get("loop_a"),
            p.get("loop_b"),
            json.dumps(wf),
            json.dumps(cands, ensure_ascii=False),
            json.dumps(chords_list, ensure_ascii=False),
            json.dumps(progs_list, ensure_ascii=False),
            json.dumps(cstats_list, ensure_ascii=False),
            now,
        ),
    )
    if kind == "user":
        conn.execute(
            "UPDATE user_backing_tracks SET root_pc=?, scale_id=?, bpm=? WHERE id=?",
            (rpc, sc, bpm_val, tid),
        )
    conn.commit()
    conn.close()

    return {
        "ok": True,
        "cached": False,
        "track_key": str(track_key),
        "root_pc": rpc,
        "scale_id": sc,
        "label": dsp.get("label", ""),
        "confidence": dsp.get("confidence", 0),
        "bpm": bpm_val,
        "waveform": wf,
        "candidates": cands,
        "chords": chords_list,
        "progressions": progs_list,
        "chord_stats": cstats_list,
        "duration_sec": dsp.get("duration_sec", 0),
        "analyzed": True,
    }


def update_backing_track_meta(
    track_key,
    title=None,
    root_pc=None,
    scale_id=None,
    bpm=None,
    favorite=None,
    loop_a=None,
    loop_b=None,
    clear_loop=False,
    chords=None,
    db_path=None,
):
    if not track_key:
        return {"ok": False, "error": "track_key obrigatório"}
    now = datetime.now().isoformat(timespec="seconds")
    conn = get_conn(db_path)
    prev = conn.execute("SELECT * FROM track_metadata_overrides WHERE track_key=?", (str(track_key),)).fetchone()
    p = dict(prev) if prev else {}

    new_title = str(title).strip() if title is not None else p.get("title")
    new_rpc = int(root_pc) if root_pc is not None and str(root_pc) != "" else (None if root_pc == "" else p.get("root_pc"))
    new_sc = str(scale_id) if scale_id is not None else p.get("scale_id")
    new_bpm = int(bpm) if bpm is not None else p.get("bpm")
    new_fav = (1 if favorite else 0) if favorite is not None else int(p.get("favorite") or 0)
    new_la = None if clear_loop else (float(loop_a) if loop_a is not None else p.get("loop_a"))
    new_lb = None if clear_loop else (float(loop_b) if loop_b is not None else p.get("loop_b"))
    new_chords_json = json.dumps(chords, ensure_ascii=False) if chords is not None else (p.get("chords_json") or "")

    conn.execute(
        """INSERT INTO track_metadata_overrides
           (track_key, title, root_pc, scale_id, bpm, favorite, loop_a, loop_b,
            waveform_json, candidates_json, chords_json, progressions_json, chord_stats_json, analyzed, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(track_key) DO UPDATE SET
             title=excluded.title,
             root_pc=excluded.root_pc,
             scale_id=excluded.scale_id,
             bpm=excluded.bpm,
             favorite=excluded.favorite,
             loop_a=excluded.loop_a,
             loop_b=excluded.loop_b,
             chords_json=excluded.chords_json,
             updated_at=excluded.updated_at""",
        (
            str(track_key),
            new_title,
            new_rpc,
            new_sc,
            new_bpm,
            new_fav,
            new_la,
            new_lb,
            p.get("waveform_json") or "",
            p.get("candidates_json") or "",
            new_chords_json,
            p.get("progressions_json") or "",
            p.get("chord_stats_json") or "",
            int(p.get("analyzed") or 0),
            now,
        ),
    )

    if str(track_key).startswith("user:"):
        uid = int(str(track_key).split(":", 1)[1])
        conn.execute(
            """UPDATE user_backing_tracks
               SET title=COALESCE(?, title), root_pc=?, scale_id=COALESCE(?, scale_id),
                   bpm=COALESCE(?, bpm), favorite=?
               WHERE id=?""",
            (new_title, new_rpc, new_sc, new_bpm, new_fav, uid),
        )

    conn.commit()
    conn.close()
    return {
        "ok": True,
        "meta": {
            "track_key": str(track_key),
            "title": new_title,
            "root_pc": new_rpc,
            "scale_id": new_sc,
            "bpm": new_bpm,
            "favorite": bool(new_fav),
            "loop_a": new_la,
            "loop_b": new_lb,
        },
    }


def delete_user_backing_track(track_id, db_path=None):
    conn = get_conn(db_path)
    row = conn.execute("SELECT full_path FROM user_backing_tracks WHERE id=?", (int(track_id),)).fetchone()
    if row:
        fp = row["full_path"]
        conn.execute("DELETE FROM user_backing_tracks WHERE id=?", (int(track_id),))
        conn.execute("DELETE FROM track_metadata_overrides WHERE track_key=?", (f"user:{int(track_id)}",))
        conn.commit()
        if fp and os.path.isfile(fp):
            try:
                os.remove(fp)
            except OSError:
                pass
    conn.close()
    return {"ok": True}


# ============================================================================
# ARTGUITAR 3.0 — Phase B: Active Learning (Error Log & Daily Challenge Streak)
# ============================================================================
def log_fretboard_error(
    mode: str,
    target_label: str,
    expected_pc: int,
    played_pc=None,
    string_idx=None,
    fret=None,
    input_source: str = "click",
    db_path=None,
):
    conn = get_conn(db_path)
    now = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    cur = conn.execute(
        """INSERT INTO fretboard_error_log
           (mode, target_label, expected_pc, played_pc, string_idx, fret, input_source, resolved, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)""",
        (
            str(mode or "notes"),
            str(target_label or ""),
            int(expected_pc) % 12,
            int(played_pc) % 12 if played_pc is not None else None,
            int(string_idx) if string_idx is not None else None,
            int(fret) if fret is not None else None,
            str(input_source or "click"),
            now,
        ),
    )
    eid = cur.lastrowid
    conn.commit()
    conn.close()
    return {"ok": True, "id": eid}


def list_fretboard_errors(limit: int = 30, unresolved_only: bool = True, db_path=None):
    conn = get_conn(db_path)
    where = "WHERE resolved = 0" if unresolved_only else ""
    rows = [
        dict(r)
        for r in conn.execute(
            f"SELECT * FROM fretboard_error_log {where} ORDER BY id DESC LIMIT ?",
            (max(1, min(200, int(limit or 30))),),
        ).fetchall()
    ]
    weak_rows = [
        dict(r)
        for r in conn.execute(
            """SELECT mode, expected_pc, string_idx, target_label,
                      COUNT(*) AS miss_count, MAX(created_at) AS last_missed
               FROM fretboard_error_log
               WHERE resolved = 0
               GROUP BY mode, expected_pc, string_idx
               ORDER BY miss_count DESC, last_missed DESC
               LIMIT 12"""
        ).fetchall()
    ]
    conn.close()
    return {"ok": True, "errors": rows, "weak_spots": weak_rows}


def resolve_fretboard_errors(error_id=None, expected_pc=None, string_idx=None, db_path=None):
    conn = get_conn(db_path)
    if error_id is not None:
        conn.execute("UPDATE fretboard_error_log SET resolved = 1 WHERE id = ?", (int(error_id),))
    elif expected_pc is not None and string_idx is not None:
        conn.execute(
            "UPDATE fretboard_error_log SET resolved = 1 WHERE expected_pc = ? AND string_idx = ?",
            (int(expected_pc) % 12, int(string_idx)),
        )
    elif expected_pc is not None:
        conn.execute(
            "UPDATE fretboard_error_log SET resolved = 1 WHERE expected_pc = ?",
            (int(expected_pc) % 12,),
        )
    else:
        conn.execute("UPDATE fretboard_error_log SET resolved = 1 WHERE resolved = 0")
    conn.commit()
    conn.close()
    return {"ok": True}


def _compute_daily_streaks(day_keys: list[str], today_key: str) -> tuple[int, int]:
    if not day_keys:
        return 0, 0
    unique_dates = sorted({datetime.strptime(dk, "%Y-%m-%d").date() for dk in day_keys})
    best = 1
    run = 1
    for i in range(1, len(unique_dates)):
        if (unique_dates[i] - unique_dates[i - 1]).days == 1:
            run += 1
            best = max(best, run)
        else:
            run = 1
    today_d = datetime.strptime(today_key, "%Y-%m-%d").date()
    dset = set(unique_dates)
    cur = 0
    cursor = today_d if today_d in dset else (today_d - timedelta(days=1))
    while cursor in dset:
        cur += 1
        cursor -= timedelta(days=1)
    return cur, best


def get_daily_challenge_status(day_key=None, db_path=None):
    today_key = str(day_key or datetime.now().strftime("%Y-%m-%d"))
    conn = get_conn(db_path)
    rows = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM daily_challenge_runs ORDER BY day_key DESC LIMIT 60"
        ).fetchall()
    ]
    conn.close()
    day_keys = [r["day_key"] for r in rows]
    cur_streak, best_streak = _compute_daily_streaks(day_keys, today_key)
    today_run = next((r for r in rows if r["day_key"] == today_key), None)
    return {
        "ok": True,
        "day_key": today_key,
        "completed_today": today_run is not None,
        "today_run": today_run,
        "current_streak": cur_streak,
        "best_streak": best_streak,
        "total_runs": len(rows),
        "recent_runs": rows[:14],
    }


def submit_daily_challenge_run(day_key, score: int, total: int = 5, duration_sec: int = 0, answers=None, db_path=None):
    dk = str(day_key or datetime.now().strftime("%Y-%m-%d"))
    now = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    conn = get_conn(db_path)
    conn.execute(
        """INSERT INTO daily_challenge_runs (day_key, score, total, duration_sec, answers_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(day_key) DO UPDATE SET
             score=excluded.score,
             total=excluded.total,
             duration_sec=excluded.duration_sec,
             answers_json=excluded.answers_json,
             created_at=excluded.created_at""",
        (dk, int(score), max(1, int(total or 5)), max(0, int(duration_sec or 0)), json.dumps(answers or [], ensure_ascii=False), now),
    )
    conn.commit()
    conn.close()
    return get_daily_challenge_status(day_key=dk, db_path=db_path)


# ============================================================================
# ARTGUITAR OS — SPRINT 1: 3-Gate Stage Exams, Evolution Diary & Repertoire
# ============================================================================
def _utc_now_iso() -> str:
    from datetime import timezone
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def get_stage_exam_status(stage_id: int, db_path=None):
    from .curriculum_curator import STAGE_BY_ID, init_conservatory_schema
    sid = max(1, min(10, int(stage_id or 1)))
    st = STAGE_BY_ID[sid]
    criteria = dict(st.get("exam_criteria") or {"min_quiz_pct": 80, "min_pitch_pct": 90, "max_spread_ms": 28, "min_bpm": 85})
    # Sprint 1 commercial standard: pitch >= 90%
    criteria["min_pitch_pct"] = max(90, int(criteria.get("min_pitch_pct", 90)))

    conn = get_conn(db_path)
    init_conservatory_schema(conn)
    row = conn.execute("SELECT * FROM stage_exam_attempts WHERE stage_id = ?", (sid,)).fetchone()
    if not row:
        now = _utc_now_iso()
        conn.execute(
            "INSERT OR IGNORE INTO stage_exam_attempts (stage_id, updated_at) VALUES (?, ?)",
            (sid, now),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM stage_exam_attempts WHERE stage_id = ?", (sid,)).fetchone()
    attempt = dict(row)
    conn.close()
    return {
        "ok": True,
        "stage_id": sid,
        "stage_code": st["code"],
        "stage_title": st["title"],
        "scale_id": st["scale_id"],
        "criteria": criteria,
        "attempt": attempt,
    }


def record_stage_exam_gate(stage_id: int, gate: int, payload: dict, db_path=None):
    """Records Gate 1, 2 or 3 preserving previously passed gates across sessions!
    Auto-promotes student_profile.current_stage_id when all 3 gates are passed."""
    from .curriculum_curator import STAGE_BY_ID, init_conservatory_schema
    sid = max(1, min(10, int(stage_id or 1)))
    st = STAGE_BY_ID[sid]
    criteria = dict(st.get("exam_criteria") or {"min_quiz_pct": 80, "min_pitch_pct": 90, "max_spread_ms": 28, "min_bpm": 85})
    min_quiz = int(criteria.get("min_quiz_pct", 80))
    min_pitch = max(90, int(criteria.get("min_pitch_pct", 90)))
    max_spread = float(criteria.get("max_spread_ms", 28))
    min_bpm = int(criteria.get("min_bpm", 85))

    conn = get_conn(db_path)
    init_conservatory_schema(conn)
    now = _utc_now_iso()
    conn.execute("INSERT OR IGNORE INTO stage_exam_attempts (stage_id, updated_at) VALUES (?, ?)", (sid, now))
    cur_row = dict(conn.execute("SELECT * FROM stage_exam_attempts WHERE stage_id = ?", (sid,)).fetchone())

    g = int(gate)
    if g == 1:
        quiz_pct = max(0, min(100, int(payload.get("quiz_pct", 0))))
        passed = 1 if quiz_pct >= min_quiz else cur_row["gate1_passed"]
        best_q = max(quiz_pct, int(cur_row["gate1_quiz_pct"] or 0))
        conn.execute(
            "UPDATE stage_exam_attempts SET gate1_quiz_pct=?, gate1_passed=?, updated_at=? WHERE stage_id=?",
            (best_q, passed, now, sid),
        )
    elif g == 2:
        pitch_pct = max(0, min(100, int(payload.get("pitch_pct", 0))))
        spread_ms = float(payload.get("spread_ms", 999))
        bpm = int(payload.get("bpm", 0))
        meets = (pitch_pct >= min_pitch) and (spread_ms <= max_spread) and (bpm >= min_bpm)
        passed = 1 if meets else cur_row["gate2_passed"]
        conn.execute(
            """UPDATE stage_exam_attempts
               SET gate2_pitch_pct=?, gate2_spread_ms=?, gate2_bpm=?, gate2_passed=?, updated_at=?
               WHERE stage_id=?""",
            (
                max(pitch_pct, int(cur_row["gate2_pitch_pct"] or 0)),
                min(spread_ms, float(cur_row["gate2_spread_ms"] or 999)),
                max(bpm, int(cur_row["gate2_bpm"] or 0)),
                passed,
                now,
                sid,
            ),
        )
    elif g == 3:
        g3_type = str(payload.get("type", "solo_surprise"))
        g3_score = int(payload.get("score", 0))
        g3_diary_id = payload.get("diary_id")
        meets = (g3_type == "audio_diary" and g3_diary_id is not None) or (g3_type == "solo_surprise" and g3_score >= 6)
        passed = 1 if meets else cur_row["gate3_passed"]
        conn.execute(
            """UPDATE stage_exam_attempts
               SET gate3_type=?, gate3_score=?, gate3_diary_id=?, gate3_passed=?, updated_at=?
               WHERE stage_id=?""",
            (g3_type, g3_score, g3_diary_id, passed, now, sid),
        )

    updated = dict(conn.execute("SELECT * FROM stage_exam_attempts WHERE stage_id = ?", (sid,)).fetchone())
    promoted_now = False
    if updated["gate1_passed"] and updated["gate2_passed"] and updated["gate3_passed"] and not updated["promoted"]:
        conn.execute("UPDATE stage_exam_attempts SET promoted=1, updated_at=? WHERE stage_id=?", (now, sid))
        prof = conn.execute("SELECT current_stage_id FROM student_profile WHERE id=1").fetchone()
        if prof and int(prof["current_stage_id"] or 1) <= sid and sid < 10:
            conn.execute(
                "UPDATE student_profile SET current_stage_id=?, stage_sessions_done=0, updated_at=? WHERE id=1",
                (sid + 1, now),
            )
        promoted_now = True

    conn.commit()
    conn.close()
    res = get_stage_exam_status(sid, db_path=db_path)
    res["promoted_now"] = promoted_now
    return res


def save_evolution_diary_take(
    label: str,
    audio_b64: str,
    ext: str = "webm",
    stage_id=None,
    project_id=None,
    bpm: int = 0,
    duration_sec: float = 0.0,
    notes: str = "",
    db_path=None,
    diary_dir=None,
):
    import base64
    target_dir = diary_dir or EVOLUTION_DIARY_DIR
    os.makedirs(target_dir, exist_ok=True)
    clean_ext = re.sub(r"[^a-z0-9]", "", str(ext or "webm").lower()) or "webm"
    raw_b64 = str(audio_b64 or "")
    if "," in raw_b64 and raw_b64.startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]
    raw_bytes = base64.b64decode(raw_b64) if raw_b64 else b""
    if len(raw_bytes) == 0:
        return {"ok": False, "error": "Áudio vazio."}

    stamp = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    fname = f"diary_{stamp}.{clean_ext}"
    fpath = os.path.join(target_dir, fname)
    with open(fpath, "wb") as f:
        f.write(raw_bytes)

    now = _utc_now_iso()
    conn = get_conn(db_path)
    cur = conn.execute(
        """INSERT INTO evolution_diary_takes
           (stage_id, project_id, label, bpm, duration_sec, audio_filename, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            int(stage_id) if stage_id is not None else None,
            int(project_id) if project_id is not None else None,
            str(label or "Gravação Diário"),
            int(bpm or 0),
            float(duration_sec or 0),
            fname,
            str(notes or ""),
            now,
        ),
    )
    tid = cur.lastrowid
    conn.commit()
    row = dict(conn.execute("SELECT * FROM evolution_diary_takes WHERE id=?", (tid,)).fetchone())
    conn.close()
    row["audio_url"] = f"/api/diary/audio/{fname}"
    return {"ok": True, "take": row}


def list_evolution_diary_takes(stage_id=None, project_id=None, db_path=None):
    conn = get_conn(db_path)
    clauses = []
    params = []
    if stage_id is not None:
        clauses.append("stage_id = ?")
        params.append(int(stage_id))
    if project_id is not None:
        clauses.append("project_id = ?")
        params.append(int(project_id))
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    rows = [
        dict(r)
        for r in conn.execute(
            f"SELECT * FROM evolution_diary_takes {where} ORDER BY id ASC",
            tuple(params),
        ).fetchall()
    ]
    conn.close()
    for r in rows:
        r["audio_url"] = f"/api/diary/audio/{r['audio_filename']}"
    return {"ok": True, "takes": rows}


def delete_evolution_diary_take(take_id: int, db_path=None, diary_dir=None):
    target_dir = diary_dir or EVOLUTION_DIARY_DIR
    conn = get_conn(db_path)
    row = conn.execute("SELECT audio_filename FROM evolution_diary_takes WHERE id=?", (int(take_id),)).fetchone()
    if row:
        fp = os.path.join(target_dir, row["audio_filename"])
        conn.execute("DELETE FROM evolution_diary_takes WHERE id=?", (int(take_id),))
        conn.commit()
        if os.path.isfile(fp):
            try:
                os.remove(fp)
            except OSError:
                pass
    conn.close()
    return {"ok": True}


def list_repertoire_projects(db_path=None):
    conn = get_conn(db_path)
    projs = [dict(r) for r in conn.execute("SELECT * FROM repertoire_projects ORDER BY updated_at DESC, id DESC").fetchall()]
    for p in projs:
        secs = [
            dict(s)
            for s in conn.execute(
                "SELECT * FROM repertoire_sections WHERE project_id=? ORDER BY id ASC",
                (p["id"],),
            ).fetchall()
        ]
        logs = [
            dict(l)
            for l in conn.execute(
                "SELECT * FROM repertoire_logs WHERE project_id=? ORDER BY id DESC LIMIT 12",
                (p["id"],),
            ).fetchall()
        ]
        p["sections"] = secs
        p["recent_logs"] = logs
        p["avg_pct"] = round(sum(int(s["current_pct"] or 0) for s in secs) / len(secs)) if secs else 0
    conn.close()
    return {"ok": True, "projects": projs}


def create_repertoire_project(
    title: str,
    artist: str = "",
    source_type: str = "custom",
    source_ref: str = "",
    target_bpm: int = 120,
    sections=None,
    notes: str = "",
    db_path=None,
):
    now = _utc_now_iso()
    tbpm = max(40, min(260, int(target_bpm or 120)))
    init_bpm = max(40, int(round(tbpm * 0.6)))
    conn = get_conn(db_path)
    cur = conn.execute(
        """INSERT INTO repertoire_projects
           (title, artist, source_type, source_ref, target_bpm, current_clean_bpm, status, notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)""",
        (str(title or "Novo Projeto"), str(artist or ""), str(source_type or "custom"), str(source_ref or ""), tbpm, init_bpm, str(notes or ""), now, now),
    )
    pid = cur.lastrowid
    default_secs = sections or [
        {"name": "Intro & Riff Principal", "loop_start_sec": 0, "loop_end_sec": 30, "current_pct": 65, "target_pct": 100},
        {"name": "Solo 1", "loop_start_sec": 60, "loop_end_sec": 95, "current_pct": 60, "target_pct": 100},
        {"name": "Solo 2 / Final", "loop_start_sec": 120, "loop_end_sec": 160, "current_pct": 60, "target_pct": 100},
    ]
    for s in default_secs:
        conn.execute(
            """INSERT INTO repertoire_sections
               (project_id, name, loop_start_sec, loop_end_sec, target_pct, current_pct, best_clean_bpm, sets_completed)
               VALUES (?, ?, ?, ?, ?, ?, ?, 0)""",
            (
                pid,
                str(s.get("name", "Seção")),
                float(s.get("loop_start_sec", 0)),
                float(s.get("loop_end_sec", 0)),
                int(s.get("target_pct", 100)),
                int(s.get("current_pct", 60)),
                int(round(tbpm * (int(s.get("current_pct", 60)) / 100.0))),
            ),
        )
    conn.commit()
    conn.close()
    return {"ok": True, "project_id": pid, **list_repertoire_projects(db_path=db_path)}


def upsert_repertoire_section(project_id: int, payload: dict, db_path=None):
    conn = get_conn(db_path)
    sid = payload.get("id")
    if sid:
        conn.execute(
            """UPDATE repertoire_sections
               SET name=?, loop_start_sec=?, loop_end_sec=?, target_pct=?, current_pct=?
               WHERE id=? AND project_id=?""",
            (
                str(payload.get("name", "Seção")),
                float(payload.get("loop_start_sec", 0)),
                float(payload.get("loop_end_sec", 0)),
                int(payload.get("target_pct", 100)),
                max(25, min(150, int(payload.get("current_pct", 60)))),
                int(sid),
                int(project_id),
            ),
        )
    else:
        conn.execute(
            """INSERT INTO repertoire_sections
               (project_id, name, loop_start_sec, loop_end_sec, target_pct, current_pct, best_clean_bpm, sets_completed)
               VALUES (?, ?, ?, ?, ?, ?, 0, 0)""",
            (
                int(project_id),
                str(payload.get("name", "Nova Seção")),
                float(payload.get("loop_start_sec", 0)),
                float(payload.get("loop_end_sec", 0)),
                int(payload.get("target_pct", 100)),
                max(25, min(150, int(payload.get("current_pct", 60)))),
            ),
        )
    conn.execute("UPDATE repertoire_projects SET updated_at=? WHERE id=?", (_utc_now_iso(), int(project_id)))
    conn.commit()
    conn.close()
    return list_repertoire_projects(db_path=db_path)


def log_repertoire_set(project_id: int, section_id, bpm_clean: int, speed_pct: int = 100, sets_count: int = 3, notes: str = "", db_path=None):
    now = _utc_now_iso()
    bpm_val = max(30, min(280, int(bpm_clean or 80)))
    pct_val = max(25, min(150, int(speed_pct or 100)))
    sets_val = max(1, int(sets_count or 1))
    conn = get_conn(db_path)
    conn.execute(
        """INSERT INTO repertoire_logs (project_id, section_id, bpm_clean, speed_pct, sets_count, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (int(project_id), int(section_id) if section_id else None, bpm_val, pct_val, sets_val, str(notes or ""), now),
    )
    if section_id:
        conn.execute(
            """UPDATE repertoire_sections
               SET best_clean_bpm = MAX(best_clean_bpm, ?),
                   current_pct = MAX(current_pct, ?),
                   sets_completed = sets_completed + ?
               WHERE id=? AND project_id=?""",
            (bpm_val, pct_val, sets_val, int(section_id), int(project_id)),
        )
    conn.execute(
        """UPDATE repertoire_projects
           SET current_clean_bpm = MAX(current_clean_bpm, ?), updated_at = ?
           WHERE id=?""",
        (bpm_val, now, int(project_id)),
    )
    conn.commit()
    conn.close()
    return list_repertoire_projects(db_path=db_path)


def delete_repertoire_project(project_id: int, db_path=None):
    conn = get_conn(db_path)
    conn.execute("DELETE FROM repertoire_projects WHERE id=?", (int(project_id),))
    conn.commit()
    conn.close()
    return list_repertoire_projects(db_path=db_path)


def backup_database(db_path=None, backups_dir=None) -> dict:
    """Safely creates an online WAL-consistent snapshot of the SQLite database."""
    src_path = db_path or DB_PATH
    out_dir = backups_dir or (
        os.path.join(os.path.dirname(src_path), "backups") if db_path else BACKUPS_DIR
    )
    os.makedirs(out_dir, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    fname = f"guitar_atelier_{stamp}.db"
    dst_path = os.path.join(out_dir, fname)
    src = sqlite3.connect(src_path, timeout=25.0)
    dst = sqlite3.connect(dst_path)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    total = len([f for f in os.listdir(out_dir) if f.endswith(".db")])
    size_kb = round(os.path.getsize(dst_path) / 1024.0, 1) if os.path.isfile(dst_path) else 0.0
    return {
        "ok": True,
        "filename": fname,
        "path": dst_path,
        "size_kb": size_kb,
        "total_backups": total,
    }
