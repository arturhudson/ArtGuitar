"""
ArtGuitar OS — Sprint 2: Low-Latency DI Audio Capture Bridge (WASAPI / ASIO)
  - Uses `sounddevice` (PortAudio) to list host APIs, input devices & multi-channel
    USB interfaces (e.g. Ampero II Stage 4ch -> Channels 3/4 dry DI!)
  - Persists user DI device/channel preference in SQLite `settings`
  - Provides a 1.5s live DI capture probe returning RMS, peak dB, driver latency (ms)
    and fundamental pitch (Hz / note name) for clean verification
  - 100% graceful fallback if `sounddevice` is not installed
"""
import importlib.util
import math

from .database import get_setting, set_setting

NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def _is_sounddevice_ready() -> bool:
    return bool(importlib.util.find_spec("sounddevice"))


def get_di_config(db_path=None) -> dict:
    dev_raw = get_setting("di_bridge_device_id", "", db_path=db_path)
    ch_raw = get_setting("di_bridge_channel", "1", db_path=db_path)
    en_raw = get_setting("di_bridge_enabled", "0", db_path=db_path)
    return {
        "device_id": int(dev_raw) if str(dev_raw).lstrip("-").isdigit() else None,
        "channel": max(1, int(ch_raw)) if str(ch_raw).isdigit() else 1,
        "enabled": str(en_raw) == "1",
    }


def save_di_config(device_id=None, channel: int = 1, enabled: bool = False, db_path=None) -> dict:
    set_setting("di_bridge_device_id", "" if device_id is None else str(int(device_id)), db_path=db_path)
    set_setting("di_bridge_channel", str(max(1, int(channel or 1))), db_path=db_path)
    set_setting("di_bridge_enabled", "1" if enabled else "0", db_path=db_path)
    return {"ok": True, "config": get_di_config(db_path=db_path)}


def list_audio_di_devices(db_path=None) -> dict:
    cfg = get_di_config(db_path=db_path)
    if not _is_sounddevice_ready():
        return {
            "ok": True,
            "sounddevice_ready": False,
            "devices": [],
            "config": cfg,
            "message": "sounddevice ainda não instalado (usando WebAudio padrão do navegador).",
        }
    try:
        import sounddevice as sd
        hostapis = sd.query_hostapis()
        raw_devs = sd.query_devices()
        inputs = []
        for idx, d in enumerate(raw_devs):
            max_in = int(d.get("max_input_channels", 0) or 0)
            if max_in <= 0:
                continue
            hapi_idx = int(d.get("hostapi", 0) or 0)
            hapi_name = hostapis[hapi_idx]["name"] if 0 <= hapi_idx < len(hostapis) else "Unknown"
            name = str(d.get("name", f"Input {idx}"))
            is_low_lat = any(k in hapi_name.lower() for k in ("asio", "wasapi"))
            is_guitar_iface = any(k in name.lower() for k in ("ampero", "focusrite", "scarlett", "helix", "quad", "axe", "line 6", "umc", "steinberg", "motu"))
            inputs.append({
                "id": idx,
                "name": name,
                "hostapi": hapi_name,
                "max_input_channels": max_in,
                "default_samplerate": int(d.get("default_samplerate", 44100) or 44100),
                "default_low_input_latency_ms": round(float(d.get("default_low_input_latency", 0.01) or 0.01) * 1000, 1),
                "is_low_latency_api": is_low_lat,
                "is_guitar_interface": is_guitar_iface,
            })
        # Sort guitar interfaces + ASIO/WASAPI to the top
        inputs.sort(key=lambda x: (0 if x["is_guitar_interface"] else 1, 0 if x["is_low_latency_api"] else 1, x["name"]))
        return {
            "ok": True,
            "sounddevice_ready": True,
            "devices": inputs,
            "config": cfg,
        }
    except Exception as exc:
        return {
            "ok": False,
            "sounddevice_ready": True,
            "devices": [],
            "config": cfg,
            "error": str(exc),
        }


def _estimate_pitch_autocorr(samples, sr: int) -> tuple[float | None, str]:
    import numpy as np
    if len(samples) < 2048:
        return None, "—"
    sig = samples - np.mean(samples)
    rms = float(np.sqrt(np.mean(sig * sig)))
    if rms < 0.005:
        return None, "—"
    # Analyze central 4096-sample window
    mid = len(sig) // 2
    win = sig[max(0, mid - 2048): min(len(sig), mid + 2048)]
    if len(win) < 1024:
        return None, "—"
    corr = np.correlate(win, win, mode="full")[len(win) - 1:]
    min_lag = max(20, int(sr / 1200))
    max_lag = min(len(corr) - 1, int(sr / 65))
    if max_lag <= min_lag:
        return None, "—"
    seg = corr[min_lag:max_lag]
    peak_idx = int(np.argmax(seg)) + min_lag
    if corr[0] <= 0 or corr[peak_idx] / corr[0] < 0.45:
        return None, "—"
    hz = float(sr) / float(peak_idx)
    midi = int(round(69 + 12 * math.log2(hz / 440.0)))
    note = f"{NOTE_NAMES[midi % 12]}{(midi // 12) - 1}"
    return round(hz, 1), note


def probe_di_channel(device_id=None, channel: int = 1, duration_sec: float = 1.2) -> dict:
    if not _is_sounddevice_ready():
        return {"ok": False, "error": "sounddevice não instalado."}
    try:
        import numpy as np
        import sounddevice as sd

        dev_info = sd.query_devices(device_id, "input") if device_id is not None else sd.query_devices(kind="input")
        sr = int(dev_info.get("default_samplerate", 44100) or 44100)
        max_ch = int(dev_info.get("max_input_channels", 1) or 1)
        ch_num = max(1, min(max_ch, int(channel or 1)))
        lat_ms = round(float(dev_info.get("default_low_input_latency", 0.01) or 0.01) * 1000, 1)

        frames = int(sr * max(0.4, min(2.5, float(duration_sec or 1.2))))
        rec = sd.rec(frames, samplerate=sr, channels=ch_num, device=device_id, dtype="float32")
        sd.wait()

        mono = rec[:, ch_num - 1] if rec.ndim == 2 else rec
        rms = float(np.sqrt(np.mean(mono * mono)))
        peak = float(np.max(np.abs(mono))) if len(mono) else 0.0
        peak_db = round(20.0 * math.log10(max(1e-6, peak)), 1)
        hz, note = _estimate_pitch_autocorr(mono, sr)

        return {
            "ok": True,
            "device_name": str(dev_info.get("name", "")),
            "channel": ch_num,
            "samplerate": sr,
            "latency_ms": lat_ms,
            "rms": round(rms, 4),
            "peak_db": peak_db,
            "signal_detected": rms >= 0.004,
            "detected_hz": hz,
            "detected_note": note,
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)}
