"""InkLab: local-first notebook. Python 3.9+, no pip packages required."""
import argparse, contextlib, datetime, json, os, pathlib, re, secrets, shutil, sqlite3, subprocess, sys, tempfile, threading, uuid, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, unquote
import advanced
import practice
import execution
import runtime
import lab
import explorer
import study

ROOT = pathlib.Path(__file__).resolve().parent
DATA = pathlib.Path(os.environ.get('INKLAB_DATA', str(ROOT / 'notebooks'))).resolve()
DATA.mkdir(parents=True, exist_ok=True)
STATIC = ROOT / 'static'
TOKEN = secrets.token_urlsafe(32)
LOCK = threading.RLock()
RUN_LOCK = threading.BoundedSemaphore(2)
MAX_BODY = 64 * 1024 * 1024
MAX_OUTPUT = 120000
TIMEOUT = 15
ID_RE = re.compile(r'^[a-zA-Z0-9_-]{1,80}$')
NOTEBOOK_PATHS = {}
NOTEBOOK_META_CACHE = {}

def stamp(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
def uid(): return uuid.uuid4().hex

def example():
    code_id = uid()
    return {'id': uid(), 'title': 'Getting started', 'updated': stamp(),
        'tasks': [{'id':uid(), 'kind':'Study', 'text':'Run the Python example and change the range', 'done':False},
                  {'id':uid(), 'kind':'Revision', 'text':'Review the example flashcard', 'done':False}],
        'cards': [{'id':uid(), 'front':'Which values does range(1, 6) produce in Python?',
                   'back':'1, 2, 3, 4 and 5. Python excludes the stop value.', 'interval':0,
                   'due':'', 'source':code_id}],
        'cells': [
        {'id':uid(),'type':'text','style':'typed','text':'## Your first Python experiment\nWhat will the last line print? Try to predict it, then choose **Run**. Use **Edit** to change the loop and run it again.'},
        {'id':code_id,'type':'code','lang':'python','code':'for i in range(1, 6):\n    print(i, "→", i * i)','stdin':'','output':None},
        {'id':uid(),'type':'draw','height':320,'paper':'grid','shapes':[
            {'kind':'rect','pts':[[65,65],[265,155]],'color':'#4f46e5','width':3},
            {'kind':'arrow','pts':[[265,110],[395,110]],'color':'#64748b','width':3},
            {'kind':'ellipse','pts':[[395,65],[595,155]],'color':'#0d9488','width':3},
            {'kind':'text','pts':[[100,105]],'color':'#4f46e5','width':2,'text':'Input'},
            {'kind':'text','pts':[[440,105]],'color':'#0d9488','width':2,'text':'Output'}]},
        {'id':uid(),'type':'text','style':'typed','text':'## Make it yours\n- Choose **New notebook** to start a subject or try a template.\n- Use the layers icon on a cell to turn it into a flashcard.\n- Open the **Study planner** for tasks, exams and practice reviews.\n- Open **Settings** to adjust the page, editor and focus timer.'}
    ]}

def validate_id(i):
    if not isinstance(i,str) or not ID_RE.fullmatch(i): raise ValueError('Invalid notebook ID')
    return i

def file_signature(p):
    st=p.stat()
    return (st.st_size,st.st_mtime_ns,st.st_ctime_ns,st.st_ino)

def load_notebook_file(p):
    sig=file_signature(p)
    if sig[0]>MAX_BODY:raise ValueError('Notebook exceeds the 64 MiB limit.')
    n=json.loads(p.read_text(encoding='utf-8-sig'))
    validate_id(n['id'])
    if not isinstance(n.get('title'),str) or not isinstance(n.get('cells'),list):raise ValueError('Not a valid InkLab notebook')
    # Only metadata is cached, never image-heavy notebook contents. Detect edits
    # and replacement at the same pathname using the filesystem fingerprint.
    if sig==file_signature(p):NOTEBOOK_META_CACHE[p]=(sig,{'id':n['id'],'title':n['title'],'updated':str(n.get('updated','')),'count':len(n['cells'])})
    return n

def notebook_metadata(p):
    sig=file_signature(p);cached=NOTEBOOK_META_CACHE.get(p)
    if sig[0]>MAX_BODY:raise ValueError('Notebook exceeds the 64 MiB limit.')
    if cached is not None and cached[0]==sig:return cached[1]
    n=load_notebook_file(p)
    return {'id':n['id'],'title':n['title'],'updated':str(n.get('updated','')),'count':len(n['cells'])}

def scan_notebooks():
    """Index real workspace directories and explicitly opened external notebooks."""
    found={}
    sources=[]
    for base,dirs,files in explorer.walk_workspace():
        sources.extend(base/name for name in files if name.lower().endswith('.json') and not name.startswith('.'))
    refs=explorer.linked()
    sources.extend(pathlib.Path(p) for p in refs.values() if isinstance(p,str))
    # Prune deleted and moved paths; do not retain any notebook images in the index.
    current=set(sources)
    for old in list(NOTEBOOK_META_CACHE):
        if old not in current:NOTEBOOK_META_CACHE.pop(old,None)
    for p in sources:
        try:
            if not p.is_file() or explorer.is_link(p):continue
            n=notebook_metadata(p);i=n['id'];external=not explorer.inside(p)
            if external and refs.get(i)!=str(p):continue
            row={'id':i,'title':n['title'],'updated':str(n.get('updated','')),'count':n['count'],'folder':explorer.actual_folder(p) if not external else '', 'path':str(p),'filename':p.name,'external':external}
            if i not in found or (not external and found[i][1]['external']) or (external==found[i][1]['external'] and row['updated']>found[i][1]['updated']):
                found[i]=(p,row)
        except (ValueError,KeyError,TypeError,OSError,AttributeError):continue
    NOTEBOOK_PATHS.clear();NOTEBOOK_PATHS.update({i:item[0] for i,item in found.items()})
    return [item[1] for item in found.values()]

def find_notebook(i):
    validate_id(i)
    p=NOTEBOOK_PATHS.get(i)
    if p is not None and p.is_file() and not explorer.is_link(p) and (explorer.inside(p) or explorer.linked().get(i)==str(p)):
        try:
            if notebook_metadata(p)['id']==i:return p
        except (ValueError,OSError,KeyError,TypeError):pass
    scan_notebooks()
    return NOTEBOOK_PATHS.get(i)

def path_for(i):
    with LOCK:return find_notebook(i) or DATA/(validate_id(i)+'.json')

def read(i):
    with LOCK:
        p=find_notebook(i)
        if p is None:raise FileNotFoundError('Notebook not found')
        n=load_notebook_file(p)
        if n['id']!=i:raise ValueError('Notebook file changed on disk; refresh the explorer.')
        folder=explorer.actual_folder(p) if explorer.inside(p) else ''
        if folder or 'folder' in n:n['folder']=folder
        return n

def safe_title(title):
    # Windows reserved characters, trailing spaces/dots, device names and
    # path lengths must be handled even when the app runs on another OS.
    base=re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_',str(title or '')).strip(' .')
    base=re.sub(r'\s+', ' ',base) or 'Untitled notebook'
    base=base[:100].rstrip(' .') or 'Untitled notebook'
    while len(base.encode('utf-8'))>180:base=base[:-1]
    base=base.rstrip(' .') or 'Untitled notebook'
    if re.fullmatch(r'(?i:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])',base.split('.')[0]):
        base='Notebook '+base
    return base

def title_path(title,old=None,directory=None):
    directory=directory or DATA
    base=safe_title(title)
    # Case-insensitive conflict checks also protect Windows filenames.
    occupied={p.name.casefold() for p in directory.iterdir() if p!=old}
    for number in range(1,len(occupied)+2):
        name=base+('' if number==1 else f' ({number})')+'.json'
        target=directory/name
        if name.casefold() not in occupied:return target
    raise OSError('Could not choose an unused notebook filename')

def rename_to_title(old,target):
    if old==target:return old
    # An unrelated file may have appeared after the directory scan. Never
    # knowingly overwrite it. Case-only renames refer to the same file.
    if target.exists():
        try:
            if not os.path.samefile(old,target):raise FileExistsError(str(target))
        except OSError:raise
    os.rename(old,target)
    return target

def migrate_notebook_filenames():
    explorer.migrate()
    return listing()

def write_new_notebook(path,nb):
    # Exclusive creation avoids accidentally replacing a different notebook.
    payload=json.dumps(nb,ensure_ascii=False,indent=2).encode('utf-8')
    if len(payload)>MAX_BODY:raise ValueError('Notebook exceeds the 64 MiB limit.')
    with path.open('xb') as f:
        try:f.write(payload);f.flush();os.fsync(f.fileno())
        except BaseException:
            f.close();path.unlink(missing_ok=True);raise

def save(nb):
    if not isinstance(nb,dict) or not isinstance(nb.get('cells'),list):raise ValueError('Invalid notebook')
    i=validate_id(nb.get('id'));nb['title']=str(nb.get('title','Untitled'))[:180];nb['updated']=stamp()
    with LOCK:
        if explorer.is_deleted(i):raise ValueError('Notebook is in Trash. Restore it before saving.')
        old=find_notebook(i);refs=explorer.linked()
        if old is None and explorer.is_purged(i):raise ValueError('This notebook was permanently deleted. Open a backup or import a new copy.')
        if old is None and i in refs:raise ValueError('Linked notebook is unavailable; reconnect its original file.')
        external=old is not None and not explorer.inside(old)
        if old is not None:
            previous=read(i);advanced.checkpoint(previous)
        if external:
            target=old;nb['folder']=''
        else:
            # Existing files follow the requested folder only for explicit moves;
            # regular saves stay in their actual parent (even if moved in Explorer).
            directory=explorer.workspace_dir(nb.get('folder',''),True) if old is None or nb.pop('_inklab_move',False) else old.parent
            nb['folder']=explorer.actual_folder(directory/'placeholder')
            title_changed=old is None or previous['title']!=nb['title']
            target=title_path(nb['title'],old,directory) if old is None or old.parent!=directory or title_changed else old
        if old is None:write_new_notebook(target,nb);NOTEBOOK_PATHS[i]=target;return nb
        payload=json.dumps(nb,ensure_ascii=False,indent=2).encode('utf-8')
        if len(payload)>MAX_BODY:raise ValueError('Notebook exceeds the 64 MiB limit.')
        temp=None
        try:
            with tempfile.NamedTemporaryFile(mode='wb',dir=old.parent,prefix='.inklab-save-',suffix='.tmp',delete=False) as f:
                temp=pathlib.Path(f.name);f.write(payload);f.flush();os.fsync(f.fileno())
            os.replace(temp,old)
        finally:
            if temp is not None:temp.unlink(missing_ok=True)
        NOTEBOOK_PATHS[i]=old
        if old!=target:
            try:NOTEBOOK_PATHS[i]=rename_to_title(old,target)
            except OSError:
                nb['folder']=explorer.actual_folder(old)
                raise ValueError('Notebook saved, but the requested move or rename failed. Refresh the explorer and try again.')
    return nb

def delete_notebook(i):
    with LOCK:
        p=find_notebook(i)
        if p is None:raise FileNotFoundError('Notebook not found')
        explorer.trash_path(p,[i],'notebook')

def listing():
    with LOCK:return sorted(scan_notebooks(),key=lambda n:n['updated'],reverse=True)

def executable(*names):
    return next((p for n in names if (p:=shutil.which(n))),None)
def runtimes():
    return runtime.available()

def subprocess_output(args,cwd,stdin=''):
    # Capture to a temp file to avoid keeping arbitrarily large output in RAM.
    with tempfile.TemporaryFile() as out:
        try:
            r=subprocess.run(args,cwd=cwd,input=stdin.encode('utf-8'),stdout=out,stderr=subprocess.STDOUT,timeout=TIMEOUT,shell=False,env=runtime.env_for(args))
            status='ok' if r.returncode==0 else 'error'; code=r.returncode
        except subprocess.TimeoutExpired: status='timeout'; code=None
        out.seek(0); raw=out.read(MAX_OUTPUT+1)
        output=raw[:MAX_OUTPUT].decode('utf-8',errors='replace')
        if len(raw)>MAX_OUTPUT: output+='\n[Output truncated]'
        if status=='timeout': output+='\n[Execution timed out after 15 seconds]'
        return {'status':status,'output':output,'exitCode':code}

def sql_run(code,job=None):
    # Separate local in-memory SQLite per execution; replay prior SQL if requested.
    conn=sqlite3.connect(':memory:'); lines=[]; tables=[]; buf=''; start=datetime.datetime.now()
    conn.set_progress_handler(lambda: 1 if (job and job.cancelled.is_set()) or (datetime.datetime.now()-start).total_seconds()>(job.timeout if job else TIMEOUT) else 0,1000)
    # Deny filesystem/database attachment and extension loading.
    def auth(action,a,b,c,d):
        if action in (sqlite3.SQLITE_ATTACH,sqlite3.SQLITE_DETACH): return sqlite3.SQLITE_DENY
        if action==sqlite3.SQLITE_FUNCTION and str(b).lower()=='load_extension': return sqlite3.SQLITE_DENY
        return sqlite3.SQLITE_OK
    conn.set_authorizer(auth)
    def execute(stmt):
        cur=conn.execute(stmt)
        if cur.description:
            lines.append(' | '.join(d[0] for d in cur.description)); lines.append('─'*min(100,len(lines[-1])))
            rows=cur.fetchmany(501)
            if len(tables)<4:
                columns=[d[0] for d in cur.description[:16]]
                preview=[[None if x is None else str(x)[:200] for x in row[:16]] for row in rows[:100]]
                tables.append({'columns':columns,'rows':preview,'truncated':len(rows)>100 or len(cur.description)>16})
            for row in rows[:500]: lines.append(' | '.join(str(x)[:2000] if x is not None else 'NULL' for x in row))
            if len(rows)>500: lines.append('[More rows omitted]')
        else: lines.append('OK'+(f' ({cur.rowcount} rows affected)' if cur.rowcount>=0 else ''))
    try:
        for ch in code:
            buf+=ch
            if ch==';' and sqlite3.complete_statement(buf): execute(buf); buf=''
        if buf.strip(): execute(buf)
        return {'status':'ok','output':'\n'.join(lines)[:MAX_OUTPUT],'tables':tables}
    except sqlite3.Error as e: return {'status':'stopped' if job and job.cancelled.is_set() else 'timeout' if (datetime.datetime.now()-start).total_seconds()>(job.timeout if job else TIMEOUT) else 'error','output':('\n'.join(lines)+'\nSQL error: '+str(e))[:MAX_OUTPUT]}
    finally: conn.close()

def run_code(payload,job=None):
    lang=payload.get('lang'); code=str(payload.get('code','')); stdin=str(payload.get('stdin',''))
    if len(code)>500000 or len(stdin)>200000: return {'status':'error','output':'Code or input too large.'}
    if lang=='sql':
        if job:job.phase('running',False)
        return sql_run(code,job)
    if lang=='html': return {'status':'ok','output':'HTML preview','html':code}
    if not runtimes().get(lang): return {'status':'error','output':f'Runtime for {lang} not installed or not on PATH. Open Runtime settings.','missingRuntime':lang}
    with tempfile.TemporaryDirectory(prefix='inklab-') as folder:
        cwd=pathlib.Path(folder)
        def write(name,content): (cwd/name).write_text(content,encoding='utf-8')
        def execute(args,stdin='',stage='running'):
            return job.process(args,folder,stdin,stage) if job else subprocess_output(args,folder,stdin)
        if lang=='python': write('main.py',code); args=[runtime.resolve('python'),'-u','main.py']
        elif lang=='javascript': write('main.js',code); args=[runtime.resolve('javascript'),'main.js']
        elif lang=='java':
            return lab.run_java(payload,job,cwd,execute)
        elif lang in ('cpp','c'):
            name='main.cpp' if lang=='cpp' else 'main.c'; write(name,code); target='program.exe' if os.name=='nt' else 'program'
            compiler=runtime.resolve(lang)
            compiled=execute([compiler,'-std=c++17' if lang=='cpp' else '-std=c17','-Wall','-Wextra',name,'-o',target],stage='compiling')
            if compiled['status']!='ok': return compiled
            args=[str(cwd/target)]
        elif lang=='go':
            if not runtime.probe('go',['version'])['ready']:return {'status':'error','output':'Go SDK not verified. Select the official go executable in Runtime manager.','missingRuntime':'go'}
            write('main.go',code);target='program.exe' if os.name=='nt' else 'program'
            compiled=execute([runtime.resolve('go'),'build','-o',target,'main.go'],stage='compiling')
            if compiled['status']!='ok':return compiled
            args=[str(cwd/target)]
        elif lang=='rust':
            write('main.rs',code);target='program.exe' if os.name=='nt' else 'program'
            compiled=execute([runtime.resolve('rust'),'--edition=2021','main.rs','-o',target],stage='compiling')
            if compiled['status']!='ok':return compiled
            args=[str(cwd/target)]
        elif lang=='kotlin':
            write('Main.kt',code)
            compiled=execute([runtime.resolve('kotlin'),'Main.kt','-include-runtime','-d','program.jar'],stage='compiling')
            if compiled['status']!='ok':return compiled
            args=[runtime.resolve('java'),'-jar','program.jar']
        elif lang=='powershell':
            if len(code)>24000:return {'status':'error','output':'PowerShell cell limit is 24,000 characters. Use a smaller command or external script.'}
            args=[runtime.resolve('powershell'),'-NoLogo','-NoProfile','-Command',code]
        else: return {'status':'error','output':'Unsupported language'}
        return execute(args,stdin)

def native_save(data):
    # Only the authenticated local user may invoke the chooser. A path is never
    # accepted from HTTP; Tk's explicit native Save As dialog determines it.
    import tempfile
    kind=data.get('kind')
    if kind not in ('json','html','md','ipynb'):raise ValueError('Unsupported Save As format')
    extension={'json':'.json','html':'.html','md':'.md','ipynb':'.ipynb'}[kind]
    raw=str(data.get('name','notebook'))
    filename=safe_title(raw[:-len(extension)] if raw.lower().endswith(extension) else raw)+extension
    content=data.get('content','')
    if not isinstance(content,str):raise ValueError('Invalid file content')
    with tempfile.TemporaryDirectory(prefix='inklab-save-') as tmp:
        source=pathlib.Path(tmp)/'content';source.write_text(content,encoding='utf-8')
        try:
            proc=subprocess.run([sys.executable,str(ROOT/'save_dialog.py'),str(source),filename,kind],capture_output=True,text=True,timeout=180)
        except subprocess.TimeoutExpired:raise ValueError('Save dialog timed out')
        if proc.returncode!=0:raise ValueError('Native Save As unavailable; enable Ask where to save in browser downloads.')
        return {'saved':proc.stdout.strip()=='saved'}

class Handler(BaseHTTPRequestHandler):
    def log_message(self,fmt,*args): print(fmt%args)
    def send_data(self,status,body,ctype='application/json; charset=utf-8'):
        if not isinstance(body,bytes): body=json.dumps(body,ensure_ascii=False).encode('utf-8')
        self.send_response(status); self.send_header('Content-Type',ctype); self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store'); self.send_header('X-Content-Type-Options','nosniff'); self.send_header('X-Frame-Options','DENY'); self.send_header('Referrer-Policy','no-referrer'); self.end_headers(); self.wfile.write(body)
    def host_ok(self):
        return self.headers.get('Host','') in (f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}')
    def authorized(self):
        origin=self.headers.get('Origin'); allowed=(f'http://127.0.0.1:{self.server.server_port}',f'http://localhost:{self.server.server_port}')
        return self.host_ok() and (not origin or origin in allowed) and secrets.compare_digest(self.headers.get('X-InkLab-Token',''),TOKEN)
    def do_GET(self):
        if not self.host_ok(): return self.send_data(403,{'error':'Local host only'})
        p=urlparse(self.path).path
        try:
            if p=='/': return self.send_data(200,(STATIC/'index.html').read_text(encoding='utf-8').replace('__INKLAB_TOKEN__',TOKEN).encode(),'text/html; charset=utf-8')
            if p in ('/functions.js','/icons.js','/student.js','/student.css','/study-core.js','/app.js','/style.css','/advanced.js','/advanced.css','/dsa.js','/studio.js','/studio.css','/diagram.js','/practice.js','/practice.css','/coding.js','/coding.css','/lab.js','/lab.css','/explorer.js','/explorer.css','/reader.js','/reader.css','/export.js','/notebook-plus.js','/notebook-plus.css'): return self.send_data(200,(STATIC/p[1:]).read_bytes(),'text/javascript; charset=utf-8' if p.endswith('.js') else 'text/css; charset=utf-8')
            if p in ('/fonts/Inter-Regular.ttf','/fonts/Inter-Bold.ttf','/fonts/Caveat-Regular.ttf','/fonts/Caveat-Bold.ttf','/fonts/Caveat-OFL.txt'): return self.send_data(200,(STATIC/p[1:]).read_bytes(),'font/ttf' if p.endswith('.ttf') else 'text/plain; charset=utf-8')
            if p.startswith('/vendor/monaco/'):
                # Serve only the locally installed editor distribution, never arbitrary files.
                root=(STATIC/'vendor'/'monaco').resolve();target=(root/p.removeprefix('/vendor/monaco/')).resolve()
                if root in target.parents and target.is_file():
                    import mimetypes
                    return self.send_data(200,target.read_bytes(),mimetypes.guess_type(str(target))[0] or 'application/octet-stream')
                return self.send_data(404,{'error':'Editor not installed'})
            if not self.authorized(): return self.send_data(403,{'error':'Invalid local session'})
            if p=='/api/notebooks': return self.send_data(200,listing())
            if p=='/api/runtimes': return self.send_data(200,runtimes())
            if p.startswith('/api/notebooks/'): return self.send_data(200,read(p.rsplit('/',1)[1]))
            return self.send_data(404,{'error':'Not found'})
        except (ValueError,OSError) as e: return self.send_data(404,{'error':str(e)})
    def do_POST(self):
        if not self.authorized(): return self.send_data(403,{'error':'Invalid local session'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            p=urlparse(self.path).path
            if size<0 or size>MAX_BODY: return self.send_data(413,{'error':'Notebook too large (64 MiB limit)'})
            data=json.loads(self.rfile.read(size)); p=urlparse(self.path).path
            if p=='/api/study-overview':return self.send_data(200,study.overview(sys.modules[__name__]))
            if p=='/api/commit':return self.send_data(200,study.commit(sys.modules[__name__],data))
            if p=='/api/save':
                return self.send_data(200,save(data))
            if p=='/api/save-as': return self.send_data(200,native_save(data))
            if p=='/api/delete':
                delete_notebook(data['id'])
                return self.send_data(200,{'ok':True})
            if p=='/api/run':
                if not RUN_LOCK.acquire(blocking=False): return self.send_data(429,{'error':'Two executions already running'})
                try:
                    return self.send_data(200,run_code(data))
                finally: RUN_LOCK.release()
            result=explorer.dispatch(p,data)
            if result is not None:return self.send_data(200,result)
            result=lab.dispatch(p,data)
            if result is not None:return self.send_data(200,result)
            result=execution.dispatch(p,data)
            if result is not None:return self.send_data(200,result)
            result=advanced.dispatch(p,data)
            if result is not None:return self.send_data(200,result)
            result=practice.dispatch(p,data)
            if result is not None:return self.send_data(200,result)
            return self.send_data(404,{'error':'Not found'})
        except (ValueError,KeyError,TypeError,OSError) as e: return self.send_data(400,{'error':str(e)})
        except Exception as e: return self.send_data(500,{'error':str(e)})

advanced.init(sys.modules[__name__])
practice.init(sys.modules[__name__],advanced)
execution.init(sys.modules[__name__],advanced)
runtime.init(sys.modules[__name__])
lab.init(sys.modules[__name__],advanced,execution)
explorer.init(sys.modules[__name__],advanced)

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--port',type=int,default=8765); parser.add_argument('--no-browser',action='store_true'); parser.add_argument('--share-port',type=int,default=8766); parser.add_argument('--share-bind',default='127.0.0.1'); parser.add_argument('--share-base',default=''); parser.add_argument('--no-share',action='store_true'); args=parser.parse_args()
    migrate_notebook_filenames()
    if not listing() and not (DATA/'.initialized').exists(): save(example()); (DATA/'.initialized').touch()
    if not args.no_share:
        try:advanced.configure_sharing(args.share_bind,args.share_port,args.share_base)
        except OSError as e:print('Sharing unavailable:',e)
    server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler); url=f'http://127.0.0.1:{server.server_port}'
    print(f'InkLab is running at {url}\nNotebooks: {DATA}\nPress Ctrl+C to stop. Only run trusted code.',flush=True)
    if not args.no_browser: threading.Timer(0.5,lambda:webbrowser.open(url)).start()
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally:
        server.server_close();execution.stop_all();advanced.stop_kernels();lab.close_all()
        if advanced.SHARE_SERVER:advanced.SHARE_SERVER.shutdown();advanced.SHARE_SERVER.server_close()
if __name__=='__main__': main()
