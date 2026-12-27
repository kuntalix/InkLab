# InkLab 4.0 · Local study workspace

Start with [START-HERE.md](START-HERE.md). For code examples, see [CODING.md](CODING.md).

InkLab runs a Python server on the local computer. A modern browser displays the notebook editor. The core uses the standard library and bundled frontend assets. Plain Python, SQLite, notes, diagrams, flashcards, the planner and function plots work without paid services. Additional compilers, PDF rendering, OCR, AI providers, sharing and remote backups have separate requirements.

## Project layout

- `app.py`, `advanced.py`, `explorer.py` handle local files, history, imports, indexing and export services.
- `execution.py`, `lab.py`, `runtime.py` and the workers manage local execution, debugging and runtime discovery.
- `study.py` provides a cached view of task and review metadata. The editor commit route checks the notebook timestamp and returns only metadata. Tasks and cards travel inside editable notebook JSON.
- `static/student.js`, `student.css`, `study-core.js`, `functions.js` and `icons.js` implement the student workspace, timer, review schedule and numerical graph tool. The expression parser accepts numbers and named math functions. It does not execute source code.
- `static/fonts` contains Inter and Caveat with their OFL notices. See `static/vendor` for the Lucide icon license and Monaco licenses.
- The editor remains compatible with the existing InkLab notebook layout. Keep a backup before using any older application version on v4 data.

## Checks

Run these commands in the application folder.

```sh
python -m unittest discover -s tests -v
node tests/test_cells.js
node tests/test_coding.js
node tests/test_dsa.js
node tests/test_python_indent.js
node tests/test_studio.js
node tests/test_study.js
node tests/test_functions.js
```

For cross-layer checks, run `python tests/workflows.py` with Node.js 18+ and Python lxml. The test starts a temporary workspace and drives the frontend through a simulated DOM. It checks notebook creation, templates, settings, review scheduling, Python and SQLite execution, insertion, graph updates, autosave and save conflicts. It does not assess browser layout. For real Chromium testing install Playwright and its Chromium browser, then run `python tests/browser_student.py` and the other browser scripts. Set INKLAB_CHROMIUM if a non-default browser executable is needed.

## Limits

The editor is a local personal tool. Code runs with local account permissions. Do not expose the execution service to the internet. An external edit that leaves the stored timestamp unchanged cannot be detected by the save conflict check. The focus timer uses browser storage, keeps recent daily totals and has no operating-system notification process. The function plotter samples real-valued curves. It is intended for exploration and cannot certify limits, roots or continuity.
