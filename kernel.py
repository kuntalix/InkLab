"""Persistent trusted-local Python worker; JSON messages over standard streams."""
from value_summary import variables
import ast, base64, contextlib, io, json, os, sys, traceback, threading
os.environ.setdefault("MPLBACKEND", "Agg")
protocol = sys.stdout
protocol_in = sys.stdin
protocol_lock=threading.Lock()
namespace = {"__name__": "__main__"}

def emit(message):
    with protocol_lock:
        protocol.write(json.dumps(message,ensure_ascii=True)+"\n")
        protocol.flush()

class Capture(io.StringIO):
    def __init__(self,live=False):super().__init__();self.live=live;self.written=0;self.truncated=False
    def write(self,s):
        remaining=120000-self.written
        if remaining>0:
            t=s[:remaining];super().write(t);self.written+=len(t)
            if self.live and t:emit({'event':'output','text':t})
        if len(s)>max(0,remaining) and not self.truncated:
            self.truncated=True
            t="\n[Output truncated]";super().write(t)
            if self.live:emit({'event':'output','text':t})
        return len(s)

class InteractiveInput(io.TextIOBase):
    """Send an explicit input request and read the next protocol response."""
    def __init__(self):self.pending='';self.eof=False
    @property
    def encoding(self):return 'utf-8'
    def readable(self):return True
    def _more(self):
        if self.eof:return
        emit({'event':'input'})
        raw=protocol_in.readline()
        if not raw:self.eof=True;return
        msg=json.loads(raw)
        if msg.get('eof'):self.eof=True
        else:self.pending+=str(msg.get('line',''))
    def readline(self,size=-1):
        while not self.eof and '\n' not in self.pending and (size<0 or len(self.pending)<size):self._more()
        end=self.pending.find('\n')+1
        if end==0:end=len(self.pending)
        if size>=0:end=min(end,size)
        value,self.pending=self.pending[:end],self.pending[end:]
        return value
    def read(self,size=-1):
        while not self.eof and (size<0 or len(self.pending)<size):self._more()
        end=len(self.pending) if size<0 else size
        value,self.pending=self.pending[:end],self.pending[end:]
        return value

for line in protocol_in:
    request=json.loads(line);live=bool(request.get('live'));out=Capture(live)
    result={"status":"ok","output":"","images":[]}
    try:
        with contextlib.redirect_stdout(out),contextlib.redirect_stderr(out):
            old=sys.stdin
            sys.stdin=InteractiveInput() if live and not request.get('stdin') else io.StringIO(request.get('stdin',''))
            try:
                tree=ast.parse(request["code"],mode="exec")
                if tree.body and isinstance(tree.body[-1],ast.Expr):
                    expr=ast.Expression(tree.body.pop().value)
                    exec(compile(tree,"<cell>","exec"),namespace)
                    value=eval(compile(expr,"<cell>","eval"),namespace)
                    if value is not None:print(repr(value))
                else:exec(compile(tree,"<cell>","exec"),namespace)
                if "matplotlib.pyplot" in sys.modules:
                    plt=sys.modules["matplotlib.pyplot"]
                    for num in plt.get_fignums()[:4]:
                        buf=io.BytesIO()
                        plt.figure(num).savefig(buf,format="png",dpi=110,bbox_inches="tight")
                        if buf.tell()<=1_500_000:result["images"].append("data:image/png;base64,"+base64.b64encode(buf.getvalue()).decode())
                    plt.close("all")
            finally:sys.stdin=old
    except BaseException:
        result["status"]="error"
        out.write(traceback.format_exc())
    result["variables"]=variables(namespace)
    result["output"]=out.getvalue()
    emit({'event':'done','result':result} if live else result)
