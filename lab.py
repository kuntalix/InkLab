"""InkLab v3 local coding and revision services. All execution is trusted-local."""
import atexit, base64, json, os, pathlib, queue, re, secrets, shutil, subprocess, tempfile, threading, time
import runtime
A=ADV=EXEC=None
SHELLS={}
DEBUGS={}
LOCK=threading.RLock()
MAX_TRACE=300
EXT={'python':'py','java':'java','cpp':'cpp','c':'c','javascript':'js','sql':'sql','html':'html','go':'go','rust':'rs','kotlin':'kt','powershell':'ps1'}
def init(app,advanced,execution):
    global A,ADV,EXEC
    A,ADV,EXEC=app,advanced,execution
    atexit.register(close_all)

def strip_java(code):
    # Keep offsets and newlines while ignoring comments and strings.
    return re.sub(r'//[^\n]*|/\*[\s\S]*?\*/|"""[\s\S]*?"""|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'',lambda m:re.sub(r'[^\n]',' ',m.group()),code)
def java_name(code):
    cleaned=strip_java(code)
    m=re.search(r'\bpublic\s+(?:(?:final|abstract|sealed|strictfp)\s+)*(?:class|record|enum|interface)\s+([A-Za-z_$][\w$]*)',cleaned)
    if not m:m=re.search(r'\b(?:class|record|enum|interface)\s+([A-Za-z_$][\w$]*)',cleaned)
    return m.group(1) if m else 'Main'
def java_main(code):
    cleaned=strip_java(code)
    m=re.search(r'\bstatic\s+(?:final\s+)?void\s+main\s*\(',cleaned)
    if not m:return None
    # Walk braces to find the closest enclosing type, not the first helper.
    stack=[];pending=None
    for token in re.finditer(r'\b(?:class|record|enum|interface)\s+([A-Za-z_$][\w$]*)|[{}]',cleaned[:m.start()]):
        if token.group(1):pending=token.group(1)
        elif token.group()=='{':stack.append(pending);pending=None
        elif stack:stack.pop()
    return next((x for x in reversed(stack) if x),java_name(code))
def java_package(code):
    m=re.search(r'\bpackage\s+([\w.]+)\s*;',strip_java(code))
    return (m.group(1)+'.') if m else ''
def java_sources(data):
    code=data.get('code','')
    if not isinstance(code,str):raise ValueError('Invalid Java code')
    filename=java_name(code)+'.java'
    files={filename:code}
    extra=data.get('files',[])
    if not isinstance(extra,list) or len(extra)>20:raise ValueError('At most 20 additional Java source files')
    for item in extra:
        name=item.get('name','');source=item.get('code','')
        if not isinstance(name,str) or not re.fullmatch(r'[A-Za-z_$][\w$]*\.java',name):raise ValueError('Use a simple Java filename, e.g. Helper.java')
        if not isinstance(source,str) or len(source)>300000:raise ValueError('Invalid Java source file')
        if name.casefold() in {x.casefold() for x in files}:raise ValueError('Duplicate Java source filename: '+name)
        files[name]=source
    if sum(len(x) for x in files.values())>1000000:raise ValueError('Java workspace is too large')
    return files
def jars(data):
    paths=data.get('jars',[])
    if not isinstance(paths,list) or len(paths)>20:raise ValueError('Select up to 20 local JARs')
    output=[]
    for s in paths:
        if not isinstance(s,str):raise ValueError('Invalid JAR path')
        p=pathlib.Path(s)
        if not p.is_absolute() or p.suffix.lower()!='.jar' or not p.is_file():raise ValueError('JAR missing: '+s)
        output.append(str(p))
    return output
HELPERS='''
class ListNode { int val; ListNode next; ListNode() {} ListNode(int x) { val=x; } ListNode(int x,ListNode n){val=x;next=n;} }
class TreeNode { int val; TreeNode left,right; TreeNode(){} TreeNode(int x){val=x;} TreeNode(int x,TreeNode l,TreeNode r){val=x;left=l;right=r;} }
'''
HARNESS='''
class InkLabRunner {
    static String render(Object o) {
        if(o==null)return "null";
        if(o.getClass().isArray()){
            java.util.ArrayList<String> list=new java.util.ArrayList<>();
            for(int i=0;i<java.lang.reflect.Array.getLength(o);i++)list.add(render(java.lang.reflect.Array.get(o,i)));
            return "["+String.join(", ",list)+"]";
        }
        return String.valueOf(o);
    }
    public static void main(String[] args) {
        System.out.println(render(EXPRESSION));
    }
}
'''
NODE_UTILS='''
    static ListNode list(int... vals){
        ListNode dummy=new ListNode(0),t=dummy;
        for(int v:vals){t.next=new ListNode(v);t=t.next;}
        return dummy.next;
    }
    static TreeNode tree(Integer... vals){
        if(vals.length==0||vals[0]==null)return null;
        TreeNode root=new TreeNode(vals[0]);
        java.util.Queue<TreeNode> q=new java.util.LinkedList<>();q.add(root);int i=1;
        while(!q.isEmpty()&&i<vals.length){
            TreeNode n=q.remove();
            if(vals[i]!=null){n.left=new TreeNode(vals[i]);q.add(n.left);}i++;
            if(i<vals.length){if(vals[i]!=null){n.right=new TreeNode(vals[i]);q.add(n.right);}i++;}
        }
        return root;
    }
    static String listView(ListNode n){
        java.util.List<String> out=new java.util.ArrayList<>();
        java.util.Set<ListNode> seen=java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
        while(n!=null&&out.size()<2000){if(!seen.add(n)){out.add("cycle");break;}out.add(String.valueOf(n.val));n=n.next;}
        return out.toString();
    }
    static String treeView(TreeNode root){
        java.util.List<String> out=new java.util.ArrayList<>();
        java.util.Queue<TreeNode> q=new java.util.LinkedList<>();q.add(root);
        java.util.Set<TreeNode> seen=java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
        while(!q.isEmpty()&&out.size()<2000){
            TreeNode n=q.remove();
            if(n==null){out.add("null");continue;}
            if(!seen.add(n)){out.add("cycle");continue;}
            out.add(String.valueOf(n.val));q.add(n.left);q.add(n.right);
        }
        while(!out.isEmpty()&&out.get(out.size()-1).equals("null"))out.remove(out.size()-1);
        return out.toString();
    }
'''
def run_java(data,job,cwd,execute):
    mode=data.get('javaMode','program')
    if mode=='notebook':
        if not job:return {'status':'error','output':'Use Run cell for Java notebook mode.'}
        return java_notebook(data,job)
    files=java_sources(data)
    if mode=='dsa':
        if not data.get('expression','').strip():return {'status':'error','output':'Enter a Java call expression in DSA mode or add test cases, e.g. new Solution().sum(new int[]{1,2}).'}
        if any(java_package(c) for c in files.values()):return {'status':'error','output':'DSA mode expects classes without a package declaration.'}
        if 'InkLabRunner.java' in files:raise ValueError('InkLabRunner.java is reserved for DSA mode')
        # Only supply helpers when explicitly enabled; no duplicate class injection.
        if data.get('nodeHelpers'):
            added=HELPERS
            if any(re.search(r'\bclass\s+ListNode\b',strip_java(c)) for c in files.values()):added=added[added.index('\nclass TreeNode'):]
            if any(re.search(r'\bclass\s+TreeNode\b',strip_java(c)) for c in files.values()):added=added.split('\nclass TreeNode')[0]
            if added.strip():files['InkLabNodes.java']=added
        harness=HARNESS
        if data.get('nodeHelpers'):
            harness=harness.replace('static String render(Object o) {',NODE_UTILS+'\nstatic String render(Object o) {\nif(o instanceof ListNode) return listView((ListNode)o);\nif(o instanceof TreeNode) return treeView((TreeNode)o);')
        files['InkLabRunner.java']=harness.replace('EXPRESSION',data['expression'].strip().rstrip(';'))
        main='InkLabRunner'
    else:
        if mode!='program':raise ValueError('Unknown Java mode')
        main=data.get('mainClass','').strip()
        if main and not re.fullmatch(r'[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*',main):raise ValueError('Invalid main class')
        if not main:
            found=[java_package(c)+m for c in files.values() if (m:=java_main(c))]
            main=found[0] if found else java_package(data['code'])+java_name(data['code'])
    cp=os.pathsep.join(['.',*jars(data)])
    for name,code in files.items():(cwd/name).write_text(code,encoding='utf8')
    compiled=execute([runtime.resolve('javac'),'-encoding','UTF-8','-cp',cp,'-d','.',*files],stage='compiling')
    if compiled['status']!='ok':return compiled
    return execute([runtime.resolve('java'),'-Dfile.encoding=UTF-8','-cp',cp,main],data.get('stdin',''))

# JShell is a real Java session; notebook variables live until reset/stop/exit.
class JavaShell:
    def __init__(self,data):
        self.temp=tempfile.TemporaryDirectory(prefix='inklab-jshell-')
        self.java=runtime.resolve('java')
        self.jars=jars(data)
        self.lock=threading.Lock();self.q=queue.Queue(maxsize=100)
        args=[self.java,'--add-modules','jdk.jshell',str(A.ROOT/'InkLabShell.java'),os.pathsep.join(self.jars)]
        flags={'start_new_session':True} if os.name!='nt' else {'creationflags':subprocess.CREATE_NEW_PROCESS_GROUP}
        self.proc=subprocess.Popen(args,cwd=self.temp.name,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf8',errors='replace',env=runtime.env_for(args),**flags)
        self.closed=False
        def reader():
            try:
                for line in self.proc.stdout:
                    if self.closed:break
                    try:self.q.put(line,timeout=1)
                    except queue.Full:break
            finally:
                try:self.q.put(None,timeout=1)
                except queue.Full:pass
        threading.Thread(target=reader,daemon=True).start()
    def close(self):
        if self.closed:return
        self.closed=True
        EXEC.Job.stop_process(None,self.proc)
        try:self.proc.wait(timeout=3)
        except subprocess.TimeoutExpired:pass
        for stream in (self.proc.stdin,self.proc.stdout):
            try:stream.close()
            except OSError:pass
        self.temp.cleanup()
    def run(self,data,job):
        job.phase('queued',False)
        while not self.lock.acquire(timeout=.1):
            if job.cancelled.is_set():return {'status':'stopped','output':'Queued Java cell cancelled.'}
        try:
            if self.closed or self.proc.poll() is not None:return {'status':'error','output':'Java notebook kernel exited. Run again to restart.'}
            text=base64.b64encode(data['code'].encode('utf8')).decode('ascii')
            self.proc.stdin.write(text+'\n');self.proc.stdin.flush()
            job.phase('running',False)
            end=time.monotonic()+job.timeout
            variables=[]
            while time.monotonic()<end and not job.cancelled.is_set():
                try:line=self.q.get(timeout=.1)
                except queue.Empty:continue
                if line is None:
                    self.close();return {'status':'error','output':job.output()+'\nJava kernel exited unexpectedly.'}
                if line.startswith('INKLAB|'):
                    parts=line.rstrip('\n').split('|')
                    kind=parts[1]
                    if kind=='OUT':
                        job.append(base64.b64decode(parts[2]).decode('utf8','replace'))
                    elif kind=='VAR':
                        variables.append({'name':base64.b64decode(parts[2]).decode(),'type':base64.b64decode(parts[3]).decode(),'value':base64.b64decode(parts[4]).decode('utf8','replace')})
                    elif kind=='DONE':return {'status':'ok' if parts[2]=='ok' else 'error','output':job.output(),'variables':variables}
                else:job.append(line)
            self.close()
            return {'status':'stopped' if job.cancelled.is_set() else 'timeout','output':job.output()+'\n[Java notebook session reset]'}
        except (OSError,ValueError) as e:
            self.close();return {'status':'error','output':job.output()+'\n'+str(e)}
        finally:self.lock.release()
def java_notebook(data,job):
    nb=A.validate_id(data.get('id'))
    if data.get('stdin'):return {'status':'error','output':'Notebook mode does not read stdin. Use Full program for Scanner input.'}
    if not runtime.resolve('jshell'):return {'status':'error','output':'JShell is not available. Select a full JDK 9+ in Runtime settings.'}
    with LOCK:
        shell=SHELLS.get(nb)
        if shell and (shell.closed or shell.proc.poll() is not None or shell.java!=runtime.resolve('java') or shell.jars!=jars(data)):
            if shell.lock.locked():raise ValueError('Stop Java notebook execution before changing JDK or dependencies.')
            shell.close();SHELLS.pop(nb,None);shell=None
        if shell is None:
            if len(SHELLS)>=2:raise ValueError('Two Java notebook kernels are already active. Reset an unused one (8 GB RAM mode).')
            shell=SHELLS[nb]=JavaShell(data)
    return shell.run(data,job)
def reset_java(nb):
    A.validate_id(nb)
    with LOCK:
        shell=SHELLS.get(nb)
        if shell:
            if not shell.lock.acquire(blocking=False):raise ValueError('Stop the running Java cell first')
            try:SHELLS.pop(nb,None);shell.close()
            finally:shell.lock.release()
    return {'ok':True}

def run_tests(data,job):
    cases=data.get('cases',[])
    if data.get('lang') not in ('java','python','cpp','c','javascript','go','rust','kotlin'):raise ValueError('Test cases require a program language')
    if not isinstance(cases,list) or not 1<=len(cases)<=8:raise ValueError('Provide 1–8 test cases')
    if data.get('javaMode')=='notebook':raise ValueError('Test cases run isolated programs, not notebook kernels.')
    job.batch=True
    job.phase('testing',False)
    results=[]
    deadline=time.monotonic()+300
    per_case=job.timeout
    # Each case gets a fresh isolated run, including empty stdin (closed pipe).
    for i,case in enumerate(cases):
        if job.cancelled.is_set() or time.monotonic()>=deadline:break
        job.timeout=max(5,min(per_case,int(deadline-time.monotonic())))
        if not isinstance(case,dict):raise ValueError('Invalid test case')
        with job.lock:job.chunks=[];job.count=0;job.truncated=False
        args={**data,'task':'','persistent':False,'stdin':str(case.get('input','')),'expression':str(case.get('expression',data.get('expression','')))}
        if len(args['stdin'])>200000 or len(args['expression'])>20000:raise ValueError('Test case too large')
        t=time.monotonic()
        result=A.run_code(args,job)
        duration=round((time.monotonic()-t)*1000)
        actual=result.get('programOutput',result.get('output','')) if result.get('phase')=='running' else result.get('output','')
        expected=str(case.get('expected',''))
        normalize=lambda s:'\n'.join(l.rstrip() for l in s.replace('\r\n','\n').strip().split('\n'))
        # Benchmark-only cases have no assertion, even if actual output is empty.
        passed=None if case.get('benchmark') else result.get('status')=='ok' and normalize(actual)==normalize(expected)
        results.append({'name':str(case.get('name') or ('Case '+str(i+1)))[:100],'actual':actual[:16000],'expected':expected[:16000],'passed':passed,'status':result.get('status'),'elapsedMs':duration})
        if result.get('phase')=='compiling' and result.get('status')!='ok':break
    total=sum(x['passed'] is True for x in results);checked=sum(x['passed'] is not None for x in results)
    summary='\n'.join(f"{x['name']}: "+('PASS' if x['passed'] is True else 'FAIL' if x['passed'] is False else x['status'].upper())+f" ({x['elapsedMs']} ms)" for x in results)
    return {'status':'stopped' if job.cancelled.is_set() else 'ok' if len(results)==len(cases) and all(x['status']=='ok' and x['passed'] is not False for x in results) else 'error','output':summary,'tests':results,'passed':total,'checked':checked}

def diagnostic(data):
    code=str(data.get('code',''));lang=data.get('lang');output=str(data.get('output',''))
    items=[]
    if lang=='java':
        for m in re.finditer(r'(?m)^[ \t]*import\s+java\.\*\s*;',code):
            items.append({'line':code.count('\n',0,m.start())+1,'message':'java.* does not import subpackages. Scanner, ArrayList and common collections live in java.util.','before':m.group(),'after':m.group().replace('java.*','java.util.*')})
        known={'Scanner':'java.util.Scanner','ArrayList':'java.util.ArrayList','HashMap':'java.util.HashMap','HashSet':'java.util.HashSet','Arrays':'java.util.Arrays','Collections':'java.util.Collections','List':'java.util.List','Map':'java.util.Map','Set':'java.util.Set','Queue':'java.util.Queue','Deque':'java.util.Deque','ArrayDeque':'java.util.ArrayDeque','PriorityQueue':'java.util.PriorityQueue','LinkedList':'java.util.LinkedList','Random':'java.util.Random','BufferedReader':'java.io.BufferedReader','InputStreamReader':'java.io.InputStreamReader','BigInteger':'java.math.BigInteger'}
        cleaned=strip_java(code)
        for name,path in known.items():
            if re.search(r'\b'+name+r'\b',cleaned) and not re.search(r'\b(?:class|interface|enum|record)\s+'+name+r'\b',cleaned) and not re.search(r'\bimport\s+'+re.escape(path.rsplit('.',1)[0])+r'\.(?:'+name+r'|\*)\s*;',cleaned) and not re.search(re.escape(path),cleaned):
                package=re.search(r'(?m)^\s*package\s+[\w.]+\s*;',code)
                pos=package.end() if package else 0
                items.append({'line':1,'message':'Possible missing import: '+path,'insert':'\nimport '+path+';\n' if pos else 'import '+path+';\n','position':pos})
    if lang=='python':
        import ast
        try:ast.parse(code)
        except SyntaxError as e:items.append({'line':e.lineno or 1,'message':e.msg})
    rules=[('EOFError','Your program reached the end of standard input. Provide all input values or use live input.'),('NoSuchElementException','Scanner tried to read past the available input. Check the number of values.'),('InputMismatchException','Scanner received a value of the wrong type.'),('ArrayIndexOutOfBoundsException','An array index was outside its valid range (0 to length - 1).'),('IndexError','A list or sequence index is out of range.'),('NullPointerException','A reference is null when a method or field is accessed.'),('ModuleNotFoundError','The selected Python interpreter cannot find a module. Install it in that interpreter or change runtime.'),('cannot find symbol','Compiler cannot resolve a name. Check spelling, declarations, imports and dependencies.'),('undefined reference','Linker cannot find a function or library definition.'),('class, interface, enum, or record expected','Check misplaced braces or code written outside a class.'),('main method not found','Use a valid public static void main(String[] args) or select Java Notebook mode.'),('package java does not exist','Use the actual package, e.g. java.util.Scanner. Java imports are not recursive.')]
    for needle,hint in rules:
        if needle.lower() in output.lower():items.append({'line':0,'message':hint})
    return {'items':items[:12]}

# Real local library member information for the active Monaco editor.
JAVA_TYPES={'System.out':'java.io.PrintStream','System.err':'java.io.PrintStream','System':'java.lang.System','Math':'java.lang.Math','String':'java.lang.String','StringBuilder':'java.lang.StringBuilder','Integer':'java.lang.Integer','Long':'java.lang.Long','Double':'java.lang.Double','Object':'java.lang.Object','Scanner':'java.util.Scanner','Arrays':'java.util.Arrays','Collections':'java.util.Collections','ArrayList':'java.util.ArrayList','List':'java.util.List','HashMap':'java.util.HashMap','Map':'java.util.Map','HashSet':'java.util.HashSet','Set':'java.util.Set','Queue':'java.util.Queue','Deque':'java.util.Deque','ArrayDeque':'java.util.ArrayDeque','LinkedList':'java.util.LinkedList','PriorityQueue':'java.util.PriorityQueue','TreeMap':'java.util.TreeMap','TreeSet':'java.util.TreeSet','Random':'java.util.Random','BufferedReader':'java.io.BufferedReader'}
from functools import lru_cache
@lru_cache(maxsize=80)
def javap_members(java,tool,typename,classpath):
    try:
        args=[tool] if tool else [java,'-m','jdk.jdeps/com.sun.tools.javap.Main']
        if classpath:args+=['-classpath',classpath]
        result=subprocess.run([*args,'-public',typename],capture_output=True,text=True,encoding='utf8',errors='replace',timeout=4,env=runtime.env_for([java]))
        if result.returncode:return []
        items={}
        for line in result.stdout.splitlines():
            m=re.search(r'\b([A-Za-z_$][\w$]*)\s*\(',line)
            if m:
                name=m.group(1)
                if name==typename.rsplit('.',1)[-1]:continue
                items.setdefault(name,{'label':name,'detail':line.strip()[:250],'kind':'method'})
            elif line.strip().endswith(';'):
                f=re.search(r'\b([A-Za-z_$][\w$]*)\s*;',line)
                if f:items.setdefault(f.group(1),{'label':f.group(1),'detail':line.strip()[:250],'kind':'field'})
        return list(items.values())[:200]
    except (OSError,subprocess.SubprocessError):return []
def editor_completions(data):
    lang=data.get('lang');code=data.get('code','');pos=data.get('position')
    if not isinstance(code,str) or len(code)>100000 or type(pos) is not int or not 0<=pos<=len(code):return {'items':[]}
    prefix=re.search(r'[A-Za-z_$][\w$]*$',code[:pos]);prefix=prefix.group() if prefix else ''
    start=pos-len(prefix)
    if lang=='java':
        m=re.search(r'([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\.$',code[:start])
        if not m:return {'items':[]}
        receiver=m.group(1);typename=JAVA_TYPES.get(receiver)
        if not typename and '.' not in receiver:
            decl=re.search(r'\b([A-Za-z_$][\w$.]*)(?:\s*<[^;{}=()]*>)?\s+'+re.escape(receiver)+r'\b',strip_java(code))
            if decl:
                name=decl.group(1);typename=JAVA_TYPES.get(name) or (name if '.' in name else None)
                if not typename:
                    imp=re.search(r'\bimport\s+([\w.]+\.'+re.escape(name)+r')\s*;',code)
                    if imp:typename=imp.group(1)
        if not typename or not re.fullmatch(r'[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*',typename) or not runtime.resolve('java'):return {'items':[]}
        cp=os.pathsep.join(jars(data))
        root=runtime.jdk_root();tool=runtime.jdk_component(root,'javap') if root else None
        items=javap_members(runtime.resolve('java'),tool,typename,cp)
        return {'items':[x for x in items if x['label'].lower().startswith(prefix.lower())][:35]}
    if lang=='python' and runtime.resolve('python'):
        try:
            req={'code':code,'line':code.count('\n',0,pos)+1,'column':len(code[:pos].rsplit('\n',1)[-1])}
            r=subprocess.run([runtime.resolve('python'),'-u',str(A.ROOT/'completion_worker.py')],input=json.dumps(req),capture_output=True,text=True,encoding='utf8',errors='replace',timeout=4)
            items=json.loads(r.stdout)
            return {'items':items[:30] if isinstance(items,list) else []}
        except (OSError,ValueError,subprocess.SubprocessError):pass
    return {'items':[]}
def export_sources(d):
    lang=d.get('lang')
    if lang not in EXT:raise ValueError('Unknown language')
    code=d.get('code','')
    if not isinstance(code,str) or len(code)>500000:raise ValueError('Invalid source')
    files=java_sources(d) if lang=='java' else {'main.'+EXT[lang]:code}
    return files
def open_vscode(data):
    exe=runtime.resolve('vscode')
    if not exe:raise ValueError('VS Code not found. Set its Code.exe or code executable in Runtime settings.')
    nb=A.validate_id(data['id']);cell=A.validate_id(data['cell'])
    # Every export uses a new directory: never overwrite files edited outside InkLab.
    folder=ADV.meta_dir()/'source-exports'/nb/cell/(str(time.time_ns()))
    folder.mkdir(parents=True)
    for name,src in export_sources(data).items():(folder/name).write_text(src,encoding='utf8')
    subprocess.Popen([exe,str(folder)],cwd=str(folder),stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    return {'path':str(folder)}
def terminal(data,job):
    exe=runtime.resolve('powershell')
    if not exe:return {'status':'error','output':'PowerShell not installed or configured.'}
    nb=A.validate_id(data['id'])
    cwd=ADV.meta_dir()/'terminal'/nb;cwd.mkdir(parents=True,exist_ok=True)
    job.append('PowerShell command stream. Type a command; use Send EOF or Stop to close.\nWorkspace: '+str(cwd)+'\n')
    return job.process([exe,'-NoLogo','-NoProfile','-Command','-'],str(cwd),stage='running')

class DebugSession:
    def __init__(self,data):
        self.id=secrets.token_urlsafe(16);self.tmp=tempfile.TemporaryDirectory(prefix='inklab-debug-')
        self.proc=None;self.done=False;self.paused=False;self.output='';self.trace=[];self.current=None;self.error='';self.status='running';self.started=time.monotonic();self.lock=threading.RLock();self.closed=False
        req=pathlib.Path(self.tmp.name)/'request.json'
        req.write_text(json.dumps({'code':data['code'],'stdin':data.get('stdin',''),'breakpoints':data.get('breakpoints',[]),'mode':data.get('mode','step')}),encoding='utf8')
        args=[runtime.resolve('python'),'-u',str(A.ROOT/'debug_worker.py'),str(req)]
        flags={'start_new_session':True} if os.name!='nt' else {'creationflags':subprocess.CREATE_NEW_PROCESS_GROUP}
        try:self.proc=subprocess.Popen(args,cwd=self.tmp.name,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf8',errors='replace',env=runtime.env_for(args),**flags)
        except Exception:self.tmp.cleanup();raise
        threading.Thread(target=self.read,daemon=True).start()
        threading.Thread(target=self.watch,daemon=True).start()
    def read(self):
        try:
            for line in self.proc.stdout:
                with self.lock:
                    try:m=json.loads(line)
                    except ValueError:self.output=(self.output+line)[-80000:];continue
                    if not isinstance(m,dict):continue
                    kind=m.get('event')
                    if kind=='out':self.output=(self.output+m.get('text',''))[-80000:]
                    elif kind=='line':
                        self.current=m['frame'];self.trace.append(self.current);self.trace=self.trace[-MAX_TRACE:];self.paused=bool(m.get('paused'));self.status='paused' if self.paused else 'running'
                    elif kind=='done':
                        self.status=m.get('status','ok');self.error=m.get('error','');self.paused=False;break
        finally:self.close()
    def watch(self):
        while not self.done:
            if time.monotonic()-self.started>300:
                with self.lock:self.status='stopped';self.error='Debug session expired after five minutes.'
                self.close();return
            time.sleep(.25)
    def close(self):
        with self.lock:
            if self.closed:return
            self.closed=True;self.paused=False
            if self.status in ('running','paused'):self.status='stopped'
        EXEC.Job.stop_process(None,self.proc)
        try:self.proc.wait(timeout=3)
        except subprocess.TimeoutExpired:pass
        for stream in (self.proc.stdin,self.proc.stdout):
            try:stream.close()
            except OSError:pass
        self.tmp.cleanup()
        with self.lock:self.done=True
        A.RUN_LOCK.release()
    def snapshot(self):
        with self.lock:return {'id':self.id,'status':self.status,'paused':self.paused,'done':self.done,'output':self.output,'frame':self.current,'trace':list(self.trace),'error':self.error}
    def command(self,action):
        with self.lock:
            if action=='stop':
                self.status='stopped';threading.Thread(target=self.close,daemon=True).start();return
            if not self.paused or self.done:raise ValueError('Debugger is not paused')
            if action not in ('step','continue'):raise ValueError('Unknown debugger action')
            self.paused=False;self.status='running'
            self.proc.stdin.write(action+'\n');self.proc.stdin.flush()
def debug_start(data):
    if not runtime.resolve('python'):raise ValueError('Configure Python first')
    if not isinstance(data.get('code'),str) or len(data['code'])>100000:raise ValueError('Debug code limit: 100,000 characters')
    if not isinstance(data.get('stdin',''),str) or len(data.get('stdin',''))>200000:raise ValueError('Invalid standard input')
    bp=data.get('breakpoints',[])
    if not isinstance(bp,list) or len(bp)>100 or any(type(n) is not int or n<1 or n>100000 for n in bp):raise ValueError('Invalid breakpoints')
    with LOCK:
        for k in list(DEBUGS):
            if DEBUGS[k].done:DEBUGS.pop(k)
        if DEBUGS:raise ValueError('Close the active debugger first')
        if not A.RUN_LOCK.acquire(blocking=False):raise ValueError('Stop a running cell first')
        try:s=DebugSession(data)
        except Exception:A.RUN_LOCK.release();raise
        DEBUGS[s.id]=s
        return s.snapshot()
def close_all():
    with LOCK:
        for shell in list(SHELLS.values()):
            try:shell.close()
            except Exception:pass
        SHELLS.clear()
        for d in list(DEBUGS.values()):
            try:d.close()
            except Exception:pass
        DEBUGS.clear()
def runtime_test(data):
    lang=data.get('lang')
    samples={
        'python':'print(int(input())+1)',
        'java':'import java.util.Scanner; public class Main {public static void main(String[] args){System.out.println(new Scanner(System.in).nextInt()+1);}}',
        'c':'#include <stdio.h>\nint main(void){int n;scanf("%d",&n);printf("%d\\n",n+1);return 0;}',
        'cpp':'#include <iostream>\nint main(){int n;std::cin>>n;std::cout<<n+1<<std::endl;}',
        'javascript':'const n = Number(require("fs").readFileSync(0,"utf8"));console.log(n+1);',
        'go':'package main\nimport "fmt"\nfunc main(){var n int;fmt.Scan(&n);fmt.Println(n+1)}',
        'rust':'use std::io; fn main(){let mut s=String::new();io::stdin().read_line(&mut s).unwrap();println!("{}",s.trim().parse::<i32>().unwrap()+1);}',
        'kotlin':'fun main(){println(readln().toInt()+1)}',
        'powershell':'Write-Output (41+1)','sql':'SELECT 42 AS answer;','html':'<h1>42</h1>'
    }
    if lang not in samples:raise ValueError('No execution test for this tool')
    if not A.RUN_LOCK.acquire(blocking=False):raise ValueError('Stop a running cell first')
    try:
        res=A.run_code({'lang':lang,'code':samples[lang],'stdin':'41\n'})
        res['verified']=res['status']=='ok' and (lang=='html' or any(line.strip()=='42' for line in res.get('output','').splitlines()))
        return res
    finally:A.RUN_LOCK.release()
def dispatch(path,data):
    if path=='/api/runtime/save':
        return {'settings':runtime.save_settings(data.get('settings',{}))}
    if path=='/api/runtime/choose':return runtime.choose(data.get('key'))
    if path=='/api/runtime/test':return runtime_test(data)
    if path=='/api/runtime/jar':
        import sys
        r=subprocess.run([sys.executable,str(A.ROOT/'choose_path.py'),'jar'],capture_output=True,text=True,timeout=180)
        if r.returncode:raise ValueError('Native file picker unavailable; paste the JAR path.')
        return {'path':r.stdout.strip()}
    if path=='/api/java/reset':return reset_java(data['id'])
    if path=='/api/diagnostics':return diagnostic(data)
    if path=='/api/editor/completions':return editor_completions(data)
    if path=='/api/source/export':return {'files':export_sources(data)}
    if path=='/api/source/vscode':return open_vscode(data)
    if path=='/api/debug/start':return debug_start(data)
    if path in ('/api/debug/poll','/api/debug/command'):
        with LOCK:s=DEBUGS.get(data.get('id'))
        if not s:raise ValueError('Debug session expired')
        if path.endswith('command'):s.command(data.get('action'))
        return s.snapshot()
    if path=='/api/editor/status':return {'installed':(A.STATIC/'vendor'/'monaco'/'vs'/'loader.js').is_file()}
    return None
