"""Real Chromium end-to-end v3 workflow (optional Playwright dependency)."""
import os,sys,pathlib,tempfile,subprocess,time,urllib.request,shutil
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
    proc=subprocess.Popen([sys.executable,'app.py','--port','18830','--no-share','--no-browser'],cwd=ROOT,env={**os.environ,'INKLAB_DATA':d},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        url='http://127.0.0.1:18830'
        for _ in range(100):
            try:urllib.request.urlopen(url);break
            except Exception:time.sleep(.1)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or shutil.which('chromium') or pw.chromium.executable_path,headless=True,args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1440,'height':1000})
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('dialog',lambda d:d.accept())
            page.add_init_script("localStorage.setItem('inklab-open-view','editor')") # Regression tests exercise the full editor preference.
            page.goto(url);page.wait_for_selector('.cell')
            page.locator('#newNotebook').click();page.wait_for_function("document.querySelector('#titleInput').value==='Untitled notebook'")
            page.locator('#titleInput').fill('Array practice')
            page.locator('[data-add="code"]').first.click()
            code=page.locator('.code-input').first;code.fill('a = 21\nb = a * 2\nprint(b)')
            page.get_by_role('button',name='▣ Pro editor',exact=True).click()
            page.wait_for_selector('#proEditor .monaco-editor',timeout=30000)
            page.get_by_role('button',name='Close editor').click()
            assert code.input_value()=='a = 21\nb = a * 2\nprint(b)'
            page.get_by_role('button',name='▶ Debug / inspect',exact=True).click()
            page.get_by_role('button',name='Start stepping').click()
            page.wait_for_function("document.querySelector('.lab-debug-status').textContent.includes('Paused at line 1')")
            page.get_by_role('button',name='Step line').click()
            page.wait_for_function("document.querySelector('.lab-debug-status').textContent.includes('Paused at line 2')")
            assert '21' in page.locator('.debug-values').inner_text()
            page.get_by_role('button',name='Continue to breakpoint').click()
            page.wait_for_function("document.querySelector('.lab-debug-status').textContent==='ok'")
            assert '42' in page.locator('.debug-output').inner_text()
            page.locator('#closeAdvanced').click()
            code.fill('print(int(input())*2)')
            page.get_by_role('button',name='✓ Test cases',exact=True).click()
            page.get_by_placeholder('Standard input').fill('21')
            page.get_by_placeholder('Expected output').fill('42')
            page.get_by_role('button',name='Run tests',exact=True).click()
            page.wait_for_selector('.lab-test-results')
            assert '1/1 tests passed' in page.locator('.lab-test-results').inner_text()
            page.locator('[data-language]').first.select_option('java')
            code.fill('import java.*;\npublic class Main { public static void main(String[] args) { Scanner sc = new Scanner(System.in); } }')
            page.wait_for_selector('.lab-diagnostic:not([hidden])')
            page.get_by_role('button',name='Review fixes',exact=False).click()
            page.get_by_role('button',name='Apply this fix',exact=True).first.click()
            assert code.input_value().startswith('import java.util.*;')
            page.locator('#plannerBtn').click()
            page.get_by_placeholder('Add a task, e.g. Solve two array problems').fill('Practice arrays')
            page.get_by_role('button',name='Add',exact=True).click()
            page.locator('#dialogBody').get_by_text('Practice arrays',exact=True).wait_for()
            page.locator('#closeAdvanced').click()
            page.locator('#runtimeBtn').click()
            page.get_by_text('Select once, use in every notebook').wait_for(timeout=60000)
            page.get_by_role('button',name='Test compile & run',exact=True).nth(1).click()
            page.get_by_text('✓ Verified',exact=False).wait_for(timeout=30000)
            page.locator('#closeRuntime').click()
            page.wait_for_function("document.querySelector('#saveState').textContent.includes('Saved locally')")
            page.reload();page.wait_for_selector('.code-input')
            assert code.input_value().startswith('import java.util.*;')
            assert page.locator('#studyBtn').count()==0
            assert not errors,errors
            print('InkLab v3 browser workflow passed (Monaco, debugger, cases, import fix, tasks, runtime test, reload).')
            browser.close()
    finally:proc.terminate();proc.wait()
