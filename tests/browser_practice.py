"""End-to-end Chromium test for the v2.2 practice workflow."""
import os, sys, subprocess, tempfile, time, urllib.request, pathlib, shutil, json
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
 p=subprocess.Popen([sys.executable,'app.py','--port','18785','--no-share','--no-browser'],cwd=ROOT,env={**os.environ,'INKLAB_DATA':folder},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  url='http://127.0.0.1:18785'
  for _ in range(80):
   try:urllib.request.urlopen(url);break
   except Exception:time.sleep(.1)
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.environ.get('INKLAB_CHROMIUM') or shutil.which('chromium') or pw.chromium.executable_path,headless=True,args=['--no-sandbox'])
   page=browser.new_page(viewport={'width':1600,'height':1000})
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.add_init_script("localStorage.setItem('inklab-open-view','editor')") # Regression tests exercise the full editor preference.
   page.goto(url);page.wait_for_selector('.cell')
   page.locator('#search').fill('ai assistant');page.locator('#notebookList').get_by_role('button',name='AI assistant').click();page.locator('#aiDialog').wait_for();page.locator('#closeAI').click()
   page.locator('#search').fill('curious');page.locator('#search').fill('editable')
   page.locator('#search').fill('Python cell below');page.locator('#notebookList .search-hit').wait_for()
   page.locator('#search').fill('');page.locator('#newNotebook').click();page.wait_for_function("document.querySelector('#titleInput').value==='Untitled notebook'")
   page.locator('#titleInput').fill('Array revision')
   page.locator('[data-add=problem]').click()
   page.get_by_placeholder('Paste LeetCode problem URL').fill('https://leetcode.com/problems/two-sum/description/')
   page.get_by_role('button',name='Use link').click()
   page.locator('.practice-statement').fill('Given a sample array, find a pair matching a target.')
   page.get_by_label('Difficulty',exact=True).select_option('Easy');page.get_by_label('Status',exact=True).select_option('Solved')
   page.get_by_role('button',name='Pin beside solution').click();page.locator('#practiceDock').wait_for();assert 'matching a target' in page.locator('#practiceDock').inner_text()
   page.locator('#practiceDock').get_by_role('button',name='＋ Code solution').click()
   assert page.locator('.practice-child').count()==1
   page.locator('.code-input').fill('print(42)');page.locator('[data-language]').last.select_option('python')
   page.locator('.run').click();page.wait_for_function("document.querySelector('.output pre')?.textContent.includes('42')")
   page.locator('#practiceDock').get_by_role('button',name='＋ Drawing').click()
   assert page.locator('.practice-child').count()==2
   page.wait_for_function("document.querySelector('#saveState').textContent.includes('Saved locally')")
   assert page.locator('#dailyBtn').count()==0;page.locator('#practiceBtn').click();page.get_by_text('Your practice questions',exact=True).wait_for();assert 'Two Sum' in page.locator('#dialogBody').inner_text()
   page.locator('#closeAdvanced').click();page.reload();page.locator('.problem-body').wait_for();assert page.locator('.practice-statement').input_value().startswith('Given')
   page.locator('#search').fill('matching a target');page.locator('#notebookList .search-hit').wait_for();page.locator('#notebookList .search-hit').first.click();page.locator('#practiceDock').wait_for()
   page.screenshot(path='/tmp/inklab-practice.png')
   assert not errors,errors
   n=json.loads((pathlib.Path(folder)/'Array revision.json').read_text());assert [c['type'] for c in n['cells']]==['problem','code','draw'];assert n['cells'][1]['problemId']==n['cells'][0]['id']
   print('Practice browser workflow passed')
   browser.close()
 finally:
  p.terminate();p.wait()
