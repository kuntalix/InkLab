"""Native runtime/JAR path picker. No file paths are written here."""
import tkinter as tk, sys
from tkinter import filedialog
root=tk.Tk()
root.withdraw()
root.attributes('-topmost', True)
mode=sys.argv[1] if len(sys.argv)>1 else 'file'
if mode=='dir': path=filedialog.askdirectory(title='Choose JDK or folder')
elif mode=='jar': path=filedialog.askopenfilename(title='Choose Java JAR',filetypes=[('Java archive','*.jar')])
else:path=filedialog.askopenfilename(title='Choose executable')
print(path)
root.destroy()
