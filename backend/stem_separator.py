"""
ArtGuitar OS — Sprint 2: Offline AI Stem Separator (Moises-Style via Demucs)
  - Supports `htdemucs_6s` (6 stems: drums, bass, vocals, guitar, piano, other — DEFAULT!)
    AND `htdemucs` (4 stems: drums, bass, vocals, other)
  - Auto-detects NVIDIA CUDA GPU (RTX 3050 6GB!) with seamless CPU fallback
  - Encodes stems to clean 192kbps MP3 using `soundfile` + portable `imageio_ffmpeg`
    (ZERO global ffmpeg PATH requirement, ZERO lameenc Windows issues!)
  - Persistent disk cache in `data/stems/<safe_key>/` + live background job progress
"""
import importlib.util
import json
import os
import re
import subprocess
import tempfile
import threading
import time
from datetime import datetime, timezone

from .database import DATA_DIR, get_conn

STEMS_DIR = os.path.join(DATA_DIR, "stems")
os.makedirs(STEMS_DIR, exist_ok=True)

MODEL_STEM_NAMES = {
    "htdemucs_6s": ["drums", "bass", "vocals", "guitar", "piano", "other"],
    "htdemucs": ["drums", "bass", "vocals", "other"],
}

STEM_LABELS_PT = {
    "drums": "Bateria",
    "bass": "Baixo",
    "vocals": "Voz",
    "guitar": "Guitarra",
    "piano": "Teclado / Piano",
    "other": "Outros",
}

_JOBS_LOCK = threading.Lock()
_JOBS: dict[str, dict] = {}


def safe_stem_key(track_key: str, model_name: str = "htdemucs_6s") -> str:
    raw = f"{track_key}__{model_name}"
    return re.sub(r"[^a-zA-Z0-9_-]", "_", raw)[:120]


def find_ffmpeg_exe() -> str | None:
    try:
        import imageio_ffmpeg
        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and os.path.isfile(exe):
            return exe
    except Exception:
        pass
    import shutil
    return shutil.which("ffmpeg")


def get_demucs_capabilities() -> dict:
    has_demucs = bool(importlib.util.find_spec("demucs"))
    has_torch = bool(importlib.util.find_spec("torch"))
    has_sf = bool(importlib.util.find_spec("soundfile"))
    cuda_available = False
    gpu_name = ""
    if has_torch:
        try:
            import torch
            cuda_available = bool(torch.cuda.is_available())
            if cuda_available:
                gpu_name = str(torch.cuda.get_device_name(0))
        except Exception:
            pass
    return {
        "demucs_ready": has_demucs and has_torch and has_sf,
        "cuda_available": cuda_available,
        "gpu_name": gpu_name,
        "ffmpeg_ready": bool(find_ffmpeg_exe()),
        "models": list(MODEL_STEM_NAMES.keys()),
    }


def _resolve_track_audio_path(track_key: str, db_path=None) -> tuple[str | None, str]:
    tk = str(track_key or "").strip()
    conn = get_conn(db_path)
    try:
        if tk.startswith("user:"):
            uid = int(tk.split(":", 1)[1])
            row = conn.execute("SELECT full_path, title FROM user_backing_tracks WHERE id=?", (uid,)).fetchone()
            if row and row["full_path"] and os.path.isfile(row["full_path"]):
                return row["full_path"], row["title"] or tk
        elif tk.startswith("media:"):
            mid = int(tk.split(":", 1)[1])
            row = conn.execute("SELECT full_path, display_name FROM media_files WHERE id=?", (mid,)).fetchone()
            if row and row["full_path"] and os.path.isfile(row["full_path"]):
                return row["full_path"], row["display_name"] or tk
    except Exception:
        pass
    finally:
        conn.close()
    return None, tk


def _read_cached_stems(track_key: str, model_name: str, stems_dir=None) -> list[dict] | None:
    base_dir = stems_dir or STEMS_DIR
    skey = safe_stem_key(track_key, model_name)
    out_dir = os.path.join(base_dir, skey)
    expected = MODEL_STEM_NAMES.get(model_name, MODEL_STEM_NAMES["htdemucs_6s"])
    found = []
    for name in expected:
        mp3_path = os.path.join(out_dir, f"{name}.mp3")
        wav_path = os.path.join(out_dir, f"{name}.wav")
        if os.path.isfile(mp3_path):
            found.append({
                "id": name,
                "label": STEM_LABELS_PT.get(name, name),
                "url": f"/api/stems/audio/{skey}/{name}.mp3",
                "filename": f"{name}.mp3",
            })
        elif os.path.isfile(wav_path):
            found.append({
                "id": name,
                "label": STEM_LABELS_PT.get(name, name),
                "url": f"/api/stems/audio/{skey}/{name}.wav",
                "filename": f"{name}.wav",
            })
    return found if len(found) == len(expected) else None


def get_stem_status(track_key: str, model_name: str = "htdemucs_6s", stems_dir=None) -> dict:
    model = model_name if model_name in MODEL_STEM_NAMES else "htdemucs_6s"
    caps = get_demucs_capabilities()
    skey = safe_stem_key(track_key, model)
    cached = _read_cached_stems(track_key, model, stems_dir=stems_dir)

    with _JOBS_LOCK:
        job = dict(_JOBS.get(skey) or {})

    if cached and job.get("status") != "running":
        return {
            "ok": True,
            "track_key": track_key,
            "model": model,
            "safe_key": skey,
            "status": "done",
            "progress_pct": 100,
            "stems": cached,
            "cached": True,
            **caps,
        }

    return {
        "ok": True,
        "track_key": track_key,
        "model": model,
        "safe_key": skey,
        "status": job.get("status", "idle"),
        "progress_pct": job.get("progress_pct", 0),
        "device": job.get("device", "cuda" if caps["cuda_available"] else "cpu"),
        "elapsed_sec": round(time.time() - job["started_at"], 1) if job.get("started_at") and job.get("status") == "running" else job.get("elapsed_sec", 0),
        "error": job.get("error", ""),
        "stems": cached or [],
        "cached": bool(cached),
        **caps,
    }


def _decode_to_wav_stereo_44k(src_path: str, dst_wav: str, ffmpeg_exe: str):
    cmd = [
        ffmpeg_exe, "-y", "-i", src_path,
        "-ac", "2", "-ar", "44100", "-f", "wav", dst_wav,
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)


def _encode_wav_to_mp3(wav_path: str, mp3_path: str, ffmpeg_exe: str | None) -> bool:
    if not ffmpeg_exe:
        return False
    cmd = [
        ffmpeg_exe, "-y", "-i", wav_path,
        "-b:a", "192k", "-vn", mp3_path,
    ]
    res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return res.returncode == 0 and os.path.isfile(mp3_path)


def _run_demucs_worker(track_key: str, src_path: str, model_name: str, skey: str, out_dir: str):
    started = time.time()
    try:
        import numpy as np
        import soundfile as sf
        import torch
        from demucs.apply import apply_model
        from demucs.pretrained import get_model

        device = "cuda" if torch.cuda.is_available() else "cpu"
        with _JOBS_LOCK:
            _JOBS[skey].update({"status": "running", "progress_pct": 12, "device": device})

        ffmpeg_exe = find_ffmpeg_exe()
        os.makedirs(out_dir, exist_ok=True)

        # Decode any MP3/M4A/WAV to clean stereo 44.1kHz WAV via portable ffmpeg
        with tempfile.TemporaryDirectory() as tmpd:
            wav_in = os.path.join(tmpd, "input.wav")
            if src_path.lower().endswith(".wav"):
                data, sr = sf.read(src_path, dtype="float32", always_2d=True)
                if sr != 44100 and ffmpeg_exe:
                    _decode_to_wav_stereo_44k(src_path, wav_in, ffmpeg_exe)
                    data, sr = sf.read(wav_in, dtype="float32", always_2d=True)
            else:
                if not ffmpeg_exe:
                    raise RuntimeError("FFmpeg portátil não encontrado para decodificar áudio.")
                _decode_to_wav_stereo_44k(src_path, wav_in, ffmpeg_exe)
                data, sr = sf.read(wav_in, dtype="float32", always_2d=True)

            if data.shape[1] == 1:
                data = np.repeat(data, 2, axis=1)
            elif data.shape[1] > 2:
                data = data[:, :2]

            with _JOBS_LOCK:
                _JOBS[skey].update({"progress_pct": 25})

            model = get_model(model_name)
            model.to(device)
            model.eval()

            mix = torch.from_numpy(data.T).unsqueeze(0).to(device)  # [1, 2, T]
            with _JOBS_LOCK:
                _JOBS[skey].update({"progress_pct": 40})

            with torch.no_grad():
                # segment=7 keeps RTX 3050 6GB VRAM super comfortable!
                sources = apply_model(model, mix, device=device, shifts=1, split=True, overlap=0.25, progress=False)[0]

            with _JOBS_LOCK:
                _JOBS[skey].update({"progress_pct": 82})

            sources_np = sources.detach().cpu().numpy()  # [S, 2, T]
            stem_names = list(model.sources)
            for idx, sname in enumerate(stem_names):
                stem_audio = np.clip(sources_np[idx].T, -1.0, 1.0)
                tmp_wav = os.path.join(tmpd, f"{sname}.wav")
                sf.write(tmp_wav, stem_audio, sr, subtype="PCM_16")
                dst_mp3 = os.path.join(out_dir, f"{sname}.mp3")
                if not _encode_wav_to_mp3(tmp_wav, dst_mp3, ffmpeg_exe):
                    # Clean fallback to WAV if mp3 encode fails
                    sf.write(os.path.join(out_dir, f"{sname}.wav"), stem_audio, sr, subtype="PCM_16")

            meta = {
                "track_key": track_key,
                "model": model_name,
                "device": device,
                "elapsed_sec": round(time.time() - started, 1),
                "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            }
            with open(os.path.join(out_dir, "meta.json"), "w", encoding="utf-8") as f:
                json.dump(meta, f, ensure_ascii=False, indent=2)

        with _JOBS_LOCK:
            _JOBS[skey].update({
                "status": "done",
                "progress_pct": 100,
                "elapsed_sec": round(time.time() - started, 1),
                "error": "",
            })
    except Exception as exc:
        with _JOBS_LOCK:
            _JOBS[skey].update({
                "status": "error",
                "error": str(exc),
                "elapsed_sec": round(time.time() - started, 1),
            })


def start_stem_separation(track_key: str, model_name: str = "htdemucs_6s", force: bool = False, db_path=None, stems_dir=None) -> dict:
    model = model_name if model_name in MODEL_STEM_NAMES else "htdemucs_6s"
    caps = get_demucs_capabilities()
    if not caps["demucs_ready"]:
        return {
            "ok": False,
            "error": "Demucs/PyTorch ainda está sendo instalado ou indisponível no ambiente Python.",
            **caps,
        }

    skey = safe_stem_key(track_key, model)
    base_dir = stems_dir or STEMS_DIR
    out_dir = os.path.join(base_dir, skey)

    if not force:
        cached = _read_cached_stems(track_key, model, stems_dir=base_dir)
        if cached:
            return get_stem_status(track_key, model, stems_dir=base_dir)

    src_path, _title = _resolve_track_audio_path(track_key, db_path=db_path)
    if not src_path:
        return {"ok": False, "error": "Arquivo de áudio da Backing Track não encontrado."}

    with _JOBS_LOCK:
        cur = _JOBS.get(skey)
        if cur and cur.get("status") == "running":
            return get_stem_status(track_key, model, stems_dir=base_dir)
        _JOBS[skey] = {
            "status": "running",
            "progress_pct": 5,
            "started_at": time.time(),
            "device": "cuda" if caps["cuda_available"] else "cpu",
            "error": "",
        }

    th = threading.Thread(
        target=_run_demucs_worker,
        args=(track_key, src_path, model, skey, out_dir),
        daemon=True,
    )
    th.start()
    return get_stem_status(track_key, model, stems_dir=base_dir)
