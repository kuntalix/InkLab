"""Copy an older InkLab notebooks folder into a fresh v4 installation.
Source files are never renamed, edited or deleted."""
import pathlib, shutil, tempfile, sys
ROOT=pathlib.Path(__file__).resolve().parent
DEST=ROOT/'notebooks'

def migrate(source,dest=DEST):
    source=pathlib.Path(source).resolve();dest=pathlib.Path(dest).resolve()
    if not source.is_dir() or source==dest or source in dest.parents or dest in source.parents:
        raise ValueError('Select a separate existing notebooks folder.')
    if dest.exists() and (not dest.is_dir() or any(dest.iterdir())):
        raise ValueError('The new notebooks folder is not empty. Stop here to avoid overwriting work. Use a fresh v4 extraction, or manually import individual notebooks.')
    if not any(p.suffix.lower()=='.json' for p in source.iterdir() if p.is_file()) and not (source/'.initialized').exists():
        raise ValueError('This does not look like an InkLab notebooks directory.')
    with tempfile.TemporaryDirectory(prefix='.inklab-migration-',dir=dest.parent) as folder:
        staging=pathlib.Path(folder)/'copy'
        shutil.copytree(source,staging,symlinks=False)
        if dest.exists():
            if any(dest.iterdir()):raise ValueError('Destination changed during copying. Nothing overwritten.')
            dest.rmdir()
        staging.rename(dest)
    return sum(1 for p in dest.rglob('*.json') if p.is_file() and not any(x.startswith('.') for x in p.relative_to(dest).parts))

def main():
    try:
        if len(sys.argv)>1:source=sys.argv[1]
        else:
            import tkinter as tk
            from tkinter import filedialog,messagebox
            root=tk.Tk();root.withdraw();root.attributes('-topmost',True)
            source=filedialog.askdirectory(title='Choose OLD InkLab notebooks folder')
            if not source:root.destroy();return
            if not messagebox.askyesno('Copy your notebooks',f'Copy from:\n{source}\n\nInto:\n{DEST}\n\nOld files stay untouched. Close both InkLab servers before continuing.'):
                root.destroy();return
            root.destroy()
        count=migrate(source)
        print(f'Copied {count} notebook JSON files and their metadata into {DEST}. Old files are unchanged.')
    except Exception as e:
        print('Migration stopped:',e);sys.exit(1)
if __name__=='__main__':main()
