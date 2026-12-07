"""
ArtGuitar v4.0 — Desktop App Launcher (Chrome/Edge App Mode, zero URL bar, zero console)
Starts backend.server on port 8766 silently if not already running, then opens
a clean desktop window pointing to http://127.0.0.1:8766.
"""
import os
import shutil
import subprocess
import sys
import time
import urllib.request
import webbrowser

APP_DIR = os.path.dirname(os.path.abspath(__file__))
URL = "http://127.0.0.1:8766"


def is_server_alive() -> bool:
    try:
        with urllib.request.urlopen(f"{URL}/api/status", timeout=0.8) as r:
            return r.status == 200
    except Exception:
        return False


def start_server_silently():
    py_exe = sys.executable
    if py_exe.lower().endswith("pythonw.exe"):
        pass
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    subprocess.Popen(
        [py_exe, "-m", "backend.server", "8766"],
        cwd=APP_DIR,
        creationflags=flags,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    deadline = time.time() + 12.0
    while time.time() < deadline:
        if is_server_alive():
            return True
        time.sleep(0.25)
    return False


def find_app_browser() -> str | None:
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LOCALAPPDATA%\BraveSoftware\Brave-Browser\Application\brave.exe"),
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return shutil.which("msedge") or shutil.which("chrome")


def main():
    if not is_server_alive():
        start_server_silently()

    browser = find_app_browser()
    if browser:
        profile_dir = os.path.join(APP_DIR, "data", "desktop_profile")
        os.makedirs(profile_dir, exist_ok=True)
        subprocess.Popen(
            [
                browser,
                f"--app={URL}",
                f"--user-data-dir={profile_dir}",
                "--window-size=1500,920",
                "--class=ArtGuitar",
            ],
            cwd=APP_DIR,
        )
    else:
        webbrowser.open(URL)


if __name__ == "__main__":
    main()
