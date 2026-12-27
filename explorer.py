"""Real workspace directories, linked notebooks, native pickers and recoverable trash."""
import datetime, json, os, pathlib, re, shutil, subprocess, sys, uuid

A = ADV = None
META = 'explorer-folders.json'
LINKS = 'linked-notebooks.json'
TRASH = 'notebook-trash.json'
MARKER = 'physical-folders-v1.json'

def init(app, advanced):
    global A, ADV
    A, ADV = app, advanced

def normalize(value):
    if not isinstance(value,str):return ''
    return '/'.join(p.strip() for p in value.replace('\\','/').split('/') if p.strip())

def validate(path):
    path=normalize(path)
    if len(path)>240 or any(len(x)>80 or x.startswith('.') or x.endswith('.') or re.search(r'[<>:"|?*\x00-\x1f]',x) or re.fullmatch(r'(?i:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])',x.split('.')[0]) for x in path.split('/') if x):
        raise ValueError('Use valid Windows folder names, without hidden names or special path characters.')
    return path

def parents(path):
    parts=path.split('/') if path else []
    return {'/'.join(parts[:i]) for i in range(1,len(parts)+1)}

def in_folder(path,folder):return path==folder or path.startswith(folder+'/')

def is_link(p):
    return p.is_symlink() or bool(getattr(p,'is_junction',lambda:False)())

def inside(p):
    return p.resolve().is_relative_to(A.DATA.resolve())

def workspace_dir(path,create=False):
    path=validate(path);p=A.DATA
    for part in path.split('/') if path else []:
        p=p/part
        if is_link(p) or not inside(p):raise ValueError('Linked or outside workspace directories are not supported.')
        if create:p.mkdir(exist_ok=True)
        if p.exists() and not p.is_dir():raise ValueError('A file already uses that folder name.')
    return p

def walk_workspace():
    for base,dirs,files in os.walk(A.DATA,followlinks=False):
        p=pathlib.Path(base)
        dirs[:]=sorted(x for x in dirs if not x.startswith('.') and not is_link(p/x) and inside(p/x))
        yield p,dirs,files

def folders():
    return sorted({(base/d).relative_to(A.DATA).as_posix() for base,dirs,_ in walk_workspace() for d in dirs},key=str.casefold)

def linked():
    value=ADV.read_meta(LINKS,{})
    if not isinstance(value,dict):raise ValueError('Linked notebook index is invalid.')
    return value

def trash_entries():
    value=ADV.read_meta(TRASH,[])
    if not isinstance(value,list):raise ValueError('Trash index is invalid.')
    for entry in value:
        if entry.get('workspaceRelative') and entry.get('storedRelative'):
            for key,relative in [('original',entry['workspaceRelative']),('stored',entry['storedRelative'])]:
                resolved=(A.DATA/relative).resolve()
                if not inside(resolved):raise ValueError('Invalid workspace trash path.')
                entry[key]=str(resolved)
    return value

def is_deleted(i):
    return any(i in e.get('ids',[]) and e.get('state')!='purged' and pathlib.Path(e['stored']).exists() for e in trash_entries())

def is_purged(i):
    # A stale browser tab must not silently recreate a permanently deleted file.
    return any(i in e.get('ids',[]) and e.get('state') in ('purging','purged')
               and not pathlib.Path(e['stored']).exists() for e in trash_entries())

def actual_folder(p):
    return '' if p.parent==A.DATA or not inside(p) else p.parent.relative_to(A.DATA).as_posix()

def migrate():
    """Move only legacy root files, once, using non-overwriting same-volume renames."""
    with A.LOCK:
        if ADV.read_meta(MARKER,False):return
        errors=[]
        try:old_folders=ADV.read_meta(META,[])
        except (OSError,ValueError):old_folders=[]
        if isinstance(old_folders,list):
            for f in old_folders:
                try:workspace_dir(f,True)
                except (OSError,ValueError) as e:errors.append(str(e))
        for p in list(A.DATA.iterdir()):
            if p.suffix.lower()!='.json' or not p.is_file() or is_link(p):continue
            try:
                nb=A.load_notebook_file(p)
            except (ValueError,OSError,KeyError,TypeError):continue
            try:
                folder=normalize(nb.get('folder'))
                if folder:
                    dest=workspace_dir(folder,True)
                    A.rename_to_title(p,A.title_path(nb['title'],directory=dest))
                else:A.rename_to_title(p,A.title_path(nb['title'],old=p,directory=A.DATA))
            except (OSError,ValueError) as e:errors.append(f'{p.name}: {e}')
        # Never retry automatically and move newly created files based on old metadata.
        ADV.write_meta(MARKER,{'version':1,'warnings':errors})
        for e in errors:print('Notebook migration: retained original file or folder:',e,flush=True)

def native_choose(mode,initial='',name=''):
    try:
        r=subprocess.run([sys.executable,str(A.ROOT/'notebook_dialog.py'),mode,str(initial),name],capture_output=True,encoding='utf-8',timeout=180)
    except subprocess.TimeoutExpired:raise ValueError('File dialog timed out.')
    if r.returncode:raise ValueError('Native file picker unavailable. Use a desktop Python installation with Tkinter.')
    return pathlib.Path(r.stdout.strip()).resolve() if r.stdout.strip() else None

def register(p):
    p=pathlib.Path(p).resolve()
    if p.suffix.lower()!='.json' or not p.is_file():raise ValueError('Choose an InkLab JSON notebook.')
    nb=A.load_notebook_file(p);i=nb['id']
    if any(not isinstance(c,dict) or not isinstance(c.get('id'),str) or c.get('type') not in ('text','code','draw','image','math','visual','chart','problem') for c in nb['cells']):raise ValueError('This file contains unsupported InkLab cells. Use Import notebook for conversion.')
    if is_deleted(i):raise ValueError('This notebook ID is in Trash. Restore it or import a separate copy.')
    old=A.find_notebook(i)
    if old is not None and old.resolve()!=p:
        raise ValueError('Another notebook has the same ID. Use Import notebook to make an independent copy.')
    if not inside(p):
        refs=linked();refs[i]=str(p);ADV.write_meta(LINKS,refs)
    A.scan_notebooks()
    return A.read(i)

def save_as_copy(i):
    with A.LOCK:
        old=A.find_notebook(i)
        if old is None:raise ValueError('Notebook not found.')
        title=A.read(i)['title']
        initial=old.parent
    chosen=native_choose('save',initial,A.safe_title(title)+' (copy).json')
    if chosen is None:return {'cancelled':True}
    with A.LOCK:
        if chosen.suffix.lower()!='.json' or not chosen.parent.is_dir():raise ValueError('Select a valid JSON filename.')
        if chosen.exists():raise ValueError('Choose a new filename. Save As never overwrites an existing notebook.')
        if inside(chosen) and (any(x.startswith('.') for x in chosen.relative_to(A.DATA).parts) or any(is_link(p) for p in chosen.parents if p!=A.DATA)):
            raise ValueError('Choose a normal workspace directory.')
        nb=A.read(i);nb['id']=A.uid();nb['title']=chosen.name.removesuffix('.json').removesuffix('.inklab');nb['updated']=A.stamp()
        nb['folder']=actual_folder(chosen) if inside(chosen) else ''
        A.write_new_notebook(chosen,nb)
        return {'notebook':register(chosen),'path':str(chosen)}

def reveal(p):
    p=pathlib.Path(p)
    if os.name=='nt':
        subprocess.Popen(['explorer.exe',str(p)] if p.is_dir() else ['explorer.exe','/select,'+str(p)])
    elif sys.platform=='darwin':subprocess.Popen(['open','-R',str(p)] if p.is_file() else ['open',str(p)])
    else:subprocess.Popen(['xdg-open',str(p if p.is_dir() else p.parent)])

def trash_path(source,ids,kind):
    source=source.resolve()
    # Folder deletion can't inadvertently swallow unrelated files, links or hidden data.
    if kind=='folder':
        for root,ds,fs in os.walk(source,followlinks=False):
            root=pathlib.Path(root)
            if any(is_link(root/x) or x.startswith('.') for x in ds):raise ValueError('Folder contains hidden or linked directories. Move those outside first.')
            for name in fs:
                p=root/name
                if is_link(p) or p.suffix.lower()!='.json':raise ValueError('Folder contains non-notebook files. Move them outside before deleting.')
                try:A.load_notebook_file(p)
                except Exception:raise ValueError('Folder contains an unrelated or invalid JSON file.')
    token=uuid.uuid4().hex
    # Store workspace trash inside .inklab; external files stay on their own drive.
    base=(ADV.meta_dir()/'trash') if inside(source) else source.parent/'.inklab-trash'
    if is_link(base):raise ValueError('Trash directory is a link.')
    dest=base/token/source.name
    dest.parent.mkdir(parents=True,exist_ok=False)
    entry={'token':token,'name':source.name,'original':str(source),'stored':str(dest),'ids':ids,'kind':kind,'date':A.stamp(),'state':'pending'}
    if inside(source):entry.update(workspaceRelative=source.relative_to(A.DATA).as_posix(),storedRelative=dest.relative_to(A.DATA).as_posix())
    entries=trash_entries();entries.append(entry);ADV.write_meta(TRASH,entries)
    try:source.rename(dest)
    except OSError:
        entries.remove(entry);ADV.write_meta(TRASH,entries);raise
    entry['state']='deleted';ADV.write_meta(TRASH,entries);A.scan_notebooks()
    return entry

def recoverable():
    # Pending journal entry with a stored file means the rename completed.
    return [e for e in trash_entries() if e.get('state')!='purged' and pathlib.Path(e['stored']).exists()]

def restore(token):
    entries=trash_entries()
    e=next((x for x in entries if x['token']==token),None)
    if not e or e.get('state')=='purged':raise ValueError('Trash item not found.')
    source=pathlib.Path(e['stored']);target=pathlib.Path(e['original'])
    if not source.exists():raise ValueError('Trash item is missing from disk.')
    if target.exists():raise ValueError('A file or folder already exists at the original location. Rename it before restoring.')
    for i in e['ids']:
        if A.find_notebook(i):raise ValueError('A notebook with this ID already exists.')
    if inside(target):
        workspace_dir(target.parent.relative_to(A.DATA).as_posix() if target.parent!=A.DATA else '',True)
    else:
        if not target.parent.is_dir():raise ValueError('Original external folder no longer exists.')
    source.rename(target);entries.remove(e);ADV.write_meta(TRASH,entries);A.scan_notebooks()
    return e

def purge(token):
    """Remove only a selected, validated payload from our recoverable trash."""
    if not isinstance(token,str) or not re.fullmatch(r'[0-9a-f]{32}',token):
        raise ValueError('Invalid Trash item.')
    entries=trash_entries()
    entry=next((x for x in entries if x.get('token')==token),None)
    if not entry or entry.get('state')=='purged':raise ValueError('Trash item not found.')
    original=pathlib.Path(entry['original']);stored=pathlib.Path(entry['stored'])
    name=entry.get('name')
    if not name or name!=original.name or pathlib.Path(name).name!=name:
        raise ValueError('Invalid Trash record.')
    base=ADV.meta_dir()/'trash' if entry.get('workspaceRelative') or inside(original) else original.parent/'.inklab-trash'
    expected=base/token/name
    # The HTTP request supplies a token, never a path. Check physical location
    # and reject links/reparse-point directories before performing any deletion.
    if stored!=expected.resolve() or any(is_link(p) for p in (expected, *expected.parents)):
        raise ValueError('Trash location is invalid or contains a link.')
    if not expected.exists():raise ValueError('Trash item is already missing.')
    if entry.get('kind')=='notebook':
        if not expected.is_file() or expected.suffix.lower()!='.json':
            raise ValueError('Trash item is not a notebook.')
        if A.load_notebook_file(expected)['id'] not in entry.get('ids',[]):
            raise ValueError('Trash file has changed; no file was deleted.')
    elif entry.get('kind')=='folder':
        if not expected.is_dir():raise ValueError('Trash item is not a folder.')
        def unreadable(error):
            raise ValueError('Trash folder could not be inspected. Nothing was deleted.') from error
        for root,dirs,files in os.walk(expected,followlinks=False,onerror=unreadable):
            root=pathlib.Path(root)
            if any(is_link(root/x) or x.startswith('.') for x in dirs):
                raise ValueError('Trash folder contains hidden or linked directories.')
            for filename in files:
                f=root/filename
                if is_link(f) or filename.startswith('.') or f.suffix.lower()!='.json':
                    raise ValueError('Trash folder contains unrelated files. Nothing was deleted.')
                try:A.load_notebook_file(f)
                except Exception:raise ValueError('Trash folder contains an invalid notebook. Nothing was deleted.')
    else:raise ValueError('Unknown Trash item type.')
    # Journal the confirmed operation first. A failed deletion remains visible
    # while any payload exists; a completed one blocks stale autosaves.
    entry['state']='purging';ADV.write_meta(TRASH,entries)
    try:
        if expected.is_dir():shutil.rmtree(expected)
        else:expected.unlink()
    except OSError as e:
        raise ValueError('Permanent deletion could not finish. A file may be in use; check this Trash item and retry.') from e
    entry['state']='purged';ADV.write_meta(TRASH,entries)
    try:expected.parent.rmdir()
    except OSError:pass
    A.scan_notebooks()
    return {'token':token,'name':name}

def dispatch(path,data):
    if path!='/api/explorer':return None
    action=data.get('action','list')
    # Do not lock all notebook saves while the user navigates a file dialog.
    if action=='open_external':
        chosen=native_choose('open',A.DATA)
        if chosen is None:return {'cancelled':True}
        with A.LOCK:
            nb=register(chosen);return {'notebook':nb,'path':str(chosen),'folders':folders()}
    if action=='save_as':return save_as_copy(data.get('id'))
    with A.LOCK:
        rows=A.listing();result={}
        if action=='list':pass
        elif action=='create':
            target=validate(data.get('path'))
            if not target:raise ValueError('Enter a folder name.')
            workspace_dir(target,True)
        elif action=='remove':
            source=workspace_dir(data.get('path'))
            if source==A.DATA or not source.is_dir():raise ValueError('Folder not found.')
            ids=[r['id'] for r in rows if not r.get('external') and in_folder(r['folder'],source.relative_to(A.DATA).as_posix())]
            result['deleted']=trash_path(source,ids,'folder')
        elif action=='delete_notebook':
            p=A.find_notebook(data.get('id'))
            if p is None:raise ValueError('Notebook not found.')
            result['deleted']=trash_path(p,[data['id']],'notebook')
        elif action=='restore':
            result['restored']=restore(data.get('token'))
        elif action=='purge':
            if data.get('confirmed') is not True:raise ValueError('Confirm permanent deletion first.')
            result['purged']=purge(data.get('token'))
        elif action=='rename':
            source=workspace_dir(data.get('path'));target=workspace_dir(data.get('target'))
            if source==A.DATA or target==A.DATA or not source.is_dir():raise ValueError('Invalid folder.')
            if source==target:return {'folders':folders(),'trash':recoverable()}
            if target.exists() or target.is_relative_to(source):raise ValueError('Destination exists or is inside this folder.')
            if not target.parent.is_dir():raise ValueError('Destination parent is missing.')
            source.rename(target);A.scan_notebooks()
        elif action in ('move_notebook','rename_notebook'):
            nb=A.read(data.get('id'));old=A.find_notebook(nb['id'])
            if action=='move_notebook':
                target=workspace_dir(data.get('target'),True)
                if not inside(old):raise ValueError('Use Save As to copy an external notebook into the workspace.')
                nb['folder']=target.relative_to(A.DATA).as_posix() if target!=A.DATA else '';nb['_inklab_move']=True
            else:
                title=data.get('title')
                if not isinstance(title,str) or not title.strip():raise ValueError('Enter a notebook title.')
                nb['title']=title.strip()[:180]
            A.save(nb)
            result['notebook']={k:v for k,v in A.read(nb['id']).items() if k in ('id','title','folder','updated')}
        elif action in ('reveal','reveal_root'):
            p=A.DATA if action=='reveal_root' else (A.find_notebook(data['id']) if data.get('id') else workspace_dir(data.get('path','')))
            if p is None or not p.exists():raise ValueError('Location not found.')
            reveal(p)
        elif action=='forget':
            i=A.validate_id(data.get('id'));refs=linked();refs.pop(i,None);ADV.write_meta(LINKS,refs);A.scan_notebooks()
        else:raise ValueError('Unknown explorer action.')
        result.update(folders=folders(),trash=recoverable(),root=str(A.DATA))
        return result
