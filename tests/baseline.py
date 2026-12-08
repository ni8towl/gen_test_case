"""Runs the published script in legacy/ exactly as it is, with its windows answered by a stand in."""
import sys, os, types, runpy, shutil
from unittest.mock import MagicMock
src, work, xlsx, scd, name, n, ttype, logic = sys.argv[1:9]
shutil.rmtree(work, ignore_errors=True); shutil.copytree(src, work)
os.chdir(work); sys.path.insert(0, work)
for m in ["tkinter", "tkinter.filedialog", "tkinter.messagebox", "PIL.ImageTk"]:
    sys.modules[m] = MagicMock()
import PIL; PIL.ImageTk = sys.modules["PIL.ImageTk"]
fb = types.ModuleType("FileBrowserApp")
class FileBrowserApp:
    def __init__(self, root): self.excel_file, self.xml_file, self.input_str = xlsx, scd, name
fb.FileBrowserApp = FileBrowserApp; sys.modules["FileBrowserApp"] = fb
import Truth_Table_1_9 as T
T.get_user_input_with_image = lambda: n
T.choose_test_type = lambda: int(ttype)
T.get_user_logic = lambda k: logic
T.select_xlsx_file = lambda: xlsx
runpy.run_path("Generate_Test_Case_Ver_8.03.py", run_name="__main__")
