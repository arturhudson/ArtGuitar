import os
import json
import base64
import subprocess
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer

import guitarpro
import numpy as np
import pymupdf
from backend.audio_analyzer import analyze_pcm_key_and_bpm

from backend.database import (
    init_db,
    get_conn,
    save_progress,
    log_practice_session,
    get_practice_summary,
    save_progression,
    list_saved_progressions,
    save_performance_take,
    list_performance_takes,
    save_user_lick,
    list_user_licks,
    delete_user_lick,
    toggle_bookmark,
    get_dashboard_telemetry,
    detect_key_and_scale_from_name,
    list_backing_tracks,
    save_user_backing_track,
    update_backing_track_meta,
    delete_user_backing_track,
    list_sync_folders,
    add_sync_folder,
    delete_sync_folder,
)
from backend.guitarpro_bridge import build_musicxml
from backend.course_organizer import natural_sort_key, clean_display_name, organize_course_modules
from backend.video_compat import (
    find_ffmpeg_exe,
    prepare_playable_video,
    get_cached_mp4_path,
    convert_single_video_inplace,
)
from backend.pdf_tab_converter import (
    _build_gemini_endpoint,
    sanitize_and_validate_score,
    compile_score_to_alphatex,
    compile_score_to_gp5,
    convert_pdf_offline_vector,
    import_pasted_tab,
)
from backend.server import AtelierHandler, ExclusiveThreadingHTTPServer


class BackendTestSuite(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp.name, "test_atelier.db")
        init_db(self.db_path)

    def tearDown(self):
        self.tmp.cleanup()

    def test_database_progress_practice_and_progressions(self):
        save_progress("synner_lesson:b1_1", "synner_lesson", completed=True, best_bpm=95, db_path=self.db_path)
        log_practice_session("Aquecimento", 15, start_bpm=80, end_bpm=100, db_path=self.db_path)
        summary = get_practice_summary(self.db_path)
        self.assertEqual(summary["week_minutes"], 15)
        self.assertGreaterEqual(summary["streak_days"], 1)

        pid = save_progression("C Modal", 0, "major", json.dumps(["Cmaj7", "Fm6"]), db_path=self.db_path)
        self.assertGreater(pid, 0)
        progs = list_saved_progressions(self.db_path)
        self.assertEqual(len(progs), 1)
        self.assertEqual(progs[0]["title"], "C Modal")

    def test_natural_sort_clean_names_and_companion_pairing(self):
        raw_mods = ["Módulo 1/10", "Módulo 1/2", "Módulo 1/1", "Módulo 2", "Módulo 1/30", "Módulo 1/9"]
        sorted_mods = sorted(raw_mods, key=natural_sort_key)
        self.assertEqual(
            sorted_mods,
            ["Módulo 1/1", "Módulo 1/2", "Módulo 1/9", "Módulo 1/10", "Módulo 1/30", "Módulo 2"],
        )

        kiko_vids = ["03- Divisão.mp4", "10 Warm Up.MP4", "1 Introduçao.MP4", "2 Calendário.MP4", "04- Horas.mp4"]
        sorted_kiko = sorted(kiko_vids, key=natural_sort_key)
        self.assertEqual(
            sorted_kiko,
            ["1 Introduçao.MP4", "2 Calendário.MP4", "03- Divisão.mp4", "04- Horas.mp4", "10 Warm Up.MP4"],
        )

        self.assertEqual(
            clean_display_name("Hotmart Club - Aula 10 - Frase pentatônica Menor - 1920x1080 3846K"),
            "Aula 10 - Frase pentatônica Menor",
        )
        self.assertEqual(clean_display_name("Leandro+Esteves+_AULA_10"), "Leandro Esteves AULA 10")

        # Test 3-tier companion pairing (same folder + sibling Material/ folder)
        mock_files = [
            {"id": 10, "module_name": "Módulo 1/10", "display_name": "Hotmart Club - Aula 10 - Blues - 1920x1080 3800K", "filename": "aula10.ts", "ext": ".ts", "media_type": "video"},
            {"id": 11, "module_name": "Módulo 1/10", "display_name": "Leandro+Esteves+_AULA_10", "filename": "aula10.pdf", "ext": ".pdf", "media_type": "pdf"},
            {"id": 12, "module_name": "Módulo 1/10", "display_name": "BT+Cm", "filename": "bt.mp3", "ext": ".mp3", "media_type": "audio"},
            {"id": 20, "module_name": "Módulo 1/2", "display_name": "Hotmart Club - Aula 2 - Blues Menor - 1920x1080 3965K", "filename": "aula2.ts", "ext": ".ts", "media_type": "video"},
            {"id": 21, "module_name": "Módulo 1/2/Material", "display_name": "Aula 2 Tablatura", "filename": "aula2.pdf", "ext": ".pdf", "media_type": "pdf"},
        ]
        mods = organize_course_modules(mock_files, converted_media_map={11: 99})
        self.assertEqual([m["name"] for m in mods], ["Módulo 1/2", "Módulo 1/2/Material", "Módulo 1/10"])

        mod10 = mods[2]["files"]
        # Video must be sorted first in module!
        self.assertEqual(mod10[0]["media_type"], "video")
        self.assertTrue(mod10[0]["needs_compat"])
        self.assertEqual(mod10[0]["companion_pdf_ids"][0], 11)
        self.assertEqual(mod10[0]["companion_audio_ids"][0], 12)
        self.assertEqual(mod10[1]["converted_tab_id"], 99)

        # Sibling Material/ folder auto-pairing for Aula 2
        mod2_vid = mods[0]["files"][0]
        self.assertEqual(mod2_vid["companion_pdf_ids"][0], 21)

    def test_video_compat_ts_remux_to_playable_mp4(self):
        ffmpeg = find_ffmpeg_exe()
        self.assertTrue(bool(ffmpeg), "imageio-ffmpeg should provide ffmpeg.exe")
        ts_path = os.path.join(self.tmp.name, "sample_hotmart.ts")
        subprocess.run(
            [
                ffmpeg, "-y",
                "-f", "lavfi", "-i", "color=c=black:s=160x90:d=0.6",
                "-f", "lavfi", "-i", "sine=frequency=440:duration=0.6",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
                "-f", "mpegts", ts_path,
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
            timeout=30,
        )
        res = prepare_playable_video(777, ts_path, wait_seconds=10.0)
        self.assertTrue(res["ok"], f"Remux failed: {res}")
        self.assertTrue(res["ready"])
        mp4_path = get_cached_mp4_path(ts_path)
        self.assertIsNotNone(mp4_path)
        with open(mp4_path, "rb") as f:
            head = f.read(64)
        self.assertIn(b"ftyp", head)
        # Clean up test cache file
        try:
            os.remove(mp4_path)
        except OSError:
            pass

    def test_video_inplace_replace_and_gemini_endpoints_and_exclusive_port(self):
        # 1) Gemini endpoint auto-routing (AQ. Vertex AI Express vs AIza AI Studio)
        u_vx, m_vx = _build_gemini_endpoint("AQ.Ab8SampleVertexKey", "gemini-2.5-pro")
        self.assertEqual(m_vx, "vertex-express")
        self.assertIn("aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-pro:generateContent", u_vx)

        u_ai, m_ai = _build_gemini_endpoint("AIzaSySampleStudioKey", "gemini-2.5-flash")
        self.assertEqual(m_ai, "ai-studio")
        self.assertIn("generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", u_ai)

        # 2) Safe in-place .ts -> .mp4 conversion, DB update & original deletion
        ffmpeg = find_ffmpeg_exe()
        ts_path = os.path.join(self.tmp.name, "aula_teste.ts")
        subprocess.run(
            [
                ffmpeg, "-y",
                "-f", "lavfi", "-i", "color=c=blue:s=160x90:d=0.6",
                "-f", "lavfi", "-i", "sine=frequency=440:duration=0.6",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
                "-f", "mpegts", ts_path,
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
            timeout=30,
        )
        conn = get_conn(self.db_path)
        conn.execute("INSERT INTO courses (id, slug, title) VALUES (9, 'ts-test', 'TS Test')")
        conn.execute(
            "INSERT INTO media_files (id, course_id, module_name, display_name, filename, ext, media_type, full_path, rel_path) VALUES (91, 9, 'Mod 1', 'Aula Teste', 'aula_teste.ts', '.ts', 'video', ?, 'Mod 1/aula_teste.ts')",
            (ts_path,),
        )
        conn.commit()
        row = dict(conn.execute("SELECT * FROM media_files WHERE id=91").fetchone())
        conn.close()

        res = convert_single_video_inplace(row, delete_original=True, db_path=self.db_path)
        self.assertTrue(res["ok"], f"Inplace convert failed: {res}")
        self.assertTrue(res["deleted_original"])
        self.assertFalse(os.path.exists(ts_path))
        self.assertTrue(os.path.isfile(res["mp4_path"]))

        conn = get_conn(self.db_path)
        updated = conn.execute("SELECT ext, filename, full_path FROM media_files WHERE id=91").fetchone()
        conn.close()
        self.assertEqual(updated["ext"], ".mp4")
        self.assertEqual(updated["filename"], "aula_teste.mp4")

        # 3) Exclusive port lock prevents duplicate servers sharing the same port on Windows
        s1 = ExclusiveThreadingHTTPServer(("127.0.0.1", 0), AtelierHandler)
        p = s1.server_address[1]
        try:
            with self.assertRaises(OSError):
                s2 = ExclusiveThreadingHTTPServer(("127.0.0.1", p), AtelierHandler)
                s2.server_close()
        finally:
            s1.server_close()

    def test_pdf_tab_validator_alphatex_and_gp5_roundtrip(self):
        rich_score = {
            "title": "Blues Lick Bends & Whammy",
            "bpm": 96,
            "tuning": ["E4", "B3", "G3", "D3", "A2", "E2"],
            "measures": [
                {
                    "number": 1,
                    "timeSignature": "4/4",
                    "repeatStart": True,
                    "repeatEnd": True,
                    "repeatCount": 2,
                    "beats": [
                        {
                            "duration": "4",
                            "chord": "Am7",
                            "notes": [
                                {
                                    "string": 2,
                                    "fret": 8,
                                    "vibrato": True,
                                    "bend": {"type": "bend_release", "points": [[0, 0], [30, 4], [60, 0]]},
                                }
                            ],
                        },
                        {
                            "duration": "4",
                            "whammyBar": {"type": "dip", "points": [[0, 0], [30, -4], [60, 0]]},
                            "notes": [{"string": 3, "fret": 7, "harmonic": "natural"}],
                        },
                        {
                            "duration": "4",
                            "tremoloPicking": "32",
                            "palmMute": True,
                            "notes": [{"string": 1, "fret": 12, "slide": "legato"}],
                        },
                        # 3 eighth-note triplets = 1 quarter beat!
                        {"duration": "8", "tuplet": 3, "notes": [{"string": 1, "fret": 8, "hammerPull": True}]},
                        {"duration": "8", "tuplet": 3, "notes": [{"string": 1, "fret": 10}]},
                        {"duration": "8", "tuplet": 3, "notes": [{"string": 2, "fret": 10}]},
                    ],
                },
                {
                    "number": 2,
                    "timeSignature": "12/8",
                    "beats": [
                        {"duration": "2", "dotted": True, "notes": [{"string": 6, "fret": 5}, {"string": 5, "fret": 7}]},
                        {"duration": "2", "dotted": True, "rest": True, "notes": []},
                    ],
                },
            ],
        }

        clean, bad, warnings = sanitize_and_validate_score(rich_score)
        self.assertEqual(len(bad), 0, f"Unexpected bad measures: {bad}")
        self.assertEqual(len(warnings), 0)

        # Intentionally incomplete measure should trigger deterministic warning
        short_score = {
            "title": "Short",
            "bpm": 100,
            "measures": [{"number": 1, "timeSignature": "4/4", "beats": [{"duration": "4", "notes": [{"string": 1, "fret": 5}]}]}],
        }
        _, bad2, warn2 = sanitize_and_validate_score(short_score)
        self.assertEqual(len(bad2), 1)
        self.assertEqual(len(warn2), 1)

        atex = compile_score_to_alphatex(clean)
        self.assertIn("\\ro", atex)
        self.assertIn("\\rc 2", atex)
        self.assertIn("b (0 4 0)", atex)
        self.assertIn("tb (0 -4 0)", atex)
        self.assertIn("tp 32", atex)
        self.assertIn("tu 3", atex)
        self.assertIn("\\ts 12 8", atex)

        # Native .gp5 binary write + parse roundtrip verification!
        gp5_path = os.path.join(self.tmp.name, "roundtrip.gp5")
        compile_score_to_gp5(clean, gp5_path)
        self.assertTrue(os.path.isfile(gp5_path))

        parsed = guitarpro.parse(gp5_path)
        self.assertEqual(parsed.title, "Blues Lick Bends & Whammy")
        self.assertEqual(parsed.tempo, 96)
        self.assertEqual(len(parsed.tracks[0].measures), 2)
        m1_beats = parsed.tracks[0].measures[0].voices[0].beats
        # Beat 0 has bend_release on string 2 fret 8
        self.assertIsNotNone(m1_beats[0].notes[0].effect.bend)
        self.assertEqual(m1_beats[0].notes[0].value, 8)
        # Beat 1 has whammy tremoloBar dip!
        self.assertIsNotNone(m1_beats[1].effect.tremoloBar)
        # Beat 2 has 32nd tremolo picking & palm mute & legato slide!
        self.assertIsNotNone(m1_beats[2].notes[0].effect.tremoloPicking)
        self.assertTrue(m1_beats[2].notes[0].effect.palmMute)
        self.assertEqual(len(m1_beats[2].notes[0].effect.slides), 1)

    def test_offline_vector_pdf_parser_and_paste_importer(self):
        # Build a realistic synthetic vector Guitar TAB PDF (6 lines, barlines, 4/4, 8 eighth notes + chord + 'full' bend)
        pdf_path = os.path.join(self.tmp.name, "vector_blues.pdf")
        doc = pymupdf.open()
        page = doc.new_page(width=600, height=400)
        ys = [90, 98, 106, 114, 122, 130]
        for y in ys:
            page.draw_line((47, y), (563, y), width=0.5)
        # Barlines
        for bx in (47, 305, 563):
            page.draw_line((bx, 90), (bx, 130), width=0.8)
        # Tuning + time signature
        for lbl, y in zip(["E", "B", "G", "D", "A", "E"], ys):
            page.insert_text((40, y + 2), lbl, fontsize=5)
        page.insert_text((54, 108), "4", fontsize=10)
        page.insert_text((54, 118), "4", fontsize=10)
        # Measure 1: 8 notes (first has 'full' bend above, 3rd is a 2-note double stop)
        xs = [92, 118, 144, 170, 196, 222, 248, 274]
        frets = ["10", "10", "8", "11", "12", "11", "8", "10"]
        for x, fr in zip(xs, frets):
            page.insert_text((x, 92), fr, fontsize=7.5)
        page.insert_text((144, 100), "7", fontsize=7.5)  # double stop on string 2!
        page.insert_text((97, 72), "full", fontsize=5)
        # 8th note beams below TAB
        for a, b in ((94, 120), (146, 172), (198, 224), (250, 276)):
            page.draw_line((a, 146), (b, 146), width=1.0)
        doc.save(pdf_path)
        doc.close()

        res = convert_pdf_offline_vector(pdf_path=pdf_path, pages=[1], title="Blues Vetorial", db_path=self.db_path)
        self.assertTrue(res["ok"], f"Offline vector convert failed: {res}")
        tab = res["tab"]
        self.assertEqual(tab["engine"], "offline-vector-pymupdf")
        self.assertIn("b (0 4)", tab["alphatex"])
        self.assertIn("(8.1 7.2).8", tab["alphatex"])
        self.assertTrue(os.path.isfile(tab["gp5_path"]))
        self.assertEqual(len(tab["warnings"]), 0)

        # Also verify paste importer (JSON -> .gp5 and raw AlphaTex)
        pasted = import_pasted_tab(
            json.dumps({
                "title": "Colada Whammy",
                "bpm": 112,
                "measures": [{
                    "number": 1, "timeSignature": "4/4",
                    "beats": [
                        {"duration": "1", "whammyBar": {"type": "dive", "points": [[0, 0], [60, -8]]}, "notes": [{"string": 3, "fret": 5}]}
                    ],
                }],
            }),
            db_path=self.db_path,
        )
        self.assertTrue(pasted["ok"])
        self.assertIn("tb (0 -8)", pasted["tab"]["alphatex"])
        self.assertTrue(os.path.isfile(pasted["tab"]["gp5_path"]))

        pasted_tex = import_pasted_tab("5.6.8 7.6.8 8.6.8 5.5.8 | 7.5.2", title="AlphaTex Direto", db_path=self.db_path)
        self.assertTrue(pasted_tex["ok"])
        self.assertIn("5.6.8", pasted_tex["tab"]["alphatex"])

    def test_musicxml_generation_with_custom_tuning(self):
        xml = build_musicxml(
            "Arpejo Am Sweep",
            110,
            [
                {"dur": "8", "tech": "↓", "notes": [{"s": 3, "f": 9}]},
                {"dur": "8", "tech": "↓", "notes": [{"s": 2, "f": 10}]},
                {"dur": "8", "tech": "↓", "notes": [{"s": 1, "f": 8}]},
            ],
            tuning_midis=[64, 59, 55, 50, 45, 38],  # Drop D
        )
        self.assertIn("<work-title>Arpejo Am Sweep</work-title>", xml)
        self.assertIn('<staff-tuning line="1"><tuning-step>D</tuning-step><tuning-octave>2</tuning-octave></staff-tuning>', xml)
        self.assertIn("<string>3</string><fret>9</fret>", xml)

    def test_http_api_endpoints_and_ai_settings(self):
        # Seed a mock course with out-of-order modules to verify HTTP natural sorting
        conn = get_conn(self.db_path)
        conn.execute("INSERT INTO courses (id, slug, title) VALUES (1, 'blues', 'Blues Test')")
        conn.execute(
            "INSERT INTO media_files (id, course_id, module_name, display_name, filename, ext, media_type, full_path) VALUES (1, 1, 'Módulo 1/10', 'Aula 10', 'a10.ts', '.ts', 'video', 'C:\\\\fake\\\\a10.ts')"
        )
        conn.execute(
            "INSERT INTO media_files (id, course_id, module_name, display_name, filename, ext, media_type, full_path) VALUES (2, 1, 'Módulo 1/2', 'Aula 2', 'a2.ts', '.ts', 'video', 'C:\\\\fake\\\\a2.ts')"
        )
        conn.commit()
        conn.close()

        class TestHandler(AtelierHandler):
            db_path = self.db_path

        srv = ThreadingHTTPServer(("127.0.0.1", 0), TestHandler)
        port = srv.server_address[1]
        th = threading.Thread(target=srv.serve_forever, daemon=True)
        th.start()
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        try:
            with opener.open(f"http://127.0.0.1:{port}/") as r:
                html = r.read().decode("utf-8")
                self.assertIn("ArtGuitar", html)

            with opener.open(f"http://127.0.0.1:{port}/api/status") as r:
                data = json.loads(r.read().decode("utf-8"))
                self.assertTrue(data["ok"])
                self.assertEqual(data["app"], "ArtGuitar")
                self.assertTrue(data["ffmpeg_ready"])
                self.assertTrue(data["pymupdf_ready"])
                self.assertTrue(data["pyguitarpro_ready"])

            with opener.open(f"http://127.0.0.1:{port}/api/courses/1") as r:
                cd = json.loads(r.read().decode("utf-8"))
                self.assertEqual([m["name"] for m in cd["modules"]], ["Módulo 1/2", "Módulo 1/10"])

            req_ai = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/settings/ai",
                data=json.dumps({"provider": "gemini", "model": "gemini-2.5-pro", "gemini_api_key": "AIzaTestKey123456"}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(req_ai) as r:
                ai = json.loads(r.read().decode("utf-8"))
                self.assertTrue(ai["gemini_configured"])
                self.assertEqual(ai["gemini_key_hint"], "AIza••••3456")
                self.assertNotIn("AIzaTestKey123456", json.dumps(ai))

            req = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/progress",
                data=json.dumps({"item_key": "synner_lesson:b4_1", "item_type": "synner_lesson", "completed": True, "best_bpm": 100}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(req) as r:
                self.assertTrue(json.loads(r.read().decode("utf-8"))["ok"])

            with opener.open(f"http://127.0.0.1:{port}/api/progress") as r:
                pdata = json.loads(r.read().decode("utf-8"))
                self.assertEqual(len(pdata["progress"]), 1)
                self.assertEqual(pdata["progress"][0]["best_bpm"], 100)

            # ArtGuitar 2.0 HTTP endpoints: takes, user_licks, bookmarks & dashboard telemetry
            req_take = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/takes",
                data=json.dumps({
                    "item_key": "lick:eng_asato_neosoul",
                    "title": "Mateus Asato — Neo-Soul",
                    "category": "lick",
                    "bpm": 96,
                    "overall_score": 91,
                    "grade": "A",
                    "pitch_score": 94,
                    "timing_score": 88,
                    "avg_offset_ms": -8,
                    "tendency": "tight",
                    "weakest_bar": 2,
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(req_take) as r:
                tdata = json.loads(r.read().decode("utf-8"))
                self.assertTrue(tdata["ok"])
                self.assertGreater(tdata["take"]["id"], 0)

            req_lick = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/licks",
                data=json.dumps({
                    "title": "Dórico Fusion Autoral",
                    "root_pc": 9,
                    "scale_id": "dorian",
                    "bpm": 118,
                    "beats": [{"dur": "8", "tech": "", "notes": [{"s": 3, "f": 5}]}],
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(req_lick) as r:
                ldata = json.loads(r.read().decode("utf-8"))
                self.assertTrue(ldata["ok"])
                self.assertGreater(ldata["lick"]["id"], 0)

            req_bm = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/bookmarks/toggle",
                data=json.dumps({
                    "item_key": "lick:eng_asato_neosoul",
                    "item_type": "lick",
                    "title": "Mateus Asato — Neo-Soul",
                    "subtitle": "Neo-Soul • 96 BPM",
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(req_bm) as r:
                bm = json.loads(r.read().decode("utf-8"))
                self.assertTrue(bm["ok"])
                self.assertTrue(bm["bookmarked"])

            with opener.open(f"http://127.0.0.1:{port}/api/dashboard") as r:
                dash = json.loads(r.read().decode("utf-8"))
                self.assertTrue(dash["ok"])
                self.assertEqual(dash["kpis"]["total_takes"], 1)
                self.assertEqual(dash["kpis"]["user_licks_count"], 1)
                self.assertEqual(len(dash["bookmarks"]), 1)
                self.assertEqual(len(dash["radar"]), 6)
                self.assertGreaterEqual(dash["radar"]["pitch_accuracy"], 90)
        finally:
            srv.shutdown()
            srv.server_close()

    def test_v2_database_takes_licks_and_radar_telemetry(self):
        saved_take = save_performance_take(
            "synner_lesson:b1_1",
            "Alternate Picking",
            "lesson",
            110,
            88,
            "A",
            92,
            84,
            -24,
            "rush",
            2,
            db_path=self.db_path,
        )
        self.assertGreater(saved_take["id"], 0)
        takes = list_performance_takes(db_path=self.db_path)
        self.assertEqual(len(takes), 1)
        self.assertEqual(takes[0]["tendency"], "rush")

        saved_lick = save_user_lick(
            "Lick Mutado Lídio",
            [{"dur": "8", "tech": "", "notes": [{"s": 1, "f": 12}]}],
            root_pc=0,
            scale_id="lydian",
            bpm=108,
            db_path=self.db_path,
        )
        self.assertEqual(len(list_user_licks(db_path=self.db_path)), 1)
        delete_user_lick(saved_lick["id"], db_path=self.db_path)
        self.assertEqual(len(list_user_licks(db_path=self.db_path)), 0)

        self.assertTrue(toggle_bookmark("scale:dorian", "scale", "Modo Dórico", db_path=self.db_path)["bookmarked"])
        self.assertFalse(toggle_bookmark("scale:dorian", "scale", "Modo Dórico", db_path=self.db_path)["bookmarked"])

        telem = get_dashboard_telemetry(db_path=self.db_path)
        self.assertEqual(telem["kpis"]["tendency"], "rush")
        self.assertEqual(telem["kpis"]["avg_offset_ms"], -24)
        self.assertEqual(set(telem["radar"].keys()), {
            "technique_speed",
            "timing_precision",
            "pitch_accuracy",
            "fretboard_mastery",
            "harmony_theory",
            "repertoire_courses",
        })

    def test_v21_backing_tracks_key_detection_upload_meta_and_delete(self):
        # 1) Key/Scale/BPM/Drum detection on real filenames from the user's archive
        d1 = detect_key_and_scale_from_name("08+4-4+Slow+Minor+Blues+[C+Minor]")
        self.assertEqual(d1["root_pc"], 0)
        self.assertEqual(d1["scale_id"], "blues_minor")
        self.assertFalse(d1["is_drum_loop"])

        d2 = detect_key_and_scale_from_name("Groove+sur+l_accord+A7+_+Backing+track")
        self.assertEqual(d2["root_pc"], 9)
        self.assertEqual(d2["scale_id"], "mixolydian")

        d3 = detect_key_and_scale_from_name("110+BPM+Shuffle+Beat+-+Drum+Track")
        self.assertEqual(d3["bpm"], 110)
        self.assertTrue(d3["is_drum_loop"])

        # 2) Seed 1 library audio + upload 1 custom WAV backing track
        conn = get_conn(self.db_path)
        conn.execute("INSERT INTO courses (id, slug, title) VALUES (4, 'blues', 'Blues Curso')")
        conn.execute(
            "INSERT INTO media_files (id, course_id, module_name, display_name, filename, ext, media_type, full_path, rel_path) VALUES (41, 4, 'Mod', 'BT+(E)', 'bt_e.mp3', '.mp3', 'audio', ?, 'bt_e.mp3')",
            (os.path.join(self.tmp.name, "bt_e.mp3"),),
        )
        conn.commit()
        conn.close()

        fake_wav = b"RIFF$\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00D\xac\x00\x00\x88X\x01\x00\x02\x00\x10\x00data\x00\x00\x00\x00"
        up = save_user_backing_track(
            title="Jam F# Dorian 104 BPM",
            filename="jam_fsharp_dorian.wav",
            raw_bytes=fake_wav,
            source="upload",
            db_path=self.db_path,
            storage_dir=self.tmp.name,
        )
        self.assertTrue(up["ok"])
        self.assertEqual(up["track"]["root_pc"], 6)
        self.assertEqual(up["track"]["scale_id"], "dorian")
        self.assertEqual(up["track"]["bpm"], 104)
        self.assertTrue(os.path.isfile(up["track"]["full_path"]))

        # 3) Update favorite + A-B loop metadata on library track
        meta = update_backing_track_meta(
            "media:41",
            root_pc=4,
            scale_id="blues_minor",
            favorite=True,
            loop_a=12.5,
            loop_b=28.0,
            db_path=self.db_path,
        )
        self.assertTrue(meta["ok"])

        listed = list_backing_tracks(db_path=self.db_path)
        self.assertEqual(listed["counts"]["total"], 2)
        self.assertEqual(listed["counts"]["uploads"], 1)
        self.assertEqual(listed["counts"]["favorites"], 1)
        # Favorite track sorted first!
        self.assertEqual(listed["tracks"][0]["track_key"], "media:41")
        self.assertEqual(listed["tracks"][0]["loop_a"], 12.5)
        self.assertEqual(listed["tracks"][0]["loop_b"], 28.0)

        # 4) Delete uploaded track removes DB row & disk file
        fp_up = up["track"]["full_path"]
        delete_user_backing_track(up["track"]["id"], db_path=self.db_path)
        self.assertFalse(os.path.exists(fp_up))
        self.assertEqual(list_backing_tracks(db_path=self.db_path)["counts"]["uploads"], 0)

        # 5) Live HTTP upload + list verification via base64
        class TestHandler(AtelierHandler):
            db_path = self.db_path

        srv = ThreadingHTTPServer(("127.0.0.1", 0), TestHandler)
        port = srv.server_address[1]
        th = threading.Thread(target=srv.serve_forever, daemon=True)
        th.start()
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        try:
            req_up = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/backing-tracks/upload",
                data=json.dumps({
                    "title": "Loop Am 96 BPM",
                    "filename": "loop_am.wav",
                    "audio_base64": base64.b64encode(fake_wav).decode("ascii"),
                    "source": "looper",
                    "root_pc": 9,
                    "scale_id": "dorian",
                    "bpm": 96,
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(req_up) as r:
                res_up = json.loads(r.read().decode("utf-8"))
                self.assertTrue(res_up["ok"])
                created_id = res_up["track"]["id"]
                created_fp = res_up["track"]["full_path"]

            with opener.open(f"http://127.0.0.1:{port}/api/backing-tracks?kind=uploads") as r:
                res_list = json.loads(r.read().decode("utf-8"))
                self.assertTrue(res_list["ok"])
                self.assertEqual(len(res_list["tracks"]), 1)
                self.assertEqual(res_list["tracks"][0]["source"], "looper")

            # Clean up uploaded test file from USER_BT_DIR
            delete_user_backing_track(created_id, db_path=self.db_path)
            self.assertFalse(os.path.exists(created_fp))
        finally:
            srv.shutdown()
            srv.server_close()

    def test_v22_sync_folders_includes_estudos_musica_and_crud(self):
        folders = list_sync_folders(self.db_path)
        paths = [f["path"] for f in folders]
        self.assertIn(r"G:\Meu Drive\Estudos Música", paths)

        added = add_sync_folder("Pasta Extra Teste", self.tmp.name, "local", db_path=self.db_path)
        self.assertTrue(added["ok"])
        self.assertTrue(added["exists"])
        match = [f for f in added["folders"] if f["path"] == self.tmp.name]
        self.assertEqual(len(match), 1)

        deleted = delete_sync_folder(match[0]["id"], db_path=self.db_path)
        self.assertTrue(deleted["ok"])
        self.assertFalse(any(f["path"] == self.tmp.name for f in deleted["folders"]))

    def test_v22_audio_dsp_key_scale_and_waveform_detection(self):
        # Synthesize a rich 4-second A Minor chord progression (Am -> F -> Dm -> Em) at 11025 Hz
        sr = 11025
        t = np.arange(sr * 4, dtype=np.float32) / sr
        pcm = np.zeros_like(t)
        # Bass anchor A2 (110Hz) + E3 (164.8Hz) + Am triad A3 (220Hz), C4 (261.6Hz), E4 (329.6Hz) + D4/F4/G4 diatonic movement
        chords = [
            (0.0, 1.5, [110.0, 220.0, 261.63, 329.63]),   # Am
            (1.5, 2.3, [87.31, 174.61, 220.0, 261.63]),   # F
            (2.3, 3.1, [146.83, 220.0, 293.66, 349.23]),  # Dm
            (3.1, 4.0, [110.0, 164.81, 220.0, 329.63]),   # Am
        ]
        for s0, s1, freqs in chords:
            mask = (t >= s0) & (t < s1)
            for idx, fr in enumerate(freqs):
                amp = 0.35 if idx == 0 else 0.18
                pcm[mask] += amp * np.sin(2.0 * np.pi * fr * t[mask])

        res = analyze_pcm_key_and_bpm(pcm, sample_rate=sr)
        self.assertTrue(res["ok"])
        self.assertEqual(res["root_pc"], 9)  # A!
        self.assertIn(res["scale_id"], ("minor", "dorian", "harmonic_minor"))
        self.assertEqual(len(res["waveform"]), 76)
        self.assertGreaterEqual(len(res["candidates"]), 3)
        # v2.3: Viterbi chord timeline + chord stats + progressions!
        self.assertGreaterEqual(len(res["chords"]), 2)
        detected_chords = [c["chord"] for c in res["chords"]]
        self.assertIn("Am", detected_chords)
        self.assertTrue(all("notes" in c and "roman" in c for c in res["chords"]))
        self.assertGreaterEqual(len(res["chord_stats"]), 1)

    def test_v24_conservatory_profile_cof_rotation_srs_and_auto_advance(self):
        from backend.curriculum_curator import (
            complete_guided_block,
            get_or_create_today_session,
            list_curriculum_with_assets,
            save_student_profile,
        )

        # Seed a low-score Maestro take (<85%) to verify Spaced Repetition (SRS) pull-back!
        save_performance_take(
            item_key="synner_lesson:b4_1",
            title="Escala Maior — Teste SRS",
            category="lesson",
            bpm=75,
            overall_score=64,
            grade="C",
            pitch_score=95,
            timing_score=50,
            avg_offset_ms=32.0,
            tendency="drag",
            weakest_bar=1,
            db_path=self.db_path,
        )

        conn = get_conn(self.db_path)
        try:
            # 1) Save Diagnostic Profile (triads=unknown -> should place on Stage 2, 20 min split [5,5,4,6])
            prof = save_student_profile(
                conn,
                pillars={
                    "fretboard": "mastered",
                    "triads": "unknown",
                    "rhythm": "basic",
                    "technique": "basic",
                    "theory": "basic",
                    "ear": "basic",
                },
                primary_style="rock_metal",
                secondary_styles=["blues", "jazz", "country"],
                daily_minutes=20,
            )
            self.assertTrue(prof["onboarding_completed"])
            self.assertEqual(prof["current_stage_id"], 2)
            self.assertEqual(prof["daily_minutes"], 20)

            # 2) Verify Today's Guided Session #1: 4 blocks [5,5,4,6], CoF key #1 (A=9), SRS active!
            s1 = get_or_create_today_session(conn)
            self.assertEqual(s1["session_number"], 1)
            self.assertEqual(s1["root_pc"], 9)  # A (1st in Circle of Fifths)
            self.assertEqual([b["minutes"] for b in s1["blocks"]], [5, 5, 4, 6])
            self.assertIsNotNone(s1["srs_review"])
            self.assertTrue(s1["blocks"][0]["is_srs"])

            # 3) Complete all 4 blocks -> auto-advances to Session #2 & rotates key to E (4)!
            for blk in s1["blocks"][:-1]:
                r = complete_guided_block(conn, 1, blk["id"], True)
                self.assertTrue(r["ok"])
                self.assertFalse(r["advanced"])
            final = complete_guided_block(conn, 1, s1["blocks"][-1]["id"], True)
            self.assertTrue(final["ok"])
            self.assertTrue(final["advanced"])
            self.assertEqual(final["session"]["session_number"], 2)
            self.assertEqual(final["session"]["root_pc"], 4)  # E (next in Circle of Fifths!)

            # 4) Verify 10 stages returned by curriculum API
            stages = list_curriculum_with_assets(conn)
            self.assertEqual(len(stages), 10)

            # 5) Verify SRS beginner filter on Stage 6 (Rock & Metal): MUST ignore beginner synner_lesson:b4_1!
            prof_adv = save_student_profile(
                conn,
                pillars={
                    "fretboard": "mastered",
                    "triads": "mastered",
                    "rhythm": "mastered",
                    "technique": "mastered",
                    "theory": "mastered",
                    "ear": "basic",
                },
                primary_style="rock_metal",
                secondary_styles=["blues", "jazz", "country"],
                daily_minutes=40,
            )
            self.assertEqual(prof_adv["current_stage_id"], 6)
            s_adv = get_or_create_today_session(conn)
            self.assertIsNone(s_adv["srs_review"])  # Beginner b4_1 take filtered out on Stage 6!
            self.assertTrue(s_adv["blocks"][1]["action_payload"]["enable_drone"])
            self.assertEqual(s_adv["blocks"][2]["action_payload"]["arp_qualities"], ["m", "dim", "dim7"])
        finally:
            conn.close()

        # 6) Verify unified 6-Pillar Conservatory Radar in dashboard telemetry
        telem = get_dashboard_telemetry(db_path=self.db_path)
        self.assertEqual(set(telem["conservatory_radar"].keys()), {
            "fretboard", "triads", "rhythm", "technique", "theory", "ear",
        })
        self.assertGreater(telem["conservatory_radar"]["fretboard"], telem["conservatory_radar"]["ear"])

    def test_curator_excludes_lick_library_and_includes_roger_franco(self):
        from backend.curriculum_curator import (
            curate_archive_links_for_stages,
            init_conservatory_schema,
            is_excluded_course,
        )

        self.assertTrue(is_excluded_course("Lick Library - Jam with Joe Bonamassa", "local-lick-library-jam-with-joe-bonamassa"))
        self.assertTrue(is_excluded_course("Lick Library - Jeff Beck", "local-lick-library-jeff-beck"))
        self.assertFalse(is_excluded_course("Extreme Guitar - Roger Franco", "local-extreme-guitar-roger-franco"))

        conn = get_conn(self.db_path)
        try:
            init_conservatory_schema(conn)
            conn.execute(
                "INSERT INTO courses (id, slug, title, source_type, video_count, pdf_count, gp_count) VALUES (101, 'local-extreme-guitar-roger-franco', 'Extreme Guitar - Roger Franco', 'local', 67, 93, 97)"
            )
            conn.execute(
                "INSERT INTO courses (id, slug, title, source_type, video_count) VALUES (102, 'local-lick-library-jam-with-joe-bonamassa', 'Lick Library - Jam with Joe Bonamassa', 'local', 20)"
            )
            conn.execute(
                "INSERT INTO courses (id, slug, title, source_type, video_count) VALUES (103, 'local-lick-library-jeff-beck', 'Lick Library - Jeff Beck', 'local', 15)"
            )
            conn.commit()

            curate_archive_links_for_stages(conn, force=True)
            links = [dict(r) for r in conn.execute("SELECT stage_id, course_slug, course_title FROM stage_asset_links").fetchall()]
            slugs = [l["course_slug"] for l in links]
            self.assertIn("local-extreme-guitar-roger-franco", slugs)
            self.assertNotIn("local-lick-library-jam-with-joe-bonamassa", slugs)
            self.assertNotIn("local-lick-library-jeff-beck", slugs)
        finally:
            conn.close()

    def test_v30_active_error_log_and_daily_challenge_streak(self):
        from backend.database import (
            log_fretboard_error,
            list_fretboard_errors,
            resolve_fretboard_errors,
            submit_daily_challenge_run,
            get_daily_challenge_status,
        )

        # Log 2 misses on F# (pc=6) 4th string + 1 miss on Bb (pc=10)
        log_fretboard_error("notes", "F# na 4ª (D)", 6, played_pc=5, string_idx=3, fret=4, input_source="guitar", db_path=self.db_path)
        log_fretboard_error("notes", "F# na 4ª (D)", 6, played_pc=7, string_idx=3, fret=4, input_source="click", db_path=self.db_path)
        log_fretboard_error("intervals", "b7 de C (Bb)", 10, played_pc=11, string_idx=None, fret=None, input_source="click", db_path=self.db_path)

        res = list_fretboard_errors(db_path=self.db_path)
        self.assertEqual(len(res["errors"]), 3)
        self.assertEqual(res["weak_spots"][0]["expected_pc"], 6)
        self.assertEqual(res["weak_spots"][0]["miss_count"], 2)

        resolve_fretboard_errors(expected_pc=6, string_idx=3, db_path=self.db_path)
        res2 = list_fretboard_errors(db_path=self.db_path)
        self.assertEqual(len(res2["errors"]), 1)

        # Daily Challenge 3-day consecutive streak calculation
        submit_daily_challenge_run("2026-11-22", score=4, total=5, duration_sec=85, db_path=self.db_path)
        submit_daily_challenge_run("2026-11-23", score=5, total=5, duration_sec=70, db_path=self.db_path)
        st = submit_daily_challenge_run("2026-11-24", score=5, total=5, duration_sec=64, db_path=self.db_path)
        self.assertTrue(st["completed_today"])
        self.assertEqual(st["current_streak"], 3)
        self.assertEqual(st["best_streak"], 3)
        st_check = get_daily_challenge_status("2026-11-24", db_path=self.db_path)
        self.assertEqual(st_check["today_run"]["score"], 5)

    def test_sprint1_stage_exam_3_gates_diary_and_repertoire_projects(self):
        import base64
        from backend.database import (
            get_stage_exam_status,
            record_stage_exam_gate,
            save_evolution_diary_take,
            list_evolution_diary_takes,
            delete_evolution_diary_take,
            create_repertoire_project,
            log_repertoire_set,
            list_repertoire_projects,
        )
        from backend.curriculum_curator import get_student_profile

        # 1) Stage 1 Exam: Gate 1 passes (85%), preserves across calls, does NOT promote yet
        g1 = record_stage_exam_gate(1, 1, {"quiz_pct": 85}, db_path=self.db_path)
        self.assertEqual(g1["attempt"]["gate1_passed"], 1)
        self.assertFalse(g1["promoted_now"])

        # Gate 2 fails first (82% < 90%), then passes (92%, 18ms, 90 BPM) while keeping Gate 1 passed!
        g2_fail = record_stage_exam_gate(1, 2, {"pitch_pct": 82, "spread_ms": 20, "bpm": 90}, db_path=self.db_path)
        self.assertEqual(g2_fail["attempt"]["gate2_passed"], 0)
        self.assertEqual(g2_fail["attempt"]["gate1_passed"], 1)
        g2_ok = record_stage_exam_gate(1, 2, {"pitch_pct": 92, "spread_ms": 18, "bpm": 90}, db_path=self.db_path)
        self.assertEqual(g2_ok["attempt"]["gate2_passed"], 1)
        self.assertFalse(g2_ok["promoted_now"])

        # 2) Evolution Diary saves audio file & passes Gate 3 -> auto-promotes Stage 1 -> Stage 2!
        diary_dir = os.path.join(os.path.dirname(self.db_path), "diary")
        b64 = base64.b64encode(b"RIFF_FAKE_WEBM_AUDIO_BYTES_12345").decode("ascii")
        saved = save_evolution_diary_take(
            label="Dia 1 — Prova S01",
            audio_b64=b64,
            stage_id=1,
            bpm=90,
            duration_sec=35,
            db_path=self.db_path,
            diary_dir=diary_dir,
        )
        self.assertTrue(saved["ok"])
        take_id = saved["take"]["id"]
        listed = list_evolution_diary_takes(stage_id=1, db_path=self.db_path)
        self.assertEqual(len(listed["takes"]), 1)

        g3 = record_stage_exam_gate(1, 3, {"type": "audio_diary", "diary_id": take_id, "score": 100}, db_path=self.db_path)
        self.assertTrue(g3["promoted_now"])
        self.assertEqual(g3["attempt"]["promoted"], 1)
        conn = get_conn(self.db_path)
        prof = get_student_profile(conn)
        conn.close()
        self.assertEqual(prof["current_stage_id"], 2)

        delete_evolution_diary_take(take_id, db_path=self.db_path, diary_dir=diary_dir)
        self.assertEqual(len(list_evolution_diary_takes(stage_id=1, db_path=self.db_path)["takes"]), 0)

        # 3) Repertoire Projects (Gym-style sections + sets/BPM clean log)
        created = create_repertoire_project(
            title="Hold The Line",
            artist="Toto",
            source_type="backing_track",
            source_ref="user:1",
            target_bpm=120,
            db_path=self.db_path,
        )
        self.assertTrue(created["ok"])
        pid = created["project_id"]
        sec_id = created["projects"][0]["sections"][1]["id"]
        after_log = log_repertoire_set(pid, sec_id, bpm_clean=108, speed_pct=90, sets_count=3, db_path=self.db_path)
        proj = after_log["projects"][0]
        self.assertEqual(proj["current_clean_bpm"], 108)
        self.assertEqual(proj["sections"][1]["best_clean_bpm"], 108)
        self.assertEqual(proj["sections"][1]["sets_completed"], 3)
        self.assertEqual(len(list_repertoire_projects(db_path=self.db_path)["projects"]), 1)

    def test_sprint2_stems_cache_and_di_bridge_config(self):
        from backend.stem_separator import safe_stem_key, get_stem_status, MODEL_STEM_NAMES
        from backend.audio_di_bridge import save_di_config, get_di_config, list_audio_di_devices

        # 1) Stems cache miss -> then simulated 6-stem htdemucs_6s cache hit!
        stems_dir = os.path.join(os.path.dirname(self.db_path), "stems")
        st0 = get_stem_status("user:99", "htdemucs_6s", stems_dir=stems_dir)
        self.assertEqual(st0["status"], "idle")
        self.assertFalse(st0["cached"])

        skey = safe_stem_key("user:99", "htdemucs_6s")
        cdir = os.path.join(stems_dir, skey)
        os.makedirs(cdir, exist_ok=True)
        for nm in MODEL_STEM_NAMES["htdemucs_6s"]:
            with open(os.path.join(cdir, f"{nm}.mp3"), "wb") as f:
                f.write(b"ID3_FAKE_MP3")

        st1 = get_stem_status("user:99", "htdemucs_6s", stems_dir=stems_dir)
        self.assertEqual(st1["status"], "done")
        self.assertTrue(st1["cached"])
        self.assertEqual(len(st1["stems"]), 6)
        self.assertIn("guitar", [s["id"] for s in st1["stems"]])
        self.assertIn("piano", [s["id"] for s in st1["stems"]])

        # 2) Audio DI Bridge config persistence & device enumeration
        save_di_config(device_id=4, channel=3, enabled=True, db_path=self.db_path)
        cfg = get_di_config(db_path=self.db_path)
        self.assertEqual(cfg["device_id"], 4)
        self.assertEqual(cfg["channel"], 3)
        self.assertTrue(cfg["enabled"])
        devs = list_audio_di_devices(db_path=self.db_path)
        self.assertTrue(devs["ok"])

    def test_v4_database_backup_and_status(self):
        import sqlite3
        from backend.database import backup_database
        from backend.server import SERVER_VERSION

        self.assertEqual(SERVER_VERSION, "4.0.0")
        bdir = os.path.join(os.path.dirname(self.db_path), "backups")
        res = backup_database(db_path=self.db_path, backups_dir=bdir)
        self.assertTrue(res["ok"])
        self.assertTrue(os.path.isfile(res["path"]))
        self.assertGreater(res["size_kb"], 0)
        self.assertEqual(res["total_backups"], 1)

        # Verify backed-up database is valid SQLite and readable
        con = sqlite3.connect(res["path"])
        tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
        con.close()
        self.assertIn("courses", tables)
        self.assertIn("performance_takes", tables)

    def test_v4_phase2_technique_family_and_metrics(self):
        import urllib.request
        from backend.database import save_performance_take, get_technique_metrics, infer_technique_family

        self.assertEqual(infer_technique_family("tech:spider_1234", "Spider Horizontal"), "spider")
        self.assertEqual(infer_technique_family("custom:metal", "Palm Mute Gallop Riff"), "rhythm_riff")
        self.assertEqual(infer_technique_family("custom:x", "Anything", "tapping"), "tapping")

        # Save explicit + inferred takes
        t1 = save_performance_take(
            item_key="tech:spider_1234:pc9",
            title="Spider 1-2-3-4",
            bpm=96,
            overall_score=91,
            pitch_score=94,
            timing_score=89,
            avg_offset_ms=-4.5,
            technique_family="spider",
            db_path=self.db_path,
        )
        self.assertEqual(t1["technique_family"], "spider")

        t2 = save_performance_take(
            item_key="etude:sweep_am",
            title="Arpejo Sweep Am 5 Cordas",
            bpm=108,
            overall_score=78,
            pitch_score=84,
            timing_score=72,
            avg_offset_ms=-18.2,
            db_path=self.db_path,
        )
        self.assertEqual(t2["technique_family"], "sweep_arpeggio")

        metrics = get_technique_metrics(db_path=self.db_path)
        self.assertTrue(metrics["ok"])
        self.assertEqual(len(metrics["families"]), 8)
        self.assertEqual(metrics["summary"]["total_takes"], 2)
        self.assertEqual(metrics["summary"]["clean_record_bpm"], 96)

        spider = next(f for f in metrics["families"] if f["id"] == "spider")
        self.assertEqual(spider["clean_max_bpm"], 96)
        self.assertEqual(spider["tier"], "Prata")
        self.assertEqual(len(spider["history"]), 1)

        sweep = next(f for f in metrics["families"] if f["id"] == "sweep_arpeggio")
        self.assertEqual(sweep["clean_max_bpm"], 0)
        self.assertEqual(sweep["tendency"], "rush")
        self.assertTrue(len(metrics["bottlenecks"]) >= 1)
        self.assertEqual(metrics["bottlenecks"][0]["id"], "sweep_arpeggio")

        # Live HTTP check against test server port from existing test pattern if desired via _start_test_server
        class MetricsTestHandler(AtelierHandler):
            db_path = self.db_path

        srv = ThreadingHTTPServer(("127.0.0.1", 0), MetricsTestHandler)
        port = srv.server_address[1]
        th = threading.Thread(target=srv.serve_forever, daemon=True)
        th.start()
        try:
            opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            with opener.open(f"http://127.0.0.1:{port}/api/metrics/technique") as resp:
                res = json.loads(resp.read().decode("utf-8"))
            self.assertTrue(res["ok"])
            self.assertEqual(len(res["families"]), 8)
            self.assertEqual(res["summary"]["total_takes"], 2)
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    unittest.main()
