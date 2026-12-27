"""Optional real-browser regression test; requires Playwright Chromium."""
import os, sys, pathlib, tempfile, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as data:
    p=subprocess.Popen([sys.executable,'app.py','--port','18794','--no-share','--no-browser'],cwd=ROOT,env={**os.environ,'INKLAB_DATA':data},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        url='http://127.0.0.1:18794'
        for _ in range(80):
            try:urllib.request.urlopen(url);break
            except Exception:time.sleep(.1)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or __import__('shutil').which('chromium') or pw.chromium.executable_path,headless=True,args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1440,'height':1000})
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.add_init_script("localStorage.setItem('inklab-open-view','editor')") # Regression tests exercise the full editor preference.
            page.goto(url);page.wait_for_selector('.cell')
            page.locator('#newNotebook').click();page.wait_for_function("document.querySelector('#titleInput').value==='Untitled notebook'")
            page.locator('#titleInput').fill('Coding test')
            page.locator('[data-add=code]').first.click()
            page.locator('.code-input').fill('name=input("Name: "); print(name)')
            page.locator('.code-input').press('Shift+Enter')
            page.wait_for_function("document.querySelector('.live-status')?.textContent.includes('Waiting for input')")
            assert page.locator('.code-input').count()==2
            page.locator('.live-input').fill('Student');page.locator('.live-input').press('Enter')
            page.wait_for_function("document.querySelector('.output-label .ok') && document.querySelector('.output pre').textContent.includes('Student')")
            page.locator('[data-language]').last.select_option('java')
            editor=page.locator('.code-input').last;editor.fill('sout')
            editor.press('Control+Space')
            assert page.locator('.completion-item').first.inner_text().find('sout')>=0
            editor.press('Tab');assert editor.input_value()=='System.out.println();'
            page.locator('#runtimeBtn').click()
            page.get_by_text('Optional Python libraries',exact=True).wait_for()
            assert page.locator('.runtime-card').count()>=10
            assert not errors,errors
            browser.close()
            print('Coding browser workflow passed')
    finally:p.terminate();p.wait()
