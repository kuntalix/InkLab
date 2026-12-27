@echo off
setlocal
cd /d "%~dp0"
echo Installing optional math and PDF packages. Internet access is required.
set "INK_PY=%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
if exist "%INK_PY%" (
    "%INK_PY%" -m pip install -r requirements-optional.txt
) else (
    where py >nul 2>nul
    if errorlevel 1 (
        python -m pip install -r requirements-optional.txt
    ) else (
        py -3 -m pip install -r requirements-optional.txt
    )
)
pause
