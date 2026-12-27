import os, tempfile, time, unittest
from pathlib import Path
os.environ.setdefault('INKLAB_DATA',tempfile.mkdtemp())
import app, advanced, execution

class ExecutionTests(unittest.TestCase):
    def setUp(self):
        self.jobs=[]
        self.owner=app.uid()
    def tearDown(self):
        for j in self.jobs:
            if j.result is None:j.cancelled.set()
        for j in self.jobs:
            end=time.monotonic()+8
            while j.result is None and time.monotonic()<end:time.sleep(.02)
        advanced.reset_kernel(self.owner)
    def start(self,code,lang='python',persistent=False,stdin='',timeout=10):
        s=execution.start({'id':self.owner,'lang':lang,'code':code,'persistent':persistent,'stdin':stdin,'timeout':timeout})
        j=execution.lookup(s);self.jobs.append(j);return j
    def until(self,j,predicate,seconds=12):
        end=time.monotonic()+seconds
        while time.monotonic()<end:
            s=j.snapshot()
            if predicate(s):return s
            time.sleep(.03)
        self.fail('Timed out waiting for '+str(j.snapshot()))
    def done(self,j):return self.until(j,lambda s:s['state']=='done')['result']
    def test_kernel_live_input_and_persistence(self):
        j=self.start('name=input("Name: "); n=int(input("Number: ")); print(name,n+1)',persistent=True)
        self.until(j,lambda s:s['waiting'] and 'Name:' in s['output'])
        j.send('Student')
        self.until(j,lambda s:s['waiting'] and 'Number:' in s['output'])
        j.send('41')
        self.assertIn('Student 42',self.done(j)['output'])
        j=self.start('name',persistent=True)
        self.assertIn('Student',self.done(j)['output'])
    def test_standalone_input_and_eof(self):
        j=self.start('import sys\nprint("Ready",flush=True)\nprint(sum(map(int,sys.stdin.read().split())))')
        self.until(j,lambda s:'Ready' in s['output'] and s['acceptsInput'])
        j.send('10');j.send('20');j.send(eof=True)
        r=self.done(j);self.assertEqual(r['status'],'ok');self.assertIn('30',r['output'])
    def test_batch_stays_compatible(self):
        for persistent in [False,True]:
            j=self.start('import sys\nprint(sys.stdin.read().strip())',persistent=persistent,stdin='hello\nworld')
            r=self.done(j);self.assertEqual(r['status'],'ok');self.assertIn('hello\nworld',r['output'])
    def test_stop_kernel(self):
        j=self.start('x=99\ninput("Wait")',persistent=True)
        self.until(j,lambda s:s['waiting']);j.cancelled.set()
        self.assertEqual(self.done(j)['status'],'stopped')
        j=self.start('x',persistent=True)
        self.assertEqual(self.done(j)['status'],'error')
    def test_stop_subprocess(self):
        j=self.start('import time\nprint("ready",flush=True)\nwhile True: time.sleep(0.1)')
        self.until(j,lambda s:'ready' in s['output']);j.cancelled.set()
        self.assertEqual(self.done(j)['status'],'stopped')
    def test_compiled_and_node_input(self):
        candidates={
          'c':'#include <stdio.h>\nint main(void){int n; printf("Ready\\n"); fflush(stdout); scanf("%d",&n); printf("%d\\n",n+1);}',
          'cpp':'#include <iostream>\nint main(){int n; std::cout<<"Ready"<<std::endl;std::cin>>n;std::cout<<n+1<<std::endl;}',
          'java':'public class Main { public static void main(String[] args){ System.out.println("Ready"); java.util.Scanner s=new java.util.Scanner(System.in);System.out.println(s.nextInt()+1); }}',
          'javascript':'const rl=require("node:readline").createInterface({input:process.stdin,output:process.stdout}); console.log("Ready");rl.question("",x=>{console.log(Number(x)+1);rl.close()})'}
        for lang,code in candidates.items():
            if not app.runtimes()[lang]:continue
            with self.subTest(lang=lang):
                j=self.start(code,lang,timeout=30)
                self.until(j,lambda s:s['acceptsInput'] and 'Ready' in s['output'])
                j.send('41')
                if lang=='javascript':
                    self.until(j,lambda s:'42' in s['output'] or s['state']=='done')
                    if j.snapshot()['acceptsInput']:j.send(eof=True)
                r=self.done(j);self.assertEqual(r['status'],'ok',r);self.assertIn('42',r['output'])
    def test_compile_error_stage(self):
        if not app.runtimes()['c']:self.skipTest('C compiler missing')
        j=self.start('int main(){missing}', 'c')
        r=self.done(j);self.assertEqual(r['status'],'error');self.assertEqual(r['phase'],'compiling')
    def test_runtime_doctor(self):
        d=execution.versions();self.assertTrue(d['tools']['python']['ready']);self.assertIn('Java compiler',d['tools']['java']['components']);self.assertIn('numpy',d['packages'])
    def test_queue_same_kernel(self):
        one=self.start('a=int(input("A: "))',persistent=True)
        self.until(one,lambda s:s['waiting'])
        two=self.start('print(a*2)',persistent=True)
        self.until(two,lambda s:s['state']=='queued')
        one.send('21');self.assertEqual(self.done(one)['status'],'ok')
        self.assertIn('42',self.done(two)['output'])

if __name__=='__main__':unittest.main()
