import os, pathlib, tempfile, unittest, sys
TMP=tempfile.TemporaryDirectory()
os.environ['INKLAB_DATA']=TMP.name
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import app

class InkLabTests(unittest.TestCase):
    def test_save_read_list(self):
        n=app.example(); app.save(n); self.assertEqual(app.read(n['id'])['title'],'Getting started'); self.assertIn(n['id'],[x['id'] for x in app.listing()])
    def test_path_validation(self):
        with self.assertRaises(ValueError): app.path_for('../outside')
    def test_python_input(self):
        r=app.run_code({'lang':'python','code':'print(int(input())**2)','stdin':'7\n'}); self.assertEqual(r['status'],'ok'); self.assertEqual(r['output'].strip(),'49')
    def test_python_error(self):
        r=app.run_code({'lang':'python','code':'raise ValueError("test")'}); self.assertEqual(r['status'],'error'); self.assertIn('ValueError',r['output'])
    def test_sql(self):
        r=app.run_code({'lang':'sql','code':'CREATE TABLE t(n INT); INSERT INTO t VALUES (7); SELECT n*n AS squared FROM t;'}); self.assertEqual(r['status'],'ok'); self.assertIn('49',r['output'])
    def test_sql_attach_denied(self):
        r=app.run_code({'lang':'sql','code':"ATTACH DATABASE 'no.db' AS extra;"}); self.assertEqual(r['status'],'error')
    def test_html(self):
        r=app.run_code({'lang':'html','code':'<h1>Hello</h1>'}); self.assertEqual(r['html'],'<h1>Hello</h1>')
    def test_optional_languages(self):
        samples={'java':'public class Main { public static void main(String[] args) { System.out.println(42); }}','cpp':'#include <iostream>\nint main(){std::cout << 42;}','c':'#include <stdio.h>\nint main(){printf("42");}','javascript':'console.log(42)'}
        for lang,code in samples.items():
            with self.subTest(lang=lang):
                if app.runtimes()[lang]:
                    r=app.run_code({'lang':lang,'code':code}); self.assertEqual(r['status'],'ok',r); self.assertEqual(r['output'].strip(),'42')
                else: print(lang,'not installed; skipped')
if __name__=='__main__': unittest.main()
