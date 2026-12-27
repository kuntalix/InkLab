"""Optional local real-browser smoke test; requires Playwright Chromium."""
import os, sys, pathlib, tempfile, subprocess, time, urllib.request, json, math
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as data:
    destination=pathlib.Path(data)/'Studio saved copy.json'
    launcher="import app,explorer,pathlib,os; explorer.native_choose=lambda *args: pathlib.Path(os.environ['INKLAB_TEST_PICKER']); app.main()"
    p=subprocess.Popen([sys.executable,'-c',launcher,'--port','18765','--share-port','18766','--no-browser'],cwd=ROOT,env={**os.environ,'INKLAB_DATA':data,'INKLAB_TEST_PICKER':str(destination)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        url='http://127.0.0.1:18765'
        for _ in range(60):
            try:urllib.request.urlopen(url);break
            except Exception:time.sleep(.1)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or __import__('shutil').which('chromium') or pw.chromium.executable_path,headless=True,args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1440,'height':1000});errors=[]
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.add_init_script("localStorage.setItem('inklab-open-view','editor')") # Regression tests exercise the full editor preference.
            page.goto(url);page.wait_for_selector('.cell');page.locator('#newNotebook').click()
            page.wait_for_function("document.querySelector('#titleInput').value==='Untitled notebook'")
            page.locator('#titleInput').fill('InkLab studio test')
            page.locator('[data-add=text][data-style=handwritten]').first.click()
            note=page.locator('.rich-note').last;note.fill('A handwritten note')
            note.evaluate("(e)=>{const r=document.createRange();r.selectNodeContents(e);const s=getSelection();s.removeAllRanges();s.addRange(r);e.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true}))}")
            page.locator('.format-toolbar').last.get_by_role('button',name='B',exact=True).click()
            page.wait_for_function("document.querySelector('.rich-note').innerHTML.match(/<b>|<strong>|font-weight/i)")
            page.locator('[data-add=draw]').first.click()
            canvas=page.locator('.diagram-canvas');page.locator('[data-tool=smart]').click();canvas.scroll_into_view_if_needed()
            b=canvas.bounding_box();scale=b['width']/1000;cx=b['x']+200*scale;cy=b['y']+125*scale;r=55*scale
            page.mouse.move(cx+r,cy);page.mouse.down()
            for i in range(1,65):page.mouse.move(cx+r*math.cos(2*math.pi*i/64),cy+r*math.sin(2*math.pi*i/64))
            page.mouse.up();page.get_by_text('Smart pen → circle.',exact=False).wait_for()
            page.locator('[data-tool=select]').click();page.locator('.diagram-label').fill('Edited circle');page.locator('.diagram-label').press('Tab')
            page.locator('.diagram-palette select').first.select_option('list');page.locator('.diagram-palette').get_by_role('button',name='＋ Insert').click()
            page.locator('[data-add=code]').first.click();editor=page.locator('.code-input');editor.fill('one\ntwo');editor.press('End');editor.press('Alt+Shift+ArrowDown');assert editor.input_value().count('two')==2
            original_id=page.evaluate('book.id');page.locator('#saveAsBtn').click();page.locator('#saveAsJson').click();page.wait_for_function("book.title==='Studio saved copy' && !document.querySelector('#advancedDialog').open")
            exported=json.loads(destination.read_text());assert exported['id']!=original_id
            assert exported['cells'][0]['richHtml']
            assert any(s['kind']=='circle' and s['label']=='Edited circle' for s in exported['cells'][1]['shapes'])
            assert any(s['kind']=='connector' for s in exported['cells'][1]['shapes'])
            assert not errors,errors
            browser.close();print('Studio real browser smoke test passed')
    finally:p.terminate();p.wait()
