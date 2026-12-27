"""Optional real-browser regression test (requires Playwright Chromium)."""
import os, sys, pathlib, tempfile, subprocess, time, urllib.request, json
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as data:
    p=subprocess.Popen([sys.executable,'app.py','--port','18793','--no-share','--no-browser'],cwd=ROOT,env={**os.environ,'INKLAB_DATA':data},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        url='http://127.0.0.1:18793'
        for _ in range(80):
            try:urllib.request.urlopen(url);break
            except Exception:time.sleep(.1)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or __import__('shutil').which('chromium') or pw.chromium.executable_path,headless=True,args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1440,'height':1000})
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.add_init_script("localStorage.setItem('inklab-open-view','editor')") # Regression tests exercise the full editor preference.
            page.goto(url);page.wait_for_selector('.cell')
            assert page.locator('#dailyBtn').count()==0
            assert page.locator('#practiceBtn').count()==1
            page.locator('#newNotebook').click()
            page.wait_for_function("document.querySelector('#titleInput').value==='Untitled notebook'")
            page.locator('#titleInput').fill('Cell insertion test')
            page.locator('[data-add=code]').first.click()
            editor=page.locator('.code-input').first
            editor.fill('print(42)')
            page.locator('[data-add=text][data-style=typed]').first.click()
            page.locator('.rich-note').fill('Existing text')
            editor.press('Shift+Enter')
            assert page.locator('.code-input').count()==2
            assert page.locator('.code-input').nth(1).input_value()==''
            assert page.locator('.cell-kind').all_text_contents()==['01  /  CODE','02  /  CODE','03  /  TEXT']
            page.wait_for_function("document.querySelector('.output pre')?.textContent.includes('42')")
            assert page.locator('.code-input').nth(1).evaluate("e=>e===document.activeElement")
            page.locator('.code-input').nth(1).fill('print(43)')
            page.locator('.code-input').nth(1).press('Control+Enter')
            page.wait_for_function("Array.from(document.querySelectorAll('.output pre')).some(e=>e.textContent.includes('43'))")
            assert page.locator('.code-input').count()==2
            gap=page.locator('.cell-gap').first
            gap.hover();gap.get_by_role('button',name='＋ Drawing').click()
            assert page.locator('.cell-kind').all_text_contents()==['01  /  CODE','02  /  DRAWING','03  /  CODE','04  /  TEXT']
            assert page.locator('.rich-note').inner_text()=='Existing text'
            page.locator('.rich-note').press('Shift+Enter')
            assert page.locator('.code-input').count()==2
            page.wait_for_function("document.querySelector('#saveState').textContent.includes('Saved locally')")
            page.reload();page.wait_for_selector('.diagram-canvas')
            assert page.locator('.code-input').count()==2
            assert page.locator('.cell-gap').count()==3
            assert not errors,errors
            browser.close();print('Real browser cell insertion test passed')
    finally:p.terminate();p.wait()
