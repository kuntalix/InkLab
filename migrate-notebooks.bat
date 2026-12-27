@echo off
setlocal
cd /d "%~dp0"
echo Choose the notebooks folder from the previous version.
set "INK_PY=%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
if exist "%INK_PY%" (
    "%INK_PY%" migrate_notebooks.py
) else (
    where py >nul 2>nul
    if errorlevel 1 (
        python migrate_notebooks.py
    ) else (
        py -3 migrate_notebooks.py
    )
)
pause
