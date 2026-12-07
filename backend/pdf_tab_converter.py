r"""
ArtGuitar — 4-Stage Professional Guitar PDF-to-TAB Converter
Preserves exact measures, time signatures, durations, tuplets, dotted notes,
bends (1/2, full, 1.5, pre-bend, bend & release), whammy/tremolo bar (dive,
dip, scoop, return), tremolo picking (8/16/32), hammer-on/pull-off, slides,
vibrato, palm mute, harmonics (NH/PH/AH/TH), dead/ghost notes, let ring & repeats.

Stages:
  1) PyMuPDF 260-300 DPI Page Inspector & Horizontal System Slicer + Vector Text Assist
  2) Multimodal Vision AI OMR (Gemini 2.5 Pro/Flash or OpenAI GPT-4o via stdlib urllib)
  3) Deterministic Exact-Fraction Measure Validator & 1-Pass Surgical Auto-Repair
  4) Dual Compiler -> Full AlphaTex (AlphaTab) + Native Binary .GP5 (pyguitarpro)
"""
import os
import io
import re
import json
import time
import base64
import hashlib
import urllib.request
import urllib.error
from fractions import Fraction

from .database import (
    DATA_DIR,
    get_setting,
    save_converted_tab,
    get_converted_tab_by_media,
)
from .video_compat import find_ffmpeg_exe
from .pdf_vector_parser import analyze_page_vector_capability, parse_vector_pdf_to_score

CONVERTED_TABS_DIR = os.path.join(DATA_DIR, "converted_tabs")
os.makedirs(CONVERTED_TABS_DIR, exist_ok=True)

NOTE_TO_MIDI = {
    "C": 0, "C#": 1, "DB": 1, "D": 2, "D#": 3, "EB": 3, "E": 4, "F": 5,
    "F#": 6, "GB": 6, "G": 7, "G#": 8, "AB": 8, "A": 9, "A#": 10, "BB": 10, "B": 11,
}
DEFAULT_TUNING_NAMES = ["E4", "B3", "G3", "D3", "A2", "E2"]
DEFAULT_TUNING_MIDIS = [64, 59, 55, 50, 45, 40]


def _import_pymupdf():
    try:
        import pymupdf
        return pymupdf
    except Exception:
        try:
            import fitz
            return fitz
        except Exception:
            return None


def has_pymupdf():
    return _import_pymupdf() is not None


def has_pyguitarpro():
    try:
        import guitarpro  # noqa: F401
        return True
    except Exception:
        return False


def _mask_key(val):
    s = (val or "").strip()
    if not s:
        return ""
    if len(s) <= 8:
        return "••••"
    return f"{s[:4]}••••{s[-4:]}"


def _detect_gemini_mode(api_key):
    k = (api_key or "").strip()
    if not k:
        return ""
    if k.startswith("AQ."):
        return "vertex-express"
    return "ai-studio"


def _build_gemini_endpoint(api_key, model):
    mode = _detect_gemini_mode(api_key)
    if mode == "vertex-express":
        url = f"https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent"
    else:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    return url, mode


def get_ai_settings_payload(db_path=None):
    provider = (get_setting("ai_provider", "gemini", db_path=db_path) or "gemini").strip().lower()
    if provider not in ("gemini", "openai"):
        provider = "gemini"
    model = (get_setting("ai_model", "gemini-2.5-pro", db_path=db_path) or "gemini-2.5-pro").strip()
    gem_key = (get_setting("gemini_api_key", "", db_path=db_path) or os.environ.get("GEMINI_API_KEY", "")).strip()
    oai_key = (get_setting("openai_api_key", "", db_path=db_path) or os.environ.get("OPENAI_API_KEY", "")).strip()
    return {
        "ok": True,
        "provider": provider,
        "model": model,
        "gemini_configured": bool(gem_key),
        "gemini_key_hint": _mask_key(gem_key),
        "gemini_key_mode": _detect_gemini_mode(gem_key),
        "openai_configured": bool(oai_key),
        "openai_key_hint": _mask_key(oai_key),
        "pymupdf_ok": has_pymupdf(),
        "pyguitarpro_ok": has_pyguitarpro(),
        "ffmpeg_ok": bool(find_ffmpeg_exe()),
    }


def _note_name_to_midi(name, fallback=64):
    m = re.match(r"^\s*([A-Ga-g])([#bB]?)(-?\d)\s*$", str(name or ""))
    if not m:
        return fallback
    pc = NOTE_TO_MIDI.get((m.group(1) + m.group(2)).upper(), 0)
    octv = int(m.group(3))
    return (octv + 1) * 12 + pc


def _normalize_tuning(tuning_raw):
    if isinstance(tuning_raw, str):
        parts = [p.strip() for p in re.split(r"[\s,]+", tuning_raw) if p.strip()]
    elif isinstance(tuning_raw, list):
        parts = [str(p).strip() for p in tuning_raw if str(p).strip()]
    else:
        parts = []
    if len(parts) != 6:
        return list(DEFAULT_TUNING_NAMES), list(DEFAULT_TUNING_MIDIS)
    midis = [_note_name_to_midi(p, DEFAULT_TUNING_MIDIS[i]) for i, p in enumerate(parts)]
    # Ensure string 1 (index 0) is highest pitch; reverse if model returned low-to-high
    if midis[0] < midis[-1]:
        parts = list(reversed(parts))
        midis = list(reversed(midis))
    return parts, midis


# =============================================================================
# STAGE 1: PDF PAGE INSPECTION & 260-300 DPI SYSTEM SLICING (PyMuPDF)
# =============================================================================
def _inspect_doc(doc, title="Tab PDF", max_pages=40):
    pages = []
    total = len(doc)
    limit = min(total, max_pages)
    for idx in range(limit):
        page = doc[idx]
        rect = page.rect
        scale = min(0.32, 190.0 / max(1.0, rect.width))
        pix = page.get_pixmap(matrix=_import_pymupdf().Matrix(scale, scale), alpha=False)
        thumb_b64 = base64.b64encode(pix.tobytes("jpeg", jpg_quality=72)).decode("ascii")
        txt = (page.get_text("text") or "").strip()
        preview = re.sub(r"\s+", " ", txt)[:110]
        is_vec, sys_cnt = analyze_page_vector_capability(page)
        pages.append({
            "page": idx + 1,
            "width": int(rect.width),
            "height": int(rect.height),
            "thumb_b64": f"data:image/jpeg;base64,{thumb_b64}",
            "text_preview": preview,
            "has_text": len(txt) > 15,
            "is_vector_tab": is_vec,
            "detected_systems": sys_cnt,
        })
    return {
        "ok": True,
        "title": title,
        "page_count": total,
        "pages": pages,
    }


def inspect_pdf_file(pdf_path, title="Tab PDF", media_id=None, db_path=None):
    pymupdf = _import_pymupdf()
    if not pymupdf:
        return {"ok": False, "error": "PyMuPDF não instalado neste ambiente."}
    if not pdf_path or not os.path.isfile(pdf_path):
        return {"ok": False, "error": "Arquivo PDF não encontrado no computador ou Drive."}
    try:
        doc = pymupdf.open(pdf_path)
        res = _inspect_doc(doc, title=title or os.path.splitext(os.path.basename(pdf_path))[0])
        doc.close()
        if media_id:
            res["existing_tab"] = get_converted_tab_by_media(media_id, db_path=db_path)
        return res
    except Exception as e:
        return {"ok": False, "error": f"Erro ao abrir PDF: {e}"}


def inspect_pdf_base64(filename, pdf_base64):
    pymupdf = _import_pymupdf()
    if not pymupdf:
        return {"ok": False, "error": "PyMuPDF não instalado neste ambiente."}
    try:
        raw_b64 = str(pdf_base64 or "").split(",")[-1]
        data = base64.b64decode(raw_b64)
        doc = pymupdf.open(stream=data, filetype="pdf")
        title = os.path.splitext(os.path.basename(filename or "Tab.pdf"))[0]
        res = _inspect_doc(doc, title=title)
        doc.close()
        return res
    except Exception as e:
        return {"ok": False, "error": f"Erro ao ler PDF enviado: {e}"}


def _slice_page_into_system_strips(page, pymupdf):
    """
    Renders a PDF page at 260 DPI and returns:
      - preview_b64: 1000px-wide JPEG data URL for the Side-by-Side Visual Review screen
      - strips: 1..3 high-res PNG bytes slices cut cleanly along horizontal white gutters
                so Vision AI reads dense multi-system guitar tabs with surgical precision!
      - text_hint: extracted vector text (tempo, chords, full, 1/2, P.M., w/bar) if present
    """
    rect = page.rect
    # Visual review preview (~960px wide)
    prev_scale = min(1.8, 960.0 / max(1.0, rect.width))
    prev_pix = page.get_pixmap(matrix=pymupdf.Matrix(prev_scale, prev_scale), alpha=False)
    prev_b64 = "data:image/jpeg;base64," + base64.b64encode(prev_pix.tobytes("jpeg", jpg_quality=82)).decode("ascii")

    # High-res 260 DPI render for Vision OMR
    hi_scale = min(3.6, 2200.0 / max(1.0, rect.width))
    text_hint = re.sub(r"[ \t]+", " ", (page.get_text("text") or "").strip())[:1600]

    # Detect wide horizontal white gutters to split tall pages into 2 clean halves if needed
    strips = []
    try:
        import numpy as np
        # Quick grayscale projection at 1.0 scale to locate empty white rows
        gray_pix = page.get_pixmap(colorspace=pymupdf.csGRAY, alpha=False)
        arr = np.frombuffer(gray_pix.samples, dtype=np.uint8).reshape(gray_pix.height, gray_pix.width)
        dark_ratio = (arr < 210).mean(axis=1)
        h = gray_pix.height

        # Only split if page has tall aspect ratio & ink spans > 65% of page height
        ink_rows = np.where(dark_ratio > 0.015)[0]
        if len(ink_rows) > 0 and (ink_rows[-1] - ink_rows[0]) > h * 0.62 and rect.height > rect.width * 1.1:
            # Find cleanest white gutter near vertical midpoint (42% .. 58% of ink span)
            lo = int(ink_rows[0] + (ink_rows[-1] - ink_rows[0]) * 0.42)
            hi = int(ink_rows[0] + (ink_rows[-1] - ink_rows[0]) * 0.58)
            mid_slice = dark_ratio[lo:hi]
            best_rel = int(np.argmin(mid_slice))
            if mid_slice[best_rel] < 0.008:
                cut_y = (lo + best_rel) * (rect.height / max(1, h))
                clip1 = pymupdf.Rect(rect.x0, rect.y0, rect.x1, min(rect.y1, cut_y + 10))
                clip2 = pymupdf.Rect(rect.x0, max(rect.y0, cut_y - 10), rect.x1, rect.y1)
                p1 = page.get_pixmap(matrix=pymupdf.Matrix(hi_scale, hi_scale), clip=clip1, alpha=False)
                p2 = page.get_pixmap(matrix=pymupdf.Matrix(hi_scale, hi_scale), clip=clip2, alpha=False)
                strips = [p1.tobytes("png"), p2.tobytes("png")]
    except Exception:
        strips = []

    if not strips:
        full_pix = page.get_pixmap(matrix=pymupdf.Matrix(hi_scale, hi_scale), alpha=False)
        strips = [full_pix.tobytes("png")]

    return prev_b64, strips, text_hint


# =============================================================================
# STAGE 2: MULTIMODAL VISION AI OMR (GEMINI 2.5 PRO/FLASH & OPENAI GPT-4O)
# =============================================================================
OMR_SYSTEM_PROMPT = """Você é um transcritor profissional de tablaturas de guitarra (especialista em Guitar Pro 8, AlphaTab, partitura rítmica e articulações avançadas de guitarra).
Analise cuidadosamente TODAS as imagens da tablatura/partitura fornecidas (lendo simultaneamente a PAUTA PADRÃO para ritmo/durações/pausas/ligaduras E as 6 LINHAS DA TABLATURA para cordas e casas).

REGRAS CRÍTICAS DE PRECISÃO:
1. Cordas: 1 = mi aguda (linha de CIMA da TAB), 2 = Si (B), 3 = Sol (G), 4 = Ré (D), 5 = Lá (A), 6 = Mi grave (linha de BAIXO da TAB).
2. Casas: inteiros exatos 0..24. Se houver "x", use dead=true. Se estiver entre parênteses "(7)", use ghost=true.
3. Ritmo e Compassos:
   - Leia a fórmula de compasso exata (ex: "4/4", "12/8", "6/8", "3/4", "7/8").
   - Durações válidas: "1" (semibreve), "2" (mínima), "4" (semínima), "8" (colcheia), "16" (semicolcheia), "32" (fusa).
   - Use dotted=true para notas pontuadas e tuplet=3 (tercina), 5 (quintina) ou 6 (sextina) quando houver colchete/número de quiáltera.
   - A SOMA MATEMÁTICA das durações de cada compasso DEVE FECHAR EXATAMENTE na fórmula de compasso!
4. Bends (curvas com seta na TAB):
   - Quarter-tones: 1 = 1/4 tom, 2 = 1/2 tom ("1/2"), 4 = 1 tom ("full"), 6 = 1.5 tom ("1 1/2"), 8 = 2 tons.
   - Types: "bend", "bend_release", "prebend", "prebend_release", "bend_release_bend".
   - Inclua `points`: pares [pos_0_a_60, valor_quarter_tones], ex: full bend = [[0,0],[60,4]]; bend & release 1 tom = [[0,0],[30,4],[60,0]]; pre-bend release = [[0,4],[30,4],[60,0]].
5. Alavanca / Whammy Bar ("w/bar", "dive", "-1", "-2", "V", "scoop"):
   - No objeto do BEAT, use `whammyBar`: {"type": "dip"|"dive"|"scoop"|"return"|"inverted_dip", "points": [[0,0],[30,-4],[60,0]]} (valores negativos em quarter-tones: -2 = meio tom abaixo, -4 = 1 tom abaixo, -8 = 2 tons abaixo).
6. Tremolo Picking (1, 2 ou 3 barras diagonais na haste da nota):
   - No BEAT, use `tremoloPicking`: "8" (1 barra), "16" (2 barras) ou "32" (3 barras).
7. Demais técnicas obrigatórias quando aparecerem:
   - `hammerPull`: true (ligadura H / P para a próxima nota na mesma corda)
   - `slide`: "legato" | "shift" | "inBelow" | "inAbove" | "outDown" | "outUp"
   - `vibrato`: true (ou "wide" no beat para vibrato largo / alavanca)
   - `palmMute`: true ("P.M. ---")
   - `letRing`: true ("let ring ---")
   - `harmonic`: "natural" ("N.H."/<12>) | "pinch" ("P.H.") | "artificial" ("A.H.") | "tap" ("T.H.")
   - `tap`: true ("T")
   - `tie`: true (nota ligada sustentada do beat anterior na mesma corda)
   - `chord`: cifra acima do compasso/beat (ex: "Am7", "E7#9")
   - `repeatStart` / `repeatEnd` / `repeatCount`: barras de repetição.

RETORNE APENAS JSON VÁLIDO (sem markdown, sem comentários) seguindo exatamente esta estrutura:
{
  "title": "Nome do estudo ou música",
  "bpm": 100,
  "tuning": ["E4", "B3", "G3", "D3", "A2", "E2"],
  "measures": [
    {
      "number": 1,
      "timeSignature": "4/4",
      "repeatStart": false,
      "repeatEnd": false,
      "repeatCount": 2,
      "beats": [
        {
          "duration": "8",
          "dotted": false,
          "tuplet": 0,
          "rest": false,
          "chord": "",
          "palmMute": false,
          "letRing": false,
          "vibrato": false,
          "tremoloPicking": "",
          "pickStroke": "",
          "whammyBar": null,
          "notes": [
            {
              "string": 2,
              "fret": 8,
              "dead": false,
              "ghost": false,
              "tie": false,
              "hammerPull": false,
              "slide": "",
              "harmonic": "",
              "tap": false,
              "vibrato": false,
              "bend": null
            }
          ]
        }
      ]
    }
  ]
}"""


def _extract_json_object(raw_text):
    txt = str(raw_text or "").strip()
    if txt.startswith("```"):
        txt = re.sub(r"^```[a-zA-Z]*\s*", "", txt)
        txt = re.sub(r"\s*```$", "", txt)
    try:
        return json.loads(txt)
    except Exception:
        start = txt.find("{")
        end = txt.rfind("}")
        if start >= 0 and end > start:
            return json.loads(txt[start:end + 1])
        raise


def _call_gemini_vision(images_png, user_prompt, api_key, model="gemini-2.5-pro"):
    parts = [{"text": user_prompt}]
    for img_bytes in images_png:
        parts.append({
            "inlineData": {
                "mimeType": "image/png",
                "data": base64.b64encode(img_bytes).decode("ascii"),
            }
        })
    payload = {
        "systemInstruction": {"parts": [{"text": OMR_SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
            "maxOutputTokens": 16384,
        },
    }
    url, mode = _build_gemini_endpoint(api_key, model)
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key.strip(),
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=140) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = ""
        try:
            err_body = e.read().decode("utf-8", "replace")[:360]
        except Exception:
            pass
        raise RuntimeError(f"Gemini ({mode}) HTTP {e.code}: {err_body or e.reason}")
    except Exception as e:
        raise RuntimeError(f"Falha ao conectar na API Gemini ({mode}): {e}")

    cands = data.get("candidates") or []
    if not cands:
        raise RuntimeError("Gemini não retornou resposta (verifique cota ou imagem).")
    txt = "".join(p.get("text", "") for p in (cands[0].get("content", {}).get("parts") or []))
    return _extract_json_object(txt)


def test_ai_connection(provider=None, model=None, api_key=None, db_path=None):
    """Performs a lightweight live ping against Vertex AI Express (AQ.), AI Studio (AIza), or OpenAI."""
    prov = (provider or get_setting("ai_provider", "gemini", db_path=db_path) or "gemini").strip().lower()
    mdl = (model or get_setting("ai_model", "gemini-2.5-pro", db_path=db_path) or "gemini-2.5-pro").strip()
    if prov == "openai":
        key = (api_key or get_setting("openai_api_key", "", db_path=db_path) or os.environ.get("OPENAI_API_KEY", "")).strip()
        if not key:
            return {"ok": False, "error": "Nenhuma chave OpenAI configurada."}
        req = urllib.request.Request(
            "https://api.openai.com/v1/chat/completions",
            data=json.dumps({
                "model": mdl if mdl.startswith("gpt-") else "gpt-4o",
                "max_tokens": 12,
                "messages": [{"role": "user", "content": "Responda apenas OK"}],
            }).encode("utf-8"),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            reply = data["choices"][0]["message"]["content"].strip()
            return {"ok": True, "mode": "openai", "model": mdl, "reply": reply}
        except urllib.error.HTTPError as e:
            eb = e.read().decode("utf-8", "replace")[:260]
            return {"ok": False, "mode": "openai", "error": f"OpenAI HTTP {e.code}: {eb}"}
        except Exception as e:
            return {"ok": False, "mode": "openai", "error": str(e)}

    key = (api_key or get_setting("gemini_api_key", "", db_path=db_path) or os.environ.get("GEMINI_API_KEY", "")).strip()
    if not key:
        return {"ok": False, "error": "Nenhuma chave Google Gemini / Vertex AI configurada."}
    if not mdl.startswith("gemini-"):
        mdl = "gemini-2.5-pro"
    url, mode = _build_gemini_endpoint(key, mdl)
    req = urllib.request.Request(
        url,
        data=json.dumps({
            "contents": [{"role": "user", "parts": [{"text": "Responda apenas OK"}]}],
            "generationConfig": {"maxOutputTokens": 24, "temperature": 0.0},
        }).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        cands = data.get("candidates") or []
        reply = ""
        if cands:
            reply = "".join(p.get("text", "") for p in (cands[0].get("content", {}).get("parts") or [])).strip()
        return {"ok": True, "mode": mode, "model": mdl, "reply": reply or "OK"}
    except urllib.error.HTTPError as e:
        eb = e.read().decode("utf-8", "replace")[:300]
        return {"ok": False, "mode": mode, "model": mdl, "error": f"Google ({mode}) HTTP {e.code}: {eb}"}
    except Exception as e:
        return {"ok": False, "mode": mode, "model": mdl, "error": str(e)}


def _call_openai_vision(images_png, user_prompt, api_key, model="gpt-4o"):
    content = [{"type": "text", "text": user_prompt}]
    for img_bytes in images_png:
        b64 = base64.b64encode(img_bytes).decode("ascii")
        content.append({
            "type": "image_url",
            "image_url": {"url": f"data:image/png;base64,{b64}", "detail": "high"},
        })
    payload = {
        "model": model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "max_tokens": 12000,
        "messages": [
            {"role": "system", "content": OMR_SYSTEM_PROMPT},
            {"role": "user", "content": content},
        ],
    }
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=140) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = ""
        try:
            err_body = e.read().decode("utf-8", "replace")[:320]
        except Exception:
            pass
        raise RuntimeError(f"OpenAI API HTTP {e.code}: {err_body or e.reason}")
    except Exception as e:
        raise RuntimeError(f"Falha ao conectar na API OpenAI: {e}")

    txt = data["choices"][0]["message"]["content"]
    return _extract_json_object(txt)


# =============================================================================
# STAGE 3: DETERMINISTIC EXACT-FRACTION MEASURE VALIDATOR & SANITIZER
# =============================================================================
VALID_DURS = {1, 2, 4, 8, 16, 32}
TUPLET_RATIOS = {
    3: (3, 2),
    5: (5, 4),
    6: (6, 4),
    7: (7, 4),
}


def _parse_ts(ts_str):
    m = re.match(r"^\s*(\d+)\s*/\s*(\d+)\s*$", str(ts_str or "4/4"))
    if not m:
        return 4, 4
    num = max(1, min(24, int(m.group(1))))
    den = int(m.group(2))
    if den not in (1, 2, 4, 8, 16):
        den = 4
    return num, den


def _beat_fraction(beat):
    try:
        d = int(str(beat.get("duration", "8")).replace(".", ""))
    except Exception:
        d = 8
    if d not in VALID_DURS:
        d = 8
    val = Fraction(1, d)
    if beat.get("dotted"):
        val *= Fraction(3, 2)
    tup = int(beat.get("tuplet") or 0)
    if tup in TUPLET_RATIOS:
        enters, times = TUPLET_RATIOS[tup]
        val *= Fraction(times, enters)
    return val


def _sanitize_points(raw_pts, default_pts):
    pts = []
    if isinstance(raw_pts, list):
        for p in raw_pts:
            if isinstance(p, (list, tuple)) and len(p) >= 2:
                pos = max(0, min(60, int(round(float(p[0])))))
                val = max(-12, min(12, int(round(float(p[1])))))
                pts.append([pos, val])
    if len(pts) < 2:
        return list(default_pts)
    pts.sort(key=lambda x: x[0])
    return pts


def sanitize_and_validate_score(raw_score, fallback_title="Tab Convertida"):
    """
    Sanitizes every measure/beat/note and validates exact rhythmic measure totals
    using rational arithmetic (Fraction). Returns (clean_score, bad_measures, warnings).
    """
    title = str((raw_score or {}).get("title") or fallback_title).strip()[:90]
    try:
        bpm = max(30, min(300, int(round(float((raw_score or {}).get("bpm") or 100)))))
    except Exception:
        bpm = 100
    tuning_names, _ = _normalize_tuning((raw_score or {}).get("tuning"))

    raw_measures = (raw_score or {}).get("measures") or []
    clean_measures = []
    bad_measures = []
    warnings = []

    last_ts = "4/4"
    for m_idx, rm in enumerate(raw_measures, start=1):
        if not isinstance(rm, dict):
            continue
        ts_str = str(rm.get("timeSignature") or last_ts)
        num, den = _parse_ts(ts_str)
        ts_clean = f"{num}/{den}"
        last_ts = ts_clean
        expected = Fraction(num, den)

        clean_beats = []
        total_frac = Fraction(0, 1)

        for rb in (rm.get("beats") or []):
            if not isinstance(rb, dict):
                continue
            try:
                dur_int = int(str(rb.get("duration", "8")).replace(".", ""))
            except Exception:
                dur_int = 8
            if dur_int not in VALID_DURS:
                dur_int = 8
            dotted = bool(rb.get("dotted", False))
            try:
                tup = int(rb.get("tuplet") or 0)
            except Exception:
                tup = 0
            if tup not in TUPLET_RATIOS:
                tup = 0

            notes_clean = []
            seen_strings = set()
            for rn in (rb.get("notes") or []):
                if not isinstance(rn, dict):
                    continue
                try:
                    s_num = max(1, min(6, int(rn.get("string", 1))))
                    fret = max(0, min(24, int(rn.get("fret", 0))))
                except Exception:
                    continue
                if s_num in seen_strings:
                    continue
                seen_strings.add(s_num)

                bend_obj = None
                rbend = rn.get("bend")
                if isinstance(rbend, dict) and (rbend.get("type") or rbend.get("points") or rbend.get("quarterTones")):
                    btype = str(rbend.get("type") or "bend").lower()
                    qt = max(1, min(12, int(round(float(rbend.get("quarterTones") or 4)))))
                    if btype == "bend_release":
                        def_pts = [[0, 0], [30, qt], [60, 0]]
                    elif btype == "prebend":
                        def_pts = [[0, qt], [60, qt]]
                    elif btype == "prebend_release":
                        def_pts = [[0, qt], [30, qt], [60, 0]]
                    elif btype == "bend_release_bend":
                        def_pts = [[0, 0], [20, qt], [40, 0], [60, qt]]
                    else:
                        btype = "bend"
                        def_pts = [[0, 0], [60, qt]]
                    bend_obj = {
                        "type": btype,
                        "points": _sanitize_points(rbend.get("points"), def_pts),
                    }

                slide = str(rn.get("slide") or "").strip()
                if slide not in ("legato", "shift", "inBelow", "inAbove", "outDown", "outUp"):
                    slide = ""
                harm = str(rn.get("harmonic") or "").strip().lower()
                if harm not in ("natural", "pinch", "artificial", "tap"):
                    harm = ""

                notes_clean.append({
                    "string": s_num,
                    "fret": fret,
                    "dead": bool(rn.get("dead", False)),
                    "ghost": bool(rn.get("ghost", False)),
                    "tie": bool(rn.get("tie", False)),
                    "hammerPull": bool(rn.get("hammerPull", False)),
                    "slide": slide,
                    "harmonic": harm,
                    "tap": bool(rn.get("tap", False)),
                    "vibrato": bool(rn.get("vibrato", False)),
                    "bend": bend_obj,
                })

            is_rest = bool(rb.get("rest", False)) or len(notes_clean) == 0
            tp = str(rb.get("tremoloPicking") or "").strip()
            if tp not in ("8", "16", "32"):
                tp = ""

            whammy_obj = None
            rwb = rb.get("whammyBar")
            if isinstance(rwb, dict) and (rwb.get("type") or rwb.get("points")):
                wtype = str(rwb.get("type") or "dip").lower()
                if wtype == "dive":
                    def_w = [[0, 0], [60, -4]]
                elif wtype == "scoop":
                    def_w = [[0, -4], [60, 0]]
                elif wtype == "return":
                    def_w = [[0, -4], [60, 0]]
                elif wtype == "inverted_dip":
                    def_w = [[0, 0], [30, 4], [60, 0]]
                else:
                    wtype = "dip"
                    def_w = [[0, 0], [30, -4], [60, 0]]
                whammy_obj = {
                    "type": wtype,
                    "points": _sanitize_points(rwb.get("points"), def_w),
                }

            pick = str(rb.get("pickStroke") or "").strip().lower()
            if pick not in ("down", "up"):
                pick = ""

            vib = rb.get("vibrato", False)
            vib_clean = "wide" if str(vib).lower() == "wide" else bool(vib)

            beat_clean = {
                "duration": str(dur_int),
                "dotted": dotted,
                "tuplet": tup,
                "rest": is_rest,
                "chord": str(rb.get("chord") or "").strip()[:20],
                "palmMute": bool(rb.get("palmMute", False)),
                "letRing": bool(rb.get("letRing", False)),
                "vibrato": vib_clean,
                "tremoloPicking": tp,
                "pickStroke": pick,
                "whammyBar": whammy_obj,
                "notes": [] if is_rest else notes_clean,
            }
            total_frac += _beat_fraction(beat_clean)
            clean_beats.append(beat_clean)

        if not clean_beats:
            clean_beats.append({
                "duration": str(den if den in VALID_DURS else 4),
                "dotted": False, "tuplet": 0, "rest": True, "chord": "",
                "palmMute": False, "letRing": False, "vibrato": False,
                "tremoloPicking": "", "pickStroke": "", "whammyBar": None, "notes": [],
            })
            total_frac = _beat_fraction(clean_beats[0])

        diff = abs(total_frac - expected)
        if diff > Fraction(1, 64):
            bad_measures.append({
                "number": m_idx,
                "timeSignature": ts_clean,
                "expected": str(expected),
                "actual": str(total_frac),
            })
            warnings.append(
                f"Compasso {m_idx} ({ts_clean}): soma rítmica = {float(total_frac) * den:.2f}/{den} (esperado {num}/{den}) — revise se necessário."
            )

        clean_measures.append({
            "number": m_idx,
            "timeSignature": ts_clean,
            "repeatStart": bool(rm.get("repeatStart", False)),
            "repeatEnd": bool(rm.get("repeatEnd", False)),
            "repeatCount": max(2, min(8, int(rm.get("repeatCount") or 2))),
            "beats": clean_beats,
        })

    clean_score = {
        "title": title,
        "bpm": bpm,
        "tuning": tuning_names,
        "measures": clean_measures,
    }
    return clean_score, bad_measures, warnings


# =============================================================================
# STAGE 4A: FULL ALPHATEX COMPILER (BENDS, WHAMMY BAR, TREMOLO, TUPLETS, REPEATS)
# =============================================================================
SLIDE_TO_ATEX = {
    "legato": "sl",
    "shift": "ss",
    "inBelow": "sib",
    "inAbove": "sia",
    "outDown": "sod",
    "outUp": "sou",
}
HARM_TO_ATEX = {
    "natural": "nh",
    "pinch": "ph",
    "artificial": "ah",
    "tap": "th",
}


def compile_score_to_alphatex(score):
    """
    Compiles a validated JSON guitar score into full AlphaTex v1.4+ syntax
    preserving time signatures, repeats, chords, bends, whammy bar, tremolo picking,
    tuplets, dotted notes, hammer/pull, slides, vibrato, palm mute & harmonics!
    """
    safe_title = re.sub(r'["\\\r\n]+', " ", str(score.get("title") or "Tab Convertida")).strip()
    bpm = int(score.get("bpm") or 100)
    tuning_names, _ = _normalize_tuning(score.get("tuning"))

    header_lines = [
        f'\\title "{safe_title}"',
        f"\\tempo {bpm}",
        "\\instrument 27",
        f"\\tuning {' '.join(tuning_names)}",
        ".",
    ]

    measure_strs = []
    prev_ts = None

    for m in (score.get("measures") or []):
        tokens = []
        ts_str = m.get("timeSignature") or "4/4"
        num, den = _parse_ts(ts_str)
        if ts_str != prev_ts:
            tokens.append(f"\\ts {num} {den}")
            prev_ts = ts_str
        if m.get("repeatStart"):
            tokens.append("\\ro")

        for b in (m.get("beats") or []):
            dur = str(b.get("duration") or "8")
            beat_fx = []
            if b.get("chord"):
                safe_ch = str(b["chord"]).replace('"', "'")
                beat_fx.append(f'ch "{safe_ch}"')
            if b.get("dotted"):
                beat_fx.append("d")
            if b.get("tuplet") in TUPLET_RATIOS:
                beat_fx.append(f"tu {int(b['tuplet'])}")
            if b.get("tremoloPicking") in ("8", "16", "32"):
                beat_fx.append(f"tp {b['tremoloPicking']}")
            if b.get("whammyBar") and b["whammyBar"].get("points"):
                vals = " ".join(str(int(pt[1])) for pt in b["whammyBar"]["points"])
                beat_fx.append(f"tb ({vals})")
            if b.get("vibrato") == "wide":
                beat_fx.append("vw")
            elif b.get("vibrato") is True:
                beat_fx.append("v")
            if b.get("letRing"):
                beat_fx.append("lr")

            bfx_str = f"{{{ ' '.join(beat_fx) }}}" if beat_fx else ""
            notes = b.get("notes") or []

            if b.get("rest") or not notes:
                tokens.append(f"r.{dur}{bfx_str}")
                continue

            rendered_notes = []
            for n in notes:
                s_num = int(n["string"])
                fret = int(n["fret"])
                if n.get("tie"):
                    base_n = f"-.{s_num}"
                elif n.get("dead"):
                    base_n = f"x.{s_num}"
                else:
                    base_n = f"{fret}.{s_num}"

                nfx = []
                if n.get("ghost"):
                    nfx.append("g")
                if n.get("hammerPull"):
                    nfx.append("h")
                if n.get("slide") in SLIDE_TO_ATEX:
                    nfx.append(SLIDE_TO_ATEX[n["slide"]])
                if n.get("harmonic") in HARM_TO_ATEX:
                    nfx.append(HARM_TO_ATEX[n["harmonic"]])
                if n.get("tap"):
                    nfx.append("t")
                if n.get("vibrato"):
                    nfx.append("v")
                if b.get("palmMute"):
                    nfx.append("pm")
                if n.get("bend") and n["bend"].get("points"):
                    bvals = " ".join(str(int(pt[1])) for pt in n["bend"]["points"])
                    nfx.append(f"b ({bvals})")

                nfx_str = f"{{{ ' '.join(nfx) }}}" if nfx else ""
                rendered_notes.append(f"{base_n}{nfx_str}")

            if len(rendered_notes) == 1:
                tokens.append(f"{rendered_notes[0]}.{dur}{bfx_str}")
            else:
                tokens.append(f"({' '.join(rendered_notes)}).{dur}{bfx_str}")

        if m.get("repeatEnd"):
            rc = max(2, int(m.get("repeatCount") or 2))
            tokens.append(f"\\rc {rc}")

        measure_strs.append(" ".join(tokens))

    if not measure_strs:
        measure_strs.append("\\ts 4 4 r.1")

    return "\n".join(header_lines) + "\n" + " |\n".join(measure_strs)


# =============================================================================
# STAGE 4B: NATIVE BINARY .GP5 COMPILER (pyguitarpro — FULL BENDS & WHAMMY BAR!)
# =============================================================================
def _build_gp5_bend(bend_dict, gm, is_whammy=False):
    if not bend_dict or not bend_dict.get("points"):
        return None
    btype_str = str(bend_dict.get("type") or ("dip" if is_whammy else "bend")).lower()
    if is_whammy:
        btype_map = {
            "dip": gm.BendType.dip,
            "dive": gm.BendType.dive,
            "scoop": gm.BendType.releaseUp,
            "return": gm.BendType.return_,
            "inverted_dip": gm.BendType.invertedDip,
        }
        bt = btype_map.get(btype_str, gm.BendType.dip)
    else:
        btype_map = {
            "bend": gm.BendType.bend,
            "bend_release": gm.BendType.bendRelease,
            "prebend": gm.BendType.prebend,
            "prebend_release": gm.BendType.prebendRelease,
            "bend_release_bend": gm.BendType.bendReleaseBend,
        }
        bt = btype_map.get(btype_str, gm.BendType.bend)

    gp_points = []
    max_abs = 0
    for pt in bend_dict["points"]:
        pos12 = max(0, min(12, int(round((float(pt[0]) / 60.0) * 12.0))))
        # pyguitarpro BendPoint.value uses quarter-tones (1=1/4 tone, 2=1/2 step, 4=full step)
        val_qt = max(-12, min(12, int(round(float(pt[1])))))
        if abs(val_qt) > abs(max_abs):
            max_abs = val_qt
        gp_points.append(gm.BendPoint(position=pos12, value=val_qt, vibrato=False))

    return gm.BendEffect(type=bt, value=max_abs, points=gp_points)


def normalize_beats_to_score(title, bpm=100, tuning=None, beats=None, time_signature="4/4"):
    """
    Normalizes flat ExportGp5Beat[], StudyBeat[] ({dur, tech, notes:[{s,f}]}),
    or an existing measures[] dict into a validated canonical score dict for GP5 export.
    """
    if isinstance(beats, dict) and isinstance(beats.get("measures"), list):
        clean_score, _, _ = sanitize_and_validate_score(beats, fallback_title=title or "Solo ArtGuitar")
        return clean_score

    tuning_names, _ = _normalize_tuning(tuning)
    num, den = _parse_ts(time_signature or "4/4")
    ts_clean = f"{num}/{den}"
    bar_cap = Fraction(num, den)

    measures = []
    cur_beats = []
    cur_frac = Fraction(0, 1)
    m_num = 1

    for rb in (beats or []):
        if not isinstance(rb, dict):
            continue
        dur_raw = str(rb.get("duration") or rb.get("dur") or "8")
        dotted = bool(rb.get("dotted", False)) or dur_raw.endswith(".")
        dur_str = dur_raw.replace(".", "")
        if dur_str not in ("1", "2", "4", "8", "16", "32"):
            dur_str = "8"
        try:
            tup = int(rb.get("tuplet") or 0)
        except Exception:
            tup = 0
        if tup not in TUPLET_RATIOS:
            tup = 0

        tech = str(rb.get("technique") or rb.get("tech") or "").strip().lower()
        chord_sym = str(rb.get("chord") or "").strip()[:20]

        def _make_note(s_val, f_val, n_tech, raw_n=None):
            raw_n = raw_n or {}
            t_str = str(raw_n.get("technique") or n_tech or "").lower()
            bend_obj = raw_n.get("bend")
            if not bend_obj and "bend" in t_str:
                if "prebend_release" in t_str:
                    bend_obj = {"type": "prebend_release", "points": [[0, 4], [30, 4], [60, 0]]}
                elif "prebend" in t_str:
                    bend_obj = {"type": "prebend", "points": [[0, 4], [60, 4]]}
                elif "release" in t_str:
                    bend_obj = {"type": "bend_release", "points": [[0, 0], [30, 4], [60, 0]]}
                else:
                    bend_obj = {"type": "bend", "points": [[0, 0], [60, 4]]}

            slide_val = str(raw_n.get("slide") or "")
            if not slide_val and "slide" in t_str:
                slide_val = "legato"

            harm_val = str(raw_n.get("harmonic") or "")
            if not harm_val and "harmonic" in t_str:
                harm_val = "pinch" if "pinch" in t_str else ("tap" if "tap" in t_str else "natural")

            return {
                "string": max(1, min(6, int(s_val))),
                "fret": max(0, min(24, int(f_val))),
                "dead": bool(raw_n.get("dead", False)) or ("dead" in t_str),
                "ghost": bool(raw_n.get("ghost", False)) or ("ghost" in t_str),
                "tie": bool(raw_n.get("tie", False)) or ("tie" in t_str),
                "hammerPull": bool(raw_n.get("hammerPull", False)) or any(k in t_str for k in ("hammer", "pull", "legato")),
                "slide": slide_val,
                "harmonic": harm_val,
                "tap": bool(raw_n.get("tap", False)) or ("tap" in t_str),
                "vibrato": bool(raw_n.get("vibrato", False)) or ("vibrato" in t_str),
                "bend": bend_obj,
            }

        notes_clean = []
        if isinstance(rb.get("notes"), list) and rb["notes"]:
            for rn in rb["notes"]:
                if not isinstance(rn, dict):
                    continue
                s_val = rn.get("string") if "string" in rn else rn.get("s", 1)
                f_val = rn.get("fret") if "fret" in rn else rn.get("f", 0)
                notes_clean.append(_make_note(s_val, f_val, tech, rn))
        elif "string" in rb or "s" in rb:
            s_val = rb.get("string") if "string" in rb else rb.get("s", 1)
            f_val = rb.get("fret") if "fret" in rb else rb.get("f", 0)
            notes_clean.append(_make_note(s_val, f_val, tech, rb))

        beat_obj = {
            "duration": dur_str,
            "dotted": dotted,
            "tuplet": tup,
            "rest": bool(rb.get("rest") or rb.get("isRest")) or len(notes_clean) == 0,
            "chord": chord_sym,
            "palmMute": bool(rb.get("palmMute", False)) or ("palm" in tech or tech == "pm"),
            "letRing": bool(rb.get("letRing", False)) or ("ring" in tech),
            "vibrato": bool(rb.get("vibrato", False)) or ("vibrato" in tech),
            "tremoloPicking": str(rb.get("tremoloPicking") or ("16" if "tremolo" in tech else "")),
            "pickStroke": str(rb.get("pickStroke") or ("down" if "↓" in tech else ("up" if "↑" in tech else ""))),
            "whammyBar": rb.get("whammyBar"),
            "notes": notes_clean,
        }
        bf = _beat_fraction(beat_obj)
        if cur_beats and (cur_frac + bf) > (bar_cap + Fraction(1, 64)):
            measures.append({"number": m_num, "timeSignature": ts_clean, "beats": cur_beats})
            m_num += 1
            cur_beats = []
            cur_frac = Fraction(0, 1)
        cur_beats.append(beat_obj)
        cur_frac += bf

    if cur_beats:
        measures.append({"number": m_num, "timeSignature": ts_clean, "beats": cur_beats})
    if not measures:
        measures.append({
            "number": 1, "timeSignature": ts_clean,
            "beats": [{"duration": "1", "rest": True, "notes": []}],
        })

    raw_score = {
        "title": str(title or "Solo ArtGuitar")[:90],
        "bpm": int(round(float(bpm or 100))),
        "tuning": tuning_names,
        "measures": measures,
    }
    clean_score, _, _ = sanitize_and_validate_score(raw_score, fallback_title=title or "Solo ArtGuitar")
    return clean_score


def _build_gp5_song(score):
    import guitarpro.models as gm

    song = gm.Song()
    song.title = str(score.get("title") or "Tab Convertida")[:80]
    song.tempo = int(score.get("bpm") or 100)
    song.tab = "ArtGuitar PDF-to-TAB"

    _, tuning_midis = _normalize_tuning(score.get("tuning"))
    track = song.tracks[0]
    track.name = "Electric Guitar"
    track.strings = [gm.GuitarString(number=i + 1, value=int(m)) for i, m in enumerate(tuning_midis)]
    track.channel.instrument = 27  # Clean/Jazz Electric Guitar

    slide_map = {
        "legato": gm.SlideType.legatoSlideTo,
        "shift": gm.SlideType.shiftSlideTo,
        "inBelow": gm.SlideType.intoFromBelow,
        "inAbove": gm.SlideType.intoFromAbove,
        "outDown": gm.SlideType.outDownwards,
        "outUp": gm.SlideType.outUpwards,
    }

    song.measureHeaders = []
    track.measures = []

    raw_measures = score.get("measures") or []
    if not raw_measures:
        raw_measures = [{"number": 1, "timeSignature": "4/4", "beats": [{"duration": "1", "rest": True, "notes": []}]}]

    for idx, rm in enumerate(raw_measures, start=1):
        num, den = _parse_ts(rm.get("timeSignature") or "4/4")
        header = gm.MeasureHeader(
            number=idx,
            timeSignature=gm.TimeSignature(
                numerator=num,
                denominator=gm.Duration(value=den),
            ),
            isRepeatOpen=bool(rm.get("repeatStart", False)),
            repeatClose=max(2, int(rm.get("repeatCount") or 2)) if rm.get("repeatEnd") else -1,
        )
        song.measureHeaders.append(header)

        measure = gm.Measure(track=track, header=header)
        voice = measure.voices[0]
        voice.beats = []

        for rb in (rm.get("beats") or []):
            dur_val = int(str(rb.get("duration") or "8"))
            tup = int(rb.get("tuplet") or 0)
            if tup in TUPLET_RATIOS:
                enters, times = TUPLET_RATIOS[tup]
                tuplet_obj = gm.Tuplet(enters=enters, times=times)
            else:
                tuplet_obj = gm.Tuplet(enters=1, times=1)

            beat_eff = gm.BeatEffect()
            chord_str = str(rb.get("chord") or "").strip()
            if chord_str:
                # Provide non-None firstFret/strings/omissions to avoid PyGuitarPro writeI32 crash
                beat_eff.chord = gm.Chord(
                    length=6,
                    name=chord_str[:20],
                    firstFret=1,
                    strings=[-1, -1, -1, -1, -1, -1],
                    omissions=[False] * 7,
                    show=False,
                )
            if rb.get("whammyBar"):
                beat_eff.tremoloBar = _build_gp5_bend(rb["whammyBar"], gm, is_whammy=True)
            if rb.get("vibrato"):
                beat_eff.vibrato = True
            if rb.get("pickStroke") == "down":
                beat_eff.pickStroke = gm.BeatStrokeDirection.down
            elif rb.get("pickStroke") == "up":
                beat_eff.pickStroke = gm.BeatStrokeDirection.up

            is_rest = bool(rb.get("rest", False)) or not (rb.get("notes") or [])
            beat = gm.Beat(
                voice=voice,
                duration=gm.Duration(value=dur_val, isDotted=bool(rb.get("dotted", False)), tuplet=tuplet_obj),
                text=chord_str or None,
                effect=beat_eff,
                status=gm.BeatStatus.rest if is_rest else gm.BeatStatus.normal,
            )

            if not is_rest:
                for rn in (rb.get("notes") or []):
                    neff = gm.NoteEffect(
                        ghostNote=bool(rn.get("ghost", False)),
                        hammer=bool(rn.get("hammerPull", False)),
                        letRing=bool(rb.get("letRing", False)),
                        palmMute=bool(rb.get("palmMute", False)),
                        vibrato=bool(rn.get("vibrato", False)),
                    )
                    if rn.get("bend"):
                        neff.bend = _build_gp5_bend(rn["bend"], gm, is_whammy=False)
                    if rb.get("tremoloPicking") in ("8", "16", "32"):
                        neff.tremoloPicking = gm.TremoloPickingEffect(
                            duration=gm.Duration(value=int(rb["tremoloPicking"]))
                        )
                    if rn.get("slide") in slide_map:
                        neff.slides = [slide_map[rn["slide"]]]
                    harm = rn.get("harmonic") or ""
                    if harm == "natural":
                        neff.harmonic = gm.NaturalHarmonic()
                    elif harm == "pinch":
                        neff.harmonic = gm.PinchHarmonic()
                    elif harm == "artificial":
                        neff.harmonic = gm.ArtificialHarmonic()
                    elif harm == "tap":
                        neff.harmonic = gm.TappedHarmonic(fret=min(24, int(rn.get("fret", 12)) + 12))

                    ntype = gm.NoteType.normal
                    if rn.get("dead"):
                        ntype = gm.NoteType.dead
                    elif rn.get("tie"):
                        ntype = gm.NoteType.tie

                    beat.notes.append(
                        gm.Note(
                            beat=beat,
                            value=max(0, min(24, int(rn.get("fret", 0)))),
                            string=max(1, min(6, int(rn.get("string", 1)))),
                            effect=neff,
                            type=ntype,
                        )
                    )

            voice.beats.append(beat)

        track.measures.append(measure)

    return song


def compile_score_to_gp5_bytes(score):
    """Compiles a validated score dict directly into in-memory .gp5 bytes."""
    if not has_pyguitarpro():
        return None
    import guitarpro

    song = _build_gp5_song(score)
    buf = io.BytesIO()
    guitarpro.write(song, buf, version=(5, 1, 0))
    return buf.getvalue()


def compile_score_to_gp5(score, out_path):
    """
    Writes a genuine Guitar Pro 5 (.gp5) binary file with full support for
    bends, tremolo/whammy bar, tremolo picking, tuplets, slides, hammer-ons,
    harmonics, vibrato, palm mute, dead/ghost notes, time signatures & repeats!
    """
    if not has_pyguitarpro():
        return None
    import guitarpro

    song = _build_gp5_song(score)
    if out_path is None:
        buf = io.BytesIO()
        guitarpro.write(song, buf, version=(5, 1, 0))
        return buf.getvalue()
    dname = os.path.dirname(out_path)
    if dname:
        os.makedirs(dname, exist_ok=True)
    guitarpro.write(song, out_path)
    return out_path


# =============================================================================
# FULL 4-STAGE ORCHESTRATOR
# =============================================================================
def convert_pdf_to_tab(
    pdf_path=None,
    pdf_base64=None,
    filename="Tab.pdf",
    pages=None,
    title="",
    media_id=None,
    provider=None,
    model=None,
    force=False,
    db_path=None,
):
    pymupdf = _import_pymupdf()
    if not pymupdf:
        return {"ok": False, "error": "PyMuPDF não instalado neste ambiente Python."}

    # Resolve pages_spec
    selected_pages = []
    if isinstance(pages, list) and pages:
        selected_pages = sorted({max(1, int(p)) for p in pages})[:8]
    pages_spec = ",".join(str(p) for p in selected_pages) if selected_pages else "all"

    # Check cache first if not forcing re-conversion
    if media_id and not force:
        cached = get_converted_tab_by_media(media_id, db_path=db_path)
        if cached and (pages_spec == "all" or cached.get("pages_spec") == pages_spec):
            return {"ok": True, "cached": True, "tab": cached}

    # Resolve AI provider & key
    prov = (provider or get_setting("ai_provider", "gemini", db_path=db_path) or "gemini").strip().lower()
    mdl = (model or get_setting("ai_model", "gemini-2.5-pro", db_path=db_path) or "gemini-2.5-pro").strip()
    if prov == "openai":
        api_key = (get_setting("openai_api_key", "", db_path=db_path) or os.environ.get("OPENAI_API_KEY", "")).strip()
        if not mdl.startswith("gpt-"):
            mdl = "gpt-4o"
    else:
        prov = "gemini"
        api_key = (get_setting("gemini_api_key", "", db_path=db_path) or os.environ.get("GEMINI_API_KEY", "")).strip()
        if not mdl.startswith("gemini-"):
            mdl = "gemini-2.5-pro"

    if not api_key:
        return {
            "ok": False,
            "needs_api_key": True,
            "error": (
                f"Configure sua chave de API ({'Google Gemini' if prov == 'gemini' else 'OpenAI'}) "
                "no painel 'Configurar Chave IA' acima para converter PDFs com qualidade de estúdio."
            ),
        }

    # Open PDF document
    try:
        if pdf_path and os.path.isfile(pdf_path):
            doc = pymupdf.open(pdf_path)
            with open(pdf_path, "rb") as f:
                src_hash = hashlib.sha1(f.read(65536)).hexdigest()[:16]
            fallback_title = title or os.path.splitext(os.path.basename(pdf_path))[0]
        elif pdf_base64:
            raw_b64 = str(pdf_base64).split(",")[-1]
            raw_bytes = base64.b64decode(raw_b64)
            doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
            src_hash = hashlib.sha1(raw_bytes[:65536]).hexdigest()[:16]
            fallback_title = title or os.path.splitext(os.path.basename(filename or "Tab.pdf"))[0]
        else:
            return {"ok": False, "error": "Nenhum arquivo PDF fornecido."}
    except Exception as e:
        return {"ok": False, "error": f"Falha ao abrir PDF: {e}"}

    try:
        total_pages = len(doc)
        if not selected_pages:
            selected_pages = list(range(1, min(total_pages, 4) + 1))
            pages_spec = ",".join(str(p) for p in selected_pages)
        else:
            selected_pages = [p for p in selected_pages if 1 <= p <= total_pages]
        if not selected_pages:
            return {"ok": False, "error": "Nenhuma página válida selecionada."}

        # Stage 1: Render 260 DPI system strips + preview images + vector text assist
        all_strips = []
        preview_images = []
        text_hints = []
        for pno in selected_pages:
            prev_b64, strips, thint = _slice_page_into_system_strips(doc[pno - 1], pymupdf)
            preview_images.append(prev_b64)
            all_strips.extend(strips)
            if thint:
                text_hints.append(f"[Página {pno} texto vetorial]:\n{thint}")
    finally:
        doc.close()

    # Stage 2: Call Vision AI OMR
    prompt_parts = [
        f"Transcreva integralmente esta tablatura de guitarra ('{fallback_title}', páginas {pages_spec}) com máxima fidelidade musical.",
        "Preste atenção máxima em: número exato de cada compasso, fórmula de compasso, durações/tercinas/pausas, cordas (1=aguda..6=grave), casas, TODOS os bends (1/2, full, pre-bend, release), alavanca (whammy bar dive/dip/scoop), tremolo picking, hammer-ons/pull-offs, slides, vibrato, palm mute, harmônicos e repetições.",
    ]
    if text_hints:
        prompt_parts.append("\nMetadados de texto vetorial extraídos do PDF (use como referência auxiliar para título, BPM, acordes e marcações):\n" + "\n".join(text_hints)[:2200])
    user_prompt = "\n".join(prompt_parts)

    try:
        if prov == "openai":
            raw_json = _call_openai_vision(all_strips, user_prompt, api_key, model=mdl)
        else:
            raw_json = _call_gemini_vision(all_strips, user_prompt, api_key, model=mdl)
    except Exception as e:
        return {"ok": False, "error": str(e)}

    # Stage 3: Mathematical Fraction Validator + 1-Pass Surgical Auto-Repair
    clean_score, bad_measures, warnings = sanitize_and_validate_score(raw_json, fallback_title=fallback_title)
    if bad_measures and len(clean_score.get("measures") or []) > 0:
        repair_lines = [
            "A sua transcrição JSON teve divergência matemática de ritmo nos seguintes compassos:",
            json.dumps(bad_measures, ensure_ascii=False),
            "Reexamine a imagem original e corrija EXATAMENTE esses compassos (durações, pontuadas, tercinas ou pausas) mantendo todas as notas, bends, alavanca, tremolo e demais compassos intactos. Retorne o JSON completo corrigido:",
            json.dumps(clean_score, ensure_ascii=False)[:12000],
        ]
        try:
            if prov == "openai":
                repaired_raw = _call_openai_vision(all_strips, "\n".join(repair_lines), api_key, model=mdl)
            else:
                repaired_raw = _call_gemini_vision(all_strips, "\n".join(repair_lines), api_key, model=mdl)
            rep_score, rep_bad, rep_warn = sanitize_and_validate_score(repaired_raw, fallback_title=fallback_title)
            if len(rep_score.get("measures") or []) >= max(1, len(clean_score["measures"]) - 1) and len(rep_bad) <= len(bad_measures):
                clean_score, bad_measures, warnings = rep_score, rep_bad, rep_warn
        except Exception:
            pass

    # Stage 4: Dual Compiler -> AlphaTex + Native .GP5
    alphatex = compile_score_to_alphatex(clean_score)
    safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", clean_score["title"]).strip("_")[:48] or "tab"
    gp5_out = os.path.join(CONVERTED_TABS_DIR, f"{safe_slug}_{src_hash}_{int(time.time())}.gp5")
    try:
        gp5_saved = compile_score_to_gp5(clean_score, gp5_out) or ""
    except Exception as e:
        gp5_saved = ""
        warnings.append(f"Aviso ao gerar .gp5 nativo (AlphaTex preservado): {e}")

    saved = save_converted_tab(
        title=clean_score["title"],
        bpm=clean_score["bpm"],
        tuning=" ".join(clean_score["tuning"]),
        score_json=json.dumps(clean_score, ensure_ascii=False),
        alphatex=alphatex,
        gp5_path=gp5_saved,
        source_media_id=media_id,
        source_path=pdf_path or "",
        source_hash=src_hash,
        pages_spec=pages_spec,
        engine=f"{prov}:{mdl}",
        warnings=warnings,
        db_path=db_path,
    )
    saved["page_images"] = preview_images
    return {"ok": True, "cached": False, "tab": saved}


# =============================================================================
# ZERO-API ENGINE 1: 100% OFFLINE LOCAL VECTOR CONVERTER (< 0.2s!)
# =============================================================================
def convert_pdf_offline_vector(
    pdf_path=None,
    pdf_base64=None,
    filename="Tab.pdf",
    pages=None,
    title="",
    media_id=None,
    force=False,
    db_path=None,
):
    pymupdf = _import_pymupdf()
    if not pymupdf:
        return {"ok": False, "error": "PyMuPDF não instalado neste ambiente Python."}

    selected_pages = []
    if isinstance(pages, list) and pages:
        selected_pages = sorted({max(1, int(p)) for p in pages})[:12]
    pages_spec = ",".join(str(p) for p in selected_pages) if selected_pages else "all"

    if media_id and not force:
        cached = get_converted_tab_by_media(media_id, db_path=db_path)
        if cached and (pages_spec == "all" or cached.get("pages_spec") == pages_spec):
            return {"ok": True, "cached": True, "tab": cached}

    try:
        if pdf_path and os.path.isfile(pdf_path):
            doc = pymupdf.open(pdf_path)
            with open(pdf_path, "rb") as f:
                src_hash = hashlib.sha1(f.read(65536)).hexdigest()[:16]
            fallback_title = title or os.path.splitext(os.path.basename(pdf_path))[0]
        elif pdf_base64:
            raw_b64 = str(pdf_base64 or "").split(",")[-1]
            raw_bytes = base64.b64decode(raw_b64)
            doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
            src_hash = hashlib.sha1(raw_bytes[:65536]).hexdigest()[:16]
            fallback_title = title or os.path.splitext(os.path.basename(filename or "Tab.pdf"))[0]
        else:
            return {"ok": False, "error": "Nenhum arquivo PDF fornecido."}
    except Exception as e:
        return {"ok": False, "error": f"Falha ao abrir PDF: {e}"}

    try:
        total_pages = len(doc)
        if not selected_pages:
            selected_pages = list(range(1, min(total_pages, 6) + 1))
            pages_spec = ",".join(str(p) for p in selected_pages)
        else:
            selected_pages = [p for p in selected_pages if 1 <= p <= total_pages]
        if not selected_pages:
            return {"ok": False, "error": "Nenhuma página válida selecionada."}

        raw_score = parse_vector_pdf_to_score(doc, selected_pages, fallback_title=fallback_title)
        preview_images = []
        for pno in selected_pages:
            prev_b64, _, _ = _slice_page_into_system_strips(doc[pno - 1], pymupdf)
            preview_images.append(prev_b64)
    finally:
        doc.close()

    if not raw_score.get("measures") or raw_score.get("total_notes", 0) == 0:
        return {
            "ok": False,
            "is_scanned": True,
            "error": (
                "Este PDF é uma imagem escaneada (sem linhas vetoriais de tablatura). "
                "Use a aba 'Assistente Sem API (Copiar/Colar)' ao lado para converter grátis sem chave de API!"
            ),
        }

    clean_score, _, warnings = sanitize_and_validate_score(raw_score, fallback_title=fallback_title)
    alphatex = compile_score_to_alphatex(clean_score)
    safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", clean_score["title"]).strip("_")[:48] or "tab"
    gp5_out = os.path.join(CONVERTED_TABS_DIR, f"{safe_slug}_{src_hash}_{int(time.time())}.gp5")
    try:
        gp5_saved = compile_score_to_gp5(clean_score, gp5_out) or ""
    except Exception as e:
        gp5_saved = ""
        warnings.append(f"Aviso ao gerar .gp5: {e}")

    saved = save_converted_tab(
        title=clean_score["title"],
        bpm=clean_score["bpm"],
        tuning=" ".join(clean_score["tuning"]),
        score_json=json.dumps(clean_score, ensure_ascii=False),
        alphatex=alphatex,
        gp5_path=gp5_saved,
        source_media_id=media_id,
        source_path=pdf_path or "",
        source_hash=src_hash,
        pages_spec=pages_spec,
        engine="offline-vector-pymupdf",
        warnings=warnings,
        db_path=db_path,
    )
    saved["page_images"] = preview_images
    return {"ok": True, "cached": False, "tab": saved}


# =============================================================================
# ZERO-API ENGINE 2: COPY/PASTE ASSISTANT FOR SCANNED IMAGE PDFs
# =============================================================================
def build_manual_prompt_kit(pdf_path=None, pdf_base64=None, filename="Tab.pdf", pages=None, title=""):
    """Renders crisp PNG page images + ready-to-paste musical prompt for free Web AI (zero API key!)."""
    pymupdf = _import_pymupdf()
    if not pymupdf:
        return {"ok": False, "error": "PyMuPDF não instalado."}
    try:
        if pdf_path and os.path.isfile(pdf_path):
            doc = pymupdf.open(pdf_path)
            fallback_title = title or os.path.splitext(os.path.basename(pdf_path))[0]
        elif pdf_base64:
            raw_b64 = str(pdf_base64 or "").split(",")[-1]
            doc = pymupdf.open(stream=base64.b64decode(raw_b64), filetype="pdf")
            fallback_title = title or os.path.splitext(os.path.basename(filename or "Tab.pdf"))[0]
        else:
            return {"ok": False, "error": "Nenhum PDF fornecido."}

        total = len(doc)
        sel = sorted({max(1, int(p)) for p in (pages or [1]) if 1 <= int(p) <= total})[:4]
        if not sel:
            sel = [1]

        images_b64 = []
        for pno in sel:
            page = doc[pno - 1]
            scale = min(2.8, 1800.0 / max(1.0, page.rect.width))
            pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
            images_b64.append({
                "page": pno,
                "filename": f"{re.sub(r'[^a-zA-Z0-9_-]+', '_', fallback_title)[:32]}_pag{pno}.png",
                "data_url": "data:image/png;base64," + base64.b64encode(pix.tobytes("png")).decode("ascii"),
            })
        doc.close()

        prompt_text = (
            f"Transcreva a tablatura de guitarra desta imagem ('{fallback_title}', página(s) {','.join(map(str, sel))}) "
            "com fidelidade total de compassos, durações, notas, bends, alavanca (whammy bar), tremolo picking, "
            "hammer-on/pull-off, slides, vibrato, palm mute e harmônicos.\n\n"
            + OMR_SYSTEM_PROMPT
        )
        return {"ok": True, "title": fallback_title, "images": images_b64, "prompt": prompt_text}
    except Exception as e:
        return {"ok": False, "error": str(e)}


def import_pasted_tab(
    pasted_text,
    title="Tab Importada",
    media_id=None,
    pdf_path="",
    pages_spec="manual",
    db_path=None,
):
    """
    Imports user-pasted musical JSON (full bends/whammy/tremolo -> AlphaTex + native .GP5!)
    OR raw AlphaTex directly into ArtGuitar SQLite + AlphaTab!
    """
    txt = str(pasted_text or "").strip()
    if not txt:
        return {"ok": False, "error": "Cole o JSON musical ou código AlphaTex antes de importar."}

    # Try JSON first (full fidelity -> validator + AlphaTex + .GP5 binary!)
    try:
        raw_json = _extract_json_object(txt)
        if isinstance(raw_json, dict) and isinstance(raw_json.get("measures"), list):
            clean_score, _, warnings = sanitize_and_validate_score(raw_json, fallback_title=title)
            alphatex = compile_score_to_alphatex(clean_score)
            safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", clean_score["title"]).strip("_")[:48] or "tab"
            src_hash = hashlib.sha1(txt.encode("utf-8", "ignore")).hexdigest()[:12]
            gp5_out = os.path.join(CONVERTED_TABS_DIR, f"{safe_slug}_{src_hash}_{int(time.time())}.gp5")
            try:
                gp5_saved = compile_score_to_gp5(clean_score, gp5_out) or ""
            except Exception as e:
                gp5_saved = ""
                warnings.append(f"Aviso ao gerar .gp5: {e}")

            saved = save_converted_tab(
                title=clean_score["title"],
                bpm=clean_score["bpm"],
                tuning=" ".join(clean_score["tuning"]),
                score_json=json.dumps(clean_score, ensure_ascii=False),
                alphatex=alphatex,
                gp5_path=gp5_saved,
                source_media_id=media_id,
                source_path=pdf_path or "",
                source_hash=src_hash,
                pages_spec=pages_spec,
                engine="pasted-json",
                warnings=warnings,
                db_path=db_path,
            )
            return {"ok": True, "tab": saved}
    except Exception:
        pass

    # Otherwise treat as raw AlphaTex!
    clean_tex = re.sub(r"^```[a-zA-Z]*\s*", "", txt)
    clean_tex = re.sub(r"\s*```$", "", clean_tex).strip()
    if "." not in clean_tex:
        clean_tex = f'\\title "{title}"\n\\tempo 100\n\\instrument 27\n.\n{clean_tex}'
    m_bpm = re.search(r"\\tempo\s+(\d{2,3})", clean_tex)
    bpm = int(m_bpm.group(1)) if m_bpm else 100
    m_title = re.search(r'\\title\s+"([^"]+)"', clean_tex)
    final_title = m_title.group(1) if m_title else (title or "Tab Importada")

    saved = save_converted_tab(
        title=final_title,
        bpm=bpm,
        tuning=" ".join(DEFAULT_TUNING_NAMES),
        score_json="{}",
        alphatex=clean_tex,
        gp5_path="",
        source_media_id=media_id,
        source_path=pdf_path or "",
        source_hash=hashlib.sha1(clean_tex.encode("utf-8", "ignore")).hexdigest()[:12],
        pages_spec=pages_spec,
        engine="pasted-alphatex",
        warnings=[],
        db_path=db_path,
    )
    return {"ok": True, "tab": saved}
