"""
ArtGuitar 2.4 — Conservatory Curriculum Curator, 12-Key Circle of Fifths Rotation
& Spaced Repetition (SRS) Guided Session Engine.

100% read-only against the user's real media files (never moves or modifies any
video, PDF, .gp or audio file on disk/Drive). Links curated courses & assets
from SQLite (`courses`, `media_files`, `user_backing_tracks`) to the 10-Stage
Conservatory Mastery Track (Rock & Metal primary + Blues, Jazz & Country).
"""
import json
import os
from datetime import datetime, timezone

# 12-Key Circle of Fifths rotation order (guitar-friendly start on A -> E -> B -> F# -> Db -> Ab -> Eb -> Bb -> F -> C -> G -> D)
COF_ROTATION_PCS = [9, 4, 11, 6, 1, 8, 3, 10, 5, 0, 7, 2]
PC_NAMES_PT = [
    "Dó (C)", "Dó# / Réb (Db)", "Ré (D)", "Mib (Eb)", "Mi (E)", "Fá (F)",
    "Fá# (F#)", "Sol (G)", "Láb (Ab)", "Lá (A)", "Sib (Bb)", "Si (B)",
]
PC_SHORT = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]

CONSERVATORY_PILLARS = [
    ("fretboard", "Braço & CAGED"),
    ("triads",    "Tríades & Acordes"),
    ("rhythm",    "Ritmo & Groove"),
    ("technique", "Técnica & Biomecânica"),
    ("theory",    "Teoria & Harmonia"),
    ("ear",       "Ouvido & Improvisação"),
]

PILLAR_LEVEL_BASE_SCORE = {
    "unknown": 15,
    "basic": 48,
    "mastered": 82,
}

# Courses explicitly excluded from Conservatory Mastery auto-curation
# (Original files remain untouched on disk and manually browsable in Acervo)
EXCLUDED_COURSE_PATTERNS = (
    "lick library",
    "lick-library",
    "joe bonamassa",
    "joe-bonamassa",
    "jeff beck",
    "jeff-beck",
)


def is_excluded_course(title: str = "", slug: str = "") -> bool:
    hay = f"{title or ''} {slug or ''}".lower()
    return any(pat in hay for pat in EXCLUDED_COURSE_PATTERNS)

# 10-Stage Conservatory Mastery Curriculum
CONSERVATORY_STAGES = [
    {
        "stage_id": 1,
        "code": "S01",
        "title": "Mapeamento do Braço & Biomecânica Base",
        "subtitle": "Domínio total das notas nas 6 cordas, postura ergonômica, independência de dedos e pulso limpo.",
        "pillar_focus": "fretboard",
        "style_tag": "foundation",
        "sessions_required": 4,
        "scale_id": "major",
        "theory_topic": "Geometria do Braço, Oitavas & Escala Maior Horizontal/Vertical",
        "ear_mode": "find_note",
        "ear_label": "Localização de Notas no Braço Plugado",
        "mechanic_ref": {"lesson_id": "b1_1", "title": "Aranha Cromática 1-2-3-4 (Independência)", "min_bpm": 75},
        "bt_keywords": ["rock", "major", "pop", "backing", "groove"],
        "course_slugs": [
            "drive-plus-20-guitarra-do-inicio",
            "drive-plus-01-guitarpedia",
            "local-guitarra-sem-misterio-adilson-jordao-adilson-jordao-2018-001",
        ],
        "course_keywords": ["inicio", "guitarpedia", "adilson"],
        "exam_criteria": {"min_quiz_pct": 80, "min_pitch_pct": 88, "max_spread_ms": 34, "min_bpm": 80},
    },
    {
        "stage_id": 2,
        "code": "S02",
        "title": "Tríades & Sistema CAGED Vivo",
        "subtitle": "Conecte acordes e inversões em todas as cordas sem perder o centro tonal (visão horizontal Mick Goodrick).",
        "pillar_focus": "triads",
        "style_tag": "foundation",
        "sessions_required": 4,
        "scale_id": "major",
        "theory_topic": "Tríades Fechadas/Abertas, Inversões & Conexão CAGED em 5 Regiões",
        "ear_mode": "arpeggio_play",
        "ear_label": "Arpejos de Tríades Plugados no Braço",
        "mechanic_ref": {"lesson_id": "b4_1", "title": "A Escala Maior & Navegação CAGED", "min_bpm": 80},
        "bt_keywords": ["major", "pop", "rock", "triad", "ballad"],
        "course_slugs": [
            "drive-plus-22-heitor-castro-horizontalizacao-na-guitarra",
            "drive-plus-21-guitarra-musixe-2021",
            "local-curso-de-guitarra-marcelo-barbosa-essencials-2019-001-zip",
            "local-guitarpedia-premium-zip",
        ],
        "course_keywords": ["horizontaliza", "musixe", "essencials", "caged"],
        "exam_criteria": {"min_quiz_pct": 80, "min_pitch_pct": 88, "max_spread_ms": 32, "min_bpm": 85},
    },
    {
        "stage_id": 3,
        "code": "S03",
        "title": "Ritmo, Groove & Subdivisão",
        "subtitle": "Colcheias, tercinas, semicolcheias, síncopes, ghost notes e precisão rítmica de estúdio.",
        "pillar_focus": "rhythm",
        "style_tag": "foundation",
        "sessions_required": 4,
        "scale_id": "pentatonic_minor",
        "theory_topic": "Subdivisão Rítmica (1/8, 1/8T, 1/16), Acentuação & Pocket",
        "ear_mode": "ear_phrase",
        "ear_label": "Imitação Rítmico-Melódica de Ouvido",
        "mechanic_ref": {"lesson_id": "i1_1", "title": "Semicolcheias Alternadas & Acentuação no Pocket", "min_bpm": 90},
        "bt_keywords": ["funk", "groove", "drum", "rock", "blues"],
        "course_slugs": [
            "drive-plus-10-curso-de-guitarra-edizio-santana",
            "drive-plus-14-guitar-academy-marcelo-barbosa-2019",
            "drive-plus-07-cacau-santos",
        ],
        "course_keywords": ["edizio", "marcelo barbosa", "cacau", "ritmo"],
        "exam_criteria": {"min_quiz_pct": 80, "min_pitch_pct": 88, "max_spread_ms": 26, "min_bpm": 95},
    },
    {
        "stage_id": 4,
        "code": "S04",
        "title": "Mecânica de Palhetada & Legato (Grady / Govan)",
        "subtitle": "Escape de palheta (USX/DSX), sincronia de mãos, hammer-ons/pull-offs fluentes e controle de ruído.",
        "pillar_focus": "technique",
        "style_tag": "rock_metal",
        "sessions_required": 4,
        "scale_id": "minor",
        "theory_topic": "Biomecânica de Palhetada (USX/DSX), 3NPS & Legato Fluente",
        "ear_mode": "find_note",
        "ear_label": "Visualização Rápida de Graus no Braço",
        "mechanic_ref": {"lesson_id": "i2_1", "title": "Palhetada Alternada 3NPS & Escape Limpo", "min_bpm": 100},
        "bt_keywords": ["metal", "shred", "rock", "minor", "fermi", "eagles"],
        "course_slugs": [
            "local-extreme-guitar-roger-franco",
            "local-roger-franco-masterclass-tecnicas-essenciais-para-guitarristas-001",
            "drive-plus-11-curso-exercicio-de-tecnicas-joe-basilio",
            "gdrive-modulo-1",
            "gdrive-modulo-2",
        ],
        "course_keywords": ["extreme guitar", "roger franco", "joe basilio", "tecnica"],
        "exam_criteria": {"min_quiz_pct": 80, "min_pitch_pct": 88, "max_spread_ms": 25, "min_bpm": 105},
    },
    {
        "stage_id": 5,
        "code": "S05",
        "title": "Modos Gregos & Harmonia Funcional",
        "subtitle": "Ouça e aplique a nota característica de cada modo (Dórico, Mixolídio, Lídio, Frígio) sobre acordes reais.",
        "pillar_focus": "theory",
        "style_tag": "foundation",
        "sessions_required": 4,
        "scale_id": "dorian",
        "theory_topic": "Os 7 Modos Gregos em Pedais, Notas Características & Empréstimo Modal",
        "ear_mode": "ear_interval",
        "ear_label": "Reconhecimento Auditivo de Intervalos Modais",
        "mechanic_ref": {"lesson_id": "i3_1", "title": "Sequência Dórica & Nota Característica (6M)", "min_bpm": 92},
        "bt_keywords": ["dorian", "lydian", "mixolydian", "modal", "minor", "higher"],
        "course_slugs": [
            "drive-plus-09-curso-completo-de-modos-gregos-para-guitarra-john-cassio",
            "local-modos-gregos-mauricio-alabama",
            "drive-plus-12-edu-ardanuy-improvisando-sem-misterios",
        ],
        "course_keywords": ["modos gregos", "john cassio", "alabama", "ardanuy"],
        "exam_criteria": {"min_quiz_pct": 80, "min_pitch_pct": 88, "max_spread_ms": 28, "min_bpm": 96},
    },
    {
        "stage_id": 6,
        "code": "S06",
        "title": "Linguagem Rock & Metal Moderno (Foco Principal)",
        "subtitle": "Riffs precisos, arpejos sweep/economy, menor harmônica, frígio dominante e fraseado melódico moderno.",
        "pillar_focus": "technique",
        "style_tag": "rock_metal",
        "sessions_required": 4,
        "scale_id": "harmonic_minor",
        "theory_topic": "Menor Harmônica, Frígio Dominante, Arpejos Diminutos & Riffs Modernos",
        "ear_mode": "arpeggio_play",
        "ear_label": "Arpejos Menores & Diminutos no Braço",
        "mechanic_ref": {"lesson_id": "a1_1", "title": "Arpejo Menor Sweep/Economy & Menor Harmônica", "min_bpm": 110},
        "bt_keywords": ["metal", "rock", "a7x", "fermi", "higher", "eagles", "hold the line"],
        "course_slugs": [
            "local-extreme-guitar-roger-franco",
            "local-guitar-hacks-aprenda-tocar-guitarra-com-kiko-loureiro-2018-20261107t204457z-1-003",
            "local-guitarra-rock-2-0-ozielzinho",
            "local-guitar-evolution-kiko-loureiro-2020-001",
            "local-avenged-sevenfold-solos",
        ],
        "course_keywords": ["extreme guitar", "roger franco", "kiko", "ozielzinho", "avenged", "arpejos"],
        "exam_criteria": {"min_quiz_pct": 80, "min_pitch_pct": 88, "max_spread_ms": 24, "min_bpm": 115},
    },
    {
        "stage_id": 7,
        "code": "S07",
        "title": "Blues Profundo & Micro-Expressão",
        "subtitle": "Hibridização Maior/Menor, bends de ¼ tom, vibrato vocal, call-and-response e turnaround clássico.",
        "pillar_focus": "ear",
        "style_tag": "blues",
        "sessions_required": 4,
        "scale_id": "blues_minor",
        "theory_topic": "Blues 12 Compassos, Mistura Pentatônica Maior/Menor & Alvos de 3ª/b7",
        "ear_mode": "ear_phrase",
        "ear_label": "Call & Response Blues de Ouvido",
        "mechanic_ref": {"lesson_id": "i4_1", "title": "Fraseado Blues Híbrido & Bends Expressivos", "min_bpm": 84},
        "bt_keywords": ["blues", "shuffle", "slow blues", "bb"],
        "course_slugs": [
            "local-blues-sem-fronteiras-leandro-esteves",
            "local-rc-beyound-blues",
            "drive-plus-15-guitarpedia-blues",
        ],
        "course_keywords": ["blues", "leandro esteves", "beyound"],
        "exam_criteria": {"min_quiz_pct": 80, "min_pitch_pct": 88, "max_spread_ms": 28, "min_bpm": 88},
    },
    {
        "stage_id": 8,
        "code": "S08",
        "title": "Harmonia Jazz, Drop 2 & Fusion",
        "subtitle": "Cadências ii–V–I, condução de vozes (3ª → 7ª), voicings Drop 2/3, escala alterada e linguagem fusion.",
        "pillar_focus": "theory",
        "style_tag": "jazz",
        "sessions_required": 4,
        "scale_id": "melodic_minor",
        "theory_topic": "ii–V–I Maior/Menor, Voicings Drop 2/3, Menor Melódica & Escala Alterada",
        "ear_mode": "ear_interval",
        "ear_label": "Tensões de Acordes (7M, b7, 9, #11, b13)",
        "mechanic_ref": {"lesson_id": "a2_1", "title": "Arpejos ii–V–I com Guias de Voz & Enclosures", "min_bpm": 96},
        "bt_keywords": ["jazz", "fusion", "swing", "ii-v", "dorian", "asato"],
        "course_slugs": [
            "drive-plus-17-guitarpedia-jazz",
            "drive-plus-02-guitarpedia-fusion",
            "local-mateus-asato-poeticsoloing",
            "drive-plus-04-alex-hutchings-20-minor-roxk-fusion-licks",
            "drive-plus-05-andre-nieri",
        ],
        "course_keywords": ["jazz", "fusion", "asato", "hutchings", "nieri"],
        "exam_criteria": {"min_quiz_pct": 80, "min_pitch_pct": 88, "max_spread_ms": 26, "min_bpm": 100},
    },
    {
        "stage_id": 9,
        "code": "S09",
        "title": "Country: Hybrid Picking, Double-Stops & Chicken Pickin'",
        "subtitle": "Palheta + dedos (M/A), double-stops em 6ªs e 3ªs, bends estilo pedal steel e cordas soltas rápidas.",
        "pillar_focus": "technique",
        "style_tag": "country",
        "sessions_required": 4,
        "scale_id": "mixolydian",
        "theory_topic": "Mixolídio Country, Double-Stops de 6ªs, Pedal-Steel Bends & Hybrid Picking",
        "ear_mode": "arpeggio_play",
        "ear_label": "Tríades & Mixolídio sobre I–IV–V",
        "mechanic_ref": {"lesson_id": "i5_1", "title": "Hybrid Picking & Double-Stops Mixolídios", "min_bpm": 104},
        "bt_keywords": ["country", "mixolydian", "clean", "major", "rock"],
        "course_slugs": [
            "local-jtc-lew-thomas-clean-country-soloing",
            "drive-plus-03-curso-guitarra-brasileira-luciano-magno",
            "local-dica-minuta-pro-tico-fahur-2022-001",
        ],
        "course_keywords": ["country", "lew thomas", "tico fahur"],
        "exam_criteria": {"min_quiz_pct": 80, "min_pitch_pct": 88, "max_spread_ms": 25, "min_bpm": 110},
    },
    {
        "stage_id": 10,
        "code": "S10",
        "title": "Síntese & Maestria Improvisacional",
        "subtitle": "Fusão livre de Rock/Metal, Blues, Jazz e Country com outside playing, narrativa de solo e voz própria.",
        "pillar_focus": "ear",
        "style_tag": "synthesis",
        "sessions_required": 4,
        "scale_id": "lydian",
        "theory_topic": "Desenvolvimento Motívico, Outside Playing & Construção de Solos Completos",
        "ear_mode": "ear_phrase",
        "ear_label": "Transcrição & Resposta Melódica Livre",
        "mechanic_ref": {"lesson_id": "a3_1", "title": "Estudo Integrado de Fraseado Moderno", "min_bpm": 116},
        "bt_keywords": ["metal", "fusion", "rock", "higher", "fermi", "hold the line"],
        "course_slugs": [
            "local-extreme-guitar-roger-franco",
            "local-guitar-hacks-aprenda-tocar-guitarra-com-kiko-loureiro-2018-20261107t204457z-1-003",
            "local-mateus-asato-asatonics",
            "gdrive-bonus-como-improvisar-de-forma-espetacular",
            "drive-plus-19-guitarpedia-premium",
        ],
        "course_keywords": ["extreme guitar", "improvisar", "asatonics", "premium"],
        "exam_criteria": {"min_quiz_pct": 80, "min_pitch_pct": 88, "max_spread_ms": 22, "min_bpm": 120},
    },
]

STAGE_BY_ID = {s["stage_id"]: s for s in CONSERVATORY_STAGES}


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _days_since_iso(iso_str: str) -> float:
    if not iso_str:
        return 0.0
    try:
        clean = iso_str.replace("Z", "+00:00")
        dt = datetime.fromisoformat(clean)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        delta = datetime.now(timezone.utc) - dt
        return max(0.0, delta.total_seconds() / 86400.0)
    except Exception:
        return 0.0


def init_conservatory_schema(conn):
    """Creates Conservatory Mastery tables safely (idempotent)."""
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS student_profile (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            onboarding_completed INTEGER DEFAULT 0,
            pillars_json TEXT DEFAULT '{}',
            primary_style TEXT DEFAULT 'rock_metal',
            secondary_styles_json TEXT DEFAULT '["blues","jazz","country"]',
            daily_minutes INTEGER DEFAULT 40,
            current_stage_id INTEGER DEFAULT 1,
            session_number INTEGER DEFAULT 1,
            stage_sessions_done INTEGER DEFAULT 0,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS stage_asset_links (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            stage_id INTEGER NOT NULL,
            course_id INTEGER,
            course_slug TEXT NOT NULL,
            course_title TEXT NOT NULL,
            media_id INTEGER,
            asset_role TEXT NOT NULL,
            asset_title TEXT NOT NULL,
            media_type TEXT NOT NULL,
            match_rule_json TEXT DEFAULT '{}',
            UNIQUE(stage_id, course_slug, asset_role, asset_title)
        );

        CREATE TABLE IF NOT EXISTS guided_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_number INTEGER NOT NULL UNIQUE,
            stage_id INTEGER NOT NULL,
            root_pc INTEGER NOT NULL,
            daily_minutes INTEGER NOT NULL,
            srs_trigger_json TEXT DEFAULT '{}',
            blocks_json TEXT NOT NULL,
            completed INTEGER DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            completed_at TEXT DEFAULT ''
        );
    """)
    # Ensure singleton profile row exists
    default_pillars = json.dumps({k: "basic" for k, _ in CONSERVATORY_PILLARS})
    conn.execute(
        """INSERT OR IGNORE INTO student_profile
           (id, onboarding_completed, pillars_json, primary_style, secondary_styles_json,
            daily_minutes, current_stage_id, session_number, stage_sessions_done, updated_at)
           VALUES (1, 0, ?, 'rock_metal', '["blues","jazz","country"]', 40, 1, 1, 0, ?)""",
        (default_pillars, _now_iso()),
    )


def curate_archive_links_for_stages(conn, force: bool = False) -> int:
    """
    Scans indexed courses & non-duplicate media_files (100% read-only on disk!)
    and links the best real courses/videos/PDFs/.gp files to each of the 10 stages.
    Ignores the 17 image-only/empty courses automatically.
    """
    existing = conn.execute("SELECT COUNT(*) FROM stage_asset_links").fetchone()[0]
    if existing > 0 and not force:
        return int(existing)

    if force:
        conn.execute("DELETE FROM stage_asset_links")

    courses = [
        dict(r)
        for r in conn.execute(
            """SELECT id, slug, title, source_type, video_count, pdf_count, gp_count, audio_count
               FROM courses
               WHERE (video_count + pdf_count + gp_count + audio_count) > 0
               ORDER BY CASE WHEN source_type='local' THEN 0 ELSE 1 END, video_count DESC"""
        ).fetchall()
        if not is_excluded_course(r["title"], r["slug"])
    ]
    by_slug = {c["slug"]: c for c in courses}

    inserted = 0
    for st in CONSERVATORY_STAGES:
        sid = st["stage_id"]
        matched_courses = []
        seen_cids = set()

        # 1) Exact curated slug matches first
        for slug in st["course_slugs"]:
            c = by_slug.get(slug)
            if c and c["id"] not in seen_cids:
                matched_courses.append(c)
                seen_cids.add(c["id"])

        # 2) Fallback keyword matching if DB has different slugs (e.g. unit tests or renamed dirs)
        if len(matched_courses) < 2:
            for kw in st["course_keywords"]:
                kw_low = kw.lower()
                for c in courses:
                    if c["id"] in seen_cids:
                        continue
                    if kw_low in (c["title"] or "").lower() or kw_low in (c["slug"] or "").lower():
                        matched_courses.append(c)
                        seen_cids.add(c["id"])
                        if len(matched_courses) >= 4:
                            break

        for c in matched_courses[:5]:
            # Pick a representative sample media asset (video/pdf/gp) from this course if present
            sample = conn.execute(
                """SELECT id, display_name, media_type, full_path
                   FROM media_files
                   WHERE course_id=? AND is_duplicate=0 AND media_type IN ('video','pdf','gp')
                   ORDER BY CASE media_type WHEN 'video' THEN 1 WHEN 'gp' THEN 2 ELSE 3 END, id ASC
                   LIMIT 1""",
                (c["id"],),
            ).fetchone()
            media_id = sample["id"] if sample else None
            mtype = sample["media_type"] if sample else "course"
            role = "technique" if st["pillar_focus"] in ("technique", "rhythm") else (
                "theory" if st["pillar_focus"] in ("theory", "triads", "fretboard") else "repertoire"
            )
            rule = json.dumps({
                "videos": c["video_count"],
                "pdfs": c["pdf_count"],
                "gp": c["gp_count"],
                "audios": c["audio_count"],
                "sample_name": sample["display_name"] if sample else c["title"],
            }, ensure_ascii=False)
            conn.execute(
                """INSERT OR IGNORE INTO stage_asset_links
                   (stage_id, course_id, course_slug, course_title, media_id, asset_role, asset_title, media_type, match_rule_json)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (sid, c["id"], c["slug"], c["title"], media_id, role, c["title"], mtype, rule),
            )
            inserted += 1

    conn.commit()
    return inserted


def compute_recommended_stage(pillars: dict) -> int:
    """Places the student on the exact Conservatory stage matching their diagnostic gaps."""
    score_map = {"unknown": 0, "basic": 1, "mastered": 2}
    p = {k: score_map.get(str(pillars.get(k, "basic")), 1) for k, _ in CONSERVATORY_PILLARS}

    if p["fretboard"] == 0:
        return 1
    if p["triads"] == 0:
        return 2
    if p["rhythm"] == 0:
        return 3
    if p["technique"] == 0:
        return 4
    if p["theory"] == 0:
        return 5

    avg = sum(p.values()) / max(1, len(p))
    if avg >= 1.55:
        return 6  # Straight to Rock & Metal Moderno (primary goal!)
    if p["ear"] == 0:
        return 7
    # Otherwise pick earliest 'basic' core foundation pillar
    for key, st_id in (("fretboard", 1), ("triads", 2), ("rhythm", 3), ("technique", 4), ("theory", 5)):
        if p[key] == 1:
            return st_id
    return 6


def get_student_profile(conn) -> dict:
    init_conservatory_schema(conn)
    row = conn.execute("SELECT * FROM student_profile WHERE id=1").fetchone()
    try:
        pillars = json.loads(row["pillars_json"] or "{}")
    except Exception:
        pillars = {}
    for k, _ in CONSERVATORY_PILLARS:
        if pillars.get(k) not in ("unknown", "basic", "mastered"):
            pillars[k] = "basic"
    try:
        sec_styles = json.loads(row["secondary_styles_json"] or '["blues","jazz","country"]')
    except Exception:
        sec_styles = ["blues", "jazz", "country"]

    stage_id = max(1, min(10, int(row["current_stage_id"] or 1)))
    st = STAGE_BY_ID[stage_id]
    return {
        "onboarding_completed": bool(row["onboarding_completed"]),
        "pillars": pillars,
        "primary_style": row["primary_style"] or "rock_metal",
        "secondary_styles": sec_styles,
        "daily_minutes": int(row["daily_minutes"] or 40),
        "current_stage_id": stage_id,
        "current_stage_title": st["title"],
        "session_number": max(1, int(row["session_number"] or 1)),
        "stage_sessions_done": int(row["stage_sessions_done"] or 0),
        "stage_sessions_required": st["sessions_required"],
        "exam_ready": int(row["stage_sessions_done"] or 0) >= st["sessions_required"],
        "updated_at": row["updated_at"] or "",
    }


def save_student_profile(
    conn,
    pillars: dict,
    primary_style: str = "rock_metal",
    secondary_styles=None,
    daily_minutes: int = 40,
    override_stage_id=None,
) -> dict:
    init_conservatory_schema(conn)
    clean_pillars = {}
    for k, _ in CONSERVATORY_PILLARS:
        v = str((pillars or {}).get(k, "basic"))
        clean_pillars[k] = v if v in ("unknown", "basic", "mastered") else "basic"

    if daily_minutes not in (20, 40, 60):
        daily_minutes = 40
    sec = [str(s) for s in (secondary_styles or ["blues", "jazz", "country"]) if s]

    rec_stage = compute_recommended_stage(clean_pillars)
    if override_stage_id is not None:
        try:
            stage_id = max(1, min(10, int(override_stage_id)))
        except Exception:
            stage_id = rec_stage
    else:
        stage_id = rec_stage

    cur_row = conn.execute("SELECT session_number FROM student_profile WHERE id=1").fetchone()
    sess_num = max(1, int(cur_row["session_number"] or 1)) if cur_row else 1

    conn.execute(
        """UPDATE student_profile
           SET onboarding_completed=1,
               pillars_json=?,
               primary_style=?,
               secondary_styles_json=?,
               daily_minutes=?,
               current_stage_id=?,
               stage_sessions_done=0,
               updated_at=?
           WHERE id=1""",
        (
            json.dumps(clean_pillars),
            primary_style or "rock_metal",
            json.dumps(sec),
            daily_minutes,
            stage_id,
            _now_iso(),
        ),
    )
    # Invalidate incomplete session for current session_number so Today's Guided Training refreshes cleanly
    conn.execute("DELETE FROM guided_sessions WHERE session_number=? AND completed=0", (sess_num,))
    conn.commit()
    curate_archive_links_for_stages(conn, force=False)
    prof = get_student_profile(conn)
    prof["recommended_stage_id"] = rec_stage
    return prof


def find_srs_review_candidate(conn, exclude_item_key: str = "", current_stage_id: int = 1) -> dict | None:
    """
    Spaced Repetition (SRS) Engine:
    Scans `performance_takes` in SQLite and pulls back any exercise where:
      1) Best score is < 85% (needs mastery consolidation), OR
      2) Last practiced > 14 days ago (needs memory refresh).
    Level-aware filter: when the student is on intermediate/advanced stages (Stage >= 4),
    NEVER pulls back beginner calibration (`cal:*`) or basic (`synner_lesson:b1..b5`) drills!
    """
    rows = conn.execute(
        """SELECT item_key,
                  MAX(title) AS title,
                  MAX(overall_score) AS best_score,
                  MAX(bpm) AS best_bpm,
                  MAX(created_at) AS last_at,
                  COUNT(*) AS attempts
           FROM performance_takes
           GROUP BY item_key
           ORDER BY MAX(created_at) DESC"""
    ).fetchall()

    low_score_pick = None
    stale_pick = None

    for r in rows:
        ik = r["item_key"] or ""
        if not ik or ik == exclude_item_key:
            continue
        # Filter out beginner/calibration takes when student is on Stage 4+ (intermediate/advanced)!
        if current_stage_id >= 4:
            low_ik = ik.lower()
            is_beginner = (
                low_ik.startswith("cal:")
                or low_ik.startswith("synner_lesson:b")
                or "[iniciante]" in (r["title"] or "").lower()
            )
            if is_beginner:
                continue
        best = float(r["best_score"] or 0)
        days_ago = _days_since_iso(r["last_at"] or "")
        if best < 85.0 and low_score_pick is None:
            low_score_pick = {
                "active": True,
                "item_key": ik,
                "title": r["title"] or ik,
                "best_score": round(best, 1),
                "best_bpm": int(r["best_bpm"] or 75),
                "days_ago": round(days_ago, 1),
                "reason_type": "low_score",
                "reason": f"Melhor take em {round(best)}% (<85%) — revisão automática SRS para consolidar!",
            }
        elif days_ago >= 14.0 and stale_pick is None:
            stale_pick = {
                "active": True,
                "item_key": ik,
                "title": r["title"] or ik,
                "best_score": round(best, 1),
                "best_bpm": int(r["best_bpm"] or 75),
                "days_ago": round(days_ago, 1),
                "reason_type": "stale_14d",
                "reason": f"Sem revisão há {int(round(days_ago))} dias (>14 dias) — reforço espaçado SRS!",
            }

    return low_score_pick or stale_pick


def _pick_stage_backing_track(conn, stage: dict, root_pc: int) -> dict | None:
    """Selects the best real Backing Track (user uploads or 283 archive BTs) for the stage."""
    kws = [k.lower() for k in stage.get("bt_keywords", [])]
    # 1) Check user uploaded tracks first (especially for Rock/Metal/Synthesis!)
    user_rows = conn.execute("SELECT id, title, root_pc, scale_id, bpm FROM user_backing_tracks ORDER BY id DESC").fetchall()
    for u in user_rows:
        tlow = (u["title"] or "").lower()
        if any(k in tlow for k in kws):
            return {
                "track_key": f"user:{u['id']}",
                "title": u["title"],
                "bpm": int(u["bpm"] or 0),
                "source": "upload",
            }

    # 2) Search real archive backing tracks in media_files
    bt_rows = conn.execute(
        """SELECT m.id, m.display_name, m.filename, c.title AS course_title
           FROM media_files m
           LEFT JOIN courses c ON c.id = m.course_id
           WHERE m.media_type='audio' AND m.is_duplicate=0
             AND (LOWER(m.filename) LIKE '%backing%' OR LOWER(m.filename) LIKE '%jam%'
                  OR LOWER(m.rel_path) LIKE '%backing%' OR LOWER(c.title) LIKE '%blues%'
                  OR LOWER(c.title) LIKE '%country%' OR LOWER(c.title) LIKE '%jazz%'
                  OR LOWER(c.title) LIKE '%asato%')
           LIMIT 300"""
    ).fetchall()

    best_bt = None
    best_score = -1
    root_token = PC_SHORT[root_pc].lower()
    for b in bt_rows:
        hay = f"{b['display_name']} {b['filename']} {b['course_title'] or ''}".lower()
        sc = 0
        for k in kws:
            if k in hay:
                sc += 3
        if f" {root_token} " in f" {hay} " or f"({root_token})" in hay or f"[{root_token}]" in hay:
            sc += 2
        if "backing" in hay or "bt" in hay:
            sc += 1
        if sc > best_score:
            best_score = sc
            best_bt = b

    if best_bt:
        return {
            "track_key": f"media:{best_bt['id']}",
            "title": best_bt["display_name"] or best_bt["filename"],
            "bpm": 0,
            "source": "library",
        }
    if user_rows:
        u0 = user_rows[0]
        return {
            "track_key": f"user:{u0['id']}",
            "title": u0["title"],
            "bpm": int(u0["bpm"] or 0),
            "source": "upload",
        }
    return None


def _minutes_split(daily_minutes: int) -> tuple[int, int, int, int]:
    if daily_minutes <= 20:
        return (5, 5, 4, 6)
    if daily_minutes >= 60:
        return (15, 15, 12, 18)
    return (10, 10, 8, 12)


def get_or_create_today_session(conn) -> dict:
    """
    Returns the active 'Treino Guiado de Hoje' (4 proportional blocks) with:
      - Automatic 12-key Circle of Fifths rotation per session_number
      - Automatic Spaced Repetition (SRS) pull-back for <85% or >14d Maestro exercises
      - Real linked Archive courses/videos/PDFs/.gp & Backing Tracks!
    """
    init_conservatory_schema(conn)
    curate_archive_links_for_stages(conn, force=False)
    prof = get_student_profile(conn)

    sess_num = prof["session_number"]
    stage_id = prof["current_stage_id"]
    stage = STAGE_BY_ID[stage_id]

    existing = conn.execute(
        "SELECT * FROM guided_sessions WHERE session_number=?",
        (sess_num,),
    ).fetchone()

    if existing and int(existing["stage_id"]) == stage_id and int(existing["daily_minutes"]) == prof["daily_minutes"]:
        blocks = json.loads(existing["blocks_json"] or "[]")
        srs = json.loads(existing["srs_trigger_json"] or "{}")
        rpc = int(existing["root_pc"])
        return {
            "session_number": sess_num,
            "stage_id": stage_id,
            "stage_code": stage["code"],
            "stage_title": stage["title"],
            "stage_subtitle": stage["subtitle"],
            "pillar_focus": stage["pillar_focus"],
            "style_tag": stage["style_tag"],
            "root_pc": rpc,
            "root_label": PC_NAMES_PT[rpc],
            "root_short": PC_SHORT[rpc],
            "cof_position": ((sess_num - 1) % 12) + 1,
            "daily_minutes": int(existing["daily_minutes"]),
            "srs_review": srs if srs.get("active") else None,
            "blocks": blocks,
            "completed": bool(existing["completed"]),
            "stage_sessions_done": prof["stage_sessions_done"],
            "stage_sessions_required": stage["sessions_required"],
            "exam_ready": prof["exam_ready"],
            "exam_criteria": stage["exam_criteria"],
        }

    # Rotate key around the 12-key Circle of Fifths!
    rpc = COF_ROTATION_PCS[(sess_num - 1) % 12]
    m1, m2, m3, m4 = _minutes_split(prof["daily_minutes"])

    # Avoid repeating the exact same SRS item two consecutive sessions in a row
    prev_srs_key = ""
    prev_row = conn.execute(
        "SELECT srs_trigger_json FROM guided_sessions WHERE session_number=?",
        (sess_num - 1,),
    ).fetchone()
    if prev_row and prev_row["srs_trigger_json"]:
        try:
            prev_srs_key = json.loads(prev_row["srs_trigger_json"]).get("item_key", "")
        except Exception:
            prev_srs_key = ""

    srs = find_srs_review_candidate(conn, exclude_item_key=prev_srs_key, current_stage_id=stage_id)

    # Fetch curated real archive links for this stage
    links = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM stage_asset_links WHERE stage_id=? ORDER BY id ASC",
            (stage_id,),
        ).fetchall()
    ]
    primary_course = links[0] if links else None
    secondary_course = links[1] if len(links) > 1 else primary_course
    bt_pick = _pick_stage_backing_track(conn, stage, rpc)

    # Stage-calibrated procedural patterns, arpeggio pools & drone flavors
    stage_arp_pools = {
        1: ["Maj", "m"],
        2: ["Maj", "m", "dim"],
        3: ["m7", "7"],
        4: ["m", "dim"],
        5: ["m7", "Maj7", "7"],
        6: ["m", "dim", "dim7"],
        7: ["7", "m7", "dim7"],
        8: ["m7", "7", "Maj7", "m7b5"],
        9: ["Maj", "7", "m"],
        10: ["dim7", "m7b5", "Maj7", "m7"],
    }
    stage_arps = stage_arp_pools.get(stage_id, ["m", "dim", "dim7"])
    block2_sub_tab = "arpeggios" if stage_id in (2, 8) or (stage_id == 6 and sess_num % 2 == 1) else "scales"
    drone_flavor = "power" if stage["style_tag"] == "rock_metal" else (
        "minor" if stage["scale_id"] in ("minor", "dorian", "harmonic_minor", "blues_minor", "pentatonic_minor", "melodic_minor", "phrygian") else "major"
    )
    difficulty = "advanced" if stage_id >= 6 else ("intermediate" if stage_id >= 3 else "foundation")

    mech_ref = stage["mechanic_ref"]
    if srs:
        block1_title = f"Revisão SRS: {srs['title']}"
        block1_desc = srs["reason"]
        block1_payload = {
            "mode": "maestro",
            "item_key": srs["item_key"],
            "lesson_id": mech_ref["lesson_id"],
            "stage_id": stage_id,
            "scale_id": stage["scale_id"],
            "session_number": sess_num,
            "target_bpm": max(mech_ref["min_bpm"], int(srs.get("best_bpm") or mech_ref["min_bpm"])),
            "root_pc": rpc,
            "srs_active": True,
        }
    else:
        block1_title = f"{mech_ref['title']} em {PC_SHORT[rpc]}"
        block1_desc = f"Estudo procedural de conservatório no Maestro (ms) em {PC_NAMES_PT[rpc]} mirando {mech_ref['min_bpm']} BPM com pulso estável."
        block1_payload = {
            "mode": "maestro",
            "lesson_id": mech_ref["lesson_id"],
            "stage_id": stage_id,
            "scale_id": stage["scale_id"],
            "session_number": sess_num,
            "target_bpm": mech_ref["min_bpm"],
            "root_pc": rpc,
            "srs_active": False,
        }

    blocks = [
        {
            "id": "mechanics",
            "order": 1,
            "category": "Mecânica & Biomecânica",
            "pillar": "technique",
            "minutes": m1,
            "title": block1_title,
            "description": block1_desc,
            "is_srs": bool(srs),
            "action_label": "Abrir no Maestro (ms)",
            "action_type": "open_maestro",
            "action_payload": block1_payload,
            "archive_ref": {
                "course_id": primary_course["course_id"],
                "course_title": primary_course["course_title"],
                "media_id": primary_course["media_id"],
            } if primary_course else None,
            "completed": False,
            "completed_at": "",
        },
        {
            "id": "theory_neck",
            "order": 2,
            "category": "Teoria Profunda no Braço",
            "pillar": stage["pillar_focus"],
            "minutes": m2,
            "title": f"{stage['theory_topic']} em {PC_NAMES_PT[rpc]}",
            "description": f"Explore os intervalos, tríades e nota característica em {PC_NAMES_PT[rpc]} com o Drone Harmônico já ligado no tom.",
            "is_srs": False,
            "action_label": f"Abrir Braço + Drone em {PC_SHORT[rpc]}",
            "action_type": "open_fretboard",
            "action_payload": {
                "root_pc": rpc,
                "scale_id": stage["scale_id"],
                "sub_tab": block2_sub_tab,
                "drone_flavor": drone_flavor,
                "enable_drone": True,
            },
            "archive_ref": {
                "course_id": secondary_course["course_id"],
                "course_title": secondary_course["course_title"],
                "media_id": secondary_course["media_id"],
            } if secondary_course else None,
            "completed": False,
            "completed_at": "",
        },
        {
            "id": "ear_language",
            "order": 3,
            "category": "Linguagem & Ouvido",
            "pillar": "ear",
            "minutes": m3,
            "title": f"{stage['ear_label']} em {PC_NAMES_PT[rpc]}",
            "description": f"Treino ativo com guitarra plugada em {PC_NAMES_PT[rpc]} ({', '.join(stage_arps)}): ouça, identifique e reproduza no braço.",
            "is_srs": False,
            "action_label": "Abrir Treino Plugado",
            "action_type": "open_practice",
            "action_payload": {
                "tab": "guitar_trainer",
                "trainer_mode": stage["ear_mode"],
                "root_pc": rpc,
                "scale_id": stage["scale_id"],
                "arp_qualities": stage_arps,
                "difficulty": difficulty,
            },
            "archive_ref": None,
            "completed": False,
            "completed_at": "",
        },
        {
            "id": "application_bt",
            "order": 4,
            "category": "Aplicação em Backing Track / Repertório",
            "pillar": "rhythm",
            "minutes": m4,
            "title": f"Jam Guiada: {bt_pick['title']}" if bt_pick else f"Improvisação Guiada em {PC_NAMES_PT[rpc]}",
            "description": "Aplique as ideias dos Blocos 1–3 sobre música real acompanhando os acordes no Círculo de Quintas Vivo e HUD [Ant—Atual—Próx].",
            "is_srs": False,
            "action_label": "Tocar Backing Track",
            "action_type": "open_backing_track",
            "action_payload": {
                "root_pc": rpc,
                "scale_id": stage["scale_id"],
                "sub_tab": "backing",
                "track_key": bt_pick["track_key"] if bt_pick else None,
            },
            "archive_ref": None,
            "completed": False,
            "completed_at": "",
        },
    ]

    conn.execute(
        """INSERT OR REPLACE INTO guided_sessions
           (session_number, stage_id, root_pc, daily_minutes, srs_trigger_json, blocks_json, completed, created_at, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?, '')""",
        (
            sess_num,
            stage_id,
            rpc,
            prof["daily_minutes"],
            json.dumps(srs or {}, ensure_ascii=False),
            json.dumps(blocks, ensure_ascii=False),
            _now_iso(),
        ),
    )
    conn.commit()

    return {
        "session_number": sess_num,
        "stage_id": stage_id,
        "stage_code": stage["code"],
        "stage_title": stage["title"],
        "stage_subtitle": stage["subtitle"],
        "pillar_focus": stage["pillar_focus"],
        "style_tag": stage["style_tag"],
        "root_pc": rpc,
        "root_label": PC_NAMES_PT[rpc],
        "root_short": PC_SHORT[rpc],
        "cof_position": ((sess_num - 1) % 12) + 1,
        "daily_minutes": prof["daily_minutes"],
        "srs_review": srs,
        "blocks": blocks,
        "completed": False,
        "stage_sessions_done": prof["stage_sessions_done"],
        "stage_sessions_required": stage["sessions_required"],
        "exam_ready": prof["exam_ready"],
        "exam_criteria": stage["exam_criteria"],
    }


def complete_guided_block(conn, session_number: int, block_id: str, completed: bool = True) -> dict:
    """Marks a block in Today's Guided Session done/undone; auto-advances when all 4 blocks are complete!"""
    init_conservatory_schema(conn)
    row = conn.execute(
        "SELECT * FROM guided_sessions WHERE session_number=?",
        (int(session_number),),
    ).fetchone()
    if not row:
        return {"ok": False, "error": "Sessão guiada não encontrada."}

    blocks = json.loads(row["blocks_json"] or "[]")
    now = _now_iso()
    found = False
    for b in blocks:
        if b.get("id") == block_id:
            b["completed"] = bool(completed)
            b["completed_at"] = now if completed else ""
            found = True
            break
    if not found:
        return {"ok": False, "error": "Bloco inválido."}

    all_done = len(blocks) > 0 and all(bool(b.get("completed")) for b in blocks)
    was_completed = bool(row["completed"])
    advanced = False

    conn.execute(
        "UPDATE guided_sessions SET blocks_json=?, completed=?, completed_at=? WHERE session_number=?",
        (json.dumps(blocks, ensure_ascii=False), 1 if all_done else 0, now if all_done else "", int(session_number)),
    )

    if all_done and not was_completed:
        # Log practice session automatically & advance living evolutionary cursor!
        stage = STAGE_BY_ID.get(int(row["stage_id"]), CONSERVATORY_STAGES[0])
        conn.execute(
            """INSERT INTO practice_sessions (title, minutes, start_bpm, end_bpm, notes, created_at)
               VALUES (?, ?, 0, 0, ?, ?)""",
            (
                f"Treino Guiado #{session_number} — {stage['code']} ({PC_SHORT[int(row['root_pc'])]})",
                int(row["daily_minutes"] or 40),
                f"Etapa {stage['stage_id']}: {stage['title']} • 4 blocos concluídos",
                now,
            ),
        )
        conn.execute(
            """UPDATE student_profile
               SET session_number = session_number + 1,
                   stage_sessions_done = stage_sessions_done + 1,
                   updated_at = ?
               WHERE id=1""",
            (now,),
        )
        advanced = True

    conn.commit()
    next_session = get_or_create_today_session(conn)
    return {
        "ok": True,
        "advanced": advanced,
        "completed_session_number": int(session_number) if advanced else None,
        "session": next_session,
        "profile": get_student_profile(conn),
    }


def list_curriculum_with_assets(conn) -> list[dict]:
    """Returns all 10 Conservatory stages enriched with real curated archive links & status."""
    init_conservatory_schema(conn)
    curate_archive_links_for_stages(conn, force=False)
    prof = get_student_profile(conn)
    cur_sid = prof["current_stage_id"]

    links_rows = [dict(r) for r in conn.execute("SELECT * FROM stage_asset_links ORDER BY stage_id, id").fetchall()]
    by_stage: dict[int, list[dict]] = {}
    for lr in links_rows:
        meta = {}
        try:
            meta = json.loads(lr.get("match_rule_json") or "{}")
        except Exception:
            meta = {}
        by_stage.setdefault(int(lr["stage_id"]), []).append({
            "id": lr["id"],
            "course_id": lr["course_id"],
            "course_slug": lr["course_slug"],
            "course_title": lr["course_title"],
            "media_id": lr["media_id"],
            "asset_role": lr["asset_role"],
            "media_type": lr["media_type"],
            "counts": meta,
        })

    out = []
    for st in CONSERVATORY_STAGES:
        sid = st["stage_id"]
        status = "completed" if sid < cur_sid else ("active" if sid == cur_sid else "upcoming")
        out.append({
            **st,
            "status": status,
            "assets": by_stage.get(sid, []),
        })
    return out


def compute_conservatory_radar(conn) -> dict:
    """
    Computes the unified 6-Pillar Conservatory Mastery Radar:
      fretboard (Braço & CAGED), triads (Tríades & Acordes), rhythm (Ritmo & Groove),
      technique (Técnica & Biomecânica), theory (Teoria & Harmonia), ear (Ouvido & Improvisação).
    Initialized by the student's Diagnostic answers and dynamically boosted by real telemetry!
    """
    prof = get_student_profile(conn)
    pillars = prof["pillars"]

    scores = {k: PILLAR_LEVEL_BASE_SCORE.get(pillars.get(k, "basic"), 48) for k, _ in CONSERVATORY_PILLARS}

    # Telemetry boosts from Maestro takes, completed guided sessions, saved progressions & lessons
    takes = conn.execute(
        "SELECT overall_score, pitch_score, timing_score, bpm FROM performance_takes ORDER BY id DESC LIMIT 30"
    ).fetchall()
    if takes:
        avg_pitch = sum(float(t["pitch_score"] or 0) for t in takes) / len(takes)
        avg_timing = sum(float(t["timing_score"] or 0) for t in takes) / len(takes)
        max_bpm = max(int(t["bpm"] or 0) for t in takes)
        scores["technique"] = round(min(100, scores["technique"] * 0.65 + (avg_pitch * 0.25) + min(22, max_bpm / 6.0)))
        scores["rhythm"] = round(min(100, scores["rhythm"] * 0.60 + avg_timing * 0.40))

    done_sessions = conn.execute("SELECT COUNT(*) FROM guided_sessions WHERE completed=1").fetchone()[0]
    if done_sessions > 0:
        boost = min(22, done_sessions * 3)
        for k in scores:
            scores[k] = min(100, scores[k] + boost)

    progs_cnt = conn.execute("SELECT COUNT(*) FROM saved_progressions").fetchone()[0]
    if progs_cnt > 0:
        scores["triads"] = min(100, scores["triads"] + min(15, progs_cnt * 4))
        scores["theory"] = min(100, scores["theory"] + min(15, progs_cnt * 3))

    completed_lessons = conn.execute("SELECT COUNT(*) FROM user_progress WHERE completed=1").fetchone()[0]
    if completed_lessons > 0:
        scores["fretboard"] = min(100, scores["fretboard"] + min(18, completed_lessons * 2))

    return {k: int(max(5, min(100, round(v)))) for k, v in scores.items()}
