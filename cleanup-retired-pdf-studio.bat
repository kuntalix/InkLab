@echo off
cd /d "%~dp0"
echo Removing retired PDF Studio program files only.
echo Your notebooks, PDF library data and original PDF files will NOT be deleted.
for %%F in ("pdf_studio.py" "pdf_dialog.py" "setup-pdf.bat" "static\pdf-studio.js" "static\pdf-studio.css" "tests\test_pdf_studio.py" "tests\browser_pdf_studio.py") do (
  if exist %%F del /q %%F
)
echo Done. Run start.bat to open InkLab v4.0.
pause
