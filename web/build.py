"""Collects the web page into one folder.  python web/build.py <output folder> [--preview] [--version <text>]

Every build carries a version mark: the short commit hash, or the text given with --version. The mark is added
as a query (?v=...) to the scripts and the style sheet named in index.html, and to every import of one module by
another. It is also written into main.js itself. A browser keeps files for a while. With the mark, a new
index.html never runs with the modules of an older build: their addresses differ, so the browser fetches them
again. The other way round, an older saved index.html can still get a newer main.js: main.js compares its own
mark with the mark it was asked by, and loads the page again when they differ (see web/main.js)."""
import os, re, shutil, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def version():
    if "--version" in sys.argv:
        at = sys.argv.index("--version") + 1
        if at >= len(sys.argv) or sys.argv[at].startswith("--"):
            sys.exit("Give the text of the version mark after --version.")
        return sys.argv[at]
    try:
        return subprocess.check_output(["git", "-C", ROOT, "rev-parse", "--short", "HEAD"], stderr=subprocess.DEVNULL).decode().strip()
    except Exception:
        pass
    if os.environ.get("GITHUB_SHA"):
        return os.environ["GITHUB_SHA"][:7]
    # no silent fallback: two builds with the same mark would switch the protection off
    sys.exit("The commit of this build was not found (no git here). Give a version mark: --version <text>.")


if len(sys.argv) < 2 or sys.argv[1].startswith("--"):
    sys.exit("Give the output folder first:  python web/build.py <output folder> [--preview] [--version <text>]")
VERSION = version()
if not re.fullmatch(r"[A-Za-z0-9._-]+", VERSION) or VERSION == "dev":
    sys.exit('The version mark can hold letters, digits, dot, dash and underscore only, and cannot be "dev".')

# an import of a module by a relative address: import ... from "./x.js", export ... from "./x.js", import "./x.js", import("./x.js")
IMPORT = re.compile(r"""(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}/[^"'?#]+\.js)(["'])""")
# any quoted relative address of a script that carries no mark: after stamping there must be none
UNMARKED = re.compile(r"""["'`]\.{1,2}/[^"'`?\s]*\.m?js["'`]""")
# a script or a style sheet of the site itself, named in index.html
LINKED = re.compile(r"""\b(src|href)="(?![a-z]+:|//|#)([^"?#]+\.(?:js|css))\"""")


def stamp_modules(path):
    text = open(path, encoding="utf-8").read()
    text = IMPORT.sub(lambda m: f"{m.group(1)}{m.group(2)}{m.group(3)}?v={VERSION}{m.group(4)}", text)
    missed = UNMARKED.search(text)
    if missed:
        sys.exit(f"{path} names a script with no version mark: {missed.group(0)}. web/build.py does not know this form of import.")
    open(path, "w", encoding="utf-8", newline="").write(text)


out = sys.argv[1]
shutil.rmtree(out, ignore_errors=True)
os.makedirs(out)
# main.js is the page of the Logic test. app.js and engine.js are small files for a page that a browser saved
# before the logic became modules: see the comments in them.
for f in ("index.html", "style.css", "main.js", "app.js", "engine.js", "feedback.js", "videos.js"):
    shutil.copy(os.path.join(ROOT, "web", f), out)
shutil.copytree(os.path.join(ROOT, "web", "verify"), os.path.join(out, "verify"))
# the engine lives beside web/ so that other tools can import it too; the site gets a copy of its modules
shutil.copytree(os.path.join(ROOT, "engine"), os.path.join(out, "engine"), ignore=shutil.ignore_patterns("package.json"))
# the OpenSCD plugin is served from the site, beside the engine it imports (../engine/index.js)
shutil.copytree(os.path.join(ROOT, "plugin"), os.path.join(out, "plugin"))
for d in ("assets", "examples"):
    shutil.copytree(os.path.join(ROOT, d), os.path.join(out, d))

modules = [os.path.join(out, "main.js"), os.path.join(out, "app.js")]
for part in ("engine", "plugin"):
    for folder, _, files in os.walk(os.path.join(out, part)):
        modules += [os.path.join(folder, f) for f in files if f.endswith(".js")]
for path in modules:
    stamp_modules(path)
# main.js knows the mark of its own build
main = os.path.join(out, "main.js")
text = open(main, encoding="utf-8").read()
if text.count('const BUILD = "dev";') != 1:
    sys.exit('main.js must hold the line  const BUILD = "dev";  once.')
open(main, "w", encoding="utf-8", newline="").write(text.replace('const BUILD = "dev";', f'const BUILD = "{VERSION}";'))
for name, wanted in (("main.js", "./engine/index.js"), ("main.js", "./plugin/model.js"), ("app.js", "./main.js"), ("plugin/index.js", "./compact.js"), ("plugin/compact.js", "../engine/index.js"), ("plugin/compact.js", "./model.js"), ("plugin/model.js", "../engine/index.js")):
    if f"{wanted}?v={VERSION}" not in open(os.path.join(out, name), encoding="utf-8").read():
        sys.exit(f"{name} does not import {wanted} with the version mark.")

page = os.path.join(out, "index.html")
html = open(page, encoding="utf-8").read()
html = LINKED.sub(lambda m: f'{m.group(1)}="{m.group(2)}?v={VERSION}"', html)
if f'<script type="module" src="main.js?v={VERSION}"></script>' not in html:
    sys.exit("index.html does not load main.js as a module with the version mark.")
if "--preview" in sys.argv:            # a build for a private try-out: it says so on the page, and is never published
    html = html.replace("<title>", "<title>Preview: ").replace('class="ver">', 'class="ver"><b class="warnt">Preview, not the public tool.</b><br>')
open(page, "w", encoding="utf-8", newline="").write(html)
open(os.path.join(out, ".nojekyll"), "w").close()
print("web page written to", out, "with the version mark", VERSION)
