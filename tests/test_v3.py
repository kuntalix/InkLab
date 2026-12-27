import os,pathlib,sys,tempfile,time,unittest
os.environ.setdefault('INKLAB_DATA',tempfile.mkdtemp())
import app,runtime,execution,lab,advanced

class V3Tests(unittest.TestCase):
    def setUp(self):
        self.owner=app.uid()
        self.jobs=[]
    def tearDown(self):
        for j in self.jobs:
            if j.result is None:j.cancelled.set()
        for j in self.jobs:
            self.until(lambda:j.result is not None,timeout=12)
        lab.reset_java(self.owner)
        advanced.reset_kernel(self.owner)
    def until(self,fn,timeout=45):
        end=time.monotonic()+timeout
        while time.monotonic()<end:
            v=fn()
            if v:return v
            time.sleep(.06)
        self.fail('Timed out')
    def job(self,**data):
        s=execution.start({'id':self.owner,'timeout':60,'stdin':'','persistent':False,**data})
        j=execution.lookup(s);self.jobs.append(j);return j
    def test_runtime_path_save_validate(self):
        prev=runtime.settings()
        try:
            runtime.save_settings({'python':sys.executable})
            self.assertEqual(pathlib.Path(runtime.resolve('python')),pathlib.Path(sys.executable))
            with self.assertRaises(ValueError):runtime.save_settings({'python':'missing-executable'})
            self.assertTrue(lab.runtime_test({'lang':'python'})['verified'])
        finally:runtime.save_settings({'python':prev.get('python','')})
    def test_smart_import_suggestion(self):
        code='import java.*;\nclass Main { Scanner sc; }'
        r=lab.diagnostic({'lang':'java','code':code})
        self.assertEqual(r['items'][0]['after'],'import java.util.*;')
        self.assertTrue(any('java.util.Scanner' in x['message'] for x in r['items']))
    def test_java_main_detection(self):
        code='class Helper {}\npublic class Real { public static void main(String[] args){} }'
        self.assertEqual(lab.java_name(code),'Real')
        self.assertEqual(lab.java_main(code),'Real')
        self.assertEqual(lab.java_name('// public class Fake\npublic class Actual {}'),'Actual')
    def test_java_multifile_and_input(self):
        if not app.runtimes()['java']:self.skipTest('JDK unavailable')
        j=self.job(lang='java',code='import java.util.Scanner; public class App { public static void main(String[] args) {System.out.println("Input:");System.out.println(Helper.twice(new Scanner(System.in).nextInt()));}}',files=[{'name':'Helper.java','code':'class Helper {static int twice(int n){return n*2;}}'}])
        self.until(lambda:j.accepts_input and 'Input:' in j.output());j.send('21')
        r=self.until(lambda:j.result);self.assertEqual(r['status'],'ok',r);self.assertIn('42',r['output'])
    def test_java_dsa_cases(self):
        if not app.runtimes()['java']:self.skipTest('JDK unavailable')
        j=self.job(lang='java',code='class Solution { int[] echo(int a,int b){return new int[]{a,b};} }',javaMode='dsa',task='tests',cases=[{'name':'One','expression':'new Solution().echo(1,2)','expected':'[1, 2]'},{'name':'Two','expression':'new Solution().echo(3,4)','expected':'[3, 5]'}])
        r=self.until(lambda:j.result,timeout=90);self.assertEqual(r['passed'],1,r);self.assertEqual(r['checked'],2)
    def test_java_jshell_persistent(self):
        if not app.runtimes()['java'] or not runtime.resolve('jshell'):self.skipTest('JDK/JShell unavailable')
        j=self.job(lang='java',javaMode='notebook',code='int x = 21;')
        r=self.until(lambda:j.result,timeout=60);self.assertEqual(r['status'],'ok',r)
        j=self.job(lang='java',javaMode='notebook',code='x*2')
        r=self.until(lambda:j.result);self.assertEqual(r['status'],'ok',r);self.assertIn('42',r['output']);self.assertTrue(any(v['name']=='x' for v in r['variables']))
    def test_python_test_cases(self):
        j=self.job(lang='python',code='print(int(input())*2)',task='tests',cases=[{'input':'21','expected':'42'},{'input':'5','expected':'11'}])
        r=self.until(lambda:j.result);self.assertEqual(r['passed'],1);self.assertEqual(r['checked'],2)
    def test_python_kernel_variables(self):
        j=self.job(lang='python',persistent=True,code='a=[1,2,3]')
        r=self.until(lambda:j.result);self.assertTrue(any(v['name']=='a' and v['type']=='list' for v in r['variables']))
    def test_debug_breakpoint_step(self):
        d=lab.debug_start({'code':'a=21\nb=a*2\nprint(b)','stdin':'','breakpoints':[2],'mode':'continue'})
        s=lab.DEBUGS[d['id']]
        paused=self.until(lambda:s.snapshot() if s.paused else None);self.assertEqual(paused['frame']['line'],2)
        self.assertTrue(any(v['name']=='a' and v['value']=='21' for v in paused['frame']['variables']))
        s.command('step');paused=self.until(lambda:s.snapshot() if s.paused else None);self.assertEqual(paused['frame']['line'],3)
        s.command('continue');done=self.until(lambda:s.snapshot() if s.done else None);self.assertEqual(done['status'],'ok',done);self.assertIn('42',done['output'])
    def test_safe_notebook_migration(self):
        from migrate_notebooks import migrate
        with tempfile.TemporaryDirectory() as td:
            root=pathlib.Path(td);source=root/'old';source.mkdir();dest=root/'new'
            (source/'note.json').write_bytes(b'{"id":"old","title":"Notes","cells":[]}')
            (source/'.inklab').mkdir();(source/'.inklab'/'history.json').write_text('[]')
            self.assertEqual(migrate(source,dest),1)
            self.assertEqual((dest/'note.json').read_bytes(),(source/'note.json').read_bytes())
            self.assertTrue((dest/'.inklab'/'history.json').exists())
            with self.assertRaises(ValueError):migrate(source,dest)
    def test_java_list_harness(self):
        if not app.runtimes()['java']:self.skipTest('JDK unavailable')
        j=self.job(lang='java',javaMode='dsa',nodeHelpers=True,code='class Solution {ListNode echo(ListNode n){return n;}}',expression='new Solution().echo(InkLabRunner.list(1,2,3))')
        r=self.until(lambda:j.result);self.assertEqual(r['status'],'ok',r);self.assertIn('[1, 2, 3]',r['output'])
    def test_jdk_member_completion(self):
        if not app.runtimes()['java']:self.skipTest('JDK unavailable')
        code='ArrayList<Integer> list = new ArrayList<>(); list.ad'
        r=lab.editor_completions({'lang':'java','code':code,'position':len(code)})
        self.assertTrue(any(x['label']=='add' for x in r['items']),r)
    def test_sql_structured_preview(self):
        r=app.run_code({'lang':'sql','code':'SELECT 42 AS answer;'})
        self.assertEqual(r['tables'][0]['columns'],['answer'])
        self.assertEqual(r['tables'][0]['rows'],[['42']])
    def test_export_isolated(self):
        self.assertEqual(lab.export_sources({'lang':'python','code':'print(1)'}),{'main.py':'print(1)'})
        with self.assertRaises(ValueError):lab.java_sources({'code':'class Main {}','files':[{'name':'../Bad.java','code':''}]})
if __name__=='__main__':unittest.main()
