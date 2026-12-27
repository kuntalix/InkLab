# InkLab 4.0

## Start on Windows

1. Save your work in the old app. Close that tab and press **Ctrl+C** in its terminal.
2. Extract the entire ZIP into a new folder. Keep your old installation as a backup.
3. Open the extracted **InkLab** folder and double-click **start.bat**. Leave the terminal open while you study. If your browser does not open, go to **http://127.0.0.1:8765**.
4. If the previous interface appears, press **Ctrl+F5**. Check for **v4.0** at the bottom of the sidebar.
5. Before stopping the app, press **Ctrl+S** and wait for **Saved locally**. Stop the terminal with **Ctrl+C**.

The core needs Python 3.9 or later and a modern browser. It works offline with no subscription. On macOS and Linux, open a terminal in the InkLab directory and run `python3 app.py`. To use a different port, run `python3 app.py --port 8770` or `start.bat --port 8770`.

## Choose a workspace

- **Personal** already contains the notebooks, history, Trash and stored PDF files from the supplied ZIP. Keep the whole folder private. If you have newer work on your laptop, use the clean edition and migrate that newer folder.
- **Clean** includes the same program with no personal workspace. The first launch creates a small example notebook. To use an existing workspace instead, run **migrate-notebooks.bat before starting the clean copy** and select the old **notebooks** directory. The migration utility copies the complete folder into an empty destination. Keep the original as a backup.
- An existing **INKLAB_DATA** environment variable takes precedence over the default **notebooks** directory. Check the path in the terminal or **Settings → Storage**. One running server and one editing tab per notebook are recommended.

## Your first study session

1. Choose **New notebook**. Type a title and choose a blank note, code cell, drawing, or one of the six templates. The template button beside New notebook starts a separate notebook.
2. Try **Python dictionaries**. Predict the output and run the code. Use **Ctrl+Enter** to run a cell. **Shift+Enter** also inserts a new cell below it. Use **Edit notebook** if you opened a saved notebook in revision mode.
3. Click the layers icon on a cell to make a linked flashcard. Write a question and check the copied answer. **Flashcards → Review due** shows the question first. **Again** leaves it due today. **Hard**, **Good** and **Easy** set the next date. **Practice all** leaves the schedule unchanged.
4. Open **Study planner** to add an exam date, an assignment or a revision task. Choose a notebook in the filter to control where new tasks are stored. **Today** includes overdue items. Open a practice row to change its revision date in the original cell.
5. Start the focus timer on the right. On a smaller screen, open **Study desk** using the panel icon next to Export. Start a break manually after a session. Only completed focus sessions count toward your goal.
6. Use **Function plotter** to compare two curves. Try `x^2 - 3` and `sin(x)`. Drag the slider to inspect values, zoom, export CSV, or choose **Insert graph**. Use **Edit graph** on the saved image cell to change the equations. Angles use radians. **ln** is the natural logarithm and **log** is base 10. Curves are sampled and may miss gaps or sharp changes.

## Shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+, | Open settings |
| Ctrl+Shift+P | Find commands, notebooks or cells |
| Ctrl+Shift+O | Search cells and bookmarks |
| Alt+Z / Esc | Enter or leave focus mode |
| Ctrl+S / Ctrl+Shift+S | Save / Save an editable copy |
| Ctrl+F or Ctrl+H in code | Find and replace |
| Ctrl+Space in code | Show suggestions |

For a lower-memory laptop, choose compact spacing, keep the inline editor, open Pro editor only when needed, and turn off live diagnostics or automatic suggestions in **Settings → Coding**. Reset unused Python or Java sessions. For larger PDF collections, split chapters across notebooks.

## Data and recovery

The app stores your notes, tasks, cards, review dates and graph formulas in notebook JSON. **Settings → Storage → Editable backup** downloads a copy of the current notebook. Copy the entire notebooks directory, including **.inklab**, for a complete backup. External notebooks must be backed up separately. Browser preferences and timer totals are stored in the browser for this address. Removing browser data clears those preferences and totals.

The editor checks the saved timestamp before committing changes. If another tab saved first, use **Download edits** before reloading. Import that downloaded file as a separate notebook and compare the versions. A recovery download includes your private study data. The notebook size limit is 64 MiB.

Share links omit planner tasks and flashcards. Text, code and saved outputs may still contain private information. Review any export before sharing. The personal ZIP includes hidden history and Trash. Distribute only the original clean ZIP.

## Optional tools

- Run **setup-advanced.bat** once while online for PDF page import, rendered equations and Python plots. OCR also needs Tesseract. The separate legacy PDF Studio stays retired. Stored legacy files remain in the workspace.
- Use **Developer tools → Runtimes** for JDK, Node.js, Python and installed compilers. See **CODING.md** for code examples and debugging.
- **More tools** includes search, AI, integrations and keyboard shortcuts. AI providers and remote backups require separate setup. Cloud services can incur charges.
- Only run trusted code and JAR files. Programs run under your operating-system account. Keep the private server on localhost. Use the optional separate sharing service only with people you trust.
