"""Metadata index, external edits and new size envelope."""
import pathlib,tempfile,unittest,sys,json
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import app
class NotebookPlusTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.previous=app.DATA;app.DATA=pathlib.Path(self.temp.name)
        app.NOTEBOOK_PATHS.clear();app.NOTEBOOK_META_CACHE.clear()
    def tearDown(self):
        app.DATA=self.previous;app.NOTEBOOK_PATHS.clear();app.NOTEBOOK_META_CACHE.clear();self.temp.cleanup()
    def test_cached_listing_and_external_change(self):
        n=app.save({'id':'sample','title':'Array notes','cells':[{'id':'a','type':'text','text':'source'}]})
        f=app.path_for('sample');app.listing()
        with patch.object(app,'load_notebook_file',side_effect=AssertionError('Unchanged notebook was reparsed')):
            self.assertEqual(app.listing()[0]['count'],1)
        n['title']='Changed outside InkLab';f.write_text(json.dumps(n),encoding='utf-8')
        self.assertEqual(app.listing()[0]['title'],'Changed outside InkLab')
        f.unlink();self.assertEqual(app.listing(),[])
    def test_large_notebook_roundtrip(self):
        self.assertEqual(app.MAX_BODY,64*1024*1024)
        text='x'*(25*1024*1024)
        app.save({'id':'large','title':'Large study file','cells':[{'id':'cell','type':'text','text':text}]})
        self.assertEqual(len(app.read('large')['cells'][0]['text']),len(text))
if __name__=='__main__':unittest.main()
