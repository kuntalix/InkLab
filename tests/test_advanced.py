import os, sys, tempfile, pathlib, unittest, json, base64, urllib.request, urllib.error, shutil, io
TMP=tempfile.TemporaryDirectory()
os.environ['INKLAB_DATA']=TMP.name
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import app, advanced

class AdvancedTests(unittest.TestCase):
    def test_persistent_kernel(self):
        i=app.uid()
        try:
            self.assertEqual(advanced.kernel_run({'id':i,'code':'x = 12'})['status'],'ok')
            self.assertEqual(advanced.kernel_run({'id':i,'code':'x * 7'})['output'].strip(),'84')
        finally:advanced.reset_kernel(i)
        try:self.assertEqual(advanced.kernel_run({'id':i,'code':'x'})['status'],'error')
        finally:advanced.reset_kernel(i)
    def test_history_search(self):
        n=app.save({'id':app.uid(),'title':'Algorithms','folder':'Study','cells':[{'id':'t','type':'text','text':'binary search'}]})
        advanced.checkpoint(n,True)
        versions=advanced.history_list(n['id'])
        self.assertTrue(versions)
        n['cells'][0]['text']='linear search';app.save(n)
        self.assertTrue(any(x['id']==n['id'] for x in advanced.notebook_search('linear')))
        restored=advanced.dispatch('/api/restore',{'id':n['id'],'version':versions[0]['version']})
        self.assertEqual(restored['cells'][0]['text'],'binary search')
    def test_pdf(self):
        try:import fitz
        except ImportError:self.skipTest('Optional PyMuPDF missing')
        doc=fitz.open();page=doc.new_page();page.insert_text((70,70),'InkLab PDF test')
        r=advanced.pdf_pages({'base64':base64.b64encode(doc.tobytes()).decode(),'start':1,'end':1})
        self.assertEqual(len(r['pages']),1);self.assertIn('InkLab PDF test',r['pages'][0]['text'])
    def test_math(self):
        try:import matplotlib
        except ImportError:self.skipTest('Optional matplotlib missing')
        self.assertTrue(advanced.math_image({'latex':r'\frac{a}{b}'})['image'].startswith('data:image/png;base64,'))
    def test_plot(self):
        try:import matplotlib
        except ImportError:self.skipTest('Optional matplotlib missing')
        i=app.uid()
        try:
            r=advanced.kernel_run({'id':i,'code':'import matplotlib.pyplot as plt\nplt.plot([1,2,3],[2,4,1])\nplt.show()'})
            self.assertEqual(r['status'],'ok',r);self.assertTrue(r['images'])
        finally:advanced.reset_kernel(i)
    def test_complexity(self):
        self.assertIn('O(n^2)',advanced.complexity({'lang':'python','code':'for i in range(n):\n for j in range(n):\n  print(i,j)'})['text'])
    def test_backup_git(self):
        n=app.save({'id':app.uid(),'title':'Backup','cells':[]})
        with tempfile.TemporaryDirectory() as target:
            advanced.backup({'id':n['id'],'folder':target})
            self.assertEqual(json.loads((pathlib.Path(target)/('InkLab-'+n['id']+'.json')).read_text())['title'],'Backup')
        if shutil.which('git'):
            r=advanced.git_action({'id':n['id'],'action':'commit','message':'test checkpoint'})
            self.assertIn('test checkpoint',r['message'])
    def test_ocr(self):
        if not shutil.which('tesseract'):self.skipTest('Tesseract not installed')
        try:from PIL import Image, ImageDraw, ImageFont
        except ImportError:self.skipTest('Pillow missing')
        image=Image.new('RGB',(800,170),'white')
        draw=ImageDraw.Draw(image)
        try:font=ImageFont.truetype('DejaVuSans.ttf',52)
        except OSError:self.skipTest('Test font missing')
        draw.text((30,40),'HELLO INKLAB',font=font,fill='black')
        buf=io.BytesIO();image.save(buf,format='PNG')
        result=advanced.ocr({'image':'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()})
        self.assertIn('HELLO',result['text'].upper())
    def test_native_save_chooser_dispatch(self):
        from unittest.mock import patch
        class Done:
            returncode=0
            stdout='saved'
        def dialog(args,**kwargs):
            self.assertEqual(pathlib.Path(args[1]).name,'save_dialog.py')
            self.assertEqual(pathlib.Path(args[2]).read_text(encoding='utf8'),'hello')
            self.assertNotIn('/untrusted/path',args)
            return Done()
        with patch('app.subprocess.run',side_effect=dialog):
            self.assertTrue(app.native_save({'kind':'json','name':'note.inklab.json','content':'hello','path':'/untrusted/path'})['saved'])
    def test_share(self):
        n=app.save({'id':app.uid(),'title':'Share','cells':[{'id':'x','type':'text','text':'original'}]})
        advanced.configure_sharing('127.0.0.1',0,'')
        try:
            d=advanced.share_action({'id':n['id'],'edit':True})
            url=d['url']+'/data'
            def req(data=None):
                return json.loads(urllib.request.urlopen(urllib.request.Request(url, data=json.dumps(data).encode() if data else None,headers={'Content-Type':'application/json','X-InkLab-Share':'edit'})).read())
            self.assertEqual(req()['version'],0)
            read_only=advanced.share_action({'id':n['id'],'edit':False})
            with self.assertRaises(urllib.error.HTTPError) as cm:
                urllib.request.urlopen(urllib.request.Request(read_only['url']+'/data',data=b'{"version":0,"cell":"x","text":"oops"}',headers={'Content-Type':'application/json','X-InkLab-Share':'edit'}))
            self.assertEqual(cm.exception.code,403)
            self.assertEqual(req({'version':0,'cell':'x','text':'edited'})['version'],1)
            self.assertEqual(app.read(n['id'])['cells'][0]['text'],'original')
            with self.assertRaises(urllib.error.HTTPError) as cm:req({'version':0,'cell':'x','text':'stale'})
            self.assertEqual(cm.exception.code,409)
            advanced.share_action({'action':'revoke','token':d['token']})
            with self.assertRaises(urllib.error.HTTPError):req()
        finally:
            advanced.SHARE_SERVER.shutdown();advanced.SHARE_SERVER.server_close()

if __name__=='__main__':unittest.main()
