import tempfile, unittest
from pathlib import Path
from unittest.mock import patch
import app, advanced, practice

class PracticeTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.patcher=patch.object(app,'DATA',Path(self.tmp.name));self.patcher.start();self.addCleanup(self.patcher.stop)
        app.NOTEBOOK_PATHS.clear();self.addCleanup(app.NOTEBOOK_PATHS.clear)
    def test_link_validation(self):
        x=practice.normalize_url('https://leetcode.com/problems/two-sum/description/?env=x')
        self.assertEqual(x,{'url':'https://leetcode.com/problems/two-sum/','slug':'two-sum','title':'Two Sum'})
        for url in ['http://leetcode.com/problems/two-sum','https://evil.com/problems/two-sum','https://leetcode.com.evil.com/problems/two-sum','https://user@leetcode.com/problems/two-sum','https://leetcode.com/problemset/','https://leetcode.com:22/problems/x']:
            with self.assertRaises(ValueError):practice.normalize_url(url)
    def test_library_and_search(self):
        n={'id':'a','title':'Array','cells':[{'id':'n','type':'text','text':'Concept of array'},{'id':'p','type':'problem','title':'Two Sum','problemText':'Find a target pair','status':'Solved','reviewDate':practice.today(),'difficulty':'Easy','url':'https://leetcode.com/problems/two-sum/'},{'id':'x','type':'code','problemId':'p','code':'print(2)'}]}
        app.save(n)
        r=practice.dispatch('/api/practice-library',{})
        self.assertEqual(r['problems'][0]['title'],'Two Sum');self.assertEqual(r['problems'][0]['reviewDate'],practice.today())
        self.assertEqual(r['problems'][0]['status'],'Solved')
        self.assertEqual(advanced.notebook_search('target pair')[0]['cell'],'p')
        self.assertEqual(app.read('a')['cells'][2]['problemId'],'p')
        self.assertTrue((Path(self.tmp.name)/'Array.json').exists())
    def test_daily_removed_and_previous_data_retained(self):
        meta=Path(self.tmp.name)/'.inklab';meta.mkdir(exist_ok=True)
        history=meta/'daily-progress.json'
        history.write_text('{"old":"preserve"}')
        self.assertIsNone(practice.dispatch('/api/daily-progress',{}))
        self.assertIsNone(practice.dispatch('/api/activity',{'seconds':30}))
        self.assertEqual(practice.library()['problems'],[])
        self.assertEqual(history.read_text(),'{"old":"preserve"}')

if __name__=='__main__':unittest.main()
