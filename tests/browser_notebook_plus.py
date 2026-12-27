"""v3.4 notebook enhancements, real browser and saved JSON/HTML."""
import os,sys,pathlib,tempfile,subprocess,time,urllib.request,shutil,json
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
    root=pathlib.Path(folder);src=root/'Capture.png'
    im=Image.new('RGB',(420,220),'white');ImageDraw.Draw(im).rectangle((25,30,180,100),fill='black');im.save(src)
    proc=subprocess.Popen([sys.executable,'app.py','--port','18851','--no-share','--no-browser'],cwd=ROOT,env={**os.environ,'INKLAB_DATA':str(root/'notes')},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        url='http://127.0.0.1:18851'
        for _ in range(100):
            try:urllib.request.urlopen(url);break
            except Exception:time.sleep(.1)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or shutil.which('chromium') or pw.chromium.executable_path,headless=True,args=['--no-sandbox'])
            p=browser.new_page(viewport={'width':1450,'height':950},accept_downloads=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:d.accept('Curve label' if d.type=='prompt' else None))
            p.goto(url);p.wait_for_selector('.reader-cell')
            assert p.locator('#pdfLaunchBtn').count()==0
            p.locator('#newNotebook').click();p.wait_for_function("book.title==='Untitled notebook' && !dirty")
            p.locator('#titleInput').fill('Smart revision')
            p.locator('[data-add="text"][data-style="typed"]').first.click()
            note=p.locator('.cell').first;note.locator('.rich-note').fill('Array fundamentals')
            note.locator('.rich-body input[type=file]').set_input_files(str(src))
            p.wait_for_function("document.querySelector('.rich-note img')?.complete && document.querySelector('.rich-note img')?.naturalWidth>0")
            note.get_by_role('button',name='Center',exact=True).click()
            copies=note.locator('[data-note-copy]');assert copies.count()==2
            copies.nth(0).fill('Left explanation');copies.nth(1).fill('Right explanation')
            note.locator('.rich-note img').click();note.get_by_role('button',name='◐ Night',exact=True).click()
            assert note.locator('.rich-note img').evaluate("e=>getComputedStyle(e).filter.includes('invert(1)')")
            note.get_by_role('button',name='Edit image…',exact=True).click()
            p.get_by_label('Image contrast',exact=True).fill('130');p.get_by_role('button',name='Apply image changes').click()
            assert note.locator('.rich-note img').get_attribute('data-contrast')=='130'
            # Drawing image mode + actual rendered canvas pixel.
            p.locator('[data-add=draw]').first.click();drawing=p.locator('.cell').nth(1)
            drawing.locator('input[type=file]').set_input_files(str(src))
            p.wait_for_function("book.cells[1].shapes.length===1")
            drawing.get_by_role('button',name='◐ Night',exact=True).click()
            p.wait_for_function("book.cells[1].shapes[0].appearance.mode==='night'")
            p.wait_for_function("document.querySelector('.diagram-canvas').getContext('2d').getImageData(39,39,1,1).data[0]<30")
            # Curve gesture and formatted drawing label.
            drawing.get_by_role('button',name='⌒ Curve',exact=True).click()
            canvas=drawing.locator('canvas');canvas.scroll_into_view_if_needed();b=canvas.bounding_box()
            p.mouse.move(b['x']+b['width']*.50,b['y']+b['height']*.36);p.mouse.down();p.mouse.move(b['x']+b['width']*.85,b['y']+b['height']*.55,steps=12);p.mouse.up()
            p.wait_for_function("book.cells[1].shapes[1]?.route==='curve'")
            drawing.get_by_label('Selected shape label').fill('Curved connector')
            drawing.get_by_label('Selected shape label').press('Tab')
            drawing.get_by_title('Drawing text bold').click();drawing.get_by_title('Drawing text italic').click()
            assert p.evaluate("book.cells[1].shapes[1].bold && book.cells[1].shapes[1].italic")
            drawing.get_by_label('Curve bend').fill('-120');drawing.get_by_label('Curve bend').press('Tab')
            assert p.evaluate("book.cells[1].shapes[1].bend===-120")
            # Code tools and replacement.
            p.locator('[data-add=code]').first.click();code=p.locator('.cell').nth(2)
            code.locator('.code-input').fill('a = 2\nprint(a)')
            code.get_by_role('button',name='Find / replace').click()
            p.get_by_label('Find text').fill('2');p.get_by_label('Replace with').fill('42');p.get_by_role('button',name='Replace one').click();p.get_by_role('button',name='Done',exact=True).click()
            assert code.locator('.code-input').input_value()=='a = 42\nprint(a)'
            # Direct cell links and cross-cell references; invalid protocol rejected.
            p.evaluate("window.testTarget=cellAddress(book.cells[2])")
            note=p.locator('.cell').first
            note.get_by_role('button',name='Cell links and options').click()
            p.get_by_label('Reference label').fill('Run the example');p.get_by_label('Paste cell link or web address').fill(p.evaluate('testTarget'))
            p.get_by_role('button',name='Add link',exact=True).click()
            p.get_by_role('button',name='Save cell options').click()
            assert note.get_by_role('link',name='Run the example').count()==1
            assert p.evaluate("safeNotebookHref('javascript:alert(1)')===''")
            assert p.evaluate("safeRich('<a href=javascript:alert(1)>bad</a>').includes('href')===false")
            # Standalone image & offline equation.
            p.locator('[data-add=image]').first.click();image=p.locator('.cell').nth(3)
            image.locator('input[type=file]').set_input_files(str(src));p.wait_for_function("!!book.cells[3].src")
            image.get_by_role('button',name='◐ Night',exact=True).click();assert p.evaluate("book.cells[3].appearance.mode==='night'")
            p.locator('[data-add=math]').first.click();math=p.locator('.cell').nth(4)
            math.get_by_label('LaTeX equation',exact=True).fill(r'\frac{1}{2} + \sqrt{x}')
            math.get_by_role('button',name='Render equation').click()
            p.wait_for_function("!!book.cells[4].image",timeout=30000)
            math.get_by_role('button',name='◐ Night',exact=True).click();assert p.evaluate("book.cells[4].appearance.mode==='night'")
            p.locator('#readerToggle').click();p.wait_for_selector('.reader-note')
            options=p.locator('.reader-outline option').all_text_contents()
            assert len(options)==2 and 'Array fundamentals' in options[1],options
            assert not any('print(a)' in x for x in options)
            code_id=p.evaluate("book.cells[2].id");book_id=p.evaluate("book.id")
            p.get_by_role('link',name='Run the example').click();p.wait_for_function("location.hash.includes('cell='+book.cells[2].id)")
            p.wait_for_function('!dirty')
            html=p.evaluate("exportHtml()");assert 'filter:invert(1)' in html and 'data-note-media="center"' in html and '#cell-'+code_id in html
            assert 'Left explanation' in html and 'Right explanation' in html
            doc=browser.new_page();doc.set_content(html);assert doc.locator('#cell-'+code_id).count()==1;doc.close()
            p.reload();p.wait_for_selector('.reader-note');p.wait_for_function("book.cells[0].richHtml.includes('Left explanation')")
            assert p.locator('.reader-note [data-note-copy]').count()==2
            assert p.locator('.reader-note img').get_attribute('data-image-mode')=='night'
            assert p.evaluate("book.cells[1].shapes[1].route==='curve' && book.cells[1].shapes[1].bold")
            # Reopen direct deep link in a fresh browser tab.
            other=browser.new_page();other.goto(url+'/#note='+book_id+'&cell='+code_id);other.wait_for_function("book?.id==='"+book_id+"' && !!document.getElementById('cell-"+code_id+"')");other.close()
            saved=json.loads((root/'notes'/'Smart revision.json').read_text())
            assert saved['cells'][0]['links'][0]['url']=='#cell='+code_id
            assert saved['cells'][1]['shapes'][0]['appearance']['mode']=='night'
            assert not errors,errors
            print('Notebook Plus browser passed: removal, center explanations, reversible screenshot image controls, drawing night pixels, curve, rich labels, code replace, offline cell links, image and equation, revision index, JSON/HTML and reload.')
            if os.environ.get('INKLAB_CAPTURE'):p.screenshot(path=os.environ['INKLAB_CAPTURE'])
            browser.close()
    finally:proc.terminate();proc.wait()
