"""Collects the web page into one folder.  python web/build.py <output folder>"""
import os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1]
shutil.rmtree(out, ignore_errors=True)
os.makedirs(out)
for f in ("index.html", "style.css", "app.js", "engine.js"):
    shutil.copy(os.path.join(ROOT, "web", f), out)
for d in ("assets", "examples"):
    shutil.copytree(os.path.join(ROOT, d), os.path.join(out, d))
open(os.path.join(out, ".nojekyll"), "w").close()
print("web page written to", out)
