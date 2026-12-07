r"""
Guitar Atelier Pro — Lean Local & Google Drive Scanner (ZERO Telegram)
Indexes Artur's configured folders (Estudo Guitarra, Google Drive, Drive Plus,
Tabs Convertidas, Tabs Baixadas) cleanly with deduplication by size + normalized name.
"""
import os
import re
import unicodedata
from datetime import datetime
from .database import get_conn

MEDIA_EXTS = {
    ".mp4": "video", ".mkv": "video", ".webm": "video", ".mov": "video", ".avi": "video", ".wmv": "video", ".ts": "video",
    ".pdf": "pdf",
    ".gp": "gp", ".gpx": "gp", ".gp5": "gp", ".gp4": "gp", ".gp3": "gp", ".ptb": "gp", ".musicxml": "gp", ".xml": "gp",
    ".mp3": "audio", ".wav": "audio", ".flac": "audio", ".ogg": "audio", ".m4a": "audio",
    ".jpg": "image", ".jpeg": "image", ".png": "image", ".webp": "image",
    ".srt": "subtitle", ".vtt": "subtitle",
}

PALETTE = ["#f59e0b", "#38bdf8", "#10b981", "#a855f7", "#f43f5e", "#06b6d4", "#84cc16"]


def _slugify(text):
    s = unicodedata.normalize("NFKD", str(text or ""))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:90] or "acervo"


def _guess_category(name):
    low = name.lower()
    if "jazz" in low or "bossa" in low:
        return "Jazz / Bossa"
    if "blues" in low:
        return "Blues"
    if "metal" in low or "sevenfold" in low or "shred" in low:
        return "Metal / Shred"
    if "fusion" in low or "nieri" in low or "hutchings" in low:
        return "Fusion"
    if "modo" in low or "harmon" in low or "teoria" in low or "caged" in low:
        return "Teoria & Modos"
    if "rock" in low:
        return "Rock"
    return "Guitarra Geral"


def scan_all_folders(db_path=None):
    conn = get_conn(db_path)
    folders = conn.execute("SELECT * FROM sync_folders WHERE enabled=1 ORDER BY id").fetchall()
    now = datetime.now().isoformat(timespec="seconds")

    seen_fp = set()
    courses_seen = {}
    scanned_files = 0
    duplicates = 0

    for fld in folders:
        root_dir = fld["path"]
        stype = fld["source_type"]
        if not root_dir or not os.path.isdir(root_dir):
            continue

        try:
            top_entries = sorted(os.listdir(root_dir))
        except OSError:
            continue

        # Each immediate subfolder becomes a course; loose files go into folder course
        loose_course_slug = _slugify(f"{stype}-{os.path.basename(root_dir)}")
        course_targets = []
        for entry in top_entries:
            full = os.path.join(root_dir, entry)
            if os.path.isdir(full):
                course_targets.append((entry, full, _slugify(f"{stype}-{entry}")))

        # Walk top-level loose files too
        course_targets.append((fld["label"], root_dir, loose_course_slug))

        for idx, (c_title, c_path, c_slug) in enumerate(course_targets):
            is_root_loose = (c_path == root_dir)
            collected = []

            if is_root_loose:
                for fn in top_entries:
                    fp = os.path.join(root_dir, fn)
                    if not os.path.isfile(fp):
                        continue
                    ext = os.path.splitext(fn)[1].lower()
                    mtype = MEDIA_EXTS.get(ext)
                    if mtype:
                        collected.append((fp, fn, ext, mtype, "Arquivos Principais"))
            else:
                for dirpath, _, filenames in os.walk(c_path):
                    rel_dir = os.path.relpath(dirpath, c_path).replace("\\", "/")
                    mod_name = "Aulas Principais" if rel_dir == "." else rel_dir
                    for fn in sorted(filenames):
                        ext = os.path.splitext(fn)[1].lower()
                        mtype = MEDIA_EXTS.get(ext)
                        if mtype:
                            collected.append((os.path.join(dirpath, fn), fn, ext, mtype, mod_name))

            if not collected:
                continue

            if c_slug not in courses_seen:
                color = PALETTE[idx % len(PALETTE)]
                conn.execute(
                    """INSERT INTO courses (slug, title, instructor, category, source_type, root_path, cover_color, updated_at)
                       VALUES (?, ?, '', ?, ?, ?, ?, ?)
                       ON CONFLICT(slug) DO UPDATE SET
                         title=excluded.title, category=excluded.category,
                         source_type=excluded.source_type, root_path=excluded.root_path, updated_at=excluded.updated_at""",
                    (c_slug, c_title, _guess_category(c_title), stype, c_path, color, now),
                )
                cid = conn.execute("SELECT id FROM courses WHERE slug=?", (c_slug,)).fetchone()["id"]
                courses_seen[c_slug] = cid
            else:
                cid = courses_seen[c_slug]

            for fp, fn, ext, mtype, mod_name in collected:
                try:
                    sz = os.path.getsize(fp)
                except OSError:
                    sz = 0
                norm_name = _slugify(os.path.splitext(fn)[0])
                fprint = f"{norm_name}:{sz}"
                is_dup = 1 if (sz > 1024 and fprint in seen_fp) else 0
                if is_dup:
                    duplicates += 1
                else:
                    seen_fp.add(fprint)

                disp = os.path.splitext(fn)[0]
                rel_p = os.path.relpath(fp, c_path).replace("\\", "/")
                conn.execute(
                    """INSERT INTO media_files
                       (course_id, module_name, display_name, filename, ext, media_type, full_path, rel_path, size_bytes, fingerprint, is_duplicate, source_type)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                       ON CONFLICT(full_path) DO UPDATE SET
                         course_id=excluded.course_id, module_name=excluded.module_name,
                         size_bytes=excluded.size_bytes, is_duplicate=excluded.is_duplicate""",
                    (cid, mod_name, disp, fn, ext, mtype, fp, rel_p, sz, fprint, is_dup, stype),
                )
                scanned_files += 1

        conn.execute("UPDATE sync_folders SET last_scan=? WHERE id=?", (now, fld["id"]))

    # Recompute exact per-course media counts
    conn.execute("""
        UPDATE courses SET
          video_count = (SELECT COUNT(*) FROM media_files m WHERE m.course_id=courses.id AND m.media_type='video' AND m.is_duplicate=0),
          pdf_count   = (SELECT COUNT(*) FROM media_files m WHERE m.course_id=courses.id AND m.media_type='pdf' AND m.is_duplicate=0),
          gp_count    = (SELECT COUNT(*) FROM media_files m WHERE m.course_id=courses.id AND m.media_type='gp' AND m.is_duplicate=0),
          audio_count = (SELECT COUNT(*) FROM media_files m WHERE m.course_id=courses.id AND m.media_type='audio' AND m.is_duplicate=0),
          image_count = (SELECT COUNT(*) FROM media_files m WHERE m.course_id=courses.id AND m.media_type='image' AND m.is_duplicate=0)
    """)
    conn.commit()
    conn.close()

    return {
        "courses": len(courses_seen),
        "scanned_files": scanned_files,
        "duplicates_hidden": duplicates,
    }
