r"""
ArtGuitar — Lean Multi-Threaded Local Desktop Server (Port 8766)
Serves the compiled React/Vite bundle (`frontend/dist/`), provides HTTP 206
Range streaming for videos/PDFs/audios/GPs, automatic `.ts/.wmv/.avi/.mkv`
browser video compatibility, natural course ordering + companion pairing,
Guitar Pro 8 bridge, and 4-stage PDF-to-TAB conversion (AlphaTex + .gp5).
"""
import os
import re
import sys
import json
import base64
import socket
import threading
import mimetypes
import urllib.parse
from email.parser import BytesParser
from email.policy import default as email_default_policy
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

SERVER_VERSION = "4.0.0"

from .curriculum_curator import (
    complete_guided_block,
    curate_archive_links_for_stages,
    get_or_create_today_session,
    get_student_profile,
    list_curriculum_with_assets,
    save_student_profile,
)
from .stem_separator import (
    STEMS_DIR,
    get_stem_status,
    start_stem_separation,
)
from .audio_di_bridge import (
    list_audio_di_devices,
    save_di_config,
    probe_di_channel,
)

from .database import (
    APP_DIR,
    init_db,
    get_conn,
    backup_database,
    get_setting,
    set_setting,
    list_sync_folders,
    add_sync_folder,
    delete_sync_folder,
    save_progress,
    log_practice_session,
    get_practice_summary,
    list_saved_progressions,
    save_progression,
    delete_progression,
    import_legacy_progress,
    get_converted_tab,
    get_converted_tabs_media_map,
    list_converted_tabs,
    update_converted_tab,
    delete_converted_tab,
    save_performance_take,
    list_performance_takes,
    get_technique_metrics,
    save_user_lick,
    list_user_licks,
    delete_user_lick,
    toggle_bookmark,
    log_fretboard_error,
    list_fretboard_errors,
    resolve_fretboard_errors,
    get_daily_challenge_status,
    submit_daily_challenge_run,
    EVOLUTION_DIARY_DIR,
    get_stage_exam_status,
    record_stage_exam_gate,
    save_evolution_diary_take,
    list_evolution_diary_takes,
    delete_evolution_diary_take,
    list_repertoire_projects,
    create_repertoire_project,
    upsert_repertoire_section,
    log_repertoire_set,
    delete_repertoire_project,
    list_bookmarks,
    get_dashboard_telemetry,
    list_backing_tracks,
    save_user_backing_track,
    update_backing_track_meta,
    delete_user_backing_track,
    analyze_backing_track,
)
from .scanner import scan_all_folders
from .course_organizer import organize_course_modules
from .guitarpro_bridge import (
    find_guitar_pro_exe,
    open_in_guitar_pro,
    export_beats_to_musicxml_and_open,
    compile_score_to_gp5_bytes,
    normalize_beats_to_score,
)
from .solo_parsers import SoloParseError, parse_solo
from .solo_analyzer import analyze_solo, get_built_in_samples, transpose_solo_score
from .video_compat import (
    find_ffmpeg_exe,
    get_cached_mp4_path,
    prepare_playable_video,
    start_course_batch_convert,
    get_course_batch_status,
    open_in_external_player,
)
from .pdf_tab_converter import (
    has_pymupdf,
    has_pyguitarpro,
    get_ai_settings_payload,
    test_ai_connection,
    inspect_pdf_file,
    inspect_pdf_base64,
    convert_pdf_to_tab,
    convert_pdf_offline_vector,
    build_manual_prompt_kit,
    import_pasted_tab,
)

DIST_DIR = os.path.join(APP_DIR, "frontend", "dist")

EXTRA_MIME = {
    ".gp": "application/octet-stream",
    ".gpx": "application/octet-stream",
    ".gp5": "application/octet-stream",
    ".gp4": "application/octet-stream",
    ".gp3": "application/octet-stream",
    ".musicxml": "application/xml; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".mp4": "video/mp4",
    ".m4v": "video/mp4",
    ".webm": "video/webm",
    ".mkv": "video/x-matroska",
    ".ts": "video/mp2t",
    ".wmv": "video/x-ms-wmv",
    ".avi": "video/x-msvideo",
    ".mov": "video/quicktime",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".flac": "audio/flac",
    ".ogg": "audio/ogg",
    ".m4a": "audio/mp4",
    ".pdf": "application/pdf",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".svg": "image/svg+xml",
    ".json": "application/json; charset=utf-8",
    ".sf2": "application/octet-stream",
}


class AtelierHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    db_path = None

    def log_message(self, format, *args):
        pass

    def _send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        n = int(self.headers.get("Content-Length", "0") or 0)
        if n <= 0:
            return {}
        try:
            return json.loads(self.rfile.read(n).decode("utf-8"))
        except Exception:
            return {}

    def _read_multipart(self, content_type):
        n = int(self.headers.get("Content-Length", "0") or 0)
        if n <= 0 or n > 64 * 1024 * 1024:
            return {}, {}
        raw = self.rfile.read(n)
        header_block = f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("latin-1")
        msg = BytesParser(policy=email_default_policy).parsebytes(header_block + raw)
        fields = {}
        files = {}
        if msg.is_multipart():
            for part in msg.iter_parts():
                name = part.get_param("name", header="content-disposition")
                if not name:
                    continue
                fname = part.get_filename()
                payload = part.get_payload(decode=True) or b""
                if fname:
                    files[name] = (fname, payload)
                else:
                    charset = part.get_content_charset() or "utf-8"
                    fields[name] = payload.decode(charset, errors="replace")
        return fields, files

    def _send_binary(self, data, content_type, filename=None, status=200):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        if filename:
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(data)

    def _handle_solo_deconstruct_payload(self, fields, raw_bytes=None, filename=None):
        try:
            fmt = fields.get("format") or "auto"
            content_text = fields.get("contentText")
            file_b64 = fields.get("fileBase64")
            fname = filename or fields.get("filename")
            title = fields.get("title")

            # Read-only 1-click loading directly from cataloged SQLite media_files
            media_raw = fields.get("mediaId") or fields.get("media_id")
            if raw_bytes is None and not file_b64 and not content_text and media_raw not in (None, "", 0, "0"):
                media_id = int(media_raw)
                with get_conn() as conn:
                    row = conn.execute(
                        "SELECT full_path, display_name FROM media_files WHERE id = ?",
                        (media_id,),
                    ).fetchone()
                full_path = row["full_path"] if row else None
                if not row or not full_path or not os.path.isfile(full_path):
                    self._send_json({"ok": False, "error": "Arquivo de partitura não encontrado ou Drive offline."}, 404)
                    return
                m_ext = os.path.splitext(full_path)[1].lower()
                if m_ext not in (".gp", ".gp3", ".gp4", ".gp5", ".gpx", ".xml", ".musicxml", ".mxl", ".mid", ".midi", ".txt", ".tab", ".wav", ".mp3", ".ogg", ".flac"):
                    self._send_json({"ok": False, "error": f"Extensão não suportada para análise harmônica: {m_ext}"}, 400)
                    return
                with open(full_path, "rb") as mf:
                    raw_bytes = mf.read()
                fname = fname or os.path.basename(full_path) or row["display_name"]
            chords = fields.get("chords")
            if isinstance(chords, str) and chords.strip():
                try:
                    chords = json.loads(chords)
                except Exception:
                    chords = None
            chords_text = fields.get("chordsText")
            key_hint = fields.get("keyHint")
            bpm_raw = fields.get("bpmOverride")
            bpm_override = float(bpm_raw) if bpm_raw not in (None, "", 0, "0") else None
            track_raw = fields.get("trackIndex")
            track_index = int(track_raw) if track_raw not in (None, "") else None

            has_explicit_chords = bool(chords) or bool(chords_text and str(chords_text).strip())
            parsed = parse_solo(
                format_hint=fmt,
                content_text=content_text,
                file_base64=file_b64,
                raw_bytes=raw_bytes,
                filename=fname,
                title=title,
                bpm_override=bpm_override,
                has_explicit_chords=has_explicit_chords,
                track_index=track_index,
            )
            analyzed = analyze_solo(
                parsed,
                chords_override=chords if isinstance(chords, list) else None,
                chords_text=chords_text,
                key_hint=key_hint,
                bpm_override=bpm_override,
            )
            self._send_json(analyzed, 200)
        except SoloParseError as exc:
            self._send_json({"ok": False, "error": str(exc)}, 400)
        except Exception as exc:
            self._send_json({"ok": False, "error": f"Erro ao analisar solo: {exc}"}, 400)

    def _stream_file(self, filepath):
        if not filepath or not os.path.isfile(filepath):
            self._send_json({"ok": False, "error": "Arquivo não encontrado ou Drive offline."}, 404)
            return
        try:
            f = open(filepath, "rb")
            size = os.path.getsize(filepath)
        except OSError:
            self._send_json({"ok": False, "error": "Sem permissão de leitura neste arquivo."}, 403)
            return

        try:
            ext = os.path.splitext(filepath)[1].lower()
            ctype = EXTRA_MIME.get(ext) or mimetypes.guess_type(filepath)[0] or "application/octet-stream"
            start, end, status = 0, size - 1, 200
            rng = self.headers.get("Range")
            if rng and rng.startswith("bytes="):
                try:
                    parts = rng.replace("bytes=", "").split(",")[0].strip().split("-")
                    if parts[0]:
                        start = int(parts[0])
                    if len(parts) > 1 and parts[1]:
                        end = int(parts[1])
                    end = min(end, size - 1)
                    if start >= size:
                        self.send_response(416)
                        self.send_header("Content-Range", f"bytes */{size}")
                        self.end_headers()
                        return
                    status = 206
                except Exception:
                    start, end, status = 0, size - 1, 200

            length = max(0, end - start + 1)
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(length))
            self.send_header("Access-Control-Allow-Origin", "*")
            if status == 206:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.end_headers()

            f.seek(start)
            rem = length
            while rem > 0:
                chunk = f.read(min(65536, rem))
                if not chunk:
                    break
                self.wfile.write(chunk)
                rem -= len(chunk)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        finally:
            try:
                f.close()
            except Exception:
                pass

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)
        dbp = self.db_path

        if path == "/api/status":
            conn = get_conn(dbp)
            counts = {
                "courses": conn.execute("SELECT COUNT(*) FROM courses").fetchone()[0],
                "videos": conn.execute("SELECT COUNT(*) FROM media_files WHERE media_type='video' AND is_duplicate=0").fetchone()[0],
                "pdfs": conn.execute("SELECT COUNT(*) FROM media_files WHERE media_type='pdf' AND is_duplicate=0").fetchone()[0],
                "gp": conn.execute("SELECT COUNT(*) FROM media_files WHERE media_type='gp' AND is_duplicate=0").fetchone()[0],
                "audios": conn.execute("SELECT COUNT(*) FROM media_files WHERE media_type='audio' AND is_duplicate=0").fetchone()[0],
                "completed": conn.execute("SELECT COUNT(*) FROM user_progress WHERE completed=1").fetchone()[0],
                "converted_tabs": conn.execute("SELECT COUNT(*) FROM converted_tabs").fetchone()[0],
            }
            folders = [dict(r) for r in conn.execute("SELECT * FROM sync_folders ORDER BY id").fetchall()]
            conn.close()
            self._send_json({
                "ok": True,
                "app": "ArtGuitar",
                "version": SERVER_VERSION,
                "guitar_pro_exe": find_guitar_pro_exe(db_path=dbp),
                "ffmpeg_ready": bool(find_ffmpeg_exe()),
                "pymupdf_ready": has_pymupdf(),
                "pyguitarpro_ready": has_pyguitarpro(),
                "counts": counts,
                "folders": folders,
            })
            return

        if path == "/api/settings/ai":
            self._send_json(get_ai_settings_payload(db_path=dbp))
            return

        if path == "/api/dashboard":
            self._send_json(get_dashboard_telemetry(dbp))
            return

        if path == "/api/academy/profile":
            conn = get_conn(dbp)
            try:
                self._send_json({"ok": True, "profile": get_student_profile(conn)})
            finally:
                conn.close()
            return

        if path == "/api/academy/curriculum":
            conn = get_conn(dbp)
            try:
                self._send_json({
                    "ok": True,
                    "profile": get_student_profile(conn),
                    "stages": list_curriculum_with_assets(conn),
                })
            finally:
                conn.close()
            return

        if path == "/api/academy/today":
            conn = get_conn(dbp)
            try:
                self._send_json({
                    "ok": True,
                    "profile": get_student_profile(conn),
                    "session": get_or_create_today_session(conn),
                })
            finally:
                conn.close()
            return

        if path == "/api/takes":
            ik = (qs.get("item_key", [""])[0] or "").strip() or None
            self._send_json({"ok": True, "takes": list_performance_takes(item_key=ik, limit=40, db_path=dbp)})
            return

        if path == "/api/licks":
            self._send_json({"ok": True, "licks": list_user_licks(dbp)})
            return

        if path == "/api/bookmarks":
            self._send_json({"ok": True, "bookmarks": list_bookmarks(dbp)})
            return

        if path == "/api/folders":
            self._send_json({"ok": True, "folders": list_sync_folders(dbp)})
            return

        if path == "/api/backing-tracks":
            q = (qs.get("q", [""])[0] or "").strip()
            cid = (qs.get("course_id", [""])[0] or "").strip() or None
            kind = (qs.get("kind", ["all"])[0] or "all").strip()
            lim = int(qs.get("limit", ["300"])[0] or 300)
            self._send_json(list_backing_tracks(q=q, course_id=cid, kind=kind, limit=lim, db_path=dbp))
            return

        if path == "/api/progress":
            conn = get_conn(dbp)
            rows = [dict(r) for r in conn.execute("SELECT * FROM user_progress ORDER BY updated_at DESC").fetchall()]
            conn.close()
            self._send_json({"ok": True, "progress": rows})
            return

        if path == "/api/practice":
            self._send_json({"ok": True, **get_practice_summary(dbp)})
            return

        if path == "/api/progressions":
            self._send_json({"ok": True, "progressions": list_saved_progressions(dbp)})
            return

        if path == "/api/solo/samples":
            self._send_json({"ok": True, "samples": get_built_in_samples()})
            return

        if path == "/api/courses":
            conn = get_conn(dbp)
            rows = conn.execute("""
                SELECT c.*,
                  (
                    SELECT COUNT(DISTINCT up.item_key)
                    FROM user_progress up
                    WHERE up.completed = 1
                      AND (
                        up.item_key LIKE 'course:' || c.id || ':%'
                        OR up.item_key LIKE 'course_' || c.id || ':%'
                        OR up.item_key = 'course:' || c.id
                        OR EXISTS (
                          SELECT 1 FROM media_files m
                          WHERE m.course_id = c.id
                            AND m.is_duplicate = 0
                            AND (
                              up.item_key = 'media:' || m.id
                              OR up.item_key = 'lesson:' || m.id
                              OR up.item_key = 'file:' || m.id
                              OR up.item_key = CAST(m.id AS TEXT)
                              OR up.item_key = m.full_path
                            )
                        )
                      )
                  ) AS completed_lessons
                FROM courses c
                ORDER BY (c.video_count * 5 + c.gp_count * 3 + c.pdf_count * 2 + c.audio_count) DESC, c.title ASC
            """).fetchall()
            conn.close()
            self._send_json({"ok": True, "courses": [dict(r) for r in rows]})
            return

        if path.startswith("/api/courses/") and path.endswith("/convert-status"):
            parts = path.strip("/").split("/")
            cid = parts[2] if len(parts) >= 4 else ""
            if not cid.isdigit():
                self._send_json({"ok": False, "error": "Curso inválido"}, 400)
                return
            self._send_json(get_course_batch_status(int(cid)))
            return

        if path.startswith("/api/courses/"):
            cid = path.split("/")[-1]
            conn = get_conn(dbp)
            course = conn.execute("SELECT * FROM courses WHERE id=?", (cid,)).fetchone()
            if not course:
                conn.close()
                self._send_json({"ok": False, "error": "Curso não encontrado"}, 404)
                return
            files = conn.execute(
                "SELECT * FROM media_files WHERE course_id=? AND is_duplicate=0",
                (cid,),
            ).fetchall()
            conn.close()
            conv_map = get_converted_tabs_media_map(dbp)
            modules = organize_course_modules(files, converted_media_map=conv_map)
            self._send_json({
                "ok": True,
                "course": dict(course),
                "modules": modules,
            })
            return

        if path == "/api/tabs/local":
            q = (qs.get("q", [""])[0] or "").strip().lower()
            conn = get_conn(dbp)
            if q:
                rows = conn.execute("""
                    SELECT m.*, c.title AS course_title FROM media_files m
                    LEFT JOIN courses c ON c.id=m.course_id
                    WHERE m.media_type='gp' AND m.is_duplicate=0
                      AND (LOWER(m.display_name) LIKE ? OR LOWER(m.filename) LIKE ? OR LOWER(c.title) LIKE ?)
                    ORDER BY c.title ASC, m.filename ASC LIMIT 300
                """, (f"%{q}%", f"%{q}%", f"%{q}%")).fetchall()
            else:
                rows = conn.execute("""
                    SELECT m.*, c.title AS course_title FROM media_files m
                    LEFT JOIN courses c ON c.id=m.course_id
                    WHERE m.media_type='gp' AND m.is_duplicate=0
                    ORDER BY c.title ASC, m.filename ASC LIMIT 300
                """).fetchall()
            conn.close()
            self._send_json({"ok": True, "tabs": [dict(r) for r in rows]})
            return

        if path == "/api/audios/local":
            q = (qs.get("q", [""])[0] or "").strip().lower()
            conn = get_conn(dbp)
            if q:
                rows = conn.execute("""
                    SELECT m.*, c.title AS course_title FROM media_files m
                    LEFT JOIN courses c ON c.id=m.course_id
                    WHERE m.media_type='audio' AND m.is_duplicate=0
                      AND (LOWER(m.display_name) LIKE ? OR LOWER(c.title) LIKE ?)
                    ORDER BY c.title ASC, m.filename ASC LIMIT 250
                """, (f"%{q}%", f"%{q}%")).fetchall()
            else:
                rows = conn.execute("""
                    SELECT m.*, c.title AS course_title FROM media_files m
                    LEFT JOIN courses c ON c.id=m.course_id
                    WHERE m.media_type='audio' AND m.is_duplicate=0
                    ORDER BY c.title ASC, m.filename ASC LIMIT 250
                """).fetchall()
            conn.close()
            self._send_json({"ok": True, "audios": [dict(r) for r in rows]})
            return

        if path.startswith("/api/media/prepare/"):
            mid = path.split("/")[-1]
            conn = get_conn(dbp)
            row = conn.execute("SELECT full_path FROM media_files WHERE id=?", (mid,)).fetchone()
            conn.close()
            if not row:
                self._send_json({"ok": False, "ready": False, "error": "Mídia não encontrada"}, 404)
                return
            self._send_json(prepare_playable_video(mid, row["full_path"]))
            return

        if path.startswith("/api/media/playable/"):
            mid = path.split("/")[-1]
            conn = get_conn(dbp)
            row = conn.execute("SELECT full_path FROM media_files WHERE id=?", (mid,)).fetchone()
            conn.close()
            if not row:
                self._send_json({"ok": False, "error": "Mídia não encontrada"}, 404)
                return
            play_path = get_cached_mp4_path(row["full_path"])
            if not play_path:
                res = prepare_playable_video(mid, row["full_path"], wait_seconds=12.0)
                if res.get("ready"):
                    play_path = get_cached_mp4_path(row["full_path"]) or row["full_path"]
                else:
                    self._send_json(res, 202 if res.get("status") == "converting" else 500)
                    return
            self._stream_file(play_path)
            return

        if path.startswith("/api/media/"):
            mid = path.split("/")[-1]
            conn = get_conn(dbp)
            row = conn.execute("SELECT full_path FROM media_files WHERE id=?", (mid,)).fetchone()
            conn.close()
            if not row:
                self._send_json({"ok": False, "error": "Mídia não encontrada"}, 404)
                return
            self._stream_file(row["full_path"])
            return

        if path.startswith("/api/pdf/inspect/"):
            mid = path.split("/")[-1]
            conn = get_conn(dbp)
            row = conn.execute("SELECT id, full_path, display_name FROM media_files WHERE id=?", (mid,)).fetchone()
            conn.close()
            if not row:
                self._send_json({"ok": False, "error": "PDF não encontrado no banco."}, 404)
                return
            res = inspect_pdf_file(row["full_path"], title=row["display_name"], media_id=row["id"], db_path=dbp)
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/pdf/converted":
            self._send_json({"ok": True, "tabs": list_converted_tabs(dbp)})
            return

        if path.startswith("/api/pdf/converted/") and path.endswith("/gp5"):
            parts = path.strip("/").split("/")
            tid = parts[3] if len(parts) >= 5 else ""
            tab = get_converted_tab(tid, db_path=dbp) if tid.isdigit() else None
            if not tab or not tab.get("gp5_path") or not os.path.isfile(tab["gp5_path"]):
                self._send_json({"ok": False, "error": "Arquivo .gp5 não disponível."}, 404)
                return
            self._stream_file(tab["gp5_path"])
            return

        if path.startswith("/api/pdf/converted/"):
            tid = path.split("/")[-1]
            tab = get_converted_tab(tid, db_path=dbp) if tid.isdigit() else None
            if not tab:
                self._send_json({"ok": False, "error": "TAB convertida não encontrada."}, 404)
                return
            self._send_json({"ok": True, "tab": tab})
            return

        if path == "/api/active/error-log":
            lim = int(qs.get("limit", ["30"])[0] or "30")
            unres = qs.get("unresolved", ["1"])[0] != "0"
            self._send_json(list_fretboard_errors(limit=lim, unresolved_only=unres, db_path=dbp))
            return

        if path == "/api/active/daily-challenge":
            dk = qs.get("day_key", [""])[0] or None
            self._send_json(get_daily_challenge_status(day_key=dk, db_path=dbp))
            return

        if path.startswith("/api/exams/stage/"):
            sid_raw = path.split("/")[-1]
            if sid_raw.isdigit():
                self._send_json(get_stage_exam_status(int(sid_raw), db_path=dbp))
                return

        if path == "/api/diary/takes":
            sid = qs.get("stage_id", [""])[0]
            pid = qs.get("project_id", [""])[0]
            self._send_json(
                list_evolution_diary_takes(
                    stage_id=int(sid) if sid.isdigit() else None,
                    project_id=int(pid) if pid.isdigit() else None,
                    db_path=dbp,
                )
            )
            return

        if path.startswith("/api/diary/audio/"):
            fname = os.path.basename(urllib.parse.unquote(path.split("/api/diary/audio/", 1)[1]))
            fp = os.path.join(EVOLUTION_DIARY_DIR, fname)
            if not fname or not os.path.isfile(fp):
                self._send_json({"ok": False, "error": "Áudio do diário não encontrado"}, 404)
                return
            self._stream_file(fp)
            return

        if path == "/api/repertoire/projects":
            self._send_json(list_repertoire_projects(db_path=dbp))
            return

        if path == "/api/stems/status":
            tk = qs.get("track_key", [""])[0]
            model = qs.get("model", ["htdemucs_6s"])[0] or "htdemucs_6s"
            self._send_json(get_stem_status(tk, model_name=model))
            return

        if path.startswith("/api/stems/audio/"):
            rest = urllib.parse.unquote(path.split("/api/stems/audio/", 1)[1]).strip("/")
            parts = rest.split("/")
            if len(parts) == 2:
                skey = os.path.basename(parts[0])
                fname = os.path.basename(parts[1])
                fp = os.path.join(STEMS_DIR, skey, fname)
                if os.path.isfile(fp):
                    self._stream_file(fp)
                    return
            self._send_json({"ok": False, "error": "Stem não encontrado"}, 404)
            return

        if path == "/api/audio-bridge/devices":
            self._send_json(list_audio_di_devices(db_path=dbp))
            return

        if path == "/api/metrics/technique":
            self._send_json(get_technique_metrics(db_path=dbp))
            return

        if path == "/api/file":
            fp = qs.get("path", [""])[0]
            if not fp or not os.path.isfile(fp):
                self._send_json({"ok": False, "error": "Arquivo não encontrado"}, 404)
                return
            norm_fp = os.path.abspath(fp).lower()
            allowed = norm_fp.startswith(os.path.abspath(APP_DIR).lower())
            if not allowed:
                conn = get_conn(dbp)
                for fld in conn.execute("SELECT path FROM sync_folders").fetchall():
                    if fld["path"] and norm_fp.startswith(os.path.abspath(fld["path"]).lower()):
                        allowed = True
                        break
                conn.close()
            if not allowed:
                self._send_json({"ok": False, "error": "Caminho fora das pastas autorizadas"}, 403)
                return
            self._stream_file(fp)
            return

        # Serve compiled React/Vite production bundle
        rel = "index.html" if path in ("", "/") else path.lstrip("/")
        target = os.path.abspath(os.path.join(DIST_DIR, rel))
        if not target.startswith(os.path.abspath(DIST_DIR)) or not os.path.isfile(target):
            target = os.path.join(DIST_DIR, "index.html")
        self._stream_file(target)

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        ctype = (self.headers.get("Content-Type") or "").strip()
        if path == "/api/solo/deconstruct" and ctype.lower().startswith("multipart/form-data"):
            fields, files = self._read_multipart(ctype)
            f_entry = files.get("file") or files.get("audio") or files.get("tab") or (next(iter(files.values()), None))
            fname, fbytes = f_entry if f_entry else (None, None)
            self._handle_solo_deconstruct_payload(fields, raw_bytes=fbytes, filename=fname)
            return

        body = self._read_json()
        dbp = self.db_path

        if path == "/api/solo/deconstruct":
            self._handle_solo_deconstruct_payload(body)
            return

        if path == "/api/solo/transpose":
            score_obj = body.get("score")
            target_pc = body.get("targetRootPc")
            if score_obj is None or target_pc is None:
                self._send_json({"ok": False, "error": "Parâmetros 'score' e 'targetRootPc' são obrigatórios."}, 400)
                return
            try:
                shift_pos = bool(body.get("shiftPosition", True))
                res = transpose_solo_score(score_obj, int(target_pc), shift_position=shift_pos)
                self._send_json(res, 200)
            except Exception as exc:
                self._send_json({"ok": False, "error": f"Falha ao transpor solo: {exc}"}, 400)
            return

        if path == "/api/gp/export_gp5":
            beats = body.get("beats")
            if not beats:
                self._send_json({"ok": False, "error": "Nenhuma batida informada para exportação .gp5."}, 400)
                return
            try:
                title = str(body.get("title") or "ArtGuitar_Solo").strip()
                bpm = body.get("bpm") or 100
                tuning = body.get("tuning")
                ts = body.get("timeSignature") or "4/4"
                score = normalize_beats_to_score(title, bpm=bpm, tuning=tuning, beats=beats, time_signature=ts)
                gp5_bytes = compile_score_to_gp5_bytes(score)
                if not gp5_bytes:
                    self._send_json({"ok": False, "error": "PyGuitarPro não disponível para gerar .gp5."}, 500)
                    return
                safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", title).strip("_")[:50] or "ArtGuitar_Solo"
                self._send_binary(gp5_bytes, "audio/x-guitar-pro", filename=f"{safe_slug}.gp5", status=200)
            except Exception as exc:
                self._send_json({"ok": False, "error": f"Falha ao compilar .gp5: {exc}"}, 400)
            return

        if path == "/api/settings/ai/test":
            res = test_ai_connection(
                provider=body.get("provider"),
                model=body.get("model"),
                api_key=body.get("api_key"),
                db_path=dbp,
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path.startswith("/api/courses/") and path.endswith("/convert-videos"):
            parts = path.strip("/").split("/")
            cid = parts[2] if len(parts) >= 4 else ""
            if not cid.isdigit():
                self._send_json({"ok": False, "error": "Curso inválido"}, 400)
                return
            mode = body.get("mode", "inplace_replace")
            if mode not in ("inplace_replace", "inplace_keep", "cache"):
                mode = "inplace_replace"
            self._send_json(start_course_batch_convert(int(cid), mode=mode, db_path=dbp))
            return

        if path == "/api/admin/shutdown":
            self._send_json({"ok": True, "stopping": True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return

        if path == "/api/settings/ai":
            if body.get("provider") in ("gemini", "openai"):
                set_setting("ai_provider", body["provider"], db_path=dbp)
            if body.get("model"):
                set_setting("ai_model", str(body["model"]).strip(), db_path=dbp)
            if "gemini_api_key" in body and body["gemini_api_key"] is not None:
                val = str(body["gemini_api_key"]).strip()
                if val and not val.startswith("••••"):
                    set_setting("gemini_api_key", val, db_path=dbp)
                elif val == "":
                    set_setting("gemini_api_key", "", db_path=dbp)
            if "openai_api_key" in body and body["openai_api_key"] is not None:
                val = str(body["openai_api_key"]).strip()
                if val and not val.startswith("••••"):
                    set_setting("openai_api_key", val, db_path=dbp)
                elif val == "":
                    set_setting("openai_api_key", "", db_path=dbp)
            self._send_json(get_ai_settings_payload(db_path=dbp))
            return

        if path == "/api/media/open-external":
            fp = body.get("path", "")
            mid = body.get("media_id")
            if mid and not fp:
                conn = get_conn(dbp)
                row = conn.execute("SELECT full_path FROM media_files WHERE id=?", (int(mid),)).fetchone()
                conn.close()
                fp = row["full_path"] if row else ""
            self._send_json(open_in_external_player(fp))
            return

        if path == "/api/pdf/inspect-upload":
            res = inspect_pdf_base64(
                filename=body.get("filename", "Tab.pdf"),
                pdf_base64=body.get("pdf_base64", ""),
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/pdf/convert-local":
            media_id = body.get("media_id")
            pdf_path = ""
            default_title = body.get("title") or ""
            if media_id:
                conn = get_conn(dbp)
                row = conn.execute("SELECT id, full_path, display_name FROM media_files WHERE id=?", (int(media_id),)).fetchone()
                conn.close()
                if not row:
                    self._send_json({"ok": False, "error": "PDF não encontrado no acervo."}, 404)
                    return
                pdf_path = row["full_path"]
                default_title = default_title or row["display_name"]
            res = convert_pdf_offline_vector(
                pdf_path=pdf_path or None,
                pdf_base64=body.get("pdf_base64"),
                filename=body.get("filename") or default_title or "Tab.pdf",
                pages=body.get("pages"),
                title=default_title,
                media_id=int(media_id) if media_id else None,
                force=bool(body.get("force", False)),
                db_path=dbp,
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/pdf/prompt-kit":
            media_id = body.get("media_id")
            pdf_path = ""
            default_title = body.get("title") or ""
            if media_id:
                conn = get_conn(dbp)
                row = conn.execute("SELECT id, full_path, display_name FROM media_files WHERE id=?", (int(media_id),)).fetchone()
                conn.close()
                if row:
                    pdf_path = row["full_path"]
                    default_title = default_title or row["display_name"]
            res = build_manual_prompt_kit(
                pdf_path=pdf_path or None,
                pdf_base64=body.get("pdf_base64"),
                filename=body.get("filename") or default_title or "Tab.pdf",
                pages=body.get("pages"),
                title=default_title,
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/pdf/import-pasted":
            media_id = body.get("media_id")
            pdf_path = ""
            default_title = body.get("title") or "Tab Importada"
            if media_id:
                conn = get_conn(dbp)
                row = conn.execute("SELECT full_path, display_name FROM media_files WHERE id=?", (int(media_id),)).fetchone()
                conn.close()
                if row:
                    pdf_path = row["full_path"]
                    default_title = body.get("title") or row["display_name"]
            res = import_pasted_tab(
                pasted_text=body.get("text", ""),
                title=default_title,
                media_id=int(media_id) if media_id else None,
                pdf_path=pdf_path,
                pages_spec=str(body.get("pages_spec") or "manual"),
                db_path=dbp,
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/pdf/convert":
            media_id = body.get("media_id")
            pdf_path = ""
            default_title = body.get("title") or ""
            if media_id:
                conn = get_conn(dbp)
                row = conn.execute("SELECT id, full_path, display_name FROM media_files WHERE id=?", (int(media_id),)).fetchone()
                conn.close()
                if not row:
                    self._send_json({"ok": False, "error": "PDF não encontrado no acervo."}, 404)
                    return
                pdf_path = row["full_path"]
                default_title = default_title or row["display_name"]
            res = convert_pdf_to_tab(
                pdf_path=pdf_path or None,
                pdf_base64=body.get("pdf_base64"),
                filename=body.get("filename") or default_title or "Tab.pdf",
                pages=body.get("pages"),
                title=default_title,
                media_id=int(media_id) if media_id else None,
                provider=body.get("provider"),
                model=body.get("model"),
                force=bool(body.get("force", False)),
                db_path=dbp,
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path.startswith("/api/pdf/converted/") and path.endswith("/update"):
            parts = path.strip("/").split("/")
            tid = parts[3] if len(parts) >= 5 else ""
            if not tid.isdigit():
                self._send_json({"ok": False, "error": "ID inválido"}, 400)
                return
            updated = update_converted_tab(
                int(tid),
                alphatex=body.get("alphatex"),
                title=body.get("title"),
                bpm=body.get("bpm"),
                db_path=dbp,
            )
            if not updated:
                self._send_json({"ok": False, "error": "TAB convertida não encontrada"}, 404)
                return
            self._send_json({"ok": True, "tab": updated})
            return

        if path == "/api/pdf/converted/delete":
            if body.get("id"):
                delete_converted_tab(int(body["id"]), db_path=dbp)
            self._send_json({"ok": True})
            return

        if path == "/api/takes":
            take = save_performance_take(
                item_key=body.get("item_key", "custom"),
                title=body.get("title", "Take"),
                category=body.get("category", "lick"),
                bpm=body.get("bpm", 100),
                overall_score=body.get("overall_score", 0),
                grade=body.get("grade", "B"),
                pitch_score=body.get("pitch_score", 0),
                timing_score=body.get("timing_score", 0),
                avg_offset_ms=body.get("avg_offset_ms", 0),
                tendency=body.get("tendency", "tight"),
                weakest_bar=body.get("weakest_bar", 0),
                weak_bars=body.get("weak_bars") or [],
                notes_detail=body.get("notes_detail") or [],
                technique_family=body.get("technique_family"),
                db_path=dbp,
            )
            self._send_json({"ok": True, "take": take})
            return

        if path == "/api/licks":
            lk = save_user_lick(
                title=body.get("title", "Meu Lick"),
                beats=body.get("beats") or [],
                artist_ref=body.get("artist_ref", "Autoral"),
                style=body.get("style", "Fusion / Moderno"),
                root_pc=body.get("root_pc", 9),
                scale_id=body.get("scale_id", "dorian"),
                bpm=body.get("bpm", 100),
                target_bpm=body.get("target_bpm", 120),
                best_bpm=body.get("best_bpm", 0),
                formula_summary=body.get("formula_summary", ""),
                notes=body.get("notes", ""),
                lick_id=body.get("id"),
                db_path=dbp,
            )
            self._send_json({"ok": True, "lick": lk})
            return

        if path == "/api/licks/delete":
            if body.get("id"):
                delete_user_lick(int(body["id"]), db_path=dbp)
            self._send_json({"ok": True})
            return

        if path == "/api/bookmarks/toggle":
            res = toggle_bookmark(
                item_key=body.get("item_key", ""),
                item_type=body.get("item_type", "lesson"),
                title=body.get("title", "Favorito"),
                subtitle=body.get("subtitle", ""),
                payload=body.get("payload") or {},
                db_path=dbp,
            )
            self._send_json(res)
            return

        if path == "/api/backing-tracks/upload":
            b64 = str(body.get("audio_base64") or "")
            if "," in b64:
                b64 = b64.split(",", 1)[1]
            try:
                raw = base64.b64decode(b64)
            except Exception:
                self._send_json({"ok": False, "error": "Áudio base64 inválido."}, 400)
                return
            res = save_user_backing_track(
                title=body.get("title") or body.get("filename") or "Backing Track",
                filename=body.get("filename") or "backing.mp3",
                raw_bytes=raw,
                source=body.get("source") or "upload",
                root_pc=body.get("root_pc"),
                scale_id=body.get("scale_id") or "",
                bpm=body.get("bpm") or 0,
                db_path=dbp,
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/backing-tracks/meta":
            res = update_backing_track_meta(
                track_key=body.get("track_key", ""),
                title=body.get("title"),
                root_pc=body.get("root_pc"),
                scale_id=body.get("scale_id"),
                bpm=body.get("bpm"),
                favorite=body.get("favorite"),
                loop_a=body.get("loop_a"),
                loop_b=body.get("loop_b"),
                clear_loop=bool(body.get("clear_loop", False)),
                chords=body.get("chords"),
                db_path=dbp,
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/backing-tracks/delete":
            if body.get("id"):
                delete_user_backing_track(int(body["id"]), db_path=dbp)
            self._send_json({"ok": True})
            return

        if path == "/api/backing-tracks/analyze":
            res = analyze_backing_track(
                track_key=body.get("track_key", ""),
                force=bool(body.get("force", False)),
                db_path=dbp,
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/academy/profile":
            conn = get_conn(dbp)
            try:
                prof = save_student_profile(
                    conn,
                    pillars=body.get("pillars") or {},
                    primary_style=body.get("primary_style") or "rock_metal",
                    secondary_styles=body.get("secondary_styles") or ["blues", "jazz", "country"],
                    daily_minutes=int(body.get("daily_minutes") or 40),
                    override_stage_id=body.get("override_stage_id"),
                )
                sess = get_or_create_today_session(conn)
                self._send_json({"ok": True, "profile": prof, "session": sess})
            finally:
                conn.close()
            return

        if path == "/api/academy/today/complete-block":
            conn = get_conn(dbp)
            try:
                res = complete_guided_block(
                    conn,
                    session_number=int(body.get("session_number") or 1),
                    block_id=str(body.get("block_id") or ""),
                    completed=bool(body.get("completed", True)),
                )
                self._send_json(res, 200 if res.get("ok") else 400)
            finally:
                conn.close()
            return

        if path == "/api/academy/curate":
            conn = get_conn(dbp)
            try:
                cnt = curate_archive_links_for_stages(conn, force=True)
                self._send_json({"ok": True, "linked_assets": cnt, "stages": list_curriculum_with_assets(conn)})
            finally:
                conn.close()
            return

        if path == "/api/progress":
            save_progress(
                item_key=body.get("item_key", ""),
                item_type=body.get("item_type", "lesson"),
                completed=body.get("completed"),
                best_bpm=body.get("best_bpm"),
                notes=body.get("notes"),
                db_path=dbp,
            )
            self._send_json({"ok": True})
            return

        if path == "/api/practice/log":
            log_practice_session(
                title=body.get("title", "Sessão de Prática"),
                minutes=body.get("minutes", 10),
                start_bpm=body.get("start_bpm", 0),
                end_bpm=body.get("end_bpm", 0),
                notes=body.get("notes", ""),
                db_path=dbp,
            )
            self._send_json({"ok": True, **get_practice_summary(dbp)})
            return

        if path == "/api/progressions":
            pid = save_progression(
                title=body.get("title", "Progressão Modal"),
                tonic_pc=body.get("tonic_pc", 0),
                home_mode=body.get("home_mode", "major"),
                chords_json=body.get("chords_json", "[]"),
                db_path=dbp,
            )
            self._send_json({"ok": True, "id": pid})
            return

        if path == "/api/progressions/delete":
            if body.get("id"):
                delete_progression(body["id"], db_path=dbp)
            self._send_json({"ok": True})
            return

        if path == "/api/scan":
            stats = scan_all_folders(db_path=dbp)
            self._send_json({"ok": True, "stats": stats})
            return

        if path == "/api/folders":
            res = add_sync_folder(
                label=body.get("label", ""),
                path=body.get("path", ""),
                source_type=body.get("source_type", "gdrive"),
                db_path=dbp,
            )
            if res.get("ok") and body.get("scan_now", True):
                res["stats"] = scan_all_folders(db_path=dbp)
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/folders/delete":
            if body.get("id"):
                res = delete_sync_folder(int(body["id"]), db_path=dbp)
                self._send_json(res)
                return
            self._send_json({"ok": False, "error": "ID inválido"}, 400)
            return

        if path == "/api/import-legacy-progress":
            self._send_json(import_legacy_progress(db_path=dbp))
            return

        if path == "/api/guitarpro/open":
            fp = body.get("path", "")
            mid = body.get("media_id")
            if mid and not fp:
                conn = get_conn(dbp)
                row = conn.execute("SELECT full_path FROM media_files WHERE id=?", (int(mid),)).fetchone()
                conn.close()
                fp = row["full_path"] if row else ""
            self._send_json(open_in_guitar_pro(fp, db_path=dbp))
            return

        if path == "/api/guitarpro/export-open":
            self._send_json(
                export_beats_to_musicxml_and_open(
                    title=body.get("title", "Estudo"),
                    bpm=body.get("bpm", 100),
                    beats=body.get("beats") or [],
                    tuning_midis=body.get("tuning_midis"),
                    launch_gp=bool(body.get("launch", True)),
                )
            )
            return

        if path == "/api/active/error-log":
            self._send_json(
                log_fretboard_error(
                    mode=body.get("mode", "notes"),
                    target_label=body.get("target_label", ""),
                    expected_pc=int(body.get("expected_pc", 0)),
                    played_pc=body.get("played_pc"),
                    string_idx=body.get("string_idx"),
                    fret=body.get("fret"),
                    input_source=body.get("input_source", "click"),
                    db_path=dbp,
                )
            )
            return

        if path == "/api/active/error-log/resolve":
            self._send_json(
                resolve_fretboard_errors(
                    error_id=body.get("error_id"),
                    expected_pc=body.get("expected_pc"),
                    string_idx=body.get("string_idx"),
                    db_path=dbp,
                )
            )
            return

        if path == "/api/active/daily-challenge/submit":
            self._send_json(
                submit_daily_challenge_run(
                    day_key=body.get("day_key"),
                    score=int(body.get("score", 0)),
                    total=int(body.get("total", 5)),
                    duration_sec=int(body.get("duration_sec", 0)),
                    answers=body.get("answers") or [],
                    db_path=dbp,
                )
            )
            return

        if path.startswith("/api/exams/stage/") and path.endswith("/gate"):
            parts = path.strip("/").split("/")
            if len(parts) >= 4 and parts[2].isdigit():
                self._send_json(
                    record_stage_exam_gate(
                        stage_id=int(parts[2]),
                        gate=int(body.get("gate", 1)),
                        payload=body,
                        db_path=dbp,
                    )
                )
                return

        if path == "/api/diary/takes":
            res = save_evolution_diary_take(
                label=body.get("label", "Gravação Diário"),
                audio_b64=body.get("audio_base64", ""),
                ext=body.get("ext", "webm"),
                stage_id=body.get("stage_id"),
                project_id=body.get("project_id"),
                bpm=int(body.get("bpm", 0)),
                duration_sec=float(body.get("duration_sec", 0)),
                notes=body.get("notes", ""),
                db_path=dbp,
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/diary/takes/delete":
            if body.get("id"):
                self._send_json(delete_evolution_diary_take(int(body["id"]), db_path=dbp))
                return
            self._send_json({"ok": False, "error": "ID inválido"}, 400)
            return

        if path == "/api/repertoire/projects":
            self._send_json(
                create_repertoire_project(
                    title=body.get("title", "Novo Projeto"),
                    artist=body.get("artist", ""),
                    source_type=body.get("source_type", "custom"),
                    source_ref=body.get("source_ref", ""),
                    target_bpm=int(body.get("target_bpm", 120)),
                    sections=body.get("sections"),
                    notes=body.get("notes", ""),
                    db_path=dbp,
                )
            )
            return

        if path == "/api/repertoire/projects/delete":
            if body.get("id"):
                self._send_json(delete_repertoire_project(int(body["id"]), db_path=dbp))
                return
            self._send_json({"ok": False, "error": "ID inválido"}, 400)
            return

        if path.startswith("/api/repertoire/projects/") and path.endswith("/sections"):
            parts = path.strip("/").split("/")
            if len(parts) >= 5 and parts[3].isdigit():
                self._send_json(upsert_repertoire_section(int(parts[3]), body, db_path=dbp))
                return

        if path.startswith("/api/repertoire/projects/") and path.endswith("/log"):
            parts = path.strip("/").split("/")
            if len(parts) >= 5 and parts[3].isdigit():
                self._send_json(
                    log_repertoire_set(
                        project_id=int(parts[3]),
                        section_id=body.get("section_id"),
                        bpm_clean=int(body.get("bpm_clean", 80)),
                        speed_pct=int(body.get("speed_pct", 100)),
                        sets_count=int(body.get("sets_count", 3)),
                        notes=body.get("notes", ""),
                        db_path=dbp,
                    )
                )
                return

        if path == "/api/stems/separate":
            res = start_stem_separation(
                track_key=body.get("track_key", ""),
                model_name=body.get("model", "htdemucs_6s"),
                force=bool(body.get("force", False)),
                db_path=dbp,
            )
            self._send_json(res, 200 if res.get("ok") else 400)
            return

        if path == "/api/audio-bridge/config":
            self._send_json(
                save_di_config(
                    device_id=body.get("device_id"),
                    channel=int(body.get("channel", 1)),
                    enabled=bool(body.get("enabled", False)),
                    db_path=dbp,
                )
            )
            return

        if path == "/api/audio-bridge/probe":
            self._send_json(
                probe_di_channel(
                    device_id=body.get("device_id"),
                    channel=int(body.get("channel", 1)),
                    duration_sec=float(body.get("duration_sec", 1.2)),
                )
            )
            return

        if path == "/api/backup":
            res = backup_database(db_path=dbp)
            self._send_json(res, 200 if res.get("ok") else 500)
            return

        self._send_json({"ok": False, "error": "Endpoint não encontrado"}, 404)


class ExclusiveThreadingHTTPServer(ThreadingHTTPServer):
    """Prevents two ArtGuitar instances from silently sharing port 8766 on Windows."""
    allow_reuse_address = False

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def _background_startup_scan():
    """Silently re-indexes local & Google Drive folders shortly after startup without blocking the UI."""
    import time
    time.sleep(2.5)
    try:
        scan_all_folders()
    except Exception:
        pass


def run_server(host="127.0.0.1", port=8766):
    init_db()
    server = ExclusiveThreadingHTTPServer((host, port), AtelierHandler)
    print(f"ArtGuitar v{SERVER_VERSION} rodando em http://{host}:{port}", flush=True)
    threading.Thread(target=_background_startup_scan, daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    p = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
    run_server(port=p)
