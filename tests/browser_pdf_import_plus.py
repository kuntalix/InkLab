"""Notebook PDF imports remain supported after retiring PDF Studio."""
import os,sys,tempfile,pathlib,subprocess,time,urllib.request,shutil
from playwright.sync_api import sync_playwright
import fitz
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
    root=pathlib.Path(folder);pdf=root/'Arrays.pdf'
    with fitz.open() as d:
        p=d.new_page(width=500,height=700);p.insert_text((80,100),'Array concepts',fontsize=26);d.save(pdf)
    proc=subprocess.Popen([sys.executable,'app.py','--port','18853','--no-share','--no-browser'],cwd=ROOT,env={**os.environ,'INKLAB_DATA':str(root/'notes')},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        url='http://127.0.0.1:18853'
        for _ in range(100):
            try:urllib.request.urlopen(url);break
            except Exception:time.sleep(.1)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or shutil.which('chromium') or pw.chromium.executable_path,headless=True,args=['--no-sandbox'])
            p=browser.new_page(viewport={'width':1440,'height':960});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:d.accept())
            p.goto(url);p.wait_for_selector('.reader-cell');p.locator('#newNotebook').click();p.wait_for_function("book.title==='Untitled notebook' && !dirty")
            p.locator('#pdfFile').set_input_files(str(pdf));p.get_by_role('button',name='Import pages').click();p.wait_for_function("book.cells.some(c=>c.pdfText?.includes('Array concepts'))")
            p.locator('#closeAdvanced').click();drawing=p.locator('.cell').first
            drawing.get_by_role('button',name='◐ Night page',exact=True).click()
            p.wait_for_function("book.cells[0].backgroundAppearance.mode==='night'")
            p.wait_for_function("document.querySelector('.diagram-canvas').getContext('2d').getImageData(10,10,1,1).data[0]<30")
            drawing.get_by_role('button',name='Unlock page image',exact=True).click()
            p.wait_for_function("!book.cells[0].background && book.cells[0].shapes[0].kind==='image'")
            assert p.evaluate("book.cells[0].shapes[0].appearance.mode==='night' && book.cells[0].pdfText.includes('Array concepts')")
            drawing.get_by_role('button',name='↶ Undo',exact=True).click();p.wait_for_function("!!book.cells[0].background && book.cells[0].shapes.length===0")
            drawing.get_by_role('button',name='↷ Redo',exact=True).click();p.wait_for_function("!book.cells[0].background && book.cells[0].shapes.length===1")
            # Insert a clickable rich-text cell link via toolbar.
            p.locator('[data-add=text][data-style=typed]').first.click();note=p.locator('.cell').nth(1)
            note.locator('.rich-note').fill('See PDF notes')
            note.get_by_role('button',name='🔗 Link',exact=True).click()
            p.get_by_label('Paste local cell link or web URL').fill(p.evaluate('cellAddress(book.cells[0])'))
            p.get_by_label('Display text',exact=True).fill('Jump to page')
            p.get_by_role('button',name='Insert link',exact=True).click()
            p.wait_for_function("book.cells[1].richHtml.includes('Jump to page') && book.cells[1].richHtml.includes('href=')")
            p.locator('#readerToggle').click();p.wait_for_selector('.reader-note')
            p.get_by_role('link',name='Jump to page',exact=True).click()
            p.wait_for_function("location.hash.includes(book.cells[0].id)")
            # Same-notebook links must be remapped on JSON import/duplication.
            assert p.evaluate("(()=>{const old=book.cells[0].id;const imported=validImport(book);return imported.cells[1].richHtml.includes('#cell='+imported.cells[0].id)&&!imported.cells[1].richHtml.includes(old)})()")
            assert not errors,errors
            print('PDF cell import, offline night pixel, editable page conversion, undo/redo, clickable rich text links and import remapping passed.')
            browser.close()
    finally:proc.terminate();proc.wait()
