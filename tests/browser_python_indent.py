"""Browser tests for real keyboard indentation in both Python editors."""
import os,sys,pathlib,tempfile,subprocess,time,urllib.request,shutil
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
    proc=subprocess.Popen([sys.executable,'app.py','--port','18832','--no-share','--no-browser'],cwd=ROOT,env={**os.environ,'INKLAB_DATA':d},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        url='http://127.0.0.1:18832'
        for _ in range(100):
            try:urllib.request.urlopen(url);break
            except Exception:time.sleep(.1)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or shutil.which('chromium') or pw.chromium.executable_path,headless=True,args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1440,'height':1000})
            errors=[];page.on('pageerror',lambda e:errors.append(e.stack or str(e)))
            page.add_init_script("localStorage.setItem('inklab-open-view','editor')") # Regression tests exercise the full editor preference.
            page.goto(url);page.wait_for_selector('.cell')
            page.locator('#newNotebook').click();page.wait_for_function("document.querySelector('#titleInput').value==='Untitled notebook'")
            page.locator('[data-add="code"]').first.click()
            page.locator('[data-language]').first.select_option('python')
            code=page.locator('.code-input').first
            code.fill('if True: # block')
            code.press('End');code.press('Enter')
            assert code.input_value()=='if True: # block\n    ',repr(code.input_value())
            page.keyboard.insert_text('print("ok")')
            code.press('Enter')
            page.keyboard.insert_text('else')
            page.keyboard.type(':')
            code.press('Enter')
            assert code.input_value()=='if True: # block\n    print("ok")\nelse:\n    ',repr(code.input_value())
            code.press('Tab');assert code.input_value().endswith('\n        ')
            code.press('Backspace');assert code.input_value().endswith('\n    ')
            code.press('Shift+Tab');assert code.input_value().endswith('\n')
            page.keyboard.insert_text('x = 2');assert code.input_value().endswith('\nx = 2')
            # Automatic suggestions cannot steal Enter in Python.
            code.fill('some_variable = 1\nsome_variable')
            code.press('End');code.press('Enter')
            assert code.input_value().endswith('some_variable\n')
            code.fill('def f(): # comment')
            page.get_by_role('button',name='▣ Pro editor',exact=True).click()
            page.wait_for_selector('#proEditor .monaco-editor',timeout=30000)
            page.keyboard.press('Control+End');page.keyboard.press('Enter')
            get=lambda:page.evaluate('proModel.getValue()')
            page.wait_for_function("proModel.getValue().endsWith('\\n    ')")
            assert get()=='def f(): # comment\n    ',repr(get())
            page.keyboard.insert_text('if True:')
            page.keyboard.press('Enter')
            assert get().endswith('\n        '),repr(get())
            page.keyboard.insert_text('print("yes")')
            page.keyboard.press('Enter')
            page.keyboard.insert_text('else')
            page.keyboard.type(':')
            page.keyboard.press('Enter')
            assert get()=='def f(): # comment\n    if True:\n        print("yes")\n    else:\n        ',repr(get())
            page.keyboard.press('Backspace')
            assert get().endswith('\n    '),repr(get())
            page.keyboard.press('Shift+Tab')
            assert get().endswith('\n'),repr(get())
            # Allow Monaco's deferred word highlighting to settle before disposal.
            page.wait_for_timeout(700)
            page.get_by_role('button',name='Close editor').click()
            assert code.input_value().endswith('\n')
            assert not errors,errors
            print('Real browser Python indentation passed: inline + Monaco, nested blocks, comments, else, tab/backspace, Enter')
            browser.close()
    finally:proc.terminate();proc.wait()
