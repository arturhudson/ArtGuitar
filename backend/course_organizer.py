r"""
ArtGuitar — Natural Course Organizer & Smart Companion Material Pairing
1) True Natural Numeric Sorting for modules & lessons:
   - "Módulo 1/1", "Módulo 1/2", ..., "Módulo 1/9", "Módulo 1/10", ..., "Módulo 1/30"
   - "1 Introduçao", "2 Calendário", "03- Divisão", "04- Divisão", ..., "10 Warm Up"
2) Clean Display Titles (removes ugly Hotmart bitrates, URL `+` and `_` noise)
3) 3-Tier Smart Lesson Pairing:
   - Pairs each video automatically with its companion PDF, Guitar Pro (.gp),
     Backing Track (.mp3/.wav) and Images — whether in the exact same folder
     or in sibling folders like `Material/`, `tabs/`, `Guitar Pro/`, `Tablaturas/`.
"""
import re
import unicodedata
import urllib.parse

COMPAT_VIDEO_EXTS = {".ts", ".mkv", ".wmv", ".avi", ".mov", ".flv", ".m4v"}
MEDIA_ROLE_ORDER = {"video": 0, "pdf": 1, "gp": 2, "audio": 3, "image": 4, "subtitle": 5}

STOP_WORDS = {
    "hotmart", "club", "aula", "modulo", "module", "curso", "video", "material",
    "guitar", "guitarra", "pdf", "tab", "tabs", "tablatura", "tablaturas", "mp4",
    "ts", "mp3", "de", "da", "do", "das", "dos", "em", "na", "no", "para", "com",
    "sem", "os", "as", "um", "uma", "e", "o", "a", "blues", "fronteiras", "leandro",
    "esteves", "bt", "backing", "track", "tracks", "audio", "audios",
}

COMPANION_DIR_HINTS = ("material", "tab", "tabs", "tablatura", "tablaturas", "guitar pro", "pdf", "pdfs", "backing", "audio", "tracks")


def _strip_accents(text):
    norm = unicodedata.normalize("NFKD", str(text or ""))
    return "".join(c for c in norm if not unicodedata.combining(c))


def natural_sort_key(text):
    """
    Converts text into a natural-sort tuple where numeric runs compare as ints:
    'Módulo 1/2' < 'Módulo 1/10', '1 Intro' < '2 Cal' < '03- Div' < '10 Warm'
    """
    norm = _strip_accents(text).lower().strip()
    parts = re.split(r"(\d+)", norm)
    key = []
    for p in parts:
        if not p:
            continue
        if p.isdigit():
            key.append((0, int(p), ""))
        else:
            # Ignore separator punctuation differences like '-' vs ' '
            cleaned = re.sub(r"[\s_\-+]+", " ", p)
            key.append((1, 0, cleaned))
    return tuple(key)


def clean_display_name(raw_name):
    """Produces a clean, readable title for UI while keeping original filename intact."""
    s = str(raw_name or "").strip()
    if not s:
        return "Arquivo"

    # Decode %XX if present
    if "%" in s:
        try:
            s = urllib.parse.unquote(s)
        except Exception:
            pass

    # Replace Hotmart/URL '+' when used as word separator (e.g. "Leandro+Esteves+_AULA_10")
    if s.count("+") >= 2 or re.search(r"[A-Za-z0-9_]\+[A-Za-z0-9_]", s):
        s = re.sub(r"(?<![A-G])\+", " ", s)

    # Fix broken latin-1 hex escapes like _F4 (ô) occasionally found in Hotmart exports
    s = s.replace("_F4", "ô").replace("_E3", "ã").replace("_E7", "ç").replace("_E9", "é").replace("_FA", "ú")

    # Strip leading "Hotmart Club - "
    s = re.sub(r"^\s*Hotmart\s+Club\s*[-–—:]\s*", "", s, flags=re.IGNORECASE)

    # Strip trailing video resolution / bitrate tags like "- 1920x1080 3965K"
    s = re.sub(r"\s*[-–—]\s*\d{3,4}x\d{3,4}(?:\s+\d+\s*[kKmM])?\s*$", "", s)

    # Replace underscores with spaces and tidy dashes
    s = s.replace("_", " ")
    s = re.sub(r"\s{2,}", " ", s).strip(" -–—")
    return s or raw_name


def extract_lesson_numbers(text):
    """Extracts prioritized lesson/exercise numbers from a filename or module path."""
    norm = _strip_accents(clean_display_name(text)).lower()
    nums = []
    # Explicit patterns first: "aula 10", "exercicio 3", "levada 2", "#04", "lição 5"
    for m in re.finditer(r"\b(?:aula|exercicio|ex|licao|levada|parte|pt|lick|etude|estudo)\s*#?\s*0*(\d+)\b", norm):
        nums.append(int(m.group(1)))
    for m in re.finditer(r"#\s*0*(\d+)\b", norm):
        nums.append(int(m.group(1)))
    # Leading number like "03- Divisão" or "10 Warm Up"
    m_lead = re.match(r"^\s*0*(\d+)\b", norm)
    if m_lead:
        nums.append(int(m_lead.group(1)))
    # Trailing folder number like "Módulo 1/12"
    m_tail = re.search(r"/0*(\d+)\s*$", norm)
    if m_tail:
        nums.append(int(m_tail.group(1)))
    # Preserve order, deduplicate
    out = []
    for n in nums:
        if n not in out:
            out.append(n)
    return out


def _meaningful_tokens(text):
    norm = _strip_accents(clean_display_name(text)).lower()
    toks = re.findall(r"[a-z0-9]+", norm)
    return {t for t in toks if len(t) >= 2 and t not in STOP_WORDS}


def _module_base_path(mod_name):
    """Strips trailing companion subfolder names like '/Material', '/tabs', '/Guitar Pro'."""
    parts = [p for p in str(mod_name or "").replace("\\", "/").split("/") if p]
    while len(parts) > 1 and any(h in _strip_accents(parts[-1]).lower() for h in COMPANION_DIR_HINTS):
        parts.pop()
    return "/".join(parts)


def _score_companion(video, candidate):
    """Returns similarity score (>0) for pairing a candidate PDF/GP/Audio/Image with a video."""
    score = 0.0
    v_mod = video["module_name"] or ""
    c_mod = candidate["module_name"] or ""

    if v_mod == c_mod:
        score += 100.0
    elif _module_base_path(v_mod) == _module_base_path(c_mod) and _module_base_path(v_mod):
        score += 55.0
    elif any(h in _strip_accents(c_mod).lower() for h in ("tablatura", "tabs", "pdf", "material")):
        score += 12.0
    else:
        return 0.0

    v_nums = extract_lesson_numbers(video["clean_name"]) or extract_lesson_numbers(v_mod)
    c_nums = extract_lesson_numbers(candidate["clean_name"]) or extract_lesson_numbers(c_mod)
    if v_nums and c_nums:
        if v_nums[0] == c_nums[0]:
            score += 45.0
        elif set(v_nums) & set(c_nums):
            score += 25.0
        elif v_mod != c_mod:
            # Different explicit lesson number in a separate folder -> penalize
            score -= 30.0

    v_toks = _meaningful_tokens(video["clean_name"])
    c_toks = _meaningful_tokens(candidate["clean_name"])
    if v_toks and c_toks:
        overlap = len(v_toks & c_toks)
        if overlap > 0:
            score += overlap * 14.0

    return score


def organize_course_modules(raw_files, converted_media_map=None):
    """
    Takes raw SQLite media_files rows for a single course and returns naturally-sorted
    modules with cleaned names, video compatibility flags, converted-tab badges,
    and automatically paired companion PDF/GP/Audio/Image IDs per video!
    """
    conv_map = converted_media_map or {}
    items = []
    for r in raw_files:
        d = dict(r)
        ext = (d.get("ext") or "").lower()
        d["clean_name"] = clean_display_name(d.get("display_name") or d.get("filename"))
        d["needs_compat"] = bool(d.get("media_type") == "video" and ext in COMPAT_VIDEO_EXTS)
        d["converted_tab_id"] = conv_map.get(int(d["id"])) if d.get("media_type") == "pdf" else None
        d["companion_pdf_ids"] = []
        d["companion_gp_ids"] = []
        d["companion_audio_ids"] = []
        d["companion_image_ids"] = []
        items.append(d)

    # Index non-video candidates by media_type
    pdfs = [x for x in items if x["media_type"] == "pdf"]
    gps = [x for x in items if x["media_type"] == "gp"]
    audios = [x for x in items if x["media_type"] == "audio"]
    images = [x for x in items if x["media_type"] == "image"]

    # Pair companions for each video
    for v in items:
        if v["media_type"] != "video":
            continue
        for key, pool in (
            ("companion_pdf_ids", pdfs),
            ("companion_gp_ids", gps),
            ("companion_audio_ids", audios),
            ("companion_image_ids", images),
        ):
            scored = []
            for cand in pool:
                sc = _score_companion(v, cand)
                if sc >= 20.0:
                    scored.append((sc, natural_sort_key(cand["clean_name"]), cand["id"]))
            scored.sort(key=lambda t: (-t[0], t[1]))
            v[key] = [t[2] for t in scored[:12]]

    # Group into modules & sort modules naturally
    mod_buckets = {}
    for d in items:
        mname = d.get("module_name") or "Aulas Principais"
        mod_buckets.setdefault(mname, []).append(d)

    sorted_mod_names = sorted(mod_buckets.keys(), key=natural_sort_key)
    modules = []
    for mname in sorted_mod_names:
        mfiles = mod_buckets[mname]
        mfiles.sort(
            key=lambda f: (
                MEDIA_ROLE_ORDER.get(f["media_type"], 9),
                natural_sort_key(f["clean_name"]),
                natural_sort_key(f["filename"]),
            )
        )
        modules.append({
            "name": mname,
            "files": mfiles,
        })

    return modules
