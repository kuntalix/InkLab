"""Standalone Python line debugger. Protocol stdin is NOT program stdin."""
import contextlib, io, json, linecache, sys, traceback
protocol=sys.stdout;commands=sys.stdin
def emit(data):
    protocol.write(json.dumps(data,ensure_ascii=True)+'\n');protocol.flush()
request=json.load(open(sys.argv[1],encoding='utf8'))
source=request['code'];linecache.cache['<cell>']=(len(source),None,source.splitlines(True),'<cell>')
breakpoints=set(request.get('breakpoints',[]));mode=request.get('mode','step')
count=0;output_chars=0
from value_summary import safe_value
class Out(io.TextIOBase):
    def write(self,s):
        global output_chars
        remaining=max(0,80000-output_chars)
        if remaining and s:emit({'event':'out','text':s[:remaining]});output_chars+=len(s[:remaining])
        return len(s)
    def flush(self):pass
def trace(frame,event,arg):
    global mode,count
    if frame.f_code.co_filename!='<cell>':return None
    if event=='line':
        count+=1
        if count>10000:raise RuntimeError('Debugger stopped at 10,000 line events')
        paused=mode=='step' or frame.f_lineno in breakpoints
        # Send every early trace and all paused frames; avoid excessive pipe traffic.
        if count<=300 or paused:
            variables=[]
            for name,val in list(frame.f_locals.items())[:60]:
                if not name.startswith('__'):variables.append({'name':name,'type':type(val).__name__,'value':safe_value(val)})
            emit({'event':'line','frame':{'line':frame.f_lineno,'function':frame.f_code.co_name,'variables':variables,'step':count},'paused':paused})
        if paused:
            cmd=commands.readline().strip()
            if cmd not in ('continue','step'):raise KeyboardInterrupt('Debugger closed')
            mode=cmd
    return trace
status='ok';err=''
try:
    ns={'__name__':'__main__'};sys.stdin=io.StringIO(request.get('stdin',''))
    with contextlib.redirect_stdout(Out()),contextlib.redirect_stderr(Out()):
        sys.settrace(trace)
        try:exec(compile(source,'<cell>','exec'),ns)
        finally:sys.settrace(None)
except BaseException:
    status='error';err=traceback.format_exc()
emit({'event':'done','status':status,'error':err})
