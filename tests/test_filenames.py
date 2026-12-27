import json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
import app

class FilenameTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.data=Path(self.temp.name)
        self.patcher=patch.object(app,'DATA',self.data)
        self.patcher.start()
        self.addCleanup(self.patcher.stop)
        app.NOTEBOOK_PATHS.clear()
        self.addCleanup(app.NOTEBOOK_PATHS.clear)
    def make(self,title):
        return {'id':app.uid(),'title':title,'cells':[{'id':'c','type':'text','text':'test'}],'updated':app.stamp()}
    def test_save_by_title_and_rename(self):
        n=self.make('Java DSA');app.save(n)
        self.assertTrue((self.data/'Java DSA.json').exists())
        n['title']='Java Linked Lists';app.save(n)
        self.assertFalse((self.data/'Java DSA.json').exists())
        self.assertEqual(app.read(n['id'])['title'],'Java Linked Lists')
        self.assertTrue((self.data/'Java Linked Lists.json').exists())
        app.delete_notebook(n['id'])
        self.assertFalse((self.data/'Java Linked Lists.json').exists())
    def test_duplicate_and_case_collision(self):
        a=self.make('DBMS');b=self.make('DBMS');c=self.make('dbms')
        for n in [a,b,c]:app.save(n)
        self.assertTrue((self.data/'DBMS.json').exists())
        self.assertTrue((self.data/'DBMS (2).json').exists())
        self.assertTrue((self.data/'dbms (3).json').exists())
        self.assertEqual(len(app.listing()),3)
        for n in [a,b,c]:self.assertEqual(app.read(n['id'])['id'],n['id'])
    def test_migration_preserves_exact_bytes_and_ids(self):
        n=self.make('Computer Networks');old=self.data/(n['id']+'.json')
        old.write_text(json.dumps(n,ensure_ascii=False),encoding='utf8');raw=old.read_bytes()
        app.migrate_notebook_filenames()
        target=self.data/'Computer Networks.json'
        self.assertEqual(target.read_bytes(),raw)
        self.assertFalse(old.exists());self.assertEqual(app.read(n['id']),n)
        # Multiple launches do not create duplicate files.
        app.migrate_notebook_filenames()
        self.assertEqual(len(list(self.data.glob('*.json'))),1)
    def test_external_file_is_not_overwritten(self):
        p=self.data/'Notes.json';p.write_text('{}')
        n=self.make('Notes');app.save(n)
        self.assertEqual(p.read_text(),'{}');self.assertTrue((self.data/'Notes (2).json').exists())
    def test_windows_reserved_names(self):
        for title in ['CON','aux.txt','COM1','LPT²','<a>/b:*?','../','...',' ', 'a'*300,'শিক্ষা']:
            n=self.make(title);app.save(n);path=app.path_for(n['id']);self.assertEqual(path.parent,self.data)
            self.assertNotRegex(path.name,r'[<>:"/\\|?*]')
            self.assertEqual(app.read(n['id'])['title'],title[:180])
        self.assertEqual(len(app.listing()),10)
    def test_external_title_rename_reindexes_by_id(self):
        n=self.make('Networks');app.save(n);(self.data/'Networks.json').rename(self.data/'external.json')
        self.assertEqual(app.read(n['id'])['title'],'Networks')
        app.save(n);self.assertTrue((self.data/'external.json').exists())
    def test_stale_id_index_protects_other_file(self):
        a=self.make('A');b=self.make('B');app.save(a);app.save(b)
        (self.data/'A.json').write_text(json.dumps(b))
        with self.assertRaises(FileNotFoundError):app.delete_notebook(a['id'])
        self.assertTrue((self.data/'A.json').exists());self.assertTrue((self.data/'B.json').exists())
