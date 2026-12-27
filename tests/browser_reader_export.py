"""Revision reader, theme persistence, document exports, local execution and file saving."""
import os,sys,pathlib,tempfile,subprocess,time,urllib.request,shutil,json
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
    proc=subprocess.Popen([sys.executable,'app.py','--port','18839','--no-share','--no-browser'],cwd=ROOT,env={**os.environ,'INKLAB_DATA':folder},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        url='http://127.0.0.1:18839'
        for _ in range(100):
            try:urllib.request.urlopen(url);break
            except Exception:time.sleep(.1)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or shutil.which('chromium') or pw.chromium.executable_path,headless=True,args=['--no-sandbox'])
            p=browser.new_page(viewport={'width':1440,'height':950},accept_downloads=True);errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(url);p.wait_for_selector('.reader-cell')
            assert p.locator('#readerToggle').inner_text()=='✎ Edit notebook'
            p.locator('#newNotebook').click();p.wait_for_function("book.title==='Untitled notebook' && !dirty")
            assert not p.locator('body').evaluate("b=>b.classList.contains('document-view')")
            p.locator('#titleInput').fill('Revision & export')
            p.locator('[data-add="text"][data-style="typed"]').first.click()
            p.locator('.rich-note').fill('Binary search notes')
            p.locator('[data-add="code"]').first.click()
            p.locator('.code-input').fill('value = 41\nprint(value + 1)')
            p.locator('[data-add="draw"]').first.click()
            p.locator('#readerToggle').click()
            p.wait_for_selector('.reader-code')
            assert p.locator('.code-input').count()==0
            assert p.locator('.reader-note').inner_text()=='Binary search notes'
            code=p.locator('.reader-code').first
            assert 'print(value + 1)' in code.inner_text()
            p.locator('.reader-code .kw').first.wait_for()
            # Run in read-only view, with the SAME output and Python kernel pipeline.
            p.locator('.reader-cell').filter(has=p.locator('[data-run]')).first.locator('[data-run]').click()
            p.wait_for_function("book.cells.find(c=>c.type==='code').output?.output.includes('42')")
            p.locator('.output').filter(has_text='42').first.wait_for()
            p.locator('.reader-cell').filter(has=p.locator('[data-run]')).first.get_by_role('button',name='✎ Edit',exact=True).click()
            p.locator('.reader-editing .code-input').fill('print(value + 2)')
            p.locator('.reader-editing').get_by_role('button',name='✓ Done',exact=True).click()
            assert p.locator('.code-input').count()==0
            p.locator('[data-run]').first.click()
            p.wait_for_function("book.cells.find(c=>c.type==='code').output?.output.includes('43')")
            p.locator('.reader-cell').first.get_by_role('button',name='✎ Edit',exact=True).click()
            p.locator('.reader-editing .rich-note').fill('Updated binary search notes')
            p.locator('.reader-editing').get_by_role('button',name='✓ Done',exact=True).click()
            p.wait_for_function("!dirty")
            p.locator('#themeBtn').click();p.wait_for_function("!dirty && book.theme==='dark'")
            saved=list(pathlib.Path(folder).glob('Revision & export.json'))[0]
            assert json.loads(saved.read_text())['theme']=='dark'
            p.reload();p.wait_for_selector('.reader-cell')
            assert p.locator('body').evaluate("b=>b.classList.contains('dark')")
            assert p.locator('.reader-note').inner_text()=='Updated binary search notes'
            assert '43' in p.locator('.output').inner_text()
            # Export in both themes, print render and output toggle.
            dark=p.evaluate("exportHtml()");light=p.evaluate("exportHtml({theme:'light',outputs:false})")
            assert 'data-theme="dark"' in dark and '#111827' in dark and 'OUTPUT · ok' in dark
            assert 'data-theme="light"' in light and 'OUTPUT · ok' not in light
            assert 'Updated binary search notes' in dark
            out=browser.new_page(viewport={'width':960,'height':900})
            out.set_content(dark);assert out.locator('html').get_attribute('data-theme')=='dark'
            assert out.locator('body').evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(27, 36, 52)'
            pdf=out.pdf(print_background=True,prefer_css_page_size=True)
            assert pdf.startswith(b'%PDF')
            if os.environ.get('INKLAB_CAPTURE'):
                out.screenshot(path=os.environ['INKLAB_CAPTURE']+'-export.png')
                pathlib.Path(os.environ['INKLAB_CAPTURE']+'-dark.pdf').write_bytes(pdf)
            out.set_content(light);assert out.locator('body').evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(255, 255, 255)'
            lightpdf=out.pdf(print_background=True,prefer_css_page_size=True)
            assert lightpdf.startswith(b'%PDF')
            out.close()
            p.locator('#saveAsBtn').click();p.locator('#saveAsHtml').click()
            assert p.get_by_label('Export theme').input_value()=='current'
            p.get_by_label('Export theme').select_option('light')
            with p.expect_popup() as event:p.get_by_role('button',name='Preview document',exact=True).click()
            preview=event.value;preview.wait_for_function("document.documentElement.dataset.theme==='light'")
            assert preview.locator('h1').inner_text()=='Revision & export'
            preview.close();p.locator('#closeAdvanced').click()
            md=p.evaluate("exportMarkdown()");assert 'Updated binary search notes' in md and 'print(value + 2)' in md and 'theme: dark' in md
            ipynb=p.evaluate("JSON.parse(exportJupyter())");assert ipynb['metadata']['inklab']['theme']=='dark'
            py=next(c for c in ipynb['cells'] if c['cell_type']=='code');assert py['source']=='print(value + 2)' and '43' in py['outputs'][0]['text']
            # Real Download action in the format dialog.
            p.locator('#saveAsBtn').click();p.locator('#saveAsMd').click()
            p.get_by_role('textbox',name='Export filename').fill('Study notes')
            with p.expect_download() as event:p.get_by_role('button',name='Download',exact=True).click()
            download=event.value;assert download.suggested_filename=='Study notes.md'
            assert 'Updated binary search notes' in pathlib.Path(download.path()).read_text()
            p.locator('#closeAdvanced').click()
            p.locator('#themeBtn').click();p.wait_for_function("!dirty && book.theme==='light'")
            p.reload();p.wait_for_selector('.reader-cell')
            assert not p.locator('body').evaluate("b=>b.classList.contains('dark')")
            if os.environ.get('INKLAB_CAPTURE'):p.screenshot(path=os.environ['INKLAB_CAPTURE']+'-reader.png',full_page=True)
            p.locator('#readerToggle').click();p.wait_for_selector('.rich-note')
            if os.environ.get('INKLAB_CAPTURE'):p.screenshot(path=os.environ['INKLAB_CAPTURE']+'-editor.png',full_page=True)
            # Live interactive input also works without opening the editor.
            p.locator('#readerToggle').click()
            p.locator('.reader-type-code').get_by_role('button',name='✎ Edit',exact=True).click()
            p.locator('.reader-editing .code-input').fill('name = input("Name: ")\nprint("Hello", name)')
            p.locator('.reader-editing').get_by_role('button',name='✓ Done',exact=True).click()
            p.locator('[data-run]').first.click()
            p.locator('.live-input').wait_for()
            p.wait_for_function("document.querySelector('.live-status')?.textContent.includes('Waiting for input')")
            p.locator('.live-input').fill('Student');p.locator('.live-input').press('Enter')
            p.wait_for_function("book.cells.find(c=>c.type==='code').output?.output.includes('Hello Student')")
            assert not errors,errors
            print('Revision reader, inline editing, persistent Python kernel, theme save/reopen, HTML/PDF render, Markdown/Jupyter outputs, format dialog download all passed.')
            browser.close()
    finally:
        proc.terminate();proc.wait()
