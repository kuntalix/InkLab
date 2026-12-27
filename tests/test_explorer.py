import tempfile, unittest, pathlib, sys, json
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import app, explorer

class ExplorerTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(); self.base=pathlib.Path(self.temp.name)
        self.original=app.DATA;app.DATA=self.base/'workspace';app.DATA.mkdir();app.NOTEBOOK_PATHS.clear()
    def tearDown(self):
        app.DATA=self.original;app.NOTEBOOK_PATHS.clear();self.temp.cleanup()
    def action(self,action,**kw):return explorer.dispatch('/api/explorer',dict(action=action,**kw))
    def make(self,folder='DSA/Arrays',i='note1',title='Array'):
        content=[{'id':'cell1','type':'code','lang':'python','code':'print(42)'},{'id':'cell2','type':'text','text':'hello'}]
        return app.save({'id':i,'title':title,'folder':folder,'cells':content})
    def test_nested_real_folders_and_files(self):
        self.assertEqual(self.action('create',path='DSA/Arrays')['folders'],['DSA','DSA/Arrays'])
        self.assertTrue((app.DATA/'DSA'/'Arrays').is_dir())
        a=self.make()
        self.assertTrue((app.DATA/'DSA'/'Arrays'/'Array.json').is_file())
        self.action('rename',path='DSA',target='Algorithms')
        self.assertEqual(app.read(a['id'])['folder'],'Algorithms/Arrays')
        self.action('rename_notebook',id=a['id'],title='New title')
        self.assertTrue((app.DATA/'Algorithms'/'Arrays'/'New title.json').exists())
        self.action('move_notebook',id=a['id'],target='')
        self.assertTrue((app.DATA/'New title.json').exists())
        self.assertEqual(app.read(a['id'])['cells'],a['cells'])
        self.assertIn('Algorithms/Arrays',self.action('list')['folders'])
    def test_legacy_migration_byte_exact(self):
        n={'id':'legacy','title':'Old note','folder':'DSA\\Arrays','cells':[]}
        p=app.DATA/'old-id.json';p.write_text(json.dumps(n),encoding='utf8');original=p.read_bytes()
        app.migrate_notebook_filenames()
        dest=app.DATA/'DSA'/'Arrays'/'Old note.json'
        self.assertEqual(dest.read_bytes(),original);self.assertFalse(p.exists())
        app.migrate_notebook_filenames();self.assertEqual(dest.read_bytes(),original)
    def test_trash_nested_and_restore(self):
        a=self.make();b=self.make('DSA/Linked lists','note2','Pointers')
        before=(app.DATA/'DSA'/'Arrays'/'Array.json').read_bytes()
        deleted=self.action('remove',path='DSA')['deleted']
        self.assertFalse((app.DATA/'DSA').exists());self.assertEqual(app.listing(),[])
        with self.assertRaises(ValueError):app.save(a)
        app.NOTEBOOK_PATHS.clear()
        self.action('restore',token=deleted['token'])
        self.assertEqual((app.DATA/'DSA'/'Arrays'/'Array.json').read_bytes(),before)
        self.assertEqual(len(app.listing()),2)
        file=self.action('delete_notebook',id=a['id'])['deleted']
        self.assertEqual(len(app.listing()),1)
        self.action('restore',token=file['token'])
        self.assertEqual(len(app.listing()),2)
    def test_invalid_operations_never_lose_files(self):
        self.make('A/B');self.action('create',path='C')
        (app.DATA/'A'/'unrelated.txt').write_text('private')
        for action,args in [('remove',{'path':'A'}),('create',{'path':'../secret'}),('rename',{'path':'A','target':'C'}),('rename',{'path':'A','target':'A/B/C'})]:
            with self.assertRaises(ValueError):self.action(action,**args)
        self.assertEqual(app.read('note1')['folder'],'A/B')
        self.assertEqual((app.DATA/'A'/'unrelated.txt').read_text(),'private')
    def test_external_open_edit_save_as_and_restore(self):
        outside=self.base/'outside';outside.mkdir();p=outside/'Original.json'
        original={'id':'external','title':'Original','cells':[{'id':'c','type':'text','text':'hello'}]}
        p.write_text(json.dumps(original),encoding='utf8')
        with patch.object(explorer,'native_choose',return_value=p):self.action('open_external')
        self.assertTrue(app.listing()[0]['external'])
        n=app.read('external');n['cells'][0]['text']='updated';app.save(n)
        self.assertEqual(json.loads(p.read_text())['cells'][0]['text'],'updated')
        dest=outside/'Copy.json'
        with patch.object(explorer,'native_choose',return_value=dest):copy=self.action('save_as',id='external')['notebook']
        self.assertNotEqual(copy['id'],n['id']);self.assertTrue(dest.exists())
        self.assertEqual(len(app.listing()),2)
        with patch.object(explorer,'native_choose',return_value=p):
            with self.assertRaises(ValueError):self.action('save_as',id=copy['id'])
        entry=self.action('delete_notebook',id='external')['deleted'];self.assertFalse(p.exists())
        self.action('restore',token=entry['token']);self.assertTrue(p.exists())
        app.NOTEBOOK_PATHS.clear();self.assertEqual(app.read('external')['cells'][0]['text'],'updated')
    def test_restore_conflict_safe(self):
        n=self.make();entry=self.action('delete_notebook',id=n['id'])['deleted']
        path=app.DATA/'DSA'/'Arrays'/'Array.json';path.write_text('unrelated')
        with self.assertRaises(ValueError):self.action('restore',token=entry['token'])
        self.assertEqual(path.read_text(),'unrelated');self.assertTrue(pathlib.Path(entry['stored']).exists())
    def test_purge_requires_confirmation_and_preserves_original_location(self):
        n=self.make();entry=self.action('delete_notebook',id=n['id'])['deleted'];stored=pathlib.Path(entry['stored'])
        with self.assertRaises(ValueError):self.action('purge',token=entry['token'])
        self.assertTrue(stored.exists())
        replacement=self.make(i='replacement')
        replacement_path=app.find_notebook(replacement['id']);raw=replacement_path.read_bytes()
        self.action('purge',token=entry['token'],confirmed=True)
        self.assertFalse(stored.exists());self.assertEqual(replacement_path.read_bytes(),raw)
        self.assertFalse(any(t['token']==entry['token'] for t in self.action('list')['trash']))
        with self.assertRaises(ValueError):self.action('restore',token=entry['token'])
        with self.assertRaises(ValueError):app.save(n)
    def test_purge_nested_folder_and_protect_unrelated_files(self):
        self.make();self.make('DSA/Linked lists','note2','Pointers')
        entry=self.action('remove',path='DSA')['deleted'];stored=pathlib.Path(entry['stored'])
        unrelated=stored/'do-not-delete.txt';unrelated.write_text('keep me')
        with self.assertRaises(ValueError):self.action('purge',token=entry['token'],confirmed=True)
        self.assertTrue((stored/'Arrays'/'Array.json').exists());self.assertEqual(unrelated.read_text(),'keep me')
        unrelated.unlink()
        self.action('purge',token=entry['token'],confirmed=True);self.assertFalse(stored.exists())
    def test_external_purge_only_trash_payload(self):
        external=self.base/'outside.json';original={'id':'linked99','title':'Outside','cells':[]}
        external.write_text(json.dumps(original),encoding='utf8');explorer.register(external)
        entry=self.action('delete_notebook',id='linked99')['deleted'];stored=pathlib.Path(entry['stored'])
        external.write_text('unrelated',encoding='utf8')
        self.action('purge',token=entry['token'],confirmed=True)
        self.assertFalse(stored.exists());self.assertEqual(external.read_text(),'unrelated')
if __name__=='__main__':unittest.main()
