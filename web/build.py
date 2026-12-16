"""Collects the web page into one folder.  python web/build.py <output folder> [--preview]"""
import os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1]
shutil.rmtree(out, ignore_errors=True)
os.makedirs(out)
for f in ("index.html", "style.css", "app.js", "feedback.js", "videos.js"):
    shutil.copy(os.path.join(ROOT, "web", f), out)
shutil.copytree(os.path.join(ROOT, "web", "verify"), os.path.join(out, "verify"))
# the engine lives beside web/ so that other tools can import it too; the site gets a copy of its modules
shutil.copytree(os.path.join(ROOT, "engine"), os.path.join(out, "engine"), ignore=shutil.ignore_patterns("package.json"))
for d in ("assets", "examples"):
    shutil.copytree(os.path.join(ROOT, d), os.path.join(out, d))
if "--preview" in sys.argv:            # a build for a private try-out: it says so on the page, and is never published
    page = os.path.join(out, "index.html")
    html = open(page, encoding="utf-8").read()
    html = html.replace("<title>", "<title>Preview: ").replace('class="ver">', 'class="ver"><b class="warnt">Preview, not the public tool.</b><br>')
    open(page, "w", encoding="utf-8").write(html)
open(os.path.join(out, ".nojekyll"), "w").close()
print("web page written to", out)
