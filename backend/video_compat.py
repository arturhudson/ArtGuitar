r"""
ArtGuitar — Universal Video Compatibility & Safe In-Place MP4 Converter
Supports:
  1) On-demand fast-remux / transcode cache (`data/video_cache/`, 12 GB LRU)
  2) Safe Course Batch Converter (`inplace_replace` / `inplace_keep` / `cache`):
     - Fast lossless remux (-c copy +faststart) for H.264+AAC .ts/.mkv (~1-2s/video!)
     - Automatic H.264+AAC transcode for .wmv/.avi or non-browser codecs
     - Strict multi-step integrity verification (ftyp header + browser-safe H.264/AAC
       streams + duration match + 1s ffmpeg decode check) BEFORE removing original .ts!
     - Updates SQLite media_files row atomically to the new .mp4 (zero duplicates!).
"""
import os
import re
import time
import shutil
import hashlib
import threading
import subprocess
from .database import DATA_DIR, get_conn, get_setting
from .course_organizer import COMPAT_VIDEO_EXTS

VIDEO_CACHE_DIR = os.path.join(DATA_DIR, "video_cache")
os.makedirs(VIDEO_CACHE_DIR, exist_ok=True)

_JOBS_LOCK = threading.Lock()
_JOBS = {}  # cache_key -> single-video prepare job
_BATCH_LOCK = threading.Lock()
_BATCH_JOBS = {}  # course_id -> batch convert state


def find_ffmpeg_exe():
    exe = shutil.which("ffmpeg")
    if exe and os.path.isfile(exe):
        return exe
    try:
        import imageio_ffmpeg
        p = imageio_ffmpeg.get_ffmpeg_exe()
        if p and os.path.isfile(p):
            return p
    except Exception:
        pass
    return ""


def _cache_key_for_file(filepath):
    st = os.stat(filepath)
    raw = f"{os.path.abspath(filepath).lower()}|{st.st_size}|{int(st.st_mtime)}"
    return hashlib.sha1(raw.encode("utf-8", "ignore")).hexdigest()[:20]


def get_cached_mp4_path(filepath):
    if not filepath or not os.path.isfile(filepath):
        return None
    ext = os.path.splitext(filepath)[1].lower()
    if ext not in COMPAT_VIDEO_EXTS:
        return filepath
    key = _cache_key_for_file(filepath)
    dst = os.path.join(VIDEO_CACHE_DIR, f"{key}.mp4")
    if os.path.isfile(dst) and os.path.getsize(dst) > 1024:
        try:
            os.utime(dst, None)
        except OSError:
            pass
        return dst
    return None


def prune_video_cache(max_gb=None):
    if max_gb is None:
        try:
            max_gb = float(get_setting("video_cache_gb", "12") or 12)
        except Exception:
            max_gb = 12.0
    limit_bytes = max(512 * 1024 * 1024, int(max_gb * (1024 ** 3)))
    entries = []
    total = 0
    try:
        for fn in os.listdir(VIDEO_CACHE_DIR):
            if not fn.endswith(".mp4") or fn.endswith(".part.mp4"):
                continue
            fp = os.path.join(VIDEO_CACHE_DIR, fn)
            if os.path.isfile(fp):
                st = os.stat(fp)
                total += st.st_size
                entries.append((st.st_mtime, st.st_size, fp))
    except OSError:
        return 0

    if total <= limit_bytes:
        return 0

    entries.sort(key=lambda x: x[0])
    target = int(limit_bytes * 0.85)
    removed = 0
    for _, sz, fp in entries:
        if total <= target:
            break
        try:
            os.remove(fp)
            total -= sz
            removed += 1
        except OSError:
            pass
    return removed


def _parse_hhmmss(txt):
    m = re.match(r"(\d+):(\d+):(\d+(?:\.\d+)?)", txt or "")
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def probe_media_info(ffmpeg_exe, filepath):
    """Probes duration and video/audio codecs using ffmpeg -i (no separate ffprobe needed)."""
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    res = subprocess.run(
        [ffmpeg_exe, "-hide_banner", "-i", filepath],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        creationflags=creationflags,
        timeout=25,
    )
    txt = res.stderr or ""
    dur = 0.0
    md = re.search(r"Duration:\s*(\d+:\d+:\d+(?:\.\d+)?)", txt)
    if md:
        dur = _parse_hhmmss(md.group(1))
    mv = re.search(r"Stream\s+#\d+:\d+.*Video:\s*([a-zA-Z0-9_]+)", txt)
    ma = re.search(r"Stream\s+#\d+:\d+.*Audio:\s*([a-zA-Z0-9_]+)", txt)
    return {
        "duration_sec": dur,
        "has_video": bool(mv),
        "video_codec": (mv.group(1).lower() if mv else ""),
        "has_audio": bool(ma),
        "audio_codec": (ma.group(1).lower() if ma else ""),
    }


def verify_mp4_integrity(ffmpeg_exe, mp4_path, src_info=None):
    """
    Strictly validates a converted MP4 before allowing deletion of original source:
      1) File exists, > 4 KB, valid ISO MP4 `ftyp` header
      2) Browser-playable video codec (h264/vp9/av1) and audio codec (aac/mp3/opus if source had audio)
      3) Duration matches original within tolerance
      4) Clean 1-second ffmpeg decode test with exit code 0
    """
    if not mp4_path or not os.path.isfile(mp4_path) or os.path.getsize(mp4_path) < 4096:
        return False, "Arquivo MP4 gerado vazio ou ausente."
    try:
        with open(mp4_path, "rb") as f:
            head = f.read(64)
        if b"ftyp" not in head:
            return False, "Cabeçalho MP4 (ftyp) inválido."
    except OSError as e:
        return False, str(e)

    dst_info = probe_media_info(ffmpeg_exe, mp4_path)
    if not dst_info["has_video"]:
        return False, "MP4 convertido não possui trilha de vídeo."
    if dst_info["video_codec"] not in ("h264", "avc1", "vp9", "av1"):
        return False, f"Codec de vídeo não nativo no navegador: {dst_info['video_codec']}"
    if src_info and src_info.get("has_audio"):
        if not dst_info["has_audio"]:
            return False, "MP4 convertido perdeu a trilha de áudio."
        if dst_info["audio_codec"] not in ("aac", "mp3", "opus"):
            return False, f"Codec de áudio não nativo no navegador: {dst_info['audio_codec']}"
    if src_info and src_info.get("duration_sec", 0) > 2.0:
        src_d = src_info["duration_sec"]
        dst_d = dst_info["duration_sec"]
        tol = max(4.0, src_d * 0.06)
        if dst_d <= 0.1 or abs(dst_d - src_d) > tol:
            return False, f"Duração divergente (orig={src_d:.1f}s vs mp4={dst_d:.1f}s)."

    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    chk = subprocess.run(
        [ffmpeg_exe, "-v", "error", "-i", mp4_path, "-t", "1", "-f", "null", "-"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        creationflags=creationflags,
        timeout=30,
    )
    if chk.returncode != 0:
        return False, f"Erro de decodificação no MP4 gerado: {(chk.stderr or '')[:160]}"
    return True, "OK"


def _run_ffmpeg_with_progress(cmd, job):
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        creationflags=creationflags,
    )
    dur_sec = 0.0
    err_tail = []
    assert proc.stderr is not None
    try:
        for line in proc.stderr:
            ln = line.strip()
            if ln:
                err_tail.append(ln)
                if len(err_tail) > 12:
                    err_tail.pop(0)
            if dur_sec <= 0:
                md = re.search(r"Duration:\s*(\d+:\d+:\d+(?:\.\d+)?)", ln)
                if md:
                    dur_sec = _parse_hhmmss(md.group(1))
            mt = re.search(r"time=(\d+:\d+:\d+(?:\.\d+)?)", ln)
            if mt and dur_sec > 0 and job is not None:
                cur = _parse_hhmmss(mt.group(1))
                pct = max(2, min(98, int((cur / dur_sec) * 100)))
                job["progress"] = pct
    finally:
        proc.stderr.close()
    rc = proc.wait()
    return rc, "\n".join(err_tail[-4:])


def _produce_browser_mp4(filepath, tmp_path, ext, ffmpeg_exe, job=None):
    """Creates a verified browser-playable H.264+AAC MP4 at tmp_path."""
    src_info = probe_media_info(ffmpeg_exe, filepath)
    ok = False
    lossless = False
    last_err = ""

    can_fast_remux = (
        ext in (".ts", ".mkv", ".mov", ".m4v")
        and src_info["video_codec"] in ("h264", "avc1")
        and (not src_info["has_audio"] or src_info["audio_codec"] in ("aac", "mp3"))
    )

    if can_fast_remux:
        if job is not None:
            job["message"] = f"Remuxando {ext} → MP4 sem perda de qualidade..."
        cmd = [
            ffmpeg_exe, "-y", "-i", filepath,
            "-map", "0:v:0", "-map", "0:a:0?",
            "-c", "copy",
        ]
        if ext == ".ts" and src_info["audio_codec"] == "aac":
            cmd += ["-bsf:a", "aac_adtstoasc"]
        cmd += ["-movflags", "+faststart", tmp_path]
        rc, err = _run_ffmpeg_with_progress(cmd, job)
        if rc == 0:
            valid, vmsg = verify_mp4_integrity(ffmpeg_exe, tmp_path, src_info)
            if valid:
                ok = True
                lossless = True
            else:
                last_err = vmsg
        else:
            last_err = err
            # Retry plain copy without bitstream filter
            if ext == ".ts":
                cmd2 = [
                    ffmpeg_exe, "-y", "-i", filepath,
                    "-map", "0:v:0", "-map", "0:a:0?",
                    "-c", "copy", "-movflags", "+faststart", tmp_path,
                ]
                rc2, err2 = _run_ffmpeg_with_progress(cmd2, job)
                if rc2 == 0:
                    valid2, vmsg2 = verify_mp4_integrity(ffmpeg_exe, tmp_path, src_info)
                    if valid2:
                        ok = True
                        lossless = True
                    else:
                        last_err = vmsg2
                else:
                    last_err = err2

    if not ok:
        if job is not None:
            job["message"] = f"Convertendo {ext} → MP4 (H.264 + AAC)..."
            job["progress"] = 5
        cmd_tx = [
            ffmpeg_exe, "-y", "-i", filepath,
            "-map", "0:v:0", "-map", "0:a:0?",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k",
            "-movflags", "+faststart",
            tmp_path,
        ]
        rc3, err3 = _run_ffmpeg_with_progress(cmd_tx, job)
        if rc3 == 0:
            valid3, vmsg3 = verify_mp4_integrity(ffmpeg_exe, tmp_path, src_info)
            if valid3:
                ok = True
                lossless = False
            else:
                last_err = vmsg3
        else:
            last_err = err3

    return ok, lossless, last_err


def _convert_worker(key, filepath, dst_path, ext, ffmpeg_exe, job):
    tmp_path = dst_path + f".{os.getpid()}.{int(time.time())}.part.mp4"
    try:
        ok, _, last_err = _produce_browser_mp4(filepath, tmp_path, ext, ffmpeg_exe, job=job)
        if ok:
            os.replace(tmp_path, dst_path)
            prune_video_cache()
            job["status"] = "ready"
            job["progress"] = 100
            job["path"] = dst_path
            job["message"] = "Vídeo pronto!"
        else:
            job["status"] = "error"
            job["error"] = f"FFmpeg não conseguiu converter este arquivo ({ext}): {last_err[:240]}"
    except Exception as e:
        job["status"] = "error"
        job["error"] = str(e)
    finally:
        if os.path.isfile(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass
        job["event"].set()


def prepare_playable_video(media_id, filepath, wait_seconds=4.0):
    if not filepath or not os.path.isfile(filepath):
        return {"ok": False, "ready": False, "error": "Arquivo de vídeo não encontrado (verifique se o disco/Drive está conectado)."}

    ext = os.path.splitext(filepath)[1].lower()
    if ext not in COMPAT_VIDEO_EXTS:
        return {
            "ok": True,
            "ready": True,
            "status": "ready",
            "progress": 100,
            "ext": ext,
            "url": f"/api/media/{media_id}",
            "mode": "direct",
        }

    cached = get_cached_mp4_path(filepath)
    if cached:
        return {
            "ok": True,
            "ready": True,
            "status": "ready",
            "progress": 100,
            "ext": ext,
            "url": f"/api/media/playable/{media_id}",
            "mode": "cached",
        }

    ffmpeg_exe = find_ffmpeg_exe()
    if not ffmpeg_exe:
        return {
            "ok": False,
            "ready": False,
            "needs_ffmpeg": True,
            "ext": ext,
            "error": f"Formato {ext} não é nativo no navegador e FFmpeg não está disponível. Use 'Player Externo'.",
        }

    key = _cache_key_for_file(filepath)
    dst_path = os.path.join(VIDEO_CACHE_DIR, f"{key}.mp4")

    with _JOBS_LOCK:
        job = _JOBS.get(key)
        if not job or job["status"] == "error":
            job = {
                "status": "converting",
                "progress": 5,
                "path": "",
                "error": "",
                "message": f"Preparando vídeo {ext} para o navegador...",
                "event": threading.Event(),
            }
            _JOBS[key] = job
            th = threading.Thread(
                target=_convert_worker,
                args=(key, filepath, dst_path, ext, ffmpeg_exe, job),
                daemon=True,
            )
            th.start()

    if wait_seconds > 0 and job["status"] == "converting":
        job["event"].wait(timeout=wait_seconds)

    if job["status"] == "ready":
        return {
            "ok": True,
            "ready": True,
            "status": "ready",
            "progress": 100,
            "ext": ext,
            "url": f"/api/media/playable/{media_id}",
            "mode": "converted",
        }
    if job["status"] == "error":
        return {
            "ok": False,
            "ready": False,
            "status": "error",
            "ext": ext,
            "error": job["error"] or "Erro ao preparar vídeo.",
        }
    return {
        "ok": True,
        "ready": False,
        "status": "converting",
        "progress": job["progress"],
        "message": job["message"],
        "ext": ext,
    }


def convert_single_video_inplace(media_row, delete_original=True, db_path=None):
    """
    Converts a non-MP4 video right inside its course folder, strictly verifies MP4
    integrity, updates the SQLite media_files row to the new .mp4, and ONLY THEN
    deletes the original .ts/.wmv/.avi (avoiding duplicates safely!).
    """
    ffmpeg_exe = find_ffmpeg_exe()
    if not ffmpeg_exe:
        return {"ok": False, "error": "FFmpeg não encontrado."}

    src_path = media_row["full_path"]
    if not src_path or not os.path.isfile(src_path):
        return {"ok": False, "error": f"Arquivo original ausente: {src_path}"}

    ext = os.path.splitext(src_path)[1].lower()
    if ext == ".mp4":
        return {"ok": True, "already_mp4": True, "mp4_path": src_path}

    base_no_ext = os.path.splitext(src_path)[0]
    dst_mp4 = base_no_ext + ".mp4"
    tmp_mp4 = dst_mp4 + f".artguitar_tmp_{os.getpid()}.mp4"

    try:
        # Avoid overwriting an already-existing different .mp4 with same stem
        if os.path.isfile(dst_mp4) and os.path.getsize(dst_mp4) > 4096:
            valid_ex, _ = verify_mp4_integrity(ffmpeg_exe, dst_mp4, probe_media_info(ffmpeg_exe, src_path))
            if valid_ex:
                ok, lossless, err = True, True, ""
            else:
                ok, lossless, err = _produce_browser_mp4(src_path, tmp_mp4, ext, ffmpeg_exe)
                if ok:
                    os.replace(tmp_mp4, dst_mp4)
        else:
            ok, lossless, err = _produce_browser_mp4(src_path, tmp_mp4, ext, ffmpeg_exe)
            if ok:
                os.replace(tmp_mp4, dst_mp4)

        if not ok:
            return {"ok": False, "error": err or "Falha na conversão/verificação do MP4."}

        # Update SQLite row to point cleanly to the new .mp4!
        new_fn = os.path.basename(dst_mp4)
        old_rel = media_row.get("rel_path") or ""
        new_rel = (os.path.splitext(old_rel)[0] + ".mp4") if old_rel else new_fn
        new_sz = os.path.getsize(dst_mp4)

        conn = get_conn(db_path)
        try:
            # Remove any duplicate row that already had dst_mp4 before updating
            conn.execute("DELETE FROM media_files WHERE full_path=? AND id!=?", (dst_mp4, int(media_row["id"])))
            conn.execute(
                """UPDATE media_files
                   SET filename=?, ext='.mp4', full_path=?, rel_path=?, size_bytes=?
                   WHERE id=?""",
                (new_fn, dst_mp4, new_rel, new_sz, int(media_row["id"])),
            )
            conn.commit()
        finally:
            conn.close()

        deleted = False
        if delete_original and os.path.abspath(src_path).lower() != os.path.abspath(dst_mp4).lower():
            try:
                os.remove(src_path)
                deleted = True
            except OSError:
                deleted = False

        return {
            "ok": True,
            "mp4_path": dst_mp4,
            "size_bytes": new_sz,
            "lossless": lossless,
            "deleted_original": deleted,
        }
    except Exception as e:
        return {"ok": False, "error": str(e)}
    finally:
        if os.path.isfile(tmp_mp4):
            try:
                os.remove(tmp_mp4)
            except OSError:
                pass


def get_course_batch_status(course_id):
    with _BATCH_LOCK:
        st = _BATCH_JOBS.get(int(course_id))
        if not st:
            return {"ok": True, "running": False, "total": 0, "done": 0, "converted": 0, "errors": []}
        return {"ok": True, **{k: v for k, v in st.items() if k != "event"}}


def start_course_batch_convert(course_id, mode="inplace_replace", db_path=None):
    """
    Batch-converts all non-MP4 videos in a course:
      - mode='inplace_replace': saves verified .mp4 in course folder, updates DB, deletes old .ts/.wmv/.avi!
      - mode='inplace_keep':    saves verified .mp4 in course folder, updates DB, keeps original.
      - mode='cache':           saves .mp4 in ArtGuitar video_cache only.
    """
    cid = int(course_id)
    with _BATCH_LOCK:
        cur = _BATCH_JOBS.get(cid)
        if cur and cur.get("running"):
            return {"ok": True, "already_running": True, **{k: v for k, v in cur.items() if k != "event"}}

    conn = get_conn(db_path)
    rows = conn.execute(
        "SELECT * FROM media_files WHERE course_id=? AND media_type='video' AND is_duplicate=0",
        (cid,),
    ).fetchall()
    conn.close()

    targets = [dict(r) for r in rows if (r["ext"] or "").lower() in COMPAT_VIDEO_EXTS]
    if not targets:
        return {"ok": True, "running": False, "total": 0, "done": 0, "converted": 0, "errors": [], "message": "Todos os vídeos deste curso já estão em MP4!"}

    state = {
        "running": True,
        "mode": mode,
        "total": len(targets),
        "done": 0,
        "converted": 0,
        "deleted_originals": 0,
        "current_name": targets[0]["display_name"],
        "errors": [],
        "event": threading.Event(),
    }
    with _BATCH_LOCK:
        _BATCH_JOBS[cid] = state

    def _worker():
        try:
            for item in targets:
                state["current_name"] = item["display_name"]
                if mode in ("inplace_replace", "inplace_keep"):
                    res = convert_single_video_inplace(
                        item,
                        delete_original=(mode == "inplace_replace"),
                        db_path=db_path,
                    )
                    if res.get("ok"):
                        state["converted"] += 1
                        if res.get("deleted_original"):
                            state["deleted_originals"] += 1
                    else:
                        state["errors"].append(f"{item['filename']}: {res.get('error', 'Erro')}")
                else:
                    res = prepare_playable_video(item["id"], item["full_path"], wait_seconds=600.0)
                    if res.get("ok") and res.get("ready"):
                        state["converted"] += 1
                    else:
                        state["errors"].append(f"{item['filename']}: {res.get('error', 'Erro')}")
                state["done"] += 1
        finally:
            state["running"] = False
            state["current_name"] = ""
            state["event"].set()

    threading.Thread(target=_worker, daemon=True).start()
    return {"ok": True, **{k: v for k, v in state.items() if k != "event"}}


def open_in_external_player(filepath):
    if not filepath or not os.path.isfile(filepath):
        return {"ok": False, "error": "Arquivo não encontrado no computador/Drive."}
    try:
        os.startfile(filepath)
        return {"ok": True, "file": filepath}
    except Exception as e:
        return {"ok": False, "error": str(e)}
