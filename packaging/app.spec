# -*- mode: python ; coding: utf-8 -*-
# Build from the repository root:  pyinstaller packaging/app.spec --noconfirm
import os
from PyInstaller.utils.hooks import collect_data_files
ROOT = os.path.abspath(os.path.join(SPECPATH, ".."))
datas = collect_data_files("customtkinter") + [(os.path.join(ROOT, "assets"), "assets"), (os.path.join(ROOT, "examples"), "examples")]
a = Analysis([os.path.join(ROOT, "app.py")], pathex=[ROOT], datas=datas, hiddenimports=["engine", "core"],
             excludes=["matplotlib", "reportlab", "pandas", "numpy", "PyQt5", "PySide6", "IPython", "pytest"], noarchive=False)
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="InterlockingTestGenerator", console=False,
          icon=os.path.join(ROOT, "assets", "app.ico"))
coll = COLLECT(exe, a.binaries, a.datas, name="InterlockingTestGenerator")
