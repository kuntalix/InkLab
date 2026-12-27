"""Native save dialog fallback, never takes an output path from the web client."""
import pathlib,sys,os,tempfile
def main():
    import tkinter as tk
    from tkinter import filedialog
    source,name,kind=sys.argv[1:]
    root=tk.Tk();root.withdraw()
    try:
        root.attributes('-topmost',True)
        ext,description={'json':('.json','InkLab notebook'),'html':('.html','HTML web page'),'md':('.md','Markdown document'),'ipynb':('.ipynb','Jupyter notebook')}[kind]
        path=filedialog.asksaveasfilename(parent=root,title='InkLab — Save As',initialfile=name,defaultextension=ext,filetypes=[(description,'*'+ext)])
        if path:
            if pathlib.Path(path).suffix.lower()!=ext:raise ValueError('Use the selected file extension: '+ext)
            target=pathlib.Path(path)
            if target.is_symlink():raise ValueError('Select a normal file, not a link.')
            temp=None
            try:
                with tempfile.NamedTemporaryFile(mode='wb',dir=target.parent,prefix='.inklab-export-',suffix='.tmp',delete=False) as f:
                    temp=pathlib.Path(f.name);f.write(pathlib.Path(source).read_bytes());f.flush();os.fsync(f.fileno())
                os.replace(temp,target)
            finally:
                if temp is not None:temp.unlink(missing_ok=True)
            print('saved')
        else:print('cancelled')
    finally:root.destroy()
if __name__=='__main__':main()
