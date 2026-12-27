"""Choose an existing notebook or a new notebook path in a native desktop dialog."""
import sys
import tkinter as tk
from tkinter import filedialog
sys.stdout.reconfigure(encoding='utf-8')
root=tk.Tk();root.withdraw()
try:
    root.attributes('-topmost',True)
    mode,initial,name=sys.argv[1:]
    opts=dict(parent=root,initialdir=initial,filetypes=[('InkLab notebooks','*.json')])
    if mode=='open':path=filedialog.askopenfilename(title='InkLab — Open editable notebook',**opts)
    else:path=filedialog.asksaveasfilename(title='InkLab — Save As (new editable notebook)',initialfile=name,defaultextension='.json',**opts)
    if path:print(path)
finally:root.destroy()
