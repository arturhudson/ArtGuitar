@echo off
title ArtGuitar
cd /d "%~dp0"

echo ============================================================
echo   ARTGUITAR v4.0.0 — Iniciando Servidor Local (Porta 8766)
echo ============================================================

powershell -NoProfile -Command "try { $r = Invoke-RestMethod http://127.0.0.1:8766/api/status -TimeoutSec 2; if ($r.version -eq '4.0.0') { exit 0 } else { try { Invoke-RestMethod -Method Post http://127.0.0.1:8766/api/admin/shutdown -TimeoutSec 1 } catch {}; exit 1 } } catch { exit 1 }"
if %errorlevel%==0 (
  echo Servidor v4.0.0 ja ativo em http://127.0.0.1:8766
) else (
  start "ArtGuitarServer" /min python -m backend.server 8766
  timeout /t 2 /nobreak >nul
)

if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
  start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app=http://127.0.0.1:8766 --window-size=1480,920
  exit /b 0
)
if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
  start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=http://127.0.0.1:8766 --window-size=1480,920
  exit /b 0
)

start "" "http://127.0.0.1:8766"
exit /b 0
