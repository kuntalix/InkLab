@echo off
setlocal
cd /d "%~dp0"
title InkLab 4.0
echo Starting InkLab. Leave this window open while studying.
echo To stop, save your notes and press Ctrl+C.
set "INK_PY=%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
if exist "%INK_PY%" (
    "%INK_PY%" app.py %*
) else (
    where py >nul 2>nul
    if errorlevel 1 (
        python app.py %*
    ) else (
        py -3 app.py %*
    )
)
if errorlevel 1 (
    echo.
    echo InkLab could not start. Check Python 3.9+ and close any older InkLab server.
    pause
)
