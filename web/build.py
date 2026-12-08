"""Collects the web version into one folder.  python web/build.py <pyodide folder> <output folder>"""
import os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pyodide, out = sys.argv[1], sys.argv[2]
shutil.rmtree(out, ignore_errors=True)
os.makedirs(os.path.join(out, "py")); os.makedirs(os.path.join(out, "pyodide"))
for f in ("index.html", "style.css", "app.js"):
    shutil.copy(os.path.join(ROOT, "web", f), out)
for f in ("engine.py", "core.py"):
    shutil.copy(os.path.join(ROOT, f), os.path.join(out, "py"))
for d in ("assets", "examples"):
    shutil.copytree(os.path.join(ROOT, d), os.path.join(out, d))
for f in ("pyodide.js", "pyodide.asm.mjs", "pyodide.asm.js", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"):
    if os.path.exists(os.path.join(pyodide, f)):
        shutil.copy(os.path.join(pyodide, f), os.path.join(out, "pyodide"))
open(os.path.join(out, ".nojekyll"), "w").close()
print("web version written to", out)
