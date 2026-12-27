"""Optional cross-layer controls test. Requires Node 18+ and lxml, no display."""
import os
import pathlib
import subprocess
import sys
import tempfile
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
    server = subprocess.Popen([sys.executable, 'app.py', '--port', '18779', '--no-browser', '--no-share'],
                              cwd=ROOT, env=dict(os.environ, INKLAB_DATA=folder), stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT, encoding='utf-8', errors='replace')
    try:
        # Do not run the test against an existing instance using the same port.
        if 'InkLab is running at' not in server.stdout.readline():
            raise RuntimeError('Unable to start a clean test instance on port 18779.')
        subprocess.run(['node', 'tests/workflow_controls.js'], check=True, cwd=ROOT,
                       env=dict(os.environ, INKLAB_TEST_PYTHON=sys.executable), timeout=80)
    finally:
        server.terminate()
        server.wait()
