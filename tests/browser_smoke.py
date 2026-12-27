"""Optional real Chromium UI test: python tests/browser_smoke.py."""
import os, sys, subprocess, tempfile, time, urllib.request, pathlib
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
 p=subprocess.Popen([sys.executable,'app.py','--port','18765','--share-port','18766','--no-browser'],cwd=ROOT,env={**os.environ,'INKLAB_DATA':folder},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  url='http://127.0.0.1:18765'
  for _ in range(50):
   try:urllib.request.urlopen(url);break
   except Exception:time.sleep(.1)
  with sync_playwright() as pw:
   import shutil
   browser=pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or shutil.which('chromium') or pw.chromium.executable_path,headless=True,args=['--no-sandbox'])
   page=browser.new_page(viewport={'width':1440,'height':950},accept_downloads=True)
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('dialog',lambda d:d.accept())
   page.add_init_script("localStorage.setItem('inklab-open-view','editor')") # Regression tests exercise the full editor preference.
   page.goto(url);page.wait_for_selector('.cell');page.locator('.run').first.click();page.wait_for_function("document.querySelector('.output pre')?.textContent.includes('25')")
   page.wait_for_function("document.querySelector('#saveState').textContent.includes('Saved locally')")
   page.locator('#newNotebook').click();page.wait_for_function("document.querySelector('#titleInput').value==='Untitled notebook'")
   page.locator('#titleInput').fill('Java DSA lab')
   page.locator('[data-add=code]').first.click();page.locator('.code-input').fill('x = 21');page.locator('.run').first.click();page.wait_for_function("document.querySelector('.output-label').textContent.includes('Output')")
   page.locator('[data-add=code]').first.click();page.locator('.code-input').last.fill('x*2');page.locator('.run').last.click();page.wait_for_function("Array.from(document.querySelectorAll('.output pre')).some(e=>e.textContent.trim()==='42')")
   page.locator('[data-add=visual]').click();page.get_by_role('button',name='Next →').click();assert 'Compare' in page.locator('.dsa-caption').first.inner_text()
   page.locator('[data-add=chart]').click();assert page.locator('canvas').count()==2
   page.locator('[data-add=math]').click();page.get_by_role('button',name='Render equation').click();page.wait_for_selector('.equation-preview img',timeout=30000)
   page.locator('#plannerBtn').click();page.get_by_placeholder('Add a task, e.g. Solve two array problems').fill('Two Sum');page.get_by_role('button',name='Add',exact=True).click();page.locator('#dialogBody').get_by_text('Two Sum',exact=True).wait_for();page.locator('#closeAdvanced').click()
   page.wait_for_function("document.querySelector('#saveState').textContent.includes('Saved locally')")
   page.reload();page.wait_for_selector('.equation-preview img');assert page.locator('#titleInput').input_value()=='Java DSA lab'
   page.locator('#exportBtn').click()
   page.locator('[data-export=html]').click()
   with page.expect_download() as d:page.get_by_role('button',name='Download',exact=True).click()
   assert d.value.suggested_filename.endswith('.html');page.locator('#closeAdvanced').click()
   page.locator('#exportBtn').click();page.locator('#shareLive').click();page.get_by_role('button',name='Read-only link').click();page.locator('#dialogBody .adv-result a').wait_for();assert '18766/s/' in page.locator('#dialogBody .adv-result a').inner_text();page.locator('#closeAdvanced').click()
   
   print('Chromium interaction smoke test passed; errors:',errors);assert not errors;browser.close()
 finally:p.terminate();p.wait()
