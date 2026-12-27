"""Bounded localhost execution sessions: live output, input, EOF and cancellation."""
import runtime
import atexit, codecs, importlib.util, os, queue, secrets, signal, sqlite3, subprocess, sys, threading, time
A=None
ADV=None
JOBS={}
LOCK=threading.RLock()
MAX_OUTPUT=120000

def init(app,advanced):
    global A,ADV
    A,ADV=app,advanced
    atexit.register(stop_all)

class Job:
    def __init__(self,data):
        self.id=secrets.token_urlsafe(18)
        self.data=data
        self.lang=data['lang']
        self.owner=data.get('id','')
        self.batch=bool(data.get('stdin',''))
        self.timeout=max(5,min(300,int(data.get('timeout',60))))
        self.started=time.monotonic()
        self.finished=None
        self.result=None
        self.stage='starting'
        self.waiting=False
        self.accepts_input=False
        self.eof=False
        self.chunks=[]
        self.count=0
        self.truncated=False
        self.cancelled=threading.Event()
        self.lock=threading.RLock()
        self.inputs=queue.Queue(maxsize=64)
        self.sent=0
        self.proc=None
    def append(self,s):
        if not s:return
        with self.lock:
            room=MAX_OUTPUT-self.count
            if room>0:
                chunk=s[:room];self.chunks.append(chunk);self.count+=len(chunk)
            if len(s)>max(0,room):self.truncated=True
    def output(self):
        with self.lock:return ''.join(self.chunks)+('\n[Output truncated]' if self.truncated else '')
    def phase(self,stage,accepts=False,waiting=False):
        with self.lock:self.stage=stage;self.accepts_input=accepts and not self.eof and not self.batch;self.waiting=waiting
    def snapshot(self):
        with self.lock:
            return {'jobId':self.id,'state':'done' if self.result is not None else self.stage,'waiting':self.waiting,
                    'acceptsInput':self.accepts_input and self.result is None and not self.cancelled.is_set(),
                    'output':self.output(),'elapsedMs':round(((self.finished or time.monotonic())-self.started)*1000),
                    'result':self.result}
    def send(self,line=None,eof=False):
        with self.lock:
            if not self.accepts_input or self.result is not None or self.eof or self.cancelled.is_set():raise ValueError('Input is not available for this execution')
            if eof:
                self.inputs.put_nowait(None);self.eof=True;self.accepts_input=False
            else:
                if not isinstance(line,str) or len(line)>200000 or self.sent+len(line)>200000:raise ValueError('Input limit exceeded (200,000 characters)')
                try:self.inputs.put_nowait(line+'\n')
                except queue.Full:raise ValueError('Input queue is full; wait a moment')
                self.sent+=len(line)
                # No echo: program stdout is not modified and sensitive input isn't stored.
    def wait_for_kernel_input(self):
        # Python's interactive input explicitly pauses its execution time budget.
        self.phase('running',True,True)
        end=time.monotonic()+300
        try:
            while not self.cancelled.is_set() and time.monotonic()<end:
                if self.eof and self.inputs.empty():return None
                try:return self.inputs.get(timeout=.1)
                except queue.Empty:continue
            raise TimeoutError('Input wait exceeded five minutes') if not self.cancelled.is_set() else InterruptedError('Execution stopped')
        finally:self.phase('running',True,False)
    def stop_process(self,proc):
        if proc.poll() is not None:return
        try:
            if os.name=='nt':
                # Kill this program and its children, not unrelated processes.
                subprocess.run(['taskkill','/PID',str(proc.pid),'/T','/F'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=4)
            else:os.killpg(proc.pid,signal.SIGKILL)
        except (OSError,subprocess.SubprocessError):pass
        if proc.poll() is None:
            try:proc.kill()
            except OSError:pass
    def process(self,args,cwd,stdin='',stage='running'):
        """Run a compiler/program with separate reader and writer threads."""
        if self.cancelled.is_set():return {'status':'stopped','output':self.output(),'exitCode':None}
        self.phase(stage,stage=='running')
        with self.lock:stage_start=self.count
        # Compilers have no interactive input. Prefilled input is a batch stream.
        interactive=stage=='running' and not self.batch
        opts={'start_new_session':True} if os.name!='nt' else {'creationflags':subprocess.CREATE_NEW_PROCESS_GROUP}
        env=runtime.env_for(args)
        proc=subprocess.Popen(args,cwd=cwd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,bufsize=0,env=env,**opts)
        self.proc=proc
        def reader():
            dec=codecs.getincrementaldecoder('utf-8')('replace')
            try:
                while True:
                    data=proc.stdout.read(4096)
                    if not data:break
                    self.append(dec.decode(data))
                self.append(dec.decode(b'',final=True))
            except (OSError,ValueError):pass
        def write_all(data):
            view=memoryview(data)
            while view:
                n=proc.stdin.write(view)
                if not n:raise OSError('Input stream closed')
                view=view[n:]
            proc.stdin.flush()
        def writer():
            try:
                if stdin:
                    # Make a single-input batch work even without a final newline.
                    write_all(stdin.encode('utf8'))
                if interactive:
                    while proc.poll() is None and not self.cancelled.is_set():
                        try:s=self.inputs.get(timeout=.1)
                        except queue.Empty:continue
                        if s is None:break
                        write_all(s.encode('utf8'))
            except (OSError,ValueError):pass
            finally:
                try:proc.stdin.close()
                except OSError:pass
        rd=threading.Thread(target=reader,daemon=True);wr=threading.Thread(target=writer,daemon=True);rd.start();wr.start()
        end=time.monotonic()+self.timeout;status=None
        while proc.poll() is None:
            if self.cancelled.wait(.06):status='stopped';break
            if time.monotonic()>=end:status='timeout';break
        if status:self.stop_process(proc)
        try:proc.wait(timeout=5)
        except subprocess.TimeoutExpired:self.stop_process(proc)
        rd.join(timeout=2);wr.join(timeout=1)
        if not rd.is_alive():
            try:proc.stdout.close()
            except OSError:pass
        self.proc=None
        self.phase(stage,False)
        if status=='timeout':self.append('\n[Timed out after '+str(self.timeout)+' seconds]')
        elif status=='stopped':self.append('\n[Execution stopped]')
        status=status or ('ok' if proc.returncode==0 else 'error')
        return {'status':status,'output':self.output(),'programOutput':self.output()[stage_start:] if stage=='running' else '', 'exitCode':proc.returncode,'phase':stage}
    def run(self):
        try:
            if self.data.get('task')=='terminal':
                import lab
                result=lab.terminal(self.data,job=self)
            elif self.data.get('task')=='tests':
                import lab
                result=lab.run_tests(self.data,job=self)
            elif self.data.get('persistent') and self.lang=='python':
                result=ADV.kernel_run(self.data,job=self)
            else:result=A.run_code(self.data,job=self)
            if self.cancelled.is_set() and result.get('status')=='ok':result['status']='stopped'
        except Exception as e:result={'status':'stopped' if self.cancelled.is_set() else 'error','output':self.output()+'\n'+str(e)}
        finally:
            with self.lock:
                self.accepts_input=False;self.waiting=False;self.finished=time.monotonic()
                result['elapsedMs']=round((self.finished-self.started)*1000)
                self.result=result
            A.RUN_LOCK.release()

def start(data):
    if data.get('lang') not in runtime.LANGS:raise ValueError('Unsupported language')
    if not isinstance(data.get('code',''),str) or not isinstance(data.get('stdin',''),str):raise ValueError('Invalid code or input')
    if len(data.get('code',''))>500000 or len(data.get('stdin',''))>200000:raise ValueError('Code or input too large')
    if data.get('persistent'):A.validate_id(data.get('id'))
    job=Job(data)
    with LOCK:
        now=time.monotonic()
        for k,v in list(JOBS.items()):
            if v.finished and now-v.finished>300:JOBS.pop(k,None)
        completed=sorted((v.finished,k) for k,v in JOBS.items() if v.finished)
        for _,k in completed[:-16]:JOBS.pop(k,None)
        if not A.RUN_LOCK.acquire(blocking=False):raise ValueError('Two executions already running; stop or wait for one')
        JOBS[job.id]=job
        threading.Thread(target=job.run,daemon=True).start()
    return job.snapshot()

def lookup(data):
    with LOCK:job=JOBS.get(data.get('jobId'))
    if job is None:raise ValueError('Execution expired; run the cell again')
    return job
def stop_all():
    with LOCK:
        jobs=list(JOBS.values())
    for j in jobs:j.cancelled.set()
    for j in jobs:
        if j.proc:j.stop_process(j.proc)

def versions():
    return {'tools':runtime.details(),'packages':runtime.package_status(),'pythonExecutable':runtime.resolve('python') or sys.executable,'settings':runtime.settings()}

def dispatch(path,data):
    if path=='/api/exec/start':return start(data)
    if path=='/api/exec/poll':return lookup(data).snapshot()
    if path=='/api/exec/input':
        j=lookup(data)
        try:j.send(data.get('line'),bool(data.get('eof')))
        except queue.Full:raise ValueError('Input queue is full; wait a moment')
        return j.snapshot()
    if path=='/api/exec/stop':
        j=lookup(data);j.cancelled.set();return j.snapshot()
    if path=='/api/runtime-details':return versions()
    return None
