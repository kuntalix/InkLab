"""Optional real-browser checks for the v4 study workspace. Uses disposable notebooks."""
import os
import pathlib
import subprocess
import sys
import shutil
import tempfile
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    app = subprocess.Popen([sys.executable, 'app.py', '--port', '18789', '--no-share', '--no-browser'], cwd=ROOT,
                           env=dict(os.environ, INKLAB_DATA=tmp), stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        assert b'InkLab is running at' in app.stdout.readline()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or shutil.which('chromium') or pw.chromium.executable_path)
            page = browser.new_page(viewport={'width':1440,'height':900})
            errors = []
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto('http://127.0.0.1:18789')
            page.wait_for_selector('.reader-cell')
            page.locator('#timerStart').click()
            page.locator('#timerStart').get_by_text('Pause').wait_for()
            page.locator('#timerStart').click()
            page.locator('#templatesBtn').click()
            page.locator('#dialogBody').get_by_text('Python dictionaries',exact=True).click()
            page.wait_for_function("book?.title==='Python dictionaries' && !dirty")
            page.locator('#cardsBtn').click()
            dialog = page.locator('#dialogBody')
            dialog.get_by_role('button',name='Review due (2)').click()
            dialog.get_by_role('button',name='Show answer').click()
            dialog.get_by_role('button',name='Good').click()
            page.locator('#closeAdvanced').click()
            page.locator('#plannerBtn').click()
            dialog.get_by_role('button',name='Add exam').click()
            dialog.get_by_label('Task title').fill('Midterm')
            dialog.get_by_role('button',name='Add task').click()
            dialog.get_by_text('Midterm',exact=True).wait_for()
            page.locator('#closeAdvanced').click()
            page.locator('#plotBtn').click()
            dialog.get_by_label('First function').fill('sin(x)')
            dialog.get_by_label('First function').press('Tab')
            dialog.get_by_role('button',name='Insert graph').click()
            page.wait_for_function("book.cells.at(-1).plot?.a==='sin(x)' && !dirty")
            page.reload()
            page.wait_for_selector('.reader-cell')
            assert page.evaluate("book.tasks.at(-1).text==='Midterm' && book.cards[0].interval===2")
            for width in (1440,1280,1024,768,390):
                page.set_viewport_size({'width':width,'height':800})
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
            page.locator('#sidebarToggle').click()
            page.locator('#settingsBtn').click()
            dialog.get_by_text('Coding',exact=True).click()
            dialog.get_by_label('Inline code size').fill('16')
            dialog.get_by_label('Inline code size').press('Tab')
            dialog.get_by_role('button',name='Done', exact=True).click()
            assert page.evaluate("StudyCore.prefs.codeSize===16")
            assert not errors,errors
            browser.close()
    finally:
        app.terminate()
        app.wait()
