@echo off
title ArtGuitar — Compartilhar Link HTTPS Temporario
cd /d "%~dp0"
echo ====================================================================
echo   ARTGUITAR — GERANDO LINK HTTPS TEMPORARIO (CLOUDFLARE TUNNEL)
echo ====================================================================
echo.
echo   Certifique-se de que o ArtGuitar esteja aberto em 127.0.0.1:8766.
echo   Copie o link https://....trycloudflare.com abaixo e mande no WhatsApp!
echo   Para encerrar o compartilhamento, basta fechar esta janela.
echo.
"%~dp0tools\cloudflared.exe" tunnel --url http://127.0.0.1:8766
pause
