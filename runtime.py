"""Machine-local toolchain preferences; never modify system PATH or install tools."""
import json, os, pathlib, shutil, subprocess, sys, threading, tempfile, re
A=None
LOCK=threading.RLock()
TOOLS={
 'python':('python', 'python3'), 'java':('java',), 'javac':('javac',), 'jshell':('jshell',),
 'c':('gcc','clang'), 'cpp':('g++','clang++'), 'javascript':('node',),
 'git':('git',), 'go':('go',), 'rust':('rustc',), 'kotlin':('kotlinc',),
 'powershell':('pwsh','powershell'), 'vscode':('code',)
}
# Optional Windows path hints. User selections take precedence.
WINDOWS_HINTS={
 'jdk':r'C:\Program Files\Java\jdk-21.0.12',
 'python':sys.executable,
 'c':r'E:\mingw\bin\gcc.exe','cpp':r'E:\mingw\bin\g++.exe',
 'javascript':r'C:\Program Files\nodejs\node.exe','git':r'E:\Program Files\Git\cmd\git.exe'
}
SETTINGS_KEYS={'jdk','python','c','cpp','javascript','git','go','rust','kotlin','powershell','vscode'}
LANGS=('python','java','cpp','c','javascript','sql','html','go','rust','kotlin','powershell')
def init(app):
    global A
    A=app

def config_file():return A.DATA/'.inklab'/'runtimes-v3.json'
def settings():
    with LOCK:
        try:
            d=json.loads(config_file().read_text(encoding='utf8'))
            return {k:v for k,v in d.items() if k in SETTINGS_KEYS and isinstance(v,str)}
        except (OSError,ValueError,AttributeError):return {}
def save_settings(d):
    if set(d)-SETTINGS_KEYS:raise ValueError('Unknown runtime setting')
    with LOCK:
        s=settings()
        for k,v in d.items():
            if not isinstance(v,str) or len(v)>2000:raise ValueError('Enter a valid absolute path')
            v=v.strip().strip('"')
            if v:
                p=pathlib.Path(os.path.expandvars(os.path.expanduser(v)))
                if not p.is_absolute() or not p.exists():raise ValueError('Path does not exist: '+v)
                if k=='jdk':
                    if p.is_file():p=p.parent
                    if p.name.lower()=='bin':p=p.parent
                    if not jdk_component(p,'javac') or not jdk_component(p,'java'):
                        raise ValueError('Choose a JDK root containing bin/java and bin/javac')
                elif p.is_dir():
                    choices=[p/n for name in TOOLS[k] for n in exe_names(name)]
                    choices += [p/'bin'/n for name in TOOLS[k] for n in exe_names(name)]
                    p=next((q for q in choices if q.is_file()),None)
                    if p is None:raise ValueError('No supported executable found in that folder')
                if k!='jdk' and (not p.is_file() or (os.name!='nt' and not os.access(p,os.X_OK))):
                    raise ValueError('Choose an executable file')
                s[k]=str(p)
            else:s.pop(k,None)
        file=config_file();file.parent.mkdir(exist_ok=True,parents=True)
        tmp=file.with_suffix('.tmp')
        tmp.write_text(json.dumps(s,indent=2),encoding='utf8');os.replace(tmp,file)
        return s
def exe_names(name):
    return (name+'.exe',name+'.cmd',name+'.bat',name) if os.name=='nt' else (name,)
def jdk_component(root,name):
    for n in exe_names(name):
        p=pathlib.Path(root)/'bin'/n
        if p.is_file():return str(p)
    return None
def jdk_root():
    s=settings()
    if 'jdk' in s:return s['jdk']
    candidates=[]
    if os.environ.get('JAVA_HOME'):candidates.append(os.environ['JAVA_HOME'])
    if os.name=='nt':
        candidates.insert(0,WINDOWS_HINTS['jdk'])
        for base in (pathlib.Path(os.environ.get('ProgramFiles',r'C:\Program Files'))/'Java',pathlib.Path(os.environ.get('ProgramFiles',r'C:\Program Files'))/'Eclipse Adoptium'):
            if base.is_dir():candidates.extend(str(p) for p in sorted(base.iterdir(),reverse=True) if p.is_dir())
    javac=shutil.which('javac')
    if javac:candidates.append(str(pathlib.Path(javac).resolve().parent.parent))
    for path in candidates:
        if jdk_component(path,'java') and jdk_component(path,'javac'):return path
    return None
def resolve(key):
    if key in ('java','javac','jshell'):
        root=jdk_root()
        if root:return jdk_component(root,key)
        # A manually configured invalid JDK must fail visibly, not silently use PATH.
        if 'jdk' in settings():return None
    s=settings()
    if key in s:return s[key] if pathlib.Path(s[key]).is_file() else None
    if os.name=='nt' and key in WINDOWS_HINTS and pathlib.Path(WINDOWS_HINTS[key]).is_file():return WINDOWS_HINTS[key]
    if key=='python':return sys.executable
    if key=='vscode' and os.name=='nt':
        for p in [pathlib.Path(os.environ.get('LOCALAPPDATA',''))/'Programs/Microsoft VS Code/Code.exe',pathlib.Path(os.environ.get('ProgramFiles',''))/'Microsoft VS Code/Code.exe']:
            if p.is_file():return str(p)
    return next((p for n in TOOLS[key] if (p:=shutil.which(n))),None)
def available():
    return {k:True if k in ('sql','html') else bool(resolve(k) and (resolve('javac') if k=='java' else resolve('java') if k=='kotlin' else True)) for k in LANGS}
def env_for(args):
    # Child processes prefer sibling DLLs / tools (MinGW and matching JDK).
    paths=[]
    if args and isinstance(args[0],str):paths.append(str(pathlib.Path(args[0]).parent))
    root=jdk_root()
    env={**os.environ,'PYTHONIOENCODING':'utf-8','PYTHONUNBUFFERED':'1'}
    if root:
        env['JAVA_HOME']=str(root);paths.append(str(pathlib.Path(root)/'bin'))
    env['PATH']=os.pathsep.join(paths+[os.environ.get('PATH','')])
    return env
def probe(key,args):
    path=resolve(key)
    if not path:return {'ready':False,'path':'','version':'Executable not found'}
    try:
        r=subprocess.run([path,*args],capture_output=True,text=True,encoding='utf8',errors='replace',timeout=5,env=env_for([path]))
        lines=(r.stdout+'\n'+r.stderr).strip().splitlines()
        ready=r.returncode==0 and (key!='go' or any(line.startswith('go version go') for line in lines))
        return {'ready':ready,'path':path,'version':(lines[0] if lines else 'Version not reported')[:250]}
    except (OSError,subprocess.SubprocessError) as e:return {'ready':False,'path':path,'version':str(e)[:250]}
def details():
    from concurrent.futures import ThreadPoolExecutor
    args={'python':['--version'],'java':['-version'],'javac':['-version'],'jshell':['--version'],'c':['--version'],'cpp':['--version'],'javascript':['--version'],'git':['--version'],'go':['version'],'rust':['--version'],'kotlin':['-version'],'powershell':['-NoProfile','-Command','$PSVersionTable.PSVersion.ToString()'],'vscode':['--version']}
    with ThreadPoolExecutor(max_workers=3) as pool:
        jobs={k:pool.submit(probe,k,v) for k,v in args.items()}
        res={k:j.result() for k,j in jobs.items()}
    java,javac,jshell=res.pop('java'),res.pop('javac'),res.pop('jshell')
    res['java']={'ready':java['ready'] and javac['ready'],'path':jdk_root() or javac['path'],'version':javac['version']+' · '+java['version'],'components':{'Java runtime':java,'Java compiler':javac,'JShell':jshell}}
    import sqlite3
    res['sql']={'ready':True,'path':'Built-in Python','version':'SQLite '+sqlite3.sqlite_version}
    res['html']={'ready':True,'path':'Browser','version':'Sandboxed HTML preview'}
    return res
def package_status():
    names=['numpy','pandas','matplotlib','sympy','fitz','PIL','jedi']
    path=resolve('python'); status=dict.fromkeys(names,False)
    if path:
        try:
            command='import importlib.util,json; print(json.dumps({n:importlib.util.find_spec(n) is not None for n in '+repr(names)+'}))'
            r=subprocess.run([path,'-c',command],capture_output=True,text=True,timeout=6)
            if r.returncode==0:status=json.loads(r.stdout)
        except (OSError,ValueError,subprocess.SubprocessError):pass
    return status
def choose(key):
    if key not in SETTINGS_KEYS:raise ValueError('Unknown runtime')
    r=subprocess.run([sys.executable,str(A.ROOT/'choose_path.py'),'dir' if key=='jdk' else 'file'],capture_output=True,text=True,timeout=180)
    if r.returncode:raise ValueError('Native chooser unavailable. Paste the full path instead.')
    return {'path':r.stdout.strip()}
