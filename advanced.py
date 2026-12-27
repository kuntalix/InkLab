"""Optional advanced services. The private execution API remains localhost-only."""
import runtime
import atexit, ast, base64, datetime, html, io, json, os, pathlib, queue, re, secrets, shutil, subprocess, sys, tempfile, threading, time, urllib.request, urllib.error, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
A=None
KERNELS={}
KLOCK=threading.RLock()
SHARES={}
SHARE_SERVER=None
SHARE_URL=None
PLOT_LOCK=threading.Lock()

def init(app): 
    global A
    A=app
    atexit.register(stop_kernels)

def meta_dir():
    d=A.DATA/'.inklab';d.mkdir(exist_ok=True);return d

def read_meta(name,default):
    try:return json.loads((meta_dir()/name).read_text(encoding='utf8'))
    except FileNotFoundError:return default

def write_meta(name,data):
    p=meta_dir()/name;t=p.with_suffix('.tmp');t.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8');os.replace(t,p)

def histories(i):
    A.path_for(i)
    p=meta_dir()/'history'/i;p.mkdir(parents=True,exist_ok=True);return p

def checkpoint(nb,force=False):
    d=histories(nb['id']);files=sorted(d.glob('*.json'))
    if not force and files and time.time()-files[-1].stat().st_mtime<90:return
    file=d/(datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')+'.json')
    file.write_text(json.dumps(nb,ensure_ascii=False),encoding='utf8')
    for old in sorted(d.glob('*.json'))[:-20]:old.unlink()

def history_list(i):
    return [{'version':p.stem,'date':p.stat().st_mtime} for p in sorted(histories(i).glob('*.json'),reverse=True)]

class Kernel:
    def __init__(self):
        self.temp=tempfile.TemporaryDirectory(prefix='inklab-kernel-')
        self.interpreter=runtime.resolve('python')
        if not self.interpreter:raise ValueError('Python interpreter not found. Open Runtime settings.')
        self.proc=subprocess.Popen([self.interpreter,'-u',str(A.ROOT/'kernel.py')],cwd=self.temp.name,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,encoding='utf8',errors='replace')
        self.q=queue.Queue();self.lock=threading.Lock()
        threading.Thread(target=self.reader,daemon=True).start()
    def reader(self):
        try:
            for line in self.proc.stdout:self.q.put(line)
        finally:self.q.put(None)
    def run(self,d,job=None):
        if job:
            job.phase('queued',False)
            while not self.lock.acquire(timeout=.1):
                if job.cancelled.is_set():return {'status':'stopped','output':'Queued execution cancelled.'}
            if job.cancelled.is_set():self.lock.release();return {'status':'stopped','output':'Queued execution cancelled.'}
        else:self.lock.acquire()
        try:
            self.proc.stdin.write(json.dumps({'code':d.get('code',''),'stdin':d.get('stdin',''),'live':bool(job)})+'\n');self.proc.stdin.flush()
            if job:job.phase('running',True)
            end=time.monotonic()+(job.timeout if job else 30)
            while True:
                if job and job.cancelled.is_set():
                    self.close();return {'status':'stopped','output':job.output()+'\n[Execution stopped; Python kernel reset.]'}
                if time.monotonic()>=end:
                    self.close();return {'status':'timeout','output':(job.output() if job else '')+'\nPython kernel timed out; state reset.'}
                try:line=self.q.get(timeout=.1)
                except queue.Empty:continue
                if line is None:return {'status':'error','output':'Kernel exited. Run again to restart.'}
                try:message=json.loads(line)
                except ValueError:self.close();return {'status':'error','output':'Kernel protocol interrupted; state reset.'}
                if not job:return message
                event=message.get('event')
                if event=='output':job.append(message.get('text',''))
                elif event=='input':
                    started=time.monotonic()
                    try:value=job.wait_for_kernel_input()
                    except (InterruptedError,TimeoutError) as e:
                        self.close();return {'status':'stopped' if job.cancelled.is_set() else 'timeout','output':job.output()+'\n'+str(e)+'; Python kernel reset.'}
                    end+=time.monotonic()-started
                    self.proc.stdin.write(json.dumps({'line':value,'eof':value is None})+'\n');self.proc.stdin.flush()
                elif event=='done':return message['result']
                else:self.close();return {'status':'error','output':'Kernel protocol interrupted; state reset.'}
        except (OSError,ValueError):
            self.close();return {'status':'error','output':'Kernel disconnected. Run again to restart.'}
        finally:self.lock.release()
    def close(self):
        if self.proc.poll() is None:self.proc.kill()
        try:self.proc.wait(timeout=3)
        except subprocess.TimeoutExpired:pass
        for stream in (self.proc.stdin,self.proc.stdout):
            if stream and not stream.closed:
                try:stream.close()
                except OSError:pass
        self.temp.cleanup()

def stop_kernels():
    with KLOCK:
        for k in list(KERNELS.values()):
            try:k.close()
            except Exception:pass
        KERNELS.clear()

def kernel_run(d,job=None):
    i=d['id'];A.path_for(i)
    if len(d.get('code',''))>500000 or len(d.get('stdin',''))>200000:raise ValueError('Cell too large')
    with KLOCK:
        k=KERNELS.get(i)
        if k is not None and k.interpreter!=runtime.resolve('python'):
            if k.lock.locked():raise ValueError('Wait for the current Python execution before switching interpreter.')
            k.close();KERNELS.pop(i,None);k=None
        if k is None or k.proc.poll() is not None:
            if k:k.close()
            if len(KERNELS)>=3:raise ValueError('Limit: three active Python notebook kernels for lower memory use. Reset an unused kernel.')
            k=KERNELS[i]=Kernel()
    return k.run(d,job)

def reset_kernel(i):
    A.path_for(i)
    with KLOCK:
        k=KERNELS.get(i)
        if k:
            if not k.lock.acquire(blocking=False):raise ValueError('Stop the running Python cell before resetting its kernel.')
            try:KERNELS.pop(i,None);k.close()
            finally:k.lock.release()

def image_bytes(s,limit=10_000_000):
    m=re.fullmatch(r'data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)',str(s))
    if not m:raise ValueError('Invalid image')
    data=base64.b64decode(m[2],validate=True)
    if len(data)>limit:raise ValueError('Image too large')
    return 'image/'+m[1],data,m[2]

def pdf_pages(d):
    try:import fitz
    except ImportError:raise ValueError('Install PDF support: python -m pip install pymupdf')
    raw=base64.b64decode(d['base64'],validate=True)
    if len(raw)>12_000_000:raise ValueError('PDF limit is 12 MB per import')
    pages=[];total=0
    with fitz.open(stream=raw,filetype='pdf') as doc:
        if doc.needs_pass:raise ValueError('Password-protected PDF not supported')
        start=max(1,int(d.get('start',1)));end=min(len(doc),int(d.get('end',start+9)),start+9)
        for i in range(start-1,end):
            p=doc[i];zoom=min(1000/p.rect.width,1800/p.rect.height)
            pix=p.get_pixmap(matrix=fitz.Matrix(zoom,zoom),alpha=False)
            png=pix.tobytes('png');total+=len(png)
            if total>9_000_000:raise ValueError('Selected pages too large; import fewer pages')
            pages.append({'page':i+1,'height':round(1000*pix.height/pix.width),'background':'data:image/png;base64,'+base64.b64encode(png).decode(),'text':p.get_text()[:30000]})
        return {'pages':pages,'total':len(doc)}

def ocr(d):
    _,raw,_=image_bytes(d['image'])
    exe=shutil.which('tesseract') or os.environ.get('TESSERACT_CMD')
    if not exe:raise ValueError('Install Tesseract OCR or choose an AI vision model.')
    r=subprocess.run([exe,'stdin','stdout','--psm','6'],input=raw,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=30)
    if r.returncode:raise ValueError(r.stderr.decode(errors='replace')[:500])
    return {'text':r.stdout.decode(errors='replace')}

def math_image(d):
    expression=str(d['latex']).strip()
    if not expression or len(expression)>1000:raise ValueError('Equation must contain 1–1000 characters')
    try:
        from matplotlib.mathtext import math_to_image
        from matplotlib.font_manager import FontProperties
    except ImportError:raise ValueError('Install equation support: python -m pip install matplotlib')
    buf=io.BytesIO()
    size=max(12,min(36,int(d.get('size',20))));dpi=int(d.get('dpi',160));dpi=dpi if dpi in (120,160,240) else 160
    color=str(d.get('ink','#272840'));color=color if re.fullmatch(r'#[0-9a-fA-F]{6}',color) else '#272840'
    with PLOT_LOCK:
        math_to_image('$'+expression.strip('$')+'$',buf,dpi=dpi,format='png',color=color,prop=FontProperties(size=size))
    return {'image':'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()}

def complexity(d):
    code=str(d.get('code',''));lang=d.get('lang')
    if lang=='python':
        try:root=ast.parse(code)
        except SyntaxError as e:return {'text':'Fix Python syntax first: '+str(e)}
        maxdepth=0;rec=False;alloc=False;sort=False;log=False
        funcs={n.name for n in ast.walk(root) if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef))}
        class V(ast.NodeVisitor):
            depth=0
            def loop(self,n):
                nonlocal maxdepth,log
                self.depth+=1;maxdepth=max(maxdepth,self.depth)
                if isinstance(n,ast.While) and any(isinstance(x,(ast.FloorDiv,ast.RShift)) for x in ast.walk(n)):log=True
                self.generic_visit(n);self.depth-=1
            visit_For=loop;visit_While=loop;visit_AsyncFor=loop
            def visit_Call(self,n):
                nonlocal rec,sort
                if isinstance(n.func,ast.Name) and n.func.id in funcs:rec=True
                if getattr(n.func,'id','')=='sorted' or getattr(n.func,'attr','')=='sort':sort=True
                self.generic_visit(n)
            def visit_ListComp(self,n):
                nonlocal maxdepth,alloc
                alloc=True;maxdepth=max(maxdepth,self.depth+len(n.generators));self.generic_visit(n)
        V().visit(root)
        alloc=alloc or any(isinstance(n,(ast.List,ast.Dict,ast.Set,ast.DictComp,ast.SetComp)) for n in ast.walk(root))
        if rec:return {'text':'Time: undetermined (function calls may be recursive). Space: depends on recursion depth and allocations. Inspect the recurrence; static heuristic cannot prove bounds.'}
        time_est='O(n^'+str(maxdepth)+')' if maxdepth>1 else 'O(log n)' if log else 'O(n)' if maxdepth else 'O(1)'
        if sort:time_est+=' plus sorting (typically O(n log n))'
        return {'text':f'Estimated time: {time_est}\nAuxiliary space: {"potentially O(n) or more (collections detected)" if alloc else "possibly O(1), excluding inputs/outputs"}\nAssumes loops traverse n elements; data-dependent bounds, library calls and sequential/nested allocation may change this estimate. Verify manually.'}
    clean=re.sub(r'//[^\n]*|/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'', '', code)
    # Approximate brace-delimited loop nesting; single-statement loops are uncertain.
    depth=0; stack=[]; pending=False; maxdepth=0; count=0
    for match in re.finditer(r'\b(?:for|while)\s*\(|[{};]',clean):
        t=match.group()
        if t not in ('{','}',';'):
            count+=1;pending=True;maxdepth=max(maxdepth,len(stack)+1)
        elif t=='{':
            depth+=1
            if pending:stack.append(depth);pending=False
        elif t=='}':
            if stack and stack[-1]==depth:stack.pop()
            depth=max(0,depth-1)
        elif t==';' and pending:
            # Semicolons can occur in a for header; keep pending until the brace.
            pass
    dynamic=bool(re.search(r'\bnew\s+|\b(?:vector|ArrayList|HashMap|HashSet|Map|Set|malloc|calloc)\b|\.push\s*\(',clean))
    sort=bool(re.search(r'\b(?:sort|sorted)\s*\(',clean))
    log=bool(re.search(r'(?:/=\s*2|>>=\s*1|\*=\s*2)',clean))
    bound=('O(n^'+str(maxdepth)+')') if maxdepth>1 else 'O(log n)' if log else 'O(n)' if count else 'O(1)'
    return {'text':f'Estimated time under n-element loop assumptions: {bound}'+(' plus sorting (often O(n log n))' if sort else '')+f'\nAuxiliary space: {"potentially O(n) or more (allocation detected)" if dynamic else "possibly O(1), excluding inputs/outputs"}\nDetected {count} loop construct(s), approximate nesting {maxdepth}. This is not a proof: recursion, library calls, non-braced loops and data-dependent bounds may change the result.'}

def ai(d):
    provider=d.get('provider','ollama');model=str(d.get('model','')).strip()
    if not model or len(model)>150:raise ValueError('Enter an installed or account-enabled model ID')
    prompt=str(d.get('prompt',''))[:40000];key=d.get('key','')
    img=d.get('image');mime=raw64=None
    if img:mime,_,raw64=image_bytes(img)
    headers={'Content-Type':'application/json'}
    if provider=='openai':
        key=key or os.environ.get('OPENAI_API_KEY')
        if not key:raise ValueError('OpenAI API key required')
        headers['Authorization']='Bearer '+key
        url='https://api.openai.com/v1/chat/completions'
        content=[{'type':'text','text':prompt}]
        if img:content.append({'type':'image_url','image_url':{'url':img}})
        payload={'model':model,'messages':[{'role':'user','content':content}]}
    elif provider=='gemini':
        key=key or os.environ.get('GEMINI_API_KEY')
        if not key:raise ValueError('Gemini API key required')
        headers['x-goog-api-key']=key
        url='https://generativelanguage.googleapis.com/v1beta/models/'+urllib.parse.quote(model,safe='')+':generateContent'
        parts=[{'text':prompt}]
        if img:parts.append({'inlineData':{'mimeType':mime,'data':raw64}})
        payload={'contents':[{'parts':parts}]}
    elif provider=='ollama':
        url='http://127.0.0.1:11434/api/chat'
        msg={'role':'user','content':prompt}
        if img:msg['images']=[raw64]
        payload={'model':model,'messages':[msg],'stream':False}
    else:raise ValueError('Unknown provider')
    try:
        req=urllib.request.Request(url,data=json.dumps(payload).encode(),headers=headers)
        with urllib.request.urlopen(req,timeout=90) as r:res=json.loads(r.read(2_000_000))
        if provider=='openai':out=res['choices'][0]['message']['content']
        elif provider=='gemini':out='\n'.join(p.get('text','') for p in res['candidates'][0]['content']['parts'])
        else:out=res['message']['content']
        return {'text':str(out)}
    except urllib.error.HTTPError as e:raise ValueError(f'{provider} returned HTTP {e.code}. Check model, quota and credentials.')
    except (urllib.error.URLError,KeyError,IndexError,TimeoutError) as e:raise ValueError(f'{provider} unavailable or no response. Check model and service.')

def notebook_search(q):
    q=str(q).strip().casefold()
    if not q:return []
    results=[]
    for x in A.listing():
        nb=A.read(x['id'])
        if q in (nb['title']+' '+nb.get('folder','')).casefold():results.append({'id':nb['id'],'title':nb['title'],'snippet':'Notebook title / folder'})
        for c in nb['cells']:
            s='\n'.join(str(c.get(k,'')) for k in ('text','code','caption','pdfText','latex','recognized','title','problemText','slug','url','difficulty'))
            if c.get('type')=='draw':s+='\n'+'\n'.join(str(x.get('label',''))+' '+str(x.get('text','')) for x in c.get('shapes',[]) if isinstance(x,dict))
            pos=s.casefold().find(q)
            if pos>=0:results.append({'id':nb['id'],'title':nb['title'],'cell':c['id'],'snippet':s[max(0,pos-45):pos+len(q)+90]})
            if len(results)>=100:return results
    return results

def backup(d):
    i=d['id'];nb=A.read(i)
    folder=pathlib.Path(os.path.expanduser(d['folder'])).resolve()
    if not folder.is_dir():raise ValueError('Choose an existing backup folder (e.g. Google Drive synchronized folder)')
    p=folder/('InkLab-'+i+'.json');p.write_text(json.dumps(nb,ensure_ascii=False,indent=2),encoding='utf8')
    return {'message':'Backup copied to '+str(p)}

def git_action(d):
    if not runtime.resolve('git'):raise ValueError('Install Git or configure its path in Runtime settings')
    nb=A.read(d['id']);repo=meta_dir()/'git';repo.mkdir(exist_ok=True)
    def cmd(*args,allow=False):
        r=subprocess.run([runtime.resolve('git'),'-C',str(repo),*args],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf8',errors='replace',timeout=45,env={**os.environ,'GIT_TERMINAL_PROMPT':'0'})
        if r.returncode and not allow:raise ValueError(r.stdout[-1800:])
        return r.stdout
    if not (repo/'.git').exists():cmd('init','-b','main')
    action=d.get('action','commit')
    if action=='commit':
        file=repo/(nb['id']+'.json');file.write_text(json.dumps(nb,ensure_ascii=False,indent=2),encoding='utf8')
        cmd('add','--',file.name)
        if not cmd('status','--porcelain'):return {'message':'No changes to commit.'}
        # Local identity used only for this backup repository.
        return {'message':cmd('-c','user.name=InkLab','-c','user.email=inklab@localhost','commit','-m',str(d.get('message','Notebook checkpoint'))[:120])}
    if action=='push':
        remote=str(d.get('remote',''))
        if not re.fullmatch(r'https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+(?:\.git)?',remote):raise ValueError('Use an HTTPS GitHub repository URL without credentials')
        return {'message':cmd('push',remote,'HEAD:refs/heads/main')}
    return {'message':cmd('log','-6','--oneline',allow=True)}

# Sharing is deliberately isolated from the private execution server. Share tokens
# authorize only a snapshot; no runtime, filesystem, AI or Git APIs are exposed.
class ShareHandler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send(self,status,body,ctype='application/json'):
        if not isinstance(body,bytes):body=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(status);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(body)));self.send_header('Cache-Control','no-store');self.send_header('Referrer-Policy','no-referrer');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");self.end_headers();self.wfile.write(body)
    def locate(self):
        m=re.fullmatch(r'/s/([A-Za-z0-9_-]{30,80})(/data)?',urllib.parse.urlparse(self.path).path)
        if not m:return None,None
        return m[1],m[2]
    def do_GET(self):
        path=urllib.parse.urlparse(self.path).path
        if path=='/share.js':return self.send(200,(A.STATIC/'share.js').read_bytes(),'text/javascript; charset=utf-8')
        if path in ('/style.css','/lab.css','/reader.css'):return self.send(200,(A.STATIC/path[1:]).read_bytes(),'text/css; charset=utf-8')
        token,suffix=self.locate()
        with A.LOCK:
            s=SHARES.get(token)
            if not s:return self.send(404,{'error':'Invalid, revoked or expired share link'})
            if suffix:return self.send(200,{'book':s['book'],'edit':s['edit'],'version':s['version']})
        return self.send(200,(A.STATIC/'share.html').read_bytes(),'text/html; charset=utf-8')
    def do_POST(self):
        token,suffix=self.locate()
        if not suffix or self.headers.get('X-InkLab-Share')!='edit':return self.send(403,{'error':'Read only'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if size<1 or size>500000:raise ValueError()
            d=json.loads(self.rfile.read(size))
            with A.LOCK:
                s=SHARES.get(token)
                if not s or not s['edit']:return self.send(403,{'error':'Read only or revoked'})
                if d.get('version')!=s['version']:return self.send(409,{'error':'Another editor changed this notebook; reload before retrying.'})
                c=next((x for x in s['book']['cells'] if x['id']==d.get('cell') and x['type']=='text'),None)
                if not c:return self.send(400,{'error':'Only existing text cells can be edited'})
                c['text']=str(d['text'])[:300000];c.pop('richHtml',None);s['version']+=1
                return self.send(200,{'version':s['version']})
        except (ValueError,KeyError,TypeError):return self.send(400,{'error':'Invalid edit'})

def configure_sharing(bind,port,base):
    global SHARE_SERVER,SHARE_URL
    SHARE_SERVER=ThreadingHTTPServer((bind,port),ShareHandler)
    SHARE_URL=(base or ('http://127.0.0.1:'+str(SHARE_SERVER.server_port))).rstrip('/')
    threading.Thread(target=SHARE_SERVER.serve_forever,daemon=True).start()

def share_action(d):
    action=d.get('action','create')
    with A.LOCK:
        if action=='list':return {'shares':[{'token':t,'title':s['book']['title'],'edit':s['edit'],'url':SHARE_URL+'/s/'+t} for t,s in SHARES.items()]}
        if action=='revoke':
            SHARES.pop(d['token'],None);return {'message':'Link revoked'}
        if action=='copy':
            s=SHARES.get(d['token'])
            if not s:raise ValueError('Link expired')
            n=json.loads(json.dumps(s['book']));n['id']=A.uid();n['title']+=' (shared copy)';n.pop('revision',None)
            for c in n['cells']:c.pop('sharedImage',None)
            return A.save(n)
        if SHARE_SERVER is None:raise ValueError('Sharing service not started')
        if len(SHARES)>=20:raise ValueError('Revoke unused links first (20 maximum)')
        nb=A.read(d['id']);token=secrets.token_urlsafe(32)
        # Study data is private and can include answers copied from problem cells.
        nb.pop('tasks',None);nb.pop('cards',None)
        previews=d.get('previews',{})
        for c in nb['cells']:
            if c.get('type')=='problem':c.pop('problemText',None)
            im=previews.get(c['id'])
            if isinstance(im,str) and len(im)<1_500_000 and re.fullmatch(r'data:image/png;base64,[A-Za-z0-9+/=]+',im):c['sharedImage']=im
        # All outputs, text, drawings and source are deliberately shared; never include keys.
        SHARES[token]={'book':nb,'edit':bool(d.get('edit')),'version':0}
        return {'url':SHARE_URL+'/s/'+token,'token':token}

def dispatch(path,d):
    if path=='/api/kernel':return kernel_run(d)
    if path=='/api/reset-kernel':reset_kernel(d['id']);return {'ok':True}
    if path=='/api/pdf':return pdf_pages(d)
    if path=='/api/ocr':return ocr(d)
    if path=='/api/math':return math_image(d)
    if path=='/api/complexity':return complexity(d)
    if path=='/api/ai':return ai(d)
    if path=='/api/search':return {'results':notebook_search(d.get('query',''))}
    if path=='/api/history':return {'versions':history_list(d['id'])}
    if path=='/api/checkpoint':
        with A.LOCK:checkpoint(A.read(d['id']),True)
        return {'ok':True}
    if path=='/api/restore':
        version=d['version']
        if not re.fullmatch(r'\d{8}T\d{12}Z',version):raise ValueError('Invalid version')
        with A.LOCK:
            checkpoint(A.read(d['id']),True);n=json.loads((histories(d['id'])/(version+'.json')).read_text(encoding='utf8'));return A.save(n)
    if path=='/api/study':
        with A.LOCK:
            if 'study' in d:write_meta('study.json',d['study'])
            return read_meta('study.json',{'problems':[],'sessions':[],'reminders':[]})
    if path=='/api/backup':return backup(d)
    if path=='/api/git':return git_action(d)
    if path=='/api/share':return share_action(d)
    if path=='/api/capabilities':
        import importlib.util
        return {'pdf':bool(importlib.util.find_spec('fitz')),'math':bool(importlib.util.find_spec('matplotlib')),'ocr':bool(shutil.which('tesseract') or os.environ.get('TESSERACT_CMD')),'git':bool(runtime.resolve('git')),'share':bool(SHARE_SERVER)}
    return None
